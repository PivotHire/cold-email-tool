import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import {
  listApprovalQueue,
  normalizeApprovalStatus,
} from "@/lib/governance/repository";

export async function GET(request: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const statusParam = request.nextUrl.searchParams.get("status");
  const status = normalizeApprovalStatus(statusParam);
  if (statusParam && !status) {
    return NextResponse.json({ error: "Invalid approval status" }, { status: 400 });
  }

  const approvals = await listApprovalQueue(status);
  return NextResponse.json({ approvals });
}
