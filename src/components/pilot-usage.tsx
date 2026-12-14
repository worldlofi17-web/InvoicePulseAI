"use client";

import { createContext, useContext, useState, type ReactNode } from "react";

const PilotUsageContext = createContext<{ count: number; setCount: (count: number) => void } | null>(null);

export function PilotUsageProvider({ serverCount, children }: { serverCount: number; children: ReactNode }) {
  const [usage, setUsage] = useState({ serverCount, count: serverCount });
  if (usage.serverCount !== serverCount) {
    setUsage({ serverCount, count: serverCount });
  }
  return (
    <PilotUsageContext.Provider value={{ count: usage.count, setCount: (count) => setUsage({ serverCount, count }) }}>
      {children}
    </PilotUsageContext.Provider>
  );
}

export function usePilotUsage() {
  const usage = useContext(PilotUsageContext);
  if (!usage) throw new Error("Pilot usage requires PilotUsageProvider.");
  return usage;
}

export function PilotUsage({ limit }: { limit: number }) {
  const { count: invCount } = usePilotUsage();
  const pct = Math.min(100, Math.round((invCount / Math.max(1, limit)) * 100));
  return (
    <div className="rounded-2xl border border-brand-500/25 bg-brand-500/[0.06] p-4">
      <div className="flex justify-between text-xs font-semibold"><span>Free Pilot</span><span className="tabular-nums">{invCount} / {limit}</span></div>
      <div className="mt-2 h-2 overflow-hidden rounded-full panel2" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Pilot usage"><div className="h-full rounded-full bg-brand-500" style={{ width: pct + "%" }} /></div>
      <p className="mt-2 text-xs muted">{pct >= 90 ? "Pilot nearly full — contact ZERAM to upgrade before uploads pause." : `${limit - invCount} pilot invoices remaining.`}</p>
      <a href="mailto:pilot@zeram.online?subject=InvoicePulse%20pilot%20upgrade" className="mt-2 inline-block text-xs font-semibold text-brand-500 hover:underline">Contact ZERAM to upgrade →</a>
    </div>
  );
}
