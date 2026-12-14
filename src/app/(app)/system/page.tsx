import Link from "next/link";
import { redirect } from "next/navigation";
import { Activity, CheckCircle2, AlertCircle, RefreshCw } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/db";
import { documents, auditRuns, activityLog } from "@/db/schema";
import { eq, desc, count } from "drizzle-orm";
import { StatusBadge } from "@/components/ui";
import { RetryFailedButton } from "@/components/retry-failed";

export default async function SystemPage() {
  const cur = await getCurrentUser(); if (!cur) redirect("/login?next=/system");
  if (!cur.org) redirect("/login");
  if (cur.org.workspace === "simple") redirect("/invoices");
  const org = cur.org;
  let dbOk = true; let failedDocs: any[] = []; let runs: any[] = []; let queueDepth = 0; let failedRuns = 0;
  try {
    failedDocs = await db.select().from(documents).where(eq(documents.orgId, org.id)).orderBy(desc(documents.createdAt));
    runs = await db.select().from(auditRuns).where(eq(auditRuns.orgId, org.id)).orderBy(desc(auditRuns.createdAt)).limit(10);
    queueDepth = failedDocs.filter((d) => d.status === "extracting").length;
    failedRuns = runs.filter((r) => r.status === "failed").length;
  } catch { dbOk = false; }
  const failed = failedDocs.filter((d) => d.status === "failed" || d.status === "needs_review");


  return (
    <div className="space-y-6">
      <div><h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight sm:text-3xl"><Activity className="h-7 w-7 text-brand-500" /> System status</h1><p className="mt-1 text-sm muted">Health, failed jobs and queue depth for {org.name}. InvoicePulse AI by ZERAM.</p></div>
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["Database", dbOk ? "Connected" : "Unreachable", dbOk],
          ["Job queue depth", `${queueDepth} extracting`, true],
          ["Failed documents", String(failed.length), failed.length === 0],
          ["Email (SMTP)", "Configure in Settings", true],
        ].map(([label, value, good]: any) => (
          <div key={label} className="panel rounded-2xl p-5">
            <p className="flex items-center gap-2 text-xs uppercase tracking-widest muted">{good ? <CheckCircle2 className="h-4 w-4 text-emerald-500" /> : <AlertCircle className="h-4 w-4 text-amber-500" />}{label}</p>
            <p className="mt-2 text-xl font-bold">{value}</p>
          </div>
        ))}
      </section>
      <p className="text-sm muted">Uploaded invoices are saved as drafts for manual review. Emails use your SMTP settings. Failed audit runs: {failedRuns}.</p>

      <section className="panel rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-semibold">Failed / needs-review documents</h2><RetryFailedButton failedIds={failed.filter((d) => d.status === "failed").map((d) => d.id)} /></div>
        {failed.length === 0 ? <p className="mt-3 text-sm muted">No failed jobs. Everything uploaded is either extracted, audited, or accounted for.</p> : (
          <ul className="mt-3 space-y-2">{failed.slice(0, 15).map((d) => (
            <li key={d.id} className="flex flex-wrap items-center gap-3 rounded-xl panel2 border border-app px-4 py-3 text-sm"><span className="font-medium">{d.fileName}</span><StatusBadge status={d.status} /><span className="flex-1 muted">{d.errorMessage}</span>{d.invoiceId && <Link href={`/invoices/${d.invoiceId}`} className="font-semibold text-brand-500 hover:underline">Open draft</Link>}<Link href="/invoices" className="font-semibold muted hover:underline"><RefreshCw className="h-3.5 w-3.5" /> Retry from Invoices</Link></li>
          ))}</ul>
        )}
      </section>

      <section className="panel rounded-2xl p-5">
        <h2 className="font-semibold">Recent audit runs</h2>
        {runs.length === 0 ? <p className="mt-2 text-sm muted">No audit runs yet.</p> : (
          <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[560px] border-collapse"><thead><tr className="border-b border-app panel2"><th className="th">Run</th><th className="th">Status</th><th className="th num">Invoices</th><th className="th num">Findings</th><th className="th">When</th></tr></thead>
            <tbody>{runs.map((r) => <tr key={r.id} className="border-b border-app"><td className="td font-mono text-xs">{r.id.slice(0, 8)}…</td><td className="td"><StatusBadge status={r.status === "completed" ? "audited" : r.status === "failed" ? "failed" : "extracting"} /></td><td className="td num tabular-nums">{r.invoicesAudited}</td><td className="td num tabular-nums">{r.findingsCreated}</td><td className="td">{r.createdAt ? new Date(r.createdAt).toLocaleString("en-IN") : "—"}{r.errorMessage ? <span className="block text-xs text-red-500">{r.errorMessage}</span> : null}</td></tr>)}</tbody></table></div>
        )}
        <p className="mt-3 text-xs muted">Structured health JSON: <a className="font-semibold text-brand-500 hover:underline" href="/api/health" target="_blank" rel="noreferrer">/api/health</a></p>
      </section>
    </div>
  );
}
