import {profiles,modeOf} from "@/lib/workspaces";
import Link from "next/link";
import { redirect } from "next/navigation";
import { IndianRupee, PiggyBank, CheckCircle2, ReceiptText, Copy, ArrowRight, Upload, ShieldAlert } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { getStats } from "@/lib/stats";
import { formatINR, lakhCrore, typeLabel } from "@/lib/utils";
import { MonthChart, TypeChart, SupplierChart } from "@/components/charts";
import { SeverityBadge, EmptyState } from "@/components/ui";
import { RunAuditButton } from "@/components/run-audit";
import { RangeSelect } from "@/components/range-select";

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const sp = await searchParams; const range = sp.range || "all";
  const cur = await getCurrentUser(); if (!cur) redirect("/login");
  if (!cur.org) redirect("/login");
  if (cur.org.workspace === "simple") redirect("/invoices");
  const org = cur.org;
  const s = await getStats(org.id, range);
  const pct = Math.min(100, Math.round((s.invoicesAudited / Math.max(1, org.pilotLimit)) * 100));

  const kpis = [
    { icon: IndianRupee, label: "Total leakage found", value: formatINR(s.totalLeakage), sub: `${s.allFindings.filter((f) => f.status !== "dismissed").length} findings · excl. dismissed`, tone: "text-red-500 bg-red-500/10" },
    { icon: ShieldAlert, label: "Still open — potential savings", value: formatINR(s.openPotential), sub: "Open + confirmed findings to pursue", tone: "text-amber-500 bg-amber-500/10" },
    { icon: PiggyBank, label: "Recovered", value: formatINR(s.recovered), sub: "Marked recovered by your team", tone: "text-emerald-500 bg-emerald-500/10" },
    { icon: ReceiptText, label: "Invoices audited", value: String(s.invoicesAudited), sub: `${org.pilotLimit - s.invoicesAudited >= 0 ? org.pilotLimit - s.invoicesAudited : 0} left in Free Pilot`, tone: "text-brand-500 bg-brand-500/10" },
    { icon: Copy, label: "Duplicates flagged", value: String(s.dupCount), sub: "Exact + near duplicates detected", tone: "text-sky-500 bg-sky-500/10" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Leak Report</h1>
          <p className="mt-1 text-sm muted">{org.name} · {profiles[modeOf(org.workspace)].name} / {profiles[modeOf(org.workspace)].hint}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2"><label htmlFor="range" className="text-sm muted">Period</label><RangeSelect value={range} basePath="/dashboard" /></div>
          <RunAuditButton />
          <Link href="/reports" className="btn-ghost">Export report</Link>
        </div>
      </div>

      <div className="panel rounded-2xl border-brand-500/25 p-4 flex flex-wrap items-center gap-4" role="status" aria-label="Pilot usage">
        <span className="text-sm font-semibold">Free Pilot</span>
        <div className="h-2.5 min-w-40 flex-1 overflow-hidden rounded-full panel2"><div className="h-full bg-brand-500 rounded-full" style={{ width: pct + "%" }} /></div>
        <span className="text-sm tabular-nums muted">{s.invoicesAudited} of {org.pilotLimit} invoices used ({pct}%)</span>
        <a className="text-sm font-semibold text-brand-500 hover:underline" href="mailto:pilot@zeram.online?subject=InvoicePulse%20upgrade">Upgrade with ZERAM →</a>
      </div>

      {s.invoicesAudited === 0 ? (
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="panel rounded-2xl p-6 lg:col-span-2">
            <h2 className="text-lg font-semibold">Get started</h2>
            <p className="mt-1 text-sm muted">Add your first supplier and invoice to start your audit.</p>
            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl panel2 border border-app p-4"><div className="text-xs font-bold text-brand-500">STEP 1</div><div className="mt-1 font-semibold">Add a supplier</div><p className="mt-1 text-xs muted">Add a business you buy from.</p><Link href="/suppliers" className="mt-3 inline-flex text-sm font-semibold text-brand-500 hover:underline">View suppliers</Link></div>
              <div className="rounded-xl panel2 border border-app p-4"><div className="text-xs font-bold text-brand-500">STEP 2</div><div className="mt-1 font-semibold">Add an invoice</div><p className="mt-1 text-xs muted">Upload a file or enter the details manually.</p><Link href="/invoices" className="mt-3 inline-flex text-sm font-semibold text-brand-500 hover:underline">View invoices</Link></div>
              <div className="rounded-xl panel2 border border-app p-4"><div className="text-xs font-bold text-brand-500">STEP 3</div><div className="mt-1 font-semibold">Review audit findings</div><p className="mt-1 text-xs muted">See duplicate invoices, overcharges, and GST issues.</p><Link href="/findings" className="mt-3 inline-flex text-sm font-semibold text-brand-500 hover:underline">View findings</Link></div>
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
              <Link href="/invoices" className="btn-primary"><Upload className="h-4 w-4" /> Add an invoice</Link>
              <Link href="/suppliers" className="btn-ghost">Add a supplier</Link>
              <Link href="/settings" className="btn-ghost">SMTP / Email setup</Link>
            </div>
          </div>
          <div className="panel rounded-2xl p-6">
            <h2 className="text-lg font-semibold">Email / Payment reminder</h2>
            <p className="mt-2 text-sm muted">Connect your email account to send payment reminders to clients and suppliers.</p>
            <ul className="mt-4 space-y-2 text-sm muted">
              <li>Connect Gmail, Zoho, or Outlook</li>
              <li>Send a test email</li>
              <li>Use a payment reminder template</li>
            </ul>
            <Link href="/settings" className="btn-primary mt-5 w-full justify-center">Set up email</Link>
          </div>
        </div>
      ) : (
        <>
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5" aria-label="Key figures">
            {kpis.map((k) => (
              <div key={k.label} className="panel rounded-2xl p-5">
                <div className={`inline-grid h-9 w-9 place-items-center rounded-xl ${k.tone}`}><k.icon className="h-4.5 w-4.5" /></div>
                <p className="mt-4 text-[11px] font-semibold uppercase tracking-widest muted">{k.label}</p>
                <p className="mt-1 text-2xl font-bold tabular-nums">{k.value}</p>
                <p className="mt-1 text-xs muted">{k.sub}</p>
              </div>
            ))}
          </section>

          <section className="grid gap-4 xl:grid-cols-3">
            <div className="panel rounded-2xl p-5 xl:col-span-2">
              <div className="flex justify-between"><div><h2 className="font-semibold">Leakage by month</h2><p className="text-xs muted">By invoice date · {lakhCrore(s.totalLeakage)} total</p></div><Link href="/reports" className="text-sm font-semibold text-brand-500 hover:underline">Full report →</Link></div>
              <div className="mt-4"><MonthChart data={s.byMonth} /></div>
            </div>
            <div className="panel rounded-2xl p-5">
              <h2 className="font-semibold">Leakage by finding type</h2><p className="text-xs muted">What kind of leakage you have most</p>
              <div className="mt-4"><TypeChart data={s.byType} /></div>
            </div>
          </section>

          <section className="grid gap-4 xl:grid-cols-2">
            <div className="panel rounded-2xl p-5">
              <h2 className="font-semibold">Top suppliers by leakage</h2><p className="text-xs muted">Prioritise conversations where the money is</p>
              <div className="mt-4"><SupplierChart data={s.bySupplier} /></div>
              <ul className="mt-3 space-y-1.5">
                {s.bySupplier.slice(0, 3).map((x, i) => <li key={x.name} className="flex justify-between text-sm"><span className="muted">{i + 1}. {x.name}</span><span className="font-semibold tabular-nums">{formatINR(x.amount)}</span></li>)}
              </ul>
            </div>
            <div className="panel rounded-2xl p-5">
              <div className="flex items-center justify-between"><h2 className="font-semibold">Needs attention</h2><Link href="/findings?status=open" className="text-sm font-semibold text-brand-500 hover:underline">View all open →</Link></div>
              <ul className="mt-4 divide-y divide-[var(--border)]">
                {s.needsAttention.length === 0 && <li className="py-8 text-center text-sm muted"><CheckCircle2 className="mx-auto mb-2 h-6 w-6 text-emerald-500" />No open findings. Upload more invoices or re-run the audit.</li>}
                {s.needsAttention.map((f) => (
                  <li key={f.id}>
                    <Link href={`/findings/${f.id}`} className="flex items-center gap-3 py-3 row-hover rounded-lg px-2 -mx-2">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{f.title}</p>
                        <p className="text-xs muted">{typeLabel(f.type)} · {f.supplierName || "Unknown supplier"}</p>
                      </div>
                      <SeverityBadge severity={f.severity} />
                      <span className="w-24 text-right text-sm font-semibold tabular-nums">{formatINR(f.amountImpact)}</span>
                      <ArrowRight className="h-4 w-4 shrink-0 muted" />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
