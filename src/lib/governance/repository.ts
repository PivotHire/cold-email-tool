import { prisma } from "@/lib/prisma";
import type { Prisma } from "@/generated/prisma/client";
import { buildEvidenceReport } from "./evidence";
import {
  COLD_EMAIL_SEND_ACTION,
  candidateOutreachActionId,
  governanceEventTypes,
  type CandidateOutreachAction,
  type GovernanceEventInput,
} from "./schema";
import type { ApprovalStatus, PolicyDecision } from "./policy";
import {
  createApprovalBinding,
  hashEmailBody,
  isApprovalBindingValid,
  maskEmail,
  redactedCandidateLabel,
} from "./redaction";

export const approvalStatuses = ["PENDING", "APPROVED", "REJECTED", "CANCELLED"] as const;

export class GovernanceRepositoryError extends Error {
  constructor(message: string, public readonly statusCode = 400) {
    super(message);
  }
}

export function normalizeApprovalStatus(value: string | null): ApprovalStatus | undefined {
  if (!value) return undefined;
  return approvalStatuses.includes(value as ApprovalStatus) ? (value as ApprovalStatus) : undefined;
}

export async function recordGovernanceEvent(event: GovernanceEventInput) {
  return prisma.governanceEvent.create({
    data: {
      schemaVersion: event.schemaVersion,
      runId: event.runId,
      actionId: event.actionId,
      actionType: event.actionType,
      eventType: event.eventType,
      actorUserId: event.actorUserId,
      campaignId: event.campaignId,
      emailId: event.emailId,
      contactId: event.contactId,
      payload: event.payload ? toJson(event.payload) : undefined,
    },
  });
}

export async function findApprovalByActionId(actionId: string) {
  return prisma.governanceApproval.findUnique({
    where: { actionId },
  });
}

export function approvalStatusForAction(
  approval: Awaited<ReturnType<typeof findApprovalByActionId>>,
  action: CandidateOutreachAction
): ApprovalStatus | undefined {
  if (!approval) return undefined;
  if (!isApprovalBindingValid(approval, action)) return undefined;
  return approval.status as ApprovalStatus;
}

export async function ensureApprovalRequest(
  action: CandidateOutreachAction,
  decision: PolicyDecision
) {
  const binding = createApprovalBinding(action);
  const existing = await prisma.governanceApproval.findUnique({
    where: { actionId: action.actionId },
  });

  if (
    existing &&
    existing.status !== "PENDING" &&
    isApprovalBindingValid(existing, action)
  ) {
    return existing;
  }

  if (existing) {
    return prisma.governanceApproval.update({
      where: { id: existing.id },
      data: {
        token: binding.token,
        bodyHash: binding.bodyHash,
        policyVersion: binding.policyVersion,
        expiresAt: binding.expiresAt,
        status: "PENDING",
        reason: decision.reason,
        riskScore: decision.riskScore,
        riskFlags: decision.riskFlags,
        policyDecision: toJson(decision),
        reviewedById: null,
        reviewedAt: null,
        decisionReason: null,
      },
    });
  }

  return prisma.governanceApproval.create({
    data: {
      runId: action.runId,
      actionId: action.actionId,
      actionType: action.actionType,
      token: binding.token,
      bodyHash: binding.bodyHash,
      policyVersion: binding.policyVersion,
      expiresAt: binding.expiresAt,
      status: "PENDING",
      reason: decision.reason,
      riskScore: decision.riskScore,
      riskFlags: decision.riskFlags,
      policyDecision: toJson(decision),
      requestedById: action.actor.userId,
      campaignId: action.campaignId,
      emailId: action.emailId,
      contactId: action.contact.id,
    },
  });
}

export async function listApprovalQueue(status?: ApprovalStatus) {
  const approvals = await prisma.governanceApproval.findMany({
    where: status ? { status } : undefined,
    include: {
      campaign: { select: { id: true, name: true, status: true } },
      contact: { select: { id: true, name: true, email: true, company: true, title: true } },
      email: { select: { id: true, subject: true, body: true, status: true } },
      requestedBy: { select: { id: true, name: true, email: true } },
      reviewedBy: { select: { id: true, name: true, email: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return approvals.map((approval) => ({
    id: approval.id,
    runId: approval.runId,
    actionId: approval.actionId,
    actionType: approval.actionType,
    status: approval.status,
    reason: approval.reason,
    riskScore: approval.riskScore,
    riskFlags: approval.riskFlags,
    policyDecision: approval.policyDecision,
    policyVersion: approval.policyVersion,
    bodyHash: approval.bodyHash,
    expiresAt: approval.expiresAt,
    createdAt: approval.createdAt,
    updatedAt: approval.updatedAt,
    campaign: approval.campaign,
    candidate: {
      id: approval.contact.id,
      label: redactedCandidateLabel(approval.contact.id),
      maskedEmail: maskEmail(approval.contact.email),
    },
    email: {
      id: approval.email.id,
      subject: approval.email.subject,
      status: approval.email.status,
      bodyHash: approval.bodyHash,
      bodyLength: approval.email.body.length,
      body: "[redacted]",
    },
    requestedBy: {
      id: approval.requestedBy.id,
      name: approval.requestedBy.name,
    },
    reviewedBy: approval.reviewedBy
      ? {
          id: approval.reviewedBy.id,
          name: approval.reviewedBy.name,
        }
      : null,
  }));
}

export async function decideApproval(input: {
  approvalId: string;
  reviewerUserId: string;
  decision: "approve" | "reject";
  reason?: string;
}) {
  return prisma.$transaction(async (tx) => {
    const approval = await tx.governanceApproval.findUnique({
      where: { id: input.approvalId },
    });

    if (!approval) {
      throw new GovernanceRepositoryError("Approval request not found.", 404);
    }

    if (approval.status !== "PENDING") {
      throw new GovernanceRepositoryError(`Approval request is already ${approval.status}.`, 409);
    }

    if (input.decision === "approve" && approval.expiresAt.getTime() <= Date.now()) {
      throw new GovernanceRepositoryError("Approval token has expired.", 409);
    }

    const status = input.decision === "approve" ? "APPROVED" : "REJECTED";
    const updated = await tx.governanceApproval.update({
      where: { id: input.approvalId },
      data: {
        status,
        reviewedById: input.reviewerUserId,
        reviewedAt: new Date(),
        decisionReason: input.reason ?? null,
      },
    });

    await tx.governanceEvent.create({
      data: {
        runId: approval.runId,
        actionId: approval.actionId,
        actionType: approval.actionType,
        eventType:
          input.decision === "approve"
            ? governanceEventTypes.approvalGranted
            : governanceEventTypes.approvalRejected,
        actorUserId: input.reviewerUserId,
        campaignId: approval.campaignId,
        emailId: approval.emailId,
        contactId: approval.contactId,
        payload: toJson({
          approvalId: approval.id,
          status,
          policyVersion: approval.policyVersion,
          bodyHash: approval.bodyHash,
          expiresAt: approval.expiresAt.toISOString(),
          reason: input.reason ?? null,
        }),
      },
    });

    return updated;
  });
}

export async function listAuditEvents(input: {
  actionId?: string;
  runId?: string;
  campaignId?: string;
  emailId?: string;
  contactId?: string;
  take?: number;
}) {
  return prisma.governanceEvent.findMany({
    where: {
      actionId: input.actionId,
      runId: input.runId,
      campaignId: input.campaignId,
      emailId: input.emailId,
      contactId: input.contactId,
    },
    orderBy: { createdAt: "asc" },
    take: input.take ?? 200,
  });
}

export async function createEvidenceReportForEmail(input: {
  emailId: string;
  generatedByUserId: string;
}) {
  const email = await prisma.email.findUnique({
    where: { id: input.emailId },
    include: {
      campaign: { select: { id: true, name: true } },
      contact: { select: { id: true, name: true, email: true, company: true, title: true } },
    },
  });

  if (!email) {
    throw new GovernanceRepositoryError("Email not found.", 404);
  }

  const approval = await prisma.governanceApproval.findUnique({
    where: {
      emailId_actionType: {
        emailId: input.emailId,
        actionType: COLD_EMAIL_SEND_ACTION,
      },
    },
    include: {
      requestedBy: { select: { name: true, email: true } },
      reviewedBy: { select: { name: true, email: true } },
    },
  });

  const events = await prisma.governanceEvent.findMany({
    where: { emailId: input.emailId },
    orderBy: { createdAt: "asc" },
  });

  const generatedAt = new Date();
  const report = buildEvidenceReport({
    generatedAt,
    campaign: email.campaign,
    contact: email.contact,
    email: {
      id: email.id,
      subject: email.subject,
      body: email.body,
      status: email.status,
      sentAt: email.sentAt,
    },
    approval: approval
      ? {
          id: approval.id,
          status: approval.status,
          reason: approval.reason,
          riskScore: approval.riskScore,
          riskFlags: approval.riskFlags,
          policyVersion: approval.policyVersion,
          bodyHash: approval.bodyHash,
          expiresAt: approval.expiresAt,
          requestedBy: approval.requestedBy.name,
          reviewedBy: approval.reviewedBy?.name ?? null,
          reviewedAt: approval.reviewedAt,
          decisionReason: approval.decisionReason,
        }
      : null,
    events: events.map((event) => ({
      id: event.id,
      eventType: event.eventType,
      createdAt: event.createdAt,
      payload: event.payload,
    })),
  });

  const saved = await prisma.governanceEvidenceReport.create({
    data: {
      format: "MARKDOWN",
      title: report.title,
      content: report.content,
      payload: toJson(report.payload),
      generatedById: input.generatedByUserId,
      approvalId: approval?.id,
      campaignId: email.campaignId,
      emailId: email.id,
      contactId: email.contactId,
    },
  });

  await prisma.governanceEvent.create({
    data: {
      runId: approval?.runId ?? `evidence:${input.emailId}:${generatedAt.toISOString()}`,
      actionId: approval?.actionId ?? candidateOutreachActionId(input.emailId),
      actionType: COLD_EMAIL_SEND_ACTION,
      eventType: governanceEventTypes.evidenceGenerated,
      actorUserId: input.generatedByUserId,
      campaignId: email.campaignId,
      emailId: email.id,
      contactId: email.contactId,
      payload: toJson({
        reportId: saved.id,
        title: saved.title,
        format: saved.format,
        bodyHash: approval?.bodyHash ?? hashEmailBody(email.body),
        policyVersion: approval?.policyVersion ?? null,
      }),
    },
  });

  return {
    ...saved,
    content: report.content,
    payload: report.payload,
  };
}

export async function listEvidenceReports(input: {
  emailId?: string;
  campaignId?: string;
  take?: number;
}) {
  return prisma.governanceEvidenceReport.findMany({
    where: {
      emailId: input.emailId,
      campaignId: input.campaignId,
    },
    select: {
      id: true,
      format: true,
      title: true,
      content: true,
      payload: true,
      campaignId: true,
      emailId: true,
      contactId: true,
      approvalId: true,
      createdAt: true,
    },
    orderBy: { createdAt: "desc" },
    take: input.take ?? 50,
  });
}

function toJson(value: unknown): Prisma.InputJsonValue {
  return value as Prisma.InputJsonValue;
}
