"use client";
import { useCallback, useEffect, useState } from "react";
import { Plus, Search, AlertCircle } from "lucide-react";
import Link from "next/link";
import { formatINR } from "@/lib/utils";
import { EmptyState, SkeletonRows, toast, apiFetch, Badge } from "@/components/ui";

type Supplier = any;
export default function SuppliersPage() {
  const [items, setItems] = useState<Supplier[]>([]); const [loading, setLoading] = useState(true); const [error, setError] = useState("");
  const [q, setQ] = useState(""); const [showForm, setShowForm] = useState(false);
  const [f, setF] = useState({ name: "", gstin: "", email: "", contactPerson: "", phone: "", category: "", city: "" });
  const [editing, setEditing] = useState<Supplier | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try { const d = await apiFetch("/api/suppliers"); setItems(d.items); } catch (e: any) { setError(e.message); } finally { setLoading(false); }
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional fetch on mount/filter change; load() sets skeleton state
  useEffect(() => { load(); }, [load]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    try {
      if (editing) { await apiFetch("/api/suppliers", { method: "PATCH", body: JSON.stringify({ id: editing.id, ...f }) }); toast("Supplier updated."); }
      else { await apiFetch("/api/suppliers", { method: "POST", body: JSON.stringify(f) }); toast("Supplier added."); }
      setShowForm(false); setEditing(null); setF({ name: "", gstin: "", email: "", contactPerson: "", phone: "", category: "", city: "" }); load();
    } catch (e: any) { toast(e.message, false); }
  }
  const filtered = items.filter((s) => !q || s.name.toLowerCase().includes(q.toLowerCase()) || (s.category || "").toLowerCase().includes(q.toLowerCase()));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Suppliers</h1><p className="mt-1 text-sm muted">{items.length} suppliers · Open leakage per supplier helps you prioritise conversations.</p></div>
        <button className="btn-primary" onClick={() => { setShowForm(!showForm); setEditing(null); }}><Plus className="h-4 w-4" /> Add supplier</button>
      </div>

      {showForm && (
        <form onSubmit={submit} className="panel grid gap-3 rounded-2xl p-5 sm:grid-cols-2 lg:grid-cols-4" aria-label="Supplier form">
          <h2 className="font-semibold sm:col-span-2 lg:col-span-4">{editing ? "Edit supplier" : "Add supplier"}</h2>
          {([["name", "Supplier name *"], ["gstin", "GSTIN"], ["email", "Email"], ["contactPerson", "Contact person"], ["phone", "Phone"], ["category", "Category"], ["city", "City"]] as const).map(([k, label]) => (
            <div key={k}><label htmlFor={"sup-" + k} className="mb-1 block text-xs font-medium muted">{label}</label><input id={"sup-" + k} required={label.includes("*")} type={k === "email" ? "email" : "text"} className="input-app" value={(f as any)[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></div>
          ))}
          <div className="flex items-end gap-2"><button className="btn-primary">{editing ? "Save changes" : "Add supplier"}</button><button type="button" className="btn-ghost" onClick={() => setShowForm(false)}>Cancel</button></div>
        </form>
      )}

      <div className="relative max-w-sm"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 muted" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search suppliers or categories…" className="input-app !pl-9" aria-label="Search suppliers" /></div>

      {loading ? <div className="panel rounded-2xl"><SkeletonRows /></div> : error ? (
        <div className="panel rounded-2xl px-6 py-14 text-center"><AlertCircle className="mx-auto h-8 w-8 text-red-500" /><p className="mt-2 font-semibold">Couldn’t load suppliers</p><p className="text-sm muted">{error}</p><button className="btn-primary mt-4" onClick={load}>Retry</button></div>
      ) : filtered.length === 0 ? (
        <EmptyState title="No suppliers yet" body="Add your suppliers with GSTINs, then link contracts and POs. InvoicePulse can also create suppliers automatically from CSV imports." action={<button className="btn-primary" onClick={() => setShowForm(true)}><Plus className="h-4 w-4" /> Add first supplier</button>} />
      ) : (
        <div className="panel overflow-hidden rounded-2xl"><div className="overflow-x-auto"><table className="w-full min-w-[860px] border-collapse">
          <thead><tr className="border-b border-app panel2"><th className="th">Supplier</th><th className="th">GSTIN</th><th className="th">Category</th><th className="th">Contact</th><th className="th num">Open leakage (₹)</th><th className="th num">Open findings</th><th className="th">Actions</th></tr></thead>
          <tbody>{filtered.map((s) => (
            <tr key={s.id} className="border-b border-app row-hover">
              <td className="td"><span className="font-medium">{s.name}</span><div className="text-xs muted">{s.city || ""}</div></td>
              <td className="td font-mono text-xs">{s.gstin || "—"}</td>
              <td className="td">{s.category ? <Badge>{s.category}</Badge> : "—"}</td>
              <td className="td">{s.contactPerson || "—"}<div className="text-xs muted">{s.email || ""} {s.phone || ""}</div></td>
              <td className="td num font-semibold tabular-nums">{formatINR(s.openImpact || 0)}</td>
              <td className="td num tabular-nums">{s.openCount}</td>
              <td className="td whitespace-nowrap"><Link href={`/findings?supplier=${encodeURIComponent(s.name)}`} className="font-semibold text-brand-500 hover:underline">Findings</Link>{" · "}<button className="font-semibold muted hover:underline" onClick={() => { setEditing(s); setF({ name: s.name, gstin: s.gstin || "", email: s.email || "", contactPerson: s.contactPerson || "", phone: s.phone || "", category: s.category || "", city: s.city || "" }); setShowForm(true); }}>Edit</button></td>
            </tr>
          ))}</tbody>
        </table></div></div>
      )}
    </div>
  );
}
