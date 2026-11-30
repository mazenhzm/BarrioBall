import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UnauthorizedException,
  UseFilters,
  UseGuards,
} from '@nestjs/common';
import type { AuthenticatedActor } from '../../identity/application/identity.repository.js';
import {
  RequireRoles,
  RequireVerifiedContact,
} from '../../identity/presentation/auth.decorators.js';
import {
  AccessTokenGuard,
  RolesGuard,
  VerifiedContactGuard,
} from '../../identity/presentation/identity.guards.js';
import { FieldService } from '../application/field.service.js';
import { FieldManagementExceptionFilter } from './field-management-exception.filter.js';

interface AuthenticatedRequest {
  auth?: AuthenticatedActor;
}

function requireActor(request: AuthenticatedRequest): AuthenticatedActor {
  if (!request.auth) {
    throw new UnauthorizedException('Authentication is required.');
  }
  return request.auth;
}

function readStatus(body: unknown): 'ACTIVE' | 'SUSPENDED' | 'ARCHIVED' {
  if (
    typeof body !== 'object' ||
    body === null ||
    Array.isArray(body) ||
    Object.keys(body).length !== 1 ||
    !('status' in body) ||
    (body.status !== 'ACTIVE' &&
      body.status !== 'SUSPENDED' &&
      body.status !== 'ARCHIVED')
  ) {
    throw new BadRequestException(
      'Field status must be ACTIVE, SUSPENDED, or ARCHIVED.',
    );
  }
  return body.status;
}

@Controller('fields')
@UseFilters(FieldManagementExceptionFilter)
export class FieldsController {
  constructor(private readonly fieldService: FieldService) {}

  @Get()
  listFields() {
    return this.fieldService.listFields();
  }

  @Get('mine')
  @UseGuards(AccessTokenGuard, RolesGuard)
  @RequireRoles('FIELD_OWNER')
  listOwnedFields(@Req() request: AuthenticatedRequest) {
    return this.fieldService.listOwnedFields(requireActor(request).userId);
  }

  @Get(':fieldId/availability')
  async getAvailability(
    @Param('fieldId') fieldId: string,
    @Query('date') date: string | undefined,
    @Query('format') format: string | undefined,
  ) {
    if (!date || !format) {
      throw new BadRequestException(
        'date and format query values are required.',
      );
    }
    return this.fieldService.getAvailability(fieldId, date, format);
  }

  @Get(':fieldId')
  async getField(@Param('fieldId') fieldId: string) {
    const field = await this.fieldService.findField(fieldId);
    if (!field) {
      throw new NotFoundException('Active field was not found.');
    }
    return field;
  }

  @Post()
  @UseGuards(AccessTokenGuard, VerifiedContactGuard)
  @RequireVerifiedContact()
  createField(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    return this.fieldService.createField(requireActor(request).userId, body);
  }

  @Patch(':fieldId')
  @UseGuards(AccessTokenGuard, RolesGuard)
  @RequireRoles('FIELD_OWNER')
  updateProfile(
    @Param('fieldId') fieldId: string,
    @Req() request: AuthenticatedRequest,
    @Body() body: unknown,
  ) {
    return this.fieldService.updateProfile(
      fieldId,
      requireActor(request).userId,
      body,
    );
  }

  @Put(':fieldId/formats')
  @UseGuards(AccessTokenGuard, RolesGuard)
  @RequireRoles('FIELD_OWNER')
  setFormats(
    @Param('fieldId') fieldId: string,
    @Req() request: AuthenticatedRequest,
    @Body() body: unknown,
  ) {
    return this.fieldService.setFormats(
      fieldId,
      requireActor(request).userId,
      body,
    );
  }

  @Put(':fieldId/schedule')
  @UseGuards(AccessTokenGuard, RolesGuard)
  @RequireRoles('FIELD_OWNER')
  setSchedule(
    @Param('fieldId') fieldId: string,
    @Req() request: AuthenticatedRequest,
    @Body() body: unknown,
  ) {
    return this.fieldService.setSchedule(
      fieldId,
      requireActor(request).userId,
      body,
    );
  }

  @Post(':fieldId/closures')
  @UseGuards(AccessTokenGuard, RolesGuard)
  @RequireRoles('FIELD_OWNER')
  createClosure(
    @Param('fieldId') fieldId: string,
    @Req() request: AuthenticatedRequest,
    @Body() body: unknown,
  ) {
    return this.fieldService.createClosure(
      fieldId,
      requireActor(request).userId,
      body,
    );
  }
}

@Controller('admin/fields')
@UseFilters(FieldManagementExceptionFilter)
@UseGuards(AccessTokenGuard, RolesGuard)
@RequireRoles('PLATFORM_ADMIN')
export class FieldVerificationController {
  constructor(private readonly fieldService: FieldService) {}

  @Get()
  listFields(@Query('status') status?: string) {
    return this.fieldService.listFieldsForAdmin(status);
  }

  @Patch(':fieldId/status')
  updateStatus(@Param('fieldId') fieldId: string, @Body() body: unknown) {
    return this.fieldService.verifyField(fieldId, readStatus(body));
  }
}
