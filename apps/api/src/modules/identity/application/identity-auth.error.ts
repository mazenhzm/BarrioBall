export type IdentityAuthFailure =
  'INVALID_INPUT' | 'ACCOUNT_EXISTS' | 'UNAUTHENTICATED';

export class IdentityAuthError extends Error {
  constructor(
    readonly code: IdentityAuthFailure,
    message: string,
  ) {
    super(message);
    this.name = 'IdentityAuthError';
  }
}
