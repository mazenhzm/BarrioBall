-- CreateEnum
CREATE TYPE "AccountStatus" AS ENUM ('ACTIVE', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "UserRoleType" AS ENUM ('PLAYER', 'REFEREE', 'PLATFORM_ADMIN', 'FINANCE_REVIEWER');

-- CreateEnum
CREATE TYPE "TeamStatus" AS ENUM ('ACTIVE', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "TeamMembershipRole" AS ENUM ('CAPTAIN', 'VICE_CAPTAIN', 'MEMBER');

-- CreateEnum
CREATE TYPE "TeamMembershipStatus" AS ENUM ('ACTIVE', 'SUSPENDED', 'LEFT', 'REMOVED');

-- CreateEnum
CREATE TYPE "FieldStatus" AS ENUM ('PENDING', 'ACTIVE', 'SUSPENDED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "MatchFormat" AS ENUM ('FIVE_A_SIDE', 'SIX_A_SIDE', 'SEVEN_A_SIDE', 'EIGHT_A_SIDE', 'NINE_A_SIDE', 'ELEVEN_A_SIDE');

-- CreateEnum
CREATE TYPE "FieldSlotStatus" AS ENUM ('OPEN', 'CLOSED');

-- CreateEnum
CREATE TYPE "BookingStatus" AS ENUM ('REQUESTED', 'HELD', 'CONFIRMED', 'CANCELLED', 'COMPLETED', 'NO_SHOW', 'EXPIRED');

-- CreateEnum
CREATE TYPE "MatchStatus" AS ENUM ('SCHEDULED', 'READY', 'LIVE', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "MatchRosterType" AS ENUM ('ON_FIELD', 'SUBSTITUTE');

-- CreateEnum
CREATE TYPE "MatchRosterStatus" AS ENUM ('ACTIVE', 'REMOVED');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "phone" VARCHAR(32),
    "email" VARCHAR(320),
    "display_name" VARCHAR(80) NOT NULL,
    "status" "AccountStatus" NOT NULL DEFAULT 'ACTIVE',
    "phone_verified_at" TIMESTAMPTZ(6),
    "email_verified_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "player_profiles" (
    "user_id" UUID NOT NULL,
    "avatar_url" VARCHAR(2048),
    "city" VARCHAR(80),
    "preferred_position" VARCHAR(40),
    "public_bio" VARCHAR(500),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "player_profiles_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "user_roles" (
    "user_id" UUID NOT NULL,
    "role" "UserRoleType" NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_roles_pkey" PRIMARY KEY ("user_id","role")
);

-- CreateTable
CREATE TABLE "teams" (
    "id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "slug" VARCHAR(120) NOT NULL,
    "city" VARCHAR(80),
    "status" "TeamStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_by_user_id" UUID NOT NULL,
    "home_field_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "teams_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "team_memberships" (
    "id" UUID NOT NULL,
    "team_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role" "TeamMembershipRole" NOT NULL DEFAULT 'MEMBER',
    "status" "TeamMembershipStatus" NOT NULL DEFAULT 'ACTIVE',
    "joined_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "left_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "team_memberships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fields" (
    "id" UUID NOT NULL,
    "owner_user_id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "address" VARCHAR(500) NOT NULL,
    "latitude" DECIMAL(9,6),
    "longitude" DECIMAL(9,6),
    "status" "FieldStatus" NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "fields_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "field_formats" (
    "field_id" UUID NOT NULL,
    "format" "MatchFormat" NOT NULL,

    CONSTRAINT "field_formats_pkey" PRIMARY KEY ("field_id","format")
);

-- CreateTable
CREATE TABLE "field_slots" (
    "id" UUID NOT NULL,
    "field_id" UUID NOT NULL,
    "format" "MatchFormat" NOT NULL,
    "starts_at" TIMESTAMPTZ(6) NOT NULL,
    "ends_at" TIMESTAMPTZ(6) NOT NULL,
    "price_amount_minor" BIGINT NOT NULL,
    "currency" CHAR(3) NOT NULL DEFAULT 'YER',
    "status" "FieldSlotStatus" NOT NULL DEFAULT 'OPEN',
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "field_slots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bookings" (
    "id" UUID NOT NULL,
    "slot_id" UUID NOT NULL,
    "booked_by_user_id" UUID NOT NULL,
    "team_id" UUID,
    "status" "BookingStatus" NOT NULL DEFAULT 'REQUESTED',
    "hold_expires_at" TIMESTAMPTZ(6),
    "price_amount_minor" BIGINT NOT NULL,
    "currency" CHAR(3) NOT NULL DEFAULT 'YER',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "bookings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "matches" (
    "id" UUID NOT NULL,
    "booking_id" UUID,
    "field_id" UUID NOT NULL,
    "format" "MatchFormat" NOT NULL,
    "scheduled_at" TIMESTAMPTZ(6) NOT NULL,
    "status" "MatchStatus" NOT NULL DEFAULT 'SCHEDULED',
    "referee_user_id" UUID,
    "roster_locked_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "matches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "match_sides" (
    "id" UUID NOT NULL,
    "match_id" UUID NOT NULL,
    "side_number" INTEGER NOT NULL,
    "team_id" UUID,
    "label" VARCHAR(80),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "match_sides_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "match_rosters" (
    "id" UUID NOT NULL,
    "match_id" UUID NOT NULL,
    "side_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "roster_type" "MatchRosterType" NOT NULL,
    "status" "MatchRosterStatus" NOT NULL DEFAULT 'ACTIVE',
    "represented_team_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "match_rosters_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_phone_key" ON "users"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "teams_slug_key" ON "teams"("slug");

-- CreateIndex
CREATE INDEX "teams_status_name_idx" ON "teams"("status", "name");

-- CreateIndex
CREATE INDEX "team_memberships_team_id_status_idx" ON "team_memberships"("team_id", "status");

-- CreateIndex
CREATE INDEX "team_memberships_user_id_status_idx" ON "team_memberships"("user_id", "status");

-- CreateIndex
CREATE INDEX "fields_owner_user_id_status_idx" ON "fields"("owner_user_id", "status");

-- CreateIndex
CREATE INDEX "field_slots_field_id_starts_at_idx" ON "field_slots"("field_id", "starts_at");

-- CreateIndex
CREATE INDEX "bookings_booked_by_user_id_status_idx" ON "bookings"("booked_by_user_id", "status");

-- CreateIndex
CREATE INDEX "bookings_team_id_status_idx" ON "bookings"("team_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "matches_booking_id_key" ON "matches"("booking_id");

-- CreateIndex
CREATE INDEX "matches_field_id_scheduled_at_idx" ON "matches"("field_id", "scheduled_at");

-- CreateIndex
CREATE INDEX "matches_referee_user_id_scheduled_at_idx" ON "matches"("referee_user_id", "scheduled_at");

-- CreateIndex
CREATE UNIQUE INDEX "match_sides_match_id_side_number_key" ON "match_sides"("match_id", "side_number");

-- CreateIndex
CREATE UNIQUE INDEX "match_sides_match_id_id_key" ON "match_sides"("match_id", "id");

-- CreateIndex
CREATE INDEX "match_rosters_side_id_status_roster_type_idx" ON "match_rosters"("side_id", "status", "roster_type");

-- CreateIndex
CREATE UNIQUE INDEX "match_rosters_match_id_user_id_key" ON "match_rosters"("match_id", "user_id");

-- AddForeignKey
ALTER TABLE "player_profiles" ADD CONSTRAINT "player_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams" ADD CONSTRAINT "teams_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams" ADD CONSTRAINT "teams_home_field_id_fkey" FOREIGN KEY ("home_field_id") REFERENCES "fields"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_memberships" ADD CONSTRAINT "team_memberships_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_memberships" ADD CONSTRAINT "team_memberships_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fields" ADD CONSTRAINT "fields_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "field_formats" ADD CONSTRAINT "field_formats_field_id_fkey" FOREIGN KEY ("field_id") REFERENCES "fields"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "field_slots" ADD CONSTRAINT "field_slots_field_id_format_fkey" FOREIGN KEY ("field_id", "format") REFERENCES "field_formats"("field_id", "format") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_slot_id_fkey" FOREIGN KEY ("slot_id") REFERENCES "field_slots"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_booked_by_user_id_fkey" FOREIGN KEY ("booked_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "matches" ADD CONSTRAINT "matches_field_id_format_fkey" FOREIGN KEY ("field_id", "format") REFERENCES "field_formats"("field_id", "format") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "matches" ADD CONSTRAINT "matches_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "matches" ADD CONSTRAINT "matches_referee_user_id_fkey" FOREIGN KEY ("referee_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "match_sides" ADD CONSTRAINT "match_sides_match_id_fkey" FOREIGN KEY ("match_id") REFERENCES "matches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "match_sides" ADD CONSTRAINT "match_sides_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "match_rosters" ADD CONSTRAINT "match_rosters_match_id_side_id_fkey" FOREIGN KEY ("match_id", "side_id") REFERENCES "match_sides"("match_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "match_rosters" ADD CONSTRAINT "match_rosters_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "match_rosters" ADD CONSTRAINT "match_rosters_represented_team_id_fkey" FOREIGN KEY ("represented_team_id") REFERENCES "teams"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Prevent invalid time ranges, prices, and side numbers at the database boundary.
ALTER TABLE "field_slots"
ADD CONSTRAINT "field_slots_valid_range"
CHECK ("starts_at" < "ends_at");

ALTER TABLE "field_slots"
ADD CONSTRAINT "field_slots_non_negative_price"
CHECK ("price_amount_minor" >= 0);

ALTER TABLE "field_slots"
ADD CONSTRAINT "field_slots_positive_version"
CHECK ("version" > 0);

ALTER TABLE "bookings"
ADD CONSTRAINT "bookings_non_negative_price"
CHECK ("price_amount_minor" >= 0);

ALTER TABLE "bookings"
ADD CONSTRAINT "bookings_held_expiry_required"
CHECK ("status" <> 'HELD' OR "hold_expires_at" IS NOT NULL);

ALTER TABLE "match_sides"
ADD CONSTRAINT "match_sides_valid_number"
CHECK ("side_number" IN (1, 2));

-- A fixed slot may have only one reservation-capable booking at a time.
CREATE UNIQUE INDEX "bookings_active_slot_key"
ON "bookings" ("slot_id")
WHERE "status" IN ('REQUESTED', 'HELD', 'CONFIRMED', 'NO_SHOW');

CREATE UNIQUE INDEX "team_memberships_active_team_user_key"
ON "team_memberships" ("team_id", "user_id")
WHERE "status" = 'ACTIVE';

CREATE UNIQUE INDEX "team_memberships_active_captain_key"
ON "team_memberships" ("team_id")
WHERE "status" = 'ACTIVE' AND "role" = 'CAPTAIN';

CREATE UNIQUE INDEX "team_memberships_active_vice_captain_key"
ON "team_memberships" ("team_id")
WHERE "status" = 'ACTIVE' AND "role" = 'VICE_CAPTAIN';

CREATE OR REPLACE FUNCTION "prevent_overlapping_active_bookings"()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  target_field_id UUID;
  target_starts_at TIMESTAMPTZ;
  target_ends_at TIMESTAMPTZ;
  target_slot_status "FieldSlotStatus";
BEGIN
  IF NEW."status" NOT IN ('REQUESTED', 'HELD', 'CONFIRMED', 'NO_SHOW') THEN
    RETURN NEW;
  END IF;

  SELECT "field_id", "starts_at", "ends_at", "status"
  INTO target_field_id, target_starts_at, target_ends_at, target_slot_status
  FROM "field_slots"
  WHERE "id" = NEW."slot_id"
  FOR UPDATE;

  IF target_slot_status <> 'OPEN' THEN
    RAISE EXCEPTION 'Cannot reserve a closed field slot'
      USING ERRCODE = '23514', CONSTRAINT = 'bookings_open_slot_required';
  END IF;

  PERFORM "id"
  FROM "fields"
  WHERE "id" = target_field_id
  FOR UPDATE;

  IF EXISTS (
    SELECT 1
    FROM "bookings" AS existing_booking
    JOIN "field_slots" AS existing_slot
      ON existing_slot."id" = existing_booking."slot_id"
    WHERE existing_slot."field_id" = target_field_id
      AND existing_booking."id" <> NEW."id"
      AND existing_booking."status" IN ('REQUESTED', 'HELD', 'CONFIRMED', 'NO_SHOW')
      AND tstzrange(existing_slot."starts_at", existing_slot."ends_at", '[)')
          && tstzrange(target_starts_at, target_ends_at, '[)')
  ) THEN
    RAISE EXCEPTION 'Booking overlaps an existing active reservation'
      USING ERRCODE = '23514', CONSTRAINT = 'bookings_no_overlap';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER "bookings_no_overlap_trigger"
BEFORE INSERT OR UPDATE
ON "bookings"
FOR EACH ROW
EXECUTE FUNCTION "prevent_overlapping_active_bookings"();

CREATE OR REPLACE FUNCTION "prevent_reserved_field_slot_update"()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM "bookings"
    WHERE "slot_id" = OLD."id"
      AND "status" IN ('REQUESTED', 'HELD', 'CONFIRMED', 'NO_SHOW')
  ) THEN
    RAISE EXCEPTION 'A reserved field slot cannot be edited before its booking is released'
      USING ERRCODE = '23514', CONSTRAINT = 'field_slots_reserved_immutable';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER "field_slots_reserved_immutable_trigger"
BEFORE UPDATE OF "field_id", "format", "starts_at", "ends_at", "price_amount_minor", "currency", "status"
ON "field_slots"
FOR EACH ROW
EXECUTE FUNCTION "prevent_reserved_field_slot_update"();

CREATE OR REPLACE FUNCTION "enforce_active_team_membership_limit"()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  active_count INTEGER;
  entering_active BOOLEAN;
BEGIN
  IF TG_OP = 'INSERT' THEN
    entering_active := NEW."status" = 'ACTIVE';
  ELSE
    entering_active :=
      NEW."status" = 'ACTIVE'
      AND (OLD."status" <> 'ACTIVE' OR OLD."user_id" <> NEW."user_id");
  END IF;

  IF entering_active THEN
    PERFORM "id"
    FROM "users"
    WHERE "id" = NEW."user_id"
    FOR UPDATE;

    SELECT COUNT(*)
    INTO active_count
    FROM "team_memberships"
    WHERE "user_id" = NEW."user_id"
      AND "status" = 'ACTIVE'
      AND "id" <> NEW."id";

    IF active_count >= 5 THEN
      RAISE EXCEPTION 'A player may have at most five active team memberships'
        USING ERRCODE = '23514', CONSTRAINT = 'team_memberships_active_limit';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER "team_memberships_active_limit_trigger"
BEFORE INSERT OR UPDATE
ON "team_memberships"
FOR EACH ROW
EXECUTE FUNCTION "enforce_active_team_membership_limit"();
