import type { PrismaClient } from '../../../generated/prisma/client.ts';

export function expireBookingHolds(prisma: PrismaClient): Promise<number> {
  return prisma.$executeRaw`
    UPDATE "bookings"
    SET "status" = 'EXPIRED',
        "updated_at" = clock_timestamp()
    WHERE "status" = 'HELD'
      AND "hold_expires_at" <= clock_timestamp()
  `;
}
