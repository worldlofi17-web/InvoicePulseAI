import type { findings } from "@/db/schema";
import { normalize } from "./audit";

type Finding = typeof findings.$inferSelect;
type Invoice = { id: string; supplierName: string; invoiceNumber: string; invoiceDate: string | null };

// Called with one organisation's rows. Legacy evidence contains numbers and dates only.
export function pairIndex(invoices: Invoice[], rows: Finding[]) {
  const lookup = new Map<string, string | null>();
  const identity = (supplier: string, number: string, date: unknown) =>
    JSON.stringify([normalize(supplier), number, date ?? null]);
  for (const inv of invoices) {
    const key = identity(inv.supplierName, inv.invoiceNumber, inv.invoiceDate);
    lookup.set(key, lookup.has(key) ? null : inv.id);
  }
  function keyFor(invoiceId: string, evidence: Finding["evidence"], supplier: string | null) {
    const match = evidence?.matchedInvoice as { id?: string; number?: string; date?: string } | undefined;
    const other = match?.id || (supplier && match?.number && lookup.get(identity(supplier, match.number, match.date)));
    if (!other || other === invoiceId) return;
    return "duplicate_near:" + [invoiceId, other].sort().join(":");
  }
  const score = (f: Finding) =>
    (f.status === "recovered" ? 16 : f.status === "confirmed" ? 12 : f.status === "dismissed" ? 8 : 0)
    + (Number(f.recoveredAmount) > 0 ? 2 : 0) + (f.comment || f.dismissReason ? 1 : 0);
  const winners = new Map<string, Finding>();
  const keys = new Map<string, string>();
  for (const f of rows) {
    if (f.type !== "duplicate_near" || f.deletedAt || f.status === "superseded") continue;
    const key = keyFor(f.invoiceId, f.evidence, f.supplierName);
    if (!key) continue;
    keys.set(f.id, key);
    const prev = winners.get(key);
    if (!prev || score(f) > score(prev) || (score(f) === score(prev) && f.id < prev.id)) winners.set(key, f);
  }
  const mirrors = new Map<string, string>();
  for (const [id, key] of keys) {
    const winner = winners.get(key)!;
    if (id !== winner.id) mirrors.set(id, winner.id);
  }
  return { keyFor, winners, mirrors, visible: rows.filter(f => f.status !== "superseded" && !mirrors.has(f.id)) };
}
