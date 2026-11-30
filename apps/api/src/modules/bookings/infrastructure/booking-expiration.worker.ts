import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { PrismaClient } from '../../../generated/prisma/client.ts';
import { expireBookingHolds } from './expire-booking-holds.js';

const EXPIRATION_INTERVAL_MS = 60_000;

@Injectable()
export class BookingExpirationWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(BookingExpirationWorker.name);
  private interval: ReturnType<typeof setInterval> | undefined;
  private readonly prisma: PrismaClient;

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  async onModuleInit(): Promise<void> {
    await this.expireExpiredHolds();
    this.interval = setInterval(() => {
      void this.runScheduledExpiration();
    }, EXPIRATION_INTERVAL_MS);
  }

  async onModuleDestroy(): Promise<void> {
    if (this.interval !== undefined) {
      clearInterval(this.interval);
    }
    await this.prisma.$disconnect();
  }

  async expireExpiredHolds(): Promise<number> {
    return expireBookingHolds(this.prisma);
  }

  private async runScheduledExpiration(): Promise<void> {
    try {
      const expiredCount = await this.expireExpiredHolds();
      if (expiredCount > 0) {
        this.logger.log(`Expired ${expiredCount} booking hold(s).`);
      }
    } catch (error) {
      this.logger.error(
        'Failed to expire booking holds.',
        error instanceof Error ? error.stack : String(error),
      );
    }
  }
}
