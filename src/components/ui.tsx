"use client";
import { useEffect, useState, type ReactNode } from "react";
import { CheckCircle2, XCircle, Activity } from "lucide-react";
import { cx, severityTone } from "@/lib/utils";

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="grid h-9 w-9 place-items-center rounded-[10px] bg-teal-500 text-[#04211d] shadow-[0_0_0_1px_rgba(45,212,191,.35)]" aria-hidden>
        <Activity className="h-5 w-5" strokeWidth={2.5} />
      </div>
      {!compact && (
        <div className="leading-tight">
          <div className="text-[15px] font-bold tracking-tight">InvoicePulse <span className="text-teal-500">AI</span></div>
          <div className="text-[10px] font-medium uppercase tracking-[0.18em] muted">by ZERAM</div>
        </div>
      )}
    </div>
  );
}

export function Badge({ children, tone = "neutral", className }: { children: ReactNode; tone?: string; className?: string }) {
  const tones: Record<string, string> = {
    neutral: "panel2 muted border-app",
    teal: "bg-teal-500/10 text-teal-600 dark:text-teal-300 border-teal-500/25",
    red: "bg-red-500/10 text-red-600 dark:text-red-300 border-red-500/25",
    amber: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25",
    green: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25",
    sky: "bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/25",
  };
  return <span className={cx("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold", tones[tone] || tones.neutral, className)}>{children}</span>;
}

export function SeverityBadge({ severity }: { severity: string }) {
  return <span className={cx("inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold capitalize", severityTone(severity))}>{severity}</span>;
}

export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = { open: "amber", confirmed: "sky", dismissed: "neutral", recovered: "green", audited: "green", extracted: "teal", needs_review: "amber", failed: "red", skipped: "neutral", uploaded: "neutral", extracting: "sky", active: "green", received: "teal" };
  return <Badge tone={map[status] || "neutral"}>{status.replace(/_/g, " ")}</Badge>;
}

export function EmptyState({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <div className="panel rounded-2xl px-6 py-14 text-center">
      <div className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-full panel2 border border-app"><Activity className="h-5 w-5 muted" /></div>
      <h3 className="text-base font-semibold">{title}</h3>
      <p className="mx-auto mt-1 max-w-md text-sm muted">{body}</p>
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

export function SkeletonRows({ rows = 5 }: { rows?: number }) {
  return <div className="space-y-2 p-4" aria-label="Loading">{Array.from({ length: rows }).map((_, i) => <div key={i} className="h-12 animate-pulse rounded-lg panel2" />)}</div>;
}

export function toast(msg: string, ok = true) {
  window.dispatchEvent(new CustomEvent("ip-toast", { detail: { msg, ok } }));
}
export function Toaster() {
  const [items, setItems] = useState<{ id: number; msg: string; ok: boolean }[]>([]);
  useEffect(() => {
    const h = (e: Event) => {
      const d = (e as CustomEvent).detail; const id = Date.now() + Math.random();
      setItems((x) => [...x, { id, msg: d.msg, ok: d.ok !== false }]);
      setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), 4200);
    };
    window.addEventListener("ip-toast", h); return () => window.removeEventListener("ip-toast", h);
  }, []);
  return (
    <div className="fixed bottom-5 right-5 z-[100] space-y-2 no-print" aria-live="polite">
      {items.map((i) => (
        <div key={i.id} className="panel flex max-w-sm items-start gap-2.5 rounded-xl px-4 py-3 shadow-2xl">
          {i.ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-500" /> : <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />}
          <p className="text-sm">{i.msg}</p>
        </div>
      ))}
    </div>
  );
}

export async function apiFetch(url: string, opts?: RequestInit) {
  const res = await fetch(url, { credentials: "same-origin", ...opts, headers: { "Content-Type": "application/json", ...(opts?.headers || {}) } });
  let data: any = null;
  try { data = await res.json(); } catch {}
  if (res.status === 401) {
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- hard reset clears stale router cache on session expiry
    window.location.href = "/login?next=" + encodeURIComponent(window.location.pathname);
    throw new Error("Please sign in again — your session expired.");
  }
  if (!res.ok) throw new Error(data?.error || "Something went wrong. Please try again.");
  return data;
}
export function downloadCSV(filename: string, rows: Record<string, unknown>[]) {
  const headers = rows.length ? Object.keys(rows[0]) : [];
  const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const csv = [headers.join(","), ...rows.map((r) => headers.map((h) => esc(r[h])).join(","))].join("\n");
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); a.download = filename; a.click(); URL.revokeObjectURL(a.href);
}
