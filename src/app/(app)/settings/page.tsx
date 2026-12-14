"use client";
import { useCallback, useEffect, useState } from "react";
import { Building2, Users, SlidersHorizontal, Activity, AlertCircle, Cloud } from "lucide-react";
import { formatDate } from "@/lib/utils";
import { Badge, SkeletonRows, toast, apiFetch } from "@/components/ui";
import MailSettings from "@/components/mail-settings";

export default function SettingsPage() {
  const [data, setData] = useState<any>(null); const [loading, setLoading] = useState(true); const [error, setError] = useState("");
  const [orgForm, setOrgForm] = useState({ name: "", gstin: "", email: "", phone: "", city: "", industry: "" });
  const [ruleEdits, setRuleEdits] = useState<Record<string, { enabled: boolean; tolerancePercent: string; thresholdAmount: string }>>({});
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const d = await apiFetch("/api/settings"); setData(d);
      setOrgForm({ name: d.org.name || "", gstin: d.org.gstin || "", email: d.org.email || "", phone: d.org.phone || "", city: d.org.city || "", industry: d.org.industry || "" });
      const edits: any = {}; d.rules.forEach((r: any) => { edits[r.ruleKey] = { enabled: r.enabled, tolerancePercent: String(r.tolerancePercent), thresholdAmount: String(r.thresholdAmount) }; }); setRuleEdits(edits);
    } catch (e: any) { setError(e.message); } finally { setLoading(false); }
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional fetch on mount/filter change; load() sets skeleton state
  useEffect(() => { load(); }, [load]);

  async function saveOrg(e: React.FormEvent) {
    e.preventDefault(); setBusy(true);
    try { await apiFetch("/api/settings", { method: "PATCH", body: JSON.stringify(orgForm) }); toast("Organisation profile saved."); load(); }
    catch (e: any) { toast(e.message, false); } finally { setBusy(false); }
  }
  async function saveRules() {
    setBusy(true);
    try {
      const rules = Object.entries(ruleEdits).map(([ruleKey, v]) => ({ ruleKey, enabled: v.enabled, tolerancePercent: Number(v.tolerancePercent), thresholdAmount: Number(v.thresholdAmount) }));
      await apiFetch("/api/settings", { method: "PATCH", body: JSON.stringify({ rules }) });
      toast("Rules saved — audit re-run with new tolerances."); load();
    } catch (e: any) { toast(e.message, false); } finally { setBusy(false); }
  }

  if (loading) return <div className="panel rounded-2xl"><SkeletonRows rows={6} /></div>;
  if (error || !data) return <div className="panel rounded-2xl px-6 py-14 text-center"><AlertCircle className="mx-auto h-8 w-8 text-red-500" /><p className="mt-2 font-semibold">Couldn’t load settings</p><p className="text-sm muted">{error}</p><button className="btn-primary mt-4" onClick={load}>Retry</button></div>;

  if (data?.org.workspace === "simple") return <div className="space-y-5"><h1 className="text-2xl font-bold">Email settings</h1><MailSettings /></div>;
  return (
    <div className="space-y-6">
      <div><h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Settings</h1><p className="mt-1 text-sm muted">Organisation, team, audit rules aur email/SMTP setup — sab ek jagah.</p></div>

      <section className="panel rounded-2xl p-5" aria-label="Organisation profile">
        <h2 className="flex items-center gap-2 font-semibold"><Building2 className="h-4 w-4 text-brand-500" /> Organisation profile</h2>
        <form onSubmit={saveOrg} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {([["name", "Organisation name"], ["gstin", "Organisation GSTIN"], ["email", "AP email"], ["phone", "Phone"], ["city", "City"], ["industry", "Industry"]] as const).map(([k, label]) => (
            <div key={k}><label htmlFor={"org-" + k} className="mb-1 block text-xs font-medium muted">{label}</label><input id={"org-" + k} className="input-app" value={(orgForm as any)[k]} onChange={(e) => setOrgForm({ ...orgForm, [k]: e.target.value })} /></div>
          ))}
          <div className="flex items-end"><button className="btn-primary" disabled={busy}>Save profile</button></div>
        </form>
        <div className="mt-4 flex flex-wrap gap-2"><Badge tone="teal">{data.org.plan}</Badge><Badge>Pilot limit: {data.org.pilotLimit} invoices</Badge><Badge>Currency: {data.org.currency}</Badge></div>
      </section>

      <section className="panel rounded-2xl p-5" aria-label="Team members">
        <h2 className="flex items-center gap-2 font-semibold"><Users className="h-4 w-4 text-brand-500" /> Team members & roles</h2>
        <p className="mt-1 text-sm muted">Roles: owner (full), admin (settings + audit), reviewer (findings), viewer (read-only). Invite teammates by signing up with the same organisation slug from ZERAM onboarding — every record is isolated per organisation.</p>
        <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[480px] border-collapse"><thead><tr className="border-b border-app panel2"><th className="th">Member</th><th className="th">Email</th><th className="th">Role</th></tr></thead>
          <tbody>{data.members.map((m: any) => <tr key={m.user.id} className="border-b border-app"><td className="td font-medium">{m.user.name}</td><td className="td muted">{m.user.email}</td><td className="td"><Badge tone="teal">{m.role}</Badge></td></tr>)}</tbody></table></div>
      </section>

      <section className="panel rounded-2xl p-5" aria-label="Audit rules">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="flex items-center gap-2 font-semibold"><SlidersHorizontal className="h-4 w-4 text-brand-500" /> Audit rules</h2><p className="mt-1 text-sm muted">Enable/disable each check, set rate tolerance % and minimum impact threshold (₹). Saving re-runs the audit.</p></div>
          <button className="btn-primary" disabled={busy} onClick={saveRules}>Save rules & re-audit</button>
        </div>
        <div className="mt-4 space-y-2">
          {data.rules.map((r: any) => {
            const e = ruleEdits[r.ruleKey]; if (!e) return null;
            return (
              <div key={r.id} className="grid items-center gap-3 rounded-xl panel2 border border-app px-4 py-3 md:grid-cols-[1fr_auto_auto_auto]">
                <div><p className="text-sm font-medium">{r.label}</p><p className="text-xs muted">{r.description}</p></div>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" aria-label={`Enable ${r.label}`} checked={e.enabled} onChange={(ev) => setRuleEdits({ ...ruleEdits, [r.ruleKey]: { ...e, enabled: ev.target.checked } })} className="h-4 w-4 accent-brand-500" /> Enabled</label>
                <label className="flex items-center gap-2 text-sm muted">Tolerance %<input aria-label={`Tolerance for ${r.label}`} type="number" min="0" step="any" className="input-app !w-24" value={e.tolerancePercent} onChange={(ev) => setRuleEdits({ ...ruleEdits, [r.ruleKey]: { ...e, tolerancePercent: ev.target.value } })} /></label>
                <label className="flex items-center gap-2 text-sm muted">Min impact ₹<input aria-label={`Threshold for ${r.label}`} type="number" min="0" step="any" className="input-app !w-28" value={e.thresholdAmount} onChange={(ev) => setRuleEdits({ ...ruleEdits, [r.ruleKey]: { ...e, thresholdAmount: ev.target.value } })} /></label>
              </div>
            );
          })}
        </div>
      </section>

      <MailSettings />

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="panel rounded-2xl p-5" aria-label="API and storage status">
          <h2 className="flex items-center gap-2 font-semibold"><Cloud className="h-4 w-4 text-brand-500" /> System status</h2>
          <dl className="mt-4 space-y-3 text-sm">
            <div className="flex justify-between gap-4"><dt className="muted">Database</dt><dd className="text-right">MySQL connected (local) — DECIMAL money</dd></div>
            <div className="flex justify-between gap-4"><dt className="muted">Invoice reading</dt><dd className="text-right">Upload an invoice, then review and confirm the draft details.</dd></div>
            <div className="flex justify-between gap-4"><dt className="muted">File storage</dt><dd className="text-right">Local disk (dev) / S3 in production</dd></div>
            <div className="flex justify-between gap-4"><dt className="muted">Email</dt><dd className="text-right">Your SMTP settings above</dd></div>
          </dl>
          <a href="/api/health" target="_blank" rel="noreferrer" className="mt-4 inline-block text-sm font-semibold text-brand-500 hover:underline">View /api/health →</a>
        </section>
        <section className="panel rounded-2xl p-5" aria-label="Recent activity">
          <h2 className="flex items-center gap-2 font-semibold"><Activity className="h-4 w-4 text-brand-500" /> Recent activity</h2>
          {data.activity.length === 0 ? <p className="mt-3 text-sm muted">No activity yet. Sign-ins, sent emails, and settings changes will appear here.</p> : (
            <ul className="mt-3 space-y-2.5">
              {data.activity.slice(0, 12).map((a: any) => (
                <li key={a.id} className="flex justify-between gap-3 text-sm"><span><span className="font-medium">{a.userName || "System"}</span> <span className="muted">{a.action}</span></span><span className="shrink-0 text-xs muted">{formatDate(a.createdAt?.slice?.(0, 10) || a.createdAt)}</span></li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
