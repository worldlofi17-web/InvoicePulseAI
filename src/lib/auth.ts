import { cache } from "react";
import { cookies } from "next/headers";
import { createHash, randomBytes } from "crypto";
import { db } from "@/db";
import { sessions, users, memberships, organizations, activityLog, rules } from "@/db/schema";
import { eq, and, gt } from "drizzle-orm";

export const COOKIE = "ip_session";
export function hashToken(t: string) { return createHash("sha256").update(t).digest("hex"); }
export async function createSession(userId: string) {
  const token = randomBytes(32).toString("hex");
  const expires = new Date(Date.now() + 1000 * 60 * 60 * 24 * 7);
  await db.insert(sessions).values({ userId, tokenHash: hashToken(token), expiresAt: expires });
  const c = await cookies();
  c.set(COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", expires });
  return token;
}
export async function destroySession() {
  const c = await cookies(); const token = c.get(COOKIE)?.value;
  if (token) { try { await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token))); } catch {} }
  c.delete(COOKIE);
}
export const getCurrentUser = cache(async () => {
  const c = await cookies(); const token = c.get(COOKIE)?.value;
  if (!token) return null;
  const rows = await db.select({ user: users, org: organizations, role: memberships.role }).from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .leftJoin(memberships, eq(memberships.userId, users.id))
    .leftJoin(organizations, eq(organizations.id, memberships.orgId))
    .where(and(eq(sessions.tokenHash, hashToken(token)), gt(sessions.expiresAt, new Date()))).limit(1);
  return rows[0] || null;
});
export async function requireAuth() {
  const cur = await getCurrentUser();
  if (!cur) throw new Error("UNAUTHORIZED");
  if (!cur.org || !cur.role) throw new Error("NO_ORG");
  return { user: cur.user, org: cur.org, role: cur.role };
}
export async function logActivity(orgId: string, userId: string | null, userName: string | null, action: string, entity?: string | null, entityId?: string | null, details?: Record<string, unknown>) {
  try { await db.insert(activityLog).values({ orgId, userId, userName, action, entity: entity || null, entityId: entityId || null, details: details || {} }); } catch {}
}

// simple in-memory rate limiter (per server instance; documented)
const hits = new Map<string, number[]>();
export function rateLimited(key: string, limit = 30, windowMs = 60000): boolean {
  const now = Date.now(); const arr = (hits.get(key) || []).filter((t) => now - t < windowMs);
  arr.push(now); hits.set(key, arr);
  return arr.length > limit;
}
export async function ensureDefaultRules(orgId: string) {
  const defs: [string, string, number, number, string][] = [
    ["duplicate_exact", "Exact duplicate invoices", 0, 0, "Same supplier + invoice number + date."],
    ["duplicate_near", "Near-duplicate invoices", 0, 1000, "Same supplier & amount within 7 days or near-identical number."],
    ["rate_mismatch", "Rate mismatch vs contract", 2, 500, "Billed rate above contracted rate beyond tolerance."],
    ["quantity_mismatch", "Quantity mismatch vs PO", 0, 500, "Billed quantity exceeds PO / received quantity."],
    ["not_on_po", "Item not on PO", 0, 0, "Billed line does not appear on the referenced PO."],
    ["arithmetic", "Arithmetic errors", 1, 0, "Line sum, subtotal + tax vs grand total."],
    ["gst_error", "GST errors", 0, 0, "Wrong GST slab, invalid/missing GSTIN, CGST/SGST vs IGST."],
    ["contract_validity", "Outside contract validity", 0, 0, "Invoice date outside contracted rate window."],
    ["price_creep", "Price creep", 5, 1000, "Rate rising over time without a contract change."],
  ];
  await db.insert(rules).values(defs.map(([ruleKey, label, tolerance, threshold, description]) => ({
    orgId, ruleKey, label, tolerancePercent: String(tolerance), thresholdAmount: String(threshold), description,
  }))).onConflictDoNothing({ target: [rules.orgId, rules.ruleKey] });
}
