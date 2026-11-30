export type BookingStatus =
  | 'REQUESTED'
  | 'HELD'
  | 'CONFIRMED'
  | 'CANCELLED'
  | 'COMPLETED'
  | 'NO_SHOW'
  | 'EXPIRED';

const allowedBookingTransitions: Record<
  BookingStatus,
  readonly BookingStatus[]
> = {
  REQUESTED: ['HELD', 'CONFIRMED', 'CANCELLED', 'EXPIRED'],
  HELD: ['CONFIRMED', 'CANCELLED', 'EXPIRED'],
  CONFIRMED: ['CANCELLED', 'COMPLETED', 'NO_SHOW'],
  CANCELLED: [],
  COMPLETED: [],
  NO_SHOW: [],
  EXPIRED: [],
};

export function reservesSlot(
  status: BookingStatus,
  holdExpiresAt: Date | null,
  slotEndsAt: Date,
  asOf: Date,
): boolean {
  if (status === 'HELD') {
    return holdExpiresAt !== null && holdExpiresAt > asOf;
  }

  if (status === 'NO_SHOW') {
    return slotEndsAt > asOf;
  }

  return status === 'REQUESTED' || status === 'CONFIRMED';
}

export interface BookingProps {
  id: string;
  slotId: string;
  bookedByUserId: string;
  teamId: string | null;
  status: BookingStatus;
  holdExpiresAt: Date | null;
  priceAmountMinor: bigint;
  currency: string;
}

export class Booking {
  readonly id: string;
  readonly slotId: string;
  readonly bookedByUserId: string;
  readonly teamId: string | null;
  readonly status: BookingStatus;
  readonly holdExpiresAt: Date | null;
  readonly priceAmountMinor: bigint;
  readonly currency: string;

  constructor(props: BookingProps) {
    if (
      !props.id.trim() ||
      !props.slotId.trim() ||
      !props.bookedByUserId.trim()
    ) {
      throw new TypeError('Booking, slot, and requester ids are required.');
    }
    if (props.status === 'HELD' && props.holdExpiresAt === null) {
      throw new TypeError('A held booking must have an expiry timestamp.');
    }
    if (props.priceAmountMinor < 0n) {
      throw new RangeError('Booking price cannot be negative.');
    }
    if (!/^[A-Z]{3}$/.test(props.currency)) {
      throw new TypeError('Currency must be a three-letter uppercase code.');
    }

    this.id = props.id;
    this.slotId = props.slotId;
    this.bookedByUserId = props.bookedByUserId;
    this.teamId = props.teamId;
    this.status = props.status;
    this.holdExpiresAt = props.holdExpiresAt
      ? new Date(props.holdExpiresAt)
      : null;
    this.priceAmountMinor = props.priceAmountMinor;
    this.currency = props.currency;
  }

  transitionTo(
    status: BookingStatus,
    holdExpiresAt: Date | null = this.holdExpiresAt,
  ): Booking {
    if (status === this.status) {
      return this;
    }
    if (!allowedBookingTransitions[this.status].includes(status)) {
      throw new TypeError(
        `Booking cannot transition from ${this.status} to ${status}.`,
      );
    }
    if (status === 'HELD' && holdExpiresAt === null) {
      throw new TypeError('A held booking must have an expiry timestamp.');
    }

    return new Booking({ ...this, status, holdExpiresAt });
  }
}
