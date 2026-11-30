import {
  Controller,
  Get,
  NotFoundException,
  Param,
  Patch,
  Body,
  Req,
  UnauthorizedException,
  UseFilters,
  UseGuards,
} from '@nestjs/common';
import type { AuthenticatedActor } from '../../identity/application/identity.repository.js';
import { AccessTokenGuard } from '../../identity/presentation/identity.guards.js';
import { PlayerProfileService } from '../application/player-profile.service.js';
import { PlayerProfileExceptionFilter } from './player-profile-exception.filter.js';

interface AuthenticatedRequest {
  auth?: AuthenticatedActor;
}

function isUserId(value: string): boolean {
  return /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(value);
}

function requireActor(request: AuthenticatedRequest): AuthenticatedActor {
  if (!request.auth) {
    throw new UnauthorizedException('Authentication is required.');
  }
  return request.auth;
}

@Controller('players')
@UseFilters(PlayerProfileExceptionFilter)
export class PlayerProfilesController {
  private readonly profileService: PlayerProfileService;

  constructor(profileService: PlayerProfileService) {
    this.profileService = profileService;
  }

  @Get('me')
  @UseGuards(AccessTokenGuard)
  getOwnProfile(@Req() request: AuthenticatedRequest) {
    return this.profileService.getOwn(requireActor(request).userId);
  }

  @Patch('me')
  @UseGuards(AccessTokenGuard)
  updateOwnProfile(
    @Req() request: AuthenticatedRequest,
    @Body() body: unknown,
  ) {
    return this.profileService.updateOwn(requireActor(request).userId, body);
  }

  @Get(':id')
  async getPublicProfile(@Param('id') id: string) {
    if (!isUserId(id)) {
      throw new NotFoundException('Player profile was not found.');
    }
    const profile = await this.profileService.getPublic(id);
    if (!profile) {
      throw new NotFoundException('Player profile was not found.');
    }
    return profile;
  }
}
