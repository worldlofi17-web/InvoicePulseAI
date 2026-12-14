import { ZodError } from "zod";
import { NextResponse } from "next/server";
import { requireAuth } from "./auth";

export function ok(data: unknown, status = 200) { return NextResponse.json(data, { status }); }
export function fail(msg: string, status = 400) { return NextResponse.json({ error: msg }, { status }); }
export async function withAuth(fn: (ctx: Awaited<ReturnType<typeof requireAuth>>) => Promise<Response>) {
  try { const ctx = await requireAuth(); return await fn(ctx); }
  catch (e: any) {
    if (e instanceof ZodError) {
      const issue = e.issues[0];
      return fail([issue.path.join("."), issue.message].filter(Boolean).join(" - "), 400);
    }
    if (e?.message === "UNAUTHORIZED" || e?.message === "NO_ORG") return fail("Please sign in again — your session has expired.", 401);
    console.error("[api]", e);
    return fail("Something went wrong on our side. Your data is safe — please try again.", 500);
  }
}
export const friendlyErr = (e: unknown) => e instanceof Error ? e.message : "Something went wrong. Please try again.";
