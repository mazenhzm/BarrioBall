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
      NEW."hold_expires_at" := clock_timestamp() + INTERVAL '15 minutes';
    ELSIF OLD."status" <> 'HELD' THEN
      NEW."hold_expires_at" := clock_timestamp() + INTERVAL '15 minutes';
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

  IF target_slot_status <> 'OPEN' THEN
    RAISE EXCEPTION 'Cannot reserve a closed field slot'
      USING ERRCODE = '23514', CONSTRAINT = 'bookings_open_slot_required';
  END IF;

  PERFORM "id"
  FROM "fields"
  WHERE "id" = target_field_id
  FOR UPDATE;

  reservation_time := clock_timestamp();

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
      AND tstzrange(existing_slot."starts_at", existing_slot."ends_at", '[)')
          && tstzrange(target_starts_at, target_ends_at, '[)')
  ) THEN
    RAISE EXCEPTION 'Booking overlaps an existing active reservation'
      USING ERRCODE = '23514', CONSTRAINT = 'bookings_no_overlap';
  END IF;

  RETURN NEW;
END;
$$;

CREATE INDEX "bookings_held_expiry_idx"
ON "bookings" ("hold_expires_at")
WHERE "status" = 'HELD';
