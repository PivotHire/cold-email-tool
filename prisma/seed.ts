import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import bcryptjs from "bcryptjs";
import { config } from "dotenv";

config({ path: ".env.local" });
config();

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

const DEMO_CAMPAIGN_ID = "demo-governed-candidate-outreach";

const demoContacts = [
  {
    email: "ada.rivera@example.test",
    name: "Ada Rivera",
    company: "Northstar Clinics",
    title: "VP Talent Operations",
    industry: "Healthcare",
    segment: "TRADITIONAL" as const,
    tags: ["governance-demo", "candidate-outreach", "synthetic"],
    companyInfo: {
      source: "seed-demo",
      note: "Synthetic healthcare recruiting buyer for approval and evidence demos.",
      riskSignals: ["regulated-data-context", "candidate-outreach"],
    },
    emailSubject: "Governed recruiting outreach for Northstar",
    emailBody:
      "Hi Ada,\n\nI noticed Northstar is scaling clinical engineering roles while keeping candidate communications consistent across regions. PivotHire can help your recruiting agents draft outreach, but keep every candidate-facing action behind approval with a complete audit trail.\n\nWould it be useful to compare how teams review, approve, and export evidence before an AI agent sends candidate email?",
  },
  {
    email: "noah.patel@example.test",
    name: "Noah Patel",
    company: "Atlas FinOps",
    title: "Head of Recruiting Systems",
    industry: "Financial Services",
    segment: "TRADITIONAL" as const,
    tags: ["governance-demo", "candidate-outreach", "synthetic"],
    companyInfo: {
      source: "seed-demo",
      note: "Synthetic financial-services recruiting buyer for policy-gated outreach demos.",
      riskSignals: ["approval-required", "external-candidate-message"],
    },
    emailSubject: "Approval gates for AI recruiting workflows",
    emailBody:
      "Hi Noah,\n\nAtlas FinOps looks like the kind of team where recruiting automation has to be fast without losing control over candidate touchpoints. PivotHire is testing an approval gateway that records agent intent, reviewer decisions, and the final outreach evidence package before anything goes out.\n\nOpen to a short walkthrough using a synthetic candidate campaign?",
  },
  {
    email: "maya.chen@example.test",
    name: "Maya Chen",
    company: "SignalWorks AI",
    title: "People Ops Lead",
    industry: "AI Infrastructure",
    segment: "STARTUP" as const,
    tags: ["governance-demo", "candidate-outreach", "synthetic"],
    companyInfo: {
      source: "seed-demo",
      note: "Synthetic startup recruiting buyer for cold-email governance demos.",
      riskSignals: ["startup-speed", "brand-risk"],
    },
    emailSubject: "Reviewable AI outbound before it reaches candidates",
    emailBody:
      "Hi Maya,\n\nSignalWorks is hiring in a market where candidate experience is part of the brand. PivotHire can show how an AI recruiting assistant drafts outbound, pauses for approval, and leaves an audit replay plus evidence report for each candidate touch.\n\nWould a local demo of that review loop be helpful?",
  },
];

async function main() {
  const passwordHash = await bcryptjs.hash("pivothire2026", 10);

  const kevin = await prisma.user.upsert({
    where: { email: "kevin.zhong@pivothire.tech" },
    update: {},
    create: {
      email: "kevin.zhong@pivothire.tech",
      password: passwordHash,
      name: "Kevin Zhong",
      title: "CEO",
    },
  });

  await prisma.user.upsert({
    where: { email: "joshua.chen@pivothire.tech" },
    update: {},
    create: {
      email: "joshua.chen@pivothire.tech",
      password: passwordHash,
      name: "Joshua Chen",
      title: "CTO",
    },
  });

  await prisma.template.upsert({
    where: { id: "base-template" },
    update: {},
    create: {
      id: "base-template",
      name: "Base Template",
      type: "BASE",
      content: `You are writing a cold outreach email on behalf of PivotHire, an AI-driven outsourcing platform that connects businesses with vetted engineering talent from China.

Key value props:
- Access to rigorously vetted engineers specializing in ML/AI, full-stack, and mobile development
- AI-managed project delivery with automated code review and timeline management
- Cross-border compliance, IP protection, and escrow-based payment built in
- Faster and more cost-effective than traditional hiring or freelance platforms

Tone: Professional but warm. Direct, not salesy. Show you understand their specific situation.
Write in English. Keep subject lines under 60 characters. Keep body under 150 words.
Do NOT include a sign-off, closing, or signature (e.g. "Best regards", a name, title, or contact details) — the sender's signature is appended automatically, so adding one here duplicates the footer.
Output JSON: { "subject": "...", "body": "..." }
The body should be plain text (no HTML). Use \\n for line breaks.`,
      createdById: kevin.id,
    },
  });

  await prisma.template.upsert({
    where: { id: "segment-startup" },
    update: {},
    create: {
      id: "segment-startup",
      name: "Startup Segment",
      type: "SEGMENT",
      segment: "STARTUP",
      content: `This email targets a startup. Emphasize:
- Speed: get engineers onboarded in days, not months
- Flexibility: scale team up/down as needed
- Cost: fraction of US hiring costs without sacrificing quality
- Focus on their core product while we handle engineering capacity`,
      createdById: kevin.id,
    },
  });

  await prisma.template.upsert({
    where: { id: "segment-traditional" },
    update: {},
    create: {
      id: "segment-traditional",
      name: "Traditional Enterprise Segment",
      type: "SEGMENT",
      segment: "TRADITIONAL",
      content: `This email targets a traditional enterprise looking to digitize. Emphasize:
- Digital transformation expertise: modernize legacy systems
- Reliability: managed delivery with milestones and guarantees
- Long-term partnership: dedicated team that learns your business
- ROI: concrete examples of cost savings from modernization`,
      createdById: kevin.id,
    },
  });

  const contacts = [];
  for (const contact of demoContacts) {
    contacts.push(
      await prisma.contact.upsert({
        where: { email: contact.email },
        update: {
          name: contact.name,
          company: contact.company,
          title: contact.title,
          industry: contact.industry,
          segment: contact.segment,
          source: "seed-demo",
          companyInfo: contact.companyInfo,
          tags: contact.tags,
          ownerId: kevin.id,
        },
        create: {
          email: contact.email,
          name: contact.name,
          company: contact.company,
          title: contact.title,
          industry: contact.industry,
          segment: contact.segment,
          source: "seed-demo",
          companyInfo: contact.companyInfo,
          tags: contact.tags,
          ownerId: kevin.id,
        },
      })
    );
  }

  const campaign = await prisma.campaign.upsert({
    where: { id: DEMO_CAMPAIGN_ID },
    update: {
      name: "Governed candidate outreach demo",
      status: "REVIEW",
      segment: "TRADITIONAL",
      industry: "Recruiting Agent Governance",
      templatePrompt:
        "Synthetic local PoC path: policy-gated cold email candidate outreach awaiting human approval and evidence export.",
      createdById: kevin.id,
    },
    create: {
      id: DEMO_CAMPAIGN_ID,
      name: "Governed candidate outreach demo",
      status: "REVIEW",
      segment: "TRADITIONAL",
      industry: "Recruiting Agent Governance",
      templatePrompt:
        "Synthetic local PoC path: policy-gated cold email candidate outreach awaiting human approval and evidence export.",
      createdById: kevin.id,
    },
  });

  for (const [index, contact] of contacts.entries()) {
    const demoContact = demoContacts[index];
    await prisma.email.upsert({
      where: {
        contactId_campaignId: {
          contactId: contact.id,
          campaignId: campaign.id,
        },
      },
      update: {
        subject: demoContact.emailSubject,
        body: demoContact.emailBody,
        status: "GENERATED",
        sentAt: null,
      },
      create: {
        contactId: contact.id,
        campaignId: campaign.id,
        subject: demoContact.emailSubject,
        body: demoContact.emailBody,
        status: "GENERATED",
      },
    });
  }

  console.log(
    `Seed completed: users=2 templates=3 demoCampaign=${DEMO_CAMPAIGN_ID} demoContacts=${contacts.length}`
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
