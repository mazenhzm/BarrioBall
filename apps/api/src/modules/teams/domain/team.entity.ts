export type TeamStatus = 'ACTIVE' | 'ARCHIVED';
export type TeamMembershipRole = 'CAPTAIN' | 'VICE_CAPTAIN' | 'MEMBER';
export type TeamMembershipStatus = 'ACTIVE' | 'SUSPENDED' | 'LEFT' | 'REMOVED';
export type TeamJoinRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export const MAX_ACTIVE_TEAM_MEMBERSHIPS_PER_PLAYER = 5;

export function assertCanActivateTeamMembership(
  activeMembershipCount: number,
): void {
  if (!Number.isInteger(activeMembershipCount) || activeMembershipCount < 0) {
    throw new RangeError(
      'Active membership count must be a non-negative integer.',
    );
  }

  if (activeMembershipCount >= MAX_ACTIVE_TEAM_MEMBERSHIPS_PER_PLAYER) {
    throw new RangeError(
      `A player may have at most ${MAX_ACTIVE_TEAM_MEMBERSHIPS_PER_PLAYER} active team memberships.`,
    );
  }
}

export interface TeamProps {
  id: string;
  name: string;
  slug: string;
  status: TeamStatus;
  createdByUserId: string;
  city?: string | null;
}

export class Team {
  readonly id: string;
  readonly name: string;
  readonly slug: string;
  readonly status: TeamStatus;
  readonly createdByUserId: string;
  readonly city: string | null;

  constructor(props: TeamProps) {
    if (!props.id.trim() || !props.createdByUserId.trim()) {
      throw new TypeError('Team and creator ids are required.');
    }
    if (
      !props.name.trim() ||
      [...props.name.trim()].length > 100 ||
      !props.slug.trim() ||
      [...props.slug.trim()].length > 120
    ) {
      throw new TypeError('Team name and slug are required.');
    }
    if (props.status !== 'ACTIVE' && props.status !== 'ARCHIVED') {
      throw new TypeError('Team status is invalid.');
    }
    const city = props.city?.trim() || null;
    if (city && [...city].length > 80) {
      throw new TypeError('Team city is too long.');
    }

    this.id = props.id;
    this.name = props.name.trim();
    this.slug = props.slug.trim();
    this.status = props.status;
    this.createdByUserId = props.createdByUserId;
    this.city = city;
  }
}

export interface TeamMembershipProps {
  id: string;
  teamId: string;
  userId: string;
  role: TeamMembershipRole;
  status: TeamMembershipStatus;
}

export class TeamMembership {
  readonly id: string;
  readonly teamId: string;
  readonly userId: string;
  readonly role: TeamMembershipRole;
  readonly status: TeamMembershipStatus;

  constructor(props: TeamMembershipProps) {
    if (!props.id.trim() || !props.teamId.trim() || !props.userId.trim()) {
      throw new TypeError('Membership, team, and user ids are required.');
    }

    this.id = props.id;
    this.teamId = props.teamId;
    this.userId = props.userId;
    this.role = props.role;
    this.status = props.status;
  }

  withRole(role: TeamMembershipRole): TeamMembership {
    return new TeamMembership({ ...this, role });
  }

  withStatus(status: TeamMembershipStatus): TeamMembership {
    return new TeamMembership({ ...this, status });
  }
}

export interface TeamJoinRequestProps {
  id: string;
  teamId: string;
  userId: string;
  status: TeamJoinRequestStatus;
}

export class TeamJoinRequest {
  readonly id: string;
  readonly teamId: string;
  readonly userId: string;
  readonly status: TeamJoinRequestStatus;

  constructor(props: TeamJoinRequestProps) {
    if (!props.id.trim() || !props.teamId.trim() || !props.userId.trim()) {
      throw new TypeError('Join request, team, and user ids are required.');
    }
    if (!['PENDING', 'APPROVED', 'REJECTED'].includes(props.status)) {
      throw new TypeError('Join request status is invalid.');
    }
    this.id = props.id;
    this.teamId = props.teamId;
    this.userId = props.userId;
    this.status = props.status;
  }

  decide(status: 'APPROVED' | 'REJECTED'): TeamJoinRequest {
    if (status !== 'APPROVED' && status !== 'REJECTED') {
      throw new TypeError('Join request decision is invalid.');
    }
    if (this.status !== 'PENDING') {
      throw new TypeError('Only a pending join request can be decided.');
    }
    return new TeamJoinRequest({ ...this, status });
  }
}

export function transferTeamCaptain(
  captain: TeamMembership,
  successor: TeamMembership,
): { captain: TeamMembership; successor: TeamMembership } {
  if (captain.role !== 'CAPTAIN' || captain.status !== 'ACTIVE') {
    throw new TypeError('Only an active captain can transfer captaincy.');
  }
  if (
    successor.teamId !== captain.teamId ||
    successor.userId === captain.userId ||
    successor.status !== 'ACTIVE' ||
    successor.role === 'CAPTAIN'
  ) {
    throw new TypeError(
      'Captaincy must be transferred to another active member of the same team.',
    );
  }

  return {
    captain: captain.withRole('MEMBER'),
    successor: successor.withRole('CAPTAIN'),
  };
}

export function appointTeamViceCaptain(
  captain: TeamMembership,
  successor: TeamMembership,
): TeamMembership {
  if (
    captain.role !== 'CAPTAIN' ||
    captain.status !== 'ACTIVE' ||
    successor.teamId !== captain.teamId ||
    successor.status !== 'ACTIVE' ||
    successor.role !== 'MEMBER' ||
    successor.userId === captain.userId
  ) {
    throw new TypeError(
      'Only the captain can appoint another active team member as vice-captain.',
    );
  }
  return successor.withRole('VICE_CAPTAIN');
}

export function removeTeamViceCaptain(
  captain: TeamMembership,
  viceCaptain: TeamMembership,
): TeamMembership {
  if (
    captain.role !== 'CAPTAIN' ||
    captain.status !== 'ACTIVE' ||
    viceCaptain.teamId !== captain.teamId ||
    viceCaptain.status !== 'ACTIVE' ||
    viceCaptain.role !== 'VICE_CAPTAIN'
  ) {
    throw new TypeError(
      'Only the captain can remove an active vice-captain from the role.',
    );
  }
  return viceCaptain.withRole('MEMBER');
}
