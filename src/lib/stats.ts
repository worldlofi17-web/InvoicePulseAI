import { db } from "@/db";
import { findings, invoices } from "@/db/schema";
import { eq, and, isNull, gte } from "drizzle-orm";
import { typeLabel } from "./utils";
import { pairIndex } from "./near-pairs";

export async function getStats(orgId: string, range = "all") {
  const [rows, allInvoices] = await Promise.all([
    db.select().from(findings).where(and(eq(findings.orgId, orgId), isNull(findings.deletedAt))),
    db.select({ id: invoices.id, invoiceDate: invoices.invoiceDate, supplierName: invoices.supplierName, invoiceNumber: invoices.invoiceNumber }).from(invoices)
      .where(and(eq(invoices.orgId, orgId), isNull(invoices.deletedAt))),
  ]);
  const allFindings = pairIndex(allInvoices, rows).visible;
  const invMap = new Map(allInvoices.map((i) => [i.id, i]));
  let filtered = allFindings;
  if (range !== "all") {
    const days = range === "30d" ? 30 : range === "90d" ? 90 : 180;
    const cutoff = new Date(Date.now() - days * 86400000);
    // filter by invoice date if present else createdAt
    filtered = allFindings.filter((f) => { const d = invMap.get(f.invoiceId)?.invoiceDate; const t = d ? new Date(d) : f.createdAt; return t >= cutoff; });
  }
  const active = filtered.filter((f) => f.status !== "dismissed");
  const totalLeakage = active.reduce((s, f) => s + Number(f.amountImpact), 0);
  const openPotential = filtered.filter((f) => f.status === "open" || f.status === "confirmed").reduce((s, f) => s + Number(f.amountImpact), 0);
  const recovered = filtered.filter((f) => f.status === "recovered").reduce((s, f) => s + (Number(f.recoveredAmount) > 0 ? Number(f.recoveredAmount) : Number(f.amountImpact)), 0);
  const dupCount = filtered.filter((f) => f.type.startsWith("duplicate")).length;
  // monthly by invoice date
  const monthMap = new Map<string, number>();
  for (const f of active) {
    const inv = invMap.get(f.invoiceId);
    const d = inv?.invoiceDate ? new Date(inv.invoiceDate) : f.createdAt;
    const key = d.toLocaleDateString("en-IN", { month: "short", year: "2-digit" });
    monthMap.set(key, (monthMap.get(key) || 0) + Number(f.amountImpact));
  }
  // sort months chronologically by parsing back via min date map
  const monthOrder = [...monthMap.keys()].sort((a, b) => {
    const pa = (invSortKey(a)), pb = (invSortKey(b)); return pa - pb;
  });
  const byMonth = monthOrder.map((m) => ({ month: m, amount: monthMap.get(m) || 0 }));
  const typeMap = new Map<string, { amount: number; count: number }>();
  for (const f of active) { const cur = typeMap.get(f.type) || { amount: 0, count: 0 }; cur.amount += Number(f.amountImpact); cur.count++; typeMap.set(f.type, cur); }
  const byType = [...typeMap.entries()].map(([t, v]) => ({ name: typeLabel(t), amount: v.amount, count: v.count, key: t })).sort((a, b) => b.amount - a.amount);
  const supMap = new Map<string, number>();
  for (const f of active) { const name = f.supplierName || "Unknown supplier"; supMap.set(name, (supMap.get(name) || 0) + Number(f.amountImpact)); }
  const bySupplier = [...supMap.entries()].map(([name, amount]) => ({ name, shortName: name.length > 18 ? name.slice(0, 17) + "…" : name, amount })).sort((a, b) => b.amount - a.amount).slice(0, 10);
  const needsAttention = filtered.filter((f) => f.status === "open").sort((a, b) => Number(b.amountImpact) - Number(a.amountImpact)).slice(0, 8);
  return { totalLeakage, openPotential, recovered, dupCount, invoicesAudited: allInvoices.length, byMonth, byType, bySupplier, needsAttention, allFindings: filtered };
}
function invSortKey(label: string) {
  const [mon, yr] = label.split(" ");
  const months: Record<string, number> = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };
  return (2000 + parseInt(yr || "25")) * 12 + (months[mon] ?? 0);
}
export { gte };
