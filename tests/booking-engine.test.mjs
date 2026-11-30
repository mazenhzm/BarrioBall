import assert from 'node:assert/strict';
import test from 'node:test';
import 'reflect-metadata';
import { BookingService } from '../apps/api/dist/modules/bookings/application/booking.service.js';
import { BookingManagementError } from '../apps/api/dist/modules/bookings/application/booking.error.js';
import { AUTH_ROLES_METADATA } from '../apps/api/dist/modules/identity/presentation/auth.decorators.js';
import { BookingsController } from '../apps/api/dist/modules/bookings/presentation/bookings.controller.js';

const userId = '00000000-0000-4000-8000-000000000001';
const slotId = '00000000-0000-4000-8000-000000000002';
const teamId = '00000000-0000-4000-8000-000000000003';

class MemoryBookingRepository {
  received = null;

  async reserveSlot(input) {
    this.received = input;
    return { id: 'booking-1', ...input };
  }
}

test('booking requests accept only slot/team and an idempotency key', async () => {
  const repository = new MemoryBookingRepository();
  const service = new BookingService(repository);

  assert.throws(
    () =>
      service.createBooking(
        userId,
        { slotId, status: 'CONFIRMED' },
        'request-0001',
      ),
    (error) =>
      error instanceof BookingManagementError && error.code === 'INVALID_INPUT',
  );
  assert.throws(
    () =>
      service.createBooking(
        userId,
        { slotId, priceAmountMinor: 1 },
        'request-0002',
      ),
    (error) =>
      error instanceof BookingManagementError && error.code === 'INVALID_INPUT',
  );
  assert.throws(
    () => service.createBooking(userId, { slotId }, undefined),
    (error) =>
      error instanceof BookingManagementError && error.code === 'INVALID_INPUT',
  );

  await service.createBooking(userId, { slotId, teamId }, 'request-0003');
  assert.deepEqual(repository.received, {
    actorUserId: userId,
    slotId,
    teamId,
    idempotencyKey: 'request-0003',
  });
});

test('only finance reviewers and platform admins can confirm bookings', () => {
  assert.deepEqual(
    Reflect.getMetadata(
      AUTH_ROLES_METADATA,
      BookingsController.prototype.confirmBooking,
    ),
    ['FINANCE_REVIEWER', 'PLATFORM_ADMIN'],
  );
});
