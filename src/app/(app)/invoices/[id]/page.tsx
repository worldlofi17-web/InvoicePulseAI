import { notFound } from "next/navigation";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/db";
import { invoices, invoiceLines, findings } from "@/db/schema";
import { eq, and, isNull } from "drizzle-orm";
import { formatINR2, formatDate, typeLabel, isUuid } from "@/lib/utils";
import { StatusBadge, SeverityBadge } from "@/components/ui";
import { InvoiceEditor } from "@/components/invoice-editor";
import { redirect } from "next/navigation";

export default async function InvoiceDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const cur = await getCurrentUser(); if (!cur) redirect("/login?next=" + encodeURIComponent(`/invoices/${id}`));
  if (!cur.org) redirect("/login");
  const rows = await db.select().from(invoices).where(and(eq(invoices.id, id), eq(invoices.orgId, cur.org.id), isNull(invoices.deletedAt))).limit(1);
  if (!rows[0]) notFound();
  const inv = rows[0];
  const lines = await db.select().from(invoiceLines).where(eq(invoiceLines.invoiceId, id));
  const invFindings = (await db.select().from(findings).where(eq(findings.invoiceId, id)).orderBy(findings.amountImpact))
    .filter(f => !f.deletedAt && f.status !== "superseded");
  const conf = (inv.confidence || {}) as Record<string, number>;
  const low = Object.entries(conf).filter(([, v]) => v < 80);

  return (
    <div className="space-y-6">
      <div>
        <Link href="/invoices" className="text-sm font-medium text-teal-500 hover:underline">← All invoices</Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold tracking-tight">Invoice {inv.invoiceNumber}</h1>
          <StatusBadge status={inv.status} />
          {inv.isCreditNote && <span className="rounded-full bg-sky-500/15 border border-sky-500/30 px-2 py-0.5 text-xs font-semibold">Credit note</span>}
        </div>
        <p className="mt-1 text-sm muted">{inv.supplierName} · {formatDate(inv.invoiceDate)} · PO {inv.poNumber || "—"} · Source: {inv.source}</p>
      </div>

      {low.length > 0 && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm" role="alert">
          <strong>Low-confidence fields need review:</strong> {low.map(([k, v]) => `${k} (${v}%)`).join(", ")}. Correct them below — InvoicePulse re-audits after every save and never silently trusts low-confidence data.
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-4">
        {[["Subtotal", inv.subtotal], ["Tax total", inv.taxTotal], ["Grand total", inv.grandTotal]].map(([l, v]) => (
          <div key={l} className="panel rounded-2xl p-4"><p className="text-xs uppercase tracking-widest muted">{l}</p><p className="mt-1 text-xl font-bold tabular-nums">{formatINR2(v)}</p></div>
        ))}
        <div className="panel rounded-2xl p-4"><p className="text-xs uppercase tracking-widest muted">Findings</p><p className="mt-1 text-xl font-bold tabular-nums">{invFindings.length} · {formatINR2([...invFindings].reverse().reduce((s, f) => s + Number(f.amountImpact), 0))}</p></div>
      </div>

      <section className="panel rounded-2xl p-5" aria-label="Findings on this invoice">
        <h2 className="font-semibold">Findings on this invoice</h2>
        {invFindings.length === 0 ? <p className="mt-2 text-sm muted">No findings — this invoice matched its PO and contract within tolerance.</p> : (
          <ul className="mt-3 divide-y divide-[var(--border)]">
            {[...invFindings].reverse().map((f) => (
              <li key={f.id}><Link href={`/findings/${f.id}`} className="flex flex-wrap items-center gap-3 py-3 hover:opacity-80">
                <span className="font-medium">{f.title}</span><span className="text-xs muted">{typeLabel(f.type)}</span>
                <span className="ml-auto flex items-center gap-2"><SeverityBadge severity={f.severity} /><span className="font-semibold tabular-nums">{formatINR2(f.amountImpact)}</span><StatusBadge status={f.status} /></span>
              </Link></li>
            ))}
          </ul>
        )}
      </section>

      <InvoiceEditor invoice={inv} lines={lines} confidence={conf} />
    </div>
  );
}
