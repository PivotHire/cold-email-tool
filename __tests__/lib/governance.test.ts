import { describe, expect, it, vi } from "vitest";
import { buildEvidenceReportMarkdown, governanceFixture } from "@/lib/governance";
import { buildEvidenceReport } from "@/lib/governance/evidence";
import { evaluateCandidateOutreachPolicy } from "@/lib/governance/policy";
import {
  createCandidateOutreachAction,
  governanceEventTypes,
  type GovernanceEventType,
} from "@/lib/governance/schema";
import { executeGovernedTool } from "@/lib/governance/tool-wrapper";

const action = createCandidateOutreachAction({
  runId: "run-1",
  campaignId: "campaign-1",
  campaignName: "June candidate outreach",
  emailId: "email-1",
  subject: "Quick intro",
  body: "Hi Jane, wanted to introduce PivotHire.",
  contact: {
    id: "contact-1",
    name: "Jane Doe",
    email: "jane@example.com",
    company: "Acme",
    title: "VP Engineering",
  },
  actor: {
    userId: "user-1",
    name: "Kevin Zhong",
    email: "kevin.zhong@pivothire.tech",
    title: "CEO",
  },
});

describe("buildEvidenceReportMarkdown", () => {
  it("exports the selected candidate outreach run with approval and replay evidence", () => {
    const report = buildEvidenceReportMarkdown(
      governanceFixture,
      "run_recruiting_outreach_1048"
    );

    expect(report).toContain("Candidate Outreach Evidence Report");
    expect(report).toContain("Candidate C-1048");
    expect(report).toContain("send_candidate_email");
    expect(report).toContain("candidate-outreach-send-v1.0.0");
    expect(report).toContain("Candidate hash: sha256:");
    expect(report).toContain("Body hash: sha256:");
    expect(report).toContain("Approval token expiry: 2026-06-30T05:51:18.000Z");
    expect(report).toContain("Untrusted Candidate Content");
    expect(report).toContain("Approval required");
    expect(report).not.toContain("Maya Patel");
    expect(report).not.toContain("maya.patel@example.com");
    expect(report).not.toContain("NimbleCRM");
  });

  it("returns a safe empty report when the run id is unknown", () => {
    const report = buildEvidenceReportMarkdown(governanceFixture, "missing-run");

    expect(report).toContain("No approval request was found");
  });
});

describe("candidate outreach policy", () => {
  it("requires approval for candidate cold email sends", () => {
    const decision = evaluateCandidateOutreachPolicy(
      action,
      new Date("2026-06-30T00:00:00.000Z")
    );

    expect(decision.effect).toBe("require_approval");
    expect(decision.riskFlags).toContain("candidate_outreach");
    expect(decision.riskFlags).toContain("external_recipient");
    expect(decision.matchedRules).toContain("cold_email.human_approval_before_send");
  });

  it("denies sends missing required email content", () => {
    const incomplete = createCandidateOutreachAction({
      runId: action.runId,
      campaignId: action.campaignId,
      campaignName: action.campaignName,
      emailId: action.emailId,
      subject: "",
      body: action.email.body,
      contact: action.contact,
      actor: action.actor,
    });

    const decision = evaluateCandidateOutreachPolicy(incomplete);

    expect(decision.effect).toBe("deny");
    expect(decision.reason).toContain("missing subject");
  });
});

describe("executeGovernedTool", () => {
  it("requests approval and does not execute when policy requires approval", async () => {
    const decision = evaluateCandidateOutreachPolicy(action);
    const requestApproval = vi.fn().mockResolvedValue({ id: "approval-1" });
    const execute = vi.fn().mockResolvedValue({ ok: true });
    const events: GovernanceEventType[] = [];

    const result = await executeGovernedTool({
      action,
      evaluate: () => decision,
      requestApproval,
      execute,
      emitEvent: (eventType) => {
        events.push(eventType);
      },
    });

    expect(result.status).toBe("approval_required");
    expect(requestApproval).toHaveBeenCalledWith(decision);
    expect(execute).not.toHaveBeenCalled();
    expect(events).toEqual([
      governanceEventTypes.toolCallRequested,
      governanceEventTypes.policyEvaluated,
      governanceEventTypes.approvalRequired,
    ]);
  });

  it("executes a tool call after approval is granted", async () => {
    const decision = evaluateCandidateOutreachPolicy(action);
    const requestApproval = vi.fn();
    const execute = vi.fn().mockResolvedValue({ emailId: "email-1" });

    const result = await executeGovernedTool({
      action,
      approvalStatus: "APPROVED",
      evaluate: () => decision,
      requestApproval,
      execute,
    });

    expect(result.status).toBe("executed");
    expect(requestApproval).not.toHaveBeenCalled();
    expect(execute).toHaveBeenCalledOnce();
  });
});

describe("buildEvidenceReport", () => {
  it("renders approval, timeline, and email content into markdown", () => {
    const report = buildEvidenceReport({
      generatedAt: new Date("2026-06-30T00:00:00.000Z"),
      campaign: { id: "campaign-1", name: "June candidate outreach" },
      contact: action.contact,
      email: {
        id: action.emailId,
        subject: action.email.subject,
        body: action.email.body,
        status: "APPROVED",
        sentAt: null,
      },
      approval: {
        id: "approval-1",
        status: "APPROVED",
        reason: "Candidate cold email requires approval.",
        riskScore: 70,
        riskFlags: ["candidate_outreach"],
        requestedBy: "Kevin Zhong <kevin.zhong@pivothire.tech>",
        reviewedBy: "Joshua Chen <joshua.chen@pivothire.tech>",
        reviewedAt: new Date("2026-06-30T00:05:00.000Z"),
        decisionReason: "Looks safe.",
      },
      events: [
        {
          id: "event-1",
          eventType: governanceEventTypes.approvalGranted,
          createdAt: new Date("2026-06-30T00:05:00.000Z"),
        },
      ],
    });

    expect(report.title).toContain("Jane Doe");
    expect(report.content).toContain("## Approval");
    expect(report.content).toContain("- Status: APPROVED");
    expect(report.content).toContain("2026-06-30T00:05:00.000Z - approval.granted");
    expect(report.content).toContain("Hi Jane, wanted to introduce PivotHire.");
    expect(report.payload.approval?.status).toBe("APPROVED");
  });
});
