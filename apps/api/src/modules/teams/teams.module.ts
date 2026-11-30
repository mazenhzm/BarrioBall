import { Module } from '@nestjs/common';
import { PrismaClient } from '../../generated/prisma/client.js';
import { IdentityModule } from '../identity/presentation/identity.module.js';
import type { TeamRepository } from './application/team.repository.js';
import { TeamService } from './application/team.service.js';
import { PrismaTeamRepository } from './infrastructure/prisma-team.repository.js';
import { TeamsController } from './presentation/teams.controller.js';

const TEAM_REPOSITORY = Symbol('TEAM_REPOSITORY');

@Module({
  imports: [IdentityModule],
  controllers: [TeamsController],
  providers: [
    {
      provide: TEAM_REPOSITORY,
      useFactory: (prisma: PrismaClient): TeamRepository =>
        new PrismaTeamRepository(prisma),
      inject: [PrismaClient],
    },
    {
      provide: TeamService,
      useFactory: (repository: TeamRepository) => new TeamService(repository),
      inject: [TEAM_REPOSITORY],
    },
  ],
})
export class TeamsModule {}
