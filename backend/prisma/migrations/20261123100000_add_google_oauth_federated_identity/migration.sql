-- AlterTable
ALTER TABLE "users" ALTER COLUMN "password_hash" DROP NOT NULL;

-- CreateTable
CREATE TABLE IF NOT EXISTS "federated_identities" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "provider" VARCHAR(50) NOT NULL,
    "provider_subject" VARCHAR(255) NOT NULL,
    "provider_email" VARCHAR(255) NOT NULL,
    "email_verified" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    "last_authenticated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "federated_identities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "oauth_transactions" (
    "id" UUID NOT NULL,
    "state_hash" VARCHAR(64) NOT NULL,
    "nonce" VARCHAR(128) NOT NULL,
    "code_verifier_encrypted" TEXT NOT NULL,
    "provider" VARCHAR(50) NOT NULL,
    "target_user_id" UUID,
    "redirect_uri" VARCHAR(512) NOT NULL,
    "app_redirect_url" VARCHAR(512),
    "consumed" BOOLEAN NOT NULL DEFAULT false,
    "expires_at" TIMESTAMPTZ NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "oauth_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "federated_identities_user_id_idx" ON "federated_identities"("user_id");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "federated_identities_provider_provider_email_idx" ON "federated_identities"("provider", "provider_email");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "federated_identities_provider_provider_subject_key" ON "federated_identities"("provider", "provider_subject");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "oauth_transactions_state_hash_key" ON "oauth_transactions"("state_hash");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "oauth_transactions_state_hash_idx" ON "oauth_transactions"("state_hash");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "oauth_transactions_expires_at_idx" ON "oauth_transactions"("expires_at");

-- AddForeignKey
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'federated_identities_user_id_fkey'
    ) THEN
        ALTER TABLE "federated_identities" ADD CONSTRAINT "federated_identities_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;
