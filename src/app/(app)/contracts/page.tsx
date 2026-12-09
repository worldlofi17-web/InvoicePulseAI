"use client";
import { useCallback, useEffect, useState } from "react";
import { Plus, Upload, AlertCircle } from "lucide-react";
import { formatINR2, formatDate } from "@/lib/utils";
import { EmptyState, SkeletonRows, toast, apiFetch } from "@/components/ui";

export default function ContractsPage() {
  const [rates, setRates] = useState<any[]>([]); const [suppliers, setSuppliers] = useState<any[]>([]); const [contracts, setContracts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true); const [error, setError] = useState(""); const [showForm, setShowForm] = useState(false);
  const [f, setF] = useState({ supplierId: "", itemName: "", agreedRate: "", gstRate: "18", validFrom: "", validTo: "" });

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const [c, s] = await Promise.all([apiFetch("/api/contracts"), apiFetch("/api/suppliers")]);
      setRates(c.rates); setContracts(c.contracts || []); setSuppliers(s.items);
      if (s.items[0]) setF((x) => (x.supplierId ? x : { ...x, supplierId: s.items[0].id }));
    } catch (e: any) { setError(e.message); } finally { setLoading(false); }
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional fetch on mount/filter change; load() sets skeleton state
  useEffect(() => { load(); }, [load]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch("/api/contracts", { method: "POST", body: JSON.stringify({ ...f, agreedRate: Number(f.agreedRate), gstRate: f.gstRate === "" ? null : Number(f.gstRate), validFrom: f.validFrom || null, validTo: f.validTo || null }) });
      toast("Contract rate saved — audit re-run with the new rate."); setShowForm(false); load();
    } catch (e: any) { toast(e.message, false); }
  }
  async function importCSV(file: File) {
    const text = await file.text();
    const lines = text.trim().split(/\r?\n/);
    if (lines.length < 2) { toast("CSV needs a header row plus data rows.", false); return; }
    const headers = lines[0].split(",").map((h) => h.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_"));
    let okCount = 0;
    for (const line of lines.slice(1)) {
      const cells = line.split(",").map((c) => c.replace(/^"|"$/g, "").trim());
      const row: Record<string, string> = Object.fromEntries(headers.map((h, i) => [h, cells[i] || ""]));
      const supName = row.supplier_name || row.supplier || "";
      const sup = suppliers.find((s) => s.name.toLowerCase() === supName.toLowerCase());
      if (!sup) continue;
      try { await apiFetch("/api/contracts", { method: "POST", body: JSON.stringify({ supplierId: sup.id, itemName: row.item_name || row.item || row.description, agreedRate: Number(row.agreed_rate || row.rate), gstRate: row.gst_rate || row.gst ? Number(row.gst_rate || row.gst) : null, validFrom: row.valid_from || null, validTo: row.valid_to || null }) }); okCount++; } catch {}
    }
    toast(okCount ? `Imported ${okCount} contract rate(s).` : "No rows imported — check supplier names match exactly.", !okCount ? false : true);
    load();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Contracts & rate cards</h1><p className="mt-1 text-sm muted">Agreed rates InvoicePulse checks every invoice against. {contracts.length} contract(s) · {rates.length} rates.</p></div>
        <div className="flex gap-2">
          <label className="btn-ghost cursor-pointer"><Upload className="h-4 w-4" /> Import CSV<input type="file" accept=".csv" className="sr-only" aria-label="Import contract rates CSV" onChange={(e) => { if (e.target.files?.[0]) importCSV(e.target.files[0]); e.target.value = ""; }} /></label>
          <button className="btn-primary" onClick={() => setShowForm(!showForm)}><Plus className="h-4 w-4" /> Add rate</button>
        </div>
      </div>
      <p className="text-xs muted">CSV columns: supplier_name, item_name, agreed_rate, gst_rate, valid_from, valid_to (dates YYYY-MM-DD). Supplier names must match Suppliers exactly.</p>

      {showForm && (
        <form onSubmit={submit} className="panel grid gap-3 rounded-2xl p-5 sm:grid-cols-2 lg:grid-cols-3" aria-label="Add contract rate">
          <div><label htmlFor="cr-supplier" className="mb-1 block text-xs font-medium muted">Supplier *</label><select id="cr-supplier" required className="input-app" value={f.supplierId} onChange={(e) => setF({ ...f, supplierId: e.target.value })}>{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
          <div><label htmlFor="cr-item" className="mb-1 block text-xs font-medium muted">Item name *</label><input id="cr-item" required className="input-app" value={f.itemName} onChange={(e) => setF({ ...f, itemName: e.target.value })} placeholder="e.g. Tomato Desi" /></div>
          <div><label htmlFor="cr-rate" className="mb-1 block text-xs font-medium muted">Agreed rate (₹) *</label><input id="cr-rate" required type="number" step="any" min="0" className="input-app" value={f.agreedRate} onChange={(e) => setF({ ...f, agreedRate: e.target.value })} /></div>
          <div><label htmlFor="cr-gst" className="mb-1 block text-xs font-medium muted">GST %</label><input id="cr-gst" type="number" step="any" min="0" className="input-app" value={f.gstRate} onChange={(e) => setF({ ...f, gstRate: e.target.value })} /></div>
          <div><label htmlFor="cr-from" className="mb-1 block text-xs font-medium muted">Valid from</label><input id="cr-from" type="date" className="input-app" value={f.validFrom} onChange={(e) => setF({ ...f, validFrom: e.target.value })} /></div>
          <div><label htmlFor="cr-to" className="mb-1 block text-xs font-medium muted">Valid to</label><input id="cr-to" type="date" className="input-app" value={f.validTo} onChange={(e) => setF({ ...f, validTo: e.target.value })} /></div>
          <div className="flex gap-2 sm:col-span-2 lg:col-span-3"><button className="btn-primary">Save rate & re-audit</button><button type="button" className="btn-ghost" onClick={() => setShowForm(false)}>Cancel</button></div>
        </form>
      )}

      {loading ? <div className="panel rounded-2xl"><SkeletonRows /></div> : error ? (
        <div className="panel rounded-2xl px-6 py-14 text-center"><AlertCircle className="mx-auto h-8 w-8 text-red-500" /><p className="mt-2 text-sm muted">{error}</p><button className="btn-primary mt-4" onClick={load}>Retry</button></div>
      ) : rates.length === 0 ? (
        <EmptyState title="No contract rates yet" body="Add agreed rates per supplier so InvoicePulse can flag overcharges the day they appear. You can import a rate card CSV in one go." action={<button className="btn-primary" onClick={() => setShowForm(true)}><Plus className="h-4 w-4" /> Add first rate</button>} />
      ) : (
        <div className="panel overflow-hidden rounded-2xl"><div className="overflow-x-auto"><table className="w-full min-w-[820px] border-collapse">
          <thead><tr className="border-b border-app panel2"><th className="th">Supplier</th><th className="th">Item</th><th className="th num">Agreed rate</th><th className="th num">GST %</th><th className="th">Valid from</th><th className="th">Valid to</th></tr></thead>
          <tbody>{rates.map((r) => (
            <tr key={r.id} className="border-b border-app row-hover"><td className="td">{r.supplierName || "—"}</td><td className="td font-medium">{r.itemName}</td><td className="td num font-semibold tabular-nums">{formatINR2(r.agreedRate)}</td><td className="td num tabular-nums">{r.gstRate ?? "—"}</td><td className="td">{formatDate(r.validFrom)}</td><td className="td">{formatDate(r.validTo)}</td></tr>
          ))}</tbody>
        </table></div></div>
      )}
    </div>
  );
}
