# Project Status

Last updated: 2026-11-30
Current phase: P7 — Atomic booking engine implementation complete; PostgreSQL verification pending.
Overall status: P7 API implementation, unit tests, and workspace CI are verified. P7 migration and PostgreSQL persistence/concurrency checks remain unverified because no dedicated `_test` database is configured; P2-P6 PostgreSQL verification also remains pending.

## Completed

- Initial product description captured.
- Proposed architecture and module boundaries documented.
- Core business invariants identified.
- Payment verification risk identified.
- Product decision register created at `docs/PRODUCT_DECISIONS.md`; baseline proposals and unresolved blockers are distinguished.
- MVP release-gate sequence recorded from `PRD.md`; no new release commitment or product approval was made.
- npm workspace and minimal Expo/NestJS/admin/contracts placeholders created; owner deferred admin framework selection until admin UI implementation.
- Clean `npm ci` completed; `npm run ci` passed formatting, architecture checks, 2 tests, workspace typechecks, and builds.
- Expo dependency compatibility check passed; Android bundle export completed.
- API smoke test returned HTTP 200 from `/health`.
- P2 core Prisma schema, domain entities, booking repository adapter, and focused unit/integration tests implemented for approved identity, team, field, booking, and match foundations. No age/guardian or payment/payout/provider schema was added.
- Prisma 7.10.1 schema formatting, validation, client generation, and the full `npm run ci` pipeline passed. PostgreSQL integration tests were skipped because `TEST_DATABASE_URL` was not configured; the migration has not yet been applied to PostgreSQL.
- P3 phone/password authentication, development/test contact-verification adapter, refresh-token lifecycle, guards, RBAC/resource ownership policies, and mobile SecureStore integration implemented. No real messaging provider is configured.
- P3 API/mobile workspace typechecks and `npm run ci` passed. The suite reported 15 passed, 0 failed, and 2 skipped PostgreSQL tests; the new authentication PostgreSQL test was added but not executed.
- P3 memory-repository tests cover registration/verification/login, password and token hashing, role-injection rejection, access-token expiry, refresh replay/logout revocation, resource ownership, and rate-window behavior.
- P4 profile API supports authenticated own-profile reads/updates and public profile reads; updates are limited to display name, avatar URL, city, preferred position, and public bio.
- P4 profile validation, user-scoped writes, and public DTO privacy boundaries are covered by in-memory tests. The existing Prisma profile table is reused; no P4 migration was added.
- P4 mobile own-profile editor/login and public-profile route were implemented with Arabic RTL layout. Statistics, achievements, and levels are omitted because no authoritative aggregate source is implemented.
- P4 `npm run ci` passed: 17 tests passed, 0 failed, and 3 PostgreSQL tests skipped. API/mobile typechecks and Android export passed; profile PostgreSQL persistence was not run.
- P5 team domain, repository port, transactional Prisma repository, API endpoints, and team-join-request migration implemented. Creation, public pages, join/decision flows, membership status changes, vice-captain management, captain transfer/succession, leaving, and archiving are supported.
- P5 mobile team browsing and management screen is available at `/teams` with Arabic RTL text. Public member DTOs contain active member IDs, display names, and roles; private account/security fields are excluded.
- P5 `npm run ci` passed: 20 tests passed, 0 failed, and 6 PostgreSQL tests skipped. Formatting, architecture checks, API/mobile typechecks, and Android export passed. The P5 migration and PostgreSQL concurrency tests were not run because `TEST_DATABASE_URL` is unset.
- P6 field APIs implement contact-verified owner onboarding, `FIELD_OWNER` access, an admin review queue/status verification, profiles, supported formats and YER pricing, weekly schedules, closures, and availability queries. New fields start `PENDING`; public field discovery/availability requires `ACTIVE`.
- P6 slot generation interprets recurring windows in `Asia/Aden`, stores slot/closure instants in UTC, uses the approved 90-minute duration, skips closures and incomplete windows, and preserves each generated slot's YER price snapshot when listed pricing changes. No online payment workflow was added.
- P6 unit tests cover timezone conversion, schedule duration, closure filtering, price snapshots, validation, and role metadata. Final `npm run ci` passed: 25 tests passed, 0 failed, and 7 PostgreSQL integration tests skipped. The new field migration and DB integration test remain unverified because `TEST_DATABASE_URL` is unset.
- P7 booking APIs create three-hour HELD reservations from server-validated open slots, snapshot slot price/currency, enforce requester idempotency, and provide confirmation, cancellation, booking access, and status history. Team reservations require the active captain; only finance reviewers/platform admins can confirm after independent payment verification.
- P7 adds a booking-history trigger and retains database unique-slot/overlap protections. The PostgreSQL migration and simultaneous-booking/expired-hold integration test are present but were not executed because `TEST_DATABASE_URL` is unset.
- P7 follows the electronic-payment-only product rule; cash-at-field is excluded. Payment intents, checkout/provider integration, and refund processing remain outside P7 and gated for P14.
- P7 `npm run ci` passed: 27 tests passed, 0 failed, and 8 PostgreSQL integration tests skipped. Formatting, architecture checks, typechecks, and workspace builds passed.

## Pending owner decisions

- Complete legal review and define minors' safeguards, guardian consent, and related data handling.
- Obtain official Jaib payment-processing fee and contract/API materials (currently unavailable) and complete legal review; MVP scope, Jaib selection, automatic platform-to-field settlement at actual match start, free transfers, platform absorption of processing fees, and fixed YER 100 commission per booking are approved.
- Admin framework selection is deferred until the administration UI phase and does not block P2 domain/database decisions.
- Approve and configure a production contact-verification provider before production authentication; the current adapter is development/test-only.

The six MVP match formats, goalkeeper counting, roster limits, substitution rules, one-period structure, elapsed event clock, 90-minute duration for all six formats, and roster lock at match start are approved; other product decisions remain unresolved. npm is a workspace tooling decision only. See `docs/PRODUCT_DECISIONS.md` for statuses and implementation gates.

## Known issues and risks

- `npm audit` reports a high-severity advisory in `effect@3.20.0`, pinned by Prisma 7.10.1's config dependency, and 3 moderate `minimatch` advisories through `@expo/fingerprint` and Expo. The suggested forced fixes downgrade Prisma/Expo; neither downgrade was applied. Reassess when compatible upstream fixes are available.
- P2-P7 migrations and PostgreSQL repository/integration/concurrency behavior remain unverified until a dedicated PostgreSQL database ending in `_test` is available.
- Authentication rate limiting is process-local; use a shared limiter before multi-instance production deployment.

## Phase tracking

- [ ] P0 Product decisions and repository bootstrap
- [x] P1 Architecture and workspace foundation
- [ ] P2 Domain model and database (in progress; PostgreSQL migration verification pending)
- [ ] P3 Authentication and authorization (implementation/CI complete; PostgreSQL verification pending)
- [ ] P4 Player profiles (implementation/CI complete; PostgreSQL verification pending)
- [ ] P5 Teams and membership (implementation/CI complete; PostgreSQL migration and concurrency verification pending)
- [x] P6 Fields and availability (API/CI complete; PostgreSQL migration and integration verification pending)
- [x] P7 Booking engine (API/CI complete; PostgreSQL migration and concurrency verification pending)
- [ ] P8 Challenges and open challenges
- [ ] P9 Matches and rosters
- [ ] P10 Referee operations and live match
- [ ] P11 Statistics, points, rankings, awards
- [ ] P12 Notifications
- [ ] P13 Admin dashboard
- [ ] P14 Payments (approved electronic-only scope; implementation blocked pending provider/legal readiness)
- [ ] P15 QA, security, deployment readiness

## Change log

- 2026-11-30: Implemented P7 atomic booking endpoints, requester-scoped idempotency, captain-only team reservations, server-side price snapshots, three-hour payment holds, reviewer-gated confirmation, cancellation, access-controlled history, and database status auditing. `npm run ci` passed (27 tests passed, 8 PostgreSQL tests skipped); migration and concurrency behavior remain unverified without `TEST_DATABASE_URL`. P7 excludes cash-at-field and payment processing.
- 2026-11-30: P6 field onboarding, owner permissions, field profiles/prices, weekly schedules, closures, and on-demand UTC slot generation/availability implemented. `npm run ci` passed (25 tests passed, 7 PostgreSQL tests skipped); migration/persistence verification remains pending without `TEST_DATABASE_URL`. Online payments were not implemented.
- 2026-11-30: Initial documentation baseline created.
- 2026-11-30: P0 product-decision register and proposed MVP release-gate sequence documented; owner approvals remain pending and no application features were implemented.
- 2026-11-30: P1 npm workspace and architecture skeleton completed; clean install, CI checks/builds, Expo compatibility check, and API health smoke test passed.
- 2026-11-30: Owner approved 5-, 6-, 7-, 8-, 9-, and 11-a-side as MVP match formats; roster capacity remains unresolved.
- 2026-11-30: Owner approved that the announced player count includes the goalkeeper for every approved format; roster and substitute limits remain unresolved.
- 2026-11-30: Owner approved up to 3 substitutes per side for 5-a-side (5 on-field players including the goalkeeper; roster limit 8).
- 2026-11-30: Owner approved up to 4 substitutes per side for 6-a-side (6 on-field players including the goalkeeper; roster limit 10).
- 2026-11-30: Owner approved up to 3 substitutes per side for 7-a-side (7 on-field players including the goalkeeper; roster limit 10).
- 2026-11-30: Owner approved up to 2 substitutes per side for 8-a-side (8 on-field players including the goalkeeper; roster limit 10).
- 2026-11-30: Owner approved up to 3 substitutes per side for 9-a-side (9 on-field players including the goalkeeper; roster limit 12).
- 2026-11-30: Owner approved up to 4 substitutes per side for 11-a-side (11 on-field players including the goalkeeper; roster limit 15).
- 2026-11-30: Owner approved that substituted players may re-enter in all approved formats; maximum substitution events remain unresolved.
- 2026-11-30: Owner approved unlimited substitution events per side/match in all approved formats; rostered substitute counts remain capped by the approved format limits.
- 2026-11-30: Owner approved total scheduled elapsed duration, including any break; exact values remain unresolved.
- 2026-11-30: Owner approved event time as elapsed from match start, including any break.
- 2026-11-30: Owner approved one continuous match period with no scheduled inter-period break for all formats; per-format total durations remain unresolved.
- 2026-11-30: Owner approved a total scheduled duration of 90 minutes for 5-a-side; other format durations remain unresolved.
- 2026-11-30: Owner approved a total scheduled duration of 90 minutes for 6-a-side; other format durations remain unresolved.
- 2026-11-30: Owner approved a total scheduled duration of 90 minutes for 7-a-side; other format durations remain unresolved.
- 2026-11-30: Owner approved a total scheduled duration of 90 minutes for 8-a-side; other format durations remain unresolved.
- 2026-11-30: Owner approved a total scheduled duration of 90 minutes for 9-a-side; 11-a-side duration remains unresolved.
- 2026-11-30: Owner approved a total scheduled duration of 90 minutes for 11-a-side; all six MVP formats now have approved durations.
- 2026-11-30: Owner approved locking match rosters at match start; emergency post-lock changes require an authorized, audited override.
- 2026-11-30: Owner approved allowing booking cancellation up to 24 hours before the reserved slot starts; refund, grace-period, and no-show policies remain unresolved.
- 2026-11-30: Owner approved a full refund for customer cancellations made within the permitted booking cancellation window; grace-period and no-show policies remain unresolved.
- 2026-11-30: Owner approved a zero-minute booking grace period; no-show determination and consequences remain unresolved.
- 2026-11-30: Owner approved the field owner/manager as the party recording booking no-shows; verification requirements and consequences remain unresolved.
- 2026-11-30: Owner approved the field owner/manager's direct confirmation of nonattendance as sufficient to record a no-show; booking-state/slot handling and financial consequences remain unresolved.
- 2026-11-30: Owner approved no refund for prepaid bookings recorded as no-show; booking status and slot handling after no-show remain unresolved.
- 2026-11-30: Owner approved keeping the slot reserved until its scheduled end after a booking is recorded as no-show.
- 2026-11-30: Owner approved immediately reserving a slot when an open challenge is published, linked to its fill deadline; the unfilled-deadline outcome remains unresolved.
- 2026-11-30: Owner approved automatically expiring an unfilled open challenge at its fill deadline and immediately releasing its reserved slot.
- 2026-11-30: Owner approved format-specific minimum individual-side rosters of 5+1, 6+1, 7+2, 8+2, 9+3, and 11+4 (on-field players + substitutes respectively).
- 2026-11-30: Owner approved individual-side maximums equal to the match roster caps: 8, 10, 10, 10, 12, and 15 for 5-, 6-, 7-, 8-, 9-, and 11-a-side respectively.
- 2026-11-30: Owner approved automatically completing an individual side as soon as its minimum participant count is reached, without organizer/admin approval.
- 2026-11-30: Owner approved persistent individual-side identities across matches with team-level result/point aggregation; identity ownership, lifetime, reuse, and archival remain unresolved.
- 2026-11-30: Owner approved platform administrators as managers of persistent individual-side identities; lifetime, reuse, and archival remain unresolved.
- 2026-11-30: Owner approved ending individual-side identity activity at the end of a season/period; the exact boundary and post-season history/reuse rules remain unresolved.
- 2026-11-30: Owner approved calendar-year activity for individual-side identities, using the Asia/Aden business timezone; post-season history and reuse remain unresolved.
- 2026-11-30: Owner approved creating a new individual-side identity record each calendar year and retaining prior-year identities as historical records without reuse.
- 2026-11-30: Owner approved a maximum of five active team memberships per player.
- P5: Owner confirmed archiving preserves existing active memberships and their usage of the five-team limit.
- 2026-11-30: Owner approved vice-captain permissions for join requests, member removal/suspension, team booking/challenges, and team profile/roster management; appointing another vice-captain and all unlisted actions are prohibited.
- 2026-11-30: Owner approved team points: win +10, draw +5, loss 0.
- 2026-11-30: Owner approved player match-result points: win +4, draw +2, loss 0; Player of the Match bonus remains proposed and unapproved.
- 2026-11-30: Owner approved a +2 additional-point bonus for Player of the Match; eligibility for a losing-side winner remains undecided.
- 2026-11-30: Owner approved that a Player of the Match on the losing side does not receive the +2 bonus.
- 2026-11-30: Owner approved team performance order: monthly points, goal difference, wins, then goals for, with higher values first; exact ties remain unresolved.
- 2026-11-30: Owner approved sharing the same team-performance rank for exact ties, with following ranks skipped by the number of tied teams.
- 2026-11-30: Owner approved selecting Team of the Month using monthly points, goal difference, wins, then goals for, higher values first.
- 2026-11-30: Owner approved selecting Player of the Month by the highest player-point total from approved matches in the Asia/Aden calendar month.
- 2026-11-30: Owner approved Top Scorer by the highest number of credited goals in approved matches in the Asia/Aden calendar month.
- 2026-11-30: Owner approved shared Player of the Month/Top Scorer awards for tied players and a decisive match for a two-team Team of the Month tie; decisive-match rules and 3+ team ties remain unresolved.
- 2026-11-30: Owner approved the platform administrator selecting a supported MVP format for a Team of the Month decisive match; match accounting and 3+ team ties remain unresolved.
- 2026-11-30: Owner approved counting the Team of the Month decisive match as a regular match for points and all statistics in the period played; draw resolution and 3+ team ties remain unresolved.
- 2026-11-30: Owner approved a penalty shootout after a drawn decisive match to determine the Team of the Month award winner; shootout accounting and 3+ team ties remain unresolved.
- 2026-11-30: Owner approved a decisive-match shootout winner becoming the official winner and the match changing from draw to win/loss for approved point awards; shootout goal-stat treatment remains unresolved.
- 2026-11-30: Owner approved counting shootout goals in ordinary team/player goal statistics, goal difference, goals for, and Top Scorer totals.
- 2026-11-30: Owner approved using knockout decisive matches for ties among three or more teams for Team of the Month; pairing/byes and knockout-stage draw handling remain unresolved.
- 2026-11-30: Owner approved the three-team Team of the Month tie sequence: two teams play first, the winner advances to the final, the loser plays the third team, and that match's winner advances to the final; 4+ team brackets remain unresolved.
- 2026-11-30: Owner approved successive knockout rounds for four or more teams tied for Team of the Month, with winners advancing until the final; bye assignment for odd counts remains unresolved.
- 2026-11-30: Owner approved round-robin groups with no byes for odd counts greater than three, while even counts use knockout rounds; group ranking and remaining-tie handling remain unresolved.
- 2026-11-30: Owner approved ranking odd-count Team of the Month groups by group points, goal difference, wins, then goals for, highest first; exact ties remain unresolved.
- 2026-11-30: Owner approved awarding Team of the Month to all teams tied at the top after odd-count group ranking criteria.
- 2026-11-30: Owner approved that a player may self-register as a referee and hold both roles; role activation/review and match assignment remain unresolved.
- 2026-11-30: Owner approved immediate referee-role activation on player self-registration without review or qualification checks.
- 2026-11-30: Owner approved registered referees selecting/accepting available matches themselves; acceptance assigns them to that match.
- 2026-11-30: Owner approved referee compensation of YER 500 per match; payer and settlement method/timing remain unresolved.
- 2026-11-30: Owner approved the platform as payer of the YER 500 per match referee compensation; settlement method/timing remain unresolved.
- 2026-11-30: Owner approved daily transfers of referee compensation to the referee's account; account type/transfer method and cancellation/dispute effects remain unresolved.
- 2026-11-30: Owner approved daily referee payouts to an electronic wallet/payment account; provider selection and cancellation/dispute effects remain unresolved.
- 2026-11-30: Owner approved allowing referees to cancel accepted assignments up to 24 hours before match start; late cancellation, replacement, and compensation effects remain unresolved.
- 2026-11-30: Owner approved allowing a platform administrator to cancel and reassign a referee after the 24-hour cutoff in an emergency, with an audit record; compensation eligibility remains unresolved.
- 2026-11-30: Owner approved paying YER 500 only to the referee who actually officiates; canceled/replaced or absent referees are not paid.
- 2026-11-30: Owner approved allowing either participating team's captain to open a dispute after the match; filing deadline and adjudication/outcomes remain unresolved.
- 2026-11-30: Owner approved a 24-hour-after-match-end dispute filing window for participating team captains; adjudication and outcomes remain unresolved.
- 2026-11-30: Owner approved platform administrators as the decision-maker for referee/match disputes; permitted outcomes and correction workflow remain unresolved.
- 2026-11-30: Owner canceled the match/referee dispute-submission feature; prior approvals for captain reports, a 24-hour window, and admin adjudication are superseded. The dispute endpoint, `disputed` match status, and admin workflow are out of MVP scope.
- 2026-11-30: Owner approved that all ages may register and play; applicable guardian-consent, safeguarding, and age-related data requirements remain subject to legal review.
- 2026-11-30: Owner approved including online payments in MVP alongside cash; provider, settlement, fees, and legal/commercial readiness remain unresolved.
- 2026-11-30: Owner approved Jaib as the online payment provider; settlement, fees, provider contract/API availability, and legal/commercial readiness remain unresolved.
- 2026-11-30: Owner approved the platform receiving booking payments, deducting commission, and transferring net proceeds to the field account; provider fees, timing, and legal/provider readiness remain unresolved.
- 2026-11-30: Owner approved a fixed commission of YER 100 per booking; provider fees, settlement timing, and legal/provider readiness remain unresolved.
- 2026-11-30: Owner confirmed transfers to the field are free; payment-processing fees and who bears them, settlement timing, and legal/provider readiness remain unresolved.
- 2026-11-30: Owner decided the platform bears any payment-processing fees; actual fees, settlement timing, and legal/provider readiness remain unresolved.
- 2026-11-30: Owner approved settling net field proceeds when the referee records the match as started; actual processing fees and legal/provider readiness remain unresolved.
- 2026-11-30: Owner approved automatic transfer of net field proceeds when the referee records the match as started; actual processing fees and legal/provider readiness remain unresolved.
- 2026-11-30: Owner confirmed the official Jaib payment-processing fee schedule is currently unavailable; online-payment implementation remains blocked pending the official schedule and provider/legal readiness.
- 2026-11-30: Owner confirmed Jaib contract/API materials are currently unavailable; online-payment implementation remains blocked pending official provider materials and legal readiness.
- 2026-11-30: Owner confirmed legal review for minors has not been completed and agreed to keep the safeguards/data-handling gate blocked; all-age product eligibility remains a separate approved scope decision.
- 2026-11-30: P2 implementation began with the approved core domain/database foundation; unresolved age/guardian and payment/provider records remain excluded.
- 2026-11-30: Prisma schema formatting, validation, client generation, and full CI passed after moving to Prisma 7; PostgreSQL integration tests were skipped and migration acceptance remains pending.
- 2026-11-30: P3 phone/password authentication and development/test-only contact verification implemented; production provider and PostgreSQL verification remain pending.
- 2026-11-30: P4 public player profiles and owner-only profile updates implemented using existing profile schema; sensitive account fields and unsourced statistics are excluded.
- 2026-11-30: P4 API/mobile checks and `npm run ci` passed (17 tests passed, 0 failed); 3 PostgreSQL integration tests skipped because `TEST_DATABASE_URL` is unset.
