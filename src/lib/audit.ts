import { round2 } from "./utils";

export type InvoiceLineIn = { description: string; qty: number; unit?: string; rate: number; taxRate: number; amount: number };
export type InvoiceIn = {
  id: string; supplierName: string; supplierGstin?: string | null; invoiceNumber: string; invoiceDate?: string | null;
  poNumber?: string | null; subtotal: number; taxTotal: number; grandTotal: number; taxType?: string | null;
  lines: InvoiceLineIn[]; createdAt?: string | Date | null;
};
export type PORecord = { poNumber: string; lines: { itemName: string; qty: number; rate: number; unit?: string }[] };
export type ContractRateRec = { supplierName?: string | null; itemName: string; agreedRate: number; validFrom?: string | null; validTo?: string | null; gstRate?: number | null };
export type RuleCfg = { key: string; enabled: boolean; tolerancePercent: number; thresholdAmount?: number };
export type FindingCandidate = {
  type: string; key: string; severity: string; title: string; description: string;
  expectedValue: string; actualValue: string; amountImpact: number; evidence: Record<string, unknown>;
};

function lineKey(lines: InvoiceLineIn[], index: number): string {
  const description = normalize(lines[index]?.description || "line");
  const base = description.replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "line";
  const occurrence = lines.slice(0, index + 1).filter((l) => normalize(l.description || "line") === description).length;
  return occurrence > 1 ? `${base}~${occurrence}` : base;
}

export function isValidGSTIN(g?: string | null): boolean {
  if (!g) return false;
  return /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(g.trim().toUpperCase());
}
export function normalize(s: string) { return s.toLowerCase().trim().replace(/\s+/g, " "); }
function matchItem(a: string, b: string) {
  const x = normalize(a), y = normalize(b);
  return x === y || x.includes(y) || y.includes(x);
}
function severityFor(amount: number): string {
  const a = Math.abs(amount);
  if (a >= 100000) return "critical";
  if (a >= 25000) return "high";
  if (a >= 5000) return "medium";
  return "low";
}
function editDistance(a: string, b: string): number {
  const m = a.length, n = b.length;
  const dp = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[m][n];
}
function daysBetween(a?: string | null, b?: string | null): number {
  if (!a || !b) return 999;
  return Math.abs((new Date(a).getTime() - new Date(b).getTime()) / 86400000);
}
function dateInRange(d?: string | null, from?: string | null, to?: string | null): boolean | null {
  if (!d || (!from && !to)) return null;
  const t = new Date(d).getTime();
  if (from && t < new Date(from).getTime()) return false;
  if (to && t > new Date(to).getTime()) return false;
  return true;
}

export function auditInvoice(
  inv: InvoiceIn,
  allInvoices: InvoiceIn[],
  pos: PORecord[],
  contractRates: ContractRateRec[],
  rules: RuleCfg[],
  priorLines?: { supplierName: string; description: string; rate: number; invoiceDate?: string | null; invoiceNumber: string }[]
): FindingCandidate[] {
  const find: FindingCandidate[] = [];
  const cfg = (k: string) => { const r = rules.find((x) => x.key === k); return { enabled: r ? r.enabled : true, tol: r?.tolerancePercent ?? 2 }; };
  const supplierRates = contractRates.filter((c) => !c.supplierName || normalize(c.supplierName) === normalize(inv.supplierName));
  const po = pos.find((p) => inv.poNumber && p.poNumber === inv.poNumber);

  // 1 duplicates — only flag the later invoice so a pair produces one finding
  const isEarlier = (o: InvoiceIn) => {
    const od = o.invoiceDate ? new Date(o.invoiceDate).getTime() : 0;
    const idD = inv.invoiceDate ? new Date(inv.invoiceDate).getTime() : 0;
    if (od !== idD) return od < idD;
    return o.id < inv.id;
  };
  if (cfg("duplicate_exact").enabled) {
    const dup = allInvoices.find((o) => o.id !== inv.id && isEarlier(o) && normalize(o.supplierName) === normalize(inv.supplierName) && o.invoiceNumber === inv.invoiceNumber);
    if (dup) find.push({
      type: "duplicate_exact", key: "duplicate_exact", severity: severityFor(inv.grandTotal), title: `Exact duplicate of invoice ${dup.invoiceNumber}`,
      description: `Supplier ${inv.supplierName} already issued invoice ${dup.invoiceNumber} for ₹${dup.grandTotal.toLocaleString("en-IN")}. Paying this again would double-pay the same bill.`,
      expectedValue: "One invoice per supplier + invoice number + date", actualValue: `${inv.invoiceNumber} appears twice`,
      amountImpact: round2(inv.grandTotal),
      evidence: { invoice: { number: inv.invoiceNumber, date: inv.invoiceDate, total: inv.grandTotal, supplier: inv.supplierName }, matchedInvoice: { number: dup.invoiceNumber, date: dup.invoiceDate, total: dup.grandTotal } },
    });
  }
  if (cfg("duplicate_near").enabled && !find.some((f) => f.type === "duplicate_exact")) {
    const near = allInvoices.find((o) => o.id !== inv.id && isEarlier(o) && normalize(o.supplierName) === normalize(inv.supplierName)
      && Math.abs(o.grandTotal - inv.grandTotal) < 1 && daysBetween(o.invoiceDate, inv.invoiceDate) <= 7
      && o.invoiceNumber !== inv.invoiceNumber);
    // Typo variant: near-identical number, EXACT same total, within 14 days (sequential numbers alone never flag)
    const typo = allInvoices.find((o) => o.id !== inv.id && isEarlier(o) && normalize(o.supplierName) === normalize(inv.supplierName) && o.invoiceNumber !== inv.invoiceNumber && editDistance(o.invoiceNumber, inv.invoiceNumber) <= 1 && Math.abs(o.grandTotal - inv.grandTotal) < 1 && daysBetween(o.invoiceDate, inv.invoiceDate) <= 14);
    const cand = near || typo;
    if (cand) find.push({
      type: "duplicate_near", key: "duplicate_near", severity: severityFor(inv.grandTotal), title: `Possible near-duplicate of ${cand.invoiceNumber}`,
      description: `Same supplier, same total (₹${inv.grandTotal.toLocaleString("en-IN")}) within a week and a very similar invoice number (${cand.invoiceNumber} vs ${inv.invoiceNumber}). Verify before paying.`,
      expectedValue: "Distinct invoice number for each delivery", actualValue: `${cand.invoiceNumber} (₹${cand.grandTotal.toLocaleString("en-IN")}, ${cand.invoiceDate || "—"}) vs ${inv.invoiceNumber}`,
      amountImpact: round2(inv.grandTotal),
      evidence: { invoice: { number: inv.invoiceNumber, date: inv.invoiceDate, total: inv.grandTotal }, matchedInvoice: { id: cand.id, number: cand.invoiceNumber, date: cand.invoiceDate, total: cand.grandTotal } },
    });
  }

  // arithmetic
  if (cfg("arithmetic").enabled) {
    const lineSum = round2(inv.lines.reduce((s, l) => s + (Number(l.amount) || 0), 0));
    if (inv.lines.length && Math.abs(lineSum - inv.subtotal) > 1) {
      const diff = round2(inv.subtotal - lineSum);
      find.push({
        type: "arithmetic", key: "arithmetic:subtotal", severity: severityFor(diff), title: "Line items do not add up to subtotal",
        description: `Line amounts sum to ₹${lineSum.toLocaleString("en-IN")} but the invoice subtotal shows ₹${inv.subtotal.toLocaleString("en-IN")} — a difference of ₹${diff.toLocaleString("en-IN")}.`,
        expectedValue: `₹${lineSum.toLocaleString("en-IN")}`, actualValue: `₹${inv.subtotal.toLocaleString("en-IN")}`,
        amountImpact: round2(Math.abs(diff)),
        evidence: { invoice: { subtotal: inv.subtotal, lineSum, grandTotal: inv.grandTotal, taxTotal: inv.taxTotal }, lines: inv.lines },
      });
    }
    const expectedGrand = round2(inv.subtotal + inv.taxTotal);
    if (Math.abs(expectedGrand - inv.grandTotal) > 1 && !find.some((f) => f.type === "arithmetic")) {
      const diff = round2(inv.grandTotal - expectedGrand);
      find.push({
        type: "arithmetic", key: "arithmetic:grand_total", severity: severityFor(diff), title: "Grand total does not match subtotal + tax",
        description: `Subtotal ₹${inv.subtotal.toLocaleString("en-IN")} + tax ₹${inv.taxTotal.toLocaleString("en-IN")} = ₹${expectedGrand.toLocaleString("en-IN")}, but the invoice total is ₹${inv.grandTotal.toLocaleString("en-IN")}.`,
        expectedValue: `₹${expectedGrand.toLocaleString("en-IN")}`, actualValue: `₹${inv.grandTotal.toLocaleString("en-IN")}`,
        amountImpact: round2(Math.abs(diff)),
        evidence: { invoice: { subtotal: inv.subtotal, taxTotal: inv.taxTotal, grandTotal: inv.grandTotal, expectedGrand } },
      });
    }
  }

  // GST
  if (cfg("gst_error").enabled) {
    if (inv.supplierGstin) {
      if (!isValidGSTIN(inv.supplierGstin)) {
        find.push({
          type: "gst_error", key: "gst_error:invalid_gstin", severity: "medium", title: "Invalid supplier GSTIN format",
          description: `GSTIN “${inv.supplierGstin}” does not match the 15-character GSTIN format. Input tax credit may be denied until the supplier corrects it.`,
          expectedValue: "15-char GSTIN e.g. 29AAECF1234F1Z5", actualValue: inv.supplierGstin,
          amountImpact: round2(inv.taxTotal), evidence: { invoice: { gstin: inv.supplierGstin, taxTotal: inv.taxTotal } },
        });
      }
    } else {
      find.push({
        type: "gst_error", key: "gst_error:missing_gstin", severity: "low", title: "Missing supplier GSTIN",
        description: "No GSTIN was extracted for this supplier. Confirm it before claiming input tax credit.",
        expectedValue: "Supplier GSTIN present", actualValue: "Missing", amountImpact: 0,
        evidence: { invoice: { gstin: null, taxTotal: inv.taxTotal } },
      });
    }
    for (let i = 0; i < inv.lines.length; i++) {
      const line = inv.lines[i];
      const lineId = lineKey(inv.lines, i);
      const cr = supplierRates.find((c) => matchItem(c.itemName, line.description));
      const expectedTax = cr?.gstRate != null ? Number(cr.gstRate) : null;
      if (expectedTax != null && Math.abs(Number(line.taxRate) - expectedTax) > 0.01) {
        const impact = round2((Number(line.amount) * Math.abs(Number(line.taxRate) - expectedTax)) / 100);
        find.push({
          type: "gst_error", key: `gst_error:line_tax:${lineId}`, severity: severityFor(impact), title: `Wrong GST rate on ${line.description}`,
          description: `“${line.description}” is contracted at ${expectedTax}% GST but billed at ${line.taxRate}% GST.`,
          expectedValue: `${expectedTax}%`, actualValue: `${line.taxRate}%`, amountImpact: impact,
          evidence: { invoiceLine: line, contract: { itemName: cr!.itemName, gstRate: expectedTax, agreedRate: cr!.agreedRate } },
        });
        break;
      }
      if (![0, 5, 12, 18, 28].includes(Number(line.taxRate))) {
        find.push({
          type: "gst_error", key: `gst_error:line_unusual:${lineId}`, severity: "low", title: `Unusual GST rate (${line.taxRate}%) on ${line.description}`,
          description: `GST rate ${line.taxRate}% is not a standard slab (0/5/12/18/28). Verify the classification.`,
          expectedValue: "0 / 5 / 12 / 18 / 28%", actualValue: `${line.taxRate}%`, amountImpact: 0,
          evidence: { invoiceLine: line },
        });
        break;
      }
    }
    // CGST/SGST split sanity: if taxType claims IGST but taxRate split fields unknown, check taxTotal rate
    if (inv.subtotal > 0 && inv.taxTotal > 0) {
      const implied = round2((inv.taxTotal / inv.subtotal) * 100);
      const lineRates = inv.lines.map((l) => Number(l.taxRate));
      if (lineRates.length && !lineRates.some((r) => Math.abs(r - implied) <= 1.5) && implied > 0) {
        // only flag if difference large
        if (Math.abs(implied - Math.max(...lineRates)) > 3) {
          find.push({
            type: "gst_error", key: "gst_error:tax_total", severity: "medium", title: "Tax total implies a different GST rate than lines",
            description: `Tax charged is ${implied}% of subtotal, but line GST rates are ${[...new Set(lineRates)].join(", ")}%. Check CGST/SGST vs IGST split.`,
            expectedValue: `Tax ≈ lines (${lineRates[0]}%)`, actualValue: `₹${inv.taxTotal.toLocaleString("en-IN")} (${implied}%)`,
            amountImpact: round2(Math.abs(inv.taxTotal - inv.subtotal * (lineRates[0] / 100))),
            evidence: { invoice: { subtotal: inv.subtotal, taxTotal: inv.taxTotal, impliedRate: implied, taxType: inv.taxType }, lines: inv.lines },
          });
        }
      }
    }
  }

  // per-line checks
  for (let i = 0; i < inv.lines.length; i++) {
    const line = inv.lines[i];
    const lineId = lineKey(inv.lines, i);
    const cr = supplierRates.find((c) => matchItem(c.itemName, line.description));
    if (cfg("rate_mismatch").enabled && cr) {
      const agreed = Number(cr.agreedRate); const diffPct = agreed ? ((Number(line.rate) - agreed) / agreed) * 100 : 0;
      if (diffPct > cfg("rate_mismatch").tol) {
        const impact = round2(Number(line.qty) * (Number(line.rate) - agreed));
        find.push({
          type: "rate_mismatch", key: `rate_mismatch:${lineId}`, severity: severityFor(impact), title: `Rate above contract for ${line.description}`,
          description: `Contracted rate is ₹${agreed.toLocaleString("en-IN")} but billed at ₹${Number(line.rate).toLocaleString("en-IN")} (${diffPct.toFixed(1)}% higher, tolerance ${cfg("rate_mismatch").tol}%). Overcharge on ${line.qty} × units = ₹${impact.toLocaleString("en-IN")}.`,
          expectedValue: `₹${agreed.toLocaleString("en-IN")}`, actualValue: `₹${Number(line.rate).toLocaleString("en-IN")}`,
          amountImpact: impact,
          evidence: { invoiceLine: line, invoice: { number: inv.invoiceNumber, date: inv.invoiceDate }, contract: { itemName: cr.itemName, agreedRate: agreed, validFrom: cr.validFrom, validTo: cr.validTo } },
        });
      }
    }
    if (cfg("contract_validity").enabled && cr) {
      const inside = dateInRange(inv.invoiceDate, cr.validFrom, cr.validTo);
      if (inside === false) {
        find.push({
          type: "contract_validity", key: `contract_validity:${lineId}`, severity: "medium", title: `Invoice outside contract validity — ${line.description}`,
          description: `Invoice dated ${inv.invoiceDate || "—"} falls outside the ${cr.itemName} contract window (${cr.validFrom || "—"} to ${cr.validTo || "—"}), so the agreed rate may not apply.`,
          expectedValue: `${cr.validFrom || ""} – ${cr.validTo || ""}`, actualValue: inv.invoiceDate || "—",
          amountImpact: 0, evidence: { invoice: { date: inv.invoiceDate, number: inv.invoiceNumber }, contract: cr },
        });
      }
    }
    if (po) {
      const pl = po.lines.find((p) => matchItem(p.itemName, line.description));
      if (!pl) {
        if (cfg("not_on_po").enabled) {
          find.push({
            type: "not_on_po", key: `not_on_po:${lineId}`, severity: severityFor(Number(line.amount)), title: `Item not on PO ${po.poNumber}: ${line.description}`,
            description: `“${line.description}” (₹${Number(line.amount).toLocaleString("en-IN")}) does not appear on purchase order ${po.poNumber}. It may be unbilled scope or a wrong PO reference.`,
            expectedValue: `Lines on ${po.poNumber}`, actualValue: line.description, amountImpact: round2(Number(line.amount)),
            evidence: { invoiceLine: line, po: { poNumber: po.poNumber, lines: po.lines } },
          });
        }
      } else if (cfg("quantity_mismatch").enabled && Number(line.qty) > Number(pl.qty) + 0.001) {
        const excess = round2(Number(line.qty) - Number(pl.qty));
        const impact = ezImpact(excess, Number(line.rate));
        find.push({
          type: "quantity_mismatch", key: `quantity_mismatch:${lineId}`, severity: severityFor(impact), title: `Quantity billed exceeds PO — ${line.description}`,
          description: `PO ${po.poNumber} ordered ${pl.qty} ${line.unit || pl.unit || ""} but invoice bills ${line.qty}. Excess ${excess} × ₹${Number(line.rate).toLocaleString("en-IN")} = ₹${impact.toLocaleString("en-IN")}.`,
          expectedValue: `${pl.qty}`, actualValue: `${line.qty}`, amountImpact: impact,
          evidence: { invoiceLine: line, poLine: pl, poNumber: po.poNumber },
        });
      }
      if (find.filter((f) => f.type === "not_on_po").length >= 2) break;
    }
  }

  // price creep
  if (cfg("price_creep").enabled && priorLines) {
    for (let i = 0; i < inv.lines.length; i++) {
      const line = inv.lines[i];
      const lineId = lineKey(inv.lines, i);
      const priors = priorLines.filter((p) => normalize(p.supplierName) === normalize(inv.supplierName) && matchItem(p.description, line.description) && String(p.invoiceNumber) !== inv.invoiceNumber)
        .sort((a, b) => new Date(a.invoiceDate || 0).getTime() - new Date(b.invoiceDate || 0).getTime());
      if (!priors.length) continue;
      const earliest = priors[0]; const latest = priors[priors.length - 1];
      const creepPct = earliest.rate ? ((Number(line.rate) - Number(earliest.rate)) / Number(earliest.rate)) * 100 : 0;
      const hasContractCover = supplierRates.some((c) => matchItem(c.itemName, line.description) && dateInRange(inv.invoiceDate, c.validFrom, c.validTo) !== false && Math.abs(Number(c.agreedRate) - Number(line.rate)) < 0.01);
      if (creepPct > Math.max(5, cfg("rate_mismatch").tol + 3) && !hasContractCover && !find.some((f) => f.type === "price_creep" && (f.evidence as any)?.invoiceLine?.description === line.description)) {
        const impact = round2(Number(line.qty) * (Number(line.rate) - Number(earliest.rate)));
        if (impact > 0) find.push({
          type: "price_creep", key: `price_creep:${lineId}`, severity: severityFor(impact), title: `Price creep on ${line.description}`,
          description: `Rate for “${line.description}” has risen from ₹${Number(earliest.rate).toLocaleString("en-IN")} (${formatShortDate(earliest.invoiceDate)}) to ₹${Number(line.rate).toLocaleString("en-IN")} (${creepPct.toFixed(1)}%) with no matching contract change.`,
          expectedValue: `₹${Number(earliest.rate).toLocaleString("en-IN")}`, actualValue: `₹${Number(line.rate).toLocaleString("en-IN")}`,
          amountImpact: impact,
          evidence: { invoiceLine: line, history: { firstRate: earliest.rate, firstDate: earliest.invoiceDate, firstInvoice: earliest.invoiceNumber } },
        });
      }
    }
  }

  return find;
}
function ezImpact(qty: number, rate: number) { return round2(qty * rate); }
function formatShortDate(d?: string | null) { if (!d) return "earlier invoice"; try { return new Date(d).toLocaleDateString("en-IN", { month: "short", year: "numeric" }); } catch { return d; } }
export const __test = { editDistance, daysBetween, severityFor };
