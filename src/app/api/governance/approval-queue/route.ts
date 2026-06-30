import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import {
  listApprovalQueue,
  listAuditEvents,
  normalizeApprovalStatus,
} from "@/lib/governance/repository";
import { buildGovernanceSnapshot } from "@/lib/governance/view-model";

export async function GET(request: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const statusParam = request.nextUrl.searchParams.get("status");
  const status = normalizeApprovalStatus(statusParam?.toUpperCase() ?? null);
  if (statusParam && !status) {
    return NextResponse.json({ error: "Invalid approval status" }, { status: 400 });
  }

  const approvals = await listApprovalQueue(status);
  const events = await listAuditEvents({ take: 200 });

  return NextResponse.json(buildGovernanceSnapshot({ approvals, events }));
}
