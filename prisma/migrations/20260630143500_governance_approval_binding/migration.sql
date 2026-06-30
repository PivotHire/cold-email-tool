-- AlterTable
ALTER TABLE "GovernanceApproval"
ADD COLUMN "token" TEXT,
ADD COLUMN "bodyHash" TEXT,
ADD COLUMN "policyVersion" TEXT,
ADD COLUMN "expiresAt" TIMESTAMP(3);

-- Backfill existing local PoC approvals defensively. In normal fresh demo
-- databases there are no rows yet, but this keeps the migration runnable
-- after earlier local testing.
UPDATE "GovernanceApproval"
SET
    "bodyHash" = 'legacy-unbound',
    "policyVersion" = 'legacy-unbound',
    "expiresAt" = NOW(),
    "token" = 'legacy-unbound-' || "id"
WHERE "token" IS NULL;

-- AlterTable
ALTER TABLE "GovernanceApproval"
ALTER COLUMN "token" SET NOT NULL,
ALTER COLUMN "bodyHash" SET NOT NULL,
ALTER COLUMN "policyVersion" SET NOT NULL,
ALTER COLUMN "expiresAt" SET NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "GovernanceApproval_token_key" ON "GovernanceApproval"("token");

-- CreateIndex
CREATE INDEX "GovernanceApproval_bodyHash_idx" ON "GovernanceApproval"("bodyHash");

-- CreateIndex
CREATE INDEX "GovernanceApproval_expiresAt_idx" ON "GovernanceApproval"("expiresAt");
