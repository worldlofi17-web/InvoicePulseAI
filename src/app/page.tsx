import Link from "next/link";
import { ArrowRight, ShieldCheck, Search, FileText, IndianRupee, ReceiptText, Scale, BellRing } from "lucide-react";
import { Logo } from "@/components/ui";
import { formatINR } from "@/lib/utils";

const FEATURES = [
  { icon: Search, title: "Three-way match, evidence first", body: "Every flag shows the exact invoice, PO and contract values side by side — so your team can confirm, dispute or dismiss in seconds." },
  { icon: ReceiptText, title: "Eight leakage checks", body: "Exact & near duplicates, rate and quantity mismatches, items not on PO, arithmetic errors, GST errors, contract validity and price creep." },
  { icon: FileText, title: "Upload anything", body: "PDFs, scans, photos and CSV. Files that fail never block the batch — they're queued with a clear next step and a Retry button." },
  { icon: IndianRupee, title: "INR & GST aware", body: "Indian number formatting, lakh/crore views, GSTIN validation and CGST/SGST vs IGST checks built for Indian AP teams." },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen app-bg">
      <header className="border-b border-app">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4">
          <Logo />
          <nav className="flex items-center gap-2" aria-label="Main">
            <Link href="/login" className="btn-ghost hidden sm:inline-flex">Sign in</Link>
            <Link href="/signup" className="btn-primary">Request a free pilot <ArrowRight className="h-4 w-4" /></Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-5">
        <section className="grid items-center gap-12 py-16 lg:grid-cols-2 lg:py-24">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-app panel2 px-3 py-1 text-xs font-medium muted">
              <span className="h-1.5 w-1.5 rounded-full bg-brand-500" /> AuditPulse AI’s sibling · Second product from ZERAM
            </div>
            <h1 className="mt-6 text-[clamp(2.4rem,5vw,4rem)] font-bold leading-[1.05] tracking-tight">Find the invoices<br />that cost you money.</h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed muted">
              InvoicePulse AI audits supplier invoices against your purchase orders and contract rate cards, then shows every rupee of leakage — duplicates, overcharges and GST mistakes — with evidence you can act on.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/signup" className="btn-primary !px-6 !py-3 text-base">Request a free pilot <ArrowRight className="h-4 w-4" /></Link>
              <Link href="/login" className="btn-ghost !px-6 !py-3 text-base">Sign in</Link>
            </div>
            <div className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm muted">
              <span className="inline-flex items-center gap-1.5"><ShieldCheck className="h-4 w-4 text-brand-500" /> 100 invoices free</span>
              <span className="inline-flex items-center gap-1.5"><Scale className="h-4 w-4 text-brand-500" /> Evidence for every finding</span>
              <span className="inline-flex items-center gap-1.5"><BellRing className="h-4 w-4 text-brand-500" /> Send payment reminders from your own email account</span>
            </div>
          </div>

          <div className="panel rounded-3xl p-5 shadow-2xl" aria-label="Preview of leak report">
            <div className="flex items-center justify-between">
              <div><p className="text-xs font-semibold uppercase tracking-widest muted">Leak Report · Last 6 months</p><p className="mt-1 text-2xl font-bold tabular-nums">{formatINR(486240)}</p></div>
              <span className="rounded-full bg-red-500/10 border border-red-500/25 px-2.5 py-1 text-xs font-semibold text-red-500">1.8% of spend</span>
            </div>
            <div className="mt-5 space-y-3">
              {[
                ["Exact duplicate — FreshFarms FF-8841", "₹13,440", "high"],
                ["Rate mismatch — Cold Brew Concentrate", "₹17,100", "high"],
                ["Wrong GST on Paneer Fresh 1kg", "₹10,450", "medium"],
                ["Quantity over PO — Full Cream Milk", "₹3,100", "medium"],
              ].map(([t, a, s]) => (
                <div key={t} className="flex items-center justify-between rounded-xl panel2 border border-app px-4 py-3">
                  <div className="flex items-center gap-3"><span className={`h-2 w-2 rounded-full ${s === "high" ? "bg-red-500" : "bg-amber-500"}`} /><span className="text-sm font-medium">{t}</span></div>
                  <span className="text-sm font-semibold tabular-nums">{a}</span>
                </div>
              ))}
            </div>
            <div className="mt-5 grid grid-cols-3 gap-3 text-center">
              <div className="rounded-xl border border-app p-3"><p className="text-lg font-bold tabular-nums">34</p><p className="text-[11px] muted uppercase tracking-wide">Invoices audited</p></div>
              <div className="rounded-xl border border-app p-3"><p className="text-lg font-bold tabular-nums text-brand-500">{formatINR(52300)}</p><p className="text-[11px] muted uppercase tracking-wide">Recovered</p></div>
              <div className="rounded-xl border border-app p-3"><p className="text-lg font-bold tabular-nums">2</p><p className="text-[11px] muted uppercase tracking-wide">Duplicates blocked</p></div>
            </div>
            <p className="mt-4 text-xs muted">Illustrative figures. Your workspace starts empty — upload invoices or import a CSV to see your own report.</p>
          </div>
        </section>

        <section className="grid gap-4 pb-20 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((f) => (
            <article key={f.title} className="panel rounded-2xl p-6">
              <f.icon className="h-6 w-6 text-brand-500" />
              <h2 className="mt-4 font-semibold">{f.title}</h2>
              <p className="mt-2 text-sm leading-relaxed muted">{f.body}</p>
            </article>
          ))}
        </section>

        <section className="panel mb-20 rounded-3xl p-8 lg:p-12">
          <div className="grid gap-8 lg:grid-cols-[1.3fr_1fr]">
            <div>
              <h2 className="text-2xl font-bold tracking-tight lg:text-3xl">How the audit engine works</h2>
              <p className="mt-3 leading-relaxed muted">AI only reads the document and drafts explanations. Deterministic code makes every decision — the same invoice always produces the same finding, with the same evidence. That is the ZERAM evidence-first philosophy, shared with AuditPulse AI.</p>
            </div>
            <ol className="space-y-3 text-sm">
              {["Upload invoices, POs and rate cards", "AI extracts fields with confidence scores — you correct low-confidence values", "Rules check duplicates, rates, quantities, totals and GST", "Confirm, dispute or recover — every action is logged"].map((s, i) => (
                <li key={s} className="flex gap-3"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand-500/15 text-xs font-bold text-brand-500">{i + 1}</span><span>{s}</span></li>
              ))}
            </ol>
          </div>
        </section>
      </main>

      <footer className="border-t border-app">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-6 text-sm muted">
          <div className="flex items-center gap-2"><Logo compact /><span>InvoicePulse AI by ZERAM</span></div>
          <p>Built for finance & AP teams across India · zeram.online</p>
        </div>
      </footer>
    </div>
  );
}
