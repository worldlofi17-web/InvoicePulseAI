"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Logo, toast } from "@/components/ui";
import { modes, profiles } from "@/lib/workspaces";

export default function SignupPage() {
  const router = useRouter();
  const [f, setF] = useState({ name: "", email: "", password: "", company: "", workspace: "simple" });
  const [error, setError] = useState(""); const [loading, setLoading] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError(""); setLoading(true);
    try {
      const res = await fetch("/api/auth/signup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(f) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Couldn't create your workspace. Please try again.");
      toast("Pilot workspace created — welcome"); router.replace(f.workspace === "simple" ? "/invoices" : "/dashboard"); router.refresh();
    } catch (err: any) { setError(err.message); } finally { setLoading(false); }
  }
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  return (
    <div className="min-h-screen app-bg grid place-items-center px-4 py-10">
      <div className="w-full max-w-xl">
        <div className="mb-8 flex justify-center"><Link href="/"><Logo /></Link></div>
        <div className="panel rounded-2xl p-5 sm:p-7">
          <h1 className="text-2xl font-bold tracking-tight">Create your workspace</h1>
          <p className="mt-1 text-sm muted">100 invoices free · No card required · Set up in a minute</p>
          {error && <div role="alert" className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-600 dark:text-red-300">{error}</div>}
          <form onSubmit={submit} className="mt-6 space-y-4">
            <fieldset>
              <legend className="font-semibold">How will you use InvoicePulse?</legend>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">{modes.map(mode =>
                <label key={mode} className={"cursor-pointer rounded-xl border p-3 "+(mode===f.workspace ? "border-brand-500 bg-brand-500/5" : "border-app")}>
                  <input type="radio" name="workspace" className="mr-2 accent-brand-500" value={mode} checked={f.workspace===mode} onChange={()=>setF({...f,workspace:mode})}/>
                  <strong className="text-sm">{profiles[mode].name}</strong>
                  <span className="mt-1 block text-xs muted">{profiles[mode].hint}</span>
                </label>)}</div>
              <p className="mt-2 text-xs muted">This choice is fixed for your organisation. Sign in with your email to return here.</p>
            </fieldset>
            <div><label className="mb-1.5 block text-sm font-medium" htmlFor="name">Your name</label><input id="name" required className="input-app" value={f.name} onChange={set("name")} placeholder="Aarav Mehta" autoComplete="name" /></div>
            <div><label className="mb-1.5 block text-sm font-medium" htmlFor="email">Work email</label><input id="email" type="email" required className="input-app" value={f.email} onChange={set("email")} placeholder="you@company.in" autoComplete="email" /></div>
            <div><label className="mb-1.5 block text-sm font-medium" htmlFor="company">Company</label><input id="company" required className="input-app" value={f.company} onChange={set("company")} placeholder="Sunrise Hospitality Group" /></div>

            <div><label className="mb-1.5 block text-sm font-medium" htmlFor="password">Create password</label><input id="password" type="password" required minLength={8} className="input-app" value={f.password} onChange={set("password")} placeholder="At least 8 characters" autoComplete="new-password" /></div>
            <button className="btn-primary w-full justify-center !py-3" disabled={loading}>{loading ? "Creating workspace…" : "Create workspace"}</button>
          </form>

          <p className="mt-5 text-center text-sm muted">Already have an account? <Link href="/login" className="font-semibold text-brand-500 hover:underline">Sign in</Link></p>
        </div>
      </div>
    </div>
  );
}
