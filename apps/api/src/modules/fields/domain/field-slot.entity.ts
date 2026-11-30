import {
  MATCH_FORMAT_RULES,
  type MatchFormat,
} from '../../shared/domain/match-format.ts';

export type FieldStatus = 'PENDING' | 'ACTIVE' | 'SUSPENDED' | 'ARCHIVED';
export type FieldSlotStatus = 'OPEN' | 'CLOSED';

export interface FieldSlotProps {
  id: string;
  fieldId: string;
  format: MatchFormat;
  startsAt: Date;
  endsAt: Date;
  priceAmountMinor: bigint;
  currency: string;
  status: FieldSlotStatus;
}

export class FieldSlot {
  readonly id: string;
  readonly fieldId: string;
  readonly format: MatchFormat;
  readonly startsAt: Date;
  readonly endsAt: Date;
  readonly priceAmountMinor: bigint;
  readonly currency: string;
  readonly status: FieldSlotStatus;

  constructor(props: FieldSlotProps) {
    if (!props.id.trim() || !props.fieldId.trim()) {
      throw new TypeError('Slot and field ids are required.');
    }
    if (
      Number.isNaN(props.startsAt.getTime()) ||
      Number.isNaN(props.endsAt.getTime()) ||
      props.startsAt >= props.endsAt
    ) {
      throw new RangeError(
        'A field slot must have a valid positive time range.',
      );
    }
    if (
      props.endsAt.getTime() - props.startsAt.getTime() !==
      MATCH_FORMAT_RULES[props.format].durationMinutes * 60_000
    ) {
      throw new RangeError(
        'A field slot duration must match its match format.',
      );
    }
    if (props.priceAmountMinor < 0n) {
      throw new RangeError('Slot price cannot be negative.');
    }
    if (!/^[A-Z]{3}$/.test(props.currency)) {
      throw new TypeError('Currency must be a three-letter uppercase code.');
    }

    this.id = props.id;
    this.fieldId = props.fieldId;
    this.format = props.format;
    this.startsAt = new Date(props.startsAt);
    this.endsAt = new Date(props.endsAt);
    this.priceAmountMinor = props.priceAmountMinor;
    this.currency = props.currency;
    this.status = props.status;
  }

  overlaps(other: FieldSlot): boolean {
    return this.startsAt < other.endsAt && other.startsAt < this.endsAt;
  }
}
