export interface ContactVerificationPort {
  deliver(phone: string, code: string): Promise<void>;
}
