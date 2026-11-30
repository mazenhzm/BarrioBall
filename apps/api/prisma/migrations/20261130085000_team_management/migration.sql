CREATE TYPE "TeamJoinRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

CREATE TABLE "team_join_requests" (
    "id" UUID NOT NULL,
    "team_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "status" "TeamJoinRequestStatus" NOT NULL DEFAULT 'PENDING',
    "requested_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "responded_at" TIMESTAMPTZ(6),
    "responded_by_user_id" UUID,

    CONSTRAINT "team_join_requests_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "team_join_requests_response_check" CHECK (
      ("status" = 'PENDING' AND "responded_at" IS NULL AND "responded_by_user_id" IS NULL)
      OR
      ("status" IN ('APPROVED', 'REJECTED') AND "responded_at" IS NOT NULL AND "responded_by_user_id" IS NOT NULL)
    )
);

CREATE INDEX "team_join_requests_team_id_status_requested_at_idx"
ON "team_join_requests"("team_id", "status", "requested_at");

CREATE INDEX "team_join_requests_user_id_status_requested_at_idx"
ON "team_join_requests"("user_id", "status", "requested_at");

CREATE UNIQUE INDEX "team_join_requests_pending_member_key"
ON "team_join_requests"("team_id", "user_id")
WHERE "status" = 'PENDING';

ALTER TABLE "team_join_requests"
ADD CONSTRAINT "team_join_requests_team_id_fkey"
FOREIGN KEY ("team_id") REFERENCES "teams"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "team_join_requests"
ADD CONSTRAINT "team_join_requests_user_id_fkey"
FOREIGN KEY ("user_id") REFERENCES "users"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "team_join_requests"
ADD CONSTRAINT "team_join_requests_responded_by_user_id_fkey"
FOREIGN KEY ("responded_by_user_id") REFERENCES "users"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE OR REPLACE FUNCTION "preserve_team_join_request_history"()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW."team_id" IS DISTINCT FROM OLD."team_id"
     OR NEW."user_id" IS DISTINCT FROM OLD."user_id"
     OR NEW."requested_at" IS DISTINCT FROM OLD."requested_at" THEN
    RAISE EXCEPTION 'A team join request identity and request time are immutable'
      USING ERRCODE = '23514', CONSTRAINT = 'team_join_request_identity_immutable';
  END IF;

  IF OLD."status" <> 'PENDING'
     AND (
       NEW."status" IS DISTINCT FROM OLD."status"
       OR NEW."responded_at" IS DISTINCT FROM OLD."responded_at"
       OR NEW."responded_by_user_id" IS DISTINCT FROM OLD."responded_by_user_id"
     ) THEN
    RAISE EXCEPTION 'A team join request decision is immutable'
      USING ERRCODE = '23514', CONSTRAINT = 'team_join_request_terminal';
  END IF;

  IF OLD."status" = 'PENDING'
     AND NEW."status" = 'APPROVED'
     AND NOT EXISTS (
       SELECT 1 FROM "teams"
       WHERE "id" = NEW."team_id" AND "status" = 'ACTIVE'
     ) THEN
    RAISE EXCEPTION 'An archived team cannot approve join requests'
      USING ERRCODE = '23514', CONSTRAINT = 'team_join_request_active_team_required';
  END IF;

  IF NEW."status" = 'PENDING'
     AND NOT EXISTS (
       SELECT 1 FROM "teams"
       WHERE "id" = NEW."team_id" AND "status" = 'ACTIVE'
     ) THEN
    RAISE EXCEPTION 'An archived team cannot receive join requests'
      USING ERRCODE = '23514', CONSTRAINT = 'team_join_request_active_team_required';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER "team_join_requests_preserve_history_trigger"
BEFORE UPDATE ON "team_join_requests"
FOR EACH ROW
EXECUTE FUNCTION "preserve_team_join_request_history"();
