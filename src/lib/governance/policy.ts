import type { CandidateOutreachAction } from "./schema";
import { COLD_EMAIL_POLICY_VERSION } from "./schema";

export type PolicyEffect = "allow" | "deny" | "require_approval" | "log_only";

export type PolicyDecision = {
  policyId: typeof COLD_EMAIL_POLICY_VERSION;
  effect: PolicyEffect;
  reason: string;
  riskScore: number;
  riskFlags: string[];
  matchedRules: string[];
  evaluatedAt: string;
};

export type ApprovalStatus = "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";

export function evaluateCandidateOutreachPolicy(
  action: CandidateOutreachAction,
  evaluatedAt = new Date()
): PolicyDecision {
  const missingFields = [
    ["recipient email", action.contact.email],
    ["subject", action.email.subject],
    ["body", action.email.body],
    ["sender email", action.actor.email],
  ]
    .filter(([, value]) => !String(value ?? "").trim())
    .map(([field]) => field);

  if (missingFields.length > 0) {
    return {
      policyId: COLD_EMAIL_POLICY_VERSION,
      effect: "deny",
      reason: `Cannot send candidate outreach with missing ${missingFields.join(", ")}.`,
      riskScore: 100,
      riskFlags: ["incomplete_action"],
      matchedRules: ["cold_email.required_fields"],
      evaluatedAt: evaluatedAt.toISOString(),
    };
  }

  const riskFlags = [
    "candidate_outreach",
    "external_recipient",
    "candidate_pii",
    "brand_reputation",
  ];
  const matchedRules = [
    "cold_email.external_candidate_recipient",
    "cold_email.human_approval_before_send",
  ];

  if (action.email.body.length > 2000) {
    riskFlags.push("long_message_body");
    matchedRules.push("cold_email.long_body_review");
  }

  return {
    policyId: COLD_EMAIL_POLICY_VERSION,
    effect: "require_approval",
    reason:
      "Candidate cold email is an external action using candidate contact data; require human approval before send.",
    riskScore: action.email.body.length > 2000 ? 80 : 70,
    riskFlags,
    matchedRules,
    evaluatedAt: evaluatedAt.toISOString(),
  };
}

export function approvalAllowsExecution(status?: ApprovalStatus | null): boolean {
  return status === "APPROVED";
}

export function approvalBlocksExecution(status?: ApprovalStatus | null): boolean {
  return status === "REJECTED" || status === "CANCELLED";
}
