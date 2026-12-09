import { db } from "@/db";
import { findings, invoices } from "@/db/schema";
import { eq, isNull, and } from "drizzle-orm";
import { withAuth } from "@/lib/api";
import { logActivity } from "@/lib/auth";

export async function GET(req: Request) {
  return withAuth(async ({ org, user }) => {
    const url = new URL(req.url); const format = url.searchParams.get("format") || "csv";
    const f = await db.select().from(findings).where(and(eq(findings.orgId, org.id), isNull(findings.deletedAt))).orderBy(findings.amountImpact);
    const invCount = (await db.select().from(invoices).where(and(eq(invoices.orgId, org.id), isNull(invoices.deletedAt)))).length;
    await logActivity(org.id, user.id, user.name, "report.exported", "report", null, { format, findings: f.length });
    if (format === "csv") {
      const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
      const lines = [["Type", "Severity", "Status", "Supplier", "Title", "Amount Impact (INR)", "Expected", "Actual", "Created"].join(","), ...[...f].reverse().map((x) => [x.type, x.severity, x.status, x.supplierName || "", x.title, x.amountImpact, x.expectedValue || "", x.actualValue || "", x.createdAt?.toISOString() || ""].map(esc).join(","))];
      return new Response(lines.join("\n"), { headers: { "Content-Type": "text/csv", "Content-Disposition": "attachment; filename=invoicepulse-leak-report.csv" } });
    }
    // Simple printable HTML "PDF" — browser Save-as-PDF. Real PDF generation via print is honest and dependency-free.
    const total = f.filter((x) => x.status === "open" || x.status === "confirmed").reduce((s, x) => s + Number(x.amountImpact), 0);
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>InvoicePulse Leak Report</title><style>body{font-family:Inter,Arial,sans-serif;padding:40px;color:#111}table{width:100%;border-collapse:collapse;font-size:13px}td,th{border:1px solid #ddd;padding:8px;text-align:left}td:last-child,th:last-child{text-align:right}</style></head><body><h1>InvoicePulse AI — Leak Report</h1><p>by ZERAM · ${org.name} · ${invCount} invoices audited · Open leakage ₹${total.toLocaleString("en-IN")}</p><p>Generated ${new Date().toLocaleString("en-IN")}. Use browser Print → Save as PDF.</p><table><tr><th>Type</th><th>Severity</th><th>Status</th><th>Supplier</th><th>Finding</th><th>Impact (₹)</th></tr>${[...f].reverse().map((x) => `<tr><td>${x.type}</td><td>${x.severity}</td><td>${x.status}</td><td>${x.supplierName || ""}</td><td>${x.title}</td><td>${Number(x.amountImpact).toLocaleString("en-IN")}</td></tr>`).join("")}</table></body></html>`;
    return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Content-Disposition": 'inline; filename="invoicepulse-leak-report.html"' } });
  });
}
