# P2 — Domain model and database foundation

Translate approved business rules into domain entities/value objects and Prisma schema. Include migrations, indexes, foreign keys, audit fields, UTC timestamps, and status enums. Use SQL migrations for constraints Prisma cannot express. Do not create every future table speculatively; implement only core identity/team/field/slot/booking/match primitives needed for next phases. Add migration and repository integration tests. Acceptance: migrations apply on clean test database; constraints tested; no destructive migration.

## Output
Provide a concise implementation report and update `PROJECT_STATUS.md`, `CHANGELOG.md`, and relevant docs with verified facts only.
