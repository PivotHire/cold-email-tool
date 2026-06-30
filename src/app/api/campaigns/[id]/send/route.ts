import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { buildSignature, sendEmail } from "@/lib/email-sender";
import { evaluateCandidateOutreachPolicy, type ApprovalStatus } from "@/lib/governance/policy";
import {
  ensureApprovalRequest,
  approvalStatusForAction,
  findApprovalByActionId,
  recordGovernanceEvent,
} from "@/lib/governance/repository";
import {
  COLD_EMAIL_SEND_ACTION,
  GOVERNANCE_EVENT_SCHEMA_VERSION,
  candidateOutreachRunId,
  createCandidateOutreachAction,
  governanceEventTypes,
} from "@/lib/governance/schema";
import { eventForAction, executeGovernedTool } from "@/lib/governance/tool-wrapper";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const campaign = await prisma.campaign.findUnique({ where: { id } });
  if (!campaign) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
  });
  if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });

  await prisma.campaign.update({
    where: { id },
    data: { status: "SENDING" },
  });

  const signature = buildSignature(user.signature, {
    name: user.name,
    title: user.title,
    email: user.email,
  });

  const appUrl = process.env.APP_URL || process.env.NEXTAUTH_URL || "http://localhost:3000";

  const approvedEmails = await prisma.email.findMany({
    where: { campaignId: id, status: "APPROVED" },
    include: { contact: true },
  });

  let sent = 0;
  let failed = 0;
  let blocked = 0;
  let pendingApprovals = 0;
  let auditFailures = 0;
  let skipped = 0;
  const runId = candidateOutreachRunId(id);

  await recordGovernanceEvent({
    schemaVersion: GOVERNANCE_EVENT_SCHEMA_VERSION,
    runId,
    actionId: `campaign:${id}:send`,
    actionType: COLD_EMAIL_SEND_ACTION,
    eventType: governanceEventTypes.agentRunStarted,
    actorUserId: user.id,
    campaignId: id,
    payload: {
      approvedEmailCount: approvedEmails.length,
    },
  });

  for (const email of approvedEmails) {
    const action = createCandidateOutreachAction({
      runId,
      campaignId: campaign.id,
      campaignName: campaign.name,
      emailId: email.id,
      subject: email.subject,
      body: email.body,
      contact: {
        id: email.contact.id,
        name: email.contact.name,
        email: email.contact.email,
        company: email.contact.company,
        title: email.contact.title,
      },
      actor: {
        userId: user.id,
        name: user.name,
        email: user.email,
        title: user.title,
      },
    });

    const alreadySent = await prisma.email.findFirst({
      where: {
        contactId: email.contactId,
        status: "SENT",
        id: { not: email.id },
      },
    });

    if (alreadySent) {
      await prisma.email.update({
        where: { id: email.id },
        data: { status: "SENT", sentAt: new Date() },
      });
      await recordGovernanceEvent(
        eventForAction(action, "action.skipped", {
          reason: "A sent email already exists for this contact.",
          skippedByEmailId: alreadySent.id,
        })
      );
      sent++;
      skipped++;
      continue;
    }

    const approval = await findApprovalByActionId(action.actionId);
    const result = await executeGovernedTool({
      action,
      approvalStatus: approvalStatusForAction(approval, action) as ApprovalStatus | undefined,
      evaluate: evaluateCandidateOutreachPolicy,
      requestApproval: (decision) => ensureApprovalRequest(action, decision),
      emitEvent: async (eventType, payload) => {
        await recordGovernanceEvent(eventForAction(action, eventType, payload));
      },
      execute: async () => {
        if (!user.smtpHost || !user.smtpPort || !user.smtpUser || !user.smtpPass) {
          throw new Error("SMTP not configured. Go to Settings to set up your email.");
        }

        try {
          await sendEmail({
            to: email.contact.email,
            subject: email.subject,
            body: email.body,
            signature,
            emailId: email.id,
            campaignName: campaign.name,
            smtp: {
              host: user.smtpHost,
              port: user.smtpPort,
              user: user.smtpUser,
              pass: user.smtpPass,
            },
            fromName: user.name,
            fromEmail: user.email,
            appUrl,
          });

          await prisma.email.update({
            where: { id: email.id },
            data: { status: "SENT", sentAt: new Date() },
          });

          return { emailId: email.id };
        } catch (err) {
          await prisma.email.update({
            where: { id: email.id },
            data: { status: "FAILED" },
          });
          throw err;
        }
      },
    });

    if (result.status === "executed") {
      sent++;
    } else if (result.status === "approval_required") {
      pendingApprovals++;
    } else if (
      result.status === "failed" &&
      result.reason.startsWith("SMTP not configured")
    ) {
      blocked++;
    } else if (result.status === "audit_failed") {
      auditFailures++;
      blocked++;
    } else if (result.status === "failed") {
      console.error(`Failed to send email ${email.id}:`, result.reason);
      failed++;
    } else {
      blocked++;
    }
  }

  const remainingApproved = await prisma.email.count({
    where: { campaignId: id, status: "APPROVED" },
  });

  if (remainingApproved === 0) {
    await prisma.campaign.update({
      where: { id },
      data: { status: "COMPLETED" },
    });
  }

  return NextResponse.json({
    sent,
    failed,
    blocked,
    pendingApprovals,
    skipped,
    auditFailures,
  });
}
