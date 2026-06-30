import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { buildEvidenceReportMarkdown } from "@/lib/governance";
import {
  listApprovalQueue,
  listAuditEvents,
} from "@/lib/governance/repository";
import { buildGovernanceSnapshot } from "@/lib/governance/view-model";

export async function GET(request: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const runId = request.nextUrl.searchParams.get("runId");
  if (!runId) {
    return NextResponse.json({ error: "runId is required" }, { status: 400 });
  }

  const approvals = await listApprovalQueue();
  const matchingApprovals = approvals.filter((approval) => approval.runId === runId);
  if (matchingApprovals.length === 0) {
    return NextResponse.json({ error: "Approval run not found" }, { status: 404 });
  }

  const events = await listAuditEvents({ runId, take: 200 });
  const snapshot = buildGovernanceSnapshot({
    approvals: matchingApprovals,
    events,
  });
  const markdown = buildEvidenceReportMarkdown(snapshot, runId);

  return new NextResponse(markdown, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": `attachment; filename="${runId}-evidence-report.md"`,
    },
  });
}
