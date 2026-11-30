import {
  PlayerProfile,
  PlayerProfileValidationError,
  type PlayerProfileUpdate,
} from '../domain/player-profile.entity.js';
import type { PlayerProfileRepository } from './player-profile.repository.js';
import { PlayerProfileNotFoundError } from './player-profile.error.js';

const UPDATE_FIELDS = [
  'displayName',
  'avatarUrl',
  'city',
  'preferredPosition',
  'publicBio',
] as const;
const ALLOWED_UPDATE_FIELDS: ReadonlySet<string> = new Set(UPDATE_FIELDS);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readOptionalText(
  input: Record<string, unknown>,
  key: 'avatarUrl' | 'city' | 'preferredPosition' | 'publicBio',
): string | null | undefined {
  if (!Object.hasOwn(input, key)) {
    return undefined;
  }
  const value = input[key];
  if (value !== null && typeof value !== 'string') {
    throw new PlayerProfileValidationError(`${key} must be a string or null.`);
  }
  return value;
}

function parseUpdate(input: unknown): PlayerProfileUpdate {
  if (!isRecord(input)) {
    throw new PlayerProfileValidationError('Profile update must be an object.');
  }
  const keys = Object.keys(input);
  if (
    keys.length === 0 ||
    keys.some((key) => !ALLOWED_UPDATE_FIELDS.has(key))
  ) {
    throw new PlayerProfileValidationError(
      'Profile update contains no supported changes or unsupported fields.',
    );
  }

  const update: PlayerProfileUpdate = {};
  if (Object.hasOwn(input, 'displayName')) {
    const displayName = input.displayName;
    if (typeof displayName !== 'string') {
      throw new PlayerProfileValidationError('Display name must be a string.');
    }
    update.displayName = displayName;
  }

  const avatarUrl = readOptionalText(input, 'avatarUrl');
  if (avatarUrl !== undefined) {
    update.avatarUrl = avatarUrl;
  }
  const city = readOptionalText(input, 'city');
  if (city !== undefined) {
    update.city = city;
  }
  const preferredPosition = readOptionalText(input, 'preferredPosition');
  if (preferredPosition !== undefined) {
    update.preferredPosition = preferredPosition;
  }
  const publicBio = readOptionalText(input, 'publicBio');
  if (publicBio !== undefined) {
    update.publicBio = publicBio;
  }
  return update;
}

export class PlayerProfileService {
  private readonly repository: PlayerProfileRepository;

  constructor(repository: PlayerProfileRepository) {
    this.repository = repository;
  }

  async getOwn(userId: string): Promise<PlayerProfile> {
    const profile = await this.repository.findByUserId(userId);
    if (!profile) {
      throw new PlayerProfileNotFoundError();
    }
    return profile;
  }

  getPublic(userId: string): Promise<PlayerProfile | null> {
    return this.repository.findByUserId(userId);
  }

  async updateOwn(userId: string, input: unknown): Promise<PlayerProfile> {
    const current = await this.repository.findByUserId(userId);
    if (!current) {
      throw new PlayerProfileNotFoundError();
    }
    const updated = current.withUpdate(parseUpdate(input));
    const persisted = await this.repository.updateByUserId(userId, updated);
    if (!persisted) {
      throw new PlayerProfileNotFoundError();
    }
    return persisted;
  }
}
