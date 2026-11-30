export const AUTH_ROLES = [
  'PLAYER',
  'REFEREE',
  'FIELD_OWNER',
  'PLATFORM_ADMIN',
  'FINANCE_REVIEWER',
] as const;

export type AuthRole = (typeof AUTH_ROLES)[number];
export type IdentityAccountStatus = 'ACTIVE' | 'SUSPENDED';

export interface IdentityUserRecord {
  id: string;
  phone: string;
  displayName: string;
  passwordHash: string | null;
  status: IdentityAccountStatus;
  phoneVerifiedAt: Date | null;
  roles: AuthRole[];
}

export interface AuthenticatedActor {
  userId: string;
  sessionId: string;
  phone: string;
  displayName: string;
  status: IdentityAccountStatus;
  phoneVerifiedAt: Date | null;
  roles: AuthRole[];
}

export interface PublicIdentity {
  id: string;
  displayName: string;
}

export interface IdentityRepository {
  createUser(input: {
    phone: string;
    displayName: string;
    passwordHash: string;
  }): Promise<IdentityUserRecord>;
  findUserByPhone(phone: string): Promise<IdentityUserRecord | null>;
  issueVerificationChallenge(
    userId: string,
    codeHash: string,
    expiresAt: Date,
    now: Date,
  ): Promise<void>;
  verifyContact(
    phone: string,
    codeHash: string,
    now: Date,
    maxAttempts: number,
  ): Promise<boolean>;
  createSession(
    userId: string,
    refreshTokenHash: string,
    expiresAt: Date,
  ): Promise<string>;
  rotateRefreshToken(
    oldTokenHash: string,
    newTokenHash: string,
    now: Date,
  ): Promise<{ actor: AuthenticatedActor; sessionExpiresAt: Date } | null>;
  revokeSessionByRefreshToken(tokenHash: string, now: Date): Promise<void>;
  findActiveSession(
    sessionId: string,
    userId: string,
    now: Date,
  ): Promise<AuthenticatedActor | null>;
  findPublicIdentity(userId: string): Promise<PublicIdentity | null>;
}
