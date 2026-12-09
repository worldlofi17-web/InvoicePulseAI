import { randomUUID } from "crypto";
import { db } from "@/db";
import { invoices, invoiceLines, purchaseOrders, poLines, contractRates, suppliers, rules, findings, auditRuns } from "@/db/schema";
import { eq, and, isNull, inArray } from "drizzle-orm";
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

export async function runAuditForOrg(orgId: string, triggeredBy?: string | null): Promise<{ invoicesAudited: number; findingsCreated: number; totalImpact: number }> {
  const ctx = await loadAuditContext(orgId);
  const runId = randomUUID();
  await db.insert(auditRuns).values({ id: runId, orgId, status: "running", invoicesAudited: ctx.invList.length, triggeredBy: triggeredBy || null });
  let created = 0; let totalImpact = 0;
  try {
    await db.transaction(async (tx) => {
      // Remove only open auto findings so human decisions (confirmed/dismissed/recovered) are preserved
      await tx.delete(findings).where(and(eq(findings.orgId, orgId), eq(findings.status, "open")));
      const findingsToInsert: (typeof findings.$inferInsert)[] = [];
      for (const inv of ctx.invList) {
        const cands = auditInvoice(inv as any, ctx.invList as any, ctx.pos, ctx.rates, ctx.ruleCfgs, ctx.priors as any);
        for (const c of cands) {
          // respect threshold for per-finding rules where configured >0 and impact small & not duplicate/gst validity
          const rule = ctx.ruleCfgs.find((r) => r.key === c.type);
          const threshold = rule?.thresholdAmount ?? 0;
          if (threshold > 0 && c.amountImpact > 0 && c.amountImpact < threshold && !["duplicate_exact", "gst_error", "arithmetic"].includes(c.type)) continue;
          created++; totalImpact += c.amountImpact;
          findingsToInsert.push({
            orgId, invoiceId: inv.id, supplierId: inv.supplierId, supplierName: inv.supplierName,
            type: c.type, severity: c.severity, title: c.title, description: c.description,
            expectedValue: c.expectedValue, actualValue: c.actualValue, amountImpact: String(c.amountImpact.toFixed(2)),
            status: "open", evidence: c.evidence as any,
          });
        }
      }
      const batchSize = 500;
      for (let offset = 0; offset < findingsToInsert.length; offset += batchSize) {
        await tx.insert(findings).values(findingsToInsert.slice(offset, offset + batchSize));
      }
      const invoiceIds = ctx.invList.map((invoice) => invoice.id);
      for (let offset = 0; offset < invoiceIds.length; offset += batchSize) {
        await tx.update(invoices).set({ status: "audited" })
          .where(inArray(invoices.id, invoiceIds.slice(offset, offset + batchSize)));
      }
      await tx.update(auditRuns).set({ status: "completed", findingsCreated: created }).where(eq(auditRuns.id, runId));
    });
  } catch (e) {
    try { await db.update(auditRuns).set({ status: "failed", findingsCreated: created, errorMessage: e instanceof Error ? e.message : "Audit failed" }).where(eq(auditRuns.id, runId)); } catch {}
    throw e;
  }
  return { invoicesAudited: ctx.invList.length, findingsCreated: created, totalImpact };
}
