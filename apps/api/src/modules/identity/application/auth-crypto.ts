import {
  createHash,
  createHmac,
  randomBytes,
  randomInt,
  scrypt,
  timingSafeEqual,
} from 'node:crypto';

const PASSWORD_KEY_LENGTH = 32;
const PASSWORD_COST = 32_768;
const PASSWORD_BLOCK_SIZE = 8;
const PASSWORD_PARALLELISM = 1;
const PASSWORD_MAX_MEMORY = 64 * 1024 * 1024;
const ACCESS_TOKEN_ISSUER = 'barrioball-api';
const ACCESS_TOKEN_AUDIENCE = 'barrioball-client';

export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
export const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const VERIFICATION_CODE_TTL_MS = 10 * 60 * 1000;
export const MAX_VERIFICATION_ATTEMPTS = 5;

export interface AccessTokenClaims {
  sub: string;
  sid: string;
  iat: number;
  exp: number;
  iss: string;
  aud: string;
}

function scryptAsync(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(
      password,
      salt,
      PASSWORD_KEY_LENGTH,
      {
        N: PASSWORD_COST,
        r: PASSWORD_BLOCK_SIZE,
        p: PASSWORD_PARALLELISM,
        maxmem: PASSWORD_MAX_MEMORY,
      },
      (error, key) => {
        if (error) {
          reject(error);
          return;
        }
        resolve(key);
      },
    );
  });
}

export function normalizePhone(phone: string): string {
  const normalized = phone.trim();
  if (!/^\+[1-9]\d{7,14}$/.test(normalized)) {
    throw new TypeError('Phone number must use international E.164 format.');
  }
  return normalized;
}

export function generateVerificationCode(): string {
  return randomInt(100_000, 1_000_000).toString();
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scryptAsync(password, salt);
  return [
    'scrypt',
    PASSWORD_COST,
    PASSWORD_BLOCK_SIZE,
    PASSWORD_PARALLELISM,
    salt.toString('base64url'),
    key.toString('base64url'),
  ].join('$');
}

export async function verifyPassword(
  password: string,
  encodedHash: string | null,
): Promise<boolean> {
  if (!encodedHash) {
    await scryptAsync(password, Buffer.alloc(16));
    return false;
  }

  const [algorithm, cost, blockSize, parallelism, encodedSalt, encodedKey] =
    encodedHash.split('$');
  if (
    algorithm !== 'scrypt' ||
    Number(cost) !== PASSWORD_COST ||
    Number(blockSize) !== PASSWORD_BLOCK_SIZE ||
    Number(parallelism) !== PASSWORD_PARALLELISM ||
    !encodedSalt ||
    !encodedKey
  ) {
    return false;
  }

  const salt = Buffer.from(encodedSalt, 'base64url');
  const expectedKey = Buffer.from(encodedKey, 'base64url');
  if (salt.length !== 16 || expectedKey.length !== PASSWORD_KEY_LENGTH) {
    return false;
  }
  const actualKey = await scryptAsync(password, salt);
  return timingSafeEqual(actualKey, expectedKey);
}

export function hashRefreshToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function hashVerificationCode(secret: string, code: string): string {
  return createHmac('sha256', secret)
    .update('contact-verification\0')
    .update(code)
    .digest('hex');
}

export function equalHexDigest(left: string, right: string): boolean {
  if (!/^[\da-f]{64}$/i.test(left) || !/^[\da-f]{64}$/i.test(right)) {
    return false;
  }
  return timingSafeEqual(Buffer.from(left, 'hex'), Buffer.from(right, 'hex'));
}

export function signAccessToken(
  userId: string,
  sessionId: string,
  secret: string,
  now: Date,
): string {
  const issuedAt = Math.floor(now.getTime() / 1000);
  const payload: AccessTokenClaims = {
    sub: userId,
    sid: sessionId,
    iat: issuedAt,
    exp: issuedAt + ACCESS_TOKEN_TTL_SECONDS,
    iss: ACCESS_TOKEN_ISSUER,
    aud: ACCESS_TOKEN_AUDIENCE,
  };
  const unsigned = `${Buffer.from(
    JSON.stringify({ alg: 'HS256', typ: 'JWT' }),
  ).toString(
    'base64url',
  )}.${Buffer.from(JSON.stringify(payload)).toString('base64url')}`;
  const signature = createHmac('sha256', secret)
    .update(unsigned)
    .digest('base64url');
  return `${unsigned}.${signature}`;
}

export function verifyAccessToken(
  token: string,
  secret: string,
  now: Date,
): AccessTokenClaims | null {
  const parts = token.split('.');
  if (parts.length !== 3 || parts.some((part) => part.length === 0)) {
    return null;
  }

  let header: unknown;
  let payload: unknown;
  try {
    header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
  } catch {
    return null;
  }

  if (
    typeof header !== 'object' ||
    header === null ||
    !('alg' in header) ||
    header.alg !== 'HS256' ||
    typeof payload !== 'object' ||
    payload === null
  ) {
    return null;
  }

  const unsigned = `${parts[0]}.${parts[1]}`;
  const expected = createHmac('sha256', secret).update(unsigned).digest();
  const actual = Buffer.from(parts[2], 'base64url');
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    return null;
  }

  const claims = payload as Partial<AccessTokenClaims>;
  const nowSeconds = Math.floor(now.getTime() / 1000);
  if (
    typeof claims.sub !== 'string' ||
    typeof claims.sid !== 'string' ||
    typeof claims.iat !== 'number' ||
    typeof claims.exp !== 'number' ||
    claims.iss !== ACCESS_TOKEN_ISSUER ||
    claims.aud !== ACCESS_TOKEN_AUDIENCE ||
    claims.exp <= nowSeconds ||
    claims.iat > nowSeconds + 30 ||
    claims.exp <= claims.iat ||
    claims.exp - claims.iat > ACCESS_TOKEN_TTL_SECONDS
  ) {
    return null;
  }
  return claims as AccessTokenClaims;
}
