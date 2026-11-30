import { Module } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../generated/prisma/client.ts';
import { BookingExpirationWorker } from './infrastructure/booking-expiration.worker.js';

@Module({
  providers: [
    {
      provide: PrismaClient,
      useFactory: () => {
        const connectionString = process.env.DATABASE_URL;
        if (!connectionString) {
          throw new Error(
            'DATABASE_URL is required to run the booking expiration worker.',
          );
        }

        return new PrismaClient({
          adapter: new PrismaPg({ connectionString }),
        });
      },
    },
    BookingExpirationWorker,
  ],
})
export class BookingModule {}
