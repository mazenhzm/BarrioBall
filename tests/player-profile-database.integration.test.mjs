import assert from 'node:assert/strict';
import { randomInt } from 'node:crypto';
import test from 'node:test';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../apps/api/dist/generated/prisma/client.js';
import { PlayerProfileService } from '../apps/api/dist/modules/players/application/player-profile.service.js';
import { PrismaPlayerProfileRepository } from '../apps/api/dist/modules/players/infrastructure/prisma-player-profile.repository.js';

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

test(
  'PostgreSQL persists player profile updates without exposing private user data',
  { skip: !testDatabaseUrl },
  async (t) => {
    const prisma = new PrismaClient({
      adapter: new PrismaPg({ connectionString: testDatabaseUrl }),
    });
    const service = new PlayerProfileService(
      new PrismaPlayerProfileRepository(prisma),
    );
    const phone = `+1${randomInt(1_000_000_000, 10_000_000_000)}`;
    let userId;

    await t.after(async () => {
      if (userId) {
        await prisma.playerProfile.deleteMany({ where: { userId } });
        await prisma.user.delete({ where: { id: userId } });
      }
      await prisma.$disconnect();
    });

    const user = await prisma.user.create({
      data: {
        phone,
        displayName: 'Profile integration test',
        passwordHash: 'private-password-hash',
      },
      select: { id: true },
    });
    userId = user.id;

    const updated = await service.updateOwn(userId, {
      displayName: 'ملف لاعب',
      city: 'صنعاء',
      preferredPosition: 'Midfielder',
      publicBio: 'Public profile text.',
      avatarUrl: 'https://images.example.test/player.png',
    });
    assert.equal(updated.id, userId);
    assert.equal(updated.displayName, 'ملف لاعب');
    assert.equal(updated.city, 'صنعاء');

    const publicProfile = await service.getPublic(userId);
    assert.deepEqual(Object.keys(publicProfile).sort(), [
      'avatarUrl',
      'city',
      'displayName',
      'id',
      'preferredPosition',
      'publicBio',
    ]);
    assert.equal('phone' in publicProfile, false);
    assert.equal('passwordHash' in publicProfile, false);

    const storedUser = await prisma.user.findUniqueOrThrow({
      where: { id: userId },
      include: { profile: true },
    });
    assert.equal(storedUser.displayName, 'ملف لاعب');
    assert.equal(storedUser.profile?.city, 'صنعاء');
    assert.equal(storedUser.passwordHash, 'private-password-hash');
  },
);
