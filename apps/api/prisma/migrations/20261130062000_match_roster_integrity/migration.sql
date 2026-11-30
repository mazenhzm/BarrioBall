CREATE TABLE "match_roster_audits" (
    "id" UUID NOT NULL,
    "match_id" UUID NOT NULL,
    "roster_id" UUID,
    "actor_user_id" UUID,
    "action" VARCHAR(6) NOT NULL,
    "reason" VARCHAR(500),
    "before_data" JSONB,
    "after_data" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "match_roster_audits_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "match_roster_audits_match_id_created_at_idx"
ON "match_roster_audits" ("match_id", "created_at");

ALTER TABLE "match_roster_audits"
ADD CONSTRAINT "match_roster_audits_match_id_fkey"
FOREIGN KEY ("match_id") REFERENCES "matches"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "match_roster_audits"
ADD CONSTRAINT "match_roster_audits_roster_id_fkey"
FOREIGN KEY ("roster_id") REFERENCES "match_rosters"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "match_roster_audits"
ADD CONSTRAINT "match_roster_audits_actor_user_id_fkey"
FOREIGN KEY ("actor_user_id") REFERENCES "users"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

-- Existing teams keep their member history; promote an active member when needed.
UPDATE "team_memberships" AS membership
SET "status" = 'SUSPENDED',
    "role" = 'MEMBER'
FROM "users" AS account
WHERE account."id" = membership."user_id"
  AND account."status" = 'SUSPENDED'
  AND membership."status" = 'ACTIVE'
  AND membership."role" = 'CAPTAIN';

WITH "captain_candidates" AS (
  SELECT DISTINCT ON (membership."team_id")
    membership."id",
    membership."team_id"
  FROM "team_memberships" AS membership
  JOIN "users" AS account ON account."id" = membership."user_id"
  WHERE membership."status" = 'ACTIVE'
    AND membership."role" IN ('VICE_CAPTAIN', 'MEMBER')
    AND account."status" = 'ACTIVE'
    AND NOT EXISTS (
      SELECT 1
      FROM "team_memberships" AS captain
      WHERE captain."team_id" = membership."team_id"
        AND captain."status" = 'ACTIVE'
        AND captain."role" = 'CAPTAIN'
    )
  ORDER BY membership."team_id",
           CASE membership."role" WHEN 'VICE_CAPTAIN' THEN 0 ELSE 1 END,
           membership."created_at",
           membership."id"
)
UPDATE "team_memberships" AS membership
SET "role" = 'CAPTAIN'
FROM "captain_candidates" AS candidate
WHERE membership."id" = candidate."id";

INSERT INTO "team_memberships" (
  "id", "team_id", "user_id", "role", "status"
)
SELECT gen_random_uuid(), team."id", team."created_by_user_id", 'CAPTAIN', 'ACTIVE'
FROM "teams" AS team
JOIN "users" AS account ON account."id" = team."created_by_user_id"
WHERE account."status" = 'ACTIVE'
  AND NOT EXISTS (
    SELECT 1
    FROM "team_memberships" AS captain
    WHERE captain."team_id" = team."id"
      AND captain."status" = 'ACTIVE'
      AND captain."role" = 'CAPTAIN'
  )
  AND NOT EXISTS (
    SELECT 1
    FROM "team_memberships" AS creator_membership
    WHERE creator_membership."team_id" = team."id"
      AND creator_membership."user_id" = team."created_by_user_id"
      AND creator_membership."status" = 'ACTIVE'
  );

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM "teams" AS team
    WHERE NOT EXISTS (
      SELECT 1
      FROM "team_memberships" AS captain
      JOIN "users" AS account ON account."id" = captain."user_id"
      WHERE captain."team_id" = team."id"
        AND captain."status" = 'ACTIVE'
        AND captain."role" = 'CAPTAIN'
        AND account."status" = 'ACTIVE'
    )
  ) THEN
    RAISE EXCEPTION 'Every team must have an active captain before this migration';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION "assign_team_creator_as_captain"()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  INSERT INTO "team_memberships" ("id", "team_id", "user_id", "role", "status")
  VALUES (gen_random_uuid(), NEW."id", NEW."created_by_user_id", 'CAPTAIN', 'ACTIVE');
  RETURN NEW;
END;
$$;

CREATE TRIGGER "teams_assign_creator_as_captain_trigger"
AFTER INSERT ON "teams"
FOR EACH ROW
EXECUTE FUNCTION "assign_team_creator_as_captain"();

CREATE OR REPLACE FUNCTION "prepare_team_captain_departure"()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW."team_id" IS DISTINCT FROM OLD."team_id"
     OR NEW."user_id" IS DISTINCT FROM OLD."user_id" THEN
    RAISE EXCEPTION 'A team membership cannot change its team or user'
      USING ERRCODE = '23514', CONSTRAINT = 'team_membership_identity_immutable';
  END IF;

  IF OLD."status" = 'ACTIVE'
     AND OLD."role" = 'CAPTAIN'
     AND NEW."status" <> 'ACTIVE' THEN
    NEW."role" := 'MEMBER';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "team_memberships_prepare_captain_departure_trigger"
BEFORE UPDATE ON "team_memberships"
FOR EACH ROW
EXECUTE FUNCTION "prepare_team_captain_departure"();

CREATE OR REPLACE FUNCTION "promote_vice_captain_on_departure"()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  vice_captain_id UUID;
  captain_departing BOOLEAN;
BEGIN
  IF TG_OP = 'DELETE' THEN
    captain_departing := TRUE;
  ELSE
    captain_departing := NEW."status" <> 'ACTIVE';
  END IF;

  IF OLD."status" = 'ACTIVE'
     AND OLD."role" = 'CAPTAIN'
     AND captain_departing THEN
    SELECT membership."id"
    INTO vice_captain_id
    FROM "team_memberships" AS membership
    JOIN "users" AS account ON account."id" = membership."user_id"
    WHERE membership."team_id" = OLD."team_id"
      AND membership."status" = 'ACTIVE'
      AND membership."role" = 'VICE_CAPTAIN'
      AND account."status" = 'ACTIVE'
    FOR UPDATE OF membership;

    IF vice_captain_id IS NULL THEN
      RAISE EXCEPTION 'A captain cannot become unavailable without an active vice-captain'
        USING ERRCODE = '23514', CONSTRAINT = 'team_active_captain_required';
    END IF;

    UPDATE "team_memberships"
    SET "role" = 'CAPTAIN'
    WHERE "id" = vice_captain_id;
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "team_memberships_promote_vice_captain_trigger"
AFTER UPDATE OR DELETE ON "team_memberships"
FOR EACH ROW
EXECUTE FUNCTION "promote_vice_captain_on_departure"();

CREATE OR REPLACE FUNCTION "suspend_team_memberships_for_suspended_captain"()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  captain_membership RECORD;
BEGIN
  IF OLD."status" = 'ACTIVE' AND NEW."status" = 'SUSPENDED' THEN
    FOR captain_membership IN
      SELECT "id"
      FROM "team_memberships"
      WHERE "user_id" = OLD."id"
        AND "status" = 'ACTIVE'
        AND "role" = 'CAPTAIN'
      ORDER BY "team_id"
      FOR UPDATE
    LOOP
      UPDATE "team_memberships"
      SET "status" = 'SUSPENDED',
          "role" = 'MEMBER'
      WHERE "id" = captain_membership."id";
    END LOOP;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "users_suspend_team_captain_memberships_trigger"
BEFORE UPDATE OF "status" ON "users"
FOR EACH ROW
EXECUTE FUNCTION "suspend_team_memberships_for_suspended_captain"();

CREATE OR REPLACE FUNCTION "require_active_team_captain"()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  affected_team_id UUID;
BEGIN
  affected_team_id := NEW."team_id";
  IF NOT EXISTS (
    SELECT 1
    FROM "team_memberships" AS membership
    JOIN "users" AS account ON account."id" = membership."user_id"
    WHERE membership."team_id" = affected_team_id
      AND membership."status" = 'ACTIVE'
      AND membership."role" = 'CAPTAIN'
      AND account."status" = 'ACTIVE'
  ) THEN
    RAISE EXCEPTION 'A team must retain one active captain'
      USING ERRCODE = '23514', CONSTRAINT = 'team_active_captain_required';
  END IF;
  RETURN NULL;
END;
$$;

CREATE CONSTRAINT TRIGGER "team_memberships_require_active_captain_trigger"
AFTER INSERT OR UPDATE ON "team_memberships"
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW
EXECUTE FUNCTION "require_active_team_captain"();

CREATE OR REPLACE FUNCTION "assert_match_rosters_ready"(
  target_match_id UUID,
  target_format "MatchFormat"
)
RETURNS VOID
LANGUAGE plpgsql
AS $$
DECLARE
  side_record RECORD;
  side_count INTEGER;
  active_on_field INTEGER;
  active_substitutes INTEGER;
  required_on_field INTEGER;
  required_substitutes INTEGER;
BEGIN
  SELECT COUNT(*)
  INTO side_count
  FROM "match_sides"
  WHERE "match_id" = target_match_id;

  IF side_count <> 2
     OR NOT EXISTS (
       SELECT 1 FROM "match_sides"
       WHERE "match_id" = target_match_id AND "side_number" = 1
     )
     OR NOT EXISTS (
       SELECT 1 FROM "match_sides"
       WHERE "match_id" = target_match_id AND "side_number" = 2
     ) THEN
    RAISE EXCEPTION 'A match requires sides 1 and 2 before becoming ready'
      USING ERRCODE = '23514', CONSTRAINT = 'matches_both_sides_required';
  END IF;

  CASE target_format
    WHEN 'FIVE_A_SIDE' THEN required_on_field := 5; required_substitutes := 1;
    WHEN 'SIX_A_SIDE' THEN required_on_field := 6; required_substitutes := 1;
    WHEN 'SEVEN_A_SIDE' THEN required_on_field := 7; required_substitutes := 2;
    WHEN 'EIGHT_A_SIDE' THEN required_on_field := 8; required_substitutes := 2;
    WHEN 'NINE_A_SIDE' THEN required_on_field := 9; required_substitutes := 3;
    WHEN 'ELEVEN_A_SIDE' THEN required_on_field := 11; required_substitutes := 4;
  END CASE;

  FOR side_record IN
    SELECT "id", "team_id"
    FROM "match_sides"
    WHERE "match_id" = target_match_id
  LOOP
    SELECT
      COUNT(*) FILTER (WHERE "roster_type" = 'ON_FIELD')::INTEGER,
      COUNT(*) FILTER (WHERE "roster_type" = 'SUBSTITUTE')::INTEGER
    INTO active_on_field, active_substitutes
    FROM "match_rosters"
    WHERE "match_id" = target_match_id
      AND "side_id" = side_record."id"
      AND "status" = 'ACTIVE';

    IF active_on_field < required_on_field THEN
      RAISE EXCEPTION 'A match side requires the full on-field lineup'
        USING ERRCODE = '23514', CONSTRAINT = 'match_side_minimum_roster';
    END IF;

    IF side_record."team_id" IS NULL
       AND active_substitutes < required_substitutes THEN
      RAISE EXCEPTION 'An individual side does not meet its approved minimum roster'
        USING ERRCODE = '23514', CONSTRAINT = 'match_side_minimum_roster';
    END IF;
  END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION "enforce_match_readiness_and_lock"()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'INSERT' AND NEW."roster_locked_at" IS NOT NULL THEN
    RAISE EXCEPTION 'The roster lock timestamp is managed by match start'
      USING ERRCODE = '23514', CONSTRAINT = 'matches_roster_lock_managed';
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF OLD."roster_locked_at" IS NOT NULL
       AND NEW."roster_locked_at" IS DISTINCT FROM OLD."roster_locked_at" THEN
      RAISE EXCEPTION 'The roster lock timestamp cannot be changed'
        USING ERRCODE = '23514', CONSTRAINT = 'matches_roster_lock_managed';
    END IF;
    IF OLD."roster_locked_at" IS NULL
       AND NEW."roster_locked_at" IS NOT NULL
       AND NEW."status" <> 'LIVE' THEN
      RAISE EXCEPTION 'The roster lock timestamp is managed by match start'
        USING ERRCODE = '23514', CONSTRAINT = 'matches_roster_lock_managed';
    END IF;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW."status" IN ('READY', 'LIVE') THEN
      PERFORM "assert_match_rosters_ready"(NEW."id", NEW."format");
    END IF;
  ELSIF NEW."status" IS DISTINCT FROM OLD."status"
        AND NEW."status" IN ('READY', 'LIVE') THEN
    PERFORM "assert_match_rosters_ready"(NEW."id", NEW."format");
  END IF;

  IF TG_OP = 'UPDATE'
     AND OLD."status" <> 'LIVE'
     AND NEW."status" = 'LIVE'
     AND NEW."roster_locked_at" IS NULL THEN
    NEW."roster_locked_at" := clock_timestamp();
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER "matches_readiness_and_lock_trigger"
BEFORE INSERT OR UPDATE ON "matches"
FOR EACH ROW
EXECUTE FUNCTION "enforce_match_readiness_and_lock"();

CREATE OR REPLACE FUNCTION "enforce_match_roster_write"()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  target_match_id UUID;
  target_format "MatchFormat";
  target_status "MatchStatus";
  target_roster_locked_at TIMESTAMPTZ;
  actor_id_text TEXT;
  override_reason TEXT;
  active_on_field INTEGER;
  active_substitutes INTEGER;
  maximum_on_field INTEGER;
  maximum_substitutes INTEGER;
BEGIN
  IF TG_OP = 'DELETE' THEN
    target_match_id := OLD."match_id";
  ELSE
    target_match_id := NEW."match_id";
  END IF;

  IF TG_OP = 'UPDATE' AND NEW."match_id" <> OLD."match_id" THEN
    RAISE EXCEPTION 'A roster entry cannot move to another match'
      USING ERRCODE = '23514', CONSTRAINT = 'match_roster_match_immutable';
  END IF;

  SELECT "format", "status", "roster_locked_at"
  INTO target_format, target_status, target_roster_locked_at
  FROM "matches"
  WHERE "id" = target_match_id
  FOR UPDATE;

  actor_id_text := NULLIF(
    current_setting('app.match_roster_override_actor_id', true),
    ''
  );
  override_reason := NULLIF(
    BTRIM(current_setting('app.match_roster_override_reason', true)),
    ''
  );

  IF target_roster_locked_at IS NOT NULL
     OR target_status IN ('LIVE', 'COMPLETED') THEN
    IF actor_id_text IS NULL
       OR override_reason IS NULL
       OR LENGTH(override_reason) > 500
       OR NOT EXISTS (
         SELECT 1
         FROM "user_roles" AS role
         JOIN "users" AS account ON account."id" = role."user_id"
         WHERE role."user_id" = actor_id_text::UUID
           AND role."role" = 'PLATFORM_ADMIN'
           AND account."status" = 'ACTIVE'
       ) THEN
      RAISE EXCEPTION 'A post-lock roster change requires an active platform admin and a reason'
        USING ERRCODE = '23514', CONSTRAINT = 'match_rosters_locked';
    END IF;
  END IF;

  IF TG_OP <> 'DELETE' AND NEW."status" = 'ACTIVE' THEN
    SELECT
      COUNT(*) FILTER (WHERE "roster_type" = 'ON_FIELD')::INTEGER,
      COUNT(*) FILTER (WHERE "roster_type" = 'SUBSTITUTE')::INTEGER
    INTO active_on_field, active_substitutes
    FROM "match_rosters"
    WHERE "match_id" = target_match_id
      AND "side_id" = NEW."side_id"
      AND "status" = 'ACTIVE'
      AND "id" <> NEW."id";

    CASE target_format
      WHEN 'FIVE_A_SIDE' THEN maximum_on_field := 5; maximum_substitutes := 3;
      WHEN 'SIX_A_SIDE' THEN maximum_on_field := 6; maximum_substitutes := 4;
      WHEN 'SEVEN_A_SIDE' THEN maximum_on_field := 7; maximum_substitutes := 3;
      WHEN 'EIGHT_A_SIDE' THEN maximum_on_field := 8; maximum_substitutes := 2;
      WHEN 'NINE_A_SIDE' THEN maximum_on_field := 9; maximum_substitutes := 3;
      WHEN 'ELEVEN_A_SIDE' THEN maximum_on_field := 11; maximum_substitutes := 4;
    END CASE;

    IF (NEW."roster_type" = 'ON_FIELD' AND active_on_field >= maximum_on_field)
       OR (NEW."roster_type" = 'SUBSTITUTE' AND active_substitutes >= maximum_substitutes) THEN
      RAISE EXCEPTION 'Match side roster capacity exceeded'
        USING ERRCODE = '23514', CONSTRAINT = 'match_side_roster_capacity';
    END IF;
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "match_rosters_integrity_trigger"
BEFORE INSERT OR UPDATE OR DELETE ON "match_rosters"
FOR EACH ROW
EXECUTE FUNCTION "enforce_match_roster_write"();

CREATE OR REPLACE FUNCTION "audit_match_roster_change"()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  actor_id_text TEXT;
  reason_text TEXT;
BEGIN
  actor_id_text := NULLIF(
    current_setting('app.match_roster_override_actor_id', true),
    ''
  );
  reason_text := NULLIF(
    BTRIM(current_setting('app.match_roster_override_reason', true)),
    ''
  );

  IF TG_OP = 'INSERT' THEN
    INSERT INTO "match_roster_audits" (
      "id", "match_id", "roster_id", "actor_user_id", "action",
      "reason", "after_data"
    )
    VALUES (
      gen_random_uuid(), NEW."match_id", NEW."id", actor_id_text::UUID,
      TG_OP, reason_text, TO_JSONB(NEW)
    );
    RETURN NEW;
  ELSIF TG_OP = 'UPDATE' THEN
    INSERT INTO "match_roster_audits" (
      "id", "match_id", "roster_id", "actor_user_id", "action",
      "reason", "before_data", "after_data"
    )
    VALUES (
      gen_random_uuid(), NEW."match_id", NEW."id", actor_id_text::UUID,
      TG_OP, reason_text, TO_JSONB(OLD), TO_JSONB(NEW)
    );
    RETURN NEW;
  END IF;

  INSERT INTO "match_roster_audits" (
    "id", "match_id", "actor_user_id", "action",
    "reason", "before_data"
  )
  VALUES (
    gen_random_uuid(), OLD."match_id", actor_id_text::UUID,
    TG_OP, reason_text, TO_JSONB(OLD)
  );
  RETURN OLD;
END;
$$;

CREATE TRIGGER "match_rosters_audit_trigger"
AFTER INSERT OR UPDATE OR DELETE ON "match_rosters"
FOR EACH ROW
EXECUTE FUNCTION "audit_match_roster_change"();

CREATE OR REPLACE FUNCTION "keep_ready_match_rosters_complete"()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  target_match_id UUID;
  target_status "MatchStatus";
  target_format "MatchFormat";
BEGIN
  IF TG_OP = 'DELETE' THEN
    target_match_id := OLD."match_id";
  ELSE
    target_match_id := NEW."match_id";
  END IF;

  SELECT "status", "format"
  INTO target_status, target_format
  FROM "matches"
  WHERE "id" = target_match_id;

  IF target_status = 'READY' THEN
    PERFORM "assert_match_rosters_ready"(target_match_id, target_format);
  END IF;
  RETURN NULL;
END;
$$;

CREATE CONSTRAINT TRIGGER "match_rosters_keep_ready_complete_trigger"
AFTER INSERT OR UPDATE OR DELETE ON "match_rosters"
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW
EXECUTE FUNCTION "keep_ready_match_rosters_complete"();

CREATE OR REPLACE FUNCTION "keep_ready_match_sides_complete"()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  target_match_id UUID;
  target_status "MatchStatus";
  target_format "MatchFormat";
BEGIN
  IF TG_OP = 'DELETE' THEN
    target_match_id := OLD."match_id";
  ELSE
    target_match_id := NEW."match_id";
  END IF;

  SELECT "status", "format"
  INTO target_status, target_format
  FROM "matches"
  WHERE "id" = target_match_id;

  IF target_status IN ('READY', 'LIVE') THEN
    PERFORM "assert_match_rosters_ready"(target_match_id, target_format);
  END IF;
  RETURN NULL;
END;
$$;

CREATE CONSTRAINT TRIGGER "match_sides_keep_ready_complete_trigger"
AFTER INSERT OR UPDATE OR DELETE ON "match_sides"
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW
EXECUTE FUNCTION "keep_ready_match_sides_complete"();
