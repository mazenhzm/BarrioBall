import { Module } from '@nestjs/common';
import { PrismaClient } from '../../generated/prisma/client.js';
import { IdentityModule } from '../identity/presentation/identity.module.js';
import type { PlayerProfileRepository } from './application/player-profile.repository.js';
import { PlayerProfileService } from './application/player-profile.service.js';
import { PrismaPlayerProfileRepository } from './infrastructure/prisma-player-profile.repository.js';
import { PlayerProfilesController } from './presentation/player-profiles.controller.js';

const PLAYER_PROFILE_REPOSITORY = Symbol('PLAYER_PROFILE_REPOSITORY');

@Module({
  imports: [IdentityModule],
  controllers: [PlayerProfilesController],
  providers: [
    {
      provide: PLAYER_PROFILE_REPOSITORY,
      useFactory: (prisma: PrismaClient): PlayerProfileRepository =>
        new PrismaPlayerProfileRepository(prisma),
      inject: [PrismaClient],
    },
    {
      provide: PlayerProfileService,
      useFactory: (repository: PlayerProfileRepository) =>
        new PlayerProfileService(repository),
      inject: [PLAYER_PROFILE_REPOSITORY],
    },
  ],
})
export class PlayerProfilesModule {}
