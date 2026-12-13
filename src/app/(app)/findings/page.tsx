import { ne } from "drizzle-orm";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Search, ArrowRight } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/db";
import { findings, suppliers } from "@/db/schema";
import { eq, and, isNull, like, desc, asc, count, or } from "drizzle-orm";
import { formatINR, formatDate, typeLabel } from "@/lib/utils";
import { SeverityBadge, StatusBadge, EmptyState } from "@/components/ui";

const TYPES = ["duplicate_exact", "duplicate_near", "rate_mismatch", "quantity_mismatch", "not_on_po", "arithmetic", "gst_error", "contract_validity", "price_creep"];

export default async function FindingsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const cur = await getCurrentUser(); if (!cur) redirect("/login?next=/findings");
  if (!cur.org) redirect("/login");
  const org = cur.org;
  const q = sp.q || "", type = sp.type || "", sev = sp.severity || "", status = sp.status || "", supplier = sp.supplier || "";
  const page = Math.max(1, parseInt(sp.page || "1")); const limit = 20;
  const sort = sp.sort || "amount";
  const conds: any[] = [eq(findings.orgId, org.id), isNull(findings.deletedAt), ne(findings.status, "superseded")];
  if (type) conds.push(eq(findings.type, type));
  if (sev) conds.push(eq(findings.severity, sev));
  if (status) conds.push(eq(findings.status, status));
  if (supplier) conds.push(like(findings.supplierName, `%${supplier}%`));
  if (q) conds.push(or(like(findings.title, `%${q}%`), like(findings.description, `%${q}%`), like(findings.supplierName, `%${q}%`))!);
  const order = sort === "date" ? desc(findings.createdAt) : sort === "impact_asc" ? asc(findings.amountImpact) : desc(findings.amountImpact);
  const [totalRows, rows] = await Promise.all([
    db.select({ c: count() }).from(findings).where(and(...conds)),
    db.select().from(findings).where(and(...conds)).orderBy(order).limit(limit).offset((page - 1) * limit),
  ]);
  const total = totalRows[0].c;
  const supplierRows = await db.select({ name: suppliers.name }).from(suppliers).where(and(eq(suppliers.orgId, org.id), isNull(suppliers.deletedAt))).orderBy(suppliers.name);
  const pages = Math.max(1, Math.ceil(total / limit));
  const pageLink = (p: number) => `/findings?${new URLSearchParams({ ...(q ? { q } : {}), ...(type ? { type } : {}), ...(sev ? { severity: sev } : {}), ...(status ? { status } : {}), ...(supplier ? { supplier } : {}), sort, page: String(p) })}`;

  return (
    <div className="space-y-5">
      <div><h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Findings</h1><p className="mt-1 text-sm muted">Every rupee of leakage, with evidence. Confirm, dismiss with a reason, or mark recovered — actions are version-checked so two reviewers can’t overwrite each other.</p></div>

      <form method="GET" className="panel grid gap-3 rounded-2xl p-4 sm:grid-cols-2 lg:grid-cols-6" aria-label="Filter findings">
        <div className="relative lg:col-span-2"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 muted" /><input name="q" defaultValue={q} placeholder="Search title, supplier…" className="input-app !pl-9" aria-label="Search findings" /></div>
        <select name="type" defaultValue={type} className="input-app" aria-label="Finding type"><option value="">All types</option>{TYPES.map((t) => <option key={t} value={t}>{typeLabel(t)}</option>)}</select>
        <select name="severity" defaultValue={sev} className="input-app" aria-label="Severity"><option value="">All severities</option>{["critical", "high", "medium", "low"].map((s) => <option key={s}>{s}</option>)}</select>
        <select name="status" defaultValue={status} className="input-app" aria-label="Status"><option value="">All statuses</option>{["open", "confirmed", "dismissed", "recovered"].map((s) => <option key={s}>{s}</option>)}</select>
        <select name="supplier" defaultValue={supplier} className="input-app" aria-label="Supplier"><option value="">All suppliers</option>{supplierRows.map((s) => <option key={s.name}>{s.name}</option>)}</select>
        <select name="sort" defaultValue={sort} className="input-app" aria-label="Sort"><option value="amount">Sort: impact ↓</option><option value="impact_asc">Sort: impact ↑</option><option value="date">Sort: newest</option></select>
        <div className="flex gap-2 sm:col-span-2 lg:col-span-5"><button className="btn-primary">Apply filters</button><Link href="/findings" className="btn-ghost">Clear</Link></div>
        <p className="self-center text-sm muted tabular-nums">{total} findings</p>
      </form>

      {rows.length === 0 ? (
        <EmptyState title="No findings match these filters" body="Try widening the date/type filters, or re-run the audit after uploading invoices and contracts. Clean invoices correctly produce no findings." action={<Link href="/invoices" className="btn-primary">Upload invoices</Link>} />
      ) : (
        <div className="panel overflow-hidden rounded-2xl">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] border-collapse">
              <thead><tr className="border-b border-app panel2"><th className="th">Finding</th><th className="th">Supplier</th><th className="th">Type</th><th className="th">Severity</th><th className="th">Status</th><th className="th">Date</th><th className="th num">Impact (₹)</th><th className="th"><span className="sr-only">Open</span></th></tr></thead>
              <tbody>
                {rows.map((f) => (
                  <tr key={f.id} className="border-b border-app row-hover">
                    <td className="td max-w-sm"><Link href={`/findings/${f.id}`} className="font-medium hover:text-teal-500">{f.title}</Link><div className="truncate text-xs muted">{f.description}</div></td>
                    <td className="td whitespace-nowrap">{f.supplierName || "—"}</td>
                    <td className="td whitespace-nowrap">{typeLabel(f.type)}</td>
                    <td className="td"><SeverityBadge severity={f.severity} /></td>
                    <td className="td"><StatusBadge status={f.status} /></td>
                    <td className="td whitespace-nowrap">{formatDate(f.createdAt?.toISOString())}</td>
                    <td className="td num font-semibold tabular-nums">{formatINR(f.amountImpact)}</td>
                    <td className="td"><Link href={`/findings/${f.id}`} aria-label={`Open evidence for ${f.title}`}><ArrowRight className="h-4 w-4 muted" /></Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between px-4 py-3">
            {page > 1 ? <Link href={pageLink(page - 1)} className="btn-ghost">Previous</Link> : <span className="btn-ghost opacity-40">Previous</span>}
            <span className="text-sm muted tabular-nums">Page {page} of {pages}</span>
            {page < pages ? <Link href={pageLink(page + 1)} className="btn-ghost">Next</Link> : <span className="btn-ghost opacity-40">Next</span>}
          </div>
        </div>
      )}
    </div>
  );
}
