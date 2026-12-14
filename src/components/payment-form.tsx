"use client";
import {useState} from "react";
import {useRouter} from "next/navigation";
import {apiFetch,toast} from "./ui";
import {paymentStatus} from "@/lib/workspaces";
import type {invoices} from "@/db/schema";

export function PaymentForm({inv}:{inv:typeof invoices.$inferSelect}) {
  const router=useRouter();
  const [paid,setPaid]=useState(inv.paid);
  const [busy,setBusy]=useState(false);
  return <form className="panel rounded-2xl p-5 space-y-3" onSubmit={async e=>{
    e.preventDefault();
    const data=new FormData(e.currentTarget);
    setBusy(true);
    try {
      await apiFetch("/api/tracker",{method:"PATCH",body:JSON.stringify({
        id:inv.id,version:inv.version,paid,dueDate:data.get("due")||null,alertEmail:data.get("alert")||null
      })});
      toast("Payment tracking updated"); router.refresh();
    } catch(err) { toast(err instanceof Error ? err.message : "Could not save",false); }
    finally {setBusy(false);}
  }}>
    <h2 className="font-semibold">Payment tracker / {paymentStatus(inv)}</h2>
    {inv.sentAt && <p className="text-sm muted">Last emailed to {inv.recipient} on {new Date(inv.sentAt).toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata"})}</p>}
    <div className="grid gap-3 sm:grid-cols-3 text-sm">
      <label>Due date<input name="due" type="date" className="input-app mt-1" defaultValue={inv.dueDate||""}/></label>
      <label>Reminder email (optional)<input disabled={paid} name="alert" type="email" className="input-app mt-1" placeholder="accounts@example.com" defaultValue={inv.alertState==="sent"?"":inv.alertEmail||""}/></label>
      <label className="self-center"><input type="checkbox" checked={paid} onChange={e=>setPaid(e.target.checked)}/> Payment received</label>
    </div>
    <p className="text-xs muted">Reminder status / {inv.alertState || "Off"}. Save an email to send one reminder on the due date (IST), or soon if already due. Clear it or mark paid to cancel. Requires SMTP.</p>
    <button disabled={busy||inv.alertState==="sending"} className="btn-ghost">{busy?"Saving...":"Save tracking"}</button>
  </form>
}
