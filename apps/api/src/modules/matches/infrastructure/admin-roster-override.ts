import { Prisma, type PrismaClient } from '../../../generated/prisma/client.ts';

export async function withAdminRosterOverride<T>(
  prisma: PrismaClient,
  actorUserId: string,
  reason: string,
  operation: (transaction: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  const normalizedReason = reason.trim();
  if (!normalizedReason || normalizedReason.length > 500) {
    throw new TypeError(
      'An override reason of 1 to 500 characters is required.',
    );
  }

  return prisma.$transaction(async (transaction) => {
    const actorRole = await transaction.userRole.findUnique({
      where: {
        userId_role: {
          userId: actorUserId,
          role: 'PLATFORM_ADMIN',
        },
      },
      include: { user: { select: { status: true } } },
    });
    if (!actorRole || actorRole.user.status !== 'ACTIVE') {
      throw new Error('An active platform administrator is required.');
    }

    await transaction.$queryRaw`
      SELECT
        set_config('app.match_roster_override_actor_id', ${actorUserId}, true),
        set_config('app.match_roster_override_reason', ${normalizedReason}, true)
    `;
    return operation(transaction);
  });
}
