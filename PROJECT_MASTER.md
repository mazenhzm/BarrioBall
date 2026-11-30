# PROJECT MASTER — Barrio Ball
Version: 1.0
Status: Baseline proposal — decisions requiring owner approval are listed below.

## 1. Vision
Barrio Ball is a local small-sided football platform that connects players, teams, field owners, referees, and platform administrators. It supports daily match discovery and booking, not league scheduling.

## 2. Launch scope
- Launch city: Sana'a, Yemen.
- Approved MVP match formats: 5, 6, 7, 8, 9, and 11-a-side (owner approval: 2026-11-30).
- The announced player count for each format includes the goalkeeper (owner approval: 2026-11-30).
- For 5-a-side, each side may list up to 3 substitutes in addition to its 5 on-field players (maximum match roster: 8 per side; owner approval: 2026-11-30).
- For 6-a-side, each side may list up to 4 substitutes in addition to its 6 on-field players (maximum match roster: 10 per side; owner approval: 2026-11-30).
- For 7-a-side, each side may list up to 3 substitutes in addition to its 7 on-field players (maximum match roster: 10 per side; owner approval: 2026-11-30).
- For 8-a-side, each side may list up to 2 substitutes in addition to its 8 on-field players (maximum match roster: 10 per side; owner approval: 2026-11-30).
- For 9-a-side, each side may list up to 3 substitutes in addition to its 9 on-field players (maximum match roster: 12 per side; owner approval: 2026-11-30).
- For 11-a-side, each side may list up to 4 substitutes in addition to its 11 on-field players (maximum match roster: 15 per side; owner approval: 2026-11-30).
- A substituted player may re-enter in all approved match formats (owner approval: 2026-11-30).
- Match duration means total scheduled elapsed time; matches use one continuous period with no scheduled inter-period break (owner approval: 2026-11-30).
- All six MVP formats (5-, 6-, 7-, 8-, 9-, and 11-a-side) have a total scheduled match duration of 90 minutes (owner approval: 2026-11-30).
- Match event time uses elapsed time from match start and continues during breaks (owner approval: 2026-11-30).
- All ages may register and play (owner approval: 2026-11-30); age-specific safeguarding and guardian-consent requirements must be legally reviewed before launch.
- Instant booking where slot availability and booking rules permit.
- Cash at venue is supported.
- Open challenges can be team-v-team or team-v-individual-players.
- Referee records live events and match statistics.
- No social feed, public video feed, or league-management product in MVP.

## 3. Platforms and architecture
- Mobile: React Native, Expo, TypeScript, Expo Router.
- API: NestJS, TypeScript, REST + Socket.IO.
- Database: PostgreSQL.
- ORM: Prisma (database constraints and raw SQL migrations are permitted when required).
- Background jobs/cache: Redis + BullMQ only where justified.
- Admin: web application; framework choice deferred until admin UI implementation.
- Monorepo with shared contracts/types where safe.
- Architecture: modular monolith; Clean Architecture within business modules.

## 4. Core actors
- Player
- Team Captain
- Team Vice-Captain
- Field Owner / Field Manager
- Referee
- Platform Admin
- Finance/Payment Reviewer
A user may hold multiple roles, but permissions must be explicit and server-enforced.

## 5. Core bounded modules
Identity & Access, Player Profiles, Teams & Memberships, Fields, Availability & Slots, Bookings, Challenges, Matches & Rosters, Referee Operations, Match Events & Live Score, Statistics, Points & Rankings, Monthly Awards, Notifications, Payments, Admin & Audit.

## 6. Critical invariants
1. A slot cannot have overlapping active bookings.
2. Booking confirmation and slot reservation must be atomic.
3. A player cannot appear for both sides of the same match.
4. A player can belong to at most five active teams (owner approval: 2026-11-30).
5. A match roster is a match-specific snapshot, remains editable until match start, and locks at match start; emergency changes afterward require an authorized, audited override.
6. Only an assigned, authorized referee can record live events.
7. Every score/statistics change originates from a persisted match event.
8. Points are ledger-based and idempotent; no direct client-side balance mutation.
9. Monthly award calculations use the selected calendar month and approved matches only.
10. Payment is not marked verified based only on a screenshot, user-entered reference, or OTP.
11. All privileged actions are authorized on the server and audited.
12. All timestamps are stored in UTC; display and business schedules use `Asia/Aden`.

## 7. Initial points policy
Teams: win +10, draw +5, loss +0 (owner approval: 2026-11-30).
Players: win +4, draw +2, loss +0 (owner approval: 2026-11-30).
Player of the Match: +2 additional points (owner approval: 2026-11-30).
A losing-side Player of the Match does not receive the bonus (owner approval: 2026-11-30).

## 8. Ranking policy
- Lifetime team points and lifetime player points are separate leaderboards.
- Team performance table includes wins, draws, losses, goals for, goals against, goal difference, and last five approved matches.
- Team performance table order (owner approval: 2026-11-30): monthly points, goal difference, wins, goals for; higher values first. Teams tied across all four criteria share a rank, and following ranks skip by the number of tied teams.
- Monthly awards: Team of the Month, Player of the Month, Top Scorer of the Month.
- Team of the Month uses the monthly team standings order: points, goal difference, wins, goals for (higher first; owner approval: 2026-11-30). Player of the Month goes to the player with the highest monthly player-point total, and Top Scorer to the player with the most credited goals in approved matches in the Asia/Aden calendar month (owner approval: 2026-11-30). Tied players share player awards; two-team ties use one decisive match. For three teams, two play first; the winner advances to the final, the loser plays the third team, and that match's winner advances to the final. For four or more, even numbers use successive knockout rounds; odd numbers greater than three use a round-robin group in which every team plays every other team with no byes. Group results use group points, goal difference, wins, goals for (highest first), and all teams tied at the top receive the award (owner approval: 2026-11-30). The platform administrator selects each match's approved format. Matches count as regular for points and statistics in their played period; a penalty shootout after a draw changes the official outcome to win/loss, applies the approved win/loss points, and counts shootout goals in ordinary goals, goal difference, goals for, and Top Scorer totals.
- Monthly statistics reset by period, not by deleting or resetting lifetime history.

## 9. Payment decision
MVP requires electronic payment only; cash at the field is not accepted (owner decision: 2026-11-30). Jaib is the selected provider; the platform receives booking payments, deducts a fixed commission of YER 100 per booking, and automatically transfers the remainder to the field's account when the referee records the match as started (owner approval: 2026-11-30). Transfers to the field are free, and the platform bears any payment-processing fees (owner approval: 2026-11-30). Online payments use a provider-neutral abstraction. The official payment-processing fee schedule and Jaib contract/API materials are currently unavailable; legal/commercial readiness must be confirmed before implementation.
Preferred flow: create payment intent on server -> collect transaction reference and optional receipt -> verify through an officially supported provider API/contract if available -> otherwise manual finance review -> mark paid only after evidence is independently reconciled -> deduct the approved YER 100 commission per booking and automatically transfer net proceeds to the field account when the referee records the match as started.
Do not send a WhatsApp OTP as proof of payment. OTP proves phone possession, not receipt of funds.
Do not store wallet credentials or secrets in mobile app.
Confirm legal/regulatory status and obtain provider agreement before collecting funds.

## 10. Product decisions requiring explicit approval
- Referee compensation and late-cancellation rules are approved; the platform pays YER 500 per match by daily electronic-wallet/payment-account transfer only to the referee who officiates. Standard cancellation is permitted up to 24 hours before match start; an administrator may cancel and replace after the cutoff in emergencies.
- Guardian consent and age-based controls for minors.
- Obtain official Jaib payment-processing fee and contract/API materials (currently unavailable) and complete regulatory approval; Jaib selection, platform-to-field settlement flow, fee-free transfers, platform absorption of processing fees, automatic settlement at actual match start, and YER 100 commission per booking are approved.

## 11. Non-goals for MVP
Leagues, tournaments, social feed, user-generated video hosting, in-app wallet balances, peer-to-peer transfers, automated prize payouts, multi-city operations, and microservices.

## 12. Definition of Done
A feature is done only when requirements, authorization, validation, error states, automated tests, migration safety, observability, documentation, and acceptance criteria are satisfied.
