"use client";
import { profiles, type Mode, paymentStatus } from "@/lib/workspaces";
import { totals } from "@/lib/totals";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { UploadCloud, FileText, Plus, Trash2, RefreshCw, Download, Search, AlertCircle, CheckCircle2 } from "lucide-react";
import { formatINR2, formatDate, cx } from "@/lib/utils";
import { Badge, StatusBadge, EmptyState, SkeletonRows, toast, apiFetch, downloadCSV } from "@/components/ui";
import { RunAuditButton } from "@/components/run-audit";

import { usePilotUsage } from "@/components/pilot-usage";

type Inv = any; type Doc = any;
type WorkspaceProps = {mode:Mode; company:string; gstin:string};
export default function InvoicesPage({mode,company,gstin}:WorkspaceProps) {
  const profile=profiles[mode], simple=mode==="simple";

  const router = useRouter();
  const { setCount: setPilotUsage } = usePilotUsage();
  const [items, setItems] = useState<Inv[]>([]); const [docs, setDocs] = useState<Doc[]>([]);
  const [loading, setLoading] = useState(true); const [error, setError] = useState("");
  const [q, setQ] = useState(""); const [status, setStatus] = useState(""); const [page, setPage] = useState(1); const [total, setTotal] = useState(0);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [drag, setDrag] = useState(false); const [uploading, setUploading] = useState(false);
  const [results, setResults] = useState<any[]>([]); const [showManual, setShowManual] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const params = new URLSearchParams({ page: String(page), limit: "20", ...(q ? { q } : {}), ...(status ? { status } : {}) });
      const [invRes, docRes] = await Promise.all([apiFetch(`/api/invoices?${params}`), apiFetch(`/api/upload`).catch(() => ({ items: [] }))]);
      setItems(invRes.items); setTotal(invRes.total); setDocs(docRes.items || []);
    } catch (e: any) { setError(e.message || "Couldn't load invoices. Please try again."); }
    finally { setLoading(false); }
  }, [page, q, status]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional fetch on mount/filter change; load() sets skeleton state
  useEffect(() => { load(); }, [load]);

  async function uploadFiles(files: FileList | File[]) {
    const arr = Array.from(files);
    if (!arr.length) return;
    setUploading(true); setResults([]);
    const fd = new FormData(); arr.forEach((f) => fd.append("files", f));
    try {
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "Upload failed. Please try again.");
      setPilotUsage(d.pilotUsage);
      setResults(d.results || []);
      toast(`${arr.length} file(s) processed. See results below — failures never block the batch.`);
      load(); router.refresh();
    } catch (e: any) { toast(e.message, false); setResults([{ fileName: arr[0]?.name, status: "failed", message: e.message }]); }
    finally { setUploading(false); }
  }

  async function retryDoc(id: string) {
    try { const r = await apiFetch("/api/upload", { method: "PATCH", body: JSON.stringify({ documentId: id }) }); toast(r.message || "Retry queued"); load(); }
    catch (e: any) { toast(e.message, false); }
  }
  async function bulkDelete() {
    if (!selected.size) return;
    if (!confirm(`Delete ${selected.size} invoice(s)? They are soft-deleted and audit history is preserved in reports.`)) return;
    for (const id of selected) await fetch(`/api/invoices/${id}`, { method: "DELETE" }).catch(() => {});
    toast("Selected invoices removed."); setSelected(new Set()); load(); router.refresh();
  }
  function exportSelected() {
    const rows = items.filter((i) => selected.has(i.id)).map((i) => ({ Invoice: i.invoiceNumber, Supplier: i.supplierName, Date: i.invoiceDate || "", PO: i.poNumber || "", Subtotal: i.subtotal, Tax: i.taxTotal, Total: i.grandTotal, Status: i.status }));
    downloadCSV("invoices-export.csv", rows.length ? rows : items.map((i) => ({ Invoice: i.invoiceNumber, Supplier: i.supplierName, Date: i.invoiceDate || "", Total: i.grandTotal, Status: i.status })));
    toast("CSV downloaded.");
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{simple ? "Invoices" : profile.name+" / Invoices"}</h1><p className="mt-1 text-sm muted">{profile.hint}</p></div>
        <div className="flex gap-2">{!simple && <RunAuditButton />}<button className="btn-primary" onClick={() => setShowManual(!showManual)}><Plus className="h-4 w-4" /> {showManual ? "Close" : "New invoice"}</button></div>
      </div>

      {showManual && <ManualForm mode={mode} company={company} gstin={gstin} onDone={id=>router.push("/invoices/"+id)} />}
      <details key={mode} open={!simple} className="space-y-3">
      <summary className="text-sm font-medium cursor-pointer">Import existing invoices</summary>
      <section aria-label="Upload invoices" onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={(e) => { e.preventDefault(); setDrag(false); uploadFiles(e.dataTransfer.files); }}
        className={cx("rounded-3xl border-2 border-dashed p-8 text-center transition", drag ? "border-brand-500 bg-brand-500/10" : "border-app panel")}>
        <UploadCloud className="mx-auto h-10 w-10 text-brand-500" />
        <h2 className="mt-3 font-semibold">{uploading ? "Processing your files…" : "Drag & drop invoices here"}</h2>
        <p className="mx-auto mt-1 max-w-lg text-sm muted">PDF, JPG, PNG or CSV · max 10 MB each · up to 30 files. Corrupt, duplicate or oversized files are skipped with a reason — the rest of the batch continues. CSV columns: supplier_name, invoice_number, invoice_date, po_number, description, qty, unit, rate, tax_rate.</p>
        <input ref={fileRef} type="file" multiple accept=".pdf,.jpg,.jpeg,.png,.csv,.txt" className="sr-only" aria-label="Choose invoice files" onChange={(e) => { if (e.target.files) uploadFiles(e.target.files); e.target.value = ""; }} />
        <button className="btn-primary mt-4" onClick={() => fileRef.current?.click()} disabled={uploading}><UploadCloud className="h-4 w-4" /> {uploading ? "Uploading…" : "Choose files"}</button>
        <p className="mt-3 text-xs muted">No AI key configured? PDFs still create a review draft you can complete manually — nothing is silently trusted.</p>
      </section>
      </details>

      {results.length > 0 && (
        <section className="panel rounded-2xl p-5" aria-label="Upload results">
          <h2 className="font-semibold">Upload results</h2>
          <ul className="mt-3 space-y-2">
            {results.map((r, i) => (
              <li key={i} className="flex flex-wrap items-center gap-3 rounded-xl panel2 border border-app px-4 py-3 text-sm">
                {r.status === "failed" ? <AlertCircle className="h-4 w-4 text-red-500" /> : <CheckCircle2 className="h-4 w-4 text-brand-500" />}
                <span className="font-medium">{r.fileName}</span>{r.skipReason ? <Badge>Skipped: {r.skipReason}</Badge> : r.status === "failed" ? <Badge tone="red">Failed</Badge> : <StatusBadge status={r.status || "uploaded"} />}<span className="muted">{r.message || r.errorMessage || ""}</span>
                {r.invoiceId && <Link href={`/invoices/${r.invoiceId}`} className="ml-auto font-semibold text-brand-500 hover:underline">Review invoice →</Link>}
              </li>
            ))}
          </ul>
        </section>
      )}


      {docs.some((d) => d.status === "failed" || d.status === "needs_review") && (
        <section className="panel rounded-2xl p-5" aria-label="Documents needing attention">
          <h2 className="font-semibold">Documents needing attention</h2>
          <ul className="mt-3 space-y-2">
            {docs.filter((d) => d.status === "failed" || d.status === "needs_review").slice(0, 8).map((d) => (
              <li key={d.id} className="flex flex-wrap items-center gap-3 rounded-xl panel2 border border-app px-4 py-3 text-sm">
                <FileText className="h-4 w-4 muted" /><span className="font-medium">{d.fileName}</span><StatusBadge status={d.status} /><span className="flex-1 muted">{d.errorMessage}</span>
                {d.invoiceId && <Link href={`/invoices/${d.invoiceId}`} className="font-semibold text-brand-500 hover:underline">Complete draft</Link>}
                <button className="btn-ghost !py-1.5" onClick={() => retryDoc(d.id)} disabled={d.status === "needs_review" && !d.storagePath}><RefreshCw className="h-3.5 w-3.5" /> Retry extraction</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <div className="relative min-w-56 flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 muted" />
            <input value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder={simple?"Search invoice or customer":"Search invoice, supplier or reference"} className="input-app !pl-9" aria-label="Search invoices" />
          </div>
          <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className="input-app !w-auto" aria-label="Filter by status">
            <option value="">All statuses</option><option value="audited">Audited</option><option value="extracted">Extracted</option><option value="needs_review">Needs review</option><option value="failed">Failed</option>
          </select>
          {selected.size > 0 && <>
            <button className="btn-ghost" onClick={exportSelected}><Download className="h-4 w-4" /> Export selected ({selected.size})</button>
            <button className="btn-danger" onClick={bulkDelete}><Trash2 className="h-4 w-4" /> Delete selected</button>
          </>}
          <span className="ml-auto text-sm muted tabular-nums">{total} invoices</span>
        </div>

        <div className="panel overflow-hidden rounded-2xl">
          {loading ? <SkeletonRows rows={6} /> : error ? (
            <div className="px-6 py-14 text-center"><AlertCircle className="mx-auto h-8 w-8 text-red-500" /><h3 className="mt-3 font-semibold">Couldn’t load invoices</h3><p className="mt-1 text-sm muted">{error}</p><button className="btn-primary mt-4" onClick={load}>Retry</button></div>
          ) : items.length === 0 ? (
            <div className="p-2"><EmptyState title="No invoices match" body="Upload a batch of PDFs or a CSV, or add an invoice manually. Clean invoices show no findings; problem invoices show evidence-rich flags." action={<button className="btn-primary" onClick={() => fileRef.current?.click()}><UploadCloud className="h-4 w-4" /> Upload invoices</button>} /></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] border-collapse">
                <thead><tr className="border-b border-app panel2">
                  <th className="th !pr-0"><input type="checkbox" aria-label="Select all on page" checked={items.every((i) => selected.has(i.id))} onChange={(e) => { const s = new Set(selected); items.forEach((i) => e.target.checked ? s.add(i.id) : s.delete(i.id)); setSelected(s); }} /></th>
                  <th className="th">Invoice</th><th className="th">{simple?"Bill to":"Supplier"}</th><th className="th">Date</th><th className="th">{simple?"Payment":profile.reference}</th><th className="th">Status</th><th className="th num">Total (₹)</th>
                </tr></thead>
                <tbody>
                  {items.map((inv) => (
                    <tr key={inv.id} className="border-b border-app row-hover">
                      <td className="td !pr-0"><input type="checkbox" aria-label={`Select ${inv.invoiceNumber}`} checked={selected.has(inv.id)} onChange={(e) => { const s = new Set(selected); e.target.checked ? s.add(inv.id) : s.delete(inv.id); setSelected(s); }} /></td>
                      <td className="td"><Link href={`/invoices/${inv.id}`} className="font-semibold text-brand-500 hover:underline">{inv.invoiceNumber}</Link>{inv.status === "needs_review" && <span className="ml-2 text-xs font-semibold text-amber-500">review fields</span>}</td>
                      <td className="td">{simple ? inv.buyer || inv.supplierName : inv.supplierName}<div className="text-xs muted">{inv.lines?.length || 0} lines · {inv.source}</div></td>
                      <td className="td whitespace-nowrap">{formatDate(inv.invoiceDate)}</td>
                      <td className="td">{simple ? paymentStatus(inv) : inv.poNumber || "-"}</td>
                      <td className="td"><StatusBadge status={inv.status} /></td>
                      <td className="td num font-semibold tabular-nums">{formatINR2(inv.grandTotal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="flex items-center justify-between border-t border-app px-4 py-3">
            <button className="btn-ghost disabled:opacity-40" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
            <span className="text-sm muted tabular-nums">Page {page} of {Math.max(1, Math.ceil(total / 20))}</span>
            <button className="btn-ghost disabled:opacity-40" disabled={page * 20 >= total} onClick={() => setPage(page + 1)}>Next</button>
          </div>
        </div>
      </section>
    </div>
  );
}

function ManualForm({ mode, company, gstin, onDone }: WorkspaceProps & { onDone: (id: string) => void }) {
  const profile=profiles[mode];
  const [f,setF]=useState({supplierName:company,supplierGstin:gstin,invoiceNumber:"",invoiceDate:new Date().toLocaleDateString("sv-SE",{timeZone:"Asia/Kolkata"}),poNumber:"",buyer:"",recipient:"",dueDate:""});
  const [lines, setLines] = useState([{ description: "", qty: "1", unit: profile.unit, rate: "", taxRate: "18" }]);
  const sum = totals(lines);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr(""); setBusy(true);
    try {
      const r = await apiFetch("/api/invoices", { method: "POST", body: JSON.stringify({ ...f, lines: lines.map((l) => ({ ...l, qty: Number(l.qty), rate: Number(l.rate), taxRate: Number(l.taxRate) })) }) });
      if (r.created) { toast("Invoice saved."); onDone(r.invoices[0].id); }
      else toast(r.skipped?.[0]?.reason || r.errors?.[0] || "Invoice was not imported.", false);
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }
  return (
    <form onSubmit={submit} className="panel rounded-2xl p-5" aria-label="Add invoice manually">
      <h2 className="font-semibold">New invoice</h2>
      {err && <div role="alert" className="mt-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2 text-sm text-red-600 dark:text-red-300">{err}</div>}
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {([["buyer","Bill to *"],["recipient","Customer email"],["invoiceNumber","Invoice number *"],["invoiceDate","Invoice date"],["dueDate","Due date"],["supplierName","Seller name *"],["supplierGstin","Seller GSTIN"],["poNumber",profile.reference]] as const).filter(([k])=>mode!=="simple" || k!=="poNumber").map(([k, label]) => (
          <div key={k}><label className="mb-1 block text-xs font-medium muted" htmlFor={"mf-" + k}>{label}</label><input id={"mf-" + k} type={k==="recipient"?"email":label.includes("date") ? "date" : "text"} value={(f as any)[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} className="input-app" required={label.includes("*")} maxLength={k==="buyer"?120:128} /></div>
        ))}
      </div>
      <datalist id="item-types">{profile.items.map(item=><option key={item} value={item}/>)}</datalist>
      <p className="mt-4 text-xs muted">Description / Quantity / Unit / Rate (INR) / GST (%)</p>
      <div className="mt-2 space-y-2">
        {lines.map((l, i) => (
          <div key={i} className="grid gap-2 sm:grid-cols-[2fr_80px_80px_110px_90px_auto]">
            <input aria-label="Description" list="item-types" placeholder={profile.items[0]+" or custom item"} required className="input-app" value={l.description} onChange={(e) => setLines(lines.map((x, j) => j === i ? { ...x, description: e.target.value } : x))} />
            <input aria-label="Quantity" required min="0" type="number" step="0.01" className="input-app" value={l.qty} onChange={(e) => setLines(lines.map((x, j) => j === i ? { ...x, qty: e.target.value } : x))} />
            <input aria-label="Unit" className="input-app" value={l.unit} onChange={(e) => setLines(lines.map((x, j) => j === i ? { ...x, unit: e.target.value } : x))} />
            <input aria-label="Rate" min="0" type="number" step="0.01" placeholder="Rate ₹" required className="input-app" value={l.rate} onChange={(e) => setLines(lines.map((x, j) => j === i ? { ...x, rate: e.target.value } : x))} />
            <input aria-label="GST percent" required min="0" max="100" type="number" step="0.01" className="input-app" value={l.taxRate} onChange={(e) => setLines(lines.map((x, j) => j === i ? { ...x, taxRate: e.target.value } : x))} />
            <button type="button" className="btn-danger !px-2.5" disabled={lines.length === 1} aria-label="Remove line" onClick={() => setLines(lines.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></button>
          </div>
        ))}
      </div>
      <p aria-live="polite" className="mt-4 text-sm tabular-nums">Subtotal INR {sum.subtotal} + GST {sum.taxTotal} = <strong>INR {sum.grandTotal}</strong></p>
      <div className="mt-4 flex flex-wrap gap-2"><button type="button" className="btn-ghost" onClick={() => setLines([...lines, { description: "", qty: "1", unit: profile.unit, rate: "", taxRate: "18" }])}><Plus className="h-4 w-4" /> Add line</button><button className="btn-primary" disabled={busy}>{busy ? "Saving & auditing…" : "Save & review"}</button></div>
    </form>
  );
}
