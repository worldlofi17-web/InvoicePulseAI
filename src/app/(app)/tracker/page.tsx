import {getCurrentUser} from "@/lib/auth";
import {redirect} from "next/navigation";
import {db} from "@/db";
import {invoices} from "@/db/schema";
import {and,eq,isNull,asc,desc} from "drizzle-orm";
import {paymentStatus} from "@/lib/workspaces";
import {formatINR2} from "@/lib/utils";
import Link from "next/link";

export default async function Tracker() {
  const cur=await getCurrentUser();
  if (!cur?.org) redirect("/login");
  const rows=await db.select().from(invoices).where(and(eq(invoices.orgId,cur.org.id),isNull(invoices.deletedAt)))
    .orderBy(asc(invoices.paid),asc(invoices.dueDate),desc(invoices.createdAt));
  return <div className="space-y-5">
    <h1 className="text-2xl font-bold">Payment tracker</h1>
    <p className="text-sm muted">Open an invoice to mark it paid, change the due date or schedule a reminder.</p>
    <div className="grid gap-3 sm:grid-cols-3">{["Unpaid","Overdue","Paid"].map(label=>
      <div key={label} className="panel rounded-xl p-4"><p className="muted text-sm">{label}</p>
      <strong className="text-xl">{rows.filter(r=>label==="Unpaid"?!r.paid:paymentStatus(r)===label).length}</strong></div>)}</div>
    <div className="panel rounded-xl overflow-x-auto"><table className="w-full text-left">
      <thead><tr>{["Invoice","Bill to / supplier","Total","Due date","Payment","PDF email","Reminder"].map(h=><th key={h} className="th">{h}</th>)}</tr></thead>
      <tbody>{rows.map(r=><tr key={r.id} className="border-t border-app">
        <td className="td"><Link className="font-semibold text-brand-500" href={"/invoices/"+r.id}>{r.invoiceNumber}</Link></td>
        {[r.buyer||r.supplierName,formatINR2(r.grandTotal),r.dueDate||"-",r.paid?"Paid":r.dueDate?paymentStatus(r)==="Sent"||paymentStatus(r)==="Unsent"?"Upcoming":paymentStatus(r):"Unpaid",r.sentAt?"Sent":"Unsent",r.alertState||"Off"].map((v,i)=><td className="td" key={i}>{v}</td>)}
      </tr>)}</tbody>
    </table>{!rows.length&&<Link className="btn-ghost m-4" href="/invoices">Create your first invoice</Link>}</div>
  </div>
}
