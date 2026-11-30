import { SetMetadata } from '@nestjs/common';
import type { AuthRole } from '../application/identity.repository.js';

export const AUTH_ROLES_METADATA = 'identity:required-roles';
export const RESOURCE_OWNER_METADATA = 'identity:resource-owner';
export const VERIFIED_CONTACT_METADATA = 'identity:verified-contact';
export const AUTH_RATE_LIMIT_METADATA = 'identity:rate-limit';

export interface AuthRateLimitOptions {
  limit: number;
  windowMs: number;
}

export interface ResourceOwnerOptions {
  param: string;
  allowedRoles: AuthRole[];
}

export function RequireRoles(...roles: AuthRole[]) {
  return SetMetadata(AUTH_ROLES_METADATA, roles);
}

export function ResourceOwner(param: string, allowedRoles: AuthRole[] = []) {
  return SetMetadata(RESOURCE_OWNER_METADATA, { param, allowedRoles });
}

export function RequireVerifiedContact() {
  return SetMetadata(VERIFIED_CONTACT_METADATA, true);
}

export function AuthRateLimit(options: AuthRateLimitOptions) {
  return SetMetadata(AUTH_RATE_LIMIT_METADATA, options);
}
