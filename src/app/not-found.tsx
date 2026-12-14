import Link from "next/link";
import { Logo } from "@/components/ui";
export default function NotFound() {
  return (
    <div className="grid min-h-screen place-items-center app-bg px-4">
      <div className="text-center max-w-md">
        <div className="flex justify-center mb-6"><Logo /></div>
        <p className="text-5xl font-bold text-brand-500">404</p>
        <h1 className="mt-3 text-2xl font-bold">This page isn’t here</h1>
        <p className="mt-2 muted text-sm">The link may be old, or the invoice/finding may have been removed by your team.</p>
        <div className="mt-6"><Link href="/dashboard" className="btn-primary">Go to dashboard</Link></div>
      </div>
    </div>
  );
}
