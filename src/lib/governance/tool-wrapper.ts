import {
  COLD_EMAIL_POLICY_VERSION,
  createGovernanceEvent,
  governanceEventTypes,
  type CandidateOutreachAction,
  type GovernanceEventType,
} from "./schema";
import {
  approvalAllowsExecution,
  approvalBlocksExecution,
  type ApprovalStatus,
  type PolicyDecision,
} from "./policy";
import { summarizeRedactedCandidateOutreachAction } from "./redaction";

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
      status: "denied" | "blocked" | "failed" | "audit_failed";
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

  try {
    await emit(governanceEventTypes.toolCallRequested, {
      action: summarizeRedactedCandidateOutreachAction(input.action),
    });
  } catch (error) {
    return failClosed(error);
  }

  const decision = input.evaluate(input.action);
  try {
    await emit(governanceEventTypes.policyEvaluated, { decision });
  } catch (error) {
    return failClosed(error, decision);
  }

  if (decision.effect === "deny") {
    try {
      await emit(governanceEventTypes.actionBlocked, {
        reason: decision.reason,
        decision,
      });
    } catch (error) {
      return failClosed(error, decision);
    }
    return { status: "denied", decision, reason: decision.reason };
  }

  if (approvalBlocksExecution(input.approvalStatus)) {
    const reason = `Approval status ${input.approvalStatus} blocks execution.`;
    try {
      await emit(governanceEventTypes.actionBlocked, { reason, decision });
    } catch (error) {
      return failClosed(error, decision);
    }
    return { status: "blocked", decision, reason };
  }

  if (decision.effect === "require_approval" && !approvalAllowsExecution(input.approvalStatus)) {
    const approval = await input.requestApproval(decision);
    try {
      await emit(governanceEventTypes.approvalRequired, {
        decision,
        approval,
      });
    } catch (error) {
      return failClosed(error, decision);
    }
    return { status: "approval_required", decision, approval };
  }

  try {
    await emit(governanceEventTypes.actionExecutionAuthorized, { decision });
  } catch (error) {
    return failClosed(error, decision);
  }

  try {
    const result = await input.execute();
    try {
      await emit(governanceEventTypes.actionExecuted, { decision });
    } catch {
      // Execution already happened; evidence can still replay from the
      // pre-execution authorization event and business row state.
    }
    return { status: "executed", decision, result };
  } catch (error) {
    const reason = serializeError(error);
    try {
      await emit(governanceEventTypes.actionBlocked, {
        reason,
        decision,
      });
    } catch {
      return { status: "audit_failed", decision, reason: "Audit write failed before action." };
    }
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

function failClosed<TResult>(
  error: unknown,
  decision?: PolicyDecision
): GovernedToolResult<TResult> {
  return {
    status: "audit_failed",
    decision: decision ?? {
      policyId: COLD_EMAIL_POLICY_VERSION,
      effect: "deny",
      reason: "Audit write failed before policy evaluation.",
      riskScore: 100,
      riskFlags: ["audit_write_failed"],
      matchedRules: ["governance.audit_fail_closed"],
      evaluatedAt: new Date().toISOString(),
    },
    reason: serializeError(error),
  };
}
