import { randomUUID } from "crypto";
import { db } from "@/db";
import { suppliers, findings } from "@/db/schema";
import { eq, and, isNull, desc } from "drizzle-orm";
import { z } from "zod";
import { withAuth, ok, fail } from "@/lib/api";
import { logActivity } from "@/lib/auth";

export async function GET() {
  return withAuth(async ({ org }) => {
    if (org.workspace === "simple") return Response.json({error:"Unavailable in Simple invoicing."},{status:403});
    const rows = await db.select().from(suppliers).where(and(eq(suppliers.orgId, org.id), isNull(suppliers.deletedAt))).orderBy(suppliers.name);
    const withImpact = await Promise.all(rows.map(async (s) => {
      const f = await db.select().from(findings).where(and(eq(findings.orgId, org.id), eq(findings.supplierId, s.id)));
      const openImpact = f.filter((x) => x.status === "open" || x.status === "confirmed").reduce((sum, x) => sum + Number(x.amountImpact), 0);
      return { ...s, openImpact, openCount: f.filter((x) => x.status === "open").length };
    }));
    return ok({ items: withImpact });
  });
}
export async function POST(req: Request) {
  return withAuth(async ({ org, user }) => {
    if (org.workspace === "simple") return Response.json({error:"Unavailable in Simple invoicing."},{status:403});
    const b = z.object({ name: z.string().min(1), gstin: z.string().optional().nullable(), email: z.string().email().optional().nullable().or(z.literal("")), contactPerson: z.string().optional().nullable(), phone: z.string().optional().nullable(), category: z.string().optional().nullable(), city: z.string().optional().nullable(), notes: z.string().optional().nullable() }).parse(await req.json());
    const rowId = randomUUID();
  await db.insert(suppliers).values({ id: rowId, ...({ orgId: org.id, name: b.name, gstin: b.gstin || null, email: b.email || null, contactPerson: b.contactPerson || null, phone: b.phone || null, category: b.category || null, city: b.city || null, notes: b.notes || null }) });
  const row = (await db.select().from(suppliers).where(eq(suppliers.id, rowId)).limit(1))[0];
    await logActivity(org.id, user.id, user.name, "supplier.created", "supplier", row.id);
    return ok(row, 201);
  });
}
export async function PATCH(req: Request) {
  return withAuth(async ({ org, user }) => {
    if (org.workspace === "simple") return Response.json({error:"Unavailable in Simple invoicing."},{status:403});
    const b = z.object({ id: z.string().uuid(), name: z.string().min(1).optional(), gstin: z.string().nullable().optional(), email: z.string().nullable().optional(), contactPerson: z.string().nullable().optional(), phone: z.string().nullable().optional(), category: z.string().nullable().optional(), city: z.string().nullable().optional(), notes: z.string().nullable().optional() }).parse(await req.json());
    const { id, ...rest } = b;
    const rows = await db.select().from(suppliers).where(and(eq(suppliers.id, id), eq(suppliers.orgId, org.id), isNull(suppliers.deletedAt))).limit(1);
    if (!rows[0]) return fail("Supplier not found in your organisation.", 404);
    await db.update(suppliers).set({ ...rest, updatedAt: new Date() }).where(eq(suppliers.id, id));
    await logActivity(org.id, user.id, user.name, "supplier.updated", "supplier", id);
    return ok({ ok: true });
  });
}
