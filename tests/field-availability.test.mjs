import assert from 'node:assert/strict';
import test from 'node:test';
import 'reflect-metadata';
import { FieldService } from '../apps/api/dist/modules/fields/application/field.service.js';
import { AUTH_ROLES_METADATA } from '../apps/api/dist/modules/identity/presentation/auth.decorators.js';
import {
  FieldVerificationController,
  FieldsController,
} from '../apps/api/dist/modules/fields/presentation/fields.controller.js';
import {
  adenDateBounds,
  FIELD_TIME_ZONE,
  generateFieldSlotCandidates,
} from '../apps/api/dist/modules/fields/domain/field-availability.js';

const fieldId = '00000000-0000-4000-8000-000000000001';
const ownerId = '00000000-0000-4000-8000-000000000002';

class MemoryFieldRepository {
  configuration = {
    schedules: [{ weekday: 1, opensAt: '08:00', closesAt: '12:00' }],
    formats: [
      {
        format: 'FIVE_A_SIDE',
        priceAmountMinor: 1250n,
        currency: 'YER',
      },
    ],
    closures: [],
  };
  slots = new Map();
  schedules = [];

  async loadAvailabilityConfiguration() {
    return this.configuration;
  }

  async synchronizeSlots(id, date, configuration, candidates) {
    for (const candidate of candidates) {
      const key = `${date}:${candidate.format}:${candidate.startsAt.toISOString()}`;
      const existing = this.slots.get(key);
      this.slots.set(key, {
        id: existing?.id ?? `${this.slots.size + 1}`,
        ...candidate,
        priceAmountMinor:
          existing?.priceAmountMinor ?? candidate.priceAmountMinor,
      });
    }
  }

  async listAvailableSlots(id, date, format) {
    return [...this.slots.entries()]
      .filter(
        ([key, slot]) => key.startsWith(`${date}:`) && slot.format === format,
      )
      .map(([, slot]) => ({
        ...slot,
        priceAmountMinor: slot.priceAmountMinor.toString(),
      }));
  }

  async setFormats(id, owner, formats) {
    this.configuration.formats = formats;
  }

  async setSchedule(id, owner, schedule) {
    this.schedules = schedule;
    this.configuration.schedules = schedule;
  }
}

test('availability converts Asia/Aden schedule times to UTC slot instants', () => {
  assert.equal(FIELD_TIME_ZONE, 'Asia/Aden');
  const { start, end } = adenDateBounds('2030-01-07');
  assert.equal(start.toISOString(), '2030-01-06T21:00:00.000Z');
  assert.equal(end.toISOString(), '2030-01-07T21:00:00.000Z');

  const candidates = generateFieldSlotCandidates('2030-01-07', {
    schedules: [{ weekday: 1, opensAt: '08:00', closesAt: '12:00' }],
    formats: [
      {
        format: 'FIVE_A_SIDE',
        priceAmountMinor: 1250n,
        currency: 'YER',
      },
    ],
    closures: [],
  });
  assert.deepEqual(
    candidates.map(({ startsAt, endsAt }) => [
      startsAt.toISOString(),
      endsAt.toISOString(),
    ]),
    [
      ['2030-01-07T05:00:00.000Z', '2030-01-07T06:30:00.000Z'],
      ['2030-01-07T06:30:00.000Z', '2030-01-07T08:00:00.000Z'],
    ],
  );
  assert.ok(candidates.every((slot) => slot.priceAmountMinor === 1250n));
});

test('slot generation requires a full format duration and excludes closure overlaps', () => {
  const base = {
    schedules: [{ weekday: 1, opensAt: '08:00', closesAt: '10:00' }],
    formats: [
      {
        format: 'SIX_A_SIDE',
        priceAmountMinor: 2000n,
        currency: 'YER',
      },
    ],
    closures: [],
  };
  assert.equal(generateFieldSlotCandidates('2030-01-07', base).length, 1);
  assert.equal(
    generateFieldSlotCandidates('2030-01-07', {
      ...base,
      closures: [
        {
          startsAt: new Date('2030-01-07T05:30:00.000Z'),
          endsAt: new Date('2030-01-07T05:45:00.000Z'),
        },
      ],
    }).length,
    0,
  );
  assert.equal(generateFieldSlotCandidates('2030-01-08', base).length, 0);
});

test('availability preserves generated price snapshots when the listed price changes', async () => {
  const repository = new MemoryFieldRepository();
  const service = new FieldService(repository);

  const original = await service.getAvailability(
    fieldId,
    '2030-01-07',
    'FIVE_A_SIDE',
  );
  assert.equal(original.length, 2);
  assert.deepEqual(
    original.map((slot) => slot.priceAmountMinor),
    ['1250', '1250'],
  );

  await service.setFormats(fieldId, ownerId, [
    { format: 'FIVE_A_SIDE', priceAmountMinor: 2500 },
  ]);
  const existingDate = await service.getAvailability(
    fieldId,
    '2030-01-07',
    'FIVE_A_SIDE',
  );
  const nextDate = await service.getAvailability(
    fieldId,
    '2030-01-14',
    'FIVE_A_SIDE',
  );
  assert.deepEqual(
    existingDate.map((slot) => slot.priceAmountMinor),
    ['1250', '1250'],
  );
  assert.deepEqual(
    nextDate.map((slot) => slot.priceAmountMinor),
    ['2500', '2500'],
  );
});

test('field inputs reject malformed schedules, formats, and timezone-less closures', async () => {
  const service = new FieldService(new MemoryFieldRepository());
  assert.throws(
    () =>
      service.setSchedule(fieldId, ownerId, [
        { weekday: 1, opensAt: '08:00', closesAt: '10:00' },
        { weekday: 1, opensAt: '09:30', closesAt: '11:00' },
      ]),
    /cannot overlap/,
  );
  assert.throws(
    () =>
      service.setFormats(fieldId, ownerId, [
        { format: 'FIVE_A_SIDE', priceAmountMinor: -1 },
      ]),
    /positive safe integer/,
  );
  assert.throws(
    () =>
      service.createClosure(fieldId, ownerId, {
        startsAt: '2030-01-07T05:00:00',
        endsAt: '2030-01-07T06:00:00',
      }),
    /explicit timezone/,
  );
});

test('field management routes require the field-owner role and verification requires an admin', () => {
  assert.deepEqual(
    Reflect.getMetadata(
      AUTH_ROLES_METADATA,
      FieldsController.prototype.setSchedule,
    ),
    ['FIELD_OWNER'],
  );
  assert.deepEqual(
    Reflect.getMetadata(
      AUTH_ROLES_METADATA,
      FieldsController.prototype.createClosure,
    ),
    ['FIELD_OWNER'],
  );
  assert.deepEqual(
    Reflect.getMetadata(AUTH_ROLES_METADATA, FieldVerificationController),
    ['PLATFORM_ADMIN'],
  );
});
