ALTER TABLE "field_slots"
ADD CONSTRAINT "field_slots_duration_90_minutes"
CHECK ("ends_at" = "starts_at" + INTERVAL '90 minutes');

DROP INDEX "bookings_active_slot_key";

CREATE UNIQUE INDEX "bookings_active_slot_key"
ON "bookings" ("slot_id")
WHERE "status" IN ('REQUESTED', 'HELD', 'CONFIRMED');

CREATE OR REPLACE FUNCTION "prevent_overlapping_active_bookings"()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  target_field_id UUID;
  target_starts_at TIMESTAMPTZ;
  target_ends_at TIMESTAMPTZ;
  target_slot_status "FieldSlotStatus";
  reservation_time TIMESTAMPTZ;
BEGIN
  IF NEW."status" = 'HELD' THEN
    IF TG_OP = 'INSERT' THEN
      NEW."hold_expires_at" := clock_timestamp() + INTERVAL '3 hours';
    ELSIF OLD."status" <> 'HELD' THEN
      NEW."hold_expires_at" := clock_timestamp() + INTERVAL '3 hours';
    END IF;
  END IF;

  IF NEW."status" NOT IN ('REQUESTED', 'HELD', 'CONFIRMED', 'NO_SHOW') THEN
    RETURN NEW;
  END IF;

  SELECT "field_id", "starts_at", "ends_at", "status"
  INTO target_field_id, target_starts_at, target_ends_at, target_slot_status
  FROM "field_slots"
  WHERE "id" = NEW."slot_id"
  FOR UPDATE;

  reservation_time := clock_timestamp();

  IF NEW."status" = 'NO_SHOW' AND target_ends_at <= reservation_time THEN
    RETURN NEW;
  END IF;

  IF target_slot_status <> 'OPEN' THEN
    RAISE EXCEPTION 'Cannot reserve a closed field slot'
      USING ERRCODE = '23514', CONSTRAINT = 'bookings_open_slot_required';
  END IF;

  PERFORM "id"
  FROM "fields"
  WHERE "id" = target_field_id
  FOR UPDATE;

  UPDATE "bookings" AS expired_booking
  SET "status" = 'EXPIRED',
      "updated_at" = clock_timestamp()
  FROM "field_slots" AS expired_slot
  WHERE expired_booking."slot_id" = expired_slot."id"
    AND expired_slot."field_id" = target_field_id
    AND expired_booking."status" = 'HELD'
    AND expired_booking."hold_expires_at" <= reservation_time;

  IF EXISTS (
    SELECT 1
    FROM "bookings" AS existing_booking
    JOIN "field_slots" AS existing_slot
      ON existing_slot."id" = existing_booking."slot_id"
    WHERE existing_slot."field_id" = target_field_id
      AND existing_booking."id" <> NEW."id"
      AND existing_booking."status" IN ('REQUESTED', 'HELD', 'CONFIRMED', 'NO_SHOW')
      AND (
        existing_booking."status" <> 'HELD'
        OR existing_booking."hold_expires_at" > reservation_time
      )
      AND (
        existing_booking."status" <> 'NO_SHOW'
        OR existing_slot."ends_at" > reservation_time
      )
      AND tstzrange(existing_slot."starts_at", existing_slot."ends_at", '[)')
          && tstzrange(target_starts_at, target_ends_at, '[)')
  ) THEN
    RAISE EXCEPTION 'Booking overlaps an existing active reservation'
      USING ERRCODE = '23514', CONSTRAINT = 'bookings_no_overlap';
  END IF;

  RETURN NEW;
END;
$$;

UPDATE "bookings"
SET "hold_expires_at" = "created_at" + INTERVAL '3 hours',
    "updated_at" = clock_timestamp()
WHERE "status" = 'HELD'
  AND "hold_expires_at" > clock_timestamp();

CREATE OR REPLACE FUNCTION "prevent_reserved_field_slot_update"()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM "bookings"
    WHERE "slot_id" = OLD."id"
      AND (
        "status" IN ('REQUESTED', 'HELD', 'CONFIRMED')
        OR (
          "status" = 'NO_SHOW'
          AND OLD."ends_at" > clock_timestamp()
        )
      )
  ) THEN
    RAISE EXCEPTION 'A reserved field slot cannot be edited before its booking is released'
      USING ERRCODE = '23514', CONSTRAINT = 'field_slots_reserved_immutable';
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION "enforce_booking_status_transition"()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW."status" NOT IN ('REQUESTED', 'HELD', 'CONFIRMED') THEN
      RAISE EXCEPTION 'A new booking must start as REQUESTED, HELD, or CONFIRMED'
        USING ERRCODE = '23514', CONSTRAINT = 'bookings_status_transition';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW."status" = OLD."status" THEN
    RETURN NEW;
  END IF;

  IF NOT (
    (OLD."status" = 'REQUESTED'
      AND NEW."status" IN ('HELD', 'CONFIRMED', 'CANCELLED', 'EXPIRED'))
    OR (OLD."status" = 'HELD'
      AND NEW."status" IN ('CONFIRMED', 'CANCELLED', 'EXPIRED'))
    OR (OLD."status" = 'CONFIRMED'
      AND NEW."status" IN ('CANCELLED', 'COMPLETED', 'NO_SHOW'))
  ) THEN
    RAISE EXCEPTION 'Invalid booking status transition: % to %',
      OLD."status", NEW."status"
      USING ERRCODE = '23514', CONSTRAINT = 'bookings_status_transition';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER "bookings_status_transition_trigger"
BEFORE INSERT OR UPDATE OF "status" ON "bookings"
FOR EACH ROW
EXECUTE FUNCTION "enforce_booking_status_transition"();

CREATE OR REPLACE FUNCTION "enforce_match_status_and_booking_payment"()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  linked_booking_status "BookingStatus";
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW."status" <> 'SCHEDULED' THEN
      RAISE EXCEPTION 'A new match must start as SCHEDULED'
        USING ERRCODE = '23514', CONSTRAINT = 'matches_status_transition';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW."status" IS DISTINCT FROM OLD."status" THEN
    IF NOT (
      (OLD."status" = 'SCHEDULED'
        AND NEW."status" IN ('READY', 'CANCELLED'))
      OR (OLD."status" = 'READY'
        AND NEW."status" IN ('LIVE', 'CANCELLED'))
      OR (OLD."status" = 'LIVE'
        AND NEW."status" = 'COMPLETED')
    ) THEN
      RAISE EXCEPTION 'Invalid match status transition: % to %',
        OLD."status", NEW."status"
        USING ERRCODE = '23514', CONSTRAINT = 'matches_status_transition';
    END IF;
  END IF;

  IF NEW."status" = 'LIVE'
     AND OLD."status" IS DISTINCT FROM 'LIVE'
     AND NEW."booking_id" IS NOT NULL THEN
    SELECT "status"
    INTO linked_booking_status
    FROM "bookings"
    WHERE "id" = NEW."booking_id";

    IF linked_booking_status IS DISTINCT FROM 'CONFIRMED' THEN
      RAISE EXCEPTION 'A match requires a CONFIRMED booking before it starts'
        USING ERRCODE = '23514', CONSTRAINT = 'matches_confirmed_booking_required';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER "matches_status_and_booking_payment_trigger"
BEFORE INSERT OR UPDATE ON "matches"
FOR EACH ROW
EXECUTE FUNCTION "enforce_match_status_and_booking_payment"();

CREATE OR REPLACE FUNCTION "assert_match_booking_consistency"(
  target_match_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
AS $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM "matches" AS m
    JOIN "bookings" AS booking
      ON booking."id" = m."booking_id"
    JOIN "field_slots" AS slot
      ON slot."id" = booking."slot_id"
    WHERE m."id" = target_match_id
      AND (
        m."field_id" IS DISTINCT FROM slot."field_id"
        OR m."format" IS DISTINCT FROM slot."format"
        OR m."scheduled_at" IS DISTINCT FROM slot."starts_at"
        OR slot."ends_at" IS DISTINCT FROM
          slot."starts_at" + INTERVAL '90 minutes'
      )
  ) THEN
    RAISE EXCEPTION 'Match field, format, and interval must match its booking slot'
      USING ERRCODE = '23514', CONSTRAINT = 'matches_booking_consistency';
  END IF;
END;
$$;

DO $$
DECLARE
  target_match_id UUID;
BEGIN
  FOR target_match_id IN
    SELECT "id"
    FROM "matches"
    WHERE "booking_id" IS NOT NULL
  LOOP
    PERFORM "assert_match_booking_consistency"(target_match_id);
  END LOOP;

  IF EXISTS (
    SELECT 1
    FROM "matches" AS m
    JOIN "bookings" AS b ON b."id" = m."booking_id"
    WHERE m."status" = 'LIVE'
      AND b."status" <> 'CONFIRMED'
  ) THEN
    RAISE EXCEPTION 'A LIVE match has a booking that is not CONFIRMED';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM "matches" AS m
    JOIN "bookings" AS b ON b."id" = m."booking_id"
    WHERE m."status" IN ('SCHEDULED', 'READY')
      AND b."status" = 'NO_SHOW'
  ) THEN
    RAISE EXCEPTION 'An unstarted match is linked to a NO_SHOW booking';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION "check_match_booking_consistency"()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  target_match_id UUID;
  linked_match_id UUID;
BEGIN
  IF TG_TABLE_NAME = 'matches' THEN
    PERFORM "assert_match_booking_consistency"(NEW."id");
  ELSIF TG_TABLE_NAME = 'bookings' THEN
    FOR linked_match_id IN
      SELECT "id"
      FROM "matches"
      WHERE "booking_id" = NEW."id"
    LOOP
      PERFORM "assert_match_booking_consistency"(linked_match_id);
    END LOOP;
  ELSE
    FOR target_match_id IN
      SELECT m."id"
      FROM "matches" AS m
      JOIN "bookings" AS booking
        ON booking."id" = m."booking_id"
      WHERE booking."slot_id" = NEW."id"
    LOOP
      PERFORM "assert_match_booking_consistency"(target_match_id);
    END LOOP;
  END IF;
  RETURN NULL;
END;
$$;

CREATE CONSTRAINT TRIGGER "matches_booking_consistency_trigger"
AFTER INSERT OR UPDATE ON "matches"
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW
EXECUTE FUNCTION "check_match_booking_consistency"();

CREATE CONSTRAINT TRIGGER "bookings_match_consistency_trigger"
AFTER UPDATE ON "bookings"
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW
EXECUTE FUNCTION "check_match_booking_consistency"();

CREATE CONSTRAINT TRIGGER "field_slots_match_consistency_trigger"
AFTER UPDATE ON "field_slots"
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW
EXECUTE FUNCTION "check_match_booking_consistency"();

CREATE OR REPLACE FUNCTION "cancel_unstarted_match_for_no_show"()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD."status" IS DISTINCT FROM 'NO_SHOW'
     AND NEW."status" = 'NO_SHOW' THEN
    UPDATE "matches"
    SET "status" = 'CANCELLED',
        "updated_at" = clock_timestamp()
    WHERE "booking_id" = NEW."id"
      AND "status" IN ('SCHEDULED', 'READY');
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "bookings_no_show_match_trigger"
AFTER UPDATE OF "status" ON "bookings"
FOR EACH ROW
EXECUTE FUNCTION "cancel_unstarted_match_for_no_show"();
