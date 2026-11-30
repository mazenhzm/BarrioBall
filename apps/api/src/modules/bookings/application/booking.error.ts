export type BookingFailure =
  'INVALID_INPUT' | 'NOT_FOUND' | 'FORBIDDEN' | 'CONFLICT';

export class BookingManagementError extends Error {
  readonly code: BookingFailure;

  constructor(code: BookingFailure, message: string) {
    super(message);
    this.name = 'BookingManagementError';
    this.code = code;
  }
}
