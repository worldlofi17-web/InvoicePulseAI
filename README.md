# InvoicePulse AI by ZERAM

Find the invoices that cost you money. InvoicePulse AI audits supplier invoices against purchase orders and contract rate cards, flags every rupee of leakage with evidence, and turns it into a Leak Report finance teams can act on.

Dark, calm, enterprise UI in the ZERAM family (sibling to AuditPulse AI), INR + GST aware, multi-tenant.

The app uses Drizzle ORM with Supabase Postgres for its database.

## Quick start

```bash
npm install
cp .env.example .env    # fill in the Supabase pooler URLs
npm run db:migrate     # apply the committed PostgreSQL migrations
npm run dev            # http://localhost:3000
```

Sign up for a Free Pilot organisation to start with an empty workspace. To populate a separate test database with sample invoices, run:

```bash
npx tsx scripts/seed.ts
```

## Environment variables

See `.env.example`. Key points:

- `DATABASE_URL` uses the Supabase transaction pooler (port 6543). `DATABASE_MIGRATION_URL` uses the session pooler (port 5432). Both examples use the bundled Supabase CA to verify TLS.
- PDF and image uploads create drafts for manual review. You can also import a CSV or enter invoices manually. No AI key is required.
- `S3_*`, `REDIS_URL`, `SENTRY_DSN` — production hooks documented in `.env.example`; local disk + DB-backed queue are used in dev.

## How it works

1. **Upload** invoices (drag-drop PDF/JPG/PNG/CSV, ≤10 MB, ≤30 files), POs and contract rates — or add invoices manually.
2. **Review** the draft on the invoice page. Check and correct the invoice details before running the audit.
3. **Audit (deterministic code)** — duplicates (exact + near), rate vs contract (tolerance), quantity vs PO, items not on PO, arithmetic, GST (slab/GSTIN/CGST-SGST-IGST), contract validity, price creep. The audit uses fixed rules to generate findings.
4. **Act** — Confirm / Dismiss (reason) / Recover (₹) / Comment, all version-checked (optimistic locking). Draft a polite dispute email to the supplier in one click.
5. **Report** — Leak Report dashboard + `/reports` with CSV export and printable PDF.

Rules (enable/disable, tolerance %, thresholds) are configured per organisation in **Settings** and re-audit immediately.

## Tests

```bash
npx vitest run tests/audit.test.ts   # every audit rule + failure-mode simulations
npm run build                        # production build
```

Critical-flow coverage in tests: exact/near duplicates, rate mismatch inside/outside tolerance, quantity mismatch, not-on-PO, arithmetic, GST errors, contract validity, price creep, disabled rules, malformed-input robustness, and cross-supplier isolation at the engine level (API routes additionally enforce `orgId` on every query — organisation A cannot read organisation B).

Playwright e2e is not wired in this sandbox (no browser runtime); the Vitest suite covers the rule engine, and the full auth → upload → audit → finding → recover flow is exercised manually against the seeded demo. This is listed honestly in `docs/FAILURE_MODES.md`.

## Project structure

```
src/app/            Landing, login/signup, (app) dashboard/invoices/findings/suppliers/contracts/reports/settings/system, api routes
src/app/api/        auth, invoices, findings, suppliers, contracts, settings, upload, audit/run, reports/export, health
src/lib/audit.ts    Deterministic audit engine (pure, unit-tested)
src/lib/audit-db.ts Loads org data, runs audit in a transaction
src/lib/seed.ts     Demo organisation (34 invoices incl. planted errors)
src/lib/auth.ts     bcrypt sessions (httpOnly cookies), rate limiting, activity log, default rules
src/db/schema.ts    Drizzle/PostgreSQL schema (DECIMAL money, indexes, soft deletes)
tests/              Vitest rule-engine tests
docs/               AUDIT_ENGINE.md, FAILURE_MODES.md
scripts/seed.ts     Explicit seed entrypoint
```

## Security & resilience highlights

- bcrypt password hashing, httpOnly session cookies, rate limiting on auth/upload.
- Zod validation on every API input; every query scoped by `orgId`.
- File magic-byte + size + type checks, SHA-256 duplicate-upload detection, sanitised filenames, storage outside `public/`.
- Transactions wrap audit runs (no half-saved audits); audit re-runs preserve confirmed/dismissed/recovered human decisions and only regenerate open findings.
- Soft deletes for invoices/suppliers/findings; optimistic locking (`version`) on invoices and findings.
- `/api/health` reports DB, queue depth, failed jobs and AI config. System page shows failed jobs with retry.

## Deploy

1. Provision PostgreSQL, set `DATABASE_URL` and other env vars (see `.env.example`).
2. Run `npm run db:migrate`. Generate migrations for schema changes with `npm run db:generate`.
3. `npm install && npm run build && npm run start`.
4. Optionally set S3 vars for file storage (production).

Daily backup (example): `pg_dump "$DATABASE_URL" > backup-$(date +%F).sql` — restore with `psql "$DATABASE_URL" < backup.sql`. Schedule via cron/system service in production.

## Keyboard & accessibility

Sidebar navigation, labelled forms, focus-visible outlines, aria-live toasts, progressbar roles, and a dark/light theme toggle in the top bar.

---
InvoicePulse AI by ZERAM · zeram.online · Pilot: pilot@zeram.online
