import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import {
  createEvidenceReportForEmail,
  GovernanceRepositoryError,
  listEvidenceReports,
} from "@/lib/governance/repository";

export async function GET(request: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const params = request.nextUrl.searchParams;
  const reports = await listEvidenceReports({
    emailId: params.get("emailId") ?? undefined,
    campaignId: params.get("campaignId") ?? undefined,
    take: parseTake(params.get("take")),
  });

  return NextResponse.json({ reports });
}

export async function POST(request: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json();
  if (!body.emailId || typeof body.emailId !== "string") {
    return NextResponse.json({ error: "emailId is required" }, { status: 400 });
  }

  try {
    const report = await createEvidenceReportForEmail({
      emailId: body.emailId,
      generatedByUserId: session.user.id,
    });
    return NextResponse.json({ report }, { status: 201 });
  } catch (err) {
    if (err instanceof GovernanceRepositoryError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    throw err;
  }
}

function parseTake(value: string | null): number {
  if (!value) return 50;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return 50;
  return Math.min(Math.max(Math.trunc(parsed), 1), 100);
}
