import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { BookingManagementError } from '../apps/api/dist/modules/bookings/application/booking.error.js';
import { PrismaBookingRepository } from '../apps/api/dist/modules/bookings/infrastructure/prisma-booking.repository.js';

const databaseUrl = process.env.TEST_DATABASE_URL;

test(
  'PostgreSQL atomically reserves slots, expires holds, and records booking history',
  { skip: !databaseUrl },
  async (t) => {
    const [{ PrismaClient }, { PrismaPg }] = await Promise.all([
      import('../apps/api/dist/generated/prisma/client.js'),
      import('@prisma/adapter-pg'),
    ]);
    const prisma = new PrismaClient({
      adapter: new PrismaPg({ connectionString: databaseUrl }),
    });
    const ids = {
      users: [],
      fields: [],
      teams: [],
      slots: [],
      bookings: [],
    };

    await t.after(async () => {
      await prisma.booking.deleteMany({ where: { id: { in: ids.bookings } } });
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

    const captain = await prisma.user.create({
      data: { displayName: `captain-${randomUUID()}` },
    });
    const member = await prisma.user.create({
      data: { displayName: `member-${randomUUID()}` },
    });
    const owner = await prisma.user.create({
      data: { displayName: `owner-${randomUUID()}` },
    });
    const reviewer = await prisma.user.create({
      data: {
        displayName: `reviewer-${randomUUID()}`,
        roles: { create: { role: 'FINANCE_REVIEWER' } },
      },
    });
    ids.users.push(captain.id, member.id, owner.id, reviewer.id);

    const team = await prisma.team.create({
      data: {
        name: `team-${randomUUID()}`,
        slug: `team-${randomUUID()}`,
        createdByUserId: captain.id,
        memberships: {
          create: [
            { userId: captain.id, role: 'CAPTAIN' },
            { userId: member.id, role: 'MEMBER' },
          ],
        },
      },
    });
    ids.teams.push(team.id);

    const field = await prisma.field.create({
      data: {
        ownerUserId: owner.id,
        name: `field-${randomUUID()}`,
        address: 'Booking engine integration test',
        status: 'ACTIVE',
        formats: {
          create: {
            format: 'FIVE_A_SIDE',
            priceAmountMinor: 1250n,
            currency: 'YER',
          },
        },
      },
    });
    ids.fields.push(field.id);

    async function createSlot(daysAhead) {
      const startsAt = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000);
      startsAt.setUTCHours(10, 0, 0, 0);
      const slot = await prisma.fieldSlot.create({
        data: {
          fieldId: field.id,
          format: 'FIVE_A_SIDE',
          startsAt,
          endsAt: new Date(startsAt.getTime() + 90 * 60 * 1000),
          priceAmountMinor: 1250n,
          currency: 'YER',
        },
      });
      ids.slots.push(slot.id);
      return slot;
    }

    const concurrentSlot = await createSlot(3);
    const expirySlot = await createSlot(4);
    const teamSlot = await createSlot(5);
    const idempotentSlot = await createSlot(6);
    await prisma.fieldFormat.update({
      where: {
        fieldId_format: {
          fieldId: field.id,
          format: 'FIVE_A_SIDE',
        },
      },
      data: { priceAmountMinor: 9999n },
    });
    const repository = new PrismaBookingRepository(prisma);

    const contenders = [
      {
        actorUserId: captain.id,
        slotId: concurrentSlot.id,
        teamId: null,
        idempotencyKey: `concurrent-${randomUUID()}`,
      },
      {
        actorUserId: member.id,
        slotId: concurrentSlot.id,
        teamId: null,
        idempotencyKey: `concurrent-${randomUUID()}`,
      },
    ];
    const concurrentResults = await Promise.allSettled(
      contenders.map((input) => repository.reserveSlot(input)),
    );
    const successful = concurrentResults.filter(
      (result) => result.status === 'fulfilled',
    );
    const rejected = concurrentResults.filter(
      (result) => result.status === 'rejected',
    );
    assert.equal(successful.length, 1);
    assert.equal(rejected.length, 1);
    assert.ok(
      rejected[0].reason instanceof BookingManagementError &&
        rejected[0].reason.code === 'CONFLICT',
    );
    ids.bookings.push(successful[0].value.id);

    const duplicateInput = {
      actorUserId: captain.id,
      slotId: idempotentSlot.id,
      teamId: null,
      idempotencyKey: `duplicate-${randomUUID()}`,
    };
    const duplicateResults = await Promise.all([
      repository.reserveSlot(duplicateInput),
      repository.reserveSlot(duplicateInput),
    ]);
    assert.equal(duplicateResults[0].id, duplicateResults[1].id);
    ids.bookings.push(duplicateResults[0].id);
    assert.equal(
      await prisma.booking.count({
        where: { slotId: idempotentSlot.id },
      }),
      1,
    );

    const hold = await repository.reserveSlot({
      actorUserId: captain.id,
      slotId: expirySlot.id,
      teamId: null,
      idempotencyKey: `expired-${randomUUID()}`,
    });
    ids.bookings.push(hold.id);
    await prisma.$executeRaw`
      UPDATE "bookings"
      SET "hold_expires_at" = clock_timestamp() - INTERVAL '1 second'
      WHERE "id" = ${hold.id}::uuid
    `;
    const replacement = await repository.reserveSlot({
      actorUserId: member.id,
      slotId: expirySlot.id,
      teamId: null,
      idempotencyKey: `replacement-${randomUUID()}`,
    });
    ids.bookings.push(replacement.id);
    assert.equal(
      (await prisma.booking.findUniqueOrThrow({ where: { id: hold.id } }))
        .status,
      'EXPIRED',
    );
    const expirationEvent = await prisma.bookingEvent.findFirstOrThrow({
      where: { bookingId: hold.id, toStatus: 'EXPIRED' },
    });
    assert.equal(expirationEvent.actorUserId, null);

    await assert.rejects(
      repository.reserveSlot({
        actorUserId: member.id,
        slotId: teamSlot.id,
        teamId: team.id,
        idempotencyKey: `member-team-${randomUUID()}`,
      }),
      (error) =>
        error instanceof BookingManagementError && error.code === 'FORBIDDEN',
    );
    const teamBooking = await repository.reserveSlot({
      actorUserId: captain.id,
      slotId: teamSlot.id,
      teamId: team.id,
      idempotencyKey: `captain-team-${randomUUID()}`,
    });
    ids.bookings.push(teamBooking.id);
    assert.equal(teamBooking.priceAmountMinor, '1250');

    const winningInput =
      contenders[
        concurrentResults.findIndex((result) => result.status === 'fulfilled')
      ];
    const replay = await repository.reserveSlot(winningInput);
    assert.equal(
      concurrentResults.find((result) => result.status === 'fulfilled').value
        .id,
      replay.id,
    );
    await assert.rejects(
      repository.reserveSlot({
        ...winningInput,
        slotId: expirySlot.id,
      }),
      (error) =>
        error instanceof BookingManagementError && error.code === 'CONFLICT',
    );

    await repository.confirmBooking(teamBooking.id, reviewer.id);
    await repository.cancelBooking(teamBooking.id, captain.id);
    const history = await repository.listBookingHistory(
      teamBooking.id,
      captain.id,
      false,
    );
    assert.deepEqual(
      history.map((event) => [event.fromStatus, event.toStatus]),
      [
        [null, 'HELD'],
        ['HELD', 'CONFIRMED'],
        ['CONFIRMED', 'CANCELLED'],
      ],
    );
    assert.equal(history[1].actorUserId, reviewer.id);
  },
);
