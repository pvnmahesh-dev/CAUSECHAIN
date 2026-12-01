-- Migration: 20261124150000_add_durable_orphan_storage_objects
-- Description: Creates orphan_storage_objects table and OrphanObjectStatus enum for crash-durable R2 reconciliation
-- Authoritative Schema: Strictly aligns with Prisma OrphanStorageObject model

-- Step 1: Create the OrphanObjectStatus enum
CREATE TYPE "OrphanObjectStatus" AS ENUM ('DETECTED', 'CLAIMED', 'RECONCILING', 'RESOLVED', 'RETRY_PENDING', 'QUARANTINED');

-- Step 2: Create the orphan_storage_objects table
CREATE TABLE "orphan_storage_objects" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "provider" VARCHAR(50) NOT NULL DEFAULT 'r2',
    "bucket" VARCHAR(100) NOT NULL,
    "object_key" VARCHAR(500) NOT NULL,
    "project_id" UUID,
    "evidence_id" UUID,
    "expected_sha256" VARCHAR(64) NOT NULL,
    "actual_sha256" VARCHAR(64),
    "object_size_bytes" BIGINT NOT NULL DEFAULT 0,
    "status" "OrphanObjectStatus" NOT NULL DEFAULT 'DETECTED',
    "detected_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_attempt_at" TIMESTAMPTZ,
    "next_attempt_at" TIMESTAMPTZ,
    "attempt_count" INTEGER NOT NULL DEFAULT 0,
    "lease_owner" VARCHAR(100),
    "lease_expires_at" TIMESTAMPTZ,
    "fencing_token" INTEGER NOT NULL DEFAULT 1,
    "last_error_code" VARCHAR(100),
    "last_error_message" TEXT,
    "resolved_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "orphan_storage_objects_pkey" PRIMARY KEY ("id")
);

-- Step 3: Create unique constraint on provider, bucket, and object_key to prevent duplicate tracking
CREATE UNIQUE INDEX "idx_orphan_storage_provider_bucket_key" ON "orphan_storage_objects"("provider", "bucket", "object_key");

-- Step 4: Create acceleration indexes for reconciliation scheduling, status filtering, and lease recovery
CREATE INDEX "idx_orphan_storage_status_next_attempt" ON "orphan_storage_objects"("status", "next_attempt_at");
CREATE INDEX "idx_orphan_storage_status_detected" ON "orphan_storage_objects"("status", "detected_at");
CREATE INDEX "idx_orphan_storage_lease_recovery" ON "orphan_storage_objects"("lease_owner", "lease_expires_at");
