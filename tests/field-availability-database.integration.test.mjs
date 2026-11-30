import assert from 'node:assert/strict';
import { randomInt } from 'node:crypto';
import test from 'node:test';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../apps/api/dist/generated/prisma/client.js';
import { FieldService } from '../apps/api/dist/modules/fields/application/field.service.js';
import { PrismaFieldRepository } from '../apps/api/dist/modules/fields/infrastructure/prisma-field.repository.js';

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

function createTestPrisma() {
  if (!testDatabaseUrl) {
    throw new Error('TEST_DATABASE_URL is required for this integration test.');
  }
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString: testDatabaseUrl }),
  });
}

test(
  'field onboarding, verification, UTC slots, closures, and price snapshots persist',
  { skip: !testDatabaseUrl },
  async (t) => {
    const prisma = createTestPrisma();
    const service = new FieldService(new PrismaFieldRepository(prisma));
    const userIds = [];
    const fieldIds = [];
    let phoneSuffix = randomInt(100_000_000, 999_000_000);

    const createUser = async (displayName) => {
      phoneSuffix += 1;
      const user = await prisma.user.create({
        data: {
          phone: `+967${phoneSuffix}`,
          displayName,
          passwordHash: 'integration-test-hash',
          phoneVerifiedAt: new Date(),
        },
        select: { id: true },
      });
      userIds.push(user.id);
      return user.id;
    };

    await t.after(async () => {
      if (fieldIds.length > 0) {
        await prisma.fieldClosure.deleteMany({
          where: { fieldId: { in: fieldIds } },
        });
        await prisma.fieldSchedule.deleteMany({
          where: { fieldId: { in: fieldIds } },
        });
        await prisma.fieldSlot.deleteMany({
          where: { fieldId: { in: fieldIds } },
        });
        await prisma.fieldFormat.deleteMany({
          where: { fieldId: { in: fieldIds } },
        });
        await prisma.field.deleteMany({ where: { id: { in: fieldIds } } });
      }
      if (userIds.length > 0) {
        await prisma.userRole.deleteMany({
          where: { userId: { in: userIds } },
        });
        await prisma.user.deleteMany({ where: { id: { in: userIds } } });
      }
      await prisma.$disconnect();
    });

    const ownerId = await createUser('Field owner');
    const otherOwnerId = await createUser('Different field owner');
    const field = await service.createField(ownerId, {
      name: 'Test ground',
      address: '1 Test Road',
      city: 'عدن',
      latitude: 12.8,
      longitude: 45.0,
    });
    fieldIds.push(field.id);
    assert.equal(field.status, 'PENDING');
    const pendingFields = await service.listFieldsForAdmin(undefined);
    assert.equal(
      pendingFields.some(
        ({ id, ownerUserId }) => id === field.id && ownerUserId === ownerId,
      ),
      true,
    );
    assert.equal(
      await prisma.userRole.count({
        where: { userId: ownerId, role: 'FIELD_OWNER' },
      }),
      1,
    );

    await service.setFormats(field.id, ownerId, [
      { format: 'FIVE_A_SIDE', priceAmountMinor: 1250 },
    ]);
    await service.setSchedule(field.id, ownerId, [
      { weekday: 1, opensAt: '08:00', closesAt: '12:00' },
    ]);
    await assert.rejects(
      service.updateProfile(field.id, otherOwnerId, { city: 'صنعاء' }),
      /active owner/,
    );
    const verified = await service.verifyField(field.id, 'ACTIVE');
    assert.equal(verified.status, 'ACTIVE');

    const initialSlots = await service.getAvailability(
      field.id,
      '2030-01-07',
      'FIVE_A_SIDE',
    );
    assert.equal(initialSlots.length, 2);
    assert.equal(
      initialSlots[0].startsAt.toISOString(),
      '2030-01-07T05:00:00.000Z',
    );
    assert.equal(
      initialSlots[0].endsAt.toISOString(),
      '2030-01-07T06:30:00.000Z',
    );
    assert.deepEqual(
      initialSlots.map(({ priceAmountMinor }) => priceAmountMinor),
      ['1250', '1250'],
    );

    await service.setFormats(field.id, ownerId, [
      { format: 'FIVE_A_SIDE', priceAmountMinor: 2500 },
    ]);
    const sameDaySlots = await service.getAvailability(
      field.id,
      '2030-01-07',
      'FIVE_A_SIDE',
    );
    const nextWeekSlots = await service.getAvailability(
      field.id,
      '2030-01-14',
      'FIVE_A_SIDE',
    );
    assert.deepEqual(
      sameDaySlots.map(({ priceAmountMinor }) => priceAmountMinor),
      ['1250', '1250'],
    );
    assert.deepEqual(
      nextWeekSlots.map(({ priceAmountMinor }) => priceAmountMinor),
      ['2500', '2500'],
    );

    await service.createClosure(field.id, ownerId, {
      startsAt: '2030-01-07T06:20:00Z',
      endsAt: '2030-01-07T06:40:00Z',
      reason: 'Maintenance',
    });
    assert.deepEqual(
      await service.getAvailability(field.id, '2030-01-07', 'FIVE_A_SIDE'),
      [],
    );
  },
);
