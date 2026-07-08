# Contributing

Thanks for helping make Executioner sharper, safer, and easier to inspect.

Executioner handles sensitive personal and operational context, so contributions are reviewed with a bias toward simple boundaries, deterministic scheduling, and testable behavior.

## What Belongs Here

Good fits for this public repository:

- Brain dump review, scheduling, execution, buckets, playbooks, constraints, and app workflow state.
- Deterministic scheduling rules, capacity logic, daily deduplication, dependency handling, and account-access behavior.
- Security hardening, tests, migrations, fake fixtures, and public docs that make the product easier to trust.
- Accessibility, reliability, and local developer-experience improvements.

Not a fit for this repository:

- Production provider settings, secrets, customer data, private access links, billing configuration, hosted deployment wiring, and internal operations.
- Marketing campaigns, launch plans, admin/operator tools, and internal runbooks.
- Local agent files, private plans, scratch files, generated attachments, logs, Supabase `.temp` metadata, or private workflow docs.

## Local Setup

Use Node 24 and Bun 1.1 or newer.

```bash
npm install
cp .env.example .env.local
npm run typecheck
npm test
npm run build
```

Run the app:

```bash
npm run dev
```

Then open [http://localhost:8080](http://localhost:8080).

## Optional Provider Setup

You may configure your own local Supabase, Stripe test account, model provider key, and Resend key in `.env.local`.

Do not commit real credentials. Do not use production customer data for local development. If a change can be tested with local fixtures or test accounts, prefer that path.

## Before Opening a Pull Request

Run:

```bash
npm run typecheck
npm test
npm run lint
npm run build
npm run audit:prod
```

Add or update tests when changing:

- Auth, account access, access-key exchange, access-key rotation, or account deletion.
- Stripe checkout, portal creation, or webhook handling.
- Supabase Edge Functions, service-role behavior, or RLS assumptions.
- Brain dump processing, transcription, model prompts, scheduling rules, or capacity logic.

## Pull Request Checklist

- The change is scoped to the stated problem.
- Brain dump proposals remain review-before-commit.
- Scheduling rules remain deterministic and covered by tests.
- Secrets, service-role keys, model keys, access keys, and provider tokens remain server-side.
- No private plans, access links, local auth bypass details, logs, Supabase `.temp` files, or generated scratch assets are included.
- Public docs were updated if behavior changed.

## Security Reports

Do not open public issues for vulnerabilities. Follow [SECURITY.md](SECURITY.md).
