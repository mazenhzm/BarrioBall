import assert from 'node:assert/strict';
import { randomInt } from 'node:crypto';
import test from 'node:test';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../apps/api/dist/generated/prisma/client.js';
import { TeamService } from '../apps/api/dist/modules/teams/application/team.service.js';
import { PrismaTeamRepository } from '../apps/api/dist/modules/teams/infrastructure/prisma-team.repository.js';

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

function createTestPrisma() {
  if (!testDatabaseUrl) {
    throw new Error('TEST_DATABASE_URL is required for this integration test.');
  }
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString: testDatabaseUrl }),
  });
}

test(
  'team join, captain transfer, archive, and departure preserve membership history',
  { skip: !testDatabaseUrl },
  async (t) => {
    const prisma = createTestPrisma();
    const service = new TeamService(new PrismaTeamRepository(prisma));
    const userIds = [];
    const teamIds = [];
    let phoneSuffix = randomInt(100_000_000, 999_999_999);

    const createUser = async (displayName) => {
      phoneSuffix += 1;
      const user = await prisma.user.create({
        data: {
          phone: `+967${phoneSuffix}`,
          displayName,
          passwordHash: 'integration-test-hash',
        },
        select: { id: true },
      });
      userIds.push(user.id);
      return user.id;
    };

    await t.after(async () => {
      if (teamIds.length > 0) {
        await prisma.teamJoinRequest.deleteMany({
          where: { teamId: { in: teamIds } },
        });
        await prisma.teamMembership.deleteMany({
          where: { teamId: { in: teamIds } },
        });
        await prisma.team.deleteMany({ where: { id: { in: teamIds } } });
      }
      if (userIds.length > 0) {
        await prisma.playerProfile.deleteMany({
          where: { userId: { in: userIds } },
        });
        await prisma.userRole.deleteMany({
          where: { userId: { in: userIds } },
        });
        await prisma.user.deleteMany({ where: { id: { in: userIds } } });
      }
      await prisma.$disconnect();
    });

    const creatorId = await createUser('Team creator');
    const joiningUserId = await createUser('Joining player');
    const approvalBlockedUserId = await createUser('Pending player');
    const rejectionUserId = await createUser('Rejected player');
    const newRequestUserId = await createUser('Late player');
    const created = await service.createTeam(creatorId, {
      name: 'Lifecycle team',
      city: 'صنعاء',
    });
    teamIds.push(created.id);
    assert.equal(created.memberCount, 1);
    assert.equal(created.members[0].userId, creatorId);
    assert.equal(created.members[0].role, 'CAPTAIN');

    await service.requestToJoin(created.id, joiningUserId);
    const pending = await service.listPendingJoinRequests(
      created.id,
      creatorId,
    );
    assert.equal(pending.length, 1);
    await service.decideJoinRequest(
      created.id,
      pending[0].id,
      creatorId,
      'APPROVED',
    );
    await service.requestToJoin(created.id, approvalBlockedUserId);
    await service.requestToJoin(created.id, rejectionUserId);
    await service.transferCaptain(created.id, creatorId, joiningUserId);
    await service.archiveTeam(created.id, joiningUserId);

    await assert.rejects(
      service.decideJoinRequest(
        created.id,
        (
          await prisma.teamJoinRequest.findFirstOrThrow({
            where: { teamId: created.id, userId: approvalBlockedUserId },
          })
        ).id,
        joiningUserId,
        'APPROVED',
      ),
      /archived/,
    );
    const rejectRequest = await prisma.teamJoinRequest.findFirstOrThrow({
      where: { teamId: created.id, userId: rejectionUserId },
      select: { id: true },
    });
    await service.decideJoinRequest(
      created.id,
      rejectRequest.id,
      joiningUserId,
      'REJECTED',
    );
    await assert.rejects(
      service.requestToJoin(created.id, newRequestUserId),
      /archived/,
    );

    await service.leaveTeam(created.id, creatorId);
    const archivedTeam = await service.findTeam(created.id);
    assert.equal(archivedTeam.status, 'ARCHIVED');
    assert.equal(archivedTeam.memberCount, 1);
    assert.deepEqual(
      archivedTeam.members.map(({ userId, role }) => ({ userId, role })),
      [{ userId: joiningUserId, role: 'CAPTAIN' }],
    );
    const leftMembership = await prisma.teamMembership.findFirstOrThrow({
      where: { teamId: created.id, userId: creatorId },
    });
    assert.equal(leftMembership.status, 'LEFT');
  },
);

test(
  'concurrent join approvals and vice-captain assignments preserve database invariants',
  { skip: !testDatabaseUrl },
  async (t) => {
    const prisma = createTestPrisma();
    const service = new TeamService(new PrismaTeamRepository(prisma));
    const userIds = [];
    const teamIds = [];
    let phoneSuffix = randomInt(100_000_000, 999_000_000);

    const createUser = async (displayName) => {
      phoneSuffix += 1;
      const user = await prisma.user.create({
        data: {
          phone: `+967${phoneSuffix}`,
          displayName,
          passwordHash: 'integration-test-hash',
        },
        select: { id: true },
      });
      userIds.push(user.id);
      return user.id;
    };

    await t.after(async () => {
      if (teamIds.length > 0) {
        await prisma.teamJoinRequest.deleteMany({
          where: { teamId: { in: teamIds } },
        });
        await prisma.teamMembership.deleteMany({
          where: { teamId: { in: teamIds } },
        });
        await prisma.team.deleteMany({ where: { id: { in: teamIds } } });
      }
      if (userIds.length > 0) {
        await prisma.playerProfile.deleteMany({
          where: { userId: { in: userIds } },
        });
        await prisma.userRole.deleteMany({
          where: { userId: { in: userIds } },
        });
        await prisma.user.deleteMany({ where: { id: { in: userIds } } });
      }
      await prisma.$disconnect();
    });

    const requesterId = await createUser('Concurrent requester');
    const duplicateCaptainId = await createUser('Duplicate-request captain');
    const duplicateRequestTeam = await service.createTeam(duplicateCaptainId, {
      name: 'Duplicate request team',
    });
    teamIds.push(duplicateRequestTeam.id);
    const duplicateRequestResults = await Promise.allSettled([
      service.requestToJoin(duplicateRequestTeam.id, requesterId),
      service.requestToJoin(duplicateRequestTeam.id, requesterId),
    ]);
    assert.equal(
      duplicateRequestResults.filter((result) => result.status === 'fulfilled')
        .length,
      1,
    );
    assert.equal(
      duplicateRequestResults.filter((result) => result.status === 'rejected')
        .length,
      1,
    );
    assert.equal(
      await prisma.teamJoinRequest.count({
        where: {
          teamId: duplicateRequestTeam.id,
          userId: requesterId,
          status: 'PENDING',
        },
      }),
      1,
    );

    const approvals = [];
    for (let index = 0; index < 6; index += 1) {
      const captainId = await createUser(`Approval captain ${index}`);
      const team = await service.createTeam(captainId, {
        name: `Approval team ${index}`,
      });
      teamIds.push(team.id);
      const request = await service.requestToJoin(team.id, requesterId);
      approvals.push(
        service.decideJoinRequest(team.id, request.id, captainId, 'APPROVED'),
      );
    }

    const approvalResults = await Promise.allSettled(approvals);
    assert.equal(
      approvalResults.filter((result) => result.status === 'fulfilled').length,
      5,
    );
    assert.equal(
      approvalResults.filter((result) => result.status === 'rejected').length,
      1,
    );
    assert.equal(
      await prisma.teamMembership.count({
        where: { userId: requesterId, status: 'ACTIVE' },
      }),
      5,
    );

    const captainId = await createUser('Role-change captain');
    const memberOneId = await createUser('Role-change member one');
    const memberTwoId = await createUser('Role-change member two');
    const roleTeam = await service.createTeam(captainId, {
      name: 'Concurrent role team',
    });
    teamIds.push(roleTeam.id);
    await prisma.teamMembership.createMany({
      data: [
        { teamId: roleTeam.id, userId: memberOneId, role: 'MEMBER' },
        { teamId: roleTeam.id, userId: memberTwoId, role: 'MEMBER' },
      ],
    });

    const viceResults = await Promise.allSettled([
      service.appointViceCaptain(roleTeam.id, captainId, memberOneId),
      service.appointViceCaptain(roleTeam.id, captainId, memberTwoId),
    ]);
    assert.equal(
      viceResults.filter((result) => result.status === 'fulfilled').length,
      1,
    );
    assert.equal(
      viceResults.filter((result) => result.status === 'rejected').length,
      1,
    );
    assert.equal(
      await prisma.teamMembership.count({
        where: {
          teamId: roleTeam.id,
          status: 'ACTIVE',
          role: 'VICE_CAPTAIN',
        },
      }),
      1,
    );
  },
);

test(
  'vice-captain permissions and captain departure preserve role succession',
  { skip: !testDatabaseUrl },
  async (t) => {
    const prisma = createTestPrisma();
    const service = new TeamService(new PrismaTeamRepository(prisma));
    const userIds = [];
    const teamIds = [];
    let phoneSuffix = randomInt(100_000_000, 999_000_000);

    const createUser = async (displayName) => {
      phoneSuffix += 1;
      const user = await prisma.user.create({
        data: {
          phone: `+967${phoneSuffix}`,
          displayName,
          passwordHash: 'integration-test-hash',
        },
        select: { id: true },
      });
      userIds.push(user.id);
      return user.id;
    };

    await t.after(async () => {
      if (teamIds.length > 0) {
        await prisma.teamJoinRequest.deleteMany({
          where: { teamId: { in: teamIds } },
        });
        await prisma.teamMembership.deleteMany({
          where: { teamId: { in: teamIds } },
        });
        await prisma.team.deleteMany({ where: { id: { in: teamIds } } });
      }
      if (userIds.length > 0) {
        await prisma.playerProfile.deleteMany({
          where: { userId: { in: userIds } },
        });
        await prisma.userRole.deleteMany({
          where: { userId: { in: userIds } },
        });
        await prisma.user.deleteMany({ where: { id: { in: userIds } } });
      }
      await prisma.$disconnect();
    });

    const captainId = await createUser('Succession captain');
    const viceCaptainId = await createUser('Succession vice-captain');
    const memberId = await createUser('Managed member');
    const removedMemberId = await createUser('Removed member');
    const team = await service.createTeam(captainId, {
      name: 'Succession team',
    });
    teamIds.push(team.id);
    await prisma.teamMembership.createMany({
      data: [
        { teamId: team.id, userId: viceCaptainId, role: 'MEMBER' },
        { teamId: team.id, userId: memberId, role: 'MEMBER' },
        { teamId: team.id, userId: removedMemberId, role: 'MEMBER' },
      ],
    });
    await service.appointViceCaptain(team.id, captainId, viceCaptainId);

    await assert.rejects(
      service.appointViceCaptain(team.id, viceCaptainId, memberId),
      /active captain/,
    );
    await assert.rejects(
      service.removeViceCaptain(team.id, viceCaptainId),
      /active captain/,
    );
    await assert.rejects(
      service.changeMemberStatus(team.id, viceCaptainId, captainId, 'REMOVED'),
      /cannot be changed/,
    );
    await service.changeMemberStatus(
      team.id,
      viceCaptainId,
      memberId,
      'SUSPENDED',
    );
    await service.restoreMember(team.id, viceCaptainId, memberId);
    await service.changeMemberStatus(
      team.id,
      viceCaptainId,
      removedMemberId,
      'REMOVED',
    );
    await service.leaveTeam(team.id, captainId);

    const activeMemberships = await prisma.teamMembership.findMany({
      where: { teamId: team.id, status: 'ACTIVE' },
      orderBy: { role: 'asc' },
      select: { userId: true, role: true },
    });
    assert.deepEqual(activeMemberships, [
      { userId: viceCaptainId, role: 'CAPTAIN' },
      { userId: memberId, role: 'MEMBER' },
    ]);
    assert.equal(
      (
        await prisma.teamMembership.findFirstOrThrow({
          where: { teamId: team.id, userId: removedMemberId },
          select: { status: true },
        })
      ).status,
      'REMOVED',
    );
  },
);
