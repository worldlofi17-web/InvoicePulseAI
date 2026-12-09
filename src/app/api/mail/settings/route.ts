import { db } from "@/db";
import { mailSettings } from "@/db/schema";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { randomUUID } from "crypto";
import { withAuth, ok, fail } from "@/lib/api";
import { logActivity } from "@/lib/auth";

export async function GET() {
  return withAuth(async ({ org }) => {
    const row = (await db.select().from(mailSettings).where(eq(mailSettings.orgId, org.id)).limit(1))[0] || null;
    const safe = row ? { ...row, smtpPass: row.smtpPass ? "********" : "", hasPass: !!row.smtpPass } : null;
    return ok({ settings: safe });
  });
}

export async function POST(req: Request) {
  return withAuth(async ({ org, user, role }) => {
    if (!["owner","admin"].includes(role)) return fail("Only owners and admins can change mail settings.", 403);
    const b = z.object({
      smtpHost: z.string().trim().optional().nullable(),
      smtpPort: z.coerce.number().int().min(1).max(65535).optional(),
      smtpUser: z.string().trim().optional().nullable(),
      smtpPass: z.string().optional().nullable(),
      smtpSecure: z.boolean().optional(),
      fromName: z.string().trim().optional().nullable(),
      fromEmail: z.string().trim().email().optional().nullable().or(z.literal("")),
    }).parse(await req.json());

    const existing = (await db.select().from(mailSettings).where(eq(mailSettings.orgId, org.id)).limit(1))[0];
    const patch: any = { updatedAt: new Date() };
    if (b.smtpHost !== undefined) patch.smtpHost = b.smtpHost || null;
    if (b.smtpPort !== undefined) patch.smtpPort = b.smtpPort;
    if (b.smtpUser !== undefined) patch.smtpUser = b.smtpUser || null;
    if (b.smtpSecure !== undefined) patch.smtpSecure = b.smtpSecure;
    if (b.fromName !== undefined) patch.fromName = b.fromName || null;
    if (b.fromEmail !== undefined) patch.fromEmail = b.fromEmail || null;
    if (b.smtpPass !== undefined && b.smtpPass !== "********") patch.smtpPass = b.smtpPass || null;

    if (existing) {
      await db.update(mailSettings).set(patch).where(eq(mailSettings.orgId, org.id));
    } else {
      await db.insert(mailSettings).values({
        id: randomUUID(), orgId: org.id,
        smtpHost: b.smtpHost || null, smtpPort: b.smtpPort ?? 587, smtpUser: b.smtpUser || null,
        smtpPass: (b.smtpPass && b.smtpPass !== "********") ? b.smtpPass : null,
        smtpSecure: b.smtpSecure ?? false, fromName: b.fromName || null, fromEmail: b.fromEmail || null,
      });
    }
    await logActivity(org.id, user.id, user.name, "mail.settings_saved", "mail_settings", org.id);
    return ok({ ok: true });
  });
}
