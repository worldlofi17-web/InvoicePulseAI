# How the audit engine works

InvoicePulse AI follows the ZERAM evidence-first philosophy: **the LLM only reads; deterministic code decides.** The same invoice, PO, contract and rules always produce the same findings, and every finding stores the exact values it compared.

## Pipeline

1. **Extraction (LLM or heuristic)** — supplier, GSTIN, invoice number/date, PO number, line items, subtotal/tax/grand total, each with a confidence score. Low-confidence fields (<80%) are highlighted for human correction on the invoice page. Nothing is audited from silently-trusted data: corrected fields re-run the audit.
2. **Three-way match load** — for the organisation, the engine loads invoices+lines, POs+lines and contract rates, plus the org's rule configuration.
3. **Rules (pure function `auditInvoice` in `src/lib/audit.ts`)** — each rule can be enabled/disabled with a tolerance % and minimum-impact threshold in Settings.
4. **Persistence (transaction)** — open auto-findings are regenerated; confirmed/dismissed/recovered human decisions are preserved. An `audit_runs` row records invoices audited and findings created. Failures roll back — no half-saved audits.

## Rules

| Rule | Logic | Evidence stored |
|---|---|---|
| Exact duplicate | Same supplier + invoice number as another invoice | Both invoice numbers/dates/totals |
| Near duplicate | Same supplier + same total within 7 days, or invoice numbers within edit-distance 1 | Matched invoice snapshot |
| Rate mismatch | Billed rate vs contracted rate beyond tolerance (default 2%) | Line + contracted rate/window |
| Quantity mismatch | Billed qty > PO qty | Line + PO line |
| Not on PO | Line item absent from referenced PO | Line + full PO lines |
| Arithmetic | Line sum ≠ subtotal, or subtotal+tax ≠ grand total | All totals + lines |
| GST error | Invalid/missing GSTIN (15-char regex), wrong slab vs contract, non-standard slab, tax total implying a different rate (CGST/SGST vs IGST) | GSTIN, rates, totals |
| Contract validity | Invoice date outside the matched rate's valid window | Invoice date + window |
| Price creep | Rate up >5% vs earliest invoice for same supplier/item with no contract cover at the billed rate | Rate history |

Severity scales with rupee impact (≥₹1L critical, ≥₹25k high, ≥₹5k medium, else low). Money uses `DECIMAL(14,2)` in the DB and 2-decimal rounding in code — never floats for storage.

## Human workflow

Findings start **open**. Reviewers **confirm**, **dismiss with a reason**, **mark recovered (₹)**, or **comment** — all version-checked so concurrent edits conflict safely instead of overwriting. A one-click draft dispute email summarises the finding factually for the supplier.

## Configuration

Settings → Audit rules: per-org enable/disable, tolerance %, threshold ₹. Saving re-runs the audit immediately so the Leak Report always reflects current rules.
