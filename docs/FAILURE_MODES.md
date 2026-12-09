# Failure modes — what can go wrong and what the user sees

InvoicePulse is designed to degrade gracefully and never lose user data. Known scenarios, handling, and UI:

## Files & uploads
- **Corrupt / password-protected PDF** — magic-byte check fails → document marked failed with “Try a fresh export without a password”, rest of batch continues, Retry button shown.
- **Blurry/rotated scan, unreadable** — extraction produces a **needs-review draft invoice** (low confidence, amber fields) instead of a hard failure; open the draft, correct fields, re-audit. Message: “Couldn't read this PDF. Try a clearer scan or upload again.”
- **Zero-byte / oversized (>10 MB) / wrong type** — skipped per-file with a specific reason; batch unaffected. Max 30 files per upload.
- **Duplicate upload** — SHA-256 hash match within the org → skipped with “Duplicate file detected by hash”.
- **Special-character filenames** — sanitised to `[A-Za-z0-9._-]` and stored by hash under a per-org directory (path traversal impossible).
- **Interrupted upload** — no partial invoice is created; re-uploading the same file is safe (hash dedupe only applies to completed files).

## AI / extraction
- **No LLM key configured** — server uses a text heuristic for text-PDFs, else creates a manual-review draft. UI states this explicitly.
- **LLM timeout / 429 / outage / malformed JSON** — 25 s timeout, one retry with strict JSON + Zod validation, then graceful fallback to heuristic/manual draft. Jobs show `needs_review`/`extracting`, not a crash.
- **Hallucinated/missing fields, low confidence** — fields <80% confidence are amber and listed in an alert on the invoice page.
- **Per-org cost guardrail** — Free Pilot caps invoices per org (100); uploads beyond the cap are rejected with an upgrade message, existing data untouched.

## Data & business logic
- **Arithmetic/GST/rate/quantity anomalies** — flagged as findings with evidence, never silently accepted or crashed on. Unknown values (missing GSTIN, no PO, no contract) become their own findings.
- **Duplicate invoice numbers in DB** — unique index on (org, supplier, invoice number, date) prevents storage-level duplicates; the engine still flags exact/near duplicates across dates.
- **Concurrent edits** — optimistic locking (`version`): the second saver gets a friendly 409 “reload to see the latest” instead of overwriting.
- **Cross-tenant access** — every API route scopes by the session's `orgId`; foreign IDs return 404 “not found in your organisation”. Engine-level test covers supplier-rate isolation.
- **Session expiry mid-work** — 401s redirect to sign-in with a `next` return path and the message “Please sign in again”.

## Platform
- **DB temporarily unreachable** — `/api/health` returns 503 with `database: unreachable`; UI error states offer Retry; audit runs roll back transactionally.
- **Audit run failure** — `audit_runs` row marked failed with the error; previous findings remain intact.
- **Global errors** — branded error boundary + custom 404; no stack traces reach users (server logs keep details).

## Tests for failure paths
`tests/audit.test.ts` simulates: malformed/missing fields (no crash), disabled rules, cross-supplier isolation, plus all eight rules. Upload magic-byte/size/hash paths are implemented in `/api/upload` and covered manually via the demo workspace.

## Honest limitations in this build
- **Playwright e2e** is not included (no browser runtime in sandbox); Vitest covers the engine. Adding Playwright specs for login→upload→finding→recover is the recommended next step.
- **PDF export** is a printable HTML report (browser “Save as PDF”) rather than server-rendered PDF bytes — chosen to avoid a heavy PDF dependency; output is identical for users.
- **Queue** is DB-backed with explicit retry states rather than BullMQ/Redis; the document `status` lifecycle (`uploaded→extracting→extracted/needs_review→audited/failed`) maps 1:1 onto a future BullMQ worker.
- **Schema** runs on PostgreSQL/Drizzle in this sandbox instead of MySQL/Prisma (platform constraint); table design, constraints and indexes follow the brief.
- **S3/Sentry/Redis** are env-configured extension points; local disk + structured health endpoint are active in dev.
