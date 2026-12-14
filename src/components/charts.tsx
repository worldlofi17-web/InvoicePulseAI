"use client";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, PieChart, Pie, Cell, Legend } from "recharts";
import { formatINR, lakhCrore } from "@/lib/utils";

const COLORS = ["#3869ce", "#f59e0b", "#ef4444", "#38bdf8", "#a78bfa", "#fb7185", "#34d399", "#fbbf24", "#94a3b8"];
export function MonthChart({ data }: { data: { month: string; amount: number }[] }) {
  if (!data.length) return <p className="py-10 text-center text-sm muted">No leakage in this period yet.</p>;
  return (
    <div className="h-64 w-full" role="img" aria-label="Bar chart of leakage by month">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,.18)" vertical={false} />
          <XAxis dataKey="month" tick={{ fontSize: 12, fill: "var(--muted)" }} axisLine={false} tickLine={false} />
          <YAxis tickFormatter={(v: number) => lakhCrore(v)} tick={{ fontSize: 12, fill: "var(--muted)" }} axisLine={false} tickLine={false} width={64} />
          <Tooltip formatter={(v: any) => [formatINR(Number(v)), "Leakage"]} contentStyle={{ background: "var(--panel)", border: "1px solid var(--border)", borderRadius: 12, color: "var(--text)" }} />
          <Bar dataKey="amount" fill="#3869ce" radius={[6, 6, 0, 0]} maxBarSize={44} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
export function TypeChart({ data }: { data: { name: string; amount: number; count: number }[] }) {
  if (!data.length) return <p className="py-10 text-center text-sm muted">No findings by type yet.</p>;
  return (
    <div className="h-64 w-full" role="img" aria-label="Leakage by finding type">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Tooltip formatter={(v: any, _n: any, p: any) => [formatINR(Number(v)), p?.payload?.name]} contentStyle={{ background: "var(--panel)", border: "1px solid var(--border)", borderRadius: 12, color: "var(--text)" }} />
          <Pie data={data} dataKey="amount" nameKey="name" innerRadius={52} outerRadius={88} paddingAngle={2}>
            {data.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
          </Pie>
          <Legend formatter={(v: string) => <span style={{ color: "var(--muted)", fontSize: 12 }}>{v}</span>} />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}
export function SupplierChart({ data }: { data: { name: string; amount: number }[] }) {
  if (!data.length) return <p className="py-10 text-center text-sm muted">No supplier leakage yet.</p>;
  return (
    <div className="h-64 w-full" role="img" aria-label="Top suppliers by leakage">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 12, left: 8, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,.18)" horizontal={false} />
          <XAxis type="number" tickFormatter={(v: number) => lakhCrore(v)} tick={{ fontSize: 12, fill: "var(--muted)" }} axisLine={false} tickLine={false} />
          <YAxis type="category" dataKey="shortName" tick={{ fontSize: 12, fill: "var(--muted)" }} axisLine={false} tickLine={false} width={110} />
          <Tooltip formatter={(v: any) => [formatINR(Number(v)), "Leakage"]} contentStyle={{ background: "var(--panel)", border: "1px solid var(--border)", borderRadius: 12, color: "var(--text)" }} />
          <Bar dataKey="amount" fill="#f59e0b" radius={[0, 6, 6, 0]} maxBarSize={26} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
