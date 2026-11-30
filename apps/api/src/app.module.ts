import { Module } from '@nestjs/common';
import { BookingModule } from './modules/bookings/booking.module.js';
import { FieldsModule } from './modules/fields/fields.module.js';
import { IdentityModule } from './modules/identity/presentation/identity.module.js';
import { PlayerProfilesModule } from './modules/players/player-profiles.module.js';
import { TeamsModule } from './modules/teams/teams.module.js';
import { HealthController } from './presentation/health.controller.js';

@Module({
  imports: [
    BookingModule,
    FieldsModule,
    IdentityModule,
    PlayerProfilesModule,
    TeamsModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
