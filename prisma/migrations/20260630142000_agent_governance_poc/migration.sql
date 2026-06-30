-- CreateEnum
CREATE TYPE "GovernanceApprovalStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "GovernanceEvidenceFormat" AS ENUM ('MARKDOWN', 'JSON');

-- CreateTable
CREATE TABLE "GovernanceEvent" (
    "id" TEXT NOT NULL,
    "schemaVersion" TEXT NOT NULL DEFAULT 'pivothire.governance.event.v1',
    "runId" TEXT NOT NULL,
    "actionId" TEXT NOT NULL,
    "actionType" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "actorUserId" TEXT,
    "campaignId" TEXT,
    "emailId" TEXT,
    "contactId" TEXT,
    "payload" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GovernanceEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GovernanceApproval" (
    "id" TEXT NOT NULL,
    "runId" TEXT NOT NULL,
    "actionId" TEXT NOT NULL,
    "actionType" TEXT NOT NULL,
    "status" "GovernanceApprovalStatus" NOT NULL DEFAULT 'PENDING',
    "reason" TEXT NOT NULL,
    "riskScore" INTEGER NOT NULL DEFAULT 0,
    "riskFlags" TEXT[],
    "policyDecision" JSONB NOT NULL,
    "requestedById" TEXT NOT NULL,
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "decisionReason" TEXT,
    "campaignId" TEXT NOT NULL,
    "emailId" TEXT NOT NULL,
    "contactId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GovernanceApproval_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GovernanceEvidenceReport" (
    "id" TEXT NOT NULL,
    "format" "GovernanceEvidenceFormat" NOT NULL DEFAULT 'MARKDOWN',
    "title" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "generatedById" TEXT,
    "approvalId" TEXT,
    "campaignId" TEXT,
    "emailId" TEXT,
    "contactId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GovernanceEvidenceReport_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "GovernanceEvent_runId_createdAt_idx" ON "GovernanceEvent"("runId", "createdAt");

-- CreateIndex
CREATE INDEX "GovernanceEvent_actionId_createdAt_idx" ON "GovernanceEvent"("actionId", "createdAt");

-- CreateIndex
CREATE INDEX "GovernanceEvent_eventType_createdAt_idx" ON "GovernanceEvent"("eventType", "createdAt");

-- CreateIndex
CREATE INDEX "GovernanceEvent_campaignId_createdAt_idx" ON "GovernanceEvent"("campaignId", "createdAt");

-- CreateIndex
CREATE INDEX "GovernanceEvent_emailId_createdAt_idx" ON "GovernanceEvent"("emailId", "createdAt");

-- CreateIndex
CREATE INDEX "GovernanceEvent_contactId_createdAt_idx" ON "GovernanceEvent"("contactId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "GovernanceApproval_actionId_key" ON "GovernanceApproval"("actionId");

-- CreateIndex
CREATE UNIQUE INDEX "GovernanceApproval_emailId_actionType_key" ON "GovernanceApproval"("emailId", "actionType");

-- CreateIndex
CREATE INDEX "GovernanceApproval_runId_createdAt_idx" ON "GovernanceApproval"("runId", "createdAt");

-- CreateIndex
CREATE INDEX "GovernanceApproval_status_createdAt_idx" ON "GovernanceApproval"("status", "createdAt");

-- CreateIndex
CREATE INDEX "GovernanceApproval_campaignId_status_idx" ON "GovernanceApproval"("campaignId", "status");

-- CreateIndex
CREATE INDEX "GovernanceApproval_contactId_createdAt_idx" ON "GovernanceApproval"("contactId", "createdAt");

-- CreateIndex
CREATE INDEX "GovernanceEvidenceReport_emailId_createdAt_idx" ON "GovernanceEvidenceReport"("emailId", "createdAt");

-- CreateIndex
CREATE INDEX "GovernanceEvidenceReport_campaignId_createdAt_idx" ON "GovernanceEvidenceReport"("campaignId", "createdAt");

-- CreateIndex
CREATE INDEX "GovernanceEvidenceReport_approvalId_createdAt_idx" ON "GovernanceEvidenceReport"("approvalId", "createdAt");

-- AddForeignKey
ALTER TABLE "GovernanceEvent" ADD CONSTRAINT "GovernanceEvent_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GovernanceEvent" ADD CONSTRAINT "GovernanceEvent_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GovernanceEvent" ADD CONSTRAINT "GovernanceEvent_emailId_fkey" FOREIGN KEY ("emailId") REFERENCES "Email"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GovernanceEvent" ADD CONSTRAINT "GovernanceEvent_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "Contact"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GovernanceApproval" ADD CONSTRAINT "GovernanceApproval_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GovernanceApproval" ADD CONSTRAINT "GovernanceApproval_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GovernanceApproval" ADD CONSTRAINT "GovernanceApproval_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GovernanceApproval" ADD CONSTRAINT "GovernanceApproval_emailId_fkey" FOREIGN KEY ("emailId") REFERENCES "Email"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GovernanceApproval" ADD CONSTRAINT "GovernanceApproval_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "Contact"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GovernanceEvidenceReport" ADD CONSTRAINT "GovernanceEvidenceReport_generatedById_fkey" FOREIGN KEY ("generatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GovernanceEvidenceReport" ADD CONSTRAINT "GovernanceEvidenceReport_approvalId_fkey" FOREIGN KEY ("approvalId") REFERENCES "GovernanceApproval"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GovernanceEvidenceReport" ADD CONSTRAINT "GovernanceEvidenceReport_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GovernanceEvidenceReport" ADD CONSTRAINT "GovernanceEvidenceReport_emailId_fkey" FOREIGN KEY ("emailId") REFERENCES "Email"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GovernanceEvidenceReport" ADD CONSTRAINT "GovernanceEvidenceReport_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "Contact"("id") ON DELETE SET NULL ON UPDATE CASCADE;
