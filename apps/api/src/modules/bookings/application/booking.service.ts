import { BookingManagementError } from './booking.error.js';
import type { AuthRole } from '../../identity/application/identity.repository.js';
import type {
  BookingManagementRepository,
  BookingView,
} from './booking.repository.js';

const UUID_PATTERN = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const IDEMPOTENCY_KEY_PATTERN = /^[\x21-\x7e]{8,128}$/;
const REVIEW_ROLES = new Set(['FINANCE_REVIEWER', 'PLATFORM_ADMIN']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validateId(value: string, label: string): void {
  if (!UUID_PATTERN.test(value)) {
    throw new BookingManagementError('INVALID_INPUT', `${label} is invalid.`);
  }
}

function parseReserveInput(input: unknown): {
  slotId: string;
  teamId: string | null;
} {
  if (!isRecord(input)) {
    throw new BookingManagementError(
      'INVALID_INPUT',
      'Booking request must be an object.',
    );
  }

  const keys = Object.keys(input);
  if (keys.some((key) => key !== 'slotId' && key !== 'teamId')) {
    throw new BookingManagementError(
      'INVALID_INPUT',
      'Booking request contains unsupported fields.',
    );
  }
  if (typeof input.slotId !== 'string' || !UUID_PATTERN.test(input.slotId)) {
    throw new BookingManagementError(
      'INVALID_INPUT',
      'A valid slotId is required.',
    );
  }

  let teamId: string | null = null;
  if (input.teamId !== undefined && input.teamId !== null) {
    if (typeof input.teamId !== 'string' || !UUID_PATTERN.test(input.teamId)) {
      throw new BookingManagementError(
        'INVALID_INPUT',
        'teamId must be a valid team id.',
      );
    }
    teamId = input.teamId;
  }

  return { slotId: input.slotId, teamId };
}

function validateIdempotencyKey(value: string | undefined): string {
  if (!value || !IDEMPOTENCY_KEY_PATTERN.test(value)) {
    throw new BookingManagementError(
      'INVALID_INPUT',
      'Idempotency-Key must contain 8-128 visible ASCII characters.',
    );
  }
  return value;
}

export class BookingService {
  private readonly repository: BookingManagementRepository;

  constructor(repository: BookingManagementRepository) {
    this.repository = repository;
  }

  createBooking(
    actorUserId: string,
    input: unknown,
    idempotencyKey: string | undefined,
  ): Promise<BookingView> {
    validateId(actorUserId, 'Actor id');
    const request = parseReserveInput(input);
    return this.repository.reserveSlot({
      actorUserId,
      ...request,
      idempotencyKey: validateIdempotencyKey(idempotencyKey),
    });
  }

  confirmBooking(bookingId: string, actorUserId: string) {
    validateId(bookingId, 'Booking id');
    validateId(actorUserId, 'Actor id');
    return this.repository.confirmBooking(bookingId, actorUserId);
  }

  cancelBooking(bookingId: string, actorUserId: string) {
    validateId(bookingId, 'Booking id');
    validateId(actorUserId, 'Actor id');
    return this.repository.cancelBooking(bookingId, actorUserId);
  }

  listBookings(actorUserId: string, roles: readonly AuthRole[]) {
    validateId(actorUserId, 'Actor id');
    return this.repository.listBookings(
      actorUserId,
      roles.some((role) => REVIEW_ROLES.has(role)),
    );
  }

  async findBooking(
    bookingId: string,
    actorUserId: string,
    roles: readonly AuthRole[],
  ): Promise<BookingView> {
    validateId(bookingId, 'Booking id');
    validateId(actorUserId, 'Actor id');
    const booking = await this.repository.findBooking(
      bookingId,
      actorUserId,
      roles.some((role) => REVIEW_ROLES.has(role)),
    );
    if (!booking) {
      throw new BookingManagementError('NOT_FOUND', 'Booking was not found.');
    }
    return booking;
  }

  async listBookingHistory(
    bookingId: string,
    actorUserId: string,
    roles: readonly AuthRole[],
  ) {
    validateId(bookingId, 'Booking id');
    validateId(actorUserId, 'Actor id');
    const history = await this.repository.listBookingHistory(
      bookingId,
      actorUserId,
      roles.some((role) => REVIEW_ROLES.has(role)),
    );
    if (!history) {
      throw new BookingManagementError('NOT_FOUND', 'Booking was not found.');
    }
    return history;
  }
}
