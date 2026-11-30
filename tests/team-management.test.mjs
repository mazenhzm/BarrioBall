import assert from 'node:assert/strict';
import test from 'node:test';
import { TeamService } from '../apps/api/dist/modules/teams/application/team.service.js';
import { TeamsController } from '../apps/api/dist/modules/teams/presentation/teams.controller.js';

const creatorId = '00000000-0000-4000-8000-000000000001';
const teamId = '00000000-0000-4000-8000-000000000002';

class MemoryTeamRepository {
  created = [];

  async createTeam(input) {
    this.created.push(input);
    return {
      id: teamId,
      name: input.name,
      slug: input.slug,
      city: input.city,
      status: 'ACTIVE',
      createdAt: new Date('2026-11-30T00:00:00.000Z'),
      memberCount: 1,
      members: [
        {
          userId: input.creatorUserId,
          displayName: 'Captain',
          role: 'CAPTAIN',
          joinedAt: new Date('2026-11-30T00:00:00.000Z'),
        },
      ],
    };
  }

  async listActiveTeams() {
    return [];
  }

  async findTeam() {
    return null;
  }
}

test('team creation validates input and assigns the authenticated creator', async () => {
  const repository = new MemoryTeamRepository();
  const service = new TeamService(repository);
  const controller = new TeamsController(service);
  const actor = {
    userId: creatorId,
    sessionId: 'session-one',
    phone: '+967711111111',
    displayName: 'Captain',
    status: 'ACTIVE',
    phoneVerifiedAt: null,
    roles: ['PLAYER'],
  };

  assert.throws(
    () => service.createTeam('not-a-uuid', { name: 'Team' }),
    /Creator id is invalid/,
  );
  assert.throws(
    () => service.createTeam(creatorId, { name: 'Team', status: 'ARCHIVED' }),
    /unsupported fields/,
  );
  assert.throws(
    () => controller.createTeam({}, { name: 'Team' }),
    (error) => error.getStatus() === 401,
  );

  const created = await controller.createTeam(
    { auth: actor },
    {
      name: '  فريق صنعاء  ',
      city: 'صنعاء',
    },
  );
  assert.equal(created.name, 'فريق صنعاء');
  assert.match(created.slug, /^فريق-صنعاء-[a-f0-9]{8}$/);
  assert.equal(created.members[0].userId, creatorId);
  assert.equal(created.members[0].role, 'CAPTAIN');
  assert.equal(repository.created[0].creatorUserId, creatorId);
  assert.equal(repository.created[0].city, 'صنعاء');
});

test('team creation rejects invalid names and non-object payloads', async () => {
  const service = new TeamService(new MemoryTeamRepository());

  assert.throws(
    () => service.createTeam(creatorId, null),
    /creation must be an object/,
  );
  assert.throws(
    () => service.createTeam(creatorId, { name: '   ' }),
    /Team name must contain/,
  );
  assert.throws(
    () => service.createTeam(creatorId, { name: 'x'.repeat(101) }),
    /Team name must contain/,
  );
});
