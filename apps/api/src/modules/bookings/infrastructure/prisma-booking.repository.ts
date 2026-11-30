import type { PrismaClient } from '../../../generated/prisma/client.ts';
import type { BookingRepository } from '../domain/booking.repository.ts';
import type { Booking } from '../domain/booking.entity.ts';

export class PrismaBookingRepository implements BookingRepository {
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
}
