import { Module } from '@nestjs/common';
import { PrismaClient } from '../../generated/prisma/client.js';
import { IdentityModule } from '../identity/presentation/identity.module.js';
import type { FieldRepository } from './application/field.repository.js';
import { FieldService } from './application/field.service.js';
import { PrismaFieldRepository } from './infrastructure/prisma-field.repository.js';
import {
  FieldVerificationController,
  FieldsController,
} from './presentation/fields.controller.js';

const FIELD_REPOSITORY = Symbol('FIELD_REPOSITORY');

@Module({
  imports: [IdentityModule],
  controllers: [FieldsController, FieldVerificationController],
  providers: [
    {
      provide: FIELD_REPOSITORY,
      useFactory: (prisma: PrismaClient): FieldRepository =>
        new PrismaFieldRepository(prisma),
      inject: [PrismaClient],
    },
    {
      provide: FieldService,
      useFactory: (repository: FieldRepository) => new FieldService(repository),
      inject: [FIELD_REPOSITORY],
    },
  ],
})
export class FieldsModule {}
