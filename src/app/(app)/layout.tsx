import { allowed, profiles, modeOf } from "@/lib/workspaces";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LayoutDashboard, ReceiptText, ShieldAlert, Truck, FileCheck2, BarChart3, Settings, Search, LifeBuoy, Activity,  } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/db";
import { invoices } from "@/db/schema";
import { eq, isNull, and, count } from "drizzle-orm";
import { Logo } from "@/components/ui";
import { LogoutButton, MobileNav, NavLink } from "@/components/app-chrome";
import { PilotUsageProvider, PilotUsage } from "@/components/pilot-usage";

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/invoices", label: "Invoices", icon: ReceiptText },
  { href: "/findings", label: "Findings", icon: ShieldAlert },
  { href: "/suppliers", label: "Suppliers", icon: Truck },
  { href: "/contracts", label: "Contracts", icon: FileCheck2 },
  { href: "/reports", label: "Reports", icon: BarChart3 },
  { href: "/tracker", label: "Payment tracker", icon: Activity },
  { href: "/settings", label: "Settings", icon: Settings },
];

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const cur = await getCurrentUser();
  if (!cur) redirect("/login?next=" + encodeURIComponent("/dashboard"));
  const { org, role } = cur;
  if (!org) redirect("/login");
  const [{ value: invCount }] = await db.select({ value: count() }).from(invoices).where(and(eq(invoices.orgId, org.id), isNull(invoices.deletedAt)));

  const chrome = (
    <div className="min-h-screen app-bg lg:grid lg:grid-cols-[260px_1fr]">
      <aside className="workspace-menu no-print sticky top-0 hidden h-screen flex-col lg:flex" aria-label="Sidebar">
        <div className="border-b border-app p-5"><Logo /></div>
        <div className="px-4 pt-4">
          <div className="flex w-full items-center justify-between rounded-xl panel2 border border-app px-3 py-2.5 text-left">
            <span className="min-w-0"><span className="block truncate text-sm font-semibold">{org.name}</span><span className="block text-xs muted">{profiles[modeOf(org.workspace)].name} · {org.currency}</span></span>
          </div>
        </div>
        <nav className="flex-1 space-y-1 p-4" aria-label="Primary">
          {NAV.filter(n=>allowed(org.workspace,n.href)).map((n) => (
            <NavLink key={n.href} href={n.href} className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium muted transition hover:bg-[var(--panel2)] hover:text-[var(--text)]">
              <n.icon className="h-[18px] w-[18px]" /> {org.workspace==="simple" && n.href==="/findings" ? "Invoice errors" : n.label}
            </NavLink>
          ))}
          {org.workspace!=="simple" && <div className="pt-3"><p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-widest muted">Operations</p>
            <NavLink href="/system" className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium muted hover:bg-[var(--panel2)] hover:text-[var(--text)]"><Activity className="h-[18px] w-[18px]" /> System status</NavLink>
          </div>}
        </nav>
        <div className="p-4">
          <PilotUsage limit={org.pilotLimit} />
          <div className="mt-4 flex items-center gap-3 px-1">
            <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-500/15 text-sm font-bold text-brand-500" aria-hidden>{cur.user.name.split(" ").map((x) => x[0]).slice(0, 2).join("")}</div>
            <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{cur.user.name}</p><p className="truncate text-xs capitalize muted">{role} · {cur.user.email}</p></div>
          </div>
          <LogoutButton />
        </div>
      </aside>

      <div className="min-w-0">
        <header className="no-print sticky top-0 z-40 border-b border-app bg-white">
          <div className="flex items-center gap-3 px-4 py-3 sm:px-6">
            <div className="lg:hidden"><MobileNav mode={org.workspace} userName={cur.user.name} orgName={org.name} /></div>
            <div className="lg:hidden"><Logo compact /></div>
            <form action="/findings" method="GET" className="mx-auto hidden w-full max-w-md items-center md:flex" role="search">
              <div className="relative w-full">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 muted" />
                <input name="q" placeholder="Search findings, suppliers, invoice numbers…" className="input-app !pl-9" aria-label="Search findings" />
              </div>
            </form>
            <div className="ml-auto flex items-center gap-2 md:ml-0">
              <Link href="/invoices" className="btn-primary hidden sm:inline-flex">Invoices</Link>
              <span className="hidden xl:inline-flex items-center gap-1.5 text-xs muted"><LifeBuoy className="h-3.5 w-3.5" /> Support: pilot@zeram.online</span>
            </div>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8">{children}</main>
        <footer className="no-print border-t border-app px-6 py-5 text-center text-xs muted">InvoicePulse AI by ZERAM · Evidence-first invoice auditing · Data stays within your organisation</footer>
      </div>
    </div>
  );

  return <PilotUsageProvider key={org.id} serverCount={invCount}>{chrome}</PilotUsageProvider>;
}
