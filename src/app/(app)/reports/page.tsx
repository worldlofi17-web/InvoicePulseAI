import Link from "next/link";
import { redirect } from "next/navigation";
import { Download, FileText, IndianRupee } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { getStats } from "@/lib/stats";
import { formatINR, typeLabel } from "@/lib/utils";
import { MonthChart, TypeChart, SupplierChart } from "@/components/charts";
import { RangeSelect } from "@/components/range-select";
import { SeverityBadge, EmptyState } from "@/components/ui";

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const sp = await searchParams; const range = sp.range || "all";
  const cur = await getCurrentUser(); if (!cur) redirect("/login?next=/reports");
  if (!cur.org) redirect("/login");
  if (cur.org.workspace === "simple") redirect("/invoices");
  const s = await getStats(cur.org.id, range);
  const recoveredPct = s.totalLeakage > 0 ? Math.round((s.recovered / Math.max(1, s.totalLeakage)) * 100) : 0;

  return (
    <div className="space-y-6 print-area">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Leak Report</h1><p className="mt-1 text-sm muted">{cur.org.name} · Export-ready summary for leadership and auditors.</p></div>
        <div className="no-print flex flex-wrap items-center gap-2">
          <RangeSelect value={range} basePath="/reports" />
          <a href="/api/reports/export?format=csv" className="btn-primary"><Download className="h-4 w-4" /> Export CSV</a>
          <a href="/api/reports/export?format=pdf" target="_blank" rel="noreferrer" className="btn-ghost"><FileText className="h-4 w-4" /> Print / Save PDF</a>
        </div>
      </div>

      <section className="grid gap-4 sm:grid-cols-3" aria-label="Report totals">
        <div className="panel rounded-2xl p-5"><p className="text-xs uppercase tracking-widest muted">Total leakage found</p><p className="mt-1 text-3xl font-bold tabular-nums">{formatINR(s.totalLeakage)}</p><p className="text-sm muted">{s.allFindings.filter((f) => f.status !== "dismissed").length} active findings</p></div>
        <div className="panel rounded-2xl p-5"><p className="text-xs uppercase tracking-widest muted">Still open</p><p className="mt-1 text-3xl font-bold tabular-nums text-amber-500">{formatINR(s.openPotential)}</p><p className="text-sm muted">Open + confirmed</p></div>
        <div className="panel rounded-2xl p-5"><p className="text-xs uppercase tracking-widest muted">Recovered ({recoveredPct}%)</p><p className="mt-1 text-3xl font-bold tabular-nums text-emerald-500">{formatINR(s.recovered)}</p><p className="text-sm muted">{s.invoicesAudited} invoices audited</p></div>
      </section>

      {s.invoicesAudited === 0 ? (
        <EmptyState title="Nothing to report yet" body="Upload invoices first — your Leak Report builds itself as findings are confirmed and recovered." action={<Link href="/invoices" className="btn-primary">Upload invoices</Link>} />
      ) : (
        <>
          <section className="grid gap-4 xl:grid-cols-2">
            <div className="panel rounded-2xl p-5"><h2 className="font-semibold">Leakage by month</h2><MonthChart data={s.byMonth} /></div>
            <div className="panel rounded-2xl p-5"><h2 className="font-semibold">By finding type</h2><TypeChart data={s.byType} /></div>
          </section>
          <section className="grid gap-4 xl:grid-cols-2">
            <div className="panel rounded-2xl p-5"><h2 className="font-semibold">Top 10 suppliers by leakage</h2><SupplierChart data={s.bySupplier} /></div>
            <div className="panel rounded-2xl p-5">
              <h2 className="font-semibold">Breakdown by type</h2>
              <table className="mt-3 w-full border-collapse text-sm"><thead><tr className="border-b border-app"><th className="th">Type</th><th className="th num">Findings</th><th className="th num">Impact</th></tr></thead>
                <tbody>{s.byType.map((t) => <tr key={t.key} className="border-b border-app"><td className="td">{t.name}</td><td className="td num tabular-nums">{t.count}</td><td className="td num font-semibold tabular-nums">{formatINR(t.amount)}</td></tr>)}</tbody></table>
            </div>
          </section>
          <section className="panel rounded-2xl p-5">
            <h2 className="flex items-center gap-2 font-semibold"><IndianRupee className="h-4 w-4 text-brand-500" /> Highest-impact findings</h2>
            <ul className="mt-3 divide-y divide-[var(--border)]">
              {[...s.allFindings].sort((a, b) => Number(b.amountImpact) - Number(a.amountImpact)).slice(0, 10).map((f) => (
                <li key={f.id}><Link href={`/findings/${f.id}`} className="flex flex-wrap items-center gap-3 py-3 hover:opacity-80"><span className="min-w-0 flex-1"><span className="block truncate font-medium">{f.title}</span><span className="text-xs muted">{typeLabel(f.type)} · {f.supplierName || ""}</span></span><SeverityBadge severity={f.severity} /><span className="font-semibold tabular-nums">{formatINR(f.amountImpact)}</span></Link></li>
              ))}
            </ul>
            <p className="mt-4 text-xs muted">CSV export contains every finding with expected/actual values. The PDF option opens a printable report — use your browser’s “Save as PDF”.</p>
          </section>
        </>
      )}
    </div>
  );
}
