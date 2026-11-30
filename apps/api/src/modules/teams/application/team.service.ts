import { randomUUID } from 'node:crypto';
import { TeamManagementError } from './team.error.js';
import type { TeamRepository, TeamUpdateData } from './team.repository.js';

const TEAM_NAME_MAX_LENGTH = 100;
const TEAM_CITY_MAX_LENGTH = 80;
const TEAM_UPDATE_FIELDS = new Set(['name', 'city']);
const USER_ID_PATTERN = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeName(value: unknown): string {
  if (typeof value !== 'string') {
    throw new TeamManagementError('INVALID_INPUT', 'Team name is required.');
  }
  const name = value.trim();
  if (name.length === 0 || [...name].length > TEAM_NAME_MAX_LENGTH) {
    throw new TeamManagementError(
      'INVALID_INPUT',
      `Team name must contain 1-${TEAM_NAME_MAX_LENGTH} characters.`,
    );
  }
  return name;
}

function validateId(value: string, label: string): void {
  if (!USER_ID_PATTERN.test(value)) {
    throw new TeamManagementError('INVALID_INPUT', `${label} is invalid.`);
  }
}

function normalizeCity(value: unknown): string | null {
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value !== 'string') {
    throw new TeamManagementError('INVALID_INPUT', 'Team city must be text.');
  }
  const city = value.trim();
  if ([...city].length > TEAM_CITY_MAX_LENGTH) {
    throw new TeamManagementError(
      'INVALID_INPUT',
      `Team city cannot exceed ${TEAM_CITY_MAX_LENGTH} characters.`,
    );
  }
  return city || null;
}

function createSlug(name: string): string {
  const base = name
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100);
  const prefix = base.replace(/-+$/g, '') || 'team';
  return `${prefix}-${randomUUID().replace(/-/g, '').slice(0, 8)}`;
}

function parseUpdate(input: unknown): TeamUpdateData {
  if (!isRecord(input)) {
    throw new TeamManagementError(
      'INVALID_INPUT',
      'Team update must be an object.',
    );
  }
  const keys = Object.keys(input);
  if (keys.length === 0 || keys.some((key) => !TEAM_UPDATE_FIELDS.has(key))) {
    throw new TeamManagementError(
      'INVALID_INPUT',
      'Team update contains no supported changes or unsupported fields.',
    );
  }

  const update: TeamUpdateData = {};
  if (Object.hasOwn(input, 'name')) {
    update.name = normalizeName(input.name);
  }
  if (Object.hasOwn(input, 'city')) {
    if (input.city === undefined) {
      throw new TeamManagementError('INVALID_INPUT', 'Team city is invalid.');
    }
    update.city = normalizeCity(input.city);
  }
  return update;
}

export class TeamService {
  private readonly repository: TeamRepository;

  constructor(repository: TeamRepository) {
    this.repository = repository;
  }

  createTeam(creatorUserId: string, input: unknown) {
    validateId(creatorUserId, 'Creator id');
    if (!isRecord(input)) {
      throw new TeamManagementError(
        'INVALID_INPUT',
        'Team creation must be an object.',
      );
    }
    const keys = Object.keys(input);
    if (keys.some((key) => key !== 'name' && key !== 'city')) {
      throw new TeamManagementError(
        'INVALID_INPUT',
        'Team creation contains unsupported fields.',
      );
    }
    const name = normalizeName(input.name);
    return this.repository.createTeam({
      creatorUserId,
      name,
      slug: createSlug(name),
      city: normalizeCity(input.city),
    });
  }

  listTeams() {
    return this.repository.listActiveTeams();
  }

  findTeam(teamId: string) {
    validateId(teamId, 'Team id');
    return this.repository.findTeam(teamId);
  }

  updateTeam(teamId: string, actorUserId: string, input: unknown) {
    validateId(teamId, 'Team id');
    validateId(actorUserId, 'Actor id');
    return this.repository.updateTeam(teamId, actorUserId, parseUpdate(input));
  }

  requestToJoin(teamId: string, userId: string) {
    validateId(teamId, 'Team id');
    validateId(userId, 'User id');
    return this.repository.requestToJoin(teamId, userId);
  }

  listPendingJoinRequests(teamId: string, actorUserId: string) {
    validateId(teamId, 'Team id');
    validateId(actorUserId, 'Actor id');
    return this.repository.listPendingJoinRequests(teamId, actorUserId);
  }

  decideJoinRequest(
    teamId: string,
    requestId: string,
    actorUserId: string,
    decision: 'APPROVED' | 'REJECTED',
  ) {
    validateId(teamId, 'Team id');
    validateId(requestId, 'Join request id');
    validateId(actorUserId, 'Actor id');
    return this.repository.decideJoinRequest(
      teamId,
      requestId,
      actorUserId,
      decision,
    );
  }

  leaveTeam(teamId: string, userId: string) {
    validateId(teamId, 'Team id');
    validateId(userId, 'User id');
    return this.repository.leaveTeam(teamId, userId);
  }

  changeMemberStatus(
    teamId: string,
    actorUserId: string,
    targetUserId: string,
    status: 'SUSPENDED' | 'REMOVED',
  ) {
    validateId(teamId, 'Team id');
    validateId(actorUserId, 'Actor id');
    validateId(targetUserId, 'Target user id');
    return this.repository.changeMemberStatus(
      teamId,
      actorUserId,
      targetUserId,
      status,
    );
  }

  restoreMember(teamId: string, actorUserId: string, targetUserId: string) {
    validateId(teamId, 'Team id');
    validateId(actorUserId, 'Actor id');
    validateId(targetUserId, 'Target user id');
    return this.repository.restoreMember(teamId, actorUserId, targetUserId);
  }

  appointViceCaptain(
    teamId: string,
    actorUserId: string,
    targetUserId: string,
  ) {
    validateId(teamId, 'Team id');
    validateId(actorUserId, 'Actor id');
    validateId(targetUserId, 'Target user id');
    return this.repository.appointViceCaptain(
      teamId,
      actorUserId,
      targetUserId,
    );
  }

  removeViceCaptain(teamId: string, actorUserId: string) {
    validateId(teamId, 'Team id');
    validateId(actorUserId, 'Actor id');
    return this.repository.removeViceCaptain(teamId, actorUserId);
  }

  transferCaptain(teamId: string, actorUserId: string, targetUserId: string) {
    validateId(teamId, 'Team id');
    validateId(actorUserId, 'Actor id');
    validateId(targetUserId, 'Target user id');
    return this.repository.transferCaptain(teamId, actorUserId, targetUserId);
  }

  archiveTeam(teamId: string, actorUserId: string) {
    validateId(teamId, 'Team id');
    validateId(actorUserId, 'Actor id');
    return this.repository.archiveTeam(teamId, actorUserId);
  }
}
