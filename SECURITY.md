# Security & Privacy Baseline

## Authentication
- Use short-lived access tokens and rotating refresh tokens.
- Store mobile refresh credentials in platform secure storage.
- Revoke sessions on logout, account suspension, or credential compromise.
- Rate-limit login, OTP, and recovery endpoints.

## Authorization
- Enforce role + resource ownership on server.
- Captain can manage only their team.
- Field owner can manage only verified owned/managed fields.
- Referee can write events only for assigned match.
- Finance reviewer can review payments but cannot grant platform roles.
- Admin privileges are least-privilege and audited.

## Data protection
- Do not expose phone numbers or private account data in public profiles.
- Do not log OTPs, tokens, wallet secrets, or full payment evidence.
- Use HTTPS in deployed environments.
- Validate and sanitize uploads; restrict file size/type.
- Use signed, expiring URLs for private receipts where appropriate.

## Payments
- No OTP as payment proof.
- Never trust client-provided amount or payment status.
- Verify provider callbacks/signatures if available.
- Enforce external transaction reference uniqueness.
- Require reviewer identity and reason for manual decisions.

## Match integrity
- Only assigned referee records match events.
- Event correction is append-only/audited.
- Use idempotency keys and sequence numbers.
- Finalization is idempotent.

## Operations
- Secrets in environment/secret manager.
- No secrets in Git, app bundle, screenshots, or logs.
- Backups and restore drills.
- Dependency and vulnerability scans.
- Incident response and audit retention policy.
- Define retention/deletion policy, especially for minors.
