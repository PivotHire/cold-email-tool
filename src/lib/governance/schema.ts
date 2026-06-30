export const GOVERNANCE_EVENT_SCHEMA_VERSION = "pivothire.governance.event.v1" as const;
export const COLD_EMAIL_SEND_ACTION = "cold_email.send" as const;
export const COLD_EMAIL_TOOL_NAME = "send_candidate_email" as const;
export const COLD_EMAIL_POLICY_VERSION = "cold-email-candidate-outreach-v1" as const;

export const governanceEventTypes = {
  agentRunStarted: "agent.run.started",
  toolCallRequested: "tool.call.requested",
  policyEvaluated: "policy.evaluated",
  approvalRequired: "approval.required",
  approvalGranted: "approval.granted",
  approvalRejected: "approval.rejected",
  actionExecutionAuthorized: "action.execution_authorized",
  actionExecuted: "action.executed",
  actionBlocked: "action.blocked",
  actionSkipped: "action.skipped",
  evidenceGenerated: "evidence.generated",
} as const;

export type GovernanceEventType =
  (typeof governanceEventTypes)[keyof typeof governanceEventTypes];

export type GovernanceActionType = typeof COLD_EMAIL_SEND_ACTION;

export type GovernanceActor = {
  userId: string;
  name: string;
  email: string;
  title?: string | null;
};

export type CandidateOutreachContact = {
  id: string;
  name: string;
  email: string;
  company: string;
  title?: string | null;
};

export type CandidateOutreachAction = {
  schemaVersion: typeof GOVERNANCE_EVENT_SCHEMA_VERSION;
  actionId: string;
  actionType: typeof COLD_EMAIL_SEND_ACTION;
  runId: string;
  toolName: typeof COLD_EMAIL_TOOL_NAME;
  campaignId: string;
  campaignName: string;
  emailId: string;
  contact: CandidateOutreachContact;
  actor: GovernanceActor;
  email: {
    subject: string;
    body: string;
  };
};

export type GovernanceEventInput = {
  schemaVersion: typeof GOVERNANCE_EVENT_SCHEMA_VERSION;
  runId: string;
  actionId: string;
  actionType: GovernanceActionType;
  eventType: GovernanceEventType;
  actorUserId?: string;
  campaignId?: string;
  emailId?: string;
  contactId?: string;
  payload?: Record<string, unknown>;
};

export function candidateOutreachActionId(emailId: string): string {
  return `cold-email:${emailId}:send`;
}

export function candidateOutreachRunId(campaignId: string, startedAt = new Date()): string {
  return `campaign:${campaignId}:send:${startedAt.toISOString()}`;
}

export function createCandidateOutreachAction(input: {
  runId: string;
  campaignId: string;
  campaignName: string;
  emailId: string;
  subject: string;
  body: string;
  contact: CandidateOutreachContact;
  actor: GovernanceActor;
}): CandidateOutreachAction {
  return {
    schemaVersion: GOVERNANCE_EVENT_SCHEMA_VERSION,
    actionId: candidateOutreachActionId(input.emailId),
    actionType: COLD_EMAIL_SEND_ACTION,
    runId: input.runId,
    toolName: COLD_EMAIL_TOOL_NAME,
    campaignId: input.campaignId,
    campaignName: input.campaignName,
    emailId: input.emailId,
    contact: input.contact,
    actor: input.actor,
    email: {
      subject: input.subject,
      body: input.body,
    },
  };
}

export function createGovernanceEvent(
  action: CandidateOutreachAction,
  eventType: GovernanceEventType,
  payload: Record<string, unknown> = {}
): GovernanceEventInput {
  return {
    schemaVersion: GOVERNANCE_EVENT_SCHEMA_VERSION,
    runId: action.runId,
    actionId: action.actionId,
    actionType: action.actionType,
    eventType,
    actorUserId: action.actor.userId,
    campaignId: action.campaignId,
    emailId: action.emailId,
    contactId: action.contact.id,
    payload,
  };
}

export function summarizeCandidateOutreachAction(action: CandidateOutreachAction) {
  return {
    actionId: action.actionId,
    actionType: action.actionType,
    toolName: action.toolName,
    campaignId: action.campaignId,
    campaignName: action.campaignName,
    emailId: action.emailId,
    recipient: {
      contactId: action.contact.id,
      name: action.contact.name,
      email: action.contact.email,
      company: action.contact.company,
      title: action.contact.title ?? null,
    },
    sender: {
      userId: action.actor.userId,
      name: action.actor.name,
      email: action.actor.email,
      title: action.actor.title ?? null,
    },
    email: {
      subject: action.email.subject,
      bodyLength: action.email.body.length,
    },
  };
}
