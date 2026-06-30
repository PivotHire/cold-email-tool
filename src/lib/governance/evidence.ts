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
  const title = `Candidate outreach evidence report: ${input.contact.name}`;
  const payload = {
    generatedAt: input.generatedAt.toISOString(),
    campaign: input.campaign,
    contact: input.contact,
    email: {
      ...input.email,
      sentAt: input.email.sentAt?.toISOString() ?? null,
    },
    approval: input.approval
      ? {
          ...input.approval,
          reviewedAt: input.approval.reviewedAt?.toISOString() ?? null,
        }
      : null,
    events: input.events.map((event) => ({
      id: event.id,
      eventType: event.eventType,
      createdAt: event.createdAt.toISOString(),
      payload: event.payload ?? null,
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
    `- Name: ${input.contact.name}`,
    `- Email: ${input.contact.email}`,
    `- Company: ${input.contact.company}`,
    `- Title: ${input.contact.title ?? "Unknown"}`,
    "",
    "## Email Action",
    "",
    `- Email ID: ${input.email.id}`,
    `- Status: ${input.email.status}`,
    `- Sent at: ${input.email.sentAt?.toISOString() ?? "Not sent"}`,
    `- Subject: ${input.email.subject}`,
    "",
    "## Approval",
    "",
    input.approval
      ? [
          `- Status: ${input.approval.status}`,
          `- Reason: ${input.approval.reason}`,
          `- Risk score: ${input.approval.riskScore}`,
          `- Risk flags: ${input.approval.riskFlags.join(", ") || "None"}`,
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
    "## Email Body",
    "",
    input.email.body || "(empty)",
    "",
  ].join("\n");

  return { title, content, payload };
}
