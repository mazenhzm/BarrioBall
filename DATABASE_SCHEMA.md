# Database Schema — Logical Model and P2 Foundation

The model below remains a logical future-state baseline and is not, by itself, evidence that every listed table has been implemented.

## P2 implementation scope

The P2 Prisma 7 schema covers users and profiles, global roles, teams and memberships, fields and supported formats, dated field slots, bookings, matches, match sides, and roster snapshots. It intentionally excludes age/date-of-birth/guardian-consent data and all payment, payout, and provider records while their legal and provider gates remain unresolved. It also does not implement later-phase challenges, authentication sessions, live events, statistics, awards, or notifications. The generated Prisma client uses the PostgreSQL driver adapter.

Approved invariants represented in the P2 schema and migration include a five-active-team-membership limit, at most one active booking per fixed slot, no overlapping active bookings per field, no editing reserved slots before their booking is released, and no duplicate player across a match's sides. The schema stores timestamps as UTC `timestamptz` values and uses status enums and restrictive foreign keys to preserve history.

The original sections below describe planned future areas; consult the Prisma schema and migrations for the exact implemented baseline. Prisma schema validation and client generation pass; PostgreSQL application of the migration is still pending a dedicated test database.

## P6 fields and availability implementation

The P6 Prisma schema adds the global `FIELD_OWNER` role, field city/description, priced and activatable format rows, recurring weekly windows, UTC closures, and a unique `(field_id, format, starts_at)` field-slot key. A contact-verified user receives `FIELD_OWNER` when registering a field; new fields remain `PENDING` until a platform administrator verifies them. Public field discovery and availability return active fields only.

Weekly schedule `opens_at`/`closes_at` values are local wall-clock `TIME` values interpreted in `Asia/Aden` (weekday 0 is Sunday). Closures and generated slot timestamps use UTC `timestamptz`. Slot generation follows the approved 90-minute duration for every supported match format, omits any slot that crosses a closure or does not fit fully inside its schedule window, and persists the current YER minor-unit price as a slot snapshot. Existing generated slot prices are not rewritten when a field's listed price changes.

P6 added a migration and PostgreSQL integration test. Client generation and TypeScript checks are verifiable without a database; migration application and persistence behavior remain unverified until the dedicated `_test` PostgreSQL database is configured.

## P7 booking engine implementation

Bookings store the selected slot's price and currency snapshot and an optional requester-scoped idempotency key. New API reservations always start as `HELD`; the existing database trigger assigns the three-hour expiry. The P7 migration adds a unique `(booked_by_user_id, idempotency_key)` index and a `booking_events` table. A database trigger appends the initial status and each subsequent status transition, recording the authenticated actor where available and leaving system expirations unattributed.

The existing partial unique index and PostgreSQL overlap trigger protect active reservations. Team reservations require the active team captain. P7 does not add a cash payment method, payment intent, checkout, or provider integration; payment processing remains gated for P14.

The P7 migration and PostgreSQL integration/concurrency test are present. Their runtime behavior remains unverified until `TEST_DATABASE_URL` points to a dedicated database ending in `_test`.

## Identity
- `users`: id, phone/email, display_name, status, created_at.
- `user_roles`: user_id, role, scope_type, scope_id.
- `refresh_sessions`: user_id, token_hash, expires_at, revoked_at.
- `player_profiles`: user_id, avatar, city_id, preferred_position, public_bio.

## Teams
- `teams`: id, name, slug, logo, city_id, home_field_id, status, created_by.
- `team_memberships`: id, team_id, user_id, role, status, joined_at, left_at.
- `team_join_requests`: id, team_id, user_id, status, reviewed_by, reviewed_at.
- `team_invites`: id, team_id, invited_user_id, token_hash, expires_at, status.

## Fields and availability
- `fields`: id, owner_user_id, name, address, city, description, coordinates, status.
- `field_formats`: field_id, format, price_amount_minor, currency, is_active.
- `field_schedules`: id, field_id, weekday, opens_at, closes_at; wall-clock values use Asia/Aden.
- `field_closures`: id, field_id, UTC starts_at/ends_at, reason.
- `field_slots`: id, field_id, format, UTC starts_at/ends_at, price_amount_minor/currency snapshot, status, version.
- `bookings`: id, slot_id, booked_by_user_id, team_id nullable, status, hold_expires_at, price/currency snapshot, idempotency_key nullable, created_at.
- `booking_events`: id, booking_id, actor_user_id nullable, from_status nullable, to_status, created_at.

## Challenges and matches
- `challenges`: id, field_id, slot_id, creator_id, format, status, fill_deadline.
- `challenge_sides`: id, challenge_id, side_number, claim_mode, team_id nullable, status.
- `challenge_participants`: id, side_id, user_id, status, registered_at.
- `matches`: id, challenge_id nullable, booking_id, field_id, format, scheduled_at, status, referee_id.
- `match_sides`: id, match_id, side_number, team_id nullable, side_label.
- `match_rosters`: id, match_id, side_id, user_id, roster_type, represented_team_id nullable, status, shirt_number.
- Unique constraint: one participant per match across both sides.
- `match_lineups`: match_id, side_id, user_id, role (starter/substitute), position.

## Referee and statistics
- `match_events`: id, match_id, sequence, event_type, primary_player_id, secondary_player_id nullable, match_minute, created_by, created_at, correction_of nullable.
- `match_substitutions`: event_id, player_out_id, player_in_id.
- `match_results`: match_id, side_a_score, side_b_score, finalized_by, finalized_at, status.
- `player_match_stats`: match_id, user_id, goals, assists, yellow_cards, red_cards, minutes_played, points_awarded.
- `team_match_stats`: match_id, team_id nullable, wins, draws, losses, goals_for, goals_against.

## Points, rankings, awards
- `points_ledger`: id, owner_type, owner_id, points_delta, reason, source_match_id, idempotency_key, created_at.
- `team_seasonal_stats`: optional materialized aggregate.
- `player_seasonal_stats`: optional materialized aggregate.
- `monthly_awards`: id, award_type, period_start, period_end, winner_id, calculation_version, snapshot_json, status.

## Notifications and payments
- `notifications`: id, user_id, type, payload, read_at, created_at.
- `push_devices`: user_id, provider, token, last_seen_at.
- `payment_intents`: id, booking_id, amount_minor, currency, provider, status, expires_at.
- `payment_submissions`: id, payment_intent_id, external_reference, receipt_url, submitted_by, status.
- `payment_verifications`: id, submission_id, verifier_id nullable, source, decision, evidence_reference, created_at.
- `audit_logs`: id, actor_id, action, resource_type, resource_id, before_json, after_json, reason, created_at.

## Important constraints
- Unique active membership per user/team.
- Unique external payment reference per provider where present.
- Idempotency key unique within operation scope.
- Prevent overlapping slot reservations using the PostgreSQL trigger and partial unique active-slot index.
- Foreign keys preserve historical records; use archive/status rather than destructive cascades.
- Avoid storing calculated rankings as the only source of truth.
