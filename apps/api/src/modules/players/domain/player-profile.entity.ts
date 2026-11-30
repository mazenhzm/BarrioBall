export interface PlayerProfileProps {
  id: string;
  displayName: string;
  avatarUrl: string | null;
  city: string | null;
  preferredPosition: string | null;
  publicBio: string | null;
}

export interface PlayerProfileUpdate {
  displayName?: string;
  avatarUrl?: string | null;
  city?: string | null;
  preferredPosition?: string | null;
  publicBio?: string | null;
}

export class PlayerProfileValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PlayerProfileValidationError';
  }
}

function characterCount(value: string): number {
  return [...value].length;
}

function requiredText(value: string, label: string, maxLength: number): string {
  const normalized = value.trim();
  if (normalized.length === 0 || characterCount(normalized) > maxLength) {
    throw new PlayerProfileValidationError(`${label} is invalid.`);
  }
  return normalized;
}

function optionalText(
  value: string | null,
  label: string,
  maxLength: number,
): string | null {
  if (value === null) {
    return null;
  }
  const normalized = value.trim();
  if (normalized.length === 0) {
    return null;
  }
  if (characterCount(normalized) > maxLength) {
    throw new PlayerProfileValidationError(`${label} is too long.`);
  }
  return normalized;
}

function validateAvatarUrl(value: string | null): string | null {
  const normalized = optionalText(value, 'Avatar URL', 2048);
  if (normalized === null) {
    return null;
  }

  let url: URL;
  try {
    url = new URL(normalized);
  } catch {
    throw new PlayerProfileValidationError(
      'Avatar URL must be an absolute HTTP(S) URL.',
    );
  }
  if (
    (url.protocol !== 'http:' && url.protocol !== 'https:') ||
    url.username.length > 0 ||
    url.password.length > 0
  ) {
    throw new PlayerProfileValidationError(
      'Avatar URL must be an absolute HTTP(S) URL without credentials.',
    );
  }
  return normalized;
}

export class PlayerProfile implements PlayerProfileProps {
  readonly id: string;
  readonly displayName: string;
  readonly avatarUrl: string | null;
  readonly city: string | null;
  readonly preferredPosition: string | null;
  readonly publicBio: string | null;

  constructor(props: PlayerProfileProps) {
    if (!props.id.trim()) {
      throw new PlayerProfileValidationError('Profile id is required.');
    }

    this.id = props.id;
    this.displayName = requiredText(props.displayName, 'Display name', 80);
    this.avatarUrl = validateAvatarUrl(props.avatarUrl);
    this.city = optionalText(props.city, 'City', 80);
    this.preferredPosition = optionalText(
      props.preferredPosition,
      'Preferred position',
      40,
    );
    this.publicBio = optionalText(props.publicBio, 'Public bio', 500);
  }

  withUpdate(update: PlayerProfileUpdate): PlayerProfile {
    return new PlayerProfile({ ...this, ...update });
  }
}
