import { it, expect, vi } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { auditRuns, organizations, invoices, invoiceLines, findings, suppliers, contractRates, rules } from "@/db/schema";
import { runAuditForOrg } from "@/lib/audit-db";
import { getStats } from "@/lib/stats";
import { GET } from "@/app/api/reports/export/route";

vi.mock("@/db", async () => {
  const { drizzle } = await import("drizzle-orm/pglite");
  return { db: drizzle() };
});
vi.mock("@/lib/auth", () => ({
  requireAuth: async () => ({ org: { id: "qa", name: "Synthetic" }, user: { id: "tester" } }),
  logActivity: async () => {},
}));

it("counts a legacy pair once across re-audits and reports and keeps review history", async () => {
  await migrate(db as unknown as Parameters<typeof migrate>[0], { migrationsFolder: "drizzle/postgresql" });
  const orgId = "qa", supplierName = "Synthetic", invoiceDate = "2026-12-10";
  await db.insert(organizations).values({ id: orgId, slug: orgId, name: supplierName });
  const pair = ["a","b"].map(id => ({ id, orgId, supplierName, invoiceDate, invoiceNumber: "QA-" + id,
    subtotal: "1600", taxTotal: "288", grandTotal: "1888" }));
  await db.insert(invoices).values(pair);
  await db.insert(invoices).values({ id: "draft", orgId, supplierName, invoiceNumber: "scan",
    status: "needs_review", source: "upload" });
  await db.insert(invoiceLines).values(pair.map(i => ({ invoiceId: i.id, description: "Paper", rate: "1600", amount: "1600" })));
  await db.insert(findings).values(pair.map((i, n) => ({
    id: i.id, orgId, invoiceId: i.id, supplierName, type: "duplicate_near", title: "Mirror", description: "QA",
    amountImpact: "1888", fingerprint: "duplicate_near", comment: n ? null : "review note",
    evidence: { matchedInvoice: { number: pair[1-n].invoiceNumber, date: invoiceDate } },
  })));
  async function checkReports() {
    const stats = await getStats(orgId);
    expect(stats.dupCount).toBe(1);
    expect(stats.openPotential).toBe(1888);
    expect(stats.totalLeakage).toBe(1888);
    for (const format of ["csv","print"]) {
      const body = await (await GET(new Request("http://localhost/api/reports/export?format=" + format))).text();
      expect(body.match(/duplicate_near/g)).toHaveLength(1);
      expect(body).toContain(format === "csv" ? '"1888.00"' : "Open leakage ₹1,888");
    }
  }
  await checkReports();
  expect((await runAuditForOrg(orgId, null, true)).superseded).toEqual(["b"]);
  expect(await db.select().from(auditRuns)).toHaveLength(0);
  expect((await db.select().from(findings)).every(f => f.status === "open")).toBe(true);
  await runAuditForOrg(orgId);
  const gst = (await db.select().from(findings)).find(f => f.invoiceId === "a" && f.type === "gst_error")!;
  await db.update(findings).set({ status: "confirmed", comment: "checked" }).where(eq(findings.id, gst.id));
  for (let n = 0; n < 2; n++) {
    await runAuditForOrg(orgId);
    await checkReports();
    const rows = await db.select().from(findings);
    expect(rows.filter(f => f.type === "duplicate_near" && f.status === "open")).toMatchObject([{id:"a",comment:"review note"}]);
    expect(rows.filter(f => f.invoiceId === "a" && f.type === "gst_error")).toMatchObject([{id:gst.id,status:"confirmed",comment:"checked"}]);
  }
  await db.update(findings).set({ status: "recovered", recoveredAmount: "900" }).where(eq(findings.id, "a"));
  await db.insert(suppliers).values({id:"vendor", orgId, name:supplierName});
  await db.insert(rules).values({orgId, ruleKey:"rate_mismatch", label:"Rate", thresholdAmount:"500"});
  for (const rate of [135,160]) {
    const description = "Synthetic item " + rate;
    await db.insert(contractRates).values({orgId,supplierId:"vendor",itemName:description,agreedRate:"100"});
    await db.insert(invoiceLines).values({invoiceId:"a", description, qty:"10",rate:String(rate),amount:String(rate*10)});
  }
  await runAuditForOrg(orgId);
  const stats = await getStats(orgId);
  expect(stats.recovered).toBe(900);
  expect(await db.select().from(invoices).where(eq(invoices.id, "draft"))).toMatchObject([{status:"needs_review"}]);
  expect(stats.dupCount).toBe(1);
  expect(stats.allFindings.filter(f => f.type === "rate_mismatch").map(f => Number(f.amountImpact))).toEqual([600]);
}, 60000);
