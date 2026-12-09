"use client";
import Link from "next/link";
import { Logo } from "@/components/ui";
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="grid min-h-screen place-items-center app-bg px-4">
      <div className="text-center max-w-md">
        <div className="flex justify-center mb-6"><Logo /></div>
        <h1 className="text-2xl font-bold">Something didn’t load</h1>
        <p className="mt-2 muted text-sm">Your work is safe. Please try again — if this keeps happening, contact support at ZERAM.</p>
        <div className="mt-6 flex gap-3 justify-center"><button onClick={reset} className="btn-primary">Try again</button><Link href="/dashboard" className="btn-ghost">Go to dashboard</Link></div>
      </div>
    </div>
  );
}
