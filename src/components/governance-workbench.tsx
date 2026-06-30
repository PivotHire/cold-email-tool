"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ApprovalRequest,
  ApprovalStatus,
  AuditEvent,
  GovernanceSnapshot,
  buildEvidenceReportMarkdown,
  formatDateTime,
  governanceFixture,
  riskClassName,
  statusClassName,
  timelineStatusClassName,
} from "@/lib/governance";

type DataSource = "api" | "fixture";
type Decision = "approved" | "rejected";

const endpoint = "/api/governance/approval-queue";

function cloneFixture(): GovernanceSnapshot {
  return structuredClone(governanceFixture);
}

function titleCase(value: string): string {
  return value.replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function createDecisionEvent(
  approval: ApprovalRequest,
  decision: Decision,
  decidedAt: string
): AuditEvent {
  return {
    id: `evt_${approval.id}_${decision}_${Date.now()}`,
    runId: approval.runId,
    occurredAt: decidedAt,
    type: decision === "approved" ? "approval.granted" : "approval.rejected",
    title: decision === "approved" ? "Email send approved" : "Email send rejected",
    actor: "Local reviewer",
    status: decision === "approved" ? "completed" : "blocked",
    summary:
      decision === "approved"
        ? "Reviewer approved the candidate outreach request from the approval queue."
        : "Reviewer rejected the candidate outreach request before the send tool could execute.",
    evidence: [
      { label: "Approval", value: titleCase(decision) },
      { label: "Reviewer", value: "Local reviewer" },
      { label: "Body hash", value: approval.bodyHash },
      { label: "Approval token", value: approval.approvalTokenFingerprint },
    ],
  };
}

function downloadTextFile(filename: string, content: string) {
  const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function sortEvents(events: AuditEvent[]): AuditEvent[] {
  return [...events].sort(
    (a, b) => new Date(a.occurredAt).getTime() - new Date(b.occurredAt).getTime()
  );
}

export function GovernanceWorkbench() {
  const [snapshot, setSnapshot] = useState<GovernanceSnapshot | null>(null);
  const [source, setSource] = useState<DataSource>("fixture");
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [decidingId, setDecidingId] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadGovernance() {
      setLoading(true);
      try {
        const response = await fetch(endpoint, { cache: "no-store" });
        if (!response.ok) {
          throw new Error(`Governance API returned ${response.status}`);
        }

        const data = (await response.json()) as GovernanceSnapshot;
        if (!active) return;
        setSnapshot(data);
        setSource("api");
        setSelectedId(data.approvals[0]?.id ?? null);
        setMessage(null);
      } catch {
        if (!active) return;
        const fixture = cloneFixture();
        setSnapshot(fixture);
        setSource("fixture");
        setSelectedId(fixture.approvals[0]?.id ?? null);
        setMessage("Using replaceable demo fixture until the governance API is available.");
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadGovernance();

    return () => {
      active = false;
    };
  }, []);

  const selectedApproval = useMemo(() => {
    if (!snapshot) return null;
    return (
      snapshot.approvals.find((approval) => approval.id === selectedId) ??
      snapshot.approvals[0] ??
      null
    );
  }, [selectedId, snapshot]);

  const selectedEvents = useMemo(() => {
    if (!snapshot || !selectedApproval) return [];
    return sortEvents(
      snapshot.auditEvents.filter((event) => event.runId === selectedApproval.runId)
    );
  }, [selectedApproval, snapshot]);

  const pendingCount = snapshot?.approvals.filter((item) => item.status === "pending").length ?? 0;
  const approvedCount =
    snapshot?.approvals.filter((item) => item.status === "approved").length ?? 0;

  function applyDecision(approval: ApprovalRequest, decision: Decision, decidedAt: string) {
    const nextStatus: ApprovalStatus = decision;
    setSnapshot((current) => {
      if (!current) return current;
      const event = createDecisionEvent(approval, decision, decidedAt);

      return {
        ...current,
        approvals: current.approvals.map((item) =>
          item.id === approval.id
            ? {
                ...item,
                status: nextStatus,
                approver: "Local reviewer",
                decidedAt,
              }
            : item
        ),
        auditEvents: [...current.auditEvents, event],
      };
    });
  }

  async function handleDecision(approval: ApprovalRequest, decision: Decision) {
    if (approval.status !== "pending") return;

    const decidedAt = new Date().toISOString();
    setDecidingId(approval.id);
    setMessage(null);

    try {
      if (source === "api") {
        const response = await fetch(`/api/governance/approvals/${approval.id}/decision`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ decision, decidedAt }),
        });

        if (!response.ok) {
          throw new Error(`Decision API returned ${response.status}`);
        }
      }

      applyDecision(approval, decision, decidedAt);
      setMessage(
        source === "api"
          ? `Decision recorded through the governance API.`
          : `Decision stored locally in the fixture session.`
      );
    } catch {
      applyDecision(approval, decision, decidedAt);
      setMessage("Decision API is unavailable; the UI applied the decision locally.");
    } finally {
      setDecidingId(null);
    }
  }

  async function handleExport() {
    if (!snapshot || !selectedApproval) return;

    setExporting(true);
    setMessage(null);

    try {
      if (source === "api") {
        const response = await fetch(
          `/api/governance/evidence-report?runId=${encodeURIComponent(selectedApproval.runId)}`
        );

        if (response.ok) {
          const blob = await response.blob();
          const url = URL.createObjectURL(blob);
          const link = document.createElement("a");
          link.href = url;
          link.download = `${selectedApproval.runId}-evidence-report.md`;
          link.click();
          URL.revokeObjectURL(url);
          setMessage("Evidence report exported from the governance API.");
          return;
        }
      }

      const report = buildEvidenceReportMarkdown(snapshot, selectedApproval.runId);
      downloadTextFile(`${selectedApproval.runId}-evidence-report.md`, report);
      setMessage(
        source === "api"
          ? "Evidence export API is unavailable; generated the report from current UI data."
          : "Evidence report generated from the replaceable fixture."
      );
    } finally {
      setExporting(false);
    }
  }

  if (loading) {
    return (
      <div className="py-10 text-center text-sm text-gray-400">
        Loading governance workspace...
      </div>
    );
  }

  if (!snapshot || !selectedApproval) {
    return (
      <div className="rounded-lg border border-gray-200 bg-white p-8 text-center text-sm text-gray-500">
        No governance approval requests are available.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-lg border border-gray-200 bg-white p-4">
          <div className="text-2xl font-semibold text-gray-900">{pendingCount}</div>
          <div className="mt-1 text-xs text-gray-500">Pending approvals</div>
        </div>
        <div className="rounded-lg border border-gray-200 bg-white p-4">
          <div className="text-2xl font-semibold text-green-700">{approvedCount}</div>
          <div className="mt-1 text-xs text-gray-500">Approved sends</div>
        </div>
        <div className="rounded-lg border border-gray-200 bg-white p-4">
          <div className="text-2xl font-semibold text-blue-700">
            {source === "api" ? "API" : "Fixture"}
          </div>
          <div className="mt-1 text-xs text-gray-500">Data source</div>
        </div>
      </div>

      {message && (
        <div className="rounded-lg border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-800">
          {message}
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(320px,420px)_1fr]">
        <section className="rounded-lg border border-gray-200 bg-white">
          <div className="border-b border-gray-100 px-5 py-4">
            <h2 className="text-sm font-semibold text-gray-900">Approval Queue</h2>
            <p className="mt-1 text-xs text-gray-500">
              Candidate email sends that need policy review before execution.
            </p>
          </div>

          <div className="divide-y divide-gray-100">
            {snapshot.approvals.map((approval) => {
              const active = approval.id === selectedApproval.id;
              return (
                <button
                  key={approval.id}
                  type="button"
                  onClick={() => setSelectedId(approval.id)}
                  className={`block w-full px-5 py-4 text-left transition-colors ${
                    active ? "bg-blue-50" : "hover:bg-gray-50"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-gray-900">
                        {approval.candidate.displayLabel}
                      </div>
                      <div className="mt-0.5 truncate text-xs text-gray-500">
                        {approval.candidate.roleLabel} at {approval.candidate.companyLabel}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${statusClassName(
                        approval.status
                      )}`}
                    >
                      {titleCase(approval.status)}
                    </span>
                  </div>

                  <div className="mt-3 flex items-center gap-2">
                    <span
                      className={`rounded-full border px-2.5 py-1 text-xs font-medium ${riskClassName(
                        approval.riskLevel
                      )}`}
                    >
                      {titleCase(approval.riskLevel)} risk
                    </span>
                    <span className="text-xs text-gray-400">
                      {formatDateTime(approval.requestedAt)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        <section className="space-y-5">
          <div className="rounded-lg border border-gray-200 bg-white">
            <div className="flex flex-col gap-4 border-b border-gray-100 px-5 py-4 md:flex-row md:items-start md:justify-between">
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-gray-900">
                  {selectedApproval.action === "send_candidate_email"
                    ? "Send Candidate Email"
                    : titleCase(selectedApproval.action)}
                </h2>
                <p className="mt-1 text-xs text-gray-500">
                  {selectedApproval.campaignName} / {selectedApproval.policyVersion}
                </p>
              </div>
              <button
                type="button"
                onClick={handleExport}
                disabled={exporting}
                className="self-start rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-gray-700 disabled:opacity-50"
              >
                {exporting ? "Exporting..." : "Export Evidence"}
              </button>
            </div>

            <div className="grid grid-cols-1 gap-5 p-5 xl:grid-cols-[minmax(0,1fr)_260px]">
              <div className="min-w-0">
                <div className="rounded-md border border-gray-200 bg-slate-50 p-4">
                  <div className="text-xs font-medium uppercase tracking-wide text-gray-500">
                    Redacted email draft
                  </div>
                  <div className="mt-3 text-sm font-semibold text-gray-900">
                    {selectedApproval.subject}
                  </div>
                  <p className="mt-2 whitespace-pre-line text-sm leading-6 text-gray-700">
                    {selectedApproval.redactedPreview}
                  </p>
                  <div className="mt-3 break-all rounded bg-white px-3 py-2 text-xs text-gray-500">
                    Body hash: {selectedApproval.bodyHash}
                  </div>
                </div>

                <div className="mt-4 rounded-md border border-amber-200 bg-amber-50 p-4">
                  <div className="text-xs font-semibold uppercase tracking-wide text-amber-800">
                    Untrusted candidate content
                  </div>
                  <ul className="mt-3 space-y-2 text-sm leading-6 text-amber-900">
                    {selectedApproval.untrustedCandidateContent.map((content) => (
                      <li key={content} className="flex gap-2">
                        <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
                        <span>{content}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
                  <div className="rounded-md border border-gray-200 p-4">
                    <div className="text-xs font-medium text-gray-500">Candidate (redacted)</div>
                    <div className="mt-2 text-sm font-medium text-gray-900">
                      {selectedApproval.candidate.displayLabel}
                    </div>
                    <div className="text-xs text-gray-500">
                      ID: {selectedApproval.candidate.id}
                    </div>
                    <div className="mt-1 text-xs text-gray-500">
                      {selectedApproval.candidate.maskedEmail}
                    </div>
                    <div className="mt-1 text-xs text-gray-500">
                      {selectedApproval.candidate.roleLabel}, {selectedApproval.candidate.companyLabel}
                    </div>
                  </div>

                  <div className="rounded-md border border-gray-200 p-4">
                    <div className="text-xs font-medium text-gray-500">Policy gate</div>
                    <div className="mt-2 text-sm font-medium text-gray-900">
                      {titleCase(selectedApproval.policyDecision)}
                    </div>
                    <div className="mt-1 text-xs text-gray-500">
                      Redacted fields: {selectedApproval.piiFields.join(", ")}
                    </div>
                    <div className="mt-1 text-xs text-gray-500">
                      Policy: {selectedApproval.policyVersion}
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <div className="rounded-md border border-gray-200 p-4">
                  <div className="text-xs font-medium text-gray-500">Review reasons</div>
                  <ul className="mt-3 space-y-2 text-sm text-gray-700">
                    {selectedApproval.reasons.map((reason) => (
                      <li key={reason} className="flex gap-2">
                        <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-gray-400" />
                        <span>{reason}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-md border border-gray-200 p-4">
                  <div className="text-xs font-medium text-gray-500">Replay evidence</div>
                  <dl className="mt-3 space-y-2 text-xs">
                    <div>
                      <dt className="font-medium text-gray-500">Policy version</dt>
                      <dd className="mt-0.5 break-all text-gray-700">
                        {selectedApproval.policyVersion}
                      </dd>
                    </div>
                    <div>
                      <dt className="font-medium text-gray-500">Approval token</dt>
                      <dd className="mt-0.5 break-all text-gray-700">
                        {selectedApproval.approvalTokenFingerprint}
                      </dd>
                    </div>
                    <div>
                      <dt className="font-medium text-gray-500">Expires</dt>
                      <dd className="mt-0.5 text-gray-700">
                        {formatDateTime(selectedApproval.approvalExpiresAt)}
                      </dd>
                    </div>
                    <div>
                      <dt className="font-medium text-gray-500">Candidate hash</dt>
                      <dd className="mt-0.5 break-all text-gray-700">
                        {selectedApproval.candidateHash}
                      </dd>
                    </div>
                    <div>
                      <dt className="font-medium text-gray-500">Body hash</dt>
                      <dd className="mt-0.5 break-all text-gray-700">
                        {selectedApproval.bodyHash}
                      </dd>
                    </div>
                    <div>
                      <dt className="font-medium text-gray-500">Action hash</dt>
                      <dd className="mt-0.5 break-all text-gray-700">
                        {selectedApproval.actionHash}
                      </dd>
                    </div>
                    <div>
                      <dt className="font-medium text-gray-500">Params hash</dt>
                      <dd className="mt-0.5 break-all text-gray-700">
                        {selectedApproval.paramsHash}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleDecision(selectedApproval, "approved")}
                    disabled={selectedApproval.status !== "pending" || decidingId !== null}
                    className="flex-1 rounded-md bg-green-600 px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-green-700 disabled:opacity-50"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDecision(selectedApproval, "rejected")}
                    disabled={selectedApproval.status !== "pending" || decidingId !== null}
                    className="flex-1 rounded-md bg-red-600 px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-red-700 disabled:opacity-50"
                  >
                    Reject
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-gray-200 bg-white">
            <div className="border-b border-gray-100 px-5 py-4">
              <h2 className="text-sm font-semibold text-gray-900">Audit Replay Timeline</h2>
              <p className="mt-1 text-xs text-gray-500">
                Ordered agent, model, tool, approval, and action events for the selected run.
              </p>
            </div>

            <div className="p-5">
              {selectedEvents.length === 0 ? (
                <div className="rounded-md border border-dashed border-gray-200 py-8 text-center text-sm text-gray-400">
                  No audit events found for this run.
                </div>
              ) : (
                <ol className="space-y-4">
                  {selectedEvents.map((event) => (
                    <li key={event.id} className="grid grid-cols-[104px_16px_minmax(0,1fr)] gap-4">
                      <time className="pt-0.5 text-xs text-gray-400">
                        {formatDateTime(event.occurredAt)}
                      </time>
                      <div className="flex justify-center pt-1">
                        <span
                          className={`h-3 w-3 rounded-full ${timelineStatusClassName(
                            event.status
                          )}`}
                          aria-label={event.status}
                        />
                      </div>
                      <div className="min-w-0 rounded-md border border-gray-200 p-4">
                        <div className="flex flex-col gap-2 md:flex-row md:items-start md:justify-between">
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-gray-900">
                              {event.title}
                            </div>
                            <div className="mt-1 text-xs text-gray-500">
                              {event.type} by {event.actor}
                            </div>
                          </div>
                          <span className="self-start rounded-full bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-600">
                            {titleCase(event.status)}
                          </span>
                        </div>
                        <p className="mt-3 text-sm leading-6 text-gray-700">{event.summary}</p>
                        {event.evidence.length > 0 && (
                          <dl className="mt-3 grid grid-cols-1 gap-2 text-xs md:grid-cols-2">
                            {event.evidence.map((item) => (
                              <div key={`${event.id}-${item.label}`} className="rounded bg-slate-50 p-2">
                                <dt className="font-medium text-gray-500">{item.label}</dt>
                                <dd className="mt-0.5 break-all text-gray-700">{item.value}</dd>
                              </div>
                            ))}
                          </dl>
                        )}
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
