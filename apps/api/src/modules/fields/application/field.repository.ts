import type { MatchFormat } from '../../shared/domain/match-format.js';
import type {
  FieldAvailabilityConfiguration,
  FieldFormatPrice,
  FieldScheduleWindow,
  FieldSlotCandidate,
} from '../domain/field-availability.js';
import type { FieldStatus } from '../domain/field.entity.js';

export interface FieldProfileInput {
  name: string;
  address: string;
  city: string | null;
  description: string | null;
  latitude: number | null;
  longitude: number | null;
}

export interface FieldProfileUpdate {
  name?: string;
  address?: string;
  city?: string | null;
  description?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}

export interface FieldFormatView {
  format: MatchFormat;
  priceAmountMinor: string;
  currency: string;
}

export interface FieldProfileView {
  id: string;
  name: string;
  address: string;
  city: string | null;
  description: string | null;
  latitude: number | null;
  longitude: number | null;
  status: FieldStatus;
  createdAt: Date;
  formats: FieldFormatView[];
}

export interface FieldAdminView extends FieldProfileView {
  ownerUserId: string;
}

export interface FieldClosureView {
  id: string;
  fieldId: string;
  startsAt: Date;
  endsAt: Date;
  reason: string | null;
}

export interface FieldSlotView extends Omit<
  FieldSlotCandidate,
  'priceAmountMinor'
> {
  id: string;
  priceAmountMinor: string;
}

export interface FieldRepository {
  createField(
    ownerUserId: string,
    input: FieldProfileInput,
  ): Promise<FieldProfileView>;
  listActiveFields(): Promise<FieldProfileView[]>;
  listFieldsForAdmin(status: FieldStatus): Promise<FieldAdminView[]>;
  listOwnedFields(ownerUserId: string): Promise<FieldProfileView[]>;
  findActiveField(fieldId: string): Promise<FieldProfileView | null>;
  updateProfile(
    fieldId: string,
    ownerUserId: string,
    input: FieldProfileUpdate,
  ): Promise<FieldProfileView>;
  setFormats(
    fieldId: string,
    ownerUserId: string,
    formats: FieldFormatPrice[],
  ): Promise<void>;
  setSchedule(
    fieldId: string,
    ownerUserId: string,
    schedule: FieldScheduleWindow[],
  ): Promise<void>;
  createClosure(
    fieldId: string,
    ownerUserId: string,
    startsAt: Date,
    endsAt: Date,
    reason: string | null,
  ): Promise<FieldClosureView>;
  verifyField(
    fieldId: string,
    status: 'ACTIVE' | 'SUSPENDED' | 'ARCHIVED',
  ): Promise<FieldProfileView>;
  loadAvailabilityConfiguration(
    fieldId: string,
    date: string,
  ): Promise<FieldAvailabilityConfiguration | null>;
  synchronizeSlots(
    fieldId: string,
    date: string,
    configuration: FieldAvailabilityConfiguration,
    candidates: FieldSlotCandidate[],
  ): Promise<void>;
  listAvailableSlots(
    fieldId: string,
    date: string,
    format: MatchFormat,
  ): Promise<FieldSlotView[]>;
}
