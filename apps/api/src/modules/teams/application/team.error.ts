export type TeamFailure =
  'INVALID_INPUT' | 'NOT_FOUND' | 'FORBIDDEN' | 'CONFLICT';

export class TeamManagementError extends Error {
  constructor(
    readonly code: TeamFailure,
    message: string,
  ) {
    super(message);
    this.name = 'TeamManagementError';
  }
}
