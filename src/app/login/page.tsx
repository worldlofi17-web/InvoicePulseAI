"use client";
import { useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Logo, toast } from "@/components/ui";

function Form() {
  const router = useRouter(); const sp = useSearchParams();
  const next = sp.get("next") || "/dashboard";
  const [email, setEmail] = useState(""); const [password, setPassword] = useState("");
  const [error, setError] = useState(""); const [loading, setLoading] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError(""); setLoading(true);
    try {
      const res = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Couldn't sign in. Please check your email and password.");
      toast("Welcome back"); router.replace(/^\/(dashboard|invoices|tracker|settings|findings|contracts|suppliers|reports|system)([/?]|$)/.test(next) ? next : "/dashboard"); router.refresh();
    } catch (err: any) { setError(err.message); } finally { setLoading(false); }
  }
  return (
    <div className="min-h-screen app-bg grid place-items-center px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-8 flex justify-center"><Link href="/"><Logo /></Link></div>
        <div className="panel rounded-3xl p-7 shadow-xl">
          <h1 className="text-2xl font-bold tracking-tight">Sign in</h1>
          <p className="mt-1 text-sm muted">InvoicePulse AI by ZERAM · Access your workspace</p>
          {error && <div role="alert" className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-600 dark:text-red-300">{error}</div>}
          <form onSubmit={submit} className="mt-6 space-y-4">
            <div><label htmlFor="email" className="mb-1.5 block text-sm font-medium">Work email</label><input id="email" type="email" required autoComplete="username" className="input-app" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.in" /></div>
            <div><label htmlFor="password" className="mb-1.5 block text-sm font-medium">Password</label><input id="password" type="password" required autoComplete="current-password" className="input-app" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" /></div>
            <button className="btn-primary w-full justify-center !py-3" disabled={loading}>{loading ? "Signing in…" : "Sign in"}</button>
          </form>
          <p className="mt-5 text-center text-sm muted">New to InvoicePulse? <Link href="/signup" className="font-semibold text-brand-500 hover:underline">Request a free pilot</Link></p>
        </div>
        <p className="mt-5 text-center text-xs muted">Protected by rate limiting · Sessions expire securely · InvoicePulse AI by ZERAM</p>
      </div>
    </div>
  );
}
export default function LoginPage() { return <Suspense fallback={<div className="grid min-h-screen place-items-center muted">Loading sign in…</div>}><Form /></Suspense>; }
