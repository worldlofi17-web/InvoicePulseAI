import { randomUUID } from "crypto";
import { db } from "@/db";
import { contractRates, contracts, suppliers } from "@/db/schema";
import { eq, desc } from "drizzle-orm";
import { z } from "zod";
import { withAuth, ok } from "@/lib/api";
import { logActivity } from "@/lib/auth";
import { runAuditForOrg } from "@/lib/audit-db";

export async function GET() {
  return withAuth(async ({ org }) => {
    if (org.workspace === "simple") return Response.json({error:"Unavailable in Simple invoicing."},{status:403});
    const rates = await db.select({ rate: contractRates, supplierName: suppliers.name }).from(contractRates).leftJoin(suppliers, eq(contractRates.supplierId, suppliers.id)).where(eq(contractRates.orgId, org.id)).orderBy(contractRates.itemName);
    const contractRows = await db.select().from(contracts).where(eq(contracts.orgId, org.id)).orderBy(desc(contracts.createdAt));
    return ok({ rates: rates.map((r) => ({ ...r.rate, supplierName: r.supplierName })), contracts: contractRows });
  });
}
export async function POST(req: Request) {
  return withAuth(async ({ org, user }) => {
    if (org.workspace === "simple") return Response.json({error:"Unavailable in Simple invoicing."},{status:403});
    const b = z.object({ supplierId: z.string().uuid(), itemName: z.string().min(1), agreedRate: z.coerce.number().min(0), gstRate: z.coerce.number().min(0).optional().nullable(), validFrom: z.string().optional().nullable(), validTo: z.string().optional().nullable() }).parse(await req.json());
    const sup = (await db.select().from(suppliers).where(eq(suppliers.id, b.supplierId)).limit(1))[0];
    if (!sup || sup.orgId !== org.id) return ok({ error: "Supplier not found in your organisation." }, 404);
    const rowId = randomUUID();
  await db.insert(contractRates).values({ id: rowId, ...({ orgId: org.id, supplierId: b.supplierId, itemName: b.itemName, agreedRate: String(b.agreedRate), gstRate: b.gstRate != null ? String(b.gstRate) : null, validFrom: b.validFrom || null, validTo: b.validTo || null }) });
  const row = (await db.select().from(contractRates).where(eq(contractRates.id, rowId)).limit(1))[0];
    await logActivity(org.id, user.id, user.name, "contract_rate.created", "contract_rate", row.id);
    try { await runAuditForOrg(org.id, user.id); } catch {}
    return ok(row, 201);
  });
}
