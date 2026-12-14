import { modes } from "@/lib/workspaces";
import { randomUUID } from "crypto";
import { db } from "@/db";
import { users, organizations, memberships } from "@/db/schema";
import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { createSession, ensureDefaultRules, rateLimited, logActivity } from "@/lib/auth";
import { fail, ok } from "@/lib/api";

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for") || "local";
  if (rateLimited("signup:" + ip, 5, 60000)) return fail("Too many signup attempts. Please wait a minute.", 429);
  const parsed = z.object({ name: z.string().min(2), email: z.string().email(), password: z.string().min(8), company: z.string().min(2), workspace: z.enum(modes).default("simple") }).safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return fail("Check your account details and workspace choice.");
  const body = parsed.data;
  const existing = await db.select().from(users).where(eq(users.email, body.email.toLowerCase().trim())).limit(1);
  if (existing.length) return fail("An account with this email already exists. Sign in instead.", 409);
  const hash = await bcrypt.hash(body.password, 12);
  const userId = randomUUID();
  const [user] = await db.insert(users).values({
    id: userId, name: body.name.trim(), email: body.email.toLowerCase().trim(), passwordHash: hash,
  }).returning({ id: users.id, name: users.name, email: users.email });
  const slug = body.company.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") + "-" + Math.random().toString(36).slice(2, 7);
  const orgId = randomUUID();
  const [org] = await db.insert(organizations).values({
    id: orgId, name: body.company.trim(), slug, workspace: body.workspace, email: user.email,
  }).returning();
  await db.insert(memberships).values({ orgId: org.id, userId: user.id, role: "owner" });
  await ensureDefaultRules(org.id);
  await logActivity(org.id, user.id, user.name, "organization.created", "organization", org.id);
  await createSession(user.id);
  return ok({ user: { id: user.id, name: user.name, email: user.email }, org }, 201);
}
