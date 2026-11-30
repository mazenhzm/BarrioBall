ALTER TABLE "bookings"
ADD COLUMN "idempotency_key" VARCHAR(128),
ADD CONSTRAINT "bookings_idempotency_key_length"
CHECK (
  "idempotency_key" IS NULL
  OR char_length("idempotency_key") BETWEEN 8 AND 128
);

CREATE UNIQUE INDEX "bookings_requester_idempotency_key_key"
ON "bookings" ("booked_by_user_id", "idempotency_key");

CREATE TABLE "booking_events" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "booking_id" UUID NOT NULL,
  "actor_user_id" UUID,
  "from_status" "BookingStatus",
  "to_status" "BookingStatus" NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "booking_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "booking_events_booking_id_fkey"
    FOREIGN KEY ("booking_id") REFERENCES "bookings"("id")
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "booking_events_actor_user_id_fkey"
    FOREIGN KEY ("actor_user_id") REFERENCES "users"("id")
    ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "booking_events_booking_id_created_at_idx"
ON "booking_events" ("booking_id", "created_at");

CREATE OR REPLACE FUNCTION "record_booking_status_event"()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  actor_id UUID;
BEGIN
  actor_id := NULLIF(current_setting('app.actor_user_id', true), '')::UUID;

  IF TG_OP = 'INSERT' THEN
    INSERT INTO "booking_events" (
      "booking_id", "actor_user_id", "from_status", "to_status", "created_at"
    ) VALUES (NEW."id", actor_id, NULL, NEW."status", clock_timestamp());
  ELSIF NEW."status" IS DISTINCT FROM OLD."status" THEN
    IF NEW."status" = 'EXPIRED' THEN
      actor_id := NULL;
    END IF;
    INSERT INTO "booking_events" (
      "booking_id", "actor_user_id", "from_status", "to_status", "created_at"
    ) VALUES (
      NEW."id", actor_id, OLD."status", NEW."status", clock_timestamp()
    );
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER "bookings_status_history_trigger"
AFTER INSERT OR UPDATE OF "status" ON "bookings"
FOR EACH ROW
EXECUTE FUNCTION "record_booking_status_event"();
