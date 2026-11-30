import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assertCanActivateTeamMembership,
  MAX_ACTIVE_TEAM_MEMBERSHIPS_PER_PLAYER,
  TeamJoinRequest,
  TeamMembership,
  appointTeamViceCaptain,
  removeTeamViceCaptain,
  transferTeamCaptain,
} from '../apps/api/src/modules/teams/domain/team.entity.ts';
import { FieldSlot } from '../apps/api/src/modules/fields/domain/field-slot.entity.ts';
import {
  Match,
  MatchRoster,
  MatchSide,
  assertMatchSideRosterComplete,
  assertMatchSideRosterWithinLimits,
} from '../apps/api/src/modules/matches/domain/match.entity.ts';
import {
  Booking,
  reservesSlot,
} from '../apps/api/src/modules/bookings/domain/booking.entity.ts';
import { MATCH_FORMAT_RULES } from '../apps/api/src/modules/shared/domain/match-format.ts';

test('active team membership limit allows five and rejects a sixth', () => {
  assert.doesNotThrow(() =>
    assertCanActivateTeamMembership(MAX_ACTIVE_TEAM_MEMBERSHIPS_PER_PLAYER - 1),
  );
  assert.throws(
    () =>
      assertCanActivateTeamMembership(MAX_ACTIVE_TEAM_MEMBERSHIPS_PER_PLAYER),
    /at most 5/,
  );
});

test('every approved match format enforces its roster caps', () => {
  for (const [format, limits] of Object.entries(MATCH_FORMAT_RULES)) {
    assert.doesNotThrow(() =>
      assertMatchSideRosterWithinLimits(
        format,
        limits.onFieldPlayers,
        limits.substituteLimit,
      ),
    );
    assert.throws(
      () =>
        assertMatchSideRosterWithinLimits(
          format,
          limits.onFieldPlayers,
          limits.substituteLimit + 1,
        ),
      /exceeds the limits/,
    );
    assert.throws(
      () =>
        assertMatchSideRosterWithinLimits(format, limits.onFieldPlayers + 1, 0),
      /exceeds the limits/,
    );
  }
});

test('approved roster minimums differ only for individual side substitutes', () => {
  for (const [format, limits] of Object.entries(MATCH_FORMAT_RULES)) {
    assert.doesNotThrow(() =>
      assertMatchSideRosterComplete(format, 'TEAM', limits.onFieldPlayers, 0),
    );
    assert.throws(
      () =>
        assertMatchSideRosterComplete(
          format,
          'TEAM',
          limits.onFieldPlayers - 1,
          0,
        ),
      /requires .* on-field players/,
    );
    assert.doesNotThrow(() =>
      assertMatchSideRosterComplete(
        format,
        'INDIVIDUAL',
        limits.onFieldPlayers,
        limits.minimumSubstitutes,
      ),
    );
    assert.throws(
      () =>
        assertMatchSideRosterComplete(
          format,
          'INDIVIDUAL',
          limits.onFieldPlayers,
          limits.minimumSubstitutes - 1,
        ),
      /requires at least .* substitutes/,
    );
  }
});

test('match requires side 1 and 2 and locks the roster only when started', () => {
  const sides = [
    new MatchSide({
      id: 'side-1',
      sideNumber: 1,
      teamId: 'team-1',
      label: null,
    }),
    new MatchSide({
      id: 'side-2',
      sideNumber: 2,
      teamId: 'team-2',
      label: null,
    }),
  ];
  const readyMatch = new Match({
    id: 'match-1',
    fieldId: 'field-1',
    bookingId: null,
    format: 'FIVE_A_SIDE',
    scheduledAt: new Date('2026-12-01T10:00:00Z'),
    status: 'READY',
    sides,
  });
  const started = readyMatch.start(new Date('2026-12-01T10:00:00Z'));

  assert.equal(started.status, 'LIVE');
  assert.equal(
    started.rosterLockedAt?.toISOString(),
    '2026-12-01T10:00:00.000Z',
  );
  assert.equal(readyMatch.endsAt.toISOString(), '2026-12-01T11:30:00.000Z');
  assert.equal(started.transitionTo('COMPLETED').status, 'COMPLETED');
  assert.throws(() => started.transitionTo('CANCELLED'), /cannot transition/);
  assert.throws(
    () => readyMatch.transitionTo('SCHEDULED'),
    /cannot transition/,
  );
  assert.throws(
    () =>
      new Match({
        id: 'incomplete-match',
        fieldId: 'field-1',
        bookingId: null,
        format: 'FIVE_A_SIDE',
        scheduledAt: new Date('2026-12-01T10:00:00Z'),
        status: 'SCHEDULED',
        sides: [sides[0]],
      }),
    /exactly two distinct sides/,
  );
});

test('removed roster participant reactivates the existing entry', () => {
  const active = new MatchRoster({
    id: 'roster-1',
    matchId: 'match-1',
    sideId: 'side-1',
    userId: 'user-1',
    rosterType: 'ON_FIELD',
    status: 'ACTIVE',
    representedTeamId: null,
  });
  const removed = active.remove();
  const reactivated = removed.reactivate();

  assert.equal(reactivated.id, active.id);
  assert.equal(reactivated.status, 'ACTIVE');
  assert.throws(() => active.reactivate(), /removed roster entry/);
});

test('captaincy transfers only to another active member of the same team', () => {
  const captain = new TeamMembership({
    id: 'membership-captain',
    teamId: 'team-1',
    userId: 'user-1',
    role: 'CAPTAIN',
    status: 'ACTIVE',
  });
  const successor = new TeamMembership({
    id: 'membership-successor',
    teamId: 'team-1',
    userId: 'user-2',
    role: 'VICE_CAPTAIN',
    status: 'ACTIVE',
  });
  const transition = transferTeamCaptain(captain, successor);

  assert.equal(transition.captain.role, 'MEMBER');
  assert.equal(transition.successor.role, 'CAPTAIN');
  assert.throws(
    () =>
      transferTeamCaptain(
        captain,
        new TeamMembership({
          id: 'other-team-membership',
          teamId: 'team-2',
          userId: 'user-3',
          role: 'MEMBER',
          status: 'ACTIVE',
        }),
      ),
    /same team/,
  );
});

test('vice-captain appointment and join-request decisions enforce transitions', () => {
  const captain = new TeamMembership({
    id: 'membership-captain',
    teamId: 'team-1',
    userId: 'user-1',
    role: 'CAPTAIN',
    status: 'ACTIVE',
  });
  const member = new TeamMembership({
    id: 'membership-member',
    teamId: 'team-1',
    userId: 'user-2',
    role: 'MEMBER',
    status: 'ACTIVE',
  });
  const viceCaptain = appointTeamViceCaptain(captain, member);
  assert.equal(viceCaptain.role, 'VICE_CAPTAIN');
  assert.equal(removeTeamViceCaptain(captain, viceCaptain).role, 'MEMBER');

  const request = new TeamJoinRequest({
    id: 'request-1',
    teamId: 'team-1',
    userId: 'user-3',
    status: 'PENDING',
  });
  assert.equal(request.decide('APPROVED').status, 'APPROVED');
  assert.throws(() => request.decide('PENDING'), /decision is invalid/);
  assert.throws(
    () => request.decide('REJECTED').decide('APPROVED'),
    /pending join request/,
  );
});

test('field slots use half-open time ranges so adjacent slots do not overlap', () => {
  const startsAt = new Date('2026-12-01T10:00:00Z');
  const firstSlot = new FieldSlot({
    id: 'slot-1',
    fieldId: 'field-1',
    format: 'FIVE_A_SIDE',
    startsAt,
    endsAt: new Date('2026-12-01T11:30:00Z'),
    priceAmountMinor: 1000n,
    currency: 'YER',
    status: 'OPEN',
  });
  const nextSlot = new FieldSlot({
    id: 'slot-2',
    fieldId: 'field-1',
    format: 'FIVE_A_SIDE',
    startsAt: new Date('2026-12-01T11:30:00Z'),
    endsAt: new Date('2026-12-01T13:00:00Z'),
    priceAmountMinor: 1000n,
    currency: 'YER',
    status: 'OPEN',
  });

  assert.equal(firstSlot.overlaps(nextSlot), false);
  assert.throws(
    () =>
      new FieldSlot({
        id: 'invalid-slot',
        fieldId: 'field-1',
        format: 'FIVE_A_SIDE',
        startsAt,
        endsAt: startsAt,
        priceAmountMinor: 1000n,
        currency: 'YER',
        status: 'OPEN',
      }),
    /positive time range/,
  );
  assert.throws(
    () =>
      new FieldSlot({
        id: 'short-slot',
        fieldId: 'field-1',
        format: 'FIVE_A_SIDE',
        startsAt,
        endsAt: new Date(startsAt.getTime() + 60 * 60 * 1000),
        priceAmountMinor: 1000n,
        currency: 'YER',
        status: 'OPEN',
      }),
    /duration must match/,
  );
});

test('held booking requires an expiry timestamp', () => {
  assert.throws(
    () =>
      new Booking({
        id: 'booking-1',
        slotId: 'slot-1',
        bookedByUserId: 'user-1',
        teamId: null,
        status: 'HELD',
        holdExpiresAt: null,
        priceAmountMinor: 1000n,
        currency: 'YER',
      }),
    /must have an expiry timestamp/,
  );
});

test('held booking reserves a slot only before its expiry time', () => {
  const asOf = new Date('2026-12-01T10:00:00Z');
  const slotEndsAt = new Date('2026-12-01T11:30:00Z');

  assert.equal(
    reservesSlot('HELD', new Date('2026-12-01T10:00:01Z'), slotEndsAt, asOf),
    true,
  );
  assert.equal(
    reservesSlot('HELD', new Date('2026-12-01T10:00:00Z'), slotEndsAt, asOf),
    false,
  );
  assert.equal(reservesSlot('CONFIRMED', null, slotEndsAt, asOf), true);
});

test('no-show reserves through the slot end and preserves its history', () => {
  const slotEndsAt = new Date('2026-12-01T11:30:00Z');

  assert.equal(
    reservesSlot('NO_SHOW', null, slotEndsAt, new Date('2026-12-01T09:59:00Z')),
    true,
  );
  assert.equal(
    reservesSlot('NO_SHOW', null, slotEndsAt, new Date('2026-12-01T11:00:00Z')),
    true,
  );
  assert.equal(
    reservesSlot('NO_SHOW', null, slotEndsAt, new Date('2026-12-01T11:30:00Z')),
    false,
  );
});

test('booking transitions follow the approved lifecycle', () => {
  const requested = new Booking({
    id: 'booking-1',
    slotId: 'slot-1',
    bookedByUserId: 'user-1',
    teamId: null,
    status: 'REQUESTED',
    holdExpiresAt: null,
    priceAmountMinor: 1000n,
    currency: 'YER',
  });
  const held = requested.transitionTo('HELD', new Date('2026-12-01T13:00:00Z'));
  const confirmed = held.transitionTo('CONFIRMED');

  assert.equal(held.status, 'HELD');
  assert.equal(confirmed.status, 'CONFIRMED');
  assert.throws(() => confirmed.transitionTo('HELD'), /cannot transition/);
  assert.throws(() => confirmed.transitionTo('EXPIRED'), /cannot transition/);
});
