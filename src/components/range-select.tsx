"use client";
import { useRouter } from "next/navigation";
export function RangeSelect({ value, basePath }: { value: string; basePath: string }) {
  const router = useRouter();
  return (
    <select aria-label="Date range" className="input-app !w-auto" value={value} onChange={(e) => router.push(basePath + "?range=" + e.target.value)}>
      <option value="all">All time</option><option value="30d">Last 30 days</option><option value="90d">Last 90 days</option><option value="6m">Last 6 months</option>
    </select>
  );
}
