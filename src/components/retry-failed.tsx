"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { toast } from "./ui";
export function RetryFailedButton({ failedIds }: { failedIds: string[] }) {
  const router = useRouter(); const [busy, setBusy] = useState(false);
  if (!failedIds.length) return null;
  return <button className="btn-primary" disabled={busy} onClick={async () => {
    setBusy(true);
    for (const id of failedIds) { try { await fetch("/api/upload", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ documentId: id }) }); } catch {} }
    toast("Retry attempted for failed documents. Check Invoices for updated status."); setBusy(false); router.refresh();
  }}><RefreshCw className={`h-4 w-4 ${busy ? "animate-spin" : ""}`} /> Retry failed jobs</button>;
}
