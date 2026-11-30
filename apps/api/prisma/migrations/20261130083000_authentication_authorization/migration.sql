ALTER TABLE "users"
ADD COLUMN "password_hash" VARCHAR(255);

CREATE TABLE "auth_sessions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "revoked_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "auth_sessions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "auth_refresh_tokens" (
    "id" UUID NOT NULL,
    "session_id" UUID NOT NULL,
    "token_hash" CHAR(64) NOT NULL,
    "replaced_by_hash" CHAR(64),
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "revoked_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "auth_refresh_tokens_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "contact_verification_challenges" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "code_hash" CHAR(64) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "consumed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contact_verification_challenges_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "contact_verification_challenges_attempts_check" CHECK ("attempts" >= 0)
);

CREATE UNIQUE INDEX "auth_refresh_tokens_token_hash_key"
ON "auth_refresh_tokens"("token_hash");

CREATE INDEX "auth_sessions_user_id_revoked_at_idx"
ON "auth_sessions"("user_id", "revoked_at");

CREATE INDEX "auth_sessions_expires_at_idx"
ON "auth_sessions"("expires_at");

CREATE INDEX "auth_refresh_tokens_session_id_expires_at_idx"
ON "auth_refresh_tokens"("session_id", "expires_at");

CREATE INDEX "contact_verification_challenges_user_id_created_at_idx"
ON "contact_verification_challenges"("user_id", "created_at");

CREATE INDEX "contact_verification_challenges_expires_at_consumed_at_idx"
ON "contact_verification_challenges"("expires_at", "consumed_at");

ALTER TABLE "auth_sessions"
ADD CONSTRAINT "auth_sessions_user_id_fkey"
FOREIGN KEY ("user_id") REFERENCES "users"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "auth_refresh_tokens"
ADD CONSTRAINT "auth_refresh_tokens_session_id_fkey"
FOREIGN KEY ("session_id") REFERENCES "auth_sessions"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "contact_verification_challenges"
ADD CONSTRAINT "contact_verification_challenges_user_id_fkey"
FOREIGN KEY ("user_id") REFERENCES "users"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
