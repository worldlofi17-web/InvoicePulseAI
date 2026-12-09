"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Save, Plus, Trash2 } from "lucide-react";
import { toast, apiFetch } from "./ui";
import { cx } from "@/lib/utils";

export function InvoiceEditor({ invoice, lines: initLines, confidence }: { invoice: any; lines: any[]; confidence: Record<string, number> }) {
  const router = useRouter();
  const [f, setF] = useState({
    supplierName: invoice.supplierName || "", supplierGstin: invoice.supplierGstin || "", invoiceNumber: invoice.invoiceNumber || "",
    invoiceDate: invoice.invoiceDate || "", poNumber: invoice.poNumber || "", subtotal: String(invoice.subtotal), taxTotal: String(invoice.taxTotal), grandTotal: String(invoice.grandTotal),
  });
  const [lines, setLines] = useState(initLines.map((l) => ({ description: l.description, qty: String(l.qty), unit: l.unit, rate: String(l.rate), taxRate: String(l.taxRate), amount: String(l.amount) })));
  const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  const lowField = (k: string) => (confidence[k] ?? 100) < 80;
  const fieldCls = (k: string) => cx("input-app", lowField(k) && "!border-amber-500 bg-amber-500/5");

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr(""); setBusy(true);
    try {
      await apiFetch(`/api/invoices/${invoice.id}`, { method: "PATCH", body: JSON.stringify({ ...f, invoiceDate: f.invoiceDate || null, poNumber: f.poNumber || null, supplierGstin: f.supplierGstin || null, subtotal: Number(f.subtotal), taxTotal: Number(f.taxTotal), grandTotal: Number(f.grandTotal), lines: lines.map((l) => ({ ...l, qty: Number(l.qty), rate: Number(l.rate), taxRate: Number(l.taxRate), amount: Number(l.amount) || Number(l.qty) * Number(l.rate) })), version: invoice.version }) });
      toast("Invoice corrected and re-audited."); router.refresh();
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }
  return (
    <form onSubmit={submit} className="panel rounded-2xl p-5" aria-label="Correct extracted invoice fields">
      <h2 className="font-semibold">Correct extracted fields</h2>
      <p className="mt-1 text-sm muted">Amber fields had low extraction confidence. Saving re-runs the deterministic audit — findings update immediately.</p>
      {err && <div role="alert" className="mt-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-sm text-red-600 dark:text-red-300">{err}</div>}
      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {([["supplierName", "Supplier name"], ["supplierGstin", "Supplier GSTIN"], ["invoiceNumber", "Invoice number"], ["invoiceDate", "Invoice date"], ["poNumber", "PO number"]] as const).map(([k, label]) => (
          <div key={k}>
            <label htmlFor={`ef-${k}`} className="mb-1 flex justify-between text-xs font-medium muted"><span>{label}</span>{confidence[k] != null && <span className={confidence[k] < 80 ? "font-bold text-amber-500" : "text-teal-500"}>{confidence[k]}% confidence</span>}</label>
            <input id={`ef-${k}`} type={k === "invoiceDate" ? "date" : "text"} className={fieldCls(k)} value={(f as any)[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
          </div>
        ))}
        {([["subtotal", "Subtotal ₹"], ["taxTotal", "Tax total ₹"], ["grandTotal", "Grand total ₹"]] as const).map(([k, label]) => (
          <div key={k}><label htmlFor={`ef-${k}`} className="mb-1 flex justify-between text-xs font-medium muted"><span>{label}</span>{confidence[k] != null && <span>{confidence[k]}%</span>}</label><input id={`ef-${k}`} type="number" step="any" className={fieldCls(k)} value={(f as any)[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></div>
        ))}
      </div>
      <h3 className="mt-6 text-sm font-semibold">Line items</h3>
      <div className="mt-2 space-y-2 overflow-x-auto">
        {lines.map((l, i) => (
          <div key={i} className="grid min-w-[640px] gap-2 sm:grid-cols-[2fr_80px_80px_110px_90px_120px_auto]">
            <input aria-label="Description" className="input-app" value={l.description} onChange={(e) => setLines(lines.map((x, j) => j === i ? { ...x, description: e.target.value } : x))} />
            <input aria-label="Quantity" type="number" step="any" className="input-app" value={l.qty} onChange={(e) => setLines(lines.map((x, j) => j === i ? { ...x, qty: e.target.value } : x))} />
            <input aria-label="Unit" className="input-app" value={l.unit} onChange={(e) => setLines(lines.map((x, j) => j === i ? { ...x, unit: e.target.value } : x))} />
            <input aria-label="Rate" type="number" step="any" className="input-app" value={l.rate} onChange={(e) => setLines(lines.map((x, j) => j === i ? { ...x, rate: e.target.value } : x))} />
            <input aria-label="GST percent" type="number" step="any" className="input-app" value={l.taxRate} onChange={(e) => setLines(lines.map((x, j) => j === i ? { ...x, taxRate: e.target.value } : x))} />
            <input aria-label="Amount" type="number" step="any" className="input-app" value={l.amount} onChange={(e) => setLines(lines.map((x, j) => j === i ? { ...x, amount: e.target.value } : x))} />
            <button type="button" className="btn-danger !px-2.5" aria-label="Remove line" onClick={() => setLines(lines.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></button>
          </div>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" className="btn-ghost" onClick={() => setLines([...lines, { description: "", qty: "1", unit: "pcs", rate: "0", taxRate: "18", amount: "0" }])}><Plus className="h-4 w-4" /> Add line</button>
        <button className="btn-primary" disabled={busy}><Save className="h-4 w-4" /> {busy ? "Saving & re-auditing…" : "Save changes & re-audit"}</button>
      </div>
    </form>
  );
}
