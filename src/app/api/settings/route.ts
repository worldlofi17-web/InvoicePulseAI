import { db } from "@/db";
import { organizations, rules, memberships, users, activityLog } from "@/db/schema";
import { eq, and, desc } from "drizzle-orm";
import { z } from "zod";
import { withAuth, ok, fail } from "@/lib/api";
import { logActivity, ensureDefaultRules } from "@/lib/auth";
import { runAuditForOrg } from "@/lib/audit-db";

export async function GET() {
  return withAuth(async ({ org }) => {
    if (org.workspace==="simple") return ok({org,rules:[],members:[],activity:[]});
    const [ruleRows, members, activity] = await Promise.all([
      ensureDefaultRules(org.id).then(() => db.select().from(rules).where(eq(rules.orgId, org.id)).orderBy(rules.ruleKey)),
      db.select({ role: memberships.role, user: { id: users.id, name: users.name, email: users.email } })
        .from(memberships).innerJoin(users, eq(memberships.userId, users.id)).where(eq(memberships.orgId, org.id)),
      db.select().from(activityLog).where(eq(activityLog.orgId, org.id)).orderBy(desc(activityLog.createdAt)).limit(30),
    ]);
    return ok({ org, rules: ruleRows, members, activity });
  });
}
export async function PATCH(req: Request) {
  return withAuth(async ({ org, user, role }) => {
    if (org.workspace==="simple") return fail("Use email settings for this workspace.",403);
    if (!["owner", "admin"].includes(role)) return fail("Only owners and admins can change settings.", 403);
    const b = z.object({
      name: z.string().min(1).optional(), gstin: z.string().nullable().optional(), email: z.string().nullable().optional(), phone: z.string().nullable().optional(), city: z.string().nullable().optional(), industry: z.string().nullable().optional(),
      rules: z.array(z.object({ ruleKey: z.string(), enabled: z.boolean().optional(), tolerancePercent: z.coerce.number().min(0).max(100).optional(), thresholdAmount: z.coerce.number().min(0).optional() })).optional(),
    }).parse(await req.json());
    const { rules: ruleUpdates, ...orgPatch } = b;
    if (Object.keys(orgPatch).length) await db.update(organizations).set({ ...orgPatch, updatedAt: new Date() }).where(eq(organizations.id, org.id));
    if (ruleUpdates) {
      for (const r of ruleUpdates) {
        const patch: any = { updatedAt: new Date() };
        if (r.enabled != null) patch.enabled = r.enabled;
        if (r.tolerancePercent != null) patch.tolerancePercent = String(r.tolerancePercent);
        if (r.thresholdAmount != null) patch.thresholdAmount = String(r.thresholdAmount);
        await db.update(rules).set(patch).where(and(eq(rules.orgId, org.id), eq(rules.ruleKey, r.ruleKey)));
      }
    }
    await logActivity(org.id, user.id, user.name, "settings.updated", "organization", org.id);
    if (ruleUpdates) { try { await runAuditForOrg(org.id, user.id); } catch {} }
    return ok({ ok: true });
  });
}
