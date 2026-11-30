import { Prisma, PrismaClient } from '../../../generated/prisma/client.js';
import { PlayerProfile } from '../domain/player-profile.entity.js';
import type { PlayerProfileRepository } from '../application/player-profile.repository.js';

type UserWithProfile = Prisma.UserGetPayload<{ include: { profile: true } }>;

function toProfile(user: UserWithProfile): PlayerProfile {
  return new PlayerProfile({
    id: user.id,
    displayName: user.displayName,
    avatarUrl: user.profile?.avatarUrl ?? null,
    city: user.profile?.city ?? null,
    preferredPosition: user.profile?.preferredPosition ?? null,
    publicBio: user.profile?.publicBio ?? null,
  });
}

export class PrismaPlayerProfileRepository implements PlayerProfileRepository {
  private readonly prisma: PrismaClient;

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  async findByUserId(userId: string): Promise<PlayerProfile | null> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { profile: true },
    });
    return user ? toProfile(user) : null;
  }

  async updateByUserId(
    userId: string,
    profile: PlayerProfile,
  ): Promise<PlayerProfile | null> {
    return this.prisma.$transaction(async (transaction) => {
      const user = await transaction.user.findUnique({
        where: { id: userId },
        select: { id: true },
      });
      if (!user) {
        return null;
      }

      const profileFields = {
        avatarUrl: profile.avatarUrl,
        city: profile.city,
        preferredPosition: profile.preferredPosition,
        publicBio: profile.publicBio,
      };
      await transaction.user.update({
        where: { id: userId },
        data: { displayName: profile.displayName },
      });
      await transaction.playerProfile.upsert({
        where: { userId },
        create: { userId, ...profileFields },
        update: profileFields,
      });

      const updatedUser = await transaction.user.findUnique({
        where: { id: userId },
        include: { profile: true },
      });
      return updatedUser ? toProfile(updatedUser) : null;
    });
  }
}
