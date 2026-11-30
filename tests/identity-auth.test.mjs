import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { hashRefreshToken } from '../apps/api/dist/modules/identity/application/auth-crypto.js';
import { IdentityAuthService } from '../apps/api/dist/modules/identity/application/identity-auth.service.js';
import { IdentityController } from '../apps/api/dist/modules/identity/presentation/identity.controller.js';
import {
  canAccessResource,
  consumeRateLimit,
  hasAnyRole,
} from '../apps/api/dist/modules/identity/presentation/identity.guards.js';

class MemoryIdentityRepository {
  usersByPhone = new Map();
  usersById = new Map();
  challenges = new Map();
  sessions = new Map();
  refreshTokens = new Map();

  async createUser(input) {
    if (this.usersByPhone.has(input.phone)) {
      throw Object.assign(new Error('duplicate phone'), { code: 'P2002' });
    }
    const user = {
      id: randomUUID(),
      ...input,
      status: 'ACTIVE',
      phoneVerifiedAt: null,
      roles: ['PLAYER'],
    };
    this.usersByPhone.set(user.phone, user);
    this.usersById.set(user.id, user);
    return user;
  }

  async findUserByPhone(phone) {
    return this.usersByPhone.get(phone) ?? null;
  }

  async issueVerificationChallenge(userId, codeHash, expiresAt) {
    this.challenges.set(userId, { codeHash, expiresAt, attempts: 0 });
  }

  async verifyContact(phone, codeHash, now, maxAttempts) {
    const user = this.usersByPhone.get(phone);
    const challenge = user ? this.challenges.get(user.id) : null;
    if (
      !user ||
      !challenge ||
      challenge.expiresAt <= now ||
      challenge.attempts >= maxAttempts
    ) {
      return false;
    }
    if (challenge.codeHash !== codeHash) {
      challenge.attempts += 1;
      return false;
    }
    this.challenges.delete(user.id);
    user.phoneVerifiedAt = now;
    return true;
  }

  async createSession(userId, refreshTokenHash, expiresAt) {
    const sessionId = randomUUID();
    this.sessions.set(sessionId, {
      id: sessionId,
      userId,
      expiresAt,
      revokedAt: null,
    });
    this.refreshTokens.set(refreshTokenHash, {
      sessionId,
      expiresAt,
      revokedAt: null,
    });
    return sessionId;
  }

  async rotateRefreshToken(oldHash, newHash, now) {
    const token = this.refreshTokens.get(oldHash);
    if (!token) {
      return null;
    }
    const session = this.sessions.get(token.sessionId);
    if (
      token.revokedAt ||
      token.expiresAt <= now ||
      session.revokedAt ||
      session.expiresAt <= now
    ) {
      session.revokedAt ??= now;
      return null;
    }
    token.revokedAt = now;
    this.refreshTokens.set(newHash, {
      sessionId: session.id,
      expiresAt: session.expiresAt,
      revokedAt: null,
    });
    return {
      actor: this.actorFor(session),
      sessionExpiresAt: session.expiresAt,
    };
  }

  async revokeSessionByRefreshToken(tokenHash, now) {
    const token = this.refreshTokens.get(tokenHash);
    if (token) {
      this.sessions.get(token.sessionId).revokedAt = now;
    }
  }

  async findActiveSession(sessionId, userId, now) {
    const session = this.sessions.get(sessionId);
    if (
      !session ||
      session.userId !== userId ||
      session.revokedAt ||
      session.expiresAt <= now
    ) {
      return null;
    }
    return this.actorFor(session);
  }

  async findPublicIdentity(userId) {
    const user = this.usersById.get(userId);
    return user ? { id: user.id, displayName: user.displayName } : null;
  }

  actorFor(session) {
    const user = this.usersById.get(session.userId);
    return {
      userId: user.id,
      sessionId: session.id,
      phone: user.phone,
      displayName: user.displayName,
      status: user.status,
      phoneVerifiedAt: user.phoneVerifiedAt,
      roles: user.roles,
    };
  }
}

test('phone registration, verification, login, and refresh lifecycle', async () => {
  let now = new Date('2026-11-30T00:00:00.000Z');
  const repository = new MemoryIdentityRepository();
  const deliveries = [];
  const service = new IdentityAuthService(
    repository,
    { deliver: async (phone, code) => deliveries.push({ phone, code }) },
    {
      accessTokenSecret: 'development-only-secret-with-at-least-32-bytes',
      exposeDevelopmentVerificationCode: true,
      now: () => new Date(now),
    },
  );
  const controller = new IdentityController(service);

  assert.throws(
    () =>
      controller.register({
        phone: '+967711111111',
        displayName: 'Player One',
        password: 'a-secure-password',
        roles: ['PLATFORM_ADMIN'],
      }),
    (error) => error.getStatus() === 400,
  );

  const registration = await service.register({
    phone: '+967711111111',
    displayName: 'Player One',
    password: 'a-secure-password',
    roles: ['PLATFORM_ADMIN'],
  });
  assert.equal(registration.phoneVerified, false);
  assert.match(registration.verificationCode, /^\d{6}$/);
  assert.equal(repository.usersByPhone.get('+967711111111').roles[0], 'PLAYER');
  assert.notEqual(
    repository.usersByPhone.get('+967711111111').passwordHash,
    'a-secure-password',
  );
  assert.notEqual(
    repository.challenges.get(registration.userId).codeHash,
    registration.verificationCode,
  );
  assert.equal(deliveries.length, 1);

  await assert.rejects(
    service.verifyContact('+967711111111', '000000'),
    (error) => error.code === 'UNAUTHENTICATED',
  );
  assert.equal(repository.challenges.get(registration.userId).attempts, 1);
  await service.verifyContact('+967711111111', registration.verificationCode);

  await assert.rejects(
    service.login('+967711111111', 'wrong-password'),
    (error) => error.code === 'UNAUTHENTICATED',
  );
  const firstLogin = await service.login('+967711111111', 'a-secure-password');
  assert.equal(
    repository.refreshTokens.has(hashRefreshToken(firstLogin.refreshToken)),
    true,
  );
  assert.equal(repository.refreshTokens.has(firstLogin.refreshToken), false);
  const authenticated = await service.authenticateAccessToken(
    firstLogin.accessToken,
  );
  assert.equal(authenticated.userId, registration.userId);
  assert.deepEqual(authenticated.roles, ['PLAYER']);
  assert.equal(hasAnyRole(authenticated, ['PLATFORM_ADMIN']), false);
  assert.equal(
    canAccessResource(authenticated, randomUUID(), ['PLATFORM_ADMIN']),
    false,
  );
  assert.equal(
    canAccessResource(authenticated, authenticated.userId, []),
    true,
  );

  now = new Date(now.getTime() + 16 * 60 * 1000);
  assert.equal(
    await service.authenticateAccessToken(firstLogin.accessToken),
    null,
  );
  const rotated = await service.refresh(firstLogin.refreshToken);
  assert.ok(rotated.accessToken);
  await assert.rejects(
    service.refresh(firstLogin.refreshToken),
    (error) => error.code === 'UNAUTHENTICATED',
  );
  assert.equal(
    await service.authenticateAccessToken(rotated.accessToken),
    null,
  );
  await assert.rejects(
    service.refresh(rotated.refreshToken),
    (error) => error.code === 'UNAUTHENTICATED',
  );

  const logoutLogin = await service.login('+967711111111', 'a-secure-password');
  await service.logout(logoutLogin.refreshToken);
  assert.equal(
    await service.authenticateAccessToken(logoutLogin.accessToken),
    null,
  );
  await assert.rejects(
    service.refresh(logoutLogin.refreshToken),
    (error) => error.code === 'UNAUTHENTICATED',
  );

  const expiringLogin = await service.login(
    '+967711111111',
    'a-secure-password',
  );
  now = new Date(now.getTime() + 31 * 24 * 60 * 60 * 1000);
  assert.equal(
    await service.authenticateAccessToken(expiringLogin.accessToken),
    null,
  );
  await assert.rejects(
    service.refresh(expiringLogin.refreshToken),
    (error) => error.code === 'UNAUTHENTICATED',
  );

  const expiredRegistration = await service.register({
    phone: '+967722222222',
    displayName: 'Player Two',
    password: 'another-secure-password',
  });
  now = new Date(now.getTime() + 11 * 60 * 1000);
  await assert.rejects(
    service.verifyContact(
      '+967722222222',
      expiredRegistration.verificationCode,
    ),
    (error) => error.code === 'UNAUTHENTICATED',
  );
  assert.equal(hashRefreshToken(firstLogin.refreshToken).length, 64);
});

test('authentication rate limits enforce a fixed window', () => {
  const buckets = new Map();
  const limit = { limit: 2, windowMs: 1_000 };

  assert.equal(consumeRateLimit(buckets, 'hashed-ip-route', limit, 10), true);
  assert.equal(consumeRateLimit(buckets, 'hashed-ip-route', limit, 11), true);
  assert.equal(consumeRateLimit(buckets, 'hashed-ip-route', limit, 12), false);
  assert.equal(
    consumeRateLimit(buckets, 'hashed-ip-route', limit, 1_010),
    true,
  );
});
