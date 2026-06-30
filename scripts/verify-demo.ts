import { PrismaPg } from "@prisma/adapter-pg";
import { config } from "dotenv";
import { PrismaClient } from "../src/generated/prisma/client";

config({ path: ".env.local" });
config();

const DEMO_CAMPAIGN_ID = "demo-governed-candidate-outreach";
const DEMO_GOVERNANCE_RUN_ID = "demo-governance-run-candidate-outreach";
const DEMO_USER_EMAIL = "kevin.zhong@pivothire.tech";
const DEMO_CONTACT_EMAILS = [
  "ada.rivera@example.test",
  "noah.patel@example.test",
  "maya.chen@example.test",
];

interface CliOptions {
  baseUrl?: string;
}

function readOptions(): CliOptions {
  const baseUrlIndex = process.argv.indexOf("--base-url");
  return {
    baseUrl:
      baseUrlIndex >= 0 && process.argv[baseUrlIndex + 1]
        ? process.argv[baseUrlIndex + 1]
        : undefined,
  };
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

async function verifyHttp(baseUrl: string) {
  const loginUrl = new URL("/login", baseUrl);
  const contactsUrl = new URL("/api/contacts", baseUrl);

  const loginResponse = await fetch(loginUrl);
  assert(
    loginResponse.status < 500,
    `GET ${loginUrl.toString()} returned ${loginResponse.status}`
  );

  const contactsResponse = await fetch(contactsUrl);
  assert(
    contactsResponse.status === 401,
    `GET ${contactsUrl.toString()} should require auth and return 401, got ${contactsResponse.status}`
  );
}

async function main() {
  const options = readOptions();
  const connectionString = process.env.DATABASE_URL;
  assert(connectionString, "DATABASE_URL is required. Copy .env.example to .env.local first.");

  const adapter = new PrismaPg({ connectionString });
  const prisma = new PrismaClient({ adapter });

  try {
    const [user, contacts, campaign, governanceApproval, governanceEvents] =
      await Promise.all([
      prisma.user.findUnique({ where: { email: DEMO_USER_EMAIL } }),
      prisma.contact.findMany({
        where: { email: { in: DEMO_CONTACT_EMAILS } },
        orderBy: { email: "asc" },
      }),
      prisma.campaign.findUnique({
        where: { id: DEMO_CAMPAIGN_ID },
        include: {
          emails: {
            include: { contact: true },
            orderBy: { createdAt: "asc" },
          },
        },
      }),
      prisma.governanceApproval.findFirst({
        where: { runId: DEMO_GOVERNANCE_RUN_ID, status: "PENDING" },
      }),
      prisma.governanceEvent.findMany({
        where: { runId: DEMO_GOVERNANCE_RUN_ID },
        orderBy: { createdAt: "asc" },
      }),
    ]);

    assert(user, `Missing demo user ${DEMO_USER_EMAIL}`);
    assert(
      contacts.length === DEMO_CONTACT_EMAILS.length,
      `Expected ${DEMO_CONTACT_EMAILS.length} demo contacts, found ${contacts.length}`
    );
    assert(campaign, `Missing demo campaign ${DEMO_CAMPAIGN_ID}`);
    assert(campaign.status === "REVIEW", `Demo campaign should be REVIEW, got ${campaign.status}`);
    assert(
      campaign.emails.length === DEMO_CONTACT_EMAILS.length,
      `Expected ${DEMO_CONTACT_EMAILS.length} demo emails, found ${campaign.emails.length}`
    );

    const incompleteEmail = campaign.emails.find(
      (email) => email.status !== "GENERATED" || !email.subject || !email.body
    );
    assert(
      !incompleteEmail,
      `Demo email ${incompleteEmail?.id ?? "unknown"} is not ready for approval`
    );
    assert(
      governanceApproval,
      `Missing pending governance approval for ${DEMO_GOVERNANCE_RUN_ID}`
    );
    assert(
      governanceEvents.length >= 3,
      `Expected at least 3 governance replay events, found ${governanceEvents.length}`
    );

    if (options.baseUrl) {
      await verifyHttp(options.baseUrl);
    }

    console.log(
      [
        "Demo verification passed:",
        `user=${DEMO_USER_EMAIL}`,
        `campaign=${DEMO_CAMPAIGN_ID}`,
        `contacts=${contacts.length}`,
        `emails=${campaign.emails.length}`,
        `governanceApproval=${governanceApproval.id}`,
        `governanceEvents=${governanceEvents.length}`,
        options.baseUrl ? `http=${options.baseUrl}` : "http=skipped",
      ].join(" ")
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Demo verification failed: ${message}`);
  process.exitCode = 1;
});
