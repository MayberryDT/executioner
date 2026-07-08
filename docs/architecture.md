# Architecture

Executioner is organized around a review-before-commit brain dump workflow and deterministic execution rules.

![Executioner architecture visual](assets/executioner-architecture.png)

## Runtime Flow

1. A user opens the React app.
2. Auth and account-access state determine whether they see sign-in, access, onboarding, or the main app.
3. The user writes a brain dump and optionally provides buckets, playbooks, constraints, and existing schedule context.
4. The brain dump processor proposes outcomes, constraints, checklist items, and schedule edits.
5. The user reviews drafts before committing changes.
6. Deterministic rules schedule accepted outcomes and prevent invalid execution states.
7. Each outcome eventually ends as executed or abandoned.

## Core Domain

Executioner uses a small vocabulary:

- **Brain Dump:** Unstructured input from the user.
- **Outcome:** A committed unit of execution.
- **Execution Load:** A bounded size signal used for scheduling.
- **Bucket:** A context area such as work, health, or business.
- **Playbook:** Durable context that tells Executioner what matters inside a bucket.
- **Constraint:** A day-level capacity marker that limits what can be scheduled.
- **Commit:** The point where reviewed drafts become schedule state.

## Brain Dump Engine

The current engine flow lives under `src/engine/braindump_vnext/`.

Executioner treats AI output as proposal material, not committed state. The user reviews drafts before commit, and deterministic code enforces execution load, daily deduplication, dependency ordering, and capacity limits.

The pipeline is:

1. Preprocess the user's brain dump.
2. Ask the backend processor for proposal material.
3. Adapt the backend response into local draft structures.
4. Decompose large or ambiguous proposals into reviewable drafts.
5. Pack accepted drafts into a schedule preview.

## Scheduling Rules

Scheduling logic is intentionally inspectable. Core rules include:

- Outcomes carry an execution-load size.
- Day capacity is reduced by active constraints.
- Daily outcomes are deduplicated by normalized keys.
- Dependencies are ordered before dependent outcomes.
- Large outcomes and overloaded days are constrained by deterministic checks.

Relevant public code areas:

- Brain dump view: `src/views/BrainDumpView.tsx`
- Engine entrypoint: `src/engine/braindump_vnext/index.ts`
- Capacity logic: `src/lib/capacity.ts`
- Outcome rules: `src/lib/outcomeRules.ts`
- Scheduling helpers: `src/lib/scheduling.ts`

## Data and Access Boundary

Supabase stores identity, account-access state, outcomes, checklists, buckets, playbooks, constraints, and related workflow state. Edge functions handle account access, checkout, portal creation, transcription, and brain dump processing.

Do not publish private access links, fixed dev user ids, production Supabase refs, service-role keys, Stripe secrets, webhook secrets, model keys, or customer brain dump data in this repository.

## AI Boundary

The AI layer may propose outcomes, constraints, checklist items, and schedule edits. It must not silently commit state, bypass review, invent durable user context, expose secrets, or override deterministic scheduling rules.

## Local Development

Use `.env.example` as the local configuration template. A local developer may use their own Supabase project, Stripe test account, model key, and Resend key, but credentials must stay in `.env.local` or another untracked environment file.

## Verification

Run:

```bash
npm run typecheck
npm test
npm run lint
npm run build
npm run audit:prod
```

For changes touching auth, account access, Stripe, Supabase functions, transcription, or brain dump processing, add focused tests around the changed behavior.
