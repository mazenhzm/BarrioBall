import {
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Req,
  UnauthorizedException,
  UseFilters,
  UseGuards,
  BadRequestException,
} from '@nestjs/common';
import type { AuthenticatedActor } from '../../identity/application/identity.repository.js';
import { AccessTokenGuard } from '../../identity/presentation/identity.guards.js';
import { TeamService } from '../application/team.service.js';
import { TeamManagementExceptionFilter } from './team-management-exception.filter.js';

interface AuthenticatedRequest {
  auth?: AuthenticatedActor;
}

function requireActor(request: AuthenticatedRequest): AuthenticatedActor {
  if (!request.auth) {
    throw new UnauthorizedException('Authentication is required.');
  }
  return request.auth;
}

function readObject(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new BadRequestException('Request body must be an object.');
  }
  return value as Record<string, unknown>;
}

function readUserId(body: unknown): string {
  const input = readObject(body);
  if (Object.keys(input).length !== 1 || typeof input.userId !== 'string') {
    throw new BadRequestException(
      'Request body must contain only a userId string.',
    );
  }
  return input.userId;
}

function readMembershipStatus(body: unknown): 'SUSPENDED' | 'REMOVED' {
  const input = readObject(body);
  if (
    Object.keys(input).length !== 1 ||
    (input.status !== 'SUSPENDED' && input.status !== 'REMOVED')
  ) {
    throw new BadRequestException(
      'Membership status must be SUSPENDED or REMOVED.',
    );
  }
  return input.status;
}

@Controller('teams')
@UseFilters(TeamManagementExceptionFilter)
export class TeamsController {
  private readonly teamService: TeamService;

  constructor(teamService: TeamService) {
    this.teamService = teamService;
  }

  @Get()
  listTeams() {
    return this.teamService.listTeams();
  }

  @Get(':teamId')
  async getTeam(@Param('teamId') teamId: string) {
    const team = await this.teamService.findTeam(teamId);
    if (!team) {
      throw new NotFoundException('Team was not found.');
    }
    return team;
  }

  @Post()
  @UseGuards(AccessTokenGuard)
  createTeam(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    return this.teamService.createTeam(requireActor(request).userId, body);
  }

  @Patch(':teamId')
  @UseGuards(AccessTokenGuard)
  updateTeam(
    @Param('teamId') teamId: string,
    @Req() request: AuthenticatedRequest,
    @Body() body: unknown,
  ) {
    return this.teamService.updateTeam(
      teamId,
      requireActor(request).userId,
      body,
    );
  }

  @Post(':teamId/join-requests')
  @UseGuards(AccessTokenGuard)
  requestToJoin(
    @Param('teamId') teamId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.teamService.requestToJoin(teamId, requireActor(request).userId);
  }

  @Get(':teamId/join-requests')
  @UseGuards(AccessTokenGuard)
  listPendingJoinRequests(
    @Param('teamId') teamId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.teamService.listPendingJoinRequests(
      teamId,
      requireActor(request).userId,
    );
  }

  @Post(':teamId/join-requests/:requestId/approve')
  @UseGuards(AccessTokenGuard)
  approveJoinRequest(
    @Param('teamId') teamId: string,
    @Param('requestId') requestId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.teamService.decideJoinRequest(
      teamId,
      requestId,
      requireActor(request).userId,
      'APPROVED',
    );
  }

  @Post(':teamId/join-requests/:requestId/reject')
  @UseGuards(AccessTokenGuard)
  rejectJoinRequest(
    @Param('teamId') teamId: string,
    @Param('requestId') requestId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.teamService.decideJoinRequest(
      teamId,
      requestId,
      requireActor(request).userId,
      'REJECTED',
    );
  }

  @Post(':teamId/leave')
  @UseGuards(AccessTokenGuard)
  leaveTeam(
    @Param('teamId') teamId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.teamService.leaveTeam(teamId, requireActor(request).userId);
  }

  @Post(':teamId/members/:userId/status')
  @UseGuards(AccessTokenGuard)
  changeMemberStatus(
    @Param('teamId') teamId: string,
    @Param('userId') userId: string,
    @Req() request: AuthenticatedRequest,
    @Body() body: unknown,
  ) {
    return this.teamService.changeMemberStatus(
      teamId,
      requireActor(request).userId,
      userId,
      readMembershipStatus(body),
    );
  }

  @Post(':teamId/members/:userId/restore')
  @UseGuards(AccessTokenGuard)
  restoreMember(
    @Param('teamId') teamId: string,
    @Param('userId') userId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.teamService.restoreMember(
      teamId,
      requireActor(request).userId,
      userId,
    );
  }

  @Post(':teamId/vice-captain')
  @UseGuards(AccessTokenGuard)
  appointViceCaptain(
    @Param('teamId') teamId: string,
    @Req() request: AuthenticatedRequest,
    @Body() body: unknown,
  ) {
    return this.teamService.appointViceCaptain(
      teamId,
      requireActor(request).userId,
      readUserId(body),
    );
  }

  @Delete(':teamId/vice-captain')
  @UseGuards(AccessTokenGuard)
  removeViceCaptain(
    @Param('teamId') teamId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.teamService.removeViceCaptain(
      teamId,
      requireActor(request).userId,
    );
  }

  @Post(':teamId/transfer-captain')
  @UseGuards(AccessTokenGuard)
  transferCaptain(
    @Param('teamId') teamId: string,
    @Req() request: AuthenticatedRequest,
    @Body() body: unknown,
  ) {
    return this.teamService.transferCaptain(
      teamId,
      requireActor(request).userId,
      readUserId(body),
    );
  }

  @Post(':teamId/archive')
  @UseGuards(AccessTokenGuard)
  archiveTeam(
    @Param('teamId') teamId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.teamService.archiveTeam(teamId, requireActor(request).userId);
  }
}
