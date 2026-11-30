import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { createHash } from 'node:crypto';
import { IdentityAuthService } from '../application/identity-auth.service.js';
import type {
  AuthenticatedActor,
  AuthRole,
} from '../application/identity.repository.js';
import {
  AUTH_RATE_LIMIT_METADATA,
  AUTH_ROLES_METADATA,
  RESOURCE_OWNER_METADATA,
  VERIFIED_CONTACT_METADATA,
  type AuthRateLimitOptions,
  type ResourceOwnerOptions,
} from './auth.decorators.js';

interface AuthenticatedRequest {
  headers: { authorization?: string };
  ip?: string;
  socket?: { remoteAddress?: string };
  params: Record<string, string | undefined>;
  auth?: AuthenticatedActor;
}

interface RateLimitBucket {
  count: number;
  resetsAt: number;
}

const MAX_RATE_LIMIT_BUCKETS = 10_000;

export function hasAnyRole(
  actor: AuthenticatedActor,
  roles: readonly AuthRole[],
): boolean {
  return roles.some((role) => actor.roles.includes(role));
}

export function canAccessResource(
  actor: AuthenticatedActor,
  ownerId: string,
  allowedRoles: readonly AuthRole[],
): boolean {
  return actor.userId === ownerId || hasAnyRole(actor, allowedRoles);
}

export function consumeRateLimit(
  buckets: Map<string, RateLimitBucket>,
  key: string,
  options: AuthRateLimitOptions,
  now: number,
): boolean {
  for (const [bucketKey, bucket] of buckets) {
    if (bucket.resetsAt <= now) {
      buckets.delete(bucketKey);
    }
  }

  const bucket = buckets.get(key);
  if (!bucket) {
    if (buckets.size >= MAX_RATE_LIMIT_BUCKETS) {
      return false;
    }
    buckets.set(key, { count: 1, resetsAt: now + options.windowMs });
    return true;
  }
  if (bucket.count >= options.limit) {
    return false;
  }
  bucket.count += 1;
  return true;
}

@Injectable()
export class AuthRateLimitGuard implements CanActivate {
  private readonly buckets = new Map<string, RateLimitBucket>();
  private readonly reflector: Reflector;

  constructor(reflector: Reflector) {
    this.reflector = reflector;
  }

  canActivate(context: ExecutionContext): boolean {
    const options = this.reflector.getAllAndOverride<AuthRateLimitOptions>(
      AUTH_RATE_LIMIT_METADATA,
      [context.getHandler(), context.getClass()],
    );
    if (!options) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const address = request.ip ?? request.socket?.remoteAddress ?? 'unknown';
    const hashedAddress = createHash('sha256').update(address).digest('hex');
    const key = `${context.getClass().name}:${context.getHandler().name}:${hashedAddress}`;
    if (!consumeRateLimit(this.buckets, key, options, Date.now())) {
      throw new HttpException(
        'Too many authentication requests.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    return true;
  }
}

@Injectable()
export class AccessTokenGuard implements CanActivate {
  private readonly authService: IdentityAuthService;

  constructor(authService: IdentityAuthService) {
    this.authService = authService;
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const match = /^Bearer ([A-Za-z0-9._-]+)$/.exec(
      request.headers.authorization ?? '',
    );
    if (!match) {
      throw new UnauthorizedException('A valid access token is required.');
    }
    const actor = await this.authService.authenticateAccessToken(match[1]);
    if (!actor) {
      throw new UnauthorizedException('A valid access token is required.');
    }
    request.auth = actor;
    return true;
  }
}

@Injectable()
export class RolesGuard implements CanActivate {
  private readonly reflector: Reflector;

  constructor(reflector: Reflector) {
    this.reflector = reflector;
  }

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<AuthRole[]>(
      AUTH_ROLES_METADATA,
      [context.getHandler(), context.getClass()],
    );
    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!request.auth) {
      throw new UnauthorizedException('Authentication is required.');
    }
    if (!hasAnyRole(request.auth, requiredRoles)) {
      throw new ForbiddenException('The required role is missing.');
    }
    return true;
  }
}

@Injectable()
export class ResourceOwnerGuard implements CanActivate {
  private readonly reflector: Reflector;

  constructor(reflector: Reflector) {
    this.reflector = reflector;
  }

  canActivate(context: ExecutionContext): boolean {
    const policy = this.reflector.getAllAndOverride<ResourceOwnerOptions>(
      RESOURCE_OWNER_METADATA,
      [context.getHandler(), context.getClass()],
    );
    if (!policy) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const actor = request.auth;
    if (!actor) {
      throw new UnauthorizedException('Authentication is required.');
    }
    const ownerId = request.params[policy.param];
    if (!ownerId || !canAccessResource(actor, ownerId, policy.allowedRoles)) {
      throw new ForbiddenException(
        'The resource is not owned by this account.',
      );
    }
    return true;
  }
}

@Injectable()
export class VerifiedContactGuard implements CanActivate {
  private readonly reflector: Reflector;

  constructor(reflector: Reflector) {
    this.reflector = reflector;
  }

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<boolean>(
      VERIFIED_CONTACT_METADATA,
      [context.getHandler(), context.getClass()],
    );
    if (!required) {
      return true;
    }
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!request.auth) {
      throw new UnauthorizedException('Authentication is required.');
    }
    if (!request.auth.phoneVerifiedAt) {
      throw new ForbiddenException('Contact verification is required.');
    }
    return true;
  }
}
