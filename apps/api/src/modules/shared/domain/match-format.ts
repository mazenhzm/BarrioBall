export const MATCH_FORMAT_RULES = {
  FIVE_A_SIDE: {
    onFieldPlayers: 5,
    minimumSubstitutes: 1,
    substituteLimit: 3,
    durationMinutes: 90,
  },
  SIX_A_SIDE: {
    onFieldPlayers: 6,
    minimumSubstitutes: 1,
    substituteLimit: 4,
    durationMinutes: 90,
  },
  SEVEN_A_SIDE: {
    onFieldPlayers: 7,
    minimumSubstitutes: 2,
    substituteLimit: 3,
    durationMinutes: 90,
  },
  EIGHT_A_SIDE: {
    onFieldPlayers: 8,
    minimumSubstitutes: 2,
    substituteLimit: 2,
    durationMinutes: 90,
  },
  NINE_A_SIDE: {
    onFieldPlayers: 9,
    minimumSubstitutes: 3,
    substituteLimit: 3,
    durationMinutes: 90,
  },
  ELEVEN_A_SIDE: {
    onFieldPlayers: 11,
    minimumSubstitutes: 4,
    substituteLimit: 4,
    durationMinutes: 90,
  },
} as const;

export type MatchFormat = keyof typeof MATCH_FORMAT_RULES;
export type MatchSideKind = 'TEAM' | 'INDIVIDUAL';

export function isMatchFormat(value: string): value is MatchFormat {
  return Object.hasOwn(MATCH_FORMAT_RULES, value);
}

export function assertRosterWithinLimits(
  format: MatchFormat,
  onFieldPlayers: number,
  substitutes: number,
): void {
  if (
    !Number.isInteger(onFieldPlayers) ||
    !Number.isInteger(substitutes) ||
    onFieldPlayers < 0 ||
    substitutes < 0
  ) {
    throw new RangeError('Roster counts must be non-negative integers.');
  }

  const limits = MATCH_FORMAT_RULES[format];
  if (
    onFieldPlayers > limits.onFieldPlayers ||
    substitutes > limits.substituteLimit
  ) {
    throw new RangeError(`Roster exceeds the limits for ${format}.`);
  }
}

export function assertRosterComplete(
  format: MatchFormat,
  sideKind: MatchSideKind,
  onFieldPlayers: number,
  substitutes: number,
): void {
  assertRosterWithinLimits(format, onFieldPlayers, substitutes);

  const rules = MATCH_FORMAT_RULES[format];
  if (onFieldPlayers < rules.onFieldPlayers) {
    throw new RangeError(
      `A ${format} side requires ${rules.onFieldPlayers} on-field players.`,
    );
  }
  if (sideKind === 'INDIVIDUAL' && substitutes < rules.minimumSubstitutes) {
    throw new RangeError(
      `An individual ${format} side requires at least ${rules.minimumSubstitutes} substitutes.`,
    );
  }
}
