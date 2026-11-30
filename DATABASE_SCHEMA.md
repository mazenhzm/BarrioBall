# Database Schema — Logical Model and P2 Foundation

The model below remains a logical future-state baseline and is not, by itself, evidence that every listed table has been implemented.

## P2 implementation scope

The P2 Prisma 7 schema covers users and profiles, global roles, teams and memberships, fields and supported formats, dated field slots, bookings, matches, match sides, and roster snapshots. It intentionally excludes age/date-of-birth/guardian-consent data and all payment, payout, and provider records while their legal and provider gates remain unresolved. It also does not implement later-phase challenges, authentication sessions, live events, statistics, awards, or notifications. The generated Prisma client uses the PostgreSQL driver adapter.

Approved invariants represented in the P2 schema and migration include a five-active-team-membership limit, at most one active booking per fixed slot, no overlapping active bookings per field, no editing reserved slots before their booking is released, and no duplicate player across a match's sides. The schema stores timestamps as UTC `timestamptz` values and uses status enums and restrictive foreign keys to preserve history.

The original sections below describe planned future areas; consult the Prisma schema and migrations for the exact implemented baseline. Prisma schema validation and client generation pass; PostgreSQL application of the migration is still pending a dedicated test database.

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
- `fields`: id, owner_user_id, name, address, latitude, longitude, status.
- `field_formats`: field_id, format.
- `field_pricing`: field_id, format, amount_minor, currency, effective_from.
- `field_schedules`: field_id, weekday, opens_at, closes_at, slot_duration_minutes.
- `field_closures`: field_id, starts_at, ends_at, reason.
- `field_slots`: id, field_id, starts_at, ends_at, price_snapshot, status, version.
- `bookings`: id, slot_id, booked_by, team_id nullable, match_id nullable, status, payment_method, created_at.
- `booking_events`: booking_id, event_type, actor_id, payload, created_at.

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
- Prevent overlapping slot reservations using DB-level constraint or fixed-slot uniqueness.
- Foreign keys preserve historical records; use archive/status rather than destructive cascades.
- Avoid storing calculated rankings as the only source of truth.
