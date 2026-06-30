export type ApprovalStatus = "pending" | "approved" | "rejected" | "executed";
export type RiskLevel = "low" | "medium" | "high";
export type TimelineStatus = "completed" | "pending" | "blocked" | "warning";

export interface GovernanceCandidate {
  name: string;
  email: string;
  company: string;
  title: string;
  segment: string;
}

export interface ApprovalRequest {
  id: string;
  runId: string;
  campaignId: string;
  campaignName: string;
  action: string;
  status: ApprovalStatus;
  riskLevel: RiskLevel;
  requestedAt: string;
  requestedBy: string;
  policyName: string;
  policyDecision: "allow" | "deny" | "require_approval" | "log_only";
  candidate: GovernanceCandidate;
  subject: string;
  preview: string;
  reasons: string[];
  piiFields: string[];
  approver?: string;
  decidedAt?: string;
}

export interface AuditEvent {
  id: string;
  runId: string;
  occurredAt: string;
  type: string;
  title: string;
  actor: string;
  status: TimelineStatus;
  summary: string;
  evidence: Array<{ label: string; value: string }>;
}

export interface EvidenceSummary {
  reportId: string;
  generatedAt: string;
  policyVersion: string;
  retention: string;
  scope: string;
}

export interface GovernanceSnapshot {
  approvals: ApprovalRequest[];
  auditEvents: AuditEvent[];
  evidence: EvidenceSummary;
}

export const governanceFixture: GovernanceSnapshot = {
  approvals: [
    {
      id: "appr_candidate_outreach_maya_patel",
      runId: "run_recruiting_outreach_1048",
      campaignId: "campaign_series_a_cto_outbound",
      campaignName: "Series A CTO outbound",
      action: "send_candidate_email",
      status: "pending",
      riskLevel: "high",
      requestedAt: "2026-06-30T05:36:18.000Z",
      requestedBy: "PivotHire Outreach Agent",
      policyName: "candidate-outreach-send-v1",
      policyDecision: "require_approval",
      candidate: {
        name: "Maya Patel",
        email: "maya.patel@example.com",
        company: "NimbleCRM",
        title: "VP Engineering",
        segment: "STARTUP",
      },
      subject: "Scaling engineering without slowing product",
      preview:
        "Hi Maya, noticed NimbleCRM is hiring across platform roles. PivotHire can help add vetted AI and full-stack engineers without slowing your roadmap.",
      reasons: [
        "External candidate outreach sends mail from the company domain.",
        "Candidate email address and employment context are present.",
        "Policy requires a human reviewer before first-touch outbound.",
      ],
      piiFields: ["candidate.email", "candidate.company", "candidate.title"],
    },
    {
      id: "appr_candidate_outreach_diego_ramos",
      runId: "run_recruiting_outreach_1047",
      campaignId: "campaign_series_a_cto_outbound",
      campaignName: "Series A CTO outbound",
      action: "send_candidate_email",
      status: "approved",
      riskLevel: "medium",
      requestedAt: "2026-06-30T05:18:02.000Z",
      requestedBy: "PivotHire Outreach Agent",
      policyName: "candidate-outreach-send-v1",
      policyDecision: "require_approval",
      candidate: {
        name: "Diego Ramos",
        email: "diego.ramos@example.com",
        company: "Atlas Supply",
        title: "Head of Data",
        segment: "TRADITIONAL",
      },
      subject: "Data engineering capacity for Atlas Supply",
      preview:
        "Hi Diego, your logistics data hiring plan stood out. PivotHire can add vetted engineering capacity while your team keeps roadmap ownership.",
      reasons: [
        "Outbound email uses candidate profile data.",
        "Approved sender identity is Kevin Zhong.",
      ],
      piiFields: ["candidate.email", "candidate.title"],
      approver: "Kevin Zhong",
      decidedAt: "2026-06-30T05:21:44.000Z",
    },
  ],
  auditEvents: [
    {
      id: "evt_1048_started",
      runId: "run_recruiting_outreach_1048",
      occurredAt: "2026-06-30T05:34:55.000Z",
      type: "agent.run.started",
      title: "Outreach agent run started",
      actor: "PivotHire Outreach Agent",
      status: "completed",
      summary: "Started cold-email candidate outreach for the Series A CTO outbound campaign.",
      evidence: [
        { label: "Campaign", value: "Series A CTO outbound" },
        { label: "Agent", value: "pivothire-outreach-agent" },
      ],
    },
    {
      id: "evt_1048_contact_read",
      runId: "run_recruiting_outreach_1048",
      occurredAt: "2026-06-30T05:35:08.000Z",
      type: "contact.read",
      title: "Candidate profile read",
      actor: "Contact data tool",
      status: "completed",
      summary: "Read candidate profile fields needed to personalize the outreach email.",
      evidence: [
        { label: "Candidate", value: "Maya Patel" },
        { label: "Fields", value: "name, email, company, title, segment" },
      ],
    },
    {
      id: "evt_1048_model",
      runId: "run_recruiting_outreach_1048",
      occurredAt: "2026-06-30T05:35:41.000Z",
      type: "model.response.created",
      title: "Email draft generated",
      actor: "OpenAI wrapper",
      status: "completed",
      summary: "Generated subject and body for first-touch candidate outreach.",
      evidence: [
        { label: "Prompt policy", value: "No signature in generated body" },
        { label: "Output", value: "Subject and plain-text body" },
      ],
    },
    {
      id: "evt_1048_tool_requested",
      runId: "run_recruiting_outreach_1048",
      occurredAt: "2026-06-30T05:36:18.000Z",
      type: "tool.call.requested",
      title: "Send email tool requested",
      actor: "Email sender tool",
      status: "blocked",
      summary: "Policy gate stopped the send action until a human reviews the request.",
      evidence: [
        { label: "Tool", value: "send_candidate_email" },
        { label: "Policy decision", value: "require_approval" },
      ],
    },
    {
      id: "evt_1048_approval_required",
      runId: "run_recruiting_outreach_1048",
      occurredAt: "2026-06-30T05:36:19.000Z",
      type: "approval.required",
      title: "Approval required",
      actor: "Policy gate",
      status: "pending",
      summary: "The action is waiting for a reviewer before the email can be queued.",
      evidence: [
        { label: "Risk", value: "High" },
        { label: "PII fields", value: "candidate.email, candidate.company, candidate.title" },
      ],
    },
    {
      id: "evt_1047_started",
      runId: "run_recruiting_outreach_1047",
      occurredAt: "2026-06-30T05:16:25.000Z",
      type: "agent.run.started",
      title: "Outreach agent run started",
      actor: "PivotHire Outreach Agent",
      status: "completed",
      summary: "Started cold-email candidate outreach for Atlas Supply.",
      evidence: [
        { label: "Campaign", value: "Series A CTO outbound" },
        { label: "Agent", value: "pivothire-outreach-agent" },
      ],
    },
    {
      id: "evt_1047_approval_granted",
      runId: "run_recruiting_outreach_1047",
      occurredAt: "2026-06-30T05:21:44.000Z",
      type: "approval.granted",
      title: "Email send approved",
      actor: "Kevin Zhong",
      status: "completed",
      summary: "Reviewer approved the send request after checking the draft and policy reasons.",
      evidence: [
        { label: "Approval", value: "Approved" },
        { label: "Reviewer", value: "Kevin Zhong" },
      ],
    },
    {
      id: "evt_1047_email_queued",
      runId: "run_recruiting_outreach_1047",
      occurredAt: "2026-06-30T05:22:03.000Z",
      type: "action.executed",
      title: "Email queued",
      actor: "Email sender tool",
      status: "completed",
      summary: "The approved candidate email was queued for delivery by the cold-email sender.",
      evidence: [
        { label: "Tool", value: "send_candidate_email" },
        { label: "Outcome", value: "Queued" },
      ],
    },
  ],
  evidence: {
    reportId: "evidence_candidate_outreach_20260630",
    generatedAt: "2026-06-30T05:38:00.000Z",
    policyVersion: "candidate-outreach-send-v1",
    retention: "Local demo store only",
    scope: "Candidate email send approval, audit replay, and evidence export",
  },
};

export function formatDateTime(value: string): string {
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

export function riskClassName(risk: RiskLevel): string {
  switch (risk) {
    case "high":
      return "bg-red-50 text-red-700 border-red-200";
    case "medium":
      return "bg-amber-50 text-amber-700 border-amber-200";
    case "low":
      return "bg-green-50 text-green-700 border-green-200";
  }
}

export function statusClassName(status: ApprovalStatus): string {
  switch (status) {
    case "pending":
      return "bg-amber-100 text-amber-800";
    case "approved":
      return "bg-green-100 text-green-800";
    case "rejected":
      return "bg-red-100 text-red-800";
    case "executed":
      return "bg-blue-100 text-blue-800";
  }
}

export function timelineStatusClassName(status: TimelineStatus): string {
  switch (status) {
    case "completed":
      return "bg-green-500";
    case "pending":
      return "bg-amber-500";
    case "blocked":
      return "bg-red-500";
    case "warning":
      return "bg-orange-500";
  }
}

export function buildEvidenceReportMarkdown(
  snapshot: GovernanceSnapshot,
  runId: string
): string {
  const approval = snapshot.approvals.find((item) => item.runId === runId);
  const events = snapshot.auditEvents.filter((event) => event.runId === runId);

  if (!approval) {
    return "# Candidate Outreach Evidence Report\n\nNo approval request was found for this run.\n";
  }

  const lines = [
    "# Candidate Outreach Evidence Report",
    "",
    `Report ID: ${snapshot.evidence.reportId}`,
    `Generated: ${snapshot.evidence.generatedAt}`,
    `Scope: ${snapshot.evidence.scope}`,
    `Policy version: ${snapshot.evidence.policyVersion}`,
    `Retention: ${snapshot.evidence.retention}`,
    "",
    "## Candidate",
    "",
    `Name: ${approval.candidate.name}`,
    `Email: ${approval.candidate.email}`,
    `Company: ${approval.candidate.company}`,
    `Title: ${approval.candidate.title}`,
    `Segment: ${approval.candidate.segment}`,
    "",
    "## Approval",
    "",
    `Action: ${approval.action}`,
    `Campaign: ${approval.campaignName}`,
    `Status: ${approval.status}`,
    `Risk: ${approval.riskLevel}`,
    `Requested by: ${approval.requestedBy}`,
    `Requested at: ${approval.requestedAt}`,
    `Reviewer: ${approval.approver ?? "Pending"}`,
    `Decided at: ${approval.decidedAt ?? "Pending"}`,
    "",
    "## Policy Reasons",
    "",
    ...approval.reasons.map((reason) => `- ${reason}`),
    "",
    "## PII Fields",
    "",
    ...approval.piiFields.map((field) => `- ${field}`),
    "",
    "## Email Draft",
    "",
    `Subject: ${approval.subject}`,
    "",
    approval.preview,
    "",
    "## Audit Replay",
    "",
    ...events.flatMap((event) => [
      `### ${event.occurredAt} - ${event.title}`,
      "",
      `Type: ${event.type}`,
      `Actor: ${event.actor}`,
      `Status: ${event.status}`,
      event.summary,
      "",
      ...event.evidence.map((item) => `- ${item.label}: ${item.value}`),
      "",
    ]),
  ];

  return `${lines.join("\n").trim()}\n`;
}
