import { Prisma, PrismaClient } from '../../../generated/prisma/client.js';
import {
  Team,
  TeamJoinRequest,
  TeamMembership,
  appointTeamViceCaptain as assignVice,
  removeTeamViceCaptain as unassignVice,
  transferTeamCaptain as captainTransition,
} from '../domain/team.entity.js';
import { TeamManagementError } from '../application/team.error.js';
import type {
  CreateTeamData,
  TeamJoinRequestView,
  TeamPage,
  TeamRepository,
  TeamSummary,
  TeamUpdateData,
} from '../application/team.repository.js';

const teamPageInclude = {
  memberships: {
    where: { status: 'ACTIVE' },
    include: { user: { select: { id: true, displayName: true } } },
    orderBy: { joinedAt: 'asc' },
  },
} satisfies Prisma.TeamInclude;

const joinRequestInclude = {
  user: { select: { displayName: true } },
} satisfies Prisma.TeamJoinRequestInclude;

type TeamWithMembers = Prisma.TeamGetPayload<{
  include: typeof teamPageInclude;
}>;
type JoinRequestWithUser = Prisma.TeamJoinRequestGetPayload<{
  include: typeof joinRequestInclude;
}>;
type DatabaseClient = Prisma.TransactionClient | PrismaClient;
type LockedTeam = { id: string; status: 'ACTIVE' | 'ARCHIVED' };

function mapTeamPage(record: TeamWithMembers): TeamPage {
  const team = new Team({
    id: record.id,
    name: record.name,
    slug: record.slug,
    status: record.status,
    createdByUserId: record.createdByUserId,
    city: record.city,
  });
  return {
    id: team.id,
    name: team.name,
    slug: team.slug,
    city: team.city,
    status: team.status,
    createdAt: record.createdAt,
    memberCount: record.memberships.length,
    members: record.memberships.map((membership) => ({
      userId: membership.user.id,
      displayName: membership.user.displayName,
      role: membership.role,
    })),
  };
}

function mapJoinRequest(record: JoinRequestWithUser): TeamJoinRequestView {
  return {
    id: record.id,
    teamId: record.teamId,
    userId: record.userId,
    displayName: record.user.displayName,
    status: record.status,
    requestedAt: record.requestedAt,
  };
}

async function findTeamPage(
  client: DatabaseClient,
  teamId: string,
): Promise<TeamPage | null> {
  const record = await client.team.findUnique({
    where: { id: teamId },
    include: teamPageInclude,
  });
  return record ? mapTeamPage(record) : null;
}

async function lockTeam(
  transaction: Prisma.TransactionClient,
  teamId: string,
): Promise<LockedTeam> {
  const teams = await transaction.$queryRaw<LockedTeam[]>`
    SELECT "id", "status"
    FROM "teams"
    WHERE "id" = ${teamId}::uuid
    FOR UPDATE
  `;
  const team = teams[0];
  if (!team) {
    throw new TeamManagementError('NOT_FOUND', 'Team was not found.');
  }
  return team;
}

function requireActiveTeam(team: LockedTeam): void {
  if (team.status !== 'ACTIVE') {
    throw new TeamManagementError(
      'CONFLICT',
      'This team is archived and cannot accept this change.',
    );
  }
}

async function requireManager(
  transaction: Prisma.TransactionClient,
  teamId: string,
  userId: string,
  allowedRoles: readonly ('CAPTAIN' | 'VICE_CAPTAIN')[],
) {
  const membership = await transaction.teamMembership.findFirst({
    where: { teamId, userId, status: 'ACTIVE' },
  });
  if (!membership || !allowedRoles.some((role) => role === membership.role)) {
    throw new TeamManagementError(
      'FORBIDDEN',
      'An active captain or vice-captain membership is required.',
    );
  }
  return membership;
}

async function requireCaptain(
  transaction: Prisma.TransactionClient,
  teamId: string,
  userId: string,
) {
  const membership = await requireManager(transaction, teamId, userId, [
    'CAPTAIN',
  ]);
  return membership;
}

async function requireActiveUser(
  transaction: Prisma.TransactionClient,
  userId: string,
): Promise<void> {
  const user = await transaction.user.findUnique({
    where: { id: userId },
    select: { status: true },
  });
  if (!user || user.status !== 'ACTIVE') {
    throw new TeamManagementError(
      'FORBIDDEN',
      'An active account is required for this team action.',
    );
  }
}

function errorCode(error: unknown): string | null {
  if (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof error.code === 'string'
  ) {
    return error.code;
  }
  return null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function errorMessage(error: unknown): string {
  if (!(error instanceof Error)) {
    return '';
  }
  const details = [error.message];
  if ('meta' in error && isRecord(error.meta)) {
    for (const key of ['constraint', 'database_error', 'message']) {
      const value = error.meta[key];
      if (typeof value === 'string') {
        details.push(value);
      }
    }
  }
  return details.join(' ');
}

async function mapTeamPersistenceErrors<T>(
  operation: () => Promise<T>,
): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    const code = errorCode(error);
    const message = errorMessage(error);
    if (
      code === 'P2002' ||
      code === 'P2004' ||
      code === 'P2034' ||
      message.includes('team_memberships_active_limit') ||
      message.includes('team_active_captain_required') ||
      message.includes('team_membership_identity_immutable') ||
      message.includes('team_memberships_active_captain_key') ||
      message.includes('team_memberships_active_vice_captain_key') ||
      message.includes('team_join_requests_pending_member_key') ||
      message.includes('team_join_request_active_team_required') ||
      message.includes('team_join_request_terminal')
    ) {
      throw new TeamManagementError(
        'CONFLICT',
        'A concurrent change or team rule prevents this operation.',
      );
    }
    if (code === 'P2025') {
      throw new TeamManagementError('NOT_FOUND', 'Team record was not found.');
    }
    throw error;
  }
}

export class PrismaTeamRepository implements TeamRepository {
  private readonly prisma: PrismaClient;

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  async createTeam(input: CreateTeamData): Promise<TeamPage> {
    return mapTeamPersistenceErrors(() =>
      this.prisma.$transaction(async (transaction) => {
        await requireActiveUser(transaction, input.creatorUserId);
        const team = await transaction.team.create({
          data: {
            name: input.name,
            slug: input.slug,
            city: input.city,
            createdByUserId: input.creatorUserId,
          },
        });
        const created = await findTeamPage(transaction, team.id);
        if (!created) {
          throw new TeamManagementError(
            'NOT_FOUND',
            'Created team could not be loaded.',
          );
        }
        return created;
      }),
    );
  }

  async listActiveTeams(): Promise<TeamSummary[]> {
    const records = await this.prisma.team.findMany({
      where: { status: 'ACTIVE' },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      take: 100,
      select: {
        id: true,
        name: true,
        slug: true,
        city: true,
        status: true,
        createdAt: true,
        _count: {
          select: { memberships: { where: { status: 'ACTIVE' } } },
        },
      },
    });
    return records.map((record) => ({
      id: record.id,
      name: record.name,
      slug: record.slug,
      city: record.city,
      status: record.status,
      createdAt: record.createdAt,
      memberCount: record._count.memberships,
    }));
  }

  findTeam(teamId: string): Promise<TeamPage | null> {
    return findTeamPage(this.prisma, teamId);
  }

  async updateTeam(
    teamId: string,
    actorUserId: string,
    input: TeamUpdateData,
  ): Promise<TeamPage> {
    return mapTeamPersistenceErrors(() =>
      this.prisma.$transaction(async (transaction) => {
        const team = await lockTeam(transaction, teamId);
        requireActiveTeam(team);
        await requireManager(transaction, teamId, actorUserId, [
          'CAPTAIN',
          'VICE_CAPTAIN',
        ]);
        await transaction.team.update({ where: { id: teamId }, data: input });
        const updated = await findTeamPage(transaction, teamId);
        if (!updated) {
          throw new TeamManagementError('NOT_FOUND', 'Team was not found.');
        }
        return updated;
      }),
    );
  }

  async requestToJoin(
    teamId: string,
    userId: string,
  ): Promise<TeamJoinRequestView> {
    return mapTeamPersistenceErrors(() =>
      this.prisma.$transaction(async (transaction) => {
        const team = await lockTeam(transaction, teamId);
        requireActiveTeam(team);
        await requireActiveUser(transaction, userId);

        const existingMembership = await transaction.teamMembership.findFirst({
          where: {
            teamId,
            userId,
            status: { in: ['ACTIVE', 'SUSPENDED'] },
          },
        });
        if (existingMembership) {
          throw new TeamManagementError(
            'CONFLICT',
            'This account already has an active or suspended team membership.',
          );
        }

        const pending = await transaction.teamJoinRequest.create({
          data: { teamId, userId },
          include: joinRequestInclude,
        });
        return mapJoinRequest(pending);
      }),
    );
  }

  async listPendingJoinRequests(
    teamId: string,
    actorUserId: string,
  ): Promise<TeamJoinRequestView[]> {
    return this.prisma.$transaction(async (transaction) => {
      await lockTeam(transaction, teamId);
      await requireManager(transaction, teamId, actorUserId, [
        'CAPTAIN',
        'VICE_CAPTAIN',
      ]);
      const requests = await transaction.teamJoinRequest.findMany({
        where: { teamId, status: 'PENDING' },
        include: joinRequestInclude,
        orderBy: [{ requestedAt: 'asc' }, { id: 'asc' }],
      });
      return requests.map(mapJoinRequest);
    });
  }

  async decideJoinRequest(
    teamId: string,
    requestId: string,
    actorUserId: string,
    decision: 'APPROVED' | 'REJECTED',
  ): Promise<void> {
    return mapTeamPersistenceErrors(() =>
      this.prisma.$transaction(async (transaction) => {
        const team = await lockTeam(transaction, teamId);
        if (decision === 'APPROVED') {
          requireActiveTeam(team);
        }
        await requireManager(transaction, teamId, actorUserId, [
          'CAPTAIN',
          'VICE_CAPTAIN',
        ]);

        const request = await transaction.teamJoinRequest.findFirst({
          where: { id: requestId, teamId, status: 'PENDING' },
        });
        if (!request) {
          throw new TeamManagementError(
            'CONFLICT',
            'Join request is not pending.',
          );
        }

        const transition = new TeamJoinRequest(request).decide(decision);
        const claimed = await transaction.teamJoinRequest.updateMany({
          where: { id: requestId, teamId, status: 'PENDING' },
          data: {
            status: transition.status,
            respondedAt: new Date(),
            respondedByUserId: actorUserId,
          },
        });
        if (claimed.count !== 1) {
          throw new TeamManagementError(
            'CONFLICT',
            'Join request was already decided.',
          );
        }

        if (decision === 'REJECTED') {
          return;
        }

        await requireActiveUser(transaction, request.userId);
        const existingMembership = await transaction.teamMembership.findFirst({
          where: {
            teamId,
            userId: request.userId,
            status: { in: ['ACTIVE', 'SUSPENDED'] },
          },
        });
        if (existingMembership) {
          throw new TeamManagementError(
            'CONFLICT',
            'This account already has an active or suspended team membership.',
          );
        }

        const historicalMembership = await transaction.teamMembership.findFirst(
          {
            where: {
              teamId,
              userId: request.userId,
              status: { in: ['LEFT', 'REMOVED'] },
            },
            orderBy: { updatedAt: 'desc' },
          },
        );
        if (historicalMembership) {
          await transaction.teamMembership.update({
            where: { id: historicalMembership.id },
            data: {
              status: 'ACTIVE',
              role: 'MEMBER',
              leftAt: null,
            },
          });
        } else {
          await transaction.teamMembership.create({
            data: {
              teamId,
              userId: request.userId,
              status: 'ACTIVE',
              role: 'MEMBER',
            },
          });
        }
      }),
    );
  }

  async leaveTeam(teamId: string, userId: string): Promise<void> {
    return mapTeamPersistenceErrors(() =>
      this.prisma.$transaction(async (transaction) => {
        await lockTeam(transaction, teamId);
        const membership = await transaction.teamMembership.findFirst({
          where: {
            teamId,
            userId,
            status: { in: ['ACTIVE', 'SUSPENDED'] },
          },
        });
        if (!membership) {
          throw new TeamManagementError(
            'NOT_FOUND',
            'Active team membership was not found.',
          );
        }
        const updated = new TeamMembership(membership).withStatus('LEFT');
        await transaction.teamMembership.update({
          where: { id: membership.id },
          data: {
            status: updated.status,
            role: 'MEMBER',
            leftAt: new Date(),
          },
        });
      }),
    );
  }

  async changeMemberStatus(
    teamId: string,
    actorUserId: string,
    targetUserId: string,
    status: 'SUSPENDED' | 'REMOVED',
  ): Promise<void> {
    return mapTeamPersistenceErrors(() =>
      this.prisma.$transaction(async (transaction) => {
        const team = await lockTeam(transaction, teamId);
        requireActiveTeam(team);
        const actor = await requireManager(transaction, teamId, actorUserId, [
          'CAPTAIN',
          'VICE_CAPTAIN',
        ]);
        if (actorUserId === targetUserId) {
          throw new TeamManagementError(
            'CONFLICT',
            'Use the leave action to change your own membership.',
          );
        }
        const membership = await transaction.teamMembership.findFirst({
          where: { teamId, userId: targetUserId, status: 'ACTIVE' },
        });
        if (!membership) {
          throw new TeamManagementError(
            'NOT_FOUND',
            'Active team membership was not found.',
          );
        }
        if (
          membership.role === 'CAPTAIN' ||
          (actor.role === 'VICE_CAPTAIN' && membership.role === 'VICE_CAPTAIN')
        ) {
          throw new TeamManagementError(
            'FORBIDDEN',
            'This member role cannot be changed by this team manager.',
          );
        }
        const updated = new TeamMembership(membership).withStatus(status);
        await transaction.teamMembership.update({
          where: { id: membership.id },
          data: {
            status: updated.status,
            leftAt: status === 'REMOVED' ? new Date() : null,
          },
        });
      }),
    );
  }

  async restoreMember(
    teamId: string,
    actorUserId: string,
    targetUserId: string,
  ): Promise<void> {
    return mapTeamPersistenceErrors(() =>
      this.prisma.$transaction(async (transaction) => {
        const team = await lockTeam(transaction, teamId);
        requireActiveTeam(team);
        await requireManager(transaction, teamId, actorUserId, [
          'CAPTAIN',
          'VICE_CAPTAIN',
        ]);
        const membership = await transaction.teamMembership.findFirst({
          where: { teamId, userId: targetUserId, status: 'SUSPENDED' },
        });
        if (!membership) {
          throw new TeamManagementError(
            'NOT_FOUND',
            'Suspended team membership was not found.',
          );
        }
        await requireActiveUser(transaction, targetUserId);
        await transaction.teamMembership.update({
          where: { id: membership.id },
          data: {
            status: 'ACTIVE',
            role: 'MEMBER',
            leftAt: null,
          },
        });
      }),
    );
  }

  async appointViceCaptain(
    teamId: string,
    actorUserId: string,
    targetUserId: string,
  ): Promise<void> {
    return mapTeamPersistenceErrors(() =>
      this.prisma.$transaction(async (transaction) => {
        const team = await lockTeam(transaction, teamId);
        requireActiveTeam(team);
        const captain = await requireCaptain(transaction, teamId, actorUserId);
        const successor = await transaction.teamMembership.findFirst({
          where: {
            teamId,
            userId: targetUserId,
            status: 'ACTIVE',
          },
        });
        if (!successor) {
          throw new TeamManagementError(
            'NOT_FOUND',
            'Active team member was not found.',
          );
        }
        const updated = assignVice(
          new TeamMembership(captain),
          new TeamMembership(successor),
        );
        await transaction.teamMembership.update({
          where: { id: successor.id },
          data: { role: updated.role },
        });
      }),
    );
  }

  async removeViceCaptain(teamId: string, actorUserId: string): Promise<void> {
    return mapTeamPersistenceErrors(() =>
      this.prisma.$transaction(async (transaction) => {
        const team = await lockTeam(transaction, teamId);
        requireActiveTeam(team);
        const captain = await requireCaptain(transaction, teamId, actorUserId);
        const viceCaptain = await transaction.teamMembership.findFirst({
          where: {
            teamId,
            role: 'VICE_CAPTAIN',
            status: 'ACTIVE',
          },
        });
        if (!viceCaptain) {
          throw new TeamManagementError(
            'NOT_FOUND',
            'Active vice-captain was not found.',
          );
        }
        const updated = unassignVice(
          new TeamMembership(captain),
          new TeamMembership(viceCaptain),
        );
        await transaction.teamMembership.update({
          where: { id: viceCaptain.id },
          data: { role: updated.role },
        });
      }),
    );
  }

  async transferCaptain(
    teamId: string,
    actorUserId: string,
    targetUserId: string,
  ): Promise<void> {
    return mapTeamPersistenceErrors(() =>
      this.prisma.$transaction(async (transaction) => {
        const team = await lockTeam(transaction, teamId);
        requireActiveTeam(team);
        const captain = await requireCaptain(transaction, teamId, actorUserId);
        const successor = await transaction.teamMembership.findFirst({
          where: {
            teamId,
            userId: targetUserId,
            status: 'ACTIVE',
            role: { not: 'CAPTAIN' },
          },
        });
        if (!successor) {
          throw new TeamManagementError(
            'NOT_FOUND',
            'Active successor membership was not found.',
          );
        }
        const transition = captainTransition(
          new TeamMembership(captain),
          new TeamMembership(successor),
        );
        await transaction.teamMembership.update({
          where: { id: captain.id },
          data: { role: transition.captain.role },
        });
        await transaction.teamMembership.update({
          where: { id: successor.id },
          data: { role: transition.successor.role },
        });
      }),
    );
  }

  async archiveTeam(teamId: string, actorUserId: string): Promise<TeamPage> {
    return mapTeamPersistenceErrors(() =>
      this.prisma.$transaction(async (transaction) => {
        const team = await lockTeam(transaction, teamId);
        requireActiveTeam(team);
        await requireCaptain(transaction, teamId, actorUserId);
        await transaction.team.update({
          where: { id: teamId },
          data: { status: 'ARCHIVED' },
        });
        const archived = await findTeamPage(transaction, teamId);
        if (!archived) {
          throw new TeamManagementError('NOT_FOUND', 'Team was not found.');
        }
        return archived;
      }),
    );
  }
}
