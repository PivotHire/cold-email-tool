import {
  createGovernanceEvent,
  governanceEventTypes,
  summarizeCandidateOutreachAction,
  type CandidateOutreachAction,
  type GovernanceEventType,
} from "./schema";
import {
  approvalAllowsExecution,
  approvalBlocksExecution,
  type ApprovalStatus,
  type PolicyDecision,
} from "./policy";

type EmitEvent = (
  eventType: GovernanceEventType,
  payload?: Record<string, unknown>
) => Promise<void> | void;

export type GovernedToolResult<TResult> =
  | {
      status: "executed";
      decision: PolicyDecision;
      result: TResult;
    }
  | {
      status: "approval_required";
      decision: PolicyDecision;
      approval: unknown;
    }
  | {
      status: "denied" | "blocked" | "failed";
      decision: PolicyDecision;
      reason: string;
    };

export async function executeGovernedTool<TResult>(input: {
  action: CandidateOutreachAction;
  approvalStatus?: ApprovalStatus | null;
  evaluate: (action: CandidateOutreachAction) => PolicyDecision;
  requestApproval: (decision: PolicyDecision) => Promise<unknown>;
  execute: () => Promise<TResult>;
  emitEvent?: EmitEvent;
}): Promise<GovernedToolResult<TResult>> {
  const emit = async (eventType: GovernanceEventType, payload: Record<string, unknown> = {}) => {
    await input.emitEvent?.(eventType, payload);
  };

  await emit(governanceEventTypes.toolCallRequested, {
    action: summarizeCandidateOutreachAction(input.action),
  });

  const decision = input.evaluate(input.action);
  await emit(governanceEventTypes.policyEvaluated, { decision });

  if (decision.effect === "deny") {
    await emit(governanceEventTypes.actionBlocked, {
      reason: decision.reason,
      decision,
    });
    return { status: "denied", decision, reason: decision.reason };
  }

  if (approvalBlocksExecution(input.approvalStatus)) {
    const reason = `Approval status ${input.approvalStatus} blocks execution.`;
    await emit(governanceEventTypes.actionBlocked, { reason, decision });
    return { status: "blocked", decision, reason };
  }

  if (decision.effect === "require_approval" && !approvalAllowsExecution(input.approvalStatus)) {
    const approval = await input.requestApproval(decision);
    await emit(governanceEventTypes.approvalRequired, {
      decision,
      approval,
    });
    return { status: "approval_required", decision, approval };
  }

  try {
    const result = await input.execute();
    await emit(governanceEventTypes.actionExecuted, { decision });
    return { status: "executed", decision, result };
  } catch (error) {
    const reason = serializeError(error);
    await emit(governanceEventTypes.actionBlocked, {
      reason,
      decision,
    });
    return { status: "failed", decision, reason };
  }
}

export function eventForAction(
  action: CandidateOutreachAction,
  eventType: GovernanceEventType,
  payload: Record<string, unknown> = {}
) {
  return createGovernanceEvent(action, eventType, payload);
}

function serializeError(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}
