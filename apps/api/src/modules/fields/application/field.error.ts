export type FieldFailure =
  'INVALID_INPUT' | 'NOT_FOUND' | 'FORBIDDEN' | 'CONFLICT';

export class FieldManagementError extends Error {
  readonly code: FieldFailure;

  constructor(code: FieldFailure, message: string) {
    super(message);
    this.name = 'FieldManagementError';
    this.code = code;
  }
}
