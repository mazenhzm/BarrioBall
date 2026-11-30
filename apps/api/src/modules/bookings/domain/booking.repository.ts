import type { Booking } from './booking.entity.ts';

export interface BookingRepository {
  create(booking: Booking): Promise<void>;
}
