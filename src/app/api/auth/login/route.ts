import { db } from "@/db";
import { users } from "@/db/schema";
import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { createSession, rateLimited } from "@/lib/auth";
import { fail, ok } from "@/lib/api";

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for") || "local";
  if (rateLimited("login:" + ip, 10, 60000)) return fail("Too many sign-in attempts. Please wait a minute and try again.", 429);
  const body = z.object({ email: z.string().email(), password: z.string().min(1) }).parse(await req.json().catch(() => ({})));
  const rows = await db.select().from(users).where(eq(users.email, body.email.toLowerCase().trim())).limit(1);
  const user = rows[0];
  if (!user || !(await bcrypt.compare(body.password, user.passwordHash))) return fail("Email or password doesn't match. Please check and try again.", 401);
  await createSession(user.id);
  return ok({ user: { id: user.id, name: user.name, email: user.email } });
}
