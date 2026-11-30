# P2 Final Verification Report

**Review date:** 2026-11-30  
**Status: NOT VERIFIED** — required PostgreSQL integration, migration, and concurrency evidence is unavailable. The repository CI command passed, but its PostgreSQL test was skipped; the Expo compatibility check also reports an outdated TypeScript version.

## Summary

- **P1:** Previously recorded complete in [PROJECT_STATUS.md](PROJECT_STATUS.md).
- **P2:** Core Prisma schema, domain entities, booking repository adapter, worker, and focused tests are present. P2 remains in progress; this review does not certify P2 complete.
- No dependencies, package manifests, lockfile, application source, or migrations were intentionally changed.
- The package lockfile SHA-256 was identical before and after `npm ci`.
- `npm ci` regenerated Prisma Client and `npm run ci` regenerated build outputs.

## Part A — Dependency audit

### Package versions and framework compatibility

- Root requirements: Node `>=22`, npm `>=10`.
- Runtime used: Node `v24.14.1`, npm `11.11.0`.
- Prisma CLI, `@prisma/client`, and `@prisma/adapter-pg` are all pinned to `7.10.1`. Prisma 7.10.1 and `@prisma/client` 7.10.1 accept Node `^20.19 || ^22.12 || >=24`; the runtime used satisfies this.
- Prisma 7.10.1’s [lockfile entry](package-lock.json) resolves `@prisma/config@7.10.1`, which pins `effect@3.20.0`.
- Mobile uses Expo `^58.1.0`, resolved to `58.1.0`, React `19.3.0`, and React Native `^0.88.1`. Expo’s `install --check` accepts the installed Expo dependencies except TypeScript: installed `5.9.3`, expected `~6.0.3`.

### `npm audit` findings

Command: `npm audit --json` against the existing lockfile. It exited 1 and reported **6 affected package entries: 3 high, 3 moderate, 0 critical**. These entries reduce to two underlying advisories.

#### GHSA-7589-6fvf-x4pw — Effect ReDoS advisory

| Affected package | Installed | Severity | Dependency path | Audit-reported affected range |
|---|---:|---|---|---|
| `effect` | `3.20.0` | High | `prisma@7.10.1` → `@prisma/config@7.10.1` → `effect@3.20.0` | `<=3.22.0` |
| `@prisma/config` | `7.10.1` | High | `prisma@7.10.1` → `@prisma/config@7.10.1` → `effect@3.20.0` | `>=6.13.0-dev.1` (transitive advisory range) |
| `prisma` | `7.10.1` | High | Direct API dev dependency → `@prisma/config@7.10.1` → `effect@3.20.0` | `>=6.13.0-dev.1` (transitive advisory range) |

`effect@3.22.1` is available and is beyond the advisory’s affected range. However, the current `@prisma/config@7.10.1` declares an **exact** dependency on `effect@3.20.0`. Registry metadata showed `7.10.1` is the latest Prisma 7 release available during this review; it still has that exact pin. npm reports `prisma@6.12.0` as its fix, which is a **major-version downgrade** from Prisma 7 and conflicts with the repository’s pinned Prisma 7 packages.

**Classification:** **No safe fix currently verified.** No dependency change is proposed. Do not force an `effect` override without proving Prisma CLI, generation, runtime, and integration compatibility. Prefer a Prisma 7 release that updates the exact transitive pin. Advisory: [GHSA-7589-6fvf-x4pw](https://github.com/advisories/GHSA-7589-6fvf-x4pw).

#### GHSA-g3hv-75wg-m249 — minimatch globparts amplification advisory

| Affected package | Installed | Severity | Dependency path | Audit-reported affected range |
|---|---:|---|---|---|
| `minimatch` | `10.2.6` | Moderate | `expo@58.1.0` → `@expo/fingerprint@0.22.0` → `minimatch@10.2.6` | `>=7.0.0 <11.0.1` |
| `@expo/fingerprint` | `0.22.0` | Moderate | `expo@58.1.0` → `@expo/fingerprint@0.22.0` → `minimatch@10.2.6` | `>=0.11.12-canary-20250303-4dba60e` (transitive advisory range) |
| `expo` | `58.1.0` | Moderate | Direct mobile dependency → `@expo/fingerprint@0.22.0` → `minimatch@10.2.6` | `>=53.0.0-canary-20241211-61c49bd` (transitive advisory range) |

`minimatch@11.0.1` is available and is the first version outside the audit-reported affected range. But `@expo/fingerprint@0.22.0` declares `minimatch: ^10.2.6`, which excludes 11.x. The registry reports `0.22.0` as the available fingerprint version and `58.1.0` as the latest Expo 58 release during this review. npm’s suggested `expo@52.0.49` fix is a **major-version downgrade** from Expo 58.

**Classification:** **No safe fix currently verified.** No dependency change is proposed. Wait for an Expo-compatible fingerprint release that permits a patched minimatch; do not override minimatch to 11.x without compatibility proof. Advisory: [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249).

### Compatibility remediation proposal (not applied)

`npx expo install --check` reports `typescript@5.9.3`, expected `~6.0.3`. Proposed exact manifest change, subject to approval:

- In root [package.json](package.json), change `devDependencies.typescript` from `^5.9.3` to `~6.0.3`.
- Regenerate the lockfile only after approval, then rerun Expo compatibility, typecheck, and full CI. This is a **major TypeScript upgrade** and may expose stricter or changed type checking; current typecheck/build passing on 5.9.3 does not prove compatibility on 6.0.3.

No `npm audit fix`, `npm audit fix --force`, framework downgrade, override, or lockfile modification was performed.

## Part B — Safe remediation decisions

| Finding | Classification | Proposed action | Compatibility risk / decision |
|---|---|---|---|
| Effect / Prisma advisory | **No safe fix currently verified** | No change until Prisma publishes a Prisma 7-compatible pin to patched Effect; do not change the Prisma family or add an override now. | Audit’s Prisma 6.12.0 suggestion is a major downgrade. An override to Effect 3.22.1 would violate the current exact pin and has not been tested. |
| minimatch / Expo advisory | **No safe fix currently verified** | Wait for a compatible `@expo/fingerprint`/Expo release declaring a patched minimatch range. | minimatch 11 is outside the current `^10.2.6` range; npm’s Expo 52 suggestion is a major downgrade. |
| Expo TypeScript compatibility | **Requires major upgrade** | After approval, set root TypeScript to `~6.0.3`, regenerate lock, and validate. | Expo’s compatibility checker requires it; project builds today on 5.9.3, but TypeScript 6 may surface compatibility/type errors. |

## Part C — Final P2 validation

### Commands and actual results

| Command | Result |
|---|---|
| `npm ci` | **PASS**, exit 0; installed 716 packages. Prisma Client generation ran in postinstall. Lockfile SHA-256 unchanged. npm reported the same six vulnerability entries. |
| `npm run db:generate --workspace @barrioball/api` | **PASS**, generated Prisma Client 7.10.1. |
| `npm run ci` | **PASS**, exit 0: formatting, architecture lint, typecheck, and builds passed. Test output: 14 total, 13 passed, 0 failed, **1 PostgreSQL test skipped** because `TEST_DATABASE_URL` was unset. Android Expo export completed. |
| `npx expo install --check` | **FAIL**, exit 1: TypeScript `5.9.3` does not match Expo’s expected `~6.0.3`. No packages were changed. |
| `npm run db:test` | **BLOCKED**, exit 1 before connecting or applying migrations: required `TEST_DATABASE_URL` was unset. The test runner requires a dedicated database name ending in `_test`. |
| `npm audit --json` | **FAIL by audit status**, exit 1 due to the six vulnerability entries described above. |
| `npm ls --all effect minimatch @prisma/config prisma @expo/fingerprint expo` | Confirmed installed versions and dependency paths listed above. |

### P2 validation checklist

| Check | Evidence / result |
|---|---|
| Clean installation | **Verified:** `npm ci` passed against the existing lockfile. |
| Prisma Client generation | **Verified:** postinstall and explicit generation both passed on Prisma 7.10.1. |
| TypeScript compilation | **Verified for current lock:** all workspace typechecks passed in CI. Does not resolve the Expo TypeScript compatibility warning. |
| Domain tests | **Verified:** 13 passed. Unit tests cover booking expiry/reservation predicates, NO_SHOW slot lifetime, lifecycle transitions, roster rules, and match start locking behavior. |
| PostgreSQL integration tests | **Not verified:** the single database integration test was skipped; `npm run db:test` refused to run without `TEST_DATABASE_URL`. |
| Migrations applied to test databases | **None.** No test database URL was provided, so no migration was applied to a test database. |
| Migration behavior | **Not verified against PostgreSQL.** Source includes core-domain and match/booking-consistency migrations; neither was exercised in this run. |
| Booking expiration | Domain expiry predicate passed. The API has an expiration worker and SQL update, and the database integration test contains coverage for it; runtime/database behavior remains **unverified** because that test did not run. |
| Concurrent booking protection | Migration and integration-test code contain overlap protection and concurrent overlapping-booking attempts. The database race test was **not run**; concurrency protection is **unverified**. |
| Roster constraints and locking | Domain tests passed. PostgreSQL constraint/race/lock cases in the integration test were **not run**; persisted enforcement is **unverified**. |
| Match/Booking consistency | Migration contains a confirmed-booking-before-LIVE trigger. Its PostgreSQL behavior is **unverified**. |
| NO_SHOW lifecycle | Domain test confirms reservation through slot end; PostgreSQL status propagation and release behavior in the integration test were **not run**. |
| Documentation consistency | **Not complete:** [P2.6_DECISION_CONFLICT_REPORT.md](P2.6_DECISION_CONFLICT_REPORT.md) records unresolved source-document conflicts (including cash-at-field text and currency default ambiguity). This P2.7 review did not edit product decision documents. |

## Files changed or generated

- Created this requested report: `P2_FINAL_VERIFICATION_REPORT.md`.
- `npm ci` refreshed `node_modules` and ran Prisma Client generation; explicit generation ran again.
- CI generated/refreshed build output under API, admin, mobile, and contracts `dist` directories.
- No application source, package manifest, migration, or `package-lock.json` was intentionally edited. The package lock hash was verified unchanged.
- The workspace lacks usable Git metadata, so a Git diff-based exact changed-file inventory could not be produced.

## Remaining blockers and unverified behavior

1. Provide a dedicated PostgreSQL `TEST_DATABASE_URL` ending in `_test`, then run `npm run db:test` and verify migration deployment, database constraints, expiration, roster locks, Match/Booking, NO_SHOW, and concurrency behavior.
2. Resolve the Expo SDK TypeScript compatibility warning after approval; rerun compatibility and CI on the approved version.
3. Keep the two dependency advisories open until a compatible Prisma/Expo dependency update is available and validated. Do not apply npm’s major downgrade suggestions.
4. Reconcile the payment/currency documentation conflicts identified in P2.6 only after the relevant owner decisions.

## Final readiness assessment

**NOT VERIFIED — insufficient evidence.** Clean install, Prisma generation, domain tests, typechecks, and builds passed. P2 is not certified complete: PostgreSQL integration/migration/concurrency checks remain unverified, Expo reports a TypeScript compatibility mismatch, and documentation conflicts remain unresolved.

**Stop point:** P2.7 report complete. No dependency or payment-code changes were made.
