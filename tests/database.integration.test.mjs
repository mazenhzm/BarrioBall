import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { Booking } from '../apps/api/src/modules/bookings/domain/booking.entity.ts';
import { PrismaBookingRepository } from '../apps/api/dist/modules/bookings/infrastructure/prisma-booking.repository.js';
import { expireBookingHolds } from '../apps/api/src/modules/bookings/infrastructure/expire-booking-holds.ts';
import { withAdminRosterOverride } from '../apps/api/src/modules/matches/infrastructure/admin-roster-override.ts';
import { transferTeamCaptain } from '../apps/api/src/modules/teams/infrastructure/team-captain-transfer.ts';

const databaseUrl = process.env.TEST_DATABASE_URL;

test(
  'PostgreSQL constraints protect active reservations, memberships, and match rosters',
  { skip: !databaseUrl },
  async (t) => {
    const [{ PrismaClient }, { PrismaPg }] = await Promise.all([
      import('../apps/api/dist/generated/prisma/client.js'),
      import('@prisma/adapter-pg'),
    ]);
    const adapter = new PrismaPg({ connectionString: databaseUrl });
    const prisma = new PrismaClient({ adapter });
    const ids = {
      users: [],
      fields: [],
      slots: [],
      teams: [],
      memberships: [],
      bookings: [],
      matches: [],
      sides: [],
      rosters: [],
    };

    await t.after(async () => {
      await prisma.matchRosterAudit.deleteMany({
        where: { matchId: { in: ids.matches } },
      });
      await prisma.matchRoster.deleteMany({
        where: { id: { in: ids.rosters } },
      });
      await prisma.matchSide.deleteMany({
        where: { id: { in: ids.sides } },
      });
      await prisma.match.deleteMany({ where: { id: { in: ids.matches } } });
      await prisma.booking.deleteMany({
        where: { id: { in: ids.bookings } },
      });
      await prisma.fieldSlot.deleteMany({ where: { id: { in: ids.slots } } });
      await prisma.teamMembership.deleteMany({
        where: { teamId: { in: ids.teams } },
      });
      await prisma.team.deleteMany({ where: { id: { in: ids.teams } } });
      await prisma.fieldFormat.deleteMany({
        where: { fieldId: { in: ids.fields } },
      });
      await prisma.field.deleteMany({ where: { id: { in: ids.fields } } });
      await prisma.userRole.deleteMany({
        where: { userId: { in: ids.users } },
      });
      await prisma.user.deleteMany({ where: { id: { in: ids.users } } });
      await prisma.$disconnect();
    });

    const owner = await prisma.user.create({
      data: { displayName: `owner-${randomUUID()}` },
    });
    ids.users.push(owner.id);
    const player = await prisma.user.create({
      data: { displayName: `player-${randomUUID()}` },
    });
    ids.users.push(player.id);

    const field = await prisma.field.create({
      data: {
        ownerUserId: owner.id,
        name: `field-${randomUUID()}`,
        address: 'Integration test field',
        status: 'ACTIVE',
      },
    });
    ids.fields.push(field.id);
    await prisma.fieldFormat.create({
      data: { fieldId: field.id, format: 'FIVE_A_SIDE' },
    });
    await prisma.fieldFormat.create({
      data: { fieldId: field.id, format: 'SIX_A_SIDE' },
    });
    const otherField = await prisma.field.create({
      data: {
        ownerUserId: owner.id,
        name: `other-field-${randomUUID()}`,
        address: 'Second integration test field',
        status: 'ACTIVE',
      },
    });
    ids.fields.push(otherField.id);
    await prisma.fieldFormat.create({
      data: { fieldId: otherField.id, format: 'FIVE_A_SIDE' },
    });

    const start = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const end = new Date(start.getTime() + 90 * 60 * 1000);
    const slot = await prisma.fieldSlot.create({
      data: {
        fieldId: field.id,
        format: 'FIVE_A_SIDE',
        startsAt: start,
        endsAt: end,
        priceAmountMinor: 1000n,
        currency: 'YER',
        status: 'OPEN',
      },
    });
    ids.slots.push(slot.id);
    await assert.rejects(
      prisma.fieldSlot.create({
        data: {
          fieldId: field.id,
          format: 'FIVE_A_SIDE',
          startsAt: start,
          endsAt: new Date(start.getTime() + 60 * 60 * 1000),
          priceAmountMinor: 1000n,
          currency: 'YER',
          status: 'OPEN',
        },
      }),
      (error) =>
        error.message.includes('field_slots_duration_90_minutes') ||
        error.message.includes('new row for relation'),
    );

    const overlappingSlot = await prisma.fieldSlot.create({
      data: {
        fieldId: field.id,
        format: 'FIVE_A_SIDE',
        startsAt: new Date(start.getTime() + 30 * 60 * 1000),
        endsAt: new Date(end.getTime() + 30 * 60 * 1000),
        priceAmountMinor: 1000n,
        currency: 'YER',
        status: 'OPEN',
      },
    });
    ids.slots.push(overlappingSlot.id);

    const adjacentSlot = await prisma.fieldSlot.create({
      data: {
        fieldId: field.id,
        format: 'FIVE_A_SIDE',
        startsAt: end,
        endsAt: new Date(end.getTime() + 90 * 60 * 1000),
        priceAmountMinor: 1000n,
        currency: 'YER',
        status: 'OPEN',
      },
    });
    ids.slots.push(adjacentSlot.id);

    const repository = new PrismaBookingRepository(prisma);
    const createSlot = async (slotStart, durationMs = 90 * 60 * 1000) => {
      const created = await prisma.fieldSlot.create({
        data: {
          fieldId: field.id,
          format: 'FIVE_A_SIDE',
          startsAt: slotStart,
          endsAt: new Date(slotStart.getTime() + durationMs),
          priceAmountMinor: 1000n,
          currency: 'YER',
          status: 'OPEN',
        },
      });
      ids.slots.push(created.id);
      return created;
    };
    const createBooking = async (
      slotId,
      status,
      holdExpiresAt = null,
      id = randomUUID(),
    ) => {
      ids.bookings.push(id);
      await repository.create(
        new Booking({
          id,
          slotId,
          bookedByUserId: player.id,
          teamId: null,
          status,
          holdExpiresAt,
          priceAmountMinor: 1000n,
          currency: 'YER',
        }),
      );
      return id;
    };
    const bookingId = randomUUID();
    ids.bookings.push(bookingId);
    await repository.create(
      new Booking({
        id: bookingId,
        slotId: slot.id,
        bookedByUserId: player.id,
        teamId: null,
        status: 'CONFIRMED',
        holdExpiresAt: null,
        priceAmountMinor: 1000n,
        currency: 'YER',
      }),
    );
    const linkedMatch = await prisma.match.create({
      data: {
        bookingId,
        fieldId: field.id,
        format: 'FIVE_A_SIDE',
        scheduledAt: start,
        status: 'SCHEDULED',
      },
    });
    ids.matches.push(linkedMatch.id);
    const alternateSlot = await createSlot(
      new Date(start.getTime() + 3 * 24 * 60 * 60 * 1000),
    );
    await assert.rejects(
      prisma.match.update({
        where: { id: linkedMatch.id },
        data: { fieldId: otherField.id },
      }),
      (error) =>
        error.message.includes('matches_booking_consistency') ||
        error.message.includes('must match its booking slot'),
    );
    await assert.rejects(
      prisma.match.update({
        where: { id: linkedMatch.id },
        data: { scheduledAt: new Date(start.getTime() + 60 * 1000) },
      }),
      (error) =>
        error.message.includes('matches_booking_consistency') ||
        error.message.includes('must match its booking slot'),
    );
    await assert.rejects(
      prisma.match.update({
        where: { id: linkedMatch.id },
        data: { format: 'SIX_A_SIDE' },
      }),
      (error) =>
        error.message.includes('matches_booking_consistency') ||
        error.message.includes('must match its booking slot'),
    );
    await assert.rejects(
      prisma.booking.update({
        where: { id: bookingId },
        data: { slotId: alternateSlot.id },
      }),
      (error) =>
        error.message.includes('matches_booking_consistency') ||
        error.message.includes('must match its booking slot'),
    );
    assert.equal(
      (await prisma.booking.findUniqueOrThrow({ where: { id: bookingId } }))
        .slotId,
      slot.id,
    );
    await assert.rejects(
      prisma.match.update({
        where: { id: linkedMatch.id },
        data: { status: 'COMPLETED' },
      }),
      (error) =>
        error.message.includes('matches_status_transition') ||
        error.message.includes('Invalid match status transition'),
    );
    await assert.rejects(
      prisma.booking.update({
        where: { id: bookingId },
        data: { status: 'HELD' },
      }),
      (error) =>
        error.message.includes('bookings_status_transition') ||
        error.message.includes('Invalid booking status transition'),
    );
    await assert.rejects(
      prisma.match.create({
        data: {
          bookingId,
          fieldId: field.id,
          format: 'FIVE_A_SIDE',
          scheduledAt: start,
          status: 'SCHEDULED',
        },
      }),
      (error) => error.code === 'P2002',
    );

    await assert.rejects(
      prisma.fieldSlot.update({
        where: { id: slot.id },
        data: { priceAmountMinor: 2000n },
      }),
      (error) =>
        error.message.includes('field_slots_reserved_immutable') ||
        error.message.includes(
          'A reserved field slot cannot be edited before its booking is released',
        ),
    );

    await assert.rejects(
      repository.create(
        new Booking({
          id: randomUUID(),
          slotId: slot.id,
          bookedByUserId: player.id,
          teamId: null,
          status: 'HELD',
          holdExpiresAt: new Date(Date.now() + 5 * 60 * 1000),
          priceAmountMinor: 1000n,
          currency: 'YER',
        }),
      ),
      (error) =>
        error.code === 'P2002' ||
        error.message.includes('bookings_no_overlap') ||
        error.message.includes(
          'Booking overlaps an existing active reservation',
        ),
    );

    await assert.rejects(
      repository.create(
        new Booking({
          id: randomUUID(),
          slotId: overlappingSlot.id,
          bookedByUserId: player.id,
          teamId: null,
          status: 'CONFIRMED',
          holdExpiresAt: null,
          priceAmountMinor: 1000n,
          currency: 'YER',
        }),
      ),
      (error) =>
        error.message.includes('bookings_no_overlap') ||
        error.message.includes(
          'Booking overlaps an existing active reservation',
        ),
    );

    const teams = [];
    const teamOwners = [];
    for (let index = 0; index < 6; index += 1) {
      const teamOwner = await prisma.user.create({
        data: { displayName: `team-owner-${index}-${randomUUID()}` },
      });
      teamOwners.push(teamOwner);
      ids.users.push(teamOwner.id);
      const team = await prisma.team.create({
        data: {
          name: `team-${index}-${randomUUID()}`,
          slug: `team-${index}-${randomUUID()}`,
          createdByUserId: teamOwner.id,
        },
      });
      teams.push(team);
      ids.teams.push(team.id);
      const captain = await prisma.teamMembership.findFirstOrThrow({
        where: {
          teamId: team.id,
          userId: teamOwner.id,
          role: 'CAPTAIN',
          status: 'ACTIVE',
        },
      });
      ids.memberships.push(captain.id);
    }

    for (const team of teams.slice(0, 5)) {
      const membership = await prisma.teamMembership.create({
        data: {
          teamId: team.id,
          userId: player.id,
          role: 'MEMBER',
          status: 'ACTIVE',
        },
      });
      ids.memberships.push(membership.id);
    }

    await assert.rejects(
      prisma.teamMembership.create({
        data: {
          teamId: teams[5].id,
          userId: player.id,
          role: 'MEMBER',
          status: 'ACTIVE',
        },
      }),
      (error) =>
        error.message.includes('team_memberships_active_limit') ||
        error.message.includes(
          'A player may have at most five active team memberships',
        ),
    );

    const rosterPlayers = [];
    for (let index = 0; index < 12; index += 1) {
      const rosterPlayer = await prisma.user.create({
        data: { displayName: `roster-player-${index}-${randomUUID()}` },
      });
      rosterPlayers.push(rosterPlayer);
      ids.users.push(rosterPlayer.id);
    }

    const createRosterMatch = async (scheduledAt = start, bookingId = null) => {
      const created = await prisma.match.create({
        data: {
          bookingId,
          fieldId: field.id,
          format: 'FIVE_A_SIDE',
          scheduledAt,
          status: 'SCHEDULED',
        },
      });
      ids.matches.push(created.id);
      return created;
    };
    const createMatchSide = async (matchId, sideNumber, teamId) => {
      const created = await prisma.matchSide.create({
        data: { matchId, sideNumber, teamId },
      });
      ids.sides.push(created.id);
      return created;
    };
    const addRosterEntry = async (
      matchId,
      sideId,
      userId,
      rosterType = 'ON_FIELD',
    ) => {
      const created = await prisma.matchRoster.create({
        data: {
          matchId,
          sideId,
          userId,
          rosterType,
        },
      });
      ids.rosters.push(created.id);
      return created;
    };
    const fillSide = async (
      matchId,
      side,
      players,
      rosterType = 'ON_FIELD',
    ) => {
      for (const rosterPlayer of players) {
        await addRosterEntry(matchId, side.id, rosterPlayer.id, rosterType);
      }
    };

    const pendingPaymentSlot = await createSlot(
      new Date(start.getTime() + 25 * 24 * 60 * 60 * 1000),
    );
    const pendingPaymentBookingId = await createBooking(
      pendingPaymentSlot.id,
      'HELD',
      new Date(Date.now() + 60 * 1000),
    );
    const paymentMatch = await createRosterMatch(
      pendingPaymentSlot.startsAt,
      pendingPaymentBookingId,
    );
    const paymentMatchSideOne = await createMatchSide(
      paymentMatch.id,
      1,
      teams[0].id,
    );
    const paymentMatchSideTwo = await createMatchSide(
      paymentMatch.id,
      2,
      teams[1].id,
    );
    await fillSide(
      paymentMatch.id,
      paymentMatchSideOne,
      rosterPlayers.slice(0, 5),
    );
    await fillSide(
      paymentMatch.id,
      paymentMatchSideTwo,
      rosterPlayers.slice(5, 10),
    );
    await prisma.match.update({
      where: { id: paymentMatch.id },
      data: { status: 'READY' },
    });
    await assert.rejects(
      prisma.match.update({
        where: { id: paymentMatch.id },
        data: { status: 'LIVE' },
      }),
      (error) =>
        error.message.includes('matches_confirmed_booking_required') ||
        error.message.includes('requires a CONFIRMED booking'),
    );
    await prisma.booking.update({
      where: { id: pendingPaymentBookingId },
      data: { status: 'CONFIRMED' },
    });
    const paidMatch = await prisma.match.update({
      where: { id: paymentMatch.id },
      data: { status: 'LIVE' },
    });
    assert.ok(paidMatch.rosterLockedAt instanceof Date);

    const match = await prisma.match.create({
      data: {
        fieldId: field.id,
        format: 'FIVE_A_SIDE',
        scheduledAt: start,
        status: 'SCHEDULED',
      },
    });
    ids.matches.push(match.id);
    const firstSide = await prisma.matchSide.create({
      data: { matchId: match.id, sideNumber: 1, teamId: teams[0].id },
    });
    ids.sides.push(firstSide.id);
    const secondSide = await prisma.matchSide.create({
      data: { matchId: match.id, sideNumber: 2, teamId: teams[1].id },
    });
    ids.sides.push(secondSide.id);
    const rosterEntry = await prisma.matchRoster.create({
      data: {
        matchId: match.id,
        sideId: firstSide.id,
        userId: player.id,
        rosterType: 'ON_FIELD',
      },
    });
    ids.rosters.push(rosterEntry.id);

    await assert.rejects(
      prisma.matchRoster.create({
        data: {
          matchId: match.id,
          sideId: secondSide.id,
          userId: player.id,
          rosterType: 'ON_FIELD',
        },
      }),
      (error) => error.code === 'P2002',
    );

    await prisma.matchRoster.update({
      where: { id: rosterEntry.id },
      data: { status: 'REMOVED' },
    });
    const rejoinedRoster = await prisma.matchRoster.update({
      where: { id: rosterEntry.id },
      data: { status: 'ACTIVE' },
    });
    assert.equal(rejoinedRoster.id, rosterEntry.id);
    assert.equal(rejoinedRoster.status, 'ACTIVE');
    assert.equal(
      await prisma.matchRosterAudit.count({ where: { matchId: match.id } }),
      3,
    );

    const integrityMatch = await createRosterMatch();
    const integritySideOne = await createMatchSide(
      integrityMatch.id,
      1,
      teams[0].id,
    );
    await assert.rejects(
      prisma.match.update({
        where: { id: integrityMatch.id },
        data: { status: 'READY' },
      }),
      (error) =>
        error.message.includes('matches_both_sides_required') ||
        error.message.includes(
          'A match requires sides 1 and 2 before becoming ready',
        ),
    );
    const integritySideTwo = await createMatchSide(
      integrityMatch.id,
      2,
      teams[1].id,
    );
    await assert.rejects(
      prisma.match.update({
        where: { id: integrityMatch.id },
        data: { status: 'READY' },
      }),
      (error) =>
        error.message.includes('match_side_minimum_roster') ||
        error.message.includes('full on-field lineup'),
    );
    await fillSide(
      integrityMatch.id,
      integritySideOne,
      rosterPlayers.slice(0, 5),
    );
    await fillSide(
      integrityMatch.id,
      integritySideTwo,
      rosterPlayers.slice(5, 10),
    );
    await prisma.match.update({
      where: { id: integrityMatch.id },
      data: { status: 'READY' },
    });
    await assert.rejects(
      addRosterEntry(
        integrityMatch.id,
        integritySideOne.id,
        rosterPlayers[10].id,
      ),
      (error) =>
        error.message.includes('match_side_roster_capacity') ||
        error.message.includes('Match side roster capacity exceeded'),
    );

    const liveMatch = await prisma.match.update({
      where: { id: integrityMatch.id },
      data: { status: 'LIVE' },
    });
    assert.ok(liveMatch.rosterLockedAt instanceof Date);
    await assert.rejects(
      addRosterEntry(
        integrityMatch.id,
        integritySideOne.id,
        rosterPlayers[10].id,
      ),
      (error) =>
        error.message.includes('match_rosters_locked') ||
        error.message.includes(
          'post-lock roster change requires an active platform admin',
        ),
    );
    const admin = await prisma.user.create({
      data: { displayName: `roster-admin-${randomUUID()}` },
    });
    ids.users.push(admin.id);
    await prisma.userRole.create({
      data: { userId: admin.id, role: 'PLATFORM_ADMIN' },
    });
    const overrideReason = 'Correcting an approved match roster';
    const overriddenRoster = await prisma.matchRoster.findFirstOrThrow({
      where: {
        matchId: integrityMatch.id,
        userId: rosterPlayers[0].id,
      },
    });
    await withAdminRosterOverride(
      prisma,
      admin.id,
      overrideReason,
      (transaction) =>
        transaction.matchRoster.update({
          where: { id: overriddenRoster.id },
          data: { status: 'REMOVED' },
        }),
    );
    const overrideAudit = await prisma.matchRosterAudit.findFirstOrThrow({
      where: { matchId: integrityMatch.id, actorUserId: admin.id },
      orderBy: { createdAt: 'desc' },
    });
    assert.equal(overrideAudit.reason, overrideReason);
    assert.equal(overrideAudit.beforeData.status, 'ACTIVE');
    assert.equal(overrideAudit.afterData.status, 'REMOVED');
    await withAdminRosterOverride(
      prisma,
      admin.id,
      'Restoring the approved participant',
      (transaction) =>
        transaction.matchRoster.update({
          where: { id: overriddenRoster.id },
          data: { status: 'ACTIVE' },
        }),
    );
    await prisma.match.update({
      where: { id: integrityMatch.id },
      data: { status: 'COMPLETED' },
    });
    await assert.rejects(
      prisma.match.update({
        where: { id: integrityMatch.id },
        data: { status: 'CANCELLED' },
      }),
      (error) =>
        error.message.includes('matches_status_transition') ||
        error.message.includes('Invalid match status transition'),
    );

    const individualMatch = await createRosterMatch();
    const individualSideOne = await createMatchSide(
      individualMatch.id,
      1,
      null,
    );
    const individualSideTwo = await createMatchSide(
      individualMatch.id,
      2,
      null,
    );
    await fillSide(
      individualMatch.id,
      individualSideOne,
      rosterPlayers.slice(0, 5),
    );
    await fillSide(
      individualMatch.id,
      individualSideTwo,
      rosterPlayers.slice(5, 10),
    );
    await assert.rejects(
      prisma.match.update({
        where: { id: individualMatch.id },
        data: { status: 'READY' },
      }),
      (error) =>
        error.message.includes('match_side_minimum_roster') ||
        error.message.includes('approved minimum roster'),
    );
    await addRosterEntry(
      individualMatch.id,
      individualSideOne.id,
      rosterPlayers[10].id,
      'SUBSTITUTE',
    );
    await addRosterEntry(
      individualMatch.id,
      individualSideTwo.id,
      rosterPlayers[11].id,
      'SUBSTITUTE',
    );
    await prisma.match.update({
      where: { id: individualMatch.id },
      data: { status: 'READY' },
    });

    const substituteCapacityMatch = await createRosterMatch();
    const substituteCapacitySide = await createMatchSide(
      substituteCapacityMatch.id,
      1,
      teams[0].id,
    );
    await fillSide(
      substituteCapacityMatch.id,
      substituteCapacitySide,
      rosterPlayers.slice(0, 5),
    );
    await fillSide(
      substituteCapacityMatch.id,
      substituteCapacitySide,
      rosterPlayers.slice(5, 8),
      'SUBSTITUTE',
    );
    await assert.rejects(
      addRosterEntry(
        substituteCapacityMatch.id,
        substituteCapacitySide.id,
        rosterPlayers[8].id,
        'SUBSTITUTE',
      ),
      (error) =>
        error.message.includes('match_side_roster_capacity') ||
        error.message.includes('Match side roster capacity exceeded'),
    );

    const transferSuccessor = await prisma.teamMembership.create({
      data: {
        teamId: teams[0].id,
        userId: rosterPlayers[10].id,
        role: 'VICE_CAPTAIN',
        status: 'ACTIVE',
      },
    });
    ids.memberships.push(transferSuccessor.id);
    await transferTeamCaptain(
      prisma,
      teams[0].id,
      teamOwners[0].id,
      rosterPlayers[10].id,
    );
    assert.equal(
      (
        await prisma.teamMembership.findFirstOrThrow({
          where: { teamId: teams[0].id, userId: teamOwners[0].id },
        })
      ).role,
      'MEMBER',
    );
    assert.equal(
      (
        await prisma.teamMembership.findFirstOrThrow({
          where: { teamId: teams[0].id, userId: rosterPlayers[10].id },
        })
      ).role,
      'CAPTAIN',
    );

    const promotedVice = await prisma.teamMembership.create({
      data: {
        teamId: teams[1].id,
        userId: rosterPlayers[11].id,
        role: 'VICE_CAPTAIN',
        status: 'ACTIVE',
      },
    });
    ids.memberships.push(promotedVice.id);
    const leavingCaptain = await prisma.teamMembership.findFirstOrThrow({
      where: {
        teamId: teams[1].id,
        userId: teamOwners[1].id,
        role: 'CAPTAIN',
        status: 'ACTIVE',
      },
    });
    await prisma.teamMembership.update({
      where: { id: leavingCaptain.id },
      data: { status: 'LEFT' },
    });
    assert.equal(
      (
        await prisma.teamMembership.findFirstOrThrow({
          where: { teamId: teams[1].id, userId: rosterPlayers[11].id },
        })
      ).role,
      'CAPTAIN',
    );

    await assert.rejects(
      prisma.teamMembership.update({
        where: {
          id: (
            await prisma.teamMembership.findFirstOrThrow({
              where: {
                teamId: teams[2].id,
                userId: teamOwners[2].id,
                role: 'CAPTAIN',
                status: 'ACTIVE',
              },
            })
          ).id,
        },
        data: { status: 'LEFT' },
      }),
      (error) =>
        error.message.includes('team_active_captain_required') ||
        error.message.includes(
          'A captain cannot become unavailable without an active vice-captain',
        ),
    );
    assert.equal(
      (
        await prisma.teamMembership.findFirstOrThrow({
          where: { teamId: teams[2].id, userId: teamOwners[2].id },
        })
      ).status,
      'ACTIVE',
    );
    await assert.rejects(
      prisma.user.update({
        where: { id: teamOwners[2].id },
        data: { status: 'SUSPENDED' },
      }),
      (error) =>
        error.message.includes('team_active_captain_required') ||
        error.message.includes(
          'A captain cannot become unavailable without an active vice-captain',
        ),
    );
    assert.equal(
      (await prisma.user.findUniqueOrThrow({ where: { id: teamOwners[2].id } }))
        .status,
      'ACTIVE',
    );

    const deleteCaptainVice = await prisma.teamMembership.create({
      data: {
        teamId: teams[3].id,
        userId: rosterPlayers[10].id,
        role: 'VICE_CAPTAIN',
        status: 'ACTIVE',
      },
    });
    ids.memberships.push(deleteCaptainVice.id);
    const deletedCaptain = await prisma.teamMembership.findFirstOrThrow({
      where: {
        teamId: teams[3].id,
        userId: teamOwners[3].id,
        role: 'CAPTAIN',
        status: 'ACTIVE',
      },
    });
    await prisma.teamMembership.delete({
      where: { id: deletedCaptain.id },
    });
    assert.equal(
      (
        await prisma.teamMembership.findFirstOrThrow({
          where: { teamId: teams[3].id, userId: rosterPlayers[10].id },
        })
      ).role,
      'CAPTAIN',
    );

    const suspensionSuccessor = await prisma.teamMembership.create({
      data: {
        teamId: teams[4].id,
        userId: rosterPlayers[11].id,
        role: 'VICE_CAPTAIN',
        status: 'ACTIVE',
      },
    });
    ids.memberships.push(suspensionSuccessor.id);
    await prisma.user.update({
      where: { id: teamOwners[4].id },
      data: { status: 'SUSPENDED' },
    });
    assert.equal(
      (
        await prisma.teamMembership.findFirstOrThrow({
          where: { teamId: teams[4].id, userId: rosterPlayers[11].id },
        })
      ).role,
      'CAPTAIN',
    );

    const concurrentMatch = await createRosterMatch();
    const concurrentSideOne = await createMatchSide(
      concurrentMatch.id,
      1,
      teams[0].id,
    );
    const concurrentSideTwo = await createMatchSide(
      concurrentMatch.id,
      2,
      teams[1].id,
    );
    await fillSide(
      concurrentMatch.id,
      concurrentSideOne,
      rosterPlayers.slice(0, 4),
    );
    await fillSide(
      concurrentMatch.id,
      concurrentSideTwo,
      rosterPlayers.slice(5, 10),
    );
    const finalPositionResults = await Promise.allSettled([
      addRosterEntry(
        concurrentMatch.id,
        concurrentSideOne.id,
        rosterPlayers[10].id,
      ),
      addRosterEntry(
        concurrentMatch.id,
        concurrentSideOne.id,
        rosterPlayers[11].id,
      ),
    ]);
    assert.equal(
      finalPositionResults.filter((result) => result.status === 'fulfilled')
        .length,
      1,
    );
    assert.equal(
      finalPositionResults.filter((result) => result.status === 'rejected')
        .length,
      1,
    );

    const expiryStart = new Date(start.getTime() + 7 * 24 * 60 * 60 * 1000);
    const heldSlot = await createSlot(expiryStart);
    const heldOverlapSlot = await createSlot(
      new Date(expiryStart.getTime() + 30 * 60 * 1000),
    );
    const holdId = await createBooking(
      heldSlot.id,
      'HELD',
      new Date(Date.now() + 5 * 60 * 1000),
    );
    const hold = await prisma.booking.findUniqueOrThrow({
      where: { id: holdId },
    });
    const [{ nowMs }] = await prisma.$queryRaw`
      SELECT EXTRACT(EPOCH FROM clock_timestamp()) * 1000 AS "nowMs"
    `;
    const remainingHoldMs = hold.holdExpiresAt.getTime() - Number(nowMs);
    assert.ok(remainingHoldMs > 179 * 60 * 1000);
    assert.ok(remainingHoldMs <= 180 * 60 * 1000);

    await assert.rejects(
      createBooking(heldOverlapSlot.id, 'CONFIRMED'),
      (error) =>
        error.message.includes('bookings_no_overlap') ||
        error.message.includes(
          'Booking overlaps an existing active reservation',
        ),
    );

    await prisma.$executeRaw`
      UPDATE "bookings"
      SET "hold_expires_at" = clock_timestamp() - INTERVAL '1 second'
      WHERE "id" = ${holdId}::uuid
    `;
    await createBooking(heldOverlapSlot.id, 'CONFIRMED');
    assert.equal(
      (await prisma.booking.findUniqueOrThrow({ where: { id: holdId } }))
        .status,
      'EXPIRED',
    );

    const workerHoldSlot = await createSlot(
      new Date(start.getTime() + 8 * 24 * 60 * 60 * 1000),
    );
    const workerHoldId = await createBooking(
      workerHoldSlot.id,
      'HELD',
      new Date(Date.now() + 5 * 60 * 1000),
    );
    await prisma.$executeRaw`
      UPDATE "bookings"
      SET "hold_expires_at" = clock_timestamp() - INTERVAL '1 second'
      WHERE "id" = ${workerHoldId}::uuid
    `;
    assert.equal(await expireBookingHolds(prisma), 1);
    assert.equal(await expireBookingHolds(prisma), 0);
    assert.equal(
      (await prisma.booking.findUniqueOrThrow({ where: { id: workerHoldId } }))
        .status,
      'EXPIRED',
    );

    const confirmedStart = new Date(start.getTime() + 10 * 24 * 60 * 60 * 1000);
    const confirmedSlot = await createSlot(confirmedStart);
    const confirmedOverlapSlot = await createSlot(
      new Date(confirmedStart.getTime() + 30 * 60 * 1000),
    );
    const confirmedId = await createBooking(confirmedSlot.id, 'CONFIRMED');
    await expireBookingHolds(prisma);
    assert.equal(
      (await prisma.booking.findUniqueOrThrow({ where: { id: confirmedId } }))
        .status,
      'CONFIRMED',
    );
    await assert.rejects(
      createBooking(confirmedOverlapSlot.id, 'CONFIRMED'),
      (error) =>
        error.message.includes('bookings_no_overlap') ||
        error.message.includes(
          'Booking overlaps an existing active reservation',
        ),
    );

    const beforeNoShowStart = new Date(
      start.getTime() + 20 * 24 * 60 * 60 * 1000,
    );
    const beforeNoShowSlot = await createSlot(beforeNoShowStart);
    const beforeNoShowOverlapSlot = await createSlot(
      new Date(beforeNoShowStart.getTime() + 30 * 60 * 1000),
    );
    const beforeNoShowBookingId = await createBooking(
      beforeNoShowSlot.id,
      'CONFIRMED',
    );
    const beforeNoShowMatch = await createRosterMatch(
      beforeNoShowSlot.startsAt,
      beforeNoShowBookingId,
    );
    await prisma.booking.update({
      where: { id: beforeNoShowBookingId },
      data: { status: 'NO_SHOW' },
    });
    assert.equal(
      (
        await prisma.match.findUniqueOrThrow({
          where: { id: beforeNoShowMatch.id },
        })
      ).status,
      'CANCELLED',
    );
    await assert.rejects(
      createBooking(beforeNoShowOverlapSlot.id, 'CONFIRMED'),
      (error) =>
        error.message.includes('bookings_no_overlap') ||
        error.message.includes(
          'Booking overlaps an existing active reservation',
        ),
    );

    const duringNoShowStart = new Date(Date.now() - 30 * 60 * 1000);
    const duringNoShowSlot = await createSlot(duringNoShowStart);
    const duringNoShowOverlapSlot = await createSlot(
      new Date(duringNoShowStart.getTime() + 30 * 60 * 1000),
    );
    const duringNoShowBookingId = await createBooking(
      duringNoShowSlot.id,
      'CONFIRMED',
    );
    const liveNoShowMatch = await createRosterMatch(
      duringNoShowSlot.startsAt,
      duringNoShowBookingId,
    );
    const liveNoShowSideOne = await createMatchSide(
      liveNoShowMatch.id,
      1,
      teams[0].id,
    );
    const liveNoShowSideTwo = await createMatchSide(
      liveNoShowMatch.id,
      2,
      teams[1].id,
    );
    await fillSide(
      liveNoShowMatch.id,
      liveNoShowSideOne,
      rosterPlayers.slice(0, 5),
    );
    await fillSide(
      liveNoShowMatch.id,
      liveNoShowSideTwo,
      rosterPlayers.slice(5, 10),
    );
    await prisma.match.update({
      where: { id: liveNoShowMatch.id },
      data: { status: 'READY' },
    });
    await prisma.match.update({
      where: { id: liveNoShowMatch.id },
      data: { status: 'LIVE' },
    });
    await prisma.booking.update({
      where: { id: duringNoShowBookingId },
      data: { status: 'NO_SHOW' },
    });
    await assert.rejects(
      prisma.match.update({
        where: { id: liveNoShowMatch.id },
        data: { status: 'CANCELLED' },
      }),
      (error) =>
        error.message.includes('matches_status_transition') ||
        error.message.includes('Invalid match status transition'),
    );
    assert.equal(
      (
        await prisma.match.findUniqueOrThrow({
          where: { id: liveNoShowMatch.id },
        })
      ).status,
      'LIVE',
    );
    await assert.rejects(
      createBooking(duringNoShowOverlapSlot.id, 'CONFIRMED'),
      (error) =>
        error.message.includes('bookings_no_overlap') ||
        error.message.includes(
          'Booking overlaps an existing active reservation',
        ),
    );

    const afterNoShowStart = new Date(Date.now() - 3 * 60 * 60 * 1000);
    const afterNoShowSlot = await createSlot(afterNoShowStart);
    const afterNoShowBookingId = await createBooking(
      afterNoShowSlot.id,
      'CONFIRMED',
    );
    await prisma.booking.update({
      where: { id: afterNoShowBookingId },
      data: { status: 'NO_SHOW' },
    });
    await assert.rejects(
      prisma.booking.update({
        where: { id: afterNoShowBookingId },
        data: { status: 'CONFIRMED' },
      }),
      (error) =>
        error.message.includes('bookings_status_transition') ||
        error.message.includes('Invalid booking status transition'),
    );
    const replacementBookingId = await createBooking(
      afterNoShowSlot.id,
      'CONFIRMED',
    );
    assert.equal(
      (
        await prisma.booking.findUniqueOrThrow({
          where: { id: afterNoShowBookingId },
        })
      ).status,
      'NO_SHOW',
    );
    assert.equal(
      (
        await prisma.booking.findUniqueOrThrow({
          where: { id: replacementBookingId },
        })
      ).status,
      'CONFIRMED',
    );
    assert.equal(
      await prisma.booking.count({
        where: { slotId: afterNoShowSlot.id },
      }),
      2,
    );

    const concurrentStart = new Date(
      start.getTime() + 12 * 24 * 60 * 60 * 1000,
    );
    const concurrentSlotA = await createSlot(concurrentStart);
    const concurrentSlotB = await createSlot(
      new Date(concurrentStart.getTime() + 30 * 60 * 1000),
    );
    const overlappingResults = await Promise.allSettled([
      createBooking(concurrentSlotA.id, 'CONFIRMED'),
      createBooking(concurrentSlotB.id, 'CONFIRMED'),
    ]);
    assert.equal(
      overlappingResults.filter((result) => result.status === 'fulfilled')
        .length,
      1,
    );
    assert.equal(
      overlappingResults.filter((result) => result.status === 'rejected')
        .length,
      1,
    );

    const nonOverlappingStart = new Date(
      start.getTime() + 14 * 24 * 60 * 60 * 1000,
    );
    const nonOverlappingSlotA = await createSlot(nonOverlappingStart);
    const nonOverlappingSlotB = await createSlot(
      new Date(nonOverlappingStart.getTime() + 3 * 60 * 60 * 1000),
    );
    const nonOverlappingResults = await Promise.allSettled([
      createBooking(nonOverlappingSlotA.id, 'CONFIRMED'),
      createBooking(nonOverlappingSlotB.id, 'CONFIRMED'),
    ]);
    assert.equal(
      nonOverlappingResults.filter((result) => result.status === 'fulfilled')
        .length,
      2,
    );

    const rollbackSlot = await createSlot(
      new Date(start.getTime() + 16 * 24 * 60 * 60 * 1000),
    );
    const rollbackBookingId = randomUUID();
    ids.bookings.push(rollbackBookingId);
    await assert.rejects(
      prisma.$transaction(async (transaction) => {
        await transaction.booking.create({
          data: {
            id: rollbackBookingId,
            slotId: rollbackSlot.id,
            bookedByUserId: player.id,
            status: 'CONFIRMED',
            priceAmountMinor: 1000n,
            currency: 'YER',
          },
        });
        throw new Error('force transaction rollback');
      }),
      /force transaction rollback/,
    );
    assert.equal(
      await prisma.booking.findUnique({ where: { id: rollbackBookingId } }),
      null,
    );
    await createBooking(rollbackSlot.id, 'CONFIRMED');
  },
);
