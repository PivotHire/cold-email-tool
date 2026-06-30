import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import {
  decideApproval,
  GovernanceRepositoryError,
} from "@/lib/governance/repository";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const body = await request.json();
  const decision = body.decision === "approve" || body.decision === "reject"
    ? body.decision
    : null;

  if (!decision) {
    return NextResponse.json(
      { error: 'decision must be "approve" or "reject"' },
      { status: 400 }
    );
  }

  try {
    const approval = await decideApproval({
      approvalId: id,
      reviewerUserId: session.user.id,
      decision,
      reason: typeof body.reason === "string" ? body.reason : undefined,
    });
    return NextResponse.json({ approval });
  } catch (err) {
    if (err instanceof GovernanceRepositoryError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    throw err;
  }
}
