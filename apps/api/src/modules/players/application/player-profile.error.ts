export class PlayerProfileNotFoundError extends Error {
  constructor() {
    super('Player profile was not found.');
    this.name = 'PlayerProfileNotFoundError';
  }
}
