import type { PrismaClient } from '../../../generated/prisma/client.ts';
import {
  TeamMembership,
  transferTeamCaptain as transitionCaptain,
} from '../domain/team.entity.ts';

export async function transferTeamCaptain(
  prisma: PrismaClient,
  teamId: string,
  currentCaptainUserId: string,
  successorUserId: string,
): Promise<void> {
  if (currentCaptainUserId === successorUserId) {
    throw new TypeError('Captaincy must be transferred to another user.');
  }

  await prisma.$transaction(async (transaction) => {
    const captainRecord = await transaction.teamMembership.findFirst({
      where: {
        teamId,
        userId: currentCaptainUserId,
        role: 'CAPTAIN',
        status: 'ACTIVE',
      },
    });
    const successorRecord = await transaction.teamMembership.findFirst({
      where: {
        teamId,
        userId: successorUserId,
        status: 'ACTIVE',
        role: { not: 'CAPTAIN' },
      },
    });
    if (!captainRecord || !successorRecord) {
      throw new Error('Captain and active successor memberships are required.');
    }

    const transition = transitionCaptain(
      new TeamMembership(captainRecord),
      new TeamMembership(successorRecord),
    );
    await transaction.teamMembership.update({
      where: { id: captainRecord.id },
      data: { role: transition.captain.role },
    });
    await transaction.teamMembership.update({
      where: { id: successorRecord.id },
      data: { role: transition.successor.role },
    });
  });
}
