# InvoicePulse staging retest

Use the deployed PR commit in an empty, synthetic-only staging organisation with at least five free slots. Record the build SHA and initial usage. Choose All time for Dashboard and Reports. Enable near duplicates, GST and rate mismatch with 2% tolerance and ₹500 rate threshold. Leave other settings unchanged.

1. Save bad.csv with exactly two lines.

```csv
wrong_column
synthetic
```

2. Save good.csv as UTF-8 with BOM.

```csv
vendor,invoice_no,date,item_name,quantity,unit_price,gst_rate
Synthetic Pair,QA-RETEST-DEC10-01,2026-12-10,Paper,10,160,18
```

3. In Invoices, upload bad.csv and good.csv together. Expect a missing-column error and one successful import. Refresh. Only Synthetic Pair and its one invoice should exist, with usage up one. Rename good.csv without resaving and upload again. Expect a duplicate skip with unchanged usage.
4. Copy good.csv to late-error.csv. Replace 01 with 03 in the invoice number and append the row below. Expect a row 3 rate error, no new supplier, no 03 invoice and unchanged usage.

```csv
Synthetic Reject,QA-04,2026-12-10,Paper,10,bad,18
```

5. Make pair.csv from good.csv changing only the invoice suffix from 01 to 02. Upload it. Expect two invoices, two slots used and one ₹1,888 near duplicate. Confirm the missing GSTIN finding on 01 and add a note. Record its ID. Verify Dashboard total and open potential ₹1,888. In Reports use Export CSV and Print / Save PDF. Each must show one duplicate_near row worth ₹1,888. The print open total must be ₹1,888.
6. Click Re-run audit on Dashboard twice, waiting for completion each time. Repeat step 5's report checks after each run. In Findings verify one active pair and exactly one missing GSTIN finding for 01 with the same ID, confirmed status and note. The separate missing GSTIN on 02 is expected.
7. In a separate synthetic staging organisation already containing reciprocal open findings, before making any changes check both exports and Dashboard as in step 5. With DATABASE_URL explicitly pointing to synthetic staging only, run `npx --no-install tsx scripts/preview-near-pairs.ts <org-id>` from the PR checkout using the actual organisation ID. Expect the redundant open ID in the preview and no writes. Review all IDs before triggering an audit. Repeat step 6. Verify the redundant row remains stored as superseded. Check any reviewed pair separately for unchanged decisions, notes and recovered amounts. The preview includes all stale open near findings for the organisation. No pilot balance correction is included.
8. Back in the first workspace upload rates.csv below. In Contracts add agreed rates for Synthetic Rates of ₹100 each for Board and Film, GST 18%, valid throughout December 2026. Re-run audit. Filter Findings by rate mismatch. Expect only Film at ₹600 and no Board finding at ₹350.

```csv
supplier_name,invoice_number,invoice_date,description,qty,rate,tax_rate
Synthetic Rates,QA-RATES,2026-12-10,Board,10,135,18
Synthetic Rates,QA-RATES,2026-12-10,Film,10,160,18
```

9. Upload an image-only synthetic PDF without selectable invoice text. Verify a manual Needs review draft. Re-run audit without editing and verify the draft still requires review.
10. Record results against the staging build SHA. Keep client readiness pending until all checks pass.
