import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/db";
import { findings, invoices, invoiceLines, purchaseOrders, poLines, contractRates, findingComments } from "@/db/schema";
import { eq, and, isNull } from "drizzle-orm";
import { formatINR2, formatDate, typeLabel, isUuid } from "@/lib/utils";
import { SeverityBadge, StatusBadge } from "@/components/ui";
import { FindingActions } from "@/components/finding-actions";

export default async function FindingDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const cur = await getCurrentUser(); if (!cur) redirect("/login?next=" + encodeURIComponent(`/findings/${id}`));
  if (!cur.org) redirect("/login");
  const org = cur.org;
  const rows = await db.select().from(findings).where(and(eq(findings.id, id), eq(findings.orgId, org.id), isNull(findings.deletedAt))).limit(1);
  if (!rows[0]) notFound();
  const f = rows[0];
  const inv = (await db.select().from(invoices).where(eq(invoices.id, f.invoiceId)).limit(1))[0];
  const lines = inv ? await db.select().from(invoiceLines).where(eq(invoiceLines.invoiceId, inv.id)) : [];
  let po: any = null, plines: any[] = [];
  if (inv?.poNumber) {
    const por = (await db.select().from(purchaseOrders).where(and(eq(purchaseOrders.orgId, org.id), eq(purchaseOrders.poNumber, inv.poNumber))).limit(1))[0];
    if (por) { po = por; plines = await db.select().from(poLines).where(eq(poLines.poId, por.id)); }
  }
  const rates = f.supplierId ? await db.select().from(contractRates).where(and(eq(contractRates.orgId, org.id), eq(contractRates.supplierId, f.supplierId))) : [];
  const comments = await db.select().from(findingComments).where(eq(findingComments.findingId, id)).orderBy(findingComments.createdAt);
  const ev = (f.evidence || {}) as any;
  const highlightDesc = ev.invoiceLine?.description as string | undefined;

  return (
    <div className="space-y-6">
      <Link href="/findings" className="text-sm font-medium text-brand-500 hover:underline">← All findings</Link>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-3xl">
          <div className="flex flex-wrap items-center gap-2"><span className="text-xs font-semibold uppercase tracking-widest muted">{typeLabel(f.type)}</span><SeverityBadge severity={f.severity} /><StatusBadge status={f.status} /></div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">{f.title}</h1>
          <p className="mt-2 leading-relaxed muted">{f.description}</p>
        </div>
        <div className="panel rounded-2xl px-5 py-4 text-right">
          <p className="text-xs uppercase tracking-widest muted">Amount impact</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-red-500">{formatINR2(f.amountImpact)}</p>
          <p className="text-xs muted">{f.supplierName || ""} · {formatDate(f.createdAt?.toISOString())}</p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3" aria-label="Expected versus actual">
        <div className="panel rounded-2xl p-4"><p className="text-xs uppercase tracking-widest muted">Expected</p><p className="mt-1 font-semibold">{f.expectedValue || "—"}</p></div>
        <div className="rounded-2xl border border-red-500/30 bg-red-500/[0.06] p-4"><p className="text-xs uppercase tracking-widest text-red-500">Actual on invoice</p><p className="mt-1 font-semibold">{f.actualValue || "—"}</p></div>
        <div className="panel rounded-2xl p-4"><p className="text-xs uppercase tracking-widest muted">Status</p><p className="mt-1 font-semibold capitalize">{f.status}{f.dismissReason ? ` — ${f.dismissReason}` : ""}{f.status === "recovered" ? ` · ${formatINR2(f.recoveredAmount)} recovered` : ""}</p></div>
      </div>

      <section aria-label="Evidence comparison" className="grid gap-4 lg:grid-cols-3">
        <div className="panel rounded-2xl p-5 border-red-500/20">
          <h2 className="font-semibold">Invoice {inv?.invoiceNumber}</h2>
          <p className="text-xs muted">{inv?.supplierName} · {formatDate(inv?.invoiceDate)} · GSTIN {inv?.supplierGstin || "missing"}</p>
          <dl className="mt-4 space-y-2 text-sm">
            <div className="flex justify-between"><dt className="muted">Subtotal</dt><dd className="tabular-nums font-medium">{inv ? formatINR2(inv.subtotal) : "—"}</dd></div>
            <div className="flex justify-between"><dt className="muted">Tax ({inv?.taxType || "—"})</dt><dd className="tabular-nums font-medium">{inv ? formatINR2(inv.taxTotal) : "—"}</dd></div>
            <div className="flex justify-between"><dt className="muted">Grand total</dt><dd className="tabular-nums font-bold">{inv ? formatINR2(inv.grandTotal) : "—"}</dd></div>
          </dl>
          <h3 className="mt-5 text-xs font-semibold uppercase tracking-widest muted">Line items</h3>
          <ul className="mt-2 space-y-2">
            {lines.map((l) => {
              const hot = highlightDesc && l.description.toLowerCase().includes(highlightDesc.toLowerCase());
              return (
                <li key={l.id} className={`rounded-xl border px-3 py-2 text-sm ${hot ? "border-red-500/40 bg-red-500/[0.08]" : "border-app panel2"}`}>
                  <div className="flex justify-between gap-2"><span className="font-medium">{l.description} {hot && <span className="text-xs font-bold text-red-500">← flagged</span>}</span><span className="tabular-nums">{formatINR2(l.amount)}</span></div>
                  <div className="text-xs muted tabular-nums">{l.qty} {l.unit} × {formatINR2(l.rate)} · GST {l.taxRate}%</div>
                </li>
              );
            })}
            {!lines.length && <li className="text-sm muted">No line items extracted yet — open the invoice to add them.</li>}
          </ul>
          {inv && <Link href={`/invoices/${inv.id}`} className="mt-4 inline-block text-sm font-semibold text-brand-500 hover:underline">Open invoice →</Link>}
        </div>

        <div className="panel rounded-2xl p-5">
          <h2 className="font-semibold">Purchase order {po?.poNumber || inv?.poNumber || "—"}</h2>
          <p className="text-xs muted">{po ? `${po.supplierName || ""} · ${formatDate(po.poDate)} · goods received` : "No matching PO found in your organisation for this invoice."}</p>
          {plines.length > 0 ? (
            <ul className="mt-4 space-y-2">
              {plines.map((l) => {
                const hot = highlightDesc && l.itemName.toLowerCase().includes(highlightDesc.toLowerCase());
                return (
                  <li key={l.id} className={`rounded-xl border px-3 py-2 text-sm ${hot ? "border-amber-500/40 bg-amber-500/[0.07]" : "border-app panel2"}`}>
                    <div className="flex justify-between gap-2"><span className="font-medium">{l.itemName}</span><span className="tabular-nums">{formatINR2(l.amount || 0)}</span></div>
                    <div className="text-xs muted tabular-nums">{l.qty} {l.unit} × {formatINR2(l.rate)}</div>
                  </li>
                );
              })}
            </ul>
          ) : <p className="mt-4 rounded-xl panel2 border border-app px-3 py-3 text-sm muted">Items billed without a PO reference are flagged as “not on PO” — confirm whether a PO exists before paying.</p>}
          {ev.poLine && <p className="mt-3 text-sm"><span className="muted">PO line in evidence:</span> {ev.poLine.itemName} — qty {ev.poLine.qty} @ {formatINR2(ev.poLine.rate)}</p>}
        </div>

        <div className="panel rounded-2xl p-5">
          <h2 className="font-semibold">Contract rate card</h2>
          <p className="text-xs muted">{f.supplierName || "Supplier"} contracted rates</p>
          {rates.length ? (
            <ul className="mt-4 space-y-2">
              {rates.map((r) => {
                const hot = highlightDesc && r.itemName.toLowerCase().includes(highlightDesc.toLowerCase());
                return (
                  <li key={r.id} className={`rounded-xl border px-3 py-2 text-sm ${hot ? "border-brand-500/40 bg-brand-500/[0.07]" : "border-app panel2"}`}>
                    <div className="flex justify-between gap-2"><span className="font-medium">{r.itemName}</span><span className="tabular-nums font-semibold">{formatINR2(r.agreedRate)}</span></div>
                    <div className="text-xs muted tabular-nums">GST {r.gstRate ?? "—"}% · {formatDate(r.validFrom)} – {formatDate(r.validTo)}</div>
                  </li>
                );
              })}
            </ul>
          ) : <p className="mt-4 rounded-xl panel2 border border-app px-3 py-3 text-sm muted">No contract rates found for this supplier yet. Add them under Contracts so rate checks can run.</p>}
          {ev.contract && <p className="mt-3 text-sm"><span className="muted">Matched contract:</span> {ev.contract.itemName} @ {formatINR2(ev.contract.agreedRate)}</p>}
          {ev.matchedInvoice && <p className="mt-3 text-sm"><span className="muted">Matched earlier invoice:</span> {ev.matchedInvoice.number} · {formatINR2(ev.matchedInvoice.total)} · {formatDate(ev.matchedInvoice.date)}</p>}
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <FindingActions finding={{ id: f.id, version: f.version, status: f.status, amountImpact: Number(f.amountImpact), title: f.title, supplierName: f.supplierName, invoiceNumber: inv?.invoiceNumber }} />
        <section className="panel rounded-2xl p-5" aria-label="Reviewer comments">
          <h2 className="font-semibold">Discussion</h2>
          {comments.length === 0 ? <p className="mt-2 text-sm muted">No comments yet. Use the comment box in the actions panel to leave an audit trail for your team.</p> : (
            <ul className="mt-3 space-y-3">
              {comments.map((c) => (
                <li key={c.id} className="rounded-xl panel2 border border-app px-4 py-3">
                  <div className="flex justify-between text-xs muted"><span className="font-semibold text-[var(--text)]">{c.userName || "Team member"}</span><span>{c.createdAt ? new Date(c.createdAt).toLocaleString("en-IN") : ""}</span></div>
                  <p className="mt-1 text-sm">{c.body}</p>
                </li>
              ))}
            </ul>
          )}
          <details className="mt-4 text-xs muted">
            <summary className="cursor-pointer font-medium">Raw evidence (JSON)</summary>
            <pre className="mt-2 max-h-64 overflow-auto rounded-xl panel2 border border-app p-3 text-[11px]">{JSON.stringify(ev, null, 2)}</pre>
          </details>
        </section>
      </div>
    </div>
  );
}
