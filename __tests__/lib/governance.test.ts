import { describe, expect, it, vi } from "vitest";
import { buildEvidenceReport } from "@/lib/governance/evidence";
import { evaluateCandidateOutreachPolicy } from "@/lib/governance/policy";
import {
  COLD_EMAIL_POLICY_VERSION,
  createCandidateOutreachAction,
  governanceEventTypes,
  type GovernanceEventType,
} from "@/lib/governance/schema";
import { executeGovernedTool } from "@/lib/governance/tool-wrapper";
import {
  createApprovalBinding,
  hashEmailBody,
  isApprovalBindingValid,
} from "@/lib/governance/redaction";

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

  it("fails closed when audit storage fails before execution", async () => {
    const decision = evaluateCandidateOutreachPolicy(action);
    const execute = vi.fn().mockResolvedValue({ emailId: "email-1" });

    const result = await executeGovernedTool({
      action,
      approvalStatus: "APPROVED",
      evaluate: () => decision,
      requestApproval: vi.fn(),
      execute,
      emitEvent: () => {
        throw new Error("audit unavailable");
      },
    });

    expect(result.status).toBe("audit_failed");
    expect(execute).not.toHaveBeenCalled();
  });
});

describe("approval binding", () => {
  it("binds approval tokens to action, candidate, body hash, policy version, and expiry", () => {
    const expiresAt = new Date("2026-06-30T00:30:00.000Z");
    const binding = createApprovalBinding(action, expiresAt);

    expect(binding.actionId).toBe(action.actionId);
    expect(binding.candidateId).toBe(action.contact.id);
    expect(binding.bodyHash).toBe(hashEmailBody(action.email.body));
    expect(binding.policyVersion).toBe(COLD_EMAIL_POLICY_VERSION);
    expect(binding.expiresAt).toBe(expiresAt);
    expect(binding.token).toHaveLength(64);

    expect(
      isApprovalBindingValid(
        {
          token: binding.token,
          actionId: binding.actionId,
          contactId: binding.candidateId,
          bodyHash: binding.bodyHash,
          policyVersion: binding.policyVersion,
          expiresAt,
        },
        action,
        new Date("2026-06-30T00:10:00.000Z")
      )
    ).toBe(true);

    const tampered = createCandidateOutreachAction({
      runId: action.runId,
      campaignId: action.campaignId,
      campaignName: action.campaignName,
      emailId: action.emailId,
      subject: action.email.subject,
      body: `${action.email.body}\nP.S. Changed after approval.`,
      contact: action.contact,
      actor: action.actor,
    });

    expect(
      isApprovalBindingValid(
        {
          token: binding.token,
          actionId: binding.actionId,
          contactId: binding.candidateId,
          bodyHash: binding.bodyHash,
          policyVersion: binding.policyVersion,
          expiresAt,
        },
        tampered,
        new Date("2026-06-30T00:10:00.000Z")
      )
    ).toBe(false);
  });
});

describe("buildEvidenceReport", () => {
  it("renders redacted approval, timeline, and replay fields into markdown", () => {
    const bodyHash = hashEmailBody(action.email.body);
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
        policyVersion: COLD_EMAIL_POLICY_VERSION,
        bodyHash,
        expiresAt: new Date("2026-06-30T00:30:00.000Z"),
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

    expect(report.title).toContain("candidate-");
    expect(report.content).toContain("## Approval");
    expect(report.content).toContain("- Status: APPROVED");
    expect(report.content).toContain(`- Policy version: ${COLD_EMAIL_POLICY_VERSION}`);
    expect(report.content).toContain(`- Body hash: ${bodyHash}`);
    expect(report.content).toContain("2026-06-30T00:05:00.000Z - approval.granted");
    expect(report.content).not.toContain("Hi Jane, wanted to introduce PivotHire.");
    expect(report.content).toContain("Body: redacted by default");
    expect(report.payload.approval?.status).toBe("APPROVED");
    expect(report.payload.redacted).toBe(true);
  });
});
