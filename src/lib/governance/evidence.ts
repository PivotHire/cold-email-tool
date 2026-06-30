import { hashEmailBody, maskEmail, redactedCandidateLabel } from "./redaction";

export type EvidenceReportInput = {
  generatedAt: Date;
  campaign: {
    id: string;
    name: string;
  };
  contact: {
    id: string;
    name: string;
    email: string;
    company: string;
    title?: string | null;
  };
  email: {
    id: string;
    subject: string;
    body: string;
    status: string;
    sentAt?: Date | null;
  };
  approval?: {
    id: string;
    status: string;
    reason: string;
    riskScore: number;
    riskFlags: string[];
    policyVersion: string;
    bodyHash: string;
    expiresAt: Date;
    requestedBy: string;
    reviewedBy?: string | null;
    reviewedAt?: Date | null;
    decisionReason?: string | null;
  } | null;
  events: Array<{
    id: string;
    eventType: string;
    createdAt: Date;
    payload?: unknown;
  }>;
};

export function buildEvidenceReport(input: EvidenceReportInput) {
  const candidateLabel = redactedCandidateLabel(input.contact.id);
  const bodyHash = input.approval?.bodyHash ?? hashEmailBody(input.email.body);
  const title = `Candidate outreach evidence report: ${candidateLabel}`;
  const payload = {
    generatedAt: input.generatedAt.toISOString(),
    campaign: input.campaign,
    redacted: true,
    contact: {
      id: input.contact.id,
      label: candidateLabel,
      maskedEmail: maskEmail(input.contact.email),
    },
    email: {
      id: input.email.id,
      subject: input.email.subject,
      status: input.email.status,
      bodyHash,
      bodyLength: input.email.body.length,
      sentAt: input.email.sentAt?.toISOString() ?? null,
    },
    approval: input.approval
      ? {
          ...input.approval,
          reviewedAt: input.approval.reviewedAt?.toISOString() ?? null,
          expiresAt: input.approval.expiresAt.toISOString(),
        }
      : null,
    events: input.events.map((event) => ({
      id: event.id,
      eventType: event.eventType,
      createdAt: event.createdAt.toISOString(),
      payloadRedacted: event.payload != null,
    })),
  };

  const content = [
    `# ${title}`,
    "",
    `Generated at: ${input.generatedAt.toISOString()}`,
    "",
    "## Campaign",
    "",
    `- Campaign: ${input.campaign.name}`,
    `- Campaign ID: ${input.campaign.id}`,
    "",
    "## Candidate",
    "",
    `- Candidate: ${candidateLabel}`,
    `- Candidate ID: ${input.contact.id}`,
    `- Masked email: ${maskEmail(input.contact.email)}`,
    "- Raw candidate content: redacted by default",
    "",
    "## Email Action",
    "",
    `- Email ID: ${input.email.id}`,
    `- Status: ${input.email.status}`,
    `- Sent at: ${input.email.sentAt?.toISOString() ?? "Not sent"}`,
    `- Subject: ${input.email.subject}`,
    `- Body hash: ${bodyHash}`,
    "- Body: redacted by default",
    "",
    "## Approval",
    "",
    input.approval
      ? [
          `- Status: ${input.approval.status}`,
          `- Reason: ${input.approval.reason}`,
          `- Risk score: ${input.approval.riskScore}`,
          `- Risk flags: ${input.approval.riskFlags.join(", ") || "None"}`,
          `- Policy version: ${input.approval.policyVersion}`,
          `- Body hash: ${input.approval.bodyHash}`,
          `- Expires at: ${input.approval.expiresAt.toISOString()}`,
          `- Requested by: ${input.approval.requestedBy}`,
          `- Reviewed by: ${input.approval.reviewedBy ?? "Not reviewed"}`,
          `- Reviewed at: ${input.approval.reviewedAt?.toISOString() ?? "Not reviewed"}`,
          `- Decision note: ${input.approval.decisionReason ?? "None"}`,
        ].join("\n")
      : "- No approval request found.",
    "",
    "## Audit Timeline",
    "",
    ...input.events.flatMap((event) => [
      `- ${event.createdAt.toISOString()} - ${event.eventType}`,
    ]),
    "",
    "## Redaction",
    "",
    "Candidate PII, raw candidate-provided content, and email body are redacted by default. Replay uses candidate ID, body hash, policy version, approval timestamps, and audit event order.",
    "",
  ].join("\n");

  return { title, content, payload };
}
