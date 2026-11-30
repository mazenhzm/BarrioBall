import type { BookingStatus } from '../domain/booking.entity.js';

export interface BookingView {
  id: string;
  slotId: string;
  bookedByUserId: string;
  teamId: string | null;
  status: BookingStatus;
  holdExpiresAt: Date | null;
  priceAmountMinor: string;
  currency: string;
  createdAt: Date;
  updatedAt: Date;
  slot: {
    id: string;
    fieldId: string;
    fieldName: string;
    format: string;
    startsAt: Date;
    endsAt: Date;
  };
}

export interface BookingHistoryEvent {
  id: string;
  actorUserId: string | null;
  fromStatus: BookingStatus | null;
  toStatus: BookingStatus;
  createdAt: Date;
}

export interface ReserveSlotInput {
  actorUserId: string;
  slotId: string;
  teamId: string | null;
  idempotencyKey: string;
}

export interface BookingManagementRepository {
  reserveSlot(input: ReserveSlotInput): Promise<BookingView>;
  confirmBooking(bookingId: string, actorUserId: string): Promise<BookingView>;
  cancelBooking(bookingId: string, actorUserId: string): Promise<BookingView>;
  listBookings(
    actorUserId: string,
    canReviewAll: boolean,
  ): Promise<BookingView[]>;
  findBooking(
    bookingId: string,
    actorUserId: string,
    canReviewAll: boolean,
  ): Promise<BookingView | null>;
  listBookingHistory(
    bookingId: string,
    actorUserId: string,
    canReviewAll: boolean,
  ): Promise<BookingHistoryEvent[] | null>;
}
