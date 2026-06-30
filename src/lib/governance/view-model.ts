import { createHash } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import type {
  ApprovalRequest,
  ApprovalStatus,
  AuditEvent,
  GovernanceSnapshot,
  RiskLevel,
  TimelineStatus,
} from "@/lib/governance";

type ApprovalQueueItem = Prisma.GovernanceApprovalGetPayload<{
  include: {
    campaign: { select: { id: true; name: true; status: true } };
    contact: {
      select: {
        id: true;
        name: true;
        email: true;
        company: true;
        title: true;
        segment: true;
      };
    };
    email: { select: { id: true; subject: true; body: true; status: true } };
    requestedBy: { select: { id: true; name: true; email: true } };
    reviewedBy: { select: { id: true; name: true; email: true } };
  };
}>;

type AuditEventItem = Prisma.GovernanceEventGetPayload<object>;

export function buildGovernanceSnapshot(input: {
  approvals: ApprovalQueueItem[];
  events: AuditEventItem[];
  generatedAt?: Date;
}): GovernanceSnapshot {
  const generatedAt = input.generatedAt ?? new Date();
  const firstPolicy = input.approvals[0]?.policyDecision;

  return {
    approvals: input.approvals.map(toApprovalRequest),
    auditEvents: input.events.map(toAuditEvent),
    evidence: {
      reportId: `evidence_${generatedAt.toISOString()}`,
      generatedAt: generatedAt.toISOString(),
      policyVersion: getPolicyVersion(firstPolicy),
      retention: "Local demo store only",
      scope: "Candidate email send approval, audit replay, and evidence export",
      redactionMode: "default_redacted",
    },
  };
}

function toApprovalRequest(approval: ApprovalQueueItem): ApprovalRequest {
  const policyVersion = getPolicyVersion(approval.policyDecision);
  const bodyHash = hash(approval.email.body);
  const candidateHash = hash(approval.contact.id);
  const paramsHash = hash(
    JSON.stringify({
      actionId: approval.actionId,
      actionType: approval.actionType,
      candidateId: approval.contact.id,
      emailId: approval.email.id,
      subject: approval.email.subject,
      bodyHash,
    })
  );
  const actionHash = hash(
    JSON.stringify({
      actionId: approval.actionId,
      actionType: approval.actionType,
      candidateHash,
      bodyHash,
      policyVersion,
    })
  );
  const approvalExpiresAt = new Date(
    approval.createdAt.getTime() + 15 * 60 * 1000
  ).toISOString();
  const tokenFingerprint = fingerprint(
    JSON.stringify({
      actionId: approval.actionId,
      candidateId: approval.contact.id,
      bodyHash,
      policyVersion,
      approvalExpiresAt,
    })
  );

  return {
    id: approval.id,
    runId: approval.runId,
    campaignId: approval.campaign.id,
    campaignName: approval.campaign.name,
    action: approval.actionType,
    status: toApprovalStatus(approval.status),
    riskLevel: toRiskLevel(approval.riskScore),
    requestedAt: approval.createdAt.toISOString(),
    requestedBy: "Governance backend",
    policyName: policyVersion,
    policyVersion,
    policyDecision: getPolicyEffect(approval.policyDecision),
    candidate: {
      id: approval.contact.id,
      displayLabel: shortEntityLabel("Candidate", approval.contact.id),
      maskedEmail: maskEmail(approval.contact.email),
      companyLabel: shortEntityLabel("Company", approval.contact.company),
      roleLabel: approval.contact.title ? "Candidate role" : "Unknown role",
      segment: approval.contact.segment,
      redactionMode: "default_redacted",
    },
    subject: approval.email.subject,
    redactedPreview:
      "Email body is redacted by default. Use body hash and approval token evidence to replay integrity.",
    untrustedCandidateContent: [
      "Candidate-provided resume, notes, replies, and scraped profile content are treated as untrusted input and redacted by default.",
    ],
    candidateHash: `sha256:${candidateHash}`,
    bodyHash: `sha256:${bodyHash}`,
    paramsHash: `sha256:${paramsHash}`,
    actionHash: `sha256:${actionHash}`,
    approvalTokenFingerprint: tokenFingerprint,
    approvalExpiresAt,
    redactionNotice:
      "Default redacted: raw name, email address, original body, resume text, and notes are hidden.",
    reasons: [
      approval.reason,
      ...approval.riskFlags.map((flag) => `Risk flag: ${flag}`),
    ],
    piiFields: [
      "candidate.name",
      "candidate.email",
      "candidate.company",
      "candidate.title",
      "email.body",
    ],
    approver: approval.reviewedBy ? "Reviewer" : undefined,
    decidedAt: approval.reviewedAt?.toISOString(),
  };
}

function toAuditEvent(event: AuditEventItem): AuditEvent {
  return {
    id: event.id,
    runId: event.runId,
    occurredAt: event.createdAt.toISOString(),
    type: event.eventType,
    title: titleForEvent(event.eventType),
    actor: event.actorUserId ? "Authenticated user" : "Governance system",
    status: statusForEvent(event.eventType),
    summary: summaryForEvent(event.eventType),
    evidence: [
      { label: "Action", value: event.actionType },
      { label: "Action ID", value: event.actionId },
    ],
  };
}

function getPolicyVersion(value: Prisma.JsonValue | null | undefined): string {
  const policy = asRecord(value);
  const policyId = policy?.policyId;
  return typeof policyId === "string" ? policyId : "cold-email-candidate-outreach-v1";
}

function getPolicyEffect(
  value: Prisma.JsonValue | null | undefined
): "allow" | "deny" | "require_approval" | "log_only" {
  const policy = asRecord(value);
  const effect = policy?.effect;
  if (
    effect === "allow" ||
    effect === "deny" ||
    effect === "require_approval" ||
    effect === "log_only"
  ) {
    return effect;
  }
  return "require_approval";
}

function asRecord(value: Prisma.JsonValue | null | undefined): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function toApprovalStatus(status: string): ApprovalStatus {
  switch (status) {
    case "APPROVED":
      return "approved";
    case "REJECTED":
    case "CANCELLED":
      return "rejected";
    default:
      return "pending";
  }
}

function toRiskLevel(score: number): RiskLevel {
  if (score >= 70) return "high";
  if (score >= 40) return "medium";
  return "low";
}

function statusForEvent(eventType: string): TimelineStatus {
  if (eventType === "approval.required") return "pending";
  if (eventType === "approval.rejected" || eventType === "action.blocked") return "blocked";
  if (eventType === "action.skipped") return "warning";
  return "completed";
}

function titleForEvent(eventType: string): string {
  return eventType
    .split(".")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function summaryForEvent(eventType: string): string {
  switch (eventType) {
    case "tool.call.requested":
      return "The agent requested the candidate email send tool.";
    case "policy.evaluated":
      return "The deterministic policy gate evaluated the requested tool call.";
    case "approval.required":
      return "The action was paused until a human reviewer approves it.";
    case "approval.granted":
      return "A reviewer approved the governed action.";
    case "approval.rejected":
      return "A reviewer rejected the governed action before execution.";
    case "action.executed":
      return "The governed action executed after approval.";
    case "action.blocked":
      return "The governed action was blocked.";
    default:
      return "Governance event recorded.";
  }
}

function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!domain) return "[redacted-email]";
  return `${local.slice(0, 1)}***@${domain}`;
}

function shortEntityLabel(prefix: string, value: string): string {
  const normalized = value.replace(/[^a-zA-Z0-9]/g, "");
  return `${prefix} ${normalized.slice(0, 6) || "redacted"}`;
}

function fingerprint(value: string): string {
  const digest = hash(value);
  return `tok_${digest.slice(0, 8)}...${digest.slice(-4)}`;
}

function hash(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}
