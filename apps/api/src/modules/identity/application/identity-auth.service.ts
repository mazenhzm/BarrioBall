import { randomBytes } from 'node:crypto';
import {
  ACCESS_TOKEN_TTL_SECONDS,
  MAX_VERIFICATION_ATTEMPTS,
  REFRESH_TOKEN_TTL_MS,
  VERIFICATION_CODE_TTL_MS,
  generateVerificationCode,
  hashPassword,
  hashRefreshToken,
  hashVerificationCode,
  normalizePhone,
  signAccessToken,
  verifyAccessToken,
  verifyPassword,
} from './auth-crypto.js';
import {
  type AuthenticatedActor,
  type IdentityRepository,
  type IdentityUserRecord,
  type PublicIdentity,
} from './identity.repository.js';
import type { ContactVerificationPort } from './contact-verification.port.js';
import { IdentityAuthError } from './identity-auth.error.js';

const MIN_PASSWORD_LENGTH = 12;
const MAX_PASSWORD_LENGTH = 128;
const MAX_DISPLAY_NAME_LENGTH = 80;

export interface RegisterInput {
  phone: string;
  displayName: string;
  password: string;
}

export interface AuthConfiguration {
  accessTokenSecret: string;
  exposeDevelopmentVerificationCode: boolean;
  now?: () => Date;
}

export interface AuthTokens {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
  refreshToken: string;
  user: {
    id: string;
    phone: string;
    displayName: string;
    phoneVerified: boolean;
    roles: string[];
  };
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === 'P2002'
  );
}

function publicAuthUser(user: IdentityUserRecord): AuthTokens['user'] {
  return {
    id: user.id,
    phone: user.phone,
    displayName: user.displayName,
    phoneVerified: user.phoneVerifiedAt !== null,
    roles: user.roles,
  };
}

function actorAuthUser(actor: AuthenticatedActor): AuthTokens['user'] {
  return {
    id: actor.userId,
    phone: actor.phone,
    displayName: actor.displayName,
    phoneVerified: actor.phoneVerifiedAt !== null,
    roles: actor.roles,
  };
}

export class IdentityAuthService {
  private readonly now: () => Date;
  private readonly repository: IdentityRepository;
  private readonly verificationAdapter: ContactVerificationPort;
  private readonly configuration: AuthConfiguration;

  constructor(
    repository: IdentityRepository,
    verificationAdapter: ContactVerificationPort,
    configuration: AuthConfiguration,
  ) {
    this.repository = repository;
    this.verificationAdapter = verificationAdapter;
    this.configuration = configuration;
    if (Buffer.byteLength(configuration.accessTokenSecret, 'utf8') < 32) {
      throw new Error(
        'AUTH_ACCESS_TOKEN_SECRET must contain at least 32 bytes.',
      );
    }
    this.now = configuration.now ?? (() => new Date());
  }

  async register(input: RegisterInput): Promise<{
    userId: string;
    phoneVerified: false;
    verificationCode?: string;
  }> {
    const phone = this.parsePhone(input.phone);
    const displayName = input.displayName.trim();
    if (
      displayName.length === 0 ||
      displayName.length > MAX_DISPLAY_NAME_LENGTH
    ) {
      throw new IdentityAuthError('INVALID_INPUT', 'Display name is invalid.');
    }
    this.assertPassword(input.password);

    let user: IdentityUserRecord;
    try {
      user = await this.repository.createUser({
        phone,
        displayName,
        passwordHash: await hashPassword(input.password),
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new IdentityAuthError(
          'ACCOUNT_EXISTS',
          'An account already uses this phone number.',
        );
      }
      throw error;
    }

    const code = generateVerificationCode();
    await this.repository.issueVerificationChallenge(
      user.id,
      hashVerificationCode(this.configuration.accessTokenSecret, code),
      new Date(this.now().getTime() + VERIFICATION_CODE_TTL_MS),
      this.now(),
    );
    await this.verificationAdapter.deliver(phone, code);

    return {
      userId: user.id,
      phoneVerified: false,
      ...(this.configuration.exposeDevelopmentVerificationCode
        ? { verificationCode: code }
        : {}),
    };
  }

  async requestVerification(phoneInput: string): Promise<{
    accepted: true;
    verificationCode?: string;
  }> {
    const phone = this.parsePhone(phoneInput);
    const user = await this.repository.findUserByPhone(phone);
    if (user && user.phoneVerifiedAt === null) {
      const code = generateVerificationCode();
      await this.repository.issueVerificationChallenge(
        user.id,
        hashVerificationCode(this.configuration.accessTokenSecret, code),
        new Date(this.now().getTime() + VERIFICATION_CODE_TTL_MS),
        this.now(),
      );
      await this.verificationAdapter.deliver(phone, code);
      return {
        accepted: true,
        ...(this.configuration.exposeDevelopmentVerificationCode
          ? { verificationCode: code }
          : {}),
      };
    }
    return { accepted: true };
  }

  async verifyContact(phoneInput: string, code: string): Promise<void> {
    const phone = this.parsePhone(phoneInput);
    if (!/^\d{6}$/.test(code)) {
      throw new IdentityAuthError(
        'INVALID_INPUT',
        'Verification code is invalid.',
      );
    }
    const valid = await this.repository.verifyContact(
      phone,
      hashVerificationCode(this.configuration.accessTokenSecret, code),
      this.now(),
      MAX_VERIFICATION_ATTEMPTS,
    );
    if (!valid) {
      throw new IdentityAuthError(
        'UNAUTHENTICATED',
        'Verification code is invalid or expired.',
      );
    }
  }

  async login(phoneInput: string, password: string): Promise<AuthTokens> {
    const phone = this.parsePhone(phoneInput);
    if (
      typeof password !== 'string' ||
      password.length === 0 ||
      password.length > MAX_PASSWORD_LENGTH
    ) {
      throw new IdentityAuthError(
        'UNAUTHENTICATED',
        'Invalid phone number or password.',
      );
    }
    const user = await this.repository.findUserByPhone(phone);
    const passwordMatches = await verifyPassword(
      password,
      user?.passwordHash ?? null,
    );
    if (!user || !passwordMatches || user.status !== 'ACTIVE') {
      throw new IdentityAuthError(
        'UNAUTHENTICATED',
        'Invalid phone number or password.',
      );
    }
    return this.issueTokens(user.id, publicAuthUser(user));
  }

  async refresh(refreshToken: string): Promise<AuthTokens> {
    if (!this.isRefreshToken(refreshToken)) {
      throw new IdentityAuthError(
        'UNAUTHENTICATED',
        'Refresh token is invalid or expired.',
      );
    }
    const nextRefreshToken = randomBytes(32).toString('base64url');
    const rotated = await this.repository.rotateRefreshToken(
      hashRefreshToken(refreshToken),
      hashRefreshToken(nextRefreshToken),
      this.now(),
    );
    if (!rotated) {
      throw new IdentityAuthError(
        'UNAUTHENTICATED',
        'Refresh token is invalid or expired.',
      );
    }
    return this.issueRotatedTokens(rotated, nextRefreshToken);
  }

  async logout(refreshToken: string): Promise<void> {
    if (!this.isRefreshToken(refreshToken)) {
      throw new IdentityAuthError('INVALID_INPUT', 'Refresh token is invalid.');
    }
    await this.repository.revokeSessionByRefreshToken(
      hashRefreshToken(refreshToken),
      this.now(),
    );
  }

  async authenticateAccessToken(
    token: string,
  ): Promise<AuthenticatedActor | null> {
    const claims = verifyAccessToken(
      token,
      this.configuration.accessTokenSecret,
      this.now(),
    );
    if (!claims) {
      return null;
    }
    return this.repository.findActiveSession(
      claims.sid,
      claims.sub,
      this.now(),
    );
  }

  getPublicIdentity(userId: string): Promise<PublicIdentity | null> {
    return this.repository.findPublicIdentity(userId);
  }

  private async issueTokens(
    userId: string,
    user: AuthTokens['user'],
  ): Promise<AuthTokens> {
    const refreshToken = randomBytes(32).toString('base64url');
    const expiresAt = new Date(this.now().getTime() + REFRESH_TOKEN_TTL_MS);
    const sessionId = await this.repository.createSession(
      userId,
      hashRefreshToken(refreshToken),
      expiresAt,
    );
    const accessToken = signAccessToken(
      userId,
      sessionId,
      this.configuration.accessTokenSecret,
      this.now(),
    );
    return {
      accessToken,
      tokenType: 'Bearer',
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
      refreshToken,
      user,
    };
  }

  private issueRotatedTokens(
    rotated: { actor: AuthenticatedActor; sessionExpiresAt: Date },
    refreshToken: string,
  ): AuthTokens {
    const accessToken = signAccessToken(
      rotated.actor.userId,
      rotated.actor.sessionId,
      this.configuration.accessTokenSecret,
      this.now(),
    );
    return {
      accessToken,
      tokenType: 'Bearer',
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
      refreshToken,
      user: actorAuthUser(rotated.actor),
    };
  }

  private parsePhone(phone: string): string {
    try {
      return normalizePhone(phone);
    } catch (error) {
      if (error instanceof TypeError) {
        throw new IdentityAuthError('INVALID_INPUT', error.message);
      }
      throw error;
    }
  }

  private assertPassword(password: string): void {
    if (
      typeof password !== 'string' ||
      password.length < MIN_PASSWORD_LENGTH ||
      password.length > MAX_PASSWORD_LENGTH
    ) {
      throw new IdentityAuthError(
        'INVALID_INPUT',
        `Password must be ${MIN_PASSWORD_LENGTH}-${MAX_PASSWORD_LENGTH} characters.`,
      );
    }
  }

  private isRefreshToken(token: string): boolean {
    return typeof token === 'string' && /^[A-Za-z0-9_-]{43}$/.test(token);
  }
}
