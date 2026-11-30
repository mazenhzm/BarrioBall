import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Req,
  UnauthorizedException,
  UseFilters,
  UseGuards,
} from '@nestjs/common';
import type { AuthenticatedActor } from '../../identity/application/identity.repository.js';
import { RequireRoles } from '../../identity/presentation/auth.decorators.js';
import {
  AccessTokenGuard,
  RolesGuard,
} from '../../identity/presentation/identity.guards.js';
import { BookingService } from '../application/booking.service.js';
import { BookingExceptionFilter } from './booking-exception.filter.js';

interface AuthenticatedRequest {
  auth?: AuthenticatedActor;
}

function requireActor(request: AuthenticatedRequest): AuthenticatedActor {
  if (!request.auth) {
    throw new UnauthorizedException('Authentication is required.');
  }
  return request.auth;
}

@Controller('bookings')
@UseFilters(BookingExceptionFilter)
@UseGuards(AccessTokenGuard)
export class BookingsController {
  private readonly bookingService: BookingService;

  constructor(bookingService: BookingService) {
    this.bookingService = bookingService;
  }

  @Post()
  createBooking(
    @Req() request: AuthenticatedRequest,
    @Body() body: unknown,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
  ) {
    return this.bookingService.createBooking(
      requireActor(request).userId,
      body,
      idempotencyKey,
    );
  }

  @Get()
  listBookings(@Req() request: AuthenticatedRequest) {
    const actor = requireActor(request);
    return this.bookingService.listBookings(actor.userId, actor.roles);
  }

  @Get(':bookingId/history')
  listBookingHistory(
    @Param('bookingId') bookingId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    const actor = requireActor(request);
    return this.bookingService.listBookingHistory(
      bookingId,
      actor.userId,
      actor.roles,
    );
  }

  @Get(':bookingId')
  getBooking(
    @Param('bookingId') bookingId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    const actor = requireActor(request);
    return this.bookingService.findBooking(
      bookingId,
      actor.userId,
      actor.roles,
    );
  }

  @Post(':bookingId/cancel')
  cancelBooking(
    @Param('bookingId') bookingId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.bookingService.cancelBooking(
      bookingId,
      requireActor(request).userId,
    );
  }

  @Post(':bookingId/confirm')
  @UseGuards(RolesGuard)
  @RequireRoles('FINANCE_REVIEWER', 'PLATFORM_ADMIN')
  confirmBooking(
    @Param('bookingId') bookingId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.bookingService.confirmBooking(
      bookingId,
      requireActor(request).userId,
    );
  }
}
