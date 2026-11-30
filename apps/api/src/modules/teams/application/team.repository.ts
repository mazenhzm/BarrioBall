import type {
  TeamJoinRequestStatus,
  TeamMembershipStatus,
  TeamStatus,
} from '../domain/team.entity.js';

export interface TeamSummary {
  id: string;
  name: string;
  slug: string;
  city: string | null;
  status: TeamStatus;
  createdAt: Date;
  memberCount: number;
}

export interface TeamMemberView {
  userId: string;
  displayName: string;
  role: 'CAPTAIN' | 'VICE_CAPTAIN' | 'MEMBER';
}

export interface TeamPage extends TeamSummary {
  members: TeamMemberView[];
}

export interface TeamJoinRequestView {
  id: string;
  teamId: string;
  userId: string;
  displayName: string;
  status: TeamJoinRequestStatus;
  requestedAt: Date;
}

export interface CreateTeamData {
  creatorUserId: string;
  name: string;
  slug: string;
  city: string | null;
}

export interface TeamUpdateData {
  name?: string;
  city?: string | null;
}

export interface TeamRepository {
  createTeam(input: CreateTeamData): Promise<TeamPage>;
  listActiveTeams(): Promise<TeamSummary[]>;
  findTeam(teamId: string): Promise<TeamPage | null>;
  updateTeam(
    teamId: string,
    actorUserId: string,
    input: TeamUpdateData,
  ): Promise<TeamPage>;
  requestToJoin(teamId: string, userId: string): Promise<TeamJoinRequestView>;
  listPendingJoinRequests(
    teamId: string,
    actorUserId: string,
  ): Promise<TeamJoinRequestView[]>;
  decideJoinRequest(
    teamId: string,
    requestId: string,
    actorUserId: string,
    decision: 'APPROVED' | 'REJECTED',
  ): Promise<void>;
  leaveTeam(teamId: string, userId: string): Promise<void>;
  changeMemberStatus(
    teamId: string,
    actorUserId: string,
    targetUserId: string,
    status: Extract<TeamMembershipStatus, 'SUSPENDED' | 'REMOVED'>,
  ): Promise<void>;
  restoreMember(
    teamId: string,
    actorUserId: string,
    targetUserId: string,
  ): Promise<void>;
  appointViceCaptain(
    teamId: string,
    actorUserId: string,
    targetUserId: string,
  ): Promise<void>;
  removeViceCaptain(teamId: string, actorUserId: string): Promise<void>;
  transferCaptain(
    teamId: string,
    actorUserId: string,
    targetUserId: string,
  ): Promise<void>;
  archiveTeam(teamId: string, actorUserId: string): Promise<TeamPage>;
}
