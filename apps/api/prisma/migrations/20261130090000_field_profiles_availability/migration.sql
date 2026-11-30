ALTER TYPE "UserRoleType" ADD VALUE IF NOT EXISTS 'FIELD_OWNER';

ALTER TABLE "fields"
ADD COLUMN "city" VARCHAR(80),
ADD COLUMN "description" VARCHAR(1000);

ALTER TABLE "field_formats"
ADD COLUMN "price_amount_minor" BIGINT NOT NULL DEFAULT 0,
ADD COLUMN "currency" CHAR(3) NOT NULL DEFAULT 'YER',
ADD COLUMN "is_active" BOOLEAN NOT NULL DEFAULT TRUE;

UPDATE "field_formats" SET "is_active" = FALSE;

ALTER TABLE "field_formats"
ALTER COLUMN "price_amount_minor" DROP DEFAULT;

ALTER TABLE "field_formats"
ADD CONSTRAINT "field_formats_price_check"
CHECK (NOT "is_active" OR "price_amount_minor" > 0);

CREATE TABLE "field_schedules" (
    "id" UUID NOT NULL,
    "field_id" UUID NOT NULL,
    "weekday" INTEGER NOT NULL,
    "opens_at" TIME(0) NOT NULL,
    "closes_at" TIME(0) NOT NULL,

    CONSTRAINT "field_schedules_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "field_schedules_weekday_check" CHECK ("weekday" BETWEEN 0 AND 6),
    CONSTRAINT "field_schedules_time_range_check" CHECK ("opens_at" < "closes_at")
);

CREATE UNIQUE INDEX "field_schedules_field_id_weekday_opens_at_key"
ON "field_schedules"("field_id", "weekday", "opens_at");

CREATE INDEX "field_schedules_field_id_weekday_idx"
ON "field_schedules"("field_id", "weekday");

CREATE TABLE "field_closures" (
    "id" UUID NOT NULL,
    "field_id" UUID NOT NULL,
    "starts_at" TIMESTAMPTZ(6) NOT NULL,
    "ends_at" TIMESTAMPTZ(6) NOT NULL,
    "reason" VARCHAR(500),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "field_closures_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "field_closures_time_range_check" CHECK ("starts_at" < "ends_at")
);

CREATE INDEX "field_closures_field_id_starts_at_ends_at_idx"
ON "field_closures"("field_id", "starts_at", "ends_at");

ALTER TABLE "field_schedules"
ADD CONSTRAINT "field_schedules_field_id_fkey"
FOREIGN KEY ("field_id") REFERENCES "fields"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "field_closures"
ADD CONSTRAINT "field_closures_field_id_fkey"
FOREIGN KEY ("field_id") REFERENCES "fields"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE UNIQUE INDEX "field_slots_field_id_format_starts_at_key"
ON "field_slots"("field_id", "format", "starts_at");
