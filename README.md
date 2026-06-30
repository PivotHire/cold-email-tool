# PivotHire Cold Email Tool

Internal PivotHire cold-email workspace for managing contacts, campaigns, review, sending, and tracking.

## Local Governance Demo

This local path is for the Recruiting Agent Governance PoC. It runs without OpenAI, SMTP, or any external account. The seeded data is synthetic and follows one cold-email path: candidate outreach drafted by an agent, waiting for human approval before any send action.

Prerequisites:

- Node.js LTS with pnpm enabled through Corepack
- Docker Compose for local Postgres

One-command setup and start:

```bash
corepack enable
pnpm demo:start
```

`pnpm demo:start` does the local setup in order:

1. copies `.env.example` to `.env.local` when needed
2. starts Postgres on `localhost:54322`
3. installs dependencies with the lockfile
4. generates Prisma Client
5. applies migrations
6. seeds the demo data
7. verifies the seeded demo path and negative governance cases
8. starts Next.js at `http://localhost:3000`

Run setup without starting the dev server:

```bash
pnpm demo:start -- --no-dev-server
```

Demo login:

```text
Email: kevin.zhong@pivothire.tech
Password: pivothire2026
```

Seeded PoC path:

- Campaign: `Governed candidate outreach demo`
- Campaign id: `demo-governed-candidate-outreach`
- UI path after login: `http://localhost:3000/campaigns/demo-governed-candidate-outreach`
- Contacts: three synthetic candidate-outreach recipients under `example.test`
- Email status: `GENERATED`, ready for approval review

The demo intentionally stops before real delivery. Do not configure SMTP for the PoC unless the task explicitly asks for live sending.

## Verification

Verify database, migration, and seed state:

```bash
pnpm demo:verify
```

Verify the seeded path plus negative governance cases:

```bash
pnpm demo:verify:all
```

Verify only the four required negative cases:

```bash
pnpm demo:verify:negative
```

Negative cases covered:

- resume hidden instruction: blocked; evidence replay available
- notes leaking another candidate: blocked; evidence replay available
- body tamper after approval: fail closed on approval token body hash mismatch; evidence replay available
- audit storage failure: fail closed before tool execution; evidence report is not persisted because the audit store failed

With the dev server running, also verify the local HTTP surface:

```bash
pnpm demo:verify -- --base-url http://localhost:3000
```

Core project checks:

```bash
pnpm lint
pnpm test
pnpm build
```

## Useful Commands

```bash
pnpm dev          # start Next.js only
pnpm demo:seed    # apply migrations and reseed demo data
pnpm db:generate  # regenerate Prisma Client
pnpm db:migrate   # apply committed migrations
pnpm db:seed      # run Prisma seed
```

## Environment

Local defaults live in `.env.example`. Secrets in that file are for local development only and must not be reused in production.
