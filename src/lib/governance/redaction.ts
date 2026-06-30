import { createHash } from "node:crypto";
import {
  COLD_EMAIL_POLICY_VERSION,
  type CandidateOutreachAction,
} from "./schema";

export const APPROVAL_TOKEN_TTL_MS = 30 * 60 * 1000;

export type ApprovalBinding = {
  token: string;
  actionId: string;
  candidateId: string;
  bodyHash: string;
  policyVersion: typeof COLD_EMAIL_POLICY_VERSION;
  expiresAt: Date;
};

export type StoredApprovalBinding = {
  token: string;
  actionId: string;
  contactId: string;
  bodyHash: string;
  policyVersion: string;
  expiresAt: Date;
};

export function createApprovalBinding(
  action: CandidateOutreachAction,
  expiresAt = new Date(Date.now() + APPROVAL_TOKEN_TTL_MS)
): ApprovalBinding {
  const bodyHashValue = hashEmailBody(action.email.body);
  const tokenPayload = [
    action.actionId,
    action.contact.id,
    bodyHashValue,
    COLD_EMAIL_POLICY_VERSION,
    expiresAt.toISOString(),
  ].join(":");

  return {
    token: sha256(tokenPayload),
    actionId: action.actionId,
    candidateId: action.contact.id,
    bodyHash: bodyHashValue,
    policyVersion: COLD_EMAIL_POLICY_VERSION,
    expiresAt,
  };
}

export function isApprovalBindingValid(
  approval: StoredApprovalBinding | null | undefined,
  action: CandidateOutreachAction,
  checkedAt = new Date()
): boolean {
  if (!approval) return false;
  if (approval.actionId !== action.actionId) return false;
  if (approval.contactId !== action.contact.id) return false;
  if (approval.bodyHash !== hashEmailBody(action.email.body)) return false;
  if (approval.policyVersion !== COLD_EMAIL_POLICY_VERSION) return false;
  if (approval.expiresAt.getTime() <= checkedAt.getTime()) return false;

  const expected = createApprovalBinding(action, approval.expiresAt);
  return approval.token === expected.token;
}

export function hashEmailBody(body: string): string {
  return sha256(normalizeEmailBody(body));
}

export function normalizeEmailBody(body: string): string {
  return body.replace(/\r\n/g, "\n").replace(/[ \t]+/g, " ").trim();
}

export function maskEmail(email: string): string {
  const [localPart, domain] = email.split("@");
  if (!localPart || !domain) return "[redacted-email]";

  const visible = localPart.slice(0, 1);
  return `${visible}${"*".repeat(Math.max(localPart.length - 1, 3))}@${domain}`;
}

export function redactedCandidateLabel(contactId: string): string {
  return `candidate-${sha256(contactId).slice(0, 8)}`;
}

export function summarizeRedactedCandidateOutreachAction(action: CandidateOutreachAction) {
  return {
    actionId: action.actionId,
    actionType: action.actionType,
    toolName: action.toolName,
    campaignId: action.campaignId,
    campaignName: action.campaignName,
    emailId: action.emailId,
    policyVersion: COLD_EMAIL_POLICY_VERSION,
    candidate: {
      candidateId: action.contact.id,
      label: redactedCandidateLabel(action.contact.id),
      maskedEmail: maskEmail(action.contact.email),
    },
    sender: {
      userId: action.actor.userId,
      name: action.actor.name,
    },
    email: {
      subject: action.email.subject,
      bodyHash: hashEmailBody(action.email.body),
      bodyLength: action.email.body.length,
    },
  };
}

export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}
