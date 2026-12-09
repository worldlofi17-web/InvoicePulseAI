"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Logo, toast } from "@/components/ui";
import { Check } from "lucide-react";

export default function SignupPage() {
  const router = useRouter();
  const [f, setF] = useState({ name: "", email: "", password: "", company: "", industry: "Restaurant chain" });
  const [error, setError] = useState(""); const [loading, setLoading] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError(""); setLoading(true);
    try {
      const res = await fetch("/api/auth/signup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(f) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Couldn't create your workspace. Please try again.");
      toast("Pilot workspace created — welcome"); router.push("/dashboard"); router.refresh();
    } catch (err: any) { setError(err.message); } finally { setLoading(false); }
  }
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  return (
    <div className="min-h-screen app-bg grid place-items-center px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-8 flex justify-center"><Link href="/"><Logo /></Link></div>
        <div className="panel rounded-3xl p-7 shadow-xl">
          <h1 className="text-2xl font-bold tracking-tight">Request a free pilot</h1>
          <p className="mt-1 text-sm muted">100 invoices free · No card required · Set up in a minute</p>
          {error && <div role="alert" className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-600 dark:text-red-300">{error}</div>}
          <form onSubmit={submit} className="mt-6 space-y-4">
            <div><label className="mb-1.5 block text-sm font-medium" htmlFor="name">Your name</label><input id="name" required className="input-app" value={f.name} onChange={set("name")} placeholder="Aarav Mehta" autoComplete="name" /></div>
            <div><label className="mb-1.5 block text-sm font-medium" htmlFor="email">Work email</label><input id="email" type="email" required className="input-app" value={f.email} onChange={set("email")} placeholder="you@company.in" autoComplete="email" /></div>
            <div><label className="mb-1.5 block text-sm font-medium" htmlFor="company">Company</label><input id="company" required className="input-app" value={f.company} onChange={set("company")} placeholder="Sunrise Hospitality Group" /></div>
            <div><label className="mb-1.5 block text-sm font-medium" htmlFor="industry">Industry</label>
              <select id="industry" className="input-app" value={f.industry} onChange={set("industry")}>{["Restaurant chain", "Retail", "Manufacturing", "Hospital", "Hotel", "Logistics", "Other"].map((x) => <option key={x}>{x}</option>)}</select></div>
            <div><label className="mb-1.5 block text-sm font-medium" htmlFor="password">Create password</label><input id="password" type="password" required minLength={8} className="input-app" value={f.password} onChange={set("password")} placeholder="At least 8 characters" autoComplete="new-password" /></div>
            <button className="btn-primary w-full justify-center !py-3" disabled={loading}>{loading ? "Creating workspace…" : "Start free pilot"}</button>
          </form>
          <ul className="mt-5 space-y-1.5 text-xs muted">
            {["Upload invoices, POs & contracts", "Get a Leak Report with evidence", "Downgrade or export anytime"].map((x) => <li key={x} className="flex gap-2"><Check className="h-3.5 w-3.5 text-teal-500" />{x}</li>)}
          </ul>
          <p className="mt-5 text-center text-sm muted">Already have an account? <Link href="/login" className="font-semibold text-teal-500 hover:underline">Sign in</Link></p>
        </div>
      </div>
    </div>
  );
}
