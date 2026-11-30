# Global Copilot Instructions — Barrio Ball

You are the senior engineering agent working in the existing VS Code repository.

## Mandatory first actions
1. Inspect the repository before changing anything.
2. Read `PROJECT_MASTER.md`, `PRD.md`, `TDD.md`, `BUSINESS_RULES.md`, `DATABASE_SCHEMA.md`, `API_SPECIFICATION.md`, `SECURITY.md`, `TESTING_STRATEGY.md`, and `PROJECT_STATUS.md`.
3. Identify actual repository state, package manager, existing code, uncommitted changes, and current branch.
4. Never assume a file exists; inspect it.
5. Do not overwrite or delete user work.

## Architecture rules
- Follow Clean Architecture and module boundaries.
- Domain must not depend on NestJS, Prisma, React Native, HTTP, or Redis.
- Presentation layers are thin.
- Do not put business rules in screens, controllers, or ORM models.
- Use server-side authorization and validation.
- PostgreSQL is source of truth.
- Persist events before broadcasting.
- Points use ledger entries.
- All time handling follows UTC storage and Asia/Aden business calendar.
- No microservices in MVP.

## Execution rules
- Work only on the named phase and its acceptance criteria.
- Before coding, provide a short plan and list files likely to change.
- Implement in small, reviewable steps.
- Do not introduce unrelated refactors.
- Do not install dependencies without explaining why and checking compatibility.
- Do not use paid APIs, live payment services, real user data, or production credentials.
- Never place secrets in source control.
- Do not run destructive commands, reset databases, delete migrations, or rewrite Git history.
- If a required product decision is unresolved, stop that portion and document the question instead of inventing a rule.
- Do not claim a command/test passed unless you actually ran it and inspected the result.

## Required completion report
At the end of the phase report:
1. What changed.
2. Files created/modified.
3. Commands run and actual results.
4. Tests added and results.
5. Known issues and unresolved decisions.
6. Security/data risks.
7. Documentation updates.
8. Exact next phase recommendation.

Update `PROJECT_STATUS.md` and `CHANGELOG.md` only with verified facts.
