import type { Prisma, PrismaClient } from '../../../generated/prisma/client.js';
import { BookingManagementError } from '../application/booking.error.js';
import type {
  BookingHistoryEvent,
  BookingManagementRepository,
  BookingView,
  ReserveSlotInput,
} from '../application/booking.repository.js';
import type { BookingRepository } from '../domain/booking.repository.js';
import type { Booking } from '../domain/booking.entity.js';

const bookingInclude = {
  slot: {
    include: {
      fieldFormat: {
        select: {
          field: { select: { name: true } },
        },
      },
    },
  },
} satisfies Prisma.BookingInclude;

type BookingRecord = Prisma.BookingGetPayload<{
  include: typeof bookingInclude;
}>;
type Transaction = Prisma.TransactionClient;

interface LockedSlot {
  id: string;
  fieldId: string;
  format: string;
  startsAt: Date;
  endsAt: Date;
  priceAmountMinor: bigint;
  currency: string;
  slotStatus: string;
  fieldStatus: string;
  formatIsActive: boolean;
  now: Date;
}

function mapBooking(record: BookingRecord): BookingView {
  return {
    id: record.id,
    slotId: record.slotId,
    bookedByUserId: record.bookedByUserId,
    teamId: record.teamId,
    status: record.status,
    holdExpiresAt: record.holdExpiresAt,
    priceAmountMinor: record.priceAmountMinor.toString(),
    currency: record.currency.trim(),
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    slot: {
      id: record.slot.id,
      fieldId: record.slot.fieldId,
      fieldName: record.slot.fieldFormat.field.name,
      format: record.slot.format,
      startsAt: record.slot.startsAt,
      endsAt: record.slot.endsAt,
    },
  };
}

function isKnownRequestError(
  error: unknown,
): error is Error & { code: string; meta: unknown } {
  return (
    error instanceof Error &&
    'code' in error &&
    typeof error.code === 'string' &&
    'meta' in error
  );
}

function isUniqueViolation(error: unknown): boolean {
  return isKnownRequestError(error) && error.code === 'P2002';
}

function isReservationConstraintError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }
  const details = isKnownRequestError(error)
    ? `${error.message} ${JSON.stringify(error.meta)}`
    : error.message;
  return /bookings_no_overlap|bookings_active_slot_key|bookings_open_slot_required|bookings_status_transition/.test(
    details,
  );
}

async function setActor(transaction: Transaction, actorUserId: string) {
  await transaction.$queryRaw`
    SELECT set_config('app.actor_user_id', ${actorUserId}, true)
  `;
}

async function requireActiveUser(
  transaction: Transaction,
  userId: string,
): Promise<void> {
  const user = await transaction.user.findUnique({
    where: { id: userId },
    select: { status: true },
  });
  if (!user || user.status !== 'ACTIVE') {
    throw new BookingManagementError(
      'FORBIDDEN',
      'An active account is required for this booking action.',
    );
  }
}

async function lockBooking(
  transaction: Transaction,
  bookingId: string,
): Promise<void> {
  await transaction.$queryRaw`
    SELECT "id"
    FROM "bookings"
    WHERE "id" = ${bookingId}::uuid
    FOR UPDATE
  `;
}

async function findAccessibleBooking(
  client: PrismaClient | Transaction,
  bookingId: string,
  actorUserId: string,
  canReviewAll: boolean,
): Promise<BookingRecord | null> {
  const access: Prisma.BookingWhereInput = canReviewAll
    ? {}
    : {
        OR: [
          { bookedByUserId: actorUserId },
          {
            team: {
              memberships: {
                some: {
                  userId: actorUserId,
                  role: 'CAPTAIN',
                  status: 'ACTIVE',
                },
              },
            },
          },
          {
            slot: {
              fieldFormat: { field: { ownerUserId: actorUserId } },
            },
          },
        ],
      };
  return client.booking.findFirst({
    where: { id: bookingId, ...access },
    include: bookingInclude,
  });
}

export class PrismaBookingRepository
  implements BookingRepository, BookingManagementRepository
{
  private readonly prisma: PrismaClient;

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  async create(booking: Booking): Promise<void> {
    await this.prisma.booking.create({
      data: {
        id: booking.id,
        slotId: booking.slotId,
        bookedByUserId: booking.bookedByUserId,
        teamId: booking.teamId,
        status: booking.status,
        holdExpiresAt: booking.holdExpiresAt,
        priceAmountMinor: booking.priceAmountMinor,
        currency: booking.currency,
      },
    });
  }

  async reserveSlot(input: ReserveSlotInput): Promise<BookingView> {
    try {
      return await this.prisma.$transaction(async (transaction) => {
        await setActor(transaction, input.actorUserId);
        await requireActiveUser(transaction, input.actorUserId);

        const existing = await transaction.booking.findUnique({
          where: {
            bookedByUserId_idempotencyKey: {
              bookedByUserId: input.actorUserId,
              idempotencyKey: input.idempotencyKey,
            },
          },
          include: bookingInclude,
        });
        if (existing) {
          if (
            existing.slotId !== input.slotId ||
            existing.teamId !== input.teamId
          ) {
            throw new BookingManagementError(
              'CONFLICT',
              'Idempotency-Key was already used for a different booking request.',
            );
          }
          return mapBooking(existing);
        }

        if (input.teamId) {
          const teams = await transaction.$queryRaw<{ id: string }[]>`
            SELECT "id"
            FROM "teams"
            WHERE "id" = ${input.teamId}::uuid
              AND "status" = 'ACTIVE'
            FOR UPDATE
          `;
          if (teams.length === 0) {
            throw new BookingManagementError(
              'NOT_FOUND',
              'Active team was not found.',
            );
          }
          const captain = await transaction.teamMembership.findFirst({
            where: {
              teamId: input.teamId,
              userId: input.actorUserId,
              role: 'CAPTAIN',
              status: 'ACTIVE',
            },
            select: { id: true },
          });
          if (!captain) {
            throw new BookingManagementError(
              'FORBIDDEN',
              'Only the active team captain can book for this team.',
            );
          }
        }

        const slots = await transaction.$queryRaw<LockedSlot[]>`
          SELECT
            slot."id",
            slot."field_id" AS "fieldId",
            slot."format"::text AS "format",
            slot."starts_at" AS "startsAt",
            slot."ends_at" AS "endsAt",
            slot."price_amount_minor" AS "priceAmountMinor",
            slot."currency",
            slot."status"::text AS "slotStatus",
            field."status"::text AS "fieldStatus",
            field_format."is_active" AS "formatIsActive",
            clock_timestamp() AS "now"
          FROM "field_slots" AS slot
          JOIN "fields" AS field ON field."id" = slot."field_id"
          JOIN "field_formats" AS field_format
            ON field_format."field_id" = slot."field_id"
            AND field_format."format" = slot."format"
          WHERE slot."id" = ${input.slotId}::uuid
          FOR UPDATE OF slot
        `;
        const slot = slots[0];
        if (!slot) {
          throw new BookingManagementError('NOT_FOUND', 'Slot was not found.');
        }
        if (
          slot.slotStatus !== 'OPEN' ||
          slot.fieldStatus !== 'ACTIVE' ||
          !slot.formatIsActive ||
          slot.startsAt <= slot.now
        ) {
          throw new BookingManagementError(
            'CONFLICT',
            'This slot is not available for booking.',
          );
        }

        const record = await transaction.booking.create({
          data: {
            slotId: slot.id,
            bookedByUserId: input.actorUserId,
            teamId: input.teamId,
            status: 'HELD',
            priceAmountMinor: slot.priceAmountMinor,
            currency: slot.currency.trim(),
            idempotencyKey: input.idempotencyKey,
          },
          include: bookingInclude,
        });
        return mapBooking(record);
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        const existing = await this.prisma.booking.findUnique({
          where: {
            bookedByUserId_idempotencyKey: {
              bookedByUserId: input.actorUserId,
              idempotencyKey: input.idempotencyKey,
            },
          },
          include: bookingInclude,
        });
        if (existing) {
          if (
            existing.slotId !== input.slotId ||
            existing.teamId !== input.teamId
          ) {
            throw new BookingManagementError(
              'CONFLICT',
              'Idempotency-Key was already used for a different booking request.',
            );
          }
          return mapBooking(existing);
        }
        throw new BookingManagementError(
          'CONFLICT',
          'This slot overlaps an existing active booking.',
        );
      }
      if (isReservationConstraintError(error)) {
        const existing = await this.prisma.booking.findUnique({
          where: {
            bookedByUserId_idempotencyKey: {
              bookedByUserId: input.actorUserId,
              idempotencyKey: input.idempotencyKey,
            },
          },
          include: bookingInclude,
        });
        if (existing) {
          if (
            existing.slotId !== input.slotId ||
            existing.teamId !== input.teamId
          ) {
            throw new BookingManagementError(
              'CONFLICT',
              'Idempotency-Key was already used for a different booking request.',
            );
          }
          return mapBooking(existing);
        }
        throw new BookingManagementError(
          'CONFLICT',
          'This slot overlaps an existing active booking or is no longer available.',
        );
      }
      throw error;
    }
  }

  async confirmBooking(
    bookingId: string,
    actorUserId: string,
  ): Promise<BookingView> {
    const outcome = await this.prisma.$transaction(async (transaction) => {
      await setActor(transaction, actorUserId);
      await requireActiveUser(transaction, actorUserId);
      const reviewer = await transaction.userRole.findFirst({
        where: {
          userId: actorUserId,
          role: { in: ['FINANCE_REVIEWER', 'PLATFORM_ADMIN'] },
        },
        select: { role: true },
      });
      if (!reviewer) {
        throw new BookingManagementError(
          'FORBIDDEN',
          'An authorized finance reviewer is required to confirm payment.',
        );
      }

      await lockBooking(transaction, bookingId);
      const record = await transaction.booking.findUnique({
        where: { id: bookingId },
        include: bookingInclude,
      });
      if (!record) {
        throw new BookingManagementError('NOT_FOUND', 'Booking was not found.');
      }
      if (record.status === 'CONFIRMED') {
        return { booking: mapBooking(record), expired: false };
      }
      if (record.status !== 'HELD' || !record.holdExpiresAt) {
        throw new BookingManagementError(
          'CONFLICT',
          'Only an active payment hold can be confirmed.',
        );
      }

      const [{ now }] = await transaction.$queryRaw<{ now: Date }[]>`
        SELECT clock_timestamp() AS "now"
      `;
      if (record.holdExpiresAt <= now) {
        const expired = await transaction.booking.update({
          where: { id: bookingId },
          data: { status: 'EXPIRED' },
          include: bookingInclude,
        });
        return { booking: mapBooking(expired), expired: true };
      }

      const confirmed = await transaction.booking.update({
        where: { id: bookingId },
        data: { status: 'CONFIRMED' },
        include: bookingInclude,
      });
      return { booking: mapBooking(confirmed), expired: false };
    });
    if (outcome.expired) {
      throw new BookingManagementError(
        'CONFLICT',
        'The payment hold expired before confirmation.',
      );
    }
    return outcome.booking;
  }

  async cancelBooking(
    bookingId: string,
    actorUserId: string,
  ): Promise<BookingView> {
    const outcome = await this.prisma.$transaction(async (transaction) => {
      await setActor(transaction, actorUserId);
      await requireActiveUser(transaction, actorUserId);
      await lockBooking(transaction, bookingId);
      const record = await transaction.booking.findUnique({
        where: { id: bookingId },
        include: bookingInclude,
      });
      if (!record) {
        throw new BookingManagementError('NOT_FOUND', 'Booking was not found.');
      }

      let permitted = record.bookedByUserId === actorUserId;
      if (!permitted && record.teamId) {
        await transaction.$queryRaw`
          SELECT "id"
          FROM "teams"
          WHERE "id" = ${record.teamId}::uuid
          FOR UPDATE
        `;
        const captain = await transaction.teamMembership.findFirst({
          where: {
            teamId: record.teamId,
            userId: actorUserId,
            role: 'CAPTAIN',
            status: 'ACTIVE',
          },
          select: { id: true },
        });
        permitted = captain !== null;
      }
      if (!permitted) {
        throw new BookingManagementError(
          'FORBIDDEN',
          'Only the booking customer or active team captain can cancel it.',
        );
      }
      if (!['HELD', 'CONFIRMED'].includes(record.status)) {
        throw new BookingManagementError(
          'CONFLICT',
          'Only an active booking can be cancelled.',
        );
      }

      const [{ now }] = await transaction.$queryRaw<{ now: Date }[]>`
        SELECT clock_timestamp() AS "now"
      `;
      if (
        record.status === 'HELD' &&
        record.holdExpiresAt &&
        record.holdExpiresAt <= now
      ) {
        const expired = await transaction.booking.update({
          where: { id: bookingId },
          data: { status: 'EXPIRED' },
          include: bookingInclude,
        });
        return { booking: mapBooking(expired), expired: true };
      }
      if (
        record.slot.startsAt.getTime() - now.getTime() <
        24 * 60 * 60 * 1000
      ) {
        throw new BookingManagementError(
          'CONFLICT',
          'A booking can only be cancelled at least 24 hours before the slot.',
        );
      }

      const cancelled = await transaction.booking.update({
        where: { id: bookingId },
        data: { status: 'CANCELLED' },
        include: bookingInclude,
      });
      return { booking: mapBooking(cancelled), expired: false };
    });
    if (outcome.expired) {
      throw new BookingManagementError(
        'CONFLICT',
        'The payment hold expired and the slot has been released.',
      );
    }
    return outcome.booking;
  }

  async listBookings(
    actorUserId: string,
    canReviewAll: boolean,
  ): Promise<BookingView[]> {
    const access: Prisma.BookingWhereInput = canReviewAll
      ? {}
      : {
          OR: [
            { bookedByUserId: actorUserId },
            {
              team: {
                memberships: {
                  some: {
                    userId: actorUserId,
                    role: 'CAPTAIN',
                    status: 'ACTIVE',
                  },
                },
              },
            },
            {
              slot: {
                fieldFormat: { field: { ownerUserId: actorUserId } },
              },
            },
          ],
        };
    const records = await this.prisma.booking.findMany({
      where: access,
      include: bookingInclude,
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return records.map(mapBooking);
  }

  async findBooking(
    bookingId: string,
    actorUserId: string,
    canReviewAll: boolean,
  ): Promise<BookingView | null> {
    const record = await findAccessibleBooking(
      this.prisma,
      bookingId,
      actorUserId,
      canReviewAll,
    );
    return record ? mapBooking(record) : null;
  }

  async listBookingHistory(
    bookingId: string,
    actorUserId: string,
    canReviewAll: boolean,
  ): Promise<BookingHistoryEvent[] | null> {
    const booking = await findAccessibleBooking(
      this.prisma,
      bookingId,
      actorUserId,
      canReviewAll,
    );
    if (!booking) {
      return null;
    }
    const events = await this.prisma.bookingEvent.findMany({
      where: { bookingId },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: {
        id: true,
        actorUserId: true,
        fromStatus: true,
        toStatus: true,
        createdAt: true,
      },
    });
    return events;
  }
}
