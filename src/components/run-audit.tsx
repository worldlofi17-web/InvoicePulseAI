"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { toast } from "./ui";
export function RunAuditButton() {
  const router = useRouter(); const [busy, setBusy] = useState(false);
  return (
    <button disabled={busy} onClick={async () => {
      setBusy(true);
      try {
        const res = await fetch("/api/audit/run", { method: "POST" }); const d = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(d.error || "Audit run failed. Please try again.");
        toast(`Audit complete — ${d.findingsCreated} finding(s) across ${d.invoicesAudited} invoices.`); router.refresh();
      } catch (e: any) { toast(e.message, false); } finally { setBusy(false); }
    }} className="btn-primary"><RefreshCw className={`h-4 w-4 ${busy ? "animate-spin" : ""}`} /> {busy ? "Auditing…" : "Re-run audit"}</button>
  );
}
