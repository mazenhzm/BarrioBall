import type { ContactVerificationPort } from '../application/contact-verification.port.js';

export class DevelopmentContactVerificationAdapter implements ContactVerificationPort {
  async deliver(_phone: string, _code: string): Promise<void> {
    if (
      process.env.NODE_ENV !== 'development' &&
      process.env.NODE_ENV !== 'test'
    ) {
      throw new Error(
        'The development verification adapter is only available in development and test.',
      );
    }
  }
}
