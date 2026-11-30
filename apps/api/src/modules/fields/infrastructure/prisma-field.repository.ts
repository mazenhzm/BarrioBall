import { Prisma, PrismaClient } from '../../../generated/prisma/client.js';
import { FieldManagementError } from '../application/field.error.js';
import type {
  FieldClosureView,
  FieldAdminView,
  FieldProfileInput,
  FieldProfileUpdate,
  FieldProfileView,
  FieldRepository,
  FieldSlotView,
} from '../application/field.repository.js';
import {
  adenDateBounds,
  type FieldAvailabilityConfiguration,
  type FieldFormatPrice,
  type FieldScheduleWindow,
  type FieldSlotCandidate,
} from '../domain/field-availability.js';

type DatabaseClient = Prisma.TransactionClient | PrismaClient;

const publicFieldSelect = {
  id: true,
  name: true,
  address: true,
  city: true,
  description: true,
  latitude: true,
  longitude: true,
  status: true,
  createdAt: true,
  formats: {
    where: { isActive: true },
    orderBy: { format: 'asc' },
    select: {
      format: true,
      priceAmountMinor: true,
      currency: true,
    },
  },
} satisfies Prisma.FieldSelect;

const adminFieldSelect = {
  ...publicFieldSelect,
  ownerUserId: true,
} satisfies Prisma.FieldSelect;

type FieldRecord = Prisma.FieldGetPayload<{ select: typeof publicFieldSelect }>;
type AdminFieldRecord = Prisma.FieldGetPayload<{
  select: typeof adminFieldSelect;
}>;

function mapField(record: FieldRecord) {
  return {
    id: record.id,
    name: record.name,
    address: record.address,
    city: record.city,
    description: record.description,
    latitude: record.latitude === null ? null : Number(record.latitude),
    longitude: record.longitude === null ? null : Number(record.longitude),
    status: record.status,
    createdAt: record.createdAt,
    formats: record.formats.map((format) => ({
      format: format.format,
      priceAmountMinor: format.priceAmountMinor.toString(),
      currency: format.currency.trim(),
    })),
  };
}

function mapAdminField(record: AdminFieldRecord): FieldAdminView {
  return { ...mapField(record), ownerUserId: record.ownerUserId };
}

function timeAsDate(value: string): Date {
  return new Date(`1970-01-01T${value}:00.000Z`);
}

function timeAsString(value: Date): string {
  return `${String(value.getUTCHours()).padStart(2, '0')}:${String(
    value.getUTCMinutes(),
  ).padStart(2, '0')}`;
}

async function findOwnedField(
  transaction: Prisma.TransactionClient,
  fieldId: string,
  ownerUserId: string,
) {
  const fields = await transaction.$queryRaw<{ id: string }[]>`
    SELECT "id"
    FROM "fields"
    WHERE "id" = ${fieldId}::uuid
      AND "owner_user_id" = ${ownerUserId}::uuid
      AND "status" IN ('PENDING', 'ACTIVE')
    FOR UPDATE
  `;
  const field = fields[0];
  if (!field) {
    throw new FieldManagementError(
      'FORBIDDEN',
      'An active owner of this field is required.',
    );
  }
}

async function requireActiveUser(
  client: DatabaseClient,
  userId: string,
  verified = false,
): Promise<void> {
  const user = await client.user.findUnique({
    where: { id: userId },
    select: { status: true, phoneVerifiedAt: true },
  });
  if (
    !user ||
    user.status !== 'ACTIVE' ||
    (verified && user.phoneVerifiedAt === null)
  ) {
    throw new FieldManagementError(
      'FORBIDDEN',
      verified
        ? 'An active, contact-verified account is required to register a field.'
        : 'An active account is required for this field action.',
    );
  }
}

function activeReservationWhere(now: Date): Prisma.BookingWhereInput {
  return {
    OR: [
      { status: { in: ['REQUESTED', 'CONFIRMED'] } },
      { status: 'HELD', holdExpiresAt: { gt: now } },
    ],
  };
}

function configurationKey(
  configuration: FieldAvailabilityConfiguration,
): string {
  return JSON.stringify({
    schedules: [...configuration.schedules]
      .sort(
        (left, right) =>
          left.weekday - right.weekday ||
          left.opensAt.localeCompare(right.opensAt),
      )
      .map(({ weekday, opensAt, closesAt }) => [weekday, opensAt, closesAt]),
    formats: [...configuration.formats]
      .sort((left, right) => left.format.localeCompare(right.format))
      .map(({ format, priceAmountMinor, currency }) => [
        format,
        priceAmountMinor.toString(),
        currency,
      ]),
    closures: [...configuration.closures]
      .sort(
        (left, right) =>
          left.startsAt.getTime() - right.startsAt.getTime() ||
          left.endsAt.getTime() - right.endsAt.getTime(),
      )
      .map(({ startsAt, endsAt }) => [
        startsAt.toISOString(),
        endsAt.toISOString(),
      ]),
  });
}

async function readAvailabilityConfiguration(
  client: DatabaseClient,
  fieldId: string,
  date: string,
): Promise<FieldAvailabilityConfiguration | null> {
  const { start, end } = adenDateBounds(date);
  const field = await client.field.findFirst({
    where: { id: fieldId, status: 'ACTIVE' },
    select: {
      schedules: {
        orderBy: [{ weekday: 'asc' }, { opensAt: 'asc' }],
        select: { weekday: true, opensAt: true, closesAt: true },
      },
      formats: {
        where: { isActive: true },
        orderBy: { format: 'asc' },
        select: {
          format: true,
          priceAmountMinor: true,
          currency: true,
        },
      },
      closures: {
        where: { startsAt: { lt: end }, endsAt: { gt: start } },
        orderBy: { startsAt: 'asc' },
        select: { startsAt: true, endsAt: true },
      },
    },
  });
  if (!field) {
    return null;
  }
  return {
    schedules: field.schedules.map((schedule) => ({
      weekday: schedule.weekday,
      opensAt: timeAsString(schedule.opensAt),
      closesAt: timeAsString(schedule.closesAt),
    })),
    formats: field.formats.map((format) => ({
      format: format.format,
      priceAmountMinor: format.priceAmountMinor,
      currency: format.currency.trim() as 'YER',
    })),
    closures: field.closures,
  };
}

export class PrismaFieldRepository implements FieldRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async createField(
    ownerUserId: string,
    input: FieldProfileInput,
  ): Promise<FieldProfileView> {
    const record = await this.prisma.$transaction(async (transaction) => {
      await requireActiveUser(transaction, ownerUserId, true);
      const field = await transaction.field.create({
        data: { ownerUserId, ...input },
      });
      await transaction.userRole.upsert({
        where: { userId_role: { userId: ownerUserId, role: 'FIELD_OWNER' } },
        create: { userId: ownerUserId, role: 'FIELD_OWNER' },
        update: {},
      });
      return transaction.field.findUniqueOrThrow({
        where: { id: field.id },
        select: publicFieldSelect,
      });
    });
    return mapField(record);
  }

  async listActiveFields(): Promise<FieldProfileView[]> {
    const records = await this.prisma.field.findMany({
      where: { status: 'ACTIVE' },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      take: 100,
      select: publicFieldSelect,
    });
    return records.map(mapField);
  }

  async listFieldsForAdmin(
    status: 'PENDING' | 'ACTIVE' | 'SUSPENDED' | 'ARCHIVED',
  ) {
    const records = await this.prisma.field.findMany({
      where: { status },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: adminFieldSelect,
    });
    return records.map(mapAdminField);
  }

  async listOwnedFields(ownerUserId: string): Promise<FieldProfileView[]> {
    const records = await this.prisma.field.findMany({
      where: { ownerUserId },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      select: publicFieldSelect,
    });
    return records.map(mapField);
  }

  async findActiveField(fieldId: string): Promise<FieldProfileView | null> {
    const record = await this.prisma.field.findFirst({
      where: { id: fieldId, status: 'ACTIVE' },
      select: publicFieldSelect,
    });
    return record ? mapField(record) : null;
  }

  async updateProfile(
    fieldId: string,
    ownerUserId: string,
    input: FieldProfileUpdate,
  ): Promise<FieldProfileView> {
    const record = await this.prisma.$transaction(async (transaction) => {
      await findOwnedField(transaction, fieldId, ownerUserId);
      await transaction.field.update({ where: { id: fieldId }, data: input });
      return transaction.field.findUniqueOrThrow({
        where: { id: fieldId },
        select: publicFieldSelect,
      });
    });
    return mapField(record);
  }

  async setFormats(
    fieldId: string,
    ownerUserId: string,
    formats: FieldFormatPrice[],
  ): Promise<void> {
    await this.prisma.$transaction(async (transaction) => {
      await findOwnedField(transaction, fieldId, ownerUserId);
      const retainedFormats = formats.map(({ format }) => format);
      await transaction.fieldFormat.updateMany({
        where: {
          fieldId,
          ...(retainedFormats.length > 0
            ? { format: { notIn: retainedFormats } }
            : {}),
        },
        data: { isActive: false },
      });
      for (const format of formats) {
        await transaction.fieldFormat.upsert({
          where: {
            fieldId_format: { fieldId, format: format.format },
          },
          create: {
            fieldId,
            format: format.format,
            priceAmountMinor: format.priceAmountMinor,
            currency: format.currency,
          },
          update: {
            priceAmountMinor: format.priceAmountMinor,
            currency: format.currency,
            isActive: true,
          },
        });
      }
      const now = new Date();
      await transaction.fieldSlot.updateMany({
        where: {
          fieldId,
          ...(retainedFormats.length > 0
            ? { format: { notIn: retainedFormats } }
            : {}),
          bookings: { none: activeReservationWhere(now) },
          AND: [
            {
              OR: [
                { endsAt: { lte: now } },
                { bookings: { none: { status: 'NO_SHOW' } } },
              ],
            },
          ],
        },
        data: { status: 'CLOSED' },
      });
    });
  }

  async setSchedule(
    fieldId: string,
    ownerUserId: string,
    schedule: FieldScheduleWindow[],
  ): Promise<void> {
    await this.prisma.$transaction(async (transaction) => {
      await findOwnedField(transaction, fieldId, ownerUserId);
      const now = new Date();
      await transaction.fieldSlot.updateMany({
        where: {
          fieldId,
          startsAt: { gt: now },
          bookings: { none: activeReservationWhere(now) },
          AND: [
            {
              OR: [
                { endsAt: { lte: now } },
                { bookings: { none: { status: 'NO_SHOW' } } },
              ],
            },
          ],
        },
        data: { status: 'CLOSED' },
      });
      await transaction.fieldSchedule.deleteMany({ where: { fieldId } });
      if (schedule.length > 0) {
        await transaction.fieldSchedule.createMany({
          data: schedule.map((window) => ({
            fieldId,
            weekday: window.weekday,
            opensAt: timeAsDate(window.opensAt),
            closesAt: timeAsDate(window.closesAt),
          })),
        });
      }
    });
  }

  async createClosure(
    fieldId: string,
    ownerUserId: string,
    startsAt: Date,
    endsAt: Date,
    reason: string | null,
  ): Promise<FieldClosureView> {
    return this.prisma.$transaction(async (transaction) => {
      await findOwnedField(transaction, fieldId, ownerUserId);
      const now = new Date();
      const reservedSlot = await transaction.fieldSlot.findFirst({
        where: {
          fieldId,
          startsAt: { lt: endsAt },
          endsAt: { gt: startsAt },
          OR: [
            { bookings: { some: activeReservationWhere(now) } },
            {
              endsAt: { gt: now },
              bookings: { some: { status: 'NO_SHOW' } },
            },
          ],
        },
        select: { id: true },
      });
      if (reservedSlot) {
        throw new FieldManagementError(
          'CONFLICT',
          'A closure cannot overlap a reserved field slot.',
        );
      }
      const closure = await transaction.fieldClosure.create({
        data: { fieldId, startsAt, endsAt, reason },
      });
      await transaction.fieldSlot.updateMany({
        where: {
          fieldId,
          startsAt: { lt: endsAt },
          endsAt: { gt: startsAt },
          AND: [
            { bookings: { none: activeReservationWhere(now) } },
            {
              OR: [
                { endsAt: { lte: now } },
                { bookings: { none: { status: 'NO_SHOW' } } },
              ],
            },
          ],
        },
        data: { status: 'CLOSED' },
      });
      return {
        id: closure.id,
        fieldId: closure.fieldId,
        startsAt: closure.startsAt,
        endsAt: closure.endsAt,
        reason: closure.reason,
      };
    });
  }

  async verifyField(
    fieldId: string,
    status: 'ACTIVE' | 'SUSPENDED' | 'ARCHIVED',
  ): Promise<FieldProfileView> {
    const record = await this.prisma.$transaction(async (transaction) => {
      const fields = await transaction.$queryRaw<
        Array<{
          id: string;
          status: 'PENDING' | 'ACTIVE' | 'SUSPENDED' | 'ARCHIVED';
        }>
      >`
        SELECT "id", "status"
        FROM "fields"
        WHERE "id" = ${fieldId}::uuid
        FOR UPDATE
      `;
      const field = fields[0];
      if (!field) {
        throw new FieldManagementError('NOT_FOUND', 'Field was not found.');
      }
      if (field.status === 'ARCHIVED') {
        throw new FieldManagementError(
          'CONFLICT',
          'An archived field cannot change status.',
        );
      }
      if (status === 'ACTIVE') {
        const [formatCount, scheduleCount] = await Promise.all([
          transaction.fieldFormat.count({
            where: { fieldId, isActive: true },
          }),
          transaction.fieldSchedule.count({ where: { fieldId } }),
        ]);
        if (formatCount === 0 || scheduleCount === 0) {
          throw new FieldManagementError(
            'CONFLICT',
            'A field needs at least one priced format and weekly schedule before verification.',
          );
        }
      }
      await transaction.field.update({
        where: { id: fieldId },
        data: { status },
      });
      if (status !== 'ACTIVE') {
        const now = new Date();
        await transaction.fieldSlot.updateMany({
          where: {
            fieldId,
            status: 'OPEN',
            bookings: { none: activeReservationWhere(now) },
            AND: [
              {
                OR: [
                  { endsAt: { lte: now } },
                  { bookings: { none: { status: 'NO_SHOW' } } },
                ],
              },
            ],
          },
          data: { status: 'CLOSED' },
        });
      }
      return transaction.field.findUniqueOrThrow({
        where: { id: fieldId },
        select: publicFieldSelect,
      });
    });
    return mapField(record);
  }

  async loadAvailabilityConfiguration(
    fieldId: string,
    date: string,
  ): Promise<FieldAvailabilityConfiguration | null> {
    return readAvailabilityConfiguration(this.prisma, fieldId, date);
  }

  async synchronizeSlots(
    fieldId: string,
    date: string,
    expectedConfiguration: FieldAvailabilityConfiguration,
    candidates: FieldSlotCandidate[],
  ): Promise<void> {
    const { start, end } = adenDateBounds(date);
    await this.prisma.$transaction(async (transaction) => {
      const fields = await transaction.$queryRaw<{ id: string }[]>`
        SELECT "id"
        FROM "fields"
        WHERE "id" = ${fieldId}::uuid AND "status" = 'ACTIVE'
        FOR UPDATE
      `;
      if (!fields[0]) {
        throw new FieldManagementError(
          'NOT_FOUND',
          'Active field was not found.',
        );
      }
      const currentConfiguration = await readAvailabilityConfiguration(
        transaction,
        fieldId,
        date,
      );
      if (
        !currentConfiguration ||
        configurationKey(currentConfiguration) !==
          configurationKey(expectedConfiguration)
      ) {
        throw new FieldManagementError(
          'CONFLICT',
          'Field availability changed during generation; retry the query.',
        );
      }
      const now = new Date();
      await transaction.fieldSlot.updateMany({
        where: {
          fieldId,
          startsAt: { gte: start, lt: end },
          AND: [
            { bookings: { none: activeReservationWhere(now) } },
            {
              OR: [
                { endsAt: { lte: now } },
                { bookings: { none: { status: 'NO_SHOW' } } },
              ],
            },
          ],
        },
        data: { status: 'CLOSED' },
      });
      for (const candidate of candidates) {
        await transaction.fieldSlot.upsert({
          where: {
            fieldId_format_startsAt: {
              fieldId,
              format: candidate.format,
              startsAt: candidate.startsAt,
            },
          },
          create: {
            fieldId,
            format: candidate.format,
            startsAt: candidate.startsAt,
            endsAt: candidate.endsAt,
            priceAmountMinor: candidate.priceAmountMinor,
            currency: candidate.currency,
          },
          update: { status: 'OPEN' },
        });
      }
    });
  }

  async listAvailableSlots(
    fieldId: string,
    date: string,
    format: FieldSlotView['format'],
  ): Promise<FieldSlotView[]> {
    const { start, end } = adenDateBounds(date);
    const now = new Date();
    const records = await this.prisma.fieldSlot.findMany({
      where: {
        fieldId,
        fieldFormat: {
          field: { status: 'ACTIVE' },
          isActive: true,
        },
        format,
        status: 'OPEN',
        startsAt: { gte: start, lt: end, gt: now },
        AND: [
          { bookings: { none: activeReservationWhere(now) } },
          {
            OR: [
              { endsAt: { lte: now } },
              { bookings: { none: { status: 'NO_SHOW' } } },
            ],
          },
        ],
      },
      orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
      select: {
        id: true,
        format: true,
        startsAt: true,
        endsAt: true,
        priceAmountMinor: true,
        currency: true,
      },
    });
    return records.map((slot) => ({
      id: slot.id,
      format: slot.format,
      startsAt: slot.startsAt,
      endsAt: slot.endsAt,
      priceAmountMinor: slot.priceAmountMinor.toString(),
      currency: slot.currency.trim() as 'YER',
    }));
  }
}
