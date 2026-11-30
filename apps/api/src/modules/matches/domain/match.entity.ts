import {
  MATCH_FORMAT_RULES,
  assertRosterWithinLimits,
  assertRosterComplete,
  isMatchFormat,
  type MatchSideKind,
  type MatchFormat,
} from '../../shared/domain/match-format.ts';

export type MatchStatus =
  'SCHEDULED' | 'READY' | 'LIVE' | 'COMPLETED' | 'CANCELLED';
export type MatchRosterType = 'ON_FIELD' | 'SUBSTITUTE';
export type MatchRosterStatus = 'ACTIVE' | 'REMOVED';

const allowedMatchTransitions: Record<MatchStatus, readonly MatchStatus[]> = {
  SCHEDULED: ['READY', 'CANCELLED'],
  READY: ['LIVE', 'CANCELLED'],
  LIVE: ['COMPLETED'],
  COMPLETED: [],
  CANCELLED: [],
};

export interface MatchSideProps {
  id: string;
  sideNumber: 1 | 2;
  teamId: string | null;
  label: string | null;
}

export class MatchSide {
  readonly id: string;
  readonly sideNumber: 1 | 2;
  readonly teamId: string | null;
  readonly label: string | null;

  constructor(props: MatchSideProps) {
    if (!props.id.trim()) {
      throw new TypeError('Match side id is required.');
    }
    if (props.sideNumber !== 1 && props.sideNumber !== 2) {
      throw new RangeError('A match side number must be 1 or 2.');
    }

    this.id = props.id;
    this.sideNumber = props.sideNumber;
    this.teamId = props.teamId;
    this.label = props.label?.trim() || null;
  }
}

export interface MatchProps {
  id: string;
  fieldId: string;
  bookingId: string | null;
  format: MatchFormat;
  scheduledAt: Date;
  status: MatchStatus;
  sides: readonly MatchSide[];
  rosterLockedAt?: Date | null;
}

export class Match {
  readonly id: string;
  readonly fieldId: string;
  readonly bookingId: string | null;
  readonly format: MatchFormat;
  readonly scheduledAt: Date;
  readonly endsAt: Date;
  readonly status: MatchStatus;
  readonly sides: readonly MatchSide[];
  readonly rosterLockedAt: Date | null;

  constructor(props: MatchProps) {
    if (!props.id.trim() || !props.fieldId.trim()) {
      throw new TypeError('Match and field ids are required.');
    }
    if (!isMatchFormat(props.format)) {
      throw new TypeError('Unsupported match format.');
    }
    if (Number.isNaN(props.scheduledAt.getTime())) {
      throw new TypeError('A valid scheduled match time is required.');
    }
    if (
      props.sides.length !== 2 ||
      new Set(props.sides.map((side) => side.sideNumber)).size !== 2
    ) {
      throw new TypeError('A match must have exactly two distinct sides.');
    }

    this.id = props.id;
    this.fieldId = props.fieldId;
    this.bookingId = props.bookingId;
    this.format = props.format;
    this.scheduledAt = new Date(props.scheduledAt);
    this.endsAt = new Date(
      this.scheduledAt.getTime() +
        MATCH_FORMAT_RULES[props.format].durationMinutes * 60_000,
    );
    this.status = props.status;
    this.sides = [...props.sides];
    this.rosterLockedAt = props.rosterLockedAt
      ? new Date(props.rosterLockedAt)
      : null;
  }

  start(lockedAt: Date): Match {
    if (this.status !== 'READY') {
      throw new TypeError('Only a ready match can start.');
    }
    return this.transitionTo('LIVE', lockedAt);
  }

  transitionTo(status: MatchStatus, lockedAt?: Date): Match {
    if (status === this.status) {
      return this;
    }
    if (!allowedMatchTransitions[this.status].includes(status)) {
      throw new TypeError(
        `Match cannot transition from ${this.status} to ${status}.`,
      );
    }
    if (status === 'LIVE' && (!lockedAt || Number.isNaN(lockedAt.getTime()))) {
      throw new TypeError('A valid roster lock timestamp is required.');
    }

    return new Match({
      id: this.id,
      fieldId: this.fieldId,
      bookingId: this.bookingId,
      format: this.format,
      scheduledAt: this.scheduledAt,
      status,
      sides: this.sides,
      rosterLockedAt: status === 'LIVE' ? lockedAt : this.rosterLockedAt,
    });
  }
}

export interface MatchRosterProps {
  id: string;
  matchId: string;
  sideId: string;
  userId: string;
  rosterType: MatchRosterType;
  status: MatchRosterStatus;
  representedTeamId: string | null;
}

export class MatchRoster {
  readonly id: string;
  readonly matchId: string;
  readonly sideId: string;
  readonly userId: string;
  readonly rosterType: MatchRosterType;
  readonly status: MatchRosterStatus;
  readonly representedTeamId: string | null;

  constructor(props: MatchRosterProps) {
    if (
      !props.id.trim() ||
      !props.matchId.trim() ||
      !props.sideId.trim() ||
      !props.userId.trim()
    ) {
      throw new TypeError(
        'Roster entry, match, side, and user ids are required.',
      );
    }

    this.id = props.id;
    this.matchId = props.matchId;
    this.sideId = props.sideId;
    this.userId = props.userId;
    this.rosterType = props.rosterType;
    this.status = props.status;
    this.representedTeamId = props.representedTeamId;
  }

  remove(): MatchRoster {
    if (this.status !== 'ACTIVE') {
      throw new TypeError('Only an active roster entry can be removed.');
    }
    return new MatchRoster({ ...this, status: 'REMOVED' });
  }

  reactivate(): MatchRoster {
    if (this.status !== 'REMOVED') {
      throw new TypeError('Only a removed roster entry can be reactivated.');
    }
    return new MatchRoster({ ...this, status: 'ACTIVE' });
  }
}

export function assertMatchSideRosterWithinLimits(
  format: MatchFormat,
  onFieldPlayers: number,
  substitutes: number,
): void {
  assertRosterWithinLimits(format, onFieldPlayers, substitutes);
}

export function assertMatchSideRosterComplete(
  format: MatchFormat,
  sideKind: MatchSideKind,
  onFieldPlayers: number,
  substitutes: number,
): void {
  assertRosterComplete(format, sideKind, onFieldPlayers, substitutes);
}
