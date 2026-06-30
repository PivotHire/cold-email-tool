import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { listAuditEvents } from "@/lib/governance/repository";

export async function GET(request: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const params = request.nextUrl.searchParams;
  const take = parseTake(params.get("take"));
  const events = await listAuditEvents({
    actionId: params.get("actionId") ?? undefined,
    runId: params.get("runId") ?? undefined,
    campaignId: params.get("campaignId") ?? undefined,
    emailId: params.get("emailId") ?? undefined,
    contactId: params.get("contactId") ?? undefined,
    take,
  });

  return NextResponse.json({ events });
}

function parseTake(value: string | null): number {
  if (!value) return 200;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return 200;
  return Math.min(Math.max(Math.trunc(parsed), 1), 500);
}
