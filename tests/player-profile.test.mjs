import assert from 'node:assert/strict';
import test from 'node:test';
import { PlayerProfileService } from '../apps/api/dist/modules/players/application/player-profile.service.js';
import { PlayerProfile } from '../apps/api/dist/modules/players/domain/player-profile.entity.js';
import { PlayerProfilesController } from '../apps/api/dist/modules/players/presentation/player-profiles.controller.js';

const publicFields = [
  'id',
  'displayName',
  'avatarUrl',
  'city',
  'preferredPosition',
  'publicBio',
];

class MemoryPlayerProfileRepository {
  profiles = new Map();
  updates = [];

  constructor(profiles) {
    for (const profile of profiles) {
      this.profiles.set(profile.id, profile);
    }
  }

  async findByUserId(userId) {
    return this.profiles.get(userId) ?? null;
  }

  async updateByUserId(userId, profile) {
    if (!this.profiles.has(userId)) {
      return null;
    }
    this.updates.push({ userId, profile });
    this.profiles.set(userId, profile);
    return profile;
  }
}

function createProfile(id, displayName) {
  return new PlayerProfile({
    id,
    displayName,
    avatarUrl: null,
    city: null,
    preferredPosition: null,
    publicBio: null,
  });
}

test('players can read and update only their own public profile fields', async () => {
  const playerOneId = '00000000-0000-4000-8000-000000000001';
  const playerTwoId = '00000000-0000-4000-8000-000000000002';
  const repository = new MemoryPlayerProfileRepository([
    createProfile(playerOneId, 'Player One'),
    createProfile(playerTwoId, 'Player Two'),
  ]);
  const service = new PlayerProfileService(repository);
  const controller = new PlayerProfilesController(service);
  const actor = {
    userId: playerOneId,
    sessionId: 'session-one',
    phone: '+967711111111',
    displayName: 'Player One',
    status: 'ACTIVE',
    phoneVerifiedAt: null,
    roles: ['PLAYER'],
  };

  const ownProfile = await controller.getOwnProfile({ auth: actor });
  assert.deepEqual(Object.keys(ownProfile).sort(), [...publicFields].sort());
  assert.equal('phone' in ownProfile, false);
  assert.equal('passwordHash' in ownProfile, false);

  const updated = await controller.updateOwnProfile(
    { auth: actor },
    {
      displayName: '  لاعب أول  ',
      city: 'صنعاء',
      preferredPosition: 'Goalkeeper',
      publicBio: 'Available on weekends.',
      avatarUrl: 'https://images.example.test/player-one.png',
    },
  );
  assert.equal(updated.displayName, 'لاعب أول');
  assert.equal(updated.city, 'صنعاء');
  assert.equal(updated.preferredPosition, 'Goalkeeper');
  assert.equal(repository.updates[0].userId, playerOneId);

  const otherProfile = await controller.getPublicProfile(playerTwoId);
  assert.equal(otherProfile.displayName, 'Player Two');
  assert.deepEqual(Object.keys(otherProfile).sort(), [...publicFields].sort());
  assert.equal('phone' in otherProfile, false);
  assert.equal(repository.profiles.get(playerTwoId).city, null);
  await assert.rejects(
    controller.getPublicProfile('not-a-user-id'),
    (error) => error.getStatus() === 404,
  );

  assert.throws(
    () => controller.updateOwnProfile({}, { city: 'عدن' }),
    (error) => error.getStatus() === 401,
  );
  await assert.rejects(
    service.updateOwn(playerOneId, {
      city: 'عدن',
      userId: playerTwoId,
    }),
    /unsupported fields/,
  );
  assert.equal(repository.updates.length, 1);
});

test('profile validation enforces field limits and safe avatar URLs', async () => {
  const repository = new MemoryPlayerProfileRepository([
    createProfile('00000000-0000-4000-8000-000000000001', 'Player One'),
  ]);
  const service = new PlayerProfileService(repository);
  const playerOneId = '00000000-0000-4000-8000-000000000001';

  await assert.rejects(
    service.updateOwn(playerOneId, { displayName: '   ' }),
    /Display name is invalid/,
  );
  await assert.rejects(
    service.updateOwn(playerOneId, { publicBio: 'x'.repeat(501) }),
    /Public bio is too long/,
  );
  await assert.rejects(
    service.updateOwn(playerOneId, { avatarUrl: 'javascript:alert(1)' }),
    /absolute HTTP\(S\) URL/,
  );
  await assert.rejects(
    service.updateOwn(playerOneId, {
      avatarUrl: 'https://user:password@example.test/image.png',
    }),
    /without credentials/,
  );

  const cleared = await service.updateOwn(playerOneId, {
    city: '',
    publicBio: null,
  });
  assert.equal(cleared.city, null);
  assert.equal(cleared.publicBio, null);
});
