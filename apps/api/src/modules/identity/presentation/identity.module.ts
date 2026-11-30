import { Injectable, Module, type OnModuleDestroy } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../../generated/prisma/client.js';
import { type IdentityRepository } from '../application/identity.repository.js';
import type { ContactVerificationPort } from '../application/contact-verification.port.js';
import { IdentityAuthService } from '../application/identity-auth.service.js';
import { DevelopmentContactVerificationAdapter } from '../infrastructure/contact-verification.adapter.js';
import { PrismaIdentityRepository } from '../infrastructure/prisma-identity.repository.js';
import {
  CONTACT_VERIFICATION_ADAPTER,
  IDENTITY_REPOSITORY,
} from '../identity.tokens.js';
import { IdentityController } from './identity.controller.js';
import {
  AccessTokenGuard,
  AuthRateLimitGuard,
  ResourceOwnerGuard,
  RolesGuard,
  VerifiedContactGuard,
} from './identity.guards.js';

@Injectable()
class IdentityPrismaLifecycle implements OnModuleDestroy {
  constructor(private readonly prisma: PrismaClient) {}

  async onModuleDestroy(): Promise<void> {
    await this.prisma.$disconnect();
  }
}

function createPrismaClient(): PrismaClient {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL is required for identity services.');
  }
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });
}

function createDevelopmentVerificationAdapter(): ContactVerificationPort {
  if (
    process.env.NODE_ENV !== 'development' &&
    process.env.NODE_ENV !== 'test'
  ) {
    throw new Error(
      'Configure a real contact verification adapter before production startup.',
    );
  }
  return new DevelopmentContactVerificationAdapter();
}

function readAccessTokenSecret(): string {
  const secret = process.env.AUTH_ACCESS_TOKEN_SECRET;
  if (!secret) {
    throw new Error('AUTH_ACCESS_TOKEN_SECRET is required.');
  }
  return secret;
}

@Module({
  controllers: [IdentityController],
  providers: [
    { provide: PrismaClient, useFactory: createPrismaClient },
    IdentityPrismaLifecycle,
    {
      provide: IDENTITY_REPOSITORY,
      useFactory: (prisma: PrismaClient): IdentityRepository =>
        new PrismaIdentityRepository(prisma),
      inject: [PrismaClient],
    },
    {
      provide: CONTACT_VERIFICATION_ADAPTER,
      useFactory: createDevelopmentVerificationAdapter,
    },
    {
      provide: IdentityAuthService,
      useFactory: (
        repository: IdentityRepository,
        adapter: ContactVerificationPort,
      ) =>
        new IdentityAuthService(repository, adapter, {
          accessTokenSecret: readAccessTokenSecret(),
          exposeDevelopmentVerificationCode:
            process.env.NODE_ENV === 'development' ||
            process.env.NODE_ENV === 'test',
        }),
      inject: [IDENTITY_REPOSITORY, CONTACT_VERIFICATION_ADAPTER],
    },
    AuthRateLimitGuard,
    AccessTokenGuard,
    RolesGuard,
    ResourceOwnerGuard,
    VerifiedContactGuard,
  ],
  exports: [
    PrismaClient,
    AccessTokenGuard,
    AuthRateLimitGuard,
    RolesGuard,
    ResourceOwnerGuard,
    VerifiedContactGuard,
  ],
})
export class IdentityModule {}
