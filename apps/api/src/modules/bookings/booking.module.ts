import { Module } from '@nestjs/common';
import { PrismaClient } from '../../generated/prisma/client.ts';
import { BookingService } from './application/booking.service.js';
import type { BookingManagementRepository } from './application/booking.repository.js';
import { BookingExpirationWorker } from './infrastructure/booking-expiration.worker.js';
import { PrismaBookingRepository } from './infrastructure/prisma-booking.repository.js';
import { IdentityModule } from '../identity/presentation/identity.module.js';
import { BookingsController } from './presentation/bookings.controller.js';

const BOOKING_REPOSITORY = Symbol('BOOKING_REPOSITORY');

@Module({
  imports: [IdentityModule],
  controllers: [BookingsController],
  providers: [
    {
      provide: BOOKING_REPOSITORY,
      useFactory: (prisma: PrismaClient) => new PrismaBookingRepository(prisma),
      inject: [PrismaClient],
    },
    {
      provide: BookingService,
      useFactory: (repository: BookingManagementRepository) =>
        new BookingService(repository),
      inject: [BOOKING_REPOSITORY],
    },
    BookingExpirationWorker,
  ],
})
export class BookingModule {}
