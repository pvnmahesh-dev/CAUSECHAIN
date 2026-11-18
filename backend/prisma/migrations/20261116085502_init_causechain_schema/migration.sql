-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'ARCHITECT', 'REVIEWER', 'VIEWER');

-- CreateEnum
CREATE TYPE "ProjectStatus" AS ENUM ('ACTIVE', 'IN_REVIEW', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "DecisionStatus" AS ENUM ('DRAFT', 'UNDER_REVIEW', 'APPROVED', 'CONTESTED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "DecisionPriority" AS ENUM ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW');

-- CreateEnum
CREATE TYPE "DecisionCategory" AS ENUM ('ARCHITECTURE', 'INFRASTRUCTURE', 'SECURITY', 'DATA', 'AI_ML', 'COMPLIANCE');

-- CreateEnum
CREATE TYPE "ReviewStatus" AS ENUM ('PENDING', 'APPROVED', 'FLAGGED');

-- CreateEnum
CREATE TYPE "AssumptionStatus" AS ENUM ('VALID', 'UNTESTED', 'INVALIDATED');

-- CreateEnum
CREATE TYPE "RelationshipType" AS ENUM ('SUPPORTS', 'CONTRADICTS', 'DEPENDS_ON', 'LEADS_TO', 'ALTERNATIVE_TO');

-- CreateEnum
CREATE TYPE "RecommendationLevel" AS ENUM ('RECOMMENDED', 'VIABLE', 'DISCOURAGED');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "password_hash" VARCHAR(255) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "avatar_url" VARCHAR(512),
    "role" "UserRole" NOT NULL DEFAULT 'ARCHITECT',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refresh_tokens" (
    "id" UUID NOT NULL,
    "token_hash" VARCHAR(64) NOT NULL,
    "user_id" UUID NOT NULL,
    "family_id" UUID NOT NULL,
    "revoked" BOOLEAN NOT NULL DEFAULT false,
    "replaced_by" UUID,
    "expires_at" TIMESTAMPTZ NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "projects" (
    "id" UUID NOT NULL,
    "slug" VARCHAR(100) NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "description" TEXT NOT NULL,
    "category" VARCHAR(100) NOT NULL,
    "status" "ProjectStatus" NOT NULL DEFAULT 'ACTIVE',
    "health_score" INTEGER NOT NULL DEFAULT 100,
    "owner_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "projects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project_members" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role_title" VARCHAR(100) NOT NULL DEFAULT 'Contributor',
    "joined_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "project_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "decisions" (
    "id" UUID NOT NULL,
    "code" VARCHAR(20) NOT NULL,
    "title" VARCHAR(255) NOT NULL,
    "description" TEXT NOT NULL,
    "category" "DecisionCategory" NOT NULL DEFAULT 'ARCHITECTURE',
    "status" "DecisionStatus" NOT NULL DEFAULT 'DRAFT',
    "priority" "DecisionPriority" NOT NULL DEFAULT 'MEDIUM',
    "risk_score" INTEGER NOT NULL DEFAULT 0,
    "reasoning" TEXT NOT NULL,
    "expected_outcome" TEXT NOT NULL,
    "actual_outcome" TEXT,
    "project_id" UUID NOT NULL,
    "author_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "decisions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "decision_reviewers" (
    "id" UUID NOT NULL,
    "decision_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "status" "ReviewStatus" NOT NULL DEFAULT 'PENDING',
    "feedback" TEXT,
    "reviewed_at" TIMESTAMPTZ,

    CONSTRAINT "decision_reviewers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "assumptions" (
    "id" UUID NOT NULL,
    "decision_id" UUID NOT NULL,
    "statement" TEXT NOT NULL,
    "status" "AssumptionStatus" NOT NULL DEFAULT 'VALID',
    "validation_criteria" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "assumptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "alternatives" (
    "id" UUID NOT NULL,
    "decision_id" UUID NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "pros" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "cons" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "rejection_reason" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "alternatives_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "decision_relationships" (
    "id" UUID NOT NULL,
    "source_decision_id" UUID NOT NULL,
    "target_decision_id" UUID NOT NULL,
    "type" "RelationshipType" NOT NULL DEFAULT 'LEADS_TO',
    "rationale" TEXT,
    "weight" DOUBLE PRECISION NOT NULL DEFAULT 1.0,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "decision_relationships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "decision_evidence_refs" (
    "id" UUID NOT NULL,
    "decision_id" UUID NOT NULL,
    "mongo_evidence_id" VARCHAR(36) NOT NULL,
    "checksum_sha256" VARCHAR(64) NOT NULL,
    "reference_type" VARCHAR(50) NOT NULL DEFAULT 'primary_proof',
    "relevance_score" INTEGER NOT NULL DEFAULT 100,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "decision_evidence_refs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "decision_revisions" (
    "id" UUID NOT NULL,
    "decision_id" UUID NOT NULL,
    "version" VARCHAR(20) NOT NULL,
    "change_summary" TEXT NOT NULL,
    "snapshot" JSONB NOT NULL,
    "reasoning_diff" JSONB,
    "author_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "decision_revisions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scenarios" (
    "id" UUID NOT NULL,
    "decision_id" UUID NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "description" TEXT NOT NULL,
    "divergence_point" VARCHAR(255) NOT NULL,
    "impact_score" INTEGER NOT NULL DEFAULT 50,
    "risk_assessment" TEXT NOT NULL,
    "estimated_cost_change" VARCHAR(100) NOT NULL,
    "pros" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "cons" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "recommendation_level" "RecommendationLevel" NOT NULL DEFAULT 'VIABLE',
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "scenarios_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tags" (
    "id" UUID NOT NULL,
    "name" VARCHAR(50) NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tags_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "decision_tags" (
    "decision_id" UUID NOT NULL,
    "tag_id" UUID NOT NULL,

    CONSTRAINT "decision_tags_pkey" PRIMARY KEY ("decision_id","tag_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "users_email_idx" ON "users"("email");

-- CreateIndex
CREATE INDEX "users_role_idx" ON "users"("role");

-- CreateIndex
CREATE UNIQUE INDEX "refresh_tokens_token_hash_key" ON "refresh_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "refresh_tokens_user_id_idx" ON "refresh_tokens"("user_id");

-- CreateIndex
CREATE INDEX "refresh_tokens_family_id_idx" ON "refresh_tokens"("family_id");

-- CreateIndex
CREATE UNIQUE INDEX "projects_slug_key" ON "projects"("slug");

-- CreateIndex
CREATE INDEX "projects_owner_id_idx" ON "projects"("owner_id");

-- CreateIndex
CREATE INDEX "projects_status_idx" ON "projects"("status");

-- CreateIndex
CREATE INDEX "project_members_user_id_idx" ON "project_members"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "project_members_project_id_user_id_key" ON "project_members"("project_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "decisions_code_key" ON "decisions"("code");

-- CreateIndex
CREATE INDEX "decisions_project_id_status_idx" ON "decisions"("project_id", "status");

-- CreateIndex
CREATE INDEX "decisions_author_id_idx" ON "decisions"("author_id");

-- CreateIndex
CREATE INDEX "decisions_code_idx" ON "decisions"("code");

-- CreateIndex
CREATE INDEX "decisions_category_idx" ON "decisions"("category");

-- CreateIndex
CREATE INDEX "decisions_priority_idx" ON "decisions"("priority");

-- CreateIndex
CREATE INDEX "decision_reviewers_user_id_idx" ON "decision_reviewers"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "decision_reviewers_decision_id_user_id_key" ON "decision_reviewers"("decision_id", "user_id");

-- CreateIndex
CREATE INDEX "assumptions_decision_id_idx" ON "assumptions"("decision_id");

-- CreateIndex
CREATE INDEX "alternatives_decision_id_idx" ON "alternatives"("decision_id");

-- CreateIndex
CREATE INDEX "decision_relationships_source_decision_id_idx" ON "decision_relationships"("source_decision_id");

-- CreateIndex
CREATE INDEX "decision_relationships_target_decision_id_idx" ON "decision_relationships"("target_decision_id");

-- CreateIndex
CREATE INDEX "decision_relationships_type_idx" ON "decision_relationships"("type");

-- CreateIndex
CREATE UNIQUE INDEX "decision_relationships_source_decision_id_target_decision_i_key" ON "decision_relationships"("source_decision_id", "target_decision_id", "type");

-- CreateIndex
CREATE INDEX "decision_evidence_refs_decision_id_idx" ON "decision_evidence_refs"("decision_id");

-- CreateIndex
CREATE INDEX "decision_evidence_refs_mongo_evidence_id_idx" ON "decision_evidence_refs"("mongo_evidence_id");

-- CreateIndex
CREATE INDEX "decision_evidence_refs_checksum_sha256_idx" ON "decision_evidence_refs"("checksum_sha256");

-- CreateIndex
CREATE UNIQUE INDEX "decision_evidence_refs_decision_id_mongo_evidence_id_key" ON "decision_evidence_refs"("decision_id", "mongo_evidence_id");

-- CreateIndex
CREATE INDEX "decision_revisions_decision_id_idx" ON "decision_revisions"("decision_id");

-- CreateIndex
CREATE UNIQUE INDEX "decision_revisions_decision_id_version_key" ON "decision_revisions"("decision_id", "version");

-- CreateIndex
CREATE INDEX "scenarios_decision_id_idx" ON "scenarios"("decision_id");

-- CreateIndex
CREATE UNIQUE INDEX "tags_name_key" ON "tags"("name");

-- CreateIndex
CREATE INDEX "decision_tags_tag_id_idx" ON "decision_tags"("tag_id");

-- AddForeignKey
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "projects" ADD CONSTRAINT "projects_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_members" ADD CONSTRAINT "project_members_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_members" ADD CONSTRAINT "project_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "decisions" ADD CONSTRAINT "decisions_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "decisions" ADD CONSTRAINT "decisions_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "decision_reviewers" ADD CONSTRAINT "decision_reviewers_decision_id_fkey" FOREIGN KEY ("decision_id") REFERENCES "decisions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "decision_reviewers" ADD CONSTRAINT "decision_reviewers_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assumptions" ADD CONSTRAINT "assumptions_decision_id_fkey" FOREIGN KEY ("decision_id") REFERENCES "decisions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alternatives" ADD CONSTRAINT "alternatives_decision_id_fkey" FOREIGN KEY ("decision_id") REFERENCES "decisions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "decision_relationships" ADD CONSTRAINT "decision_relationships_source_decision_id_fkey" FOREIGN KEY ("source_decision_id") REFERENCES "decisions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "decision_relationships" ADD CONSTRAINT "decision_relationships_target_decision_id_fkey" FOREIGN KEY ("target_decision_id") REFERENCES "decisions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "decision_evidence_refs" ADD CONSTRAINT "decision_evidence_refs_decision_id_fkey" FOREIGN KEY ("decision_id") REFERENCES "decisions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "decision_revisions" ADD CONSTRAINT "decision_revisions_decision_id_fkey" FOREIGN KEY ("decision_id") REFERENCES "decisions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "decision_revisions" ADD CONSTRAINT "decision_revisions_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scenarios" ADD CONSTRAINT "scenarios_decision_id_fkey" FOREIGN KEY ("decision_id") REFERENCES "decisions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scenarios" ADD CONSTRAINT "scenarios_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "decision_tags" ADD CONSTRAINT "decision_tags_decision_id_fkey" FOREIGN KEY ("decision_id") REFERENCES "decisions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "decision_tags" ADD CONSTRAINT "decision_tags_tag_id_fkey" FOREIGN KEY ("tag_id") REFERENCES "tags"("id") ON DELETE CASCADE ON UPDATE CASCADE;
