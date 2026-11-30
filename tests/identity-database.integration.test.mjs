import assert from 'node:assert/strict';
import { randomInt } from 'node:crypto';
import test from 'node:test';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../apps/api/dist/generated/prisma/client.js';
import { hashRefreshToken } from '../apps/api/dist/modules/identity/application/auth-crypto.js';
import { IdentityAuthService } from '../apps/api/dist/modules/identity/application/identity-auth.service.js';
import { PrismaIdentityRepository } from '../apps/api/dist/modules/identity/infrastructure/prisma-identity.repository.js';

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

test(
  'PostgreSQL persists verified accounts and rotates/revokes refresh sessions',
  { skip: !testDatabaseUrl },
  async (t) => {
    const prisma = new PrismaClient({
      adapter: new PrismaPg({ connectionString: testDatabaseUrl }),
    });
    const repository = new PrismaIdentityRepository(prisma);
    const auth = new IdentityAuthService(
      repository,
      { deliver: async () => {} },
      {
        accessTokenSecret: 'postgres-integration-secret-with-32-bytes',
        exposeDevelopmentVerificationCode: true,
      },
    );
    const phone = `+1${randomInt(1_000_000_000, 10_000_000_000)}`;
    let userId;

    await t.after(async () => {
      if (userId) {
        await prisma.userRole.deleteMany({ where: { userId } });
        await prisma.user.delete({ where: { id: userId } });
      }
      await prisma.$disconnect();
    });

    const registration = await auth.register({
      phone,
      displayName: 'Authentication integration test',
      password: 'integration-password-12',
    });
    userId = registration.userId;
    await auth.verifyContact(phone, registration.verificationCode);

    const storedUser = await prisma.user.findUniqueOrThrow({
      where: { id: userId },
      include: { roles: true },
    });
    assert.notEqual(storedUser.passwordHash, 'integration-password-12');
    assert.match(storedUser.passwordHash, /^scrypt\$/);
    assert.ok(storedUser.phoneVerifiedAt);
    assert.deepEqual(
      storedUser.roles.map((role) => role.role),
      ['PLAYER'],
    );

    const login = await auth.login(phone, 'integration-password-12');
    const storedRefreshToken = await prisma.authRefreshToken.findUniqueOrThrow({
      where: { tokenHash: hashRefreshToken(login.refreshToken) },
    });
    assert.notEqual(storedRefreshToken.tokenHash, login.refreshToken);

    const rotated = await auth.refresh(login.refreshToken);
    const refreshRows = await prisma.authRefreshToken.findMany({
      where: { sessionId: storedRefreshToken.sessionId },
    });
    assert.equal(refreshRows.length, 2);
    const oldRefreshRow = refreshRows.find(
      (row) => row.tokenHash === hashRefreshToken(login.refreshToken),
    );
    const currentRefreshRow = refreshRows.find(
      (row) => row.tokenHash === hashRefreshToken(rotated.refreshToken),
    );
    assert.ok(oldRefreshRow?.revokedAt);
    assert.equal(
      oldRefreshRow?.replacedByHash,
      hashRefreshToken(rotated.refreshToken),
    );
    assert.equal(currentRefreshRow?.revokedAt, null);

    await assert.rejects(
      auth.refresh(login.refreshToken),
      (error) => error.code === 'UNAUTHENTICATED',
    );
    assert.equal(await auth.authenticateAccessToken(rotated.accessToken), null);
    const revokedSession = await prisma.authSession.findUniqueOrThrow({
      where: { id: storedRefreshToken.sessionId },
    });
    assert.ok(revokedSession.revokedAt);
  },
);
