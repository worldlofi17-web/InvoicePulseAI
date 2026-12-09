"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, X, PiggyBank, MessageSquare, Mail, Copy } from "lucide-react";
import { toast, apiFetch } from "./ui";
import { formatINR } from "@/lib/utils";

export function FindingActions({ finding }: { finding: { id: string; version: number; status: string; amountImpact: number; title: string; supplierName: string | null; invoiceNumber?: string } }) {
  const router = useRouter();
  const [reason, setReason] = useState(""); const [comment, setComment] = useState(""); const [recovered, setRecovered] = useState(String(finding.amountImpact));
  const [busy, setBusy] = useState(false); const [err, setErr] = useState("");

  async function act(action: string, extra: Record<string, unknown> = {}) {
    setBusy(true); setErr("");
    try {
      await apiFetch(`/api/findings/${finding.id}`, { method: "PATCH", body: JSON.stringify({ action, version: finding.version, ...extra }) });
      toast(action === "recover" ? "Marked as recovered — the Leak Report updates now." : action === "dismiss" ? "Finding dismissed with your reason recorded." : action === "confirm" ? "Finding confirmed." : "Comment added.");
      router.refresh();
    } catch (e: any) { setErr(e.message); toast(e.message, false); } finally { setBusy(false); }
  }
  function draftEmail() {
    const body = `Subject: Invoice ${finding.invoiceNumber || ""} — request for clarification on ${finding.title}

Dear ${finding.supplierName || "Supplier Team"},

We hope you are well. While reviewing invoice ${finding.invoiceNumber || ""}, we noticed a difference we would like to clarify before payment:

${finding.title} — amount involved: ${formatINR(finding.amountImpact)}.

Our records (purchase order / agreed contract rates) show a different value, and the supporting calculation is available in our audit trail. Could you please confirm the correct rate/quantity or issue a revised invoice / credit note for the difference?

We value our partnership and want to resolve this quickly and fairly. Happy to share the detailed workings on request.

Warm regards,
Accounts Payable Team
(InvoicePulse AI by ZERAM)`;
    navigator.clipboard?.writeText(body).then(() => toast("Draft dispute email copied to clipboard.")).catch(() => toast("Copy blocked by browser — select the draft in the box below.", false));
    return body;
  }
  const [draft, setDraft] = useState("");

  return (
    <section className="panel rounded-2xl p-5" aria-label="Finding actions">
      <h2 className="font-semibold">Review actions</h2>
      <p className="mt-1 text-sm muted">Version-checked: if a teammate updates this finding first, you’ll be asked to reload instead of overwriting them.</p>
      {err && <div role="alert" className="mt-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-sm text-red-600 dark:text-red-300">{err}</div>}
      <div className="mt-4 flex flex-wrap gap-2">
        <button className="btn-primary" disabled={busy} onClick={() => act("confirm")}><Check className="h-4 w-4" /> Confirm finding</button>
        <button className="btn-ghost" disabled={busy} onClick={() => act("reopen")}><X className="h-4 w-4" /> Reopen</button>
      </div>
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="dismiss-reason" className="mb-1 block text-sm font-medium">Dismiss with reason</label>
          <input id="dismiss-reason" className="input-app" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Approved rate revision attached" />
          <button className="btn-ghost mt-2" disabled={busy || !reason.trim()} onClick={() => act("dismiss", { reason })}><X className="h-4 w-4" /> Dismiss</button>
        </div>
        <div>
          <label htmlFor="recovered-amt" className="mb-1 block text-sm font-medium">Mark recovered (₹)</label>
          <input id="recovered-amt" type="number" min="0" step="any" className="input-app" value={recovered} onChange={(e) => setRecovered(e.target.value)} />
          <button className="btn-ghost mt-2" disabled={busy} onClick={() => act("recover", { recoveredAmount: Number(recovered) })}><PiggyBank className="h-4 w-4" /> Mark recovered</button>
        </div>
      </div>
      <div className="mt-5">
        <label htmlFor="finding-comment" className="mb-1 block text-sm font-medium">Add comment</label>
        <div className="flex gap-2"><input id="finding-comment" className="input-app flex-1" value={comment} onChange={(e) => setComment(e.target.value)} placeholder="What did the supplier say? What should happen next?" /><button className="btn-primary" disabled={busy || !comment.trim()} onClick={async () => { await act("comment", { comment }); setComment(""); }}><MessageSquare className="h-4 w-4" /> Post</button></div>
      </div>
      <div className="mt-5 border-t border-app pt-4">
        <button className="btn-ghost" onClick={() => setDraft(draftEmail())}><Mail className="h-4 w-4" /> Draft email to supplier</button>
        {draft && (
          <div className="mt-3">
            <textarea readOnly value={draft} rows={12} className="input-app text-sm" aria-label="Draft dispute email" />
            <button className="btn-ghost mt-2" onClick={() => { navigator.clipboard?.writeText(draft); toast("Copied to clipboard."); }}><Copy className="h-4 w-4" /> Copy draft</button>
          </div>
        )}
      </div>
    </section>
  );
}
