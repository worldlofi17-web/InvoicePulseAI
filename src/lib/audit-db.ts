import { randomUUID } from "crypto";
import { db } from "@/db";
import { invoices, invoiceLines, purchaseOrders, poLines, contractRates, suppliers, rules, findings, auditRuns } from "@/db/schema";
import { eq, and, isNull, inArray, notInArray, sql } from "drizzle-orm";
import { auditInvoice } from "./audit";

export async function loadAuditContext(orgId: string) {
  const activeInvoices = and(eq(invoices.orgId, orgId), isNull(invoices.deletedAt));
  const [invRows, lineRows, poRows, poLineRows, rateRows, ruleRows] = await Promise.all([
    db.select().from(invoices).where(activeInvoices).orderBy(invoices.invoiceDate),
    db.select({ line: invoiceLines }).from(invoiceLines)
      .innerJoin(invoices, eq(invoiceLines.invoiceId, invoices.id)).where(activeInvoices),
    db.select().from(purchaseOrders).where(eq(purchaseOrders.orgId, orgId)),
    db.select({ line: poLines }).from(poLines)
      .innerJoin(purchaseOrders, eq(poLines.poId, purchaseOrders.id)).where(eq(purchaseOrders.orgId, orgId)),
    db.select({ rate: contractRates, supplierName: suppliers.name }).from(contractRates)
      .leftJoin(suppliers, eq(contractRates.supplierId, suppliers.id)).where(eq(contractRates.orgId, orgId)),
    db.select().from(rules).where(eq(rules.orgId, orgId)),
  ]);

  const invList = invRows.map((inv) => {
    const lines = lineRows.filter(({ line }) => line.invoiceId === inv.id).map(({ line: l }) => ({
      description: l.description, qty: Number(l.qty), unit: l.unit, rate: Number(l.rate), taxRate: Number(l.taxRate), amount: Number(l.amount),
    }));
    return {
      ...inv,
      id: inv.id, supplierName: inv.supplierName, supplierGstin: inv.supplierGstin, invoiceNumber: inv.invoiceNumber,
      invoiceDate: inv.invoiceDate, poNumber: inv.poNumber, subtotal: Number(inv.subtotal), taxTotal: Number(inv.taxTotal),
      grandTotal: Number(inv.grandTotal), taxType: inv.taxType, lines,
    };
  });
  const pos = poRows.map((po) => ({
    poNumber: po.poNumber,
    lines: poLineRows.filter(({ line }) => line.poId === po.id).map(({ line: l }) => ({ itemName: l.itemName, qty: Number(l.qty), rate: Number(l.rate), unit: l.unit })),
  }));
  const rates = rateRows.map((r) => ({
    supplierName: r.supplierName, itemName: r.rate.itemName, agreedRate: Number(r.rate.agreedRate),
    validFrom: r.rate.validFrom, validTo: r.rate.validTo, gstRate: r.rate.gstRate ? Number(r.rate.gstRate) : null,
  }));
  const ruleCfgs = ruleRows.map((r) => ({ key: r.ruleKey, enabled: r.enabled, tolerancePercent: Number(r.tolerancePercent), thresholdAmount: Number(r.thresholdAmount) }));
  const priors = invList.flatMap((inv) => inv.lines.map((l) => ({ supplierName: inv.supplierName, description: l.description, rate: l.rate, invoiceDate: inv.invoiceDate, invoiceNumber: inv.invoiceNumber })));
  return { invList, pos, rates, ruleCfgs, priors, invRows };
}

type FindingValues = {
  supplierId: string | null; supplierName: string; type: string; severity: string; title: string; description: string;
  expectedValue: string; actualValue: string; amountImpact: string; evidence: Record<string, unknown>;
};

export async function runAuditForOrg(orgId: string, triggeredBy?: string | null): Promise<{ invoicesAudited: number; findingsCreated: number; totalImpact: number }> {
  const ctx = await loadAuditContext(orgId);
  const runId = randomUUID();
  await db.insert(auditRuns).values({ id: runId, orgId, status: "running", invoicesAudited: ctx.invList.length, triggeredBy: triggeredBy || null });
  let created = 0; let totalImpact = 0;
  try {
    // Build one candidate per stable business issue. The fingerprint is based on the
    // invoice + issue type + field/line, never on the audit run id.
    const candidateMap = new Map<string, { invoiceId: string; fingerprint: string; values: FindingValues }>();
    for (const inv of ctx.invList) {
      const cands = auditInvoice(inv as any, ctx.invList as any, ctx.pos, ctx.rates, ctx.ruleCfgs, ctx.priors as any);
      for (const c of cands) {
        const rule = ctx.ruleCfgs.find((r) => r.key === c.type);
        const threshold = rule?.thresholdAmount ?? 0;
        // Preserve the existing ₹ threshold behaviour (missing GSTIN has zero impact and still reports).
        if (threshold > 0 && c.amountImpact > 0 && c.amountImpact < threshold && !["duplicate_exact", "gst_error", "arithmetic"].includes(c.type)) continue;
        totalImpact += c.amountImpact;
        candidateMap.set(`${inv.id}:${c.key}`, {
          invoiceId: inv.id,
          fingerprint: c.key,
          values: {
            supplierId: inv.supplierId ?? null, supplierName: inv.supplierName,
            type: c.type, severity: c.severity, title: c.title, description: c.description,
            expectedValue: c.expectedValue, actualValue: c.actualValue, amountImpact: String(c.amountImpact.toFixed(2)),
            evidence: c.evidence,
          },
        });
      }
    }
    const candidates = [...candidateMap.values()];

    await db.transaction(async (tx) => {
      // Serialise re-audits for the same organisation so two retries cannot insert duplicates.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${orgId}, 0))`);

      const invoiceIds = [...new Set(candidates.map((c) => c.invoiceId))];
      const existing = invoiceIds.length
        ? await tx.select().from(findings).where(and(eq(findings.orgId, orgId), inArray(findings.invoiceId, invoiceIds)))
        : [];
      const byFingerprint = new Map(existing
        .filter((f) => f.fingerprint)
        .map((f) => [`${f.invoiceId}:${f.fingerprint}`, f]));
      // Best-effort adoption of findings created before fingerprints existed.
      // Prefer reviewed/commented rows so a confirmed/dismissed finding is not lost.
      const legacyByTitle = new Map<string, typeof existing[number]>();
      for (const f of existing.filter((f) => !f.fingerprint)) {
        const key = `${f.invoiceId}:${f.type}:${f.title}`;
        const prev = legacyByTitle.get(key);
        const score = (x: typeof f) => (x.status !== "open" ? 4 : 0) + (x.comment ? 2 : 0) + (x.dismissReason ? 2 : 0) + (Number(x.recoveredAmount) > 0 ? 1 : 0);
        if (!prev || score(f) >= score(prev)) legacyByTitle.set(key, f);
      }

      const keptIds: string[] = [];
      const toInsert: (typeof findings.$inferInsert)[] = [];
      for (const c of candidates) {
        const key = `${c.invoiceId}:${c.fingerprint}`;
        const current = byFingerprint.get(key) || legacyByTitle.get(`${c.invoiceId}:${c.values.type}:${c.values.title}`);
        if (current) {
          keptIds.push(current.id);
          // Update evidence but never reset human review fields/status/comments.
          await tx.update(findings).set({ ...c.values, fingerprint: c.fingerprint, updatedAt: new Date() }).where(eq(findings.id, current.id));
        } else {
          const id = randomUUID();
          keptIds.push(id);
          toInsert.push({ id, orgId, invoiceId: c.invoiceId, fingerprint: c.fingerprint, ...c.values, status: "open" });
        }
      }

      // Only stale open auto-findings are removed. Confirmed/dismissed/recovered findings stay.
      await tx.delete(findings).where(and(
        eq(findings.orgId, orgId),
        eq(findings.status, "open"),
        keptIds.length ? notInArray(findings.id, keptIds) : sql`true`,
      ));

      const batchSize = 500;
      for (let offset = 0; offset < toInsert.length; offset += batchSize) {
        await tx.insert(findings).values(toInsert.slice(offset, offset + batchSize));
      }
      created = toInsert.length;
      const allInvoiceIds = ctx.invList.map((invoice) => invoice.id);
      for (let offset = 0; offset < allInvoiceIds.length; offset += batchSize) {
        await tx.update(invoices).set({ status: "audited" })
          .where(inArray(invoices.id, allInvoiceIds.slice(offset, offset + batchSize)));
      }
      await tx.update(auditRuns).set({ status: "completed", findingsCreated: created }).where(eq(auditRuns.id, runId));
    });
  } catch (e) {
    try { await db.update(auditRuns).set({ status: "failed", findingsCreated: created, errorMessage: e instanceof Error ? e.message : "Audit failed" }).where(eq(auditRuns.id, runId)); } catch {}
    throw e;
  }
  return { invoicesAudited: ctx.invList.length, findingsCreated: created, totalImpact };
}
