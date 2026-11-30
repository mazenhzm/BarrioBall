import type { PlayerProfile } from '../domain/player-profile.entity.js';

export interface PlayerProfileRepository {
  findByUserId(userId: string): Promise<PlayerProfile | null>;
  updateByUserId(
    userId: string,
    profile: PlayerProfile,
  ): Promise<PlayerProfile | null>;
}
