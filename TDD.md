# Technical Design Document — Barrio Ball

## 1. Architecture style

Monorepo + modular monolith backend + Clean Architecture per business module.
No microservices in MVP. Modules communicate through application interfaces/domain events, not direct database-table coupling.

## 2. Workspace baseline

- `apps/mobile`: Expo React Native app.
- `apps/api`: NestJS API.
- `apps/admin`: framework-agnostic placeholder; owner deferred the web framework choice until admin UI implementation.
- `packages/contracts`: reserved for API schemas and shared DTO contracts; currently an empty package placeholder.
- Root configuration: npm workspaces, shared TypeScript options, Prettier, architecture checks, and CI.
- `docs`: requirements, decisions, diagrams, prompts.

Use npm workspaces. This was selected for the P1 foundation because the repository had no existing package manager or lockfile and the product owner chose npm.

## 3. Mobile Clean Architecture

Feature-first organization:
`src/features/<feature>/presentation`
`src/features/<feature>/application`
`src/features/<feature>/domain`
`src/features/<feature>/infrastructure`

Shared:

- `src/core`: app bootstrap, navigation integration, theme, localization.
- `src/shared`: reusable UI and utilities.
- `src/infrastructure`: API client, secure storage, push, analytics.
  Do not put business rules in screens/components. UI calls use cases through hooks/view models. Repositories are interfaces in inner layers and implementations in infrastructure.

Expo Router route files should remain thin adapters; do not put business logic in route files.
The admin app remains a framework-agnostic placeholder until its web framework is selected during admin UI implementation.

## 4. Backend Clean Architecture

Within each NestJS module:

- `domain`: entities, value objects, domain services, domain events, repository interfaces.
- `application`: use cases, command/query handlers, DTOs, ports.
- `infrastructure`: Prisma repositories, external provider adapters, queues, socket adapters.
- `presentation`: controllers, guards, request/response mapping.
  NestJS decorators and Prisma types must not leak into domain entities.
  Dependency direction points inward: domain and application layers must not depend on frameworks, ORMs, HTTP clients, Redis, or outer layers. `npm run lint` and the architecture boundary test enforce these rules.

## 5. API conventions

- REST `/api/v1`.
- JSON; ISO-8601 timestamps.
- Pagination: cursor preferred for event feeds; page/limit acceptable for admin tables.
- Standard error shape: `{ code, message, details?, correlationId }`.
- Validate all request payloads server-side.
- Idempotency key for booking confirmation, payment submission, and event ingestion where retry is possible.
- OpenAPI generated from controllers/contracts.
- Never trust client-calculated price, points, permissions, or match outcome.

## 6. Database

PostgreSQL is source of truth. Prisma is default ORM. Use SQL migrations for exclusion constraints, partial indexes, row locks, or advanced constraints when Prisma schema cannot express them.
Store UTC timestamps; timezone-aware display and schedules use `Asia/Aden`.
Use decimal/integer minor units for money; never floating-point arithmetic for currency.

The P2 baseline is defined in `apps/api/prisma/schema.prisma`, with versioned migrations under `apps/api/prisma/migrations`. It uses Prisma 7's generated client and PostgreSQL driver adapter, configured in `apps/api/prisma7.config.ts`. It currently includes identity/profile, role, team/membership, field/format/slot, booking, match/side, and roster primitives. Age/guardian fields and payment/payout/provider records remain excluded pending legal and provider readiness. `npm run db:test` requires `TEST_DATABASE_URL` pointing to a dedicated PostgreSQL database whose name ends in `_test`; it generates the client, builds the API, applies migrations, and then runs repository integration tests. Migration acceptance remains pending a successful run against PostgreSQL.

### Team membership implementation

- `TeamJoinRequest` stores pending and terminal approval/rejection history; a partial unique index allows only one pending request per team/player.
- Team mutations lock the team row in a transaction. PostgreSQL uniqueness and the existing user-row-locking membership trigger enforce one active captain/vice-captain and the five-active-team cap under concurrent requests.
- Team creation assigns the creator as captain. Captain departure requires and promotes an active vice-captain, matching the existing database trigger.
- Public team DTOs include active members' IDs, display names, and roles only; phone, credentials, and account-security fields are not selected.
- Archiving preserves active memberships and cap usage. Archived teams do not accept new requests or approvals; members may leave, and managers may reject outstanding requests.
- The P5 migration and PostgreSQL concurrency cases are present but remain unverified until `npm run db:test` runs against a dedicated `_test` database.

## 7. Booking concurrency

- Transactionally lock or claim the slot.
- Add database-level protection against overlapping active bookings (e.g. range exclusion constraint where appropriate) or use a unique slot reservation model for fixed slots.
- Use a short-lived hold with expiration.
- Confirm booking and payment state atomically where possible.
- Retry serialization/conflict errors safely.
- Test simultaneous booking requests.

## 8. Live match

- Persist event in PostgreSQL first.
- Publish event through Socket.IO only after commit (outbox pattern recommended).
- Include match ID, event ID, sequence number, event type, actor, player IDs, match clock, server timestamp.
- Clients reconcile by sequence number and refetch authoritative snapshot after gaps/reconnect.
- Referee commands require authorization and idempotency.
- Redis may support Socket.IO adapter and queues; it is not the source of truth.

## 9. Points and statistics

- Match event log is canonical for in-match events.
- Approved match result triggers one idempotent finalization use case.
- Finalization creates ledger entries and aggregate updates in a transaction.
- Corrections create reversal/adjustment entries, never destructive edits.
- Monthly ranking query uses approved matches within UTC boundaries derived from Asia/Aden calendar month.

## 10. Security

- Authentication uses phone-number/password credentials; contact verification is an abstraction with a development/test-only adapter until a production provider is approved and configured.
- Access tokens are HS256 JWTs with a 15-minute lifetime; refresh sessions have a 30-day absolute lifetime and rotate refresh tokens.
- Passwords use scrypt hashes; only SHA-256 hashes of refresh tokens and HMAC-SHA-256 hashes of verification codes are persisted.
- Mobile stores refresh credentials in Expo SecureStore; access tokens remain in memory.
- Session revocation is checked for protected requests; refresh-token reuse revokes the session.
- Server-side RBAC and resource ownership checks use roles loaded from persistence; registration assigns only `PLAYER`.
- Player profile reads and updates return only public profile fields; profile updates derive the target user from the authenticated actor and reject private/security fields.
- Profile statistics are not included until authoritative aggregate queries are implemented.
- Authentication and verification rate limits are currently process-local. A shared limiter is required before multi-instance production deployment.
- Password and verification secrets are not logged by the authentication implementation.
- Signed webhook verification if provider supports it.
- Audit log for role changes, match corrections, payment decisions, and administrative overrides.
- Secrets managed via environment/secret manager, never committed.

## 11. Testing

- Domain unit tests.
- Application use-case tests with repository ports.
- API integration tests against test PostgreSQL.
- Concurrency tests for bookings.
- Contract tests for API DTOs.
- Mobile component and navigation tests.
- E2E tests for core journeys.
- Socket reconnect/event ordering tests.
- Payment adapter tests using sandbox/mocks only until authorized.

## 12. Deployment

Dockerized local development; separate dev/staging/production environments.
Automated migrations with backup/rollback plan.
CI: lint, typecheck, unit, integration, build.
Do not deploy or consume paid services without explicit approval.
