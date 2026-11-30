import {
  MATCH_FORMAT_RULES,
  type MatchFormat,
} from '../../shared/domain/match-format.js';

export const FIELD_TIME_ZONE = 'Asia/Aden';

export interface FieldFormatPrice {
  format: MatchFormat;
  priceAmountMinor: bigint;
  currency: 'YER';
}

export interface FieldScheduleWindow {
  weekday: number;
  opensAt: string;
  closesAt: string;
}

export interface FieldSlotCandidate {
  format: MatchFormat;
  startsAt: Date;
  endsAt: Date;
  priceAmountMinor: bigint;
  currency: 'YER';
}

export interface FieldAvailabilityConfiguration {
  schedules: FieldScheduleWindow[];
  formats: FieldFormatPrice[];
  closures: Array<{ startsAt: Date; endsAt: Date }>;
}

const adenOffsetFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: FIELD_TIME_ZONE,
  timeZoneName: 'shortOffset',
});

function adenOffsetMinutes(year: number, month: number, day: number): number {
  const parts = adenOffsetFormatter.formatToParts(
    new Date(Date.UTC(year, month - 1, day, 12)),
  );
  const zone = parts.find((part) => part.type === 'timeZoneName')?.value;
  const match = /^GMT([+-])(\d{1,2})(?::(\d{2}))?$/.exec(zone ?? '');
  if (!match) {
    throw new RangeError(
      `Unable to resolve the ${FIELD_TIME_ZONE} UTC offset.`,
    );
  }
  const minutes = Number(match[2]) * 60 + Number(match[3] ?? 0);
  return match[1] === '-' ? -minutes : minutes;
}

export function parseLocalDate(value: string): {
  year: number;
  month: number;
  day: number;
} {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    throw new RangeError('Date must use YYYY-MM-DD.');
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    throw new RangeError('Date is not a valid calendar date.');
  }
  return { year, month, day };
}

function adenWeekday(year: number, month: number, day: number): number {
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

function localClockMinutes(value: string): number {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  if (!match) {
    throw new RangeError('Schedule times must use 24-hour HH:mm format.');
  }
  return Number(match[1]) * 60 + Number(match[2]);
}

export function adenDateBounds(date: string): { start: Date; end: Date } {
  const { year, month, day } = parseLocalDate(date);
  const localMidnightUtc = Date.UTC(year, month - 1, day);
  const start = new Date(
    localMidnightUtc - adenOffsetMinutes(year, month, day) * 60_000,
  );
  return { start, end: new Date(start.getTime() + 24 * 60 * 60_000) };
}

export function generateFieldSlotCandidates(
  date: string,
  configuration: FieldAvailabilityConfiguration,
): FieldSlotCandidate[] {
  const { year, month, day } = parseLocalDate(date);
  const weekday = adenWeekday(year, month, day);
  const startOfLocalDate = Date.UTC(year, month - 1, day);
  const offsetMinutes = adenOffsetMinutes(year, month, day);
  const candidates: FieldSlotCandidate[] = [];

  for (const window of configuration.schedules) {
    if (window.weekday !== weekday) {
      continue;
    }
    const opensAt = localClockMinutes(window.opensAt);
    const closesAt = localClockMinutes(window.closesAt);
    if (closesAt <= opensAt) {
      throw new RangeError('Schedule closing time must follow opening time.');
    }

    for (const price of configuration.formats) {
      const durationMinutes = MATCH_FORMAT_RULES[price.format].durationMinutes;
      for (
        let startMinute = opensAt;
        startMinute + durationMinutes <= closesAt;
        startMinute += durationMinutes
      ) {
        const startsAt = new Date(
          startOfLocalDate + (startMinute - offsetMinutes) * 60_000,
        );
        const endsAt = new Date(startsAt.getTime() + durationMinutes * 60_000);
        if (
          configuration.closures.some(
            (closure) => startsAt < closure.endsAt && closure.startsAt < endsAt,
          )
        ) {
          continue;
        }
        candidates.push({
          format: price.format,
          startsAt,
          endsAt,
          priceAmountMinor: price.priceAmountMinor,
          currency: price.currency,
        });
      }
    }
  }

  return candidates.sort(
    (left, right) =>
      left.startsAt.getTime() - right.startsAt.getTime() ||
      left.format.localeCompare(right.format),
  );
}

export function validateScheduleWindow(window: {
  weekday: number;
  opensAt: string;
  closesAt: string;
}): void {
  if (
    !Number.isInteger(window.weekday) ||
    window.weekday < 0 ||
    window.weekday > 6
  ) {
    throw new RangeError('Schedule weekday must be between 0 and 6.');
  }
  if (localClockMinutes(window.closesAt) <= localClockMinutes(window.opensAt)) {
    throw new RangeError('Schedule closing time must follow opening time.');
  }
}
