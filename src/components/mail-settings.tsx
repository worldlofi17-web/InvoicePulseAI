"use client";
import { useEffect, useState } from "react";
import { Mail, Send, CheckCircle2, AlertCircle, BellRing } from "lucide-react";
import { toast, apiFetch } from "@/components/ui";

type S = { smtpHost: string; smtpPort: number; smtpUser: string; smtpPass: string; smtpSecure: boolean; fromName: string; fromEmail: string; hasPass?: boolean };

const empty: S = { smtpHost: "", smtpPort: 587, smtpUser: "", smtpPass: "", smtpSecure: false, fromName: "", fromEmail: "" };

export default function MailSettings() {
  const [s, setS] = useState<S>(empty);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [testTo, setTestTo] = useState("");
  const [send, setSend] = useState({ to: "", subject: "Payment reminder - pending invoice", message: "Hello,\n\nThis is a friendly reminder that your invoice payment is due. Please pay the outstanding amount.\n\nThank you." });

  useEffect(() => { (async () => {
    try { const d = await apiFetch("/api/mail/settings"); if (d.settings) setS({ ...empty, ...d.settings, smtpPort: d.settings.smtpPort || 587 }); } catch {} finally { setLoading(false); }
    try {
      const sp = new URLSearchParams(window.location.search);
      const mailto = sp.get("mailto"); const name = sp.get("name");
      if (mailto) setSend((p) => ({ ...p, to: mailto, subject: `Payment reminder - ${name || "pending invoice"}`, message: `Hello ${name || ""},\n\nThis is a friendly reminder that your invoice payment is due. Please pay the outstanding amount. If you have already paid, thank you.\n\nThank you.` }));
    } catch {}
  })(); }, []);

  async function save() {
    setBusy("save");
    try { await apiFetch("/api/mail/settings", { method: "POST", body: JSON.stringify(s) }); toast("SMTP settings save ho gayi."); }
    catch (e: any) { toast(e.message, false); } finally { setBusy(null); }
  }
  async function testMail() {
    if (!testTo) return toast("Test ke liye email daalein.", false);
    setBusy("test");
    try { await apiFetch("/api/mail/test", { method: "POST", body: JSON.stringify({ to: testTo }) }); toast("Test email sent."); }
    catch (e: any) { toast(e.message, false); } finally { setBusy(null); }
  }
  async function sendNow() {
    if (!send.to) return toast("Client ka email daalein.", false);
    setBusy("send");
    try { await apiFetch("/api/mail/send", { method: "POST", body: JSON.stringify(send) }); toast("Mail send ho gaya."); setSend((p) => ({ ...p, to: "" })); }
    catch (e: any) { toast(e.message, false); } finally { setBusy(null); }
  }
  function applyTemplate(kind: "reminder" | "followup") {
    if (kind === "reminder") setSend((p) => ({ ...p, subject: "Payment reminder - pending invoice", message: "Hello,\n\nThis is a friendly reminder that your invoice payment is due. Please pay the outstanding amount. If you have already paid, thank you.\n\nThank you." }));
    else setSend((p) => ({ ...p, subject: "Follow up - invoice/payment update", message: "Hello,\n\nWe are following up on your invoice. Please let us know the payment status.\n\nThank you." }));
  }

  if (loading) return <div className="panel rounded-2xl p-6 text-sm muted">Mail settings load ho rahi hain…</div>;

  return (
    <div className="space-y-4">
      <section className="panel rounded-2xl p-5" aria-label="SMTP settings">
        <h2 className="flex items-center gap-2 font-semibold"><Mail className="h-4 w-4 text-brand-500" /> Email setup</h2>
        <p className="mt-1 text-sm muted">Enter the SMTP settings for your email provider to send messages from your own account.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div><label className="mb-1 block text-xs font-medium muted">SMTP Host</label><input className="input-app" placeholder="smtp.gmail.com" value={s.smtpHost} onChange={(e) => setS({ ...s, smtpHost: e.target.value })} /></div>
          <div><label className="mb-1 block text-xs font-medium muted">SMTP Port</label><input className="input-app" type="number" value={s.smtpPort} onChange={(e) => setS({ ...s, smtpPort: Number(e.target.value) })} /></div>
          <div className="flex items-end gap-2 pb-2"><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={s.smtpSecure} onChange={(e) => setS({ ...s, smtpSecure: e.target.checked })} /> Secure (SSL 465)</label><span className="text-xs muted">587 ke liye off rakhein</span></div>
          <div><label className="mb-1 block text-xs font-medium muted">SMTP Username / Email</label><input className="input-app" placeholder="you@company.com" value={s.smtpUser} onChange={(e) => setS({ ...s, smtpUser: e.target.value })} /></div>
          <div><label className="mb-1 block text-xs font-medium muted">SMTP Password / App Password</label><input className="input-app" type="password" placeholder={s.hasPass ? "******** (saved)" : "App password"} value={s.smtpPass} onChange={(e) => setS({ ...s, smtpPass: e.target.value })} /></div>
          <div><label className="mb-1 block text-xs font-medium muted">From Name</label><input className="input-app" placeholder="Your business name" value={s.fromName} onChange={(e) => setS({ ...s, fromName: e.target.value })} /></div>
          <div><label className="mb-1 block text-xs font-medium muted">From Email</label><input className="input-app" placeholder="you@company.com" value={s.fromEmail} onChange={(e) => setS({ ...s, fromEmail: e.target.value })} /></div>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button className="btn-primary" onClick={save} disabled={busy==="save"}>{busy==="save" ? "Saving…" : "Save SMTP settings"}</button>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <input className="input-app !w-56" placeholder="Test email address" value={testTo} onChange={(e) => setTestTo(e.target.value)} />
            <button className="btn-ghost" onClick={testMail} disabled={busy==="test"}><CheckCircle2 className="h-4 w-4" /> {busy==="test" ? "Testing…" : "Send test"}</button>
          </div>
        </div>
        <p className="mt-3 text-xs muted flex items-start gap-1.5"><AlertCircle className="h-3.5 w-3.5 mt-0.5 shrink-0" /> For Gmail, turn on 2-Step Verification in your Google Account security settings, then create an app password. Use port 587 and turn off the Secure option.</p>
      </section>

      <section className="panel rounded-2xl p-5" aria-label="Send mail">
        <h2 className="flex items-center gap-2 font-semibold"><BellRing className="h-4 w-4 text-brand-500" /> Send an email or payment reminder</h2>
        <p className="mt-1 text-sm muted">Write your own message or choose a payment reminder template.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button className="btn-ghost !py-1.5 !text-xs" onClick={() => applyTemplate("reminder")}>Payment reminder template</button>
          <button className="btn-ghost !py-1.5 !text-xs" onClick={() => applyTemplate("followup")}>Follow-up template</button>
        </div>
        <div className="mt-3 grid gap-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div><label className="mb-1 block text-xs font-medium muted">To (client/supplier email)</label><input className="input-app" placeholder="client@example.com" value={send.to} onChange={(e) => setSend({ ...send, to: e.target.value })} /></div>
            <div><label className="mb-1 block text-xs font-medium muted">Subject</label><input className="input-app" value={send.subject} onChange={(e) => setSend({ ...send, subject: e.target.value })} /></div>
          </div>
          <div><label className="mb-1 block text-xs font-medium muted">Message</label><textarea className="input-app min-h-[140px]" value={send.message} onChange={(e) => setSend({ ...send, message: e.target.value })} /></div>
          <div><button className="btn-primary" onClick={sendNow} disabled={busy==="send"}><Send className="h-4 w-4" /> {busy==="send" ? "Sending…" : "Send mail"}</button></div>
        </div>
      </section>
    </div>
  );
}
