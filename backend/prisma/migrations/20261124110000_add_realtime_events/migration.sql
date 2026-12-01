-- CreateTable
CREATE TABLE IF NOT EXISTS "realtime_events" (
    "id" UUID NOT NULL,
    "event_id" VARCHAR(128) NOT NULL,
    "project_id" UUID NOT NULL,
    "seq" INTEGER NOT NULL,
    "event_type" VARCHAR(100) NOT NULL,
    "payload" JSONB NOT NULL,
    "status" VARCHAR(50) NOT NULL DEFAULT 'PENDING',
    "published_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "realtime_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "realtime_events_event_id_key" ON "realtime_events"("event_id");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "realtime_events_project_id_seq_key" ON "realtime_events"("project_id", "seq");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "realtime_events_project_id_status_idx" ON "realtime_events"("project_id", "status");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "realtime_events_project_id_created_at_idx" ON "realtime_events"("project_id", "created_at");

-- AddForeignKey
DO $$ BEGIN
    ALTER TABLE "realtime_events" ADD CONSTRAINT "realtime_events_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;
