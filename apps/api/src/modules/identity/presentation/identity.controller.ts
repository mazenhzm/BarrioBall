import {
  BadRequestException,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  Post,
  Body,
  Req,
  UnauthorizedException,
  UseFilters,
  UseGuards,
} from '@nestjs/common';
import {
  AuthRateLimit,
  RequireRoles,
  RequireVerifiedContact,
  ResourceOwner,
} from './auth.decorators.js';
import {
  AccessTokenGuard,
  AuthRateLimitGuard,
  ResourceOwnerGuard,
  RolesGuard,
  VerifiedContactGuard,
} from './identity.guards.js';
import { IdentityAuthService } from '../application/identity-auth.service.js';
import type { AuthenticatedActor } from '../application/identity.repository.js';
import { IdentityAuthExceptionFilter } from './identity-auth-exception.filter.js';

const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;

interface AuthenticatedRequest {
  auth?: AuthenticatedActor;
}

function readObject(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new BadRequestException('Request body must be an object.');
  }
  return value as Record<string, unknown>;
}

function assertOnlyKeys(
  input: Record<string, unknown>,
  allowedKeys: readonly string[],
): void {
  if (Object.keys(input).some((key) => !allowedKeys.includes(key))) {
    throw new BadRequestException('Request contains unsupported fields.');
  }
}

function readString(input: Record<string, unknown>, key: string): string {
  const value = input[key];
  if (typeof value !== 'string') {
    throw new BadRequestException(`${key} must be a string.`);
  }
  return value;
}

@Controller('identity')
@UseFilters(IdentityAuthExceptionFilter)
export class IdentityController {
  constructor(private readonly authService: IdentityAuthService) {}

  @Post('register')
  @UseGuards(AuthRateLimitGuard)
  @AuthRateLimit({ limit: 5, windowMs: FIFTEEN_MINUTES_MS })
  register(@Body() body: unknown) {
    const input = readObject(body);
    assertOnlyKeys(input, ['phone', 'displayName', 'password']);
    return this.authService.register({
      phone: readString(input, 'phone'),
      displayName: readString(input, 'displayName'),
      password: readString(input, 'password'),
    });
  }

  @Post('verification/request')
  @HttpCode(HttpStatus.ACCEPTED)
  @UseGuards(AuthRateLimitGuard)
  @AuthRateLimit({ limit: 3, windowMs: 60 * 60 * 1000 })
  requestVerification(@Body() body: unknown) {
    const input = readObject(body);
    assertOnlyKeys(input, ['phone']);
    return this.authService.requestVerification(readString(input, 'phone'));
  }

  @Post('verification/confirm')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AuthRateLimitGuard)
  @AuthRateLimit({ limit: 5, windowMs: FIFTEEN_MINUTES_MS })
  async verifyContact(@Body() body: unknown) {
    const input = readObject(body);
    assertOnlyKeys(input, ['phone', 'code']);
    await this.authService.verifyContact(
      readString(input, 'phone'),
      readString(input, 'code'),
    );
    return { verified: true };
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AuthRateLimitGuard)
  @AuthRateLimit({ limit: 10, windowMs: FIFTEEN_MINUTES_MS })
  login(@Body() body: unknown) {
    const input = readObject(body);
    assertOnlyKeys(input, ['phone', 'password']);
    return this.authService.login(
      readString(input, 'phone'),
      readString(input, 'password'),
    );
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AuthRateLimitGuard)
  @AuthRateLimit({ limit: 30, windowMs: 60 * 1000 })
  refresh(@Body() body: unknown) {
    const input = readObject(body);
    assertOnlyKeys(input, ['refreshToken']);
    return this.authService.refresh(readString(input, 'refreshToken'));
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(AuthRateLimitGuard)
  @AuthRateLimit({ limit: 30, windowMs: 60 * 1000 })
  async logout(@Body() body: unknown): Promise<void> {
    const input = readObject(body);
    assertOnlyKeys(input, ['refreshToken']);
    await this.authService.logout(readString(input, 'refreshToken'));
  }

  @Get('me')
  @UseGuards(AccessTokenGuard)
  currentUser(@Req() request: AuthenticatedRequest) {
    if (!request.auth) {
      throw new UnauthorizedException('Authentication is required.');
    }
    return {
      id: request.auth.userId,
      phone: request.auth.phone,
      displayName: request.auth.displayName,
      phoneVerified: request.auth.phoneVerifiedAt !== null,
      roles: request.auth.roles,
    };
  }

  @Get('users/:userId')
  @UseGuards(AccessTokenGuard, ResourceOwnerGuard)
  @ResourceOwner('userId', ['PLATFORM_ADMIN'])
  async getUser(
    @Param('userId') userId: string,
  ): Promise<{ id: string; displayName: string }> {
    const identity = await this.authService.getPublicIdentity(userId);
    if (!identity) {
      throw new NotFoundException('User not found.');
    }
    return identity;
  }

  @Get('admin/users/:userId')
  @UseGuards(AccessTokenGuard, RolesGuard, VerifiedContactGuard)
  @RequireRoles('PLATFORM_ADMIN')
  @RequireVerifiedContact()
  async getAdminUser(
    @Param('userId') userId: string,
  ): Promise<{ id: string; displayName: string }> {
    const identity = await this.authService.getPublicIdentity(userId);
    if (!identity) {
      throw new NotFoundException('User not found.');
    }
    return identity;
  }
}
