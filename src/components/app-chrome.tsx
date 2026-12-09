"use client";
import { useRouter } from "next/navigation";
import { LogOut, Menu, X } from "lucide-react";
import { useState } from "react";
import Link from "next/link";
import { toast } from "./ui";

export function LogoutButton() {
  const router = useRouter();
  return <button onClick={async () => { await fetch("/api/auth/logout", { method: "POST" }); toast("Signed out"); router.push("/"); router.refresh(); }} className="btn-ghost mt-3 w-full justify-center" aria-label="Sign out"><LogOut className="h-4 w-4" /> Sign out</button>;
}
const LINKS = [["Dashboard", "/dashboard"], ["Invoices", "/invoices"], ["Findings", "/findings"], ["Suppliers", "/suppliers"], ["Contracts", "/contracts"], ["Reports", "/reports"], ["Settings", "/settings"], ["System status", "/system"]];
export function MobileNav({ userName, orgName }: { userName: string; orgName: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)} className="btn-ghost !p-2.5" aria-label="Open navigation"><Menu className="h-5 w-5" /></button>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
          <div className="absolute inset-0 bg-black/60" onClick={() => setOpen(false)} />
          <div className="panel absolute left-0 top-0 flex h-full w-72 flex-col p-5">
            <div className="flex items-center justify-between"><div><p className="font-bold">InvoicePulse AI</p><p className="text-xs muted">by ZERAM · {orgName}</p></div><button onClick={() => setOpen(false)} aria-label="Close navigation" className="btn-ghost !p-2"><X className="h-4 w-4" /></button></div>
            <nav className="mt-6 space-y-1">{LINKS.map(([l, h]) => <Link key={h} href={h} onClick={() => setOpen(false)} className="block rounded-xl px-3 py-2.5 text-sm font-medium panel2 border border-app">{l}</Link>)}</nav>
            <p className="mt-auto text-xs muted">Signed in as {userName}</p>
            <LogoutButton />
          </div>
        </div>
      )}
    </>
  );
}
