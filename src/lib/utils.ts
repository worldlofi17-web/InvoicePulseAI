export const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
export const inr2 = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const numIN = new Intl.NumberFormat("en-IN");
export function formatINR(v: number | string | null | undefined): string {
  const n = typeof v === "string" ? parseFloat(v) || 0 : v || 0;
  return inr.format(n);
}
export function formatINR2(v: number | string | null | undefined): string {
  const n = typeof v === "string" ? parseFloat(v) || 0 : v || 0;
  return inr2.format(n);
}
export function lakhCrore(v: number): string {
  const a = Math.abs(v);
  if (a >= 1_00_00_000) return `₹${(v / 1_00_00_000).toFixed(2)} Cr`;
  if (a >= 1_00_000) return `₹${(v / 1_00_000).toFixed(1)} L`;
  return formatINR(v);
}
export function parseMoney(v: unknown): number {
  if (typeof v === "number") return Math.round(v * 100) / 100;
  if (typeof v === "string") {
    const cleaned = v.replace(/[₹,\s]/g, "").replace(/(\d),(\d{2})$/, "$1.$2");
    const n = parseFloat(cleaned);
    return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
  }
  return 0;
}
export function round2(n: number) { return Math.round(n * 100) / 100; }
export function formatDate(d: string | Date | null | undefined): string {
  if (!d) return "—";
  const date = typeof d === "string" ? new Date(d.length <= 10 ? d + "T00:00:00" : d) : d;
  if (isNaN(date.getTime())) return String(d);
  return date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}
export function cx(...cls: (string | false | null | undefined)[]) { return cls.filter(Boolean).join(" "); }
export function severityTone(s: string) {
  if (s === "critical" || s === "high") return "bg-red-500/15 text-red-600 dark:text-red-300 border-red-500/30";
  if (s === "medium") return "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30";
  return "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30";
}
export function typeLabel(t: string): string {
  const map: Record<string, string> = {
    duplicate_exact: "Exact duplicate", duplicate_near: "Near duplicate", rate_mismatch: "Rate mismatch",
    quantity_mismatch: "Quantity mismatch", not_on_po: "Not on PO", arithmetic: "Arithmetic error",
    gst_error: "GST error", contract_validity: "Outside contract validity", price_creep: "Price creep",
  };
  return map[t] || t.replace(/_/g, " ");
}
export function piratedAmount(v: number | string | null | undefined) { return formatINR(v as any); }
export function isUuid(s: string) { return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s); }
