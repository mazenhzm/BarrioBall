import { Prisma, PrismaClient } from '../../../generated/prisma/client.ts';
import { equalHexDigest } from '../application/auth-crypto.ts';
import {
  type AuthenticatedActor,
  type AuthRole,
  type IdentityRepository,
  type IdentityUserRecord,
  type PublicIdentity,
} from '../application/identity.repository.ts';

type UserWithRoles = Prisma.UserGetPayload<{ include: { roles: true } }>;
type RefreshTokenWithActor = Prisma.AuthRefreshTokenGetPayload<{
  include: {
    session: {
      include: {
        user: { include: { roles: true } };
      };
    };
  };
}>;

function requiredPhone(phone: string | null): string {
  if (!phone) {
    throw new Error('An authenticated user must have a phone number.');
  }
  return phone;
}

function mapUser(user: UserWithRoles): IdentityUserRecord {
  return {
    id: user.id,
    phone: requiredPhone(user.phone),
    displayName: user.displayName,
    passwordHash: user.passwordHash,
    status: user.status,
    phoneVerifiedAt: user.phoneVerifiedAt,
    roles: user.roles.map((role) => role.role as AuthRole),
  };
}

function mapActor(token: RefreshTokenWithActor): AuthenticatedActor {
  const { session } = token;
  const { user } = session;
  return {
    userId: user.id,
    sessionId: session.id,
    phone: requiredPhone(user.phone),
    displayName: user.displayName,
    status: user.status,
    phoneVerifiedAt: user.phoneVerifiedAt,
    roles: user.roles.map((role) => role.role as AuthRole),
  };
}

export class PrismaIdentityRepository implements IdentityRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async createUser(input: {
    phone: string;
    displayName: string;
    passwordHash: string;
  }): Promise<IdentityUserRecord> {
    const user = await this.prisma.user.create({
      data: {
        phone: input.phone,
        displayName: input.displayName,
        passwordHash: input.passwordHash,
        roles: { create: { role: 'PLAYER' } },
      },
      include: { roles: true },
    });
    return mapUser(user);
  }

  async findUserByPhone(phone: string): Promise<IdentityUserRecord | null> {
    const user = await this.prisma.user.findUnique({
      where: { phone },
      include: { roles: true },
    });
    return user ? mapUser(user) : null;
  }

  async issueVerificationChallenge(
    userId: string,
    codeHash: string,
    expiresAt: Date,
    now: Date,
  ): Promise<void> {
    await this.prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw`
        SELECT "id" FROM "users" WHERE "id" = ${userId}::uuid FOR UPDATE
      `;
      await transaction.contactVerificationChallenge.updateMany({
        where: { userId, consumedAt: null },
        data: { consumedAt: now },
      });
      await transaction.contactVerificationChallenge.create({
        data: { userId, codeHash, expiresAt },
      });
    });
  }

  async verifyContact(
    phone: string,
    codeHash: string,
    now: Date,
    maxAttempts: number,
  ): Promise<boolean> {
    return this.prisma.$transaction(async (transaction) => {
      const user = await transaction.user.findUnique({
        where: { phone },
        select: { id: true, phoneVerifiedAt: true },
      });
      if (!user) {
        return false;
      }

      const challenge =
        await transaction.contactVerificationChallenge.findFirst({
          where: { userId: user.id, consumedAt: null },
          orderBy: { createdAt: 'desc' },
        });
      if (!challenge || challenge.attempts >= maxAttempts) {
        return false;
      }
      if (challenge.expiresAt <= now) {
        await transaction.contactVerificationChallenge.updateMany({
          where: { id: challenge.id, consumedAt: null },
          data: { consumedAt: now },
        });
        return false;
      }

      if (!equalHexDigest(challenge.codeHash, codeHash)) {
        await transaction.contactVerificationChallenge.updateMany({
          where: {
            id: challenge.id,
            consumedAt: null,
            attempts: { lt: maxAttempts },
          },
          data: { attempts: { increment: 1 } },
        });
        return false;
      }

      const consumed =
        await transaction.contactVerificationChallenge.updateMany({
          where: {
            id: challenge.id,
            consumedAt: null,
            attempts: { lt: maxAttempts },
            expiresAt: { gt: now },
          },
          data: { consumedAt: now },
        });
      if (consumed.count !== 1) {
        return false;
      }
      await transaction.user.update({
        where: { id: user.id },
        data: { phoneVerifiedAt: user.phoneVerifiedAt ?? now },
      });
      return true;
    });
  }

  async createSession(
    userId: string,
    refreshTokenHash: string,
    expiresAt: Date,
  ): Promise<string> {
    const session = await this.prisma.authSession.create({
      data: {
        userId,
        expiresAt,
        refreshTokens: {
          create: {
            tokenHash: refreshTokenHash,
            expiresAt,
          },
        },
      },
      select: { id: true },
    });
    return session.id;
  }

  async rotateRefreshToken(
    oldTokenHash: string,
    newTokenHash: string,
    now: Date,
  ): Promise<{ actor: AuthenticatedActor; sessionExpiresAt: Date } | null> {
    return this.prisma.$transaction(async (transaction) => {
      const token = await transaction.authRefreshToken.findUnique({
        where: { tokenHash: oldTokenHash },
        include: {
          session: {
            include: { user: { include: { roles: true } } },
          },
        },
      });
      if (!token) {
        return null;
      }

      const session = token.session;
      if (
        token.revokedAt !== null ||
        token.expiresAt <= now ||
        session.revokedAt !== null ||
        session.expiresAt <= now ||
        session.user.status !== 'ACTIVE'
      ) {
        await transaction.authSession.updateMany({
          where: { id: session.id, revokedAt: null },
          data: { revokedAt: now },
        });
        return null;
      }

      const consumed = await transaction.authRefreshToken.updateMany({
        where: {
          id: token.id,
          revokedAt: null,
          expiresAt: { gt: now },
        },
        data: { revokedAt: now, replacedByHash: newTokenHash },
      });
      if (consumed.count !== 1) {
        await transaction.authSession.updateMany({
          where: { id: session.id, revokedAt: null },
          data: { revokedAt: now },
        });
        return null;
      }

      await transaction.authRefreshToken.create({
        data: {
          sessionId: session.id,
          tokenHash: newTokenHash,
          expiresAt: session.expiresAt,
        },
      });
      return {
        actor: mapActor(token),
        sessionExpiresAt: session.expiresAt,
      };
    });
  }

  async revokeSessionByRefreshToken(
    tokenHash: string,
    now: Date,
  ): Promise<void> {
    const token = await this.prisma.authRefreshToken.findUnique({
      where: { tokenHash },
      select: { sessionId: true },
    });
    if (!token) {
      return;
    }
    await this.prisma.authSession.updateMany({
      where: { id: token.sessionId, revokedAt: null },
      data: { revokedAt: now },
    });
  }

  async findActiveSession(
    sessionId: string,
    userId: string,
    now: Date,
  ): Promise<AuthenticatedActor | null> {
    const session = await this.prisma.authSession.findFirst({
      where: {
        id: sessionId,
        userId,
        revokedAt: null,
        expiresAt: { gt: now },
        user: { status: 'ACTIVE', phone: { not: null } },
      },
      include: { user: { include: { roles: true } } },
    });
    if (!session) {
      return null;
    }
    return {
      userId: session.user.id,
      sessionId: session.id,
      phone: requiredPhone(session.user.phone),
      displayName: session.user.displayName,
      status: session.user.status,
      phoneVerifiedAt: session.user.phoneVerifiedAt,
      roles: session.user.roles.map((role) => role.role as AuthRole),
    };
  }

  async findPublicIdentity(userId: string): Promise<PublicIdentity | null> {
    return this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, displayName: true },
    });
  }
}
