import {
  isMatchFormat,
  type MatchFormat,
} from '../../shared/domain/match-format.js';
import { FieldManagementError } from './field.error.js';
import type {
  FieldAdminView,
  FieldProfileInput,
  FieldProfileUpdate,
  FieldRepository,
} from './field.repository.js';
import {
  type FieldFormatPrice,
  type FieldScheduleWindow,
  generateFieldSlotCandidates,
  validateScheduleWindow,
} from '../domain/field-availability.js';

const FIELD_ID_PATTERN = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const PROFILE_FIELDS = new Set([
  'name',
  'address',
  'city',
  'description',
  'latitude',
  'longitude',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function invalid(message: string): never {
  throw new FieldManagementError('INVALID_INPUT', message);
}

function validateId(value: string, label: string): void {
  if (!FIELD_ID_PATTERN.test(value)) {
    invalid(`${label} is invalid.`);
  }
}

function nullableText(
  value: unknown,
  label: string,
  maximum: number,
): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value !== 'string') {
    invalid(`${label} must be text.`);
  }
  const text = value.trim();
  if ([...text].length > maximum) {
    invalid(`${label} cannot exceed ${maximum} characters.`);
  }
  return text || null;
}

function requiredText(value: unknown, label: string, maximum: number): string {
  if (typeof value !== 'string') {
    invalid(`${label} is required.`);
  }
  const text = value.trim();
  if (!text || [...text].length > maximum) {
    invalid(`${label} must contain 1-${maximum} characters.`);
  }
  return text;
}

function coordinate(
  value: unknown,
  label: string,
  limit: number,
): number | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    value < -limit ||
    value > limit
  ) {
    invalid(`${label} is outside the valid range.`);
  }
  return value;
}

function parseProfile(
  input: unknown,
  partial: boolean,
): FieldProfileInput | FieldProfileUpdate {
  if (!isRecord(input)) {
    invalid('Field profile must be an object.');
  }
  const keys = Object.keys(input);
  if (
    keys.length === 0 ||
    keys.some((key) => !PROFILE_FIELDS.has(key)) ||
    (!partial &&
      (keys.includes('name') === false || keys.includes('address') === false))
  ) {
    invalid(
      'Field profile contains no supported changes or unsupported fields.',
    );
  }

  const profile: FieldProfileUpdate = {};
  if (Object.hasOwn(input, 'name')) {
    profile.name = requiredText(input.name, 'Field name', 120);
  } else if (!partial) {
    invalid('Field name is required.');
  }
  if (Object.hasOwn(input, 'address')) {
    profile.address = requiredText(input.address, 'Field address', 500);
  } else if (!partial) {
    invalid('Field address is required.');
  }
  if (Object.hasOwn(input, 'city')) {
    profile.city = nullableText(input.city, 'Field city', 80);
  }
  if (Object.hasOwn(input, 'description')) {
    profile.description = nullableText(
      input.description,
      'Field description',
      1000,
    );
  }
  if (Object.hasOwn(input, 'latitude')) {
    profile.latitude = coordinate(input.latitude, 'Latitude', 90);
  }
  if (Object.hasOwn(input, 'longitude')) {
    profile.longitude = coordinate(input.longitude, 'Longitude', 180);
  }
  if (Object.hasOwn(input, 'latitude') !== Object.hasOwn(input, 'longitude')) {
    invalid('Latitude and longitude must be supplied or cleared together.');
  }
  return profile as FieldProfileInput | FieldProfileUpdate;
}

function parseFormats(input: unknown): FieldFormatPrice[] {
  if (!Array.isArray(input)) {
    invalid('Formats must be an array.');
  }
  const seen = new Set<MatchFormat>();
  return input.map((item) => {
    if (
      !isRecord(item) ||
      Object.keys(item).some(
        (key) => !['format', 'priceAmountMinor', 'currency'].includes(key),
      )
    ) {
      invalid(
        'Each format must contain only format, priceAmountMinor, and optional currency.',
      );
    }
    if (typeof item.format !== 'string' || !isMatchFormat(item.format)) {
      invalid('A supported match format is required.');
    }
    if (seen.has(item.format)) {
      invalid('A format may only be configured once.');
    }
    seen.add(item.format);
    if (
      typeof item.priceAmountMinor !== 'number' ||
      !Number.isSafeInteger(item.priceAmountMinor) ||
      item.priceAmountMinor < 1
    ) {
      invalid(
        'Format price must be a positive safe integer in minor currency units.',
      );
    }
    if (item.currency !== undefined && item.currency !== 'YER') {
      invalid('Field prices must use YER.');
    }
    return {
      format: item.format,
      priceAmountMinor: BigInt(item.priceAmountMinor),
      currency: 'YER',
    };
  });
}

function parseSchedule(input: unknown): FieldScheduleWindow[] {
  if (!Array.isArray(input)) {
    invalid('Schedule must be an array.');
  }
  const schedule = input.map((item): FieldScheduleWindow => {
    if (
      !isRecord(item) ||
      Object.keys(item).some(
        (key) => !['weekday', 'opensAt', 'closesAt'].includes(key),
      ) ||
      typeof item.opensAt !== 'string' ||
      typeof item.closesAt !== 'string' ||
      typeof item.weekday !== 'number'
    ) {
      invalid('Each schedule window requires weekday, opensAt, and closesAt.');
    }
    try {
      validateScheduleWindow({
        weekday: item.weekday,
        opensAt: item.opensAt,
        closesAt: item.closesAt,
      });
    } catch (error) {
      invalid(
        error instanceof Error ? error.message : 'Schedule window is invalid.',
      );
    }
    return {
      weekday: item.weekday,
      opensAt: item.opensAt,
      closesAt: item.closesAt,
    };
  });
  schedule.sort(
    (left, right) =>
      left.weekday - right.weekday || left.opensAt.localeCompare(right.opensAt),
  );
  for (let index = 1; index < schedule.length; index += 1) {
    const previous = schedule[index - 1];
    const current = schedule[index];
    if (
      previous.weekday === current.weekday &&
      current.opensAt < previous.closesAt
    ) {
      invalid('Schedule windows for the same weekday cannot overlap.');
    }
  }
  return schedule;
}

function parseTimestamp(value: unknown, label: string): Date {
  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,6})?)?(?:Z|[+-]\d{2}:\d{2})$/.test(
      value,
    )
  ) {
    invalid(
      `${label} must be an ISO 8601 timestamp with an explicit timezone.`,
    );
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    invalid(`${label} is invalid.`);
  }
  return parsed;
}

export class FieldService {
  private readonly repository: FieldRepository;

  constructor(repository: FieldRepository) {
    this.repository = repository;
  }

  createField(ownerUserId: string, input: unknown) {
    validateId(ownerUserId, 'Owner id');
    return this.repository.createField(
      ownerUserId,
      parseProfile(input, false) as FieldProfileInput,
    );
  }

  listFields() {
    return this.repository.listActiveFields();
  }

  listFieldsForAdmin(status: string | undefined): Promise<FieldAdminView[]> {
    const selectedStatus = status ?? 'PENDING';
    if (
      selectedStatus !== 'PENDING' &&
      selectedStatus !== 'ACTIVE' &&
      selectedStatus !== 'SUSPENDED' &&
      selectedStatus !== 'ARCHIVED'
    ) {
      invalid('Field status filter is invalid.');
    }
    return this.repository.listFieldsForAdmin(selectedStatus);
  }

  listOwnedFields(ownerUserId: string) {
    validateId(ownerUserId, 'Owner id');
    return this.repository.listOwnedFields(ownerUserId);
  }

  async findField(fieldId: string) {
    validateId(fieldId, 'Field id');
    return this.repository.findActiveField(fieldId);
  }

  updateProfile(fieldId: string, ownerUserId: string, input: unknown) {
    validateId(fieldId, 'Field id');
    validateId(ownerUserId, 'Owner id');
    return this.repository.updateProfile(
      fieldId,
      ownerUserId,
      parseProfile(input, true) as FieldProfileUpdate,
    );
  }

  setFormats(fieldId: string, ownerUserId: string, input: unknown) {
    validateId(fieldId, 'Field id');
    validateId(ownerUserId, 'Owner id');
    return this.repository.setFormats(
      fieldId,
      ownerUserId,
      parseFormats(input),
    );
  }

  setSchedule(fieldId: string, ownerUserId: string, input: unknown) {
    validateId(fieldId, 'Field id');
    validateId(ownerUserId, 'Owner id');
    return this.repository.setSchedule(
      fieldId,
      ownerUserId,
      parseSchedule(input),
    );
  }

  createClosure(fieldId: string, ownerUserId: string, input: unknown) {
    validateId(fieldId, 'Field id');
    validateId(ownerUserId, 'Owner id');
    if (
      !isRecord(input) ||
      Object.keys(input).some(
        (key) => !['startsAt', 'endsAt', 'reason'].includes(key),
      )
    ) {
      invalid('Closure must contain startsAt, endsAt, and optional reason.');
    }
    const startsAt = parseTimestamp(input.startsAt, 'Closure startsAt');
    const endsAt = parseTimestamp(input.endsAt, 'Closure endsAt');
    if (startsAt >= endsAt) {
      invalid('Closure endsAt must follow startsAt.');
    }
    const reason = nullableText(input.reason, 'Closure reason', 500);
    return this.repository.createClosure(
      fieldId,
      ownerUserId,
      startsAt,
      endsAt,
      reason,
    );
  }

  verifyField(fieldId: string, status: 'ACTIVE' | 'SUSPENDED' | 'ARCHIVED') {
    validateId(fieldId, 'Field id');
    return this.repository.verifyField(fieldId, status);
  }

  async getAvailability(fieldId: string, date: string, format: string) {
    validateId(fieldId, 'Field id');
    if (!isMatchFormat(format)) {
      invalid('A supported match format is required.');
    }
    let configuration;
    try {
      configuration = await this.repository.loadAvailabilityConfiguration(
        fieldId,
        date,
      );
      if (!configuration) {
        throw new FieldManagementError(
          'NOT_FOUND',
          'Active field was not found.',
        );
      }
      const candidates = generateFieldSlotCandidates(date, configuration);
      await this.repository.synchronizeSlots(
        fieldId,
        date,
        configuration,
        candidates,
      );
      return this.repository.listAvailableSlots(fieldId, date, format);
    } catch (error) {
      if (error instanceof FieldManagementError) {
        throw error;
      }
      if (error instanceof RangeError) {
        invalid(error.message);
      }
      throw error;
    }
  }
}
