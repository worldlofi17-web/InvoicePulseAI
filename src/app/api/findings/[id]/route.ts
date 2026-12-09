import { db } from "@/db";
import { findings, invoices, invoiceLines, purchaseOrders, poLines, contractRates, suppliers, findingComments } from "@/db/schema";
import { eq, and, isNull } from "drizzle-orm";
import { z } from "zod";
import { withAuth, ok, fail } from "@/lib/api";
import { logActivity } from "@/lib/auth";
import { isUuid } from "@/lib/utils";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return withAuth(async ({ org }) => {
    const { id } = await params;
    if (!isUuid(id)) return fail("Finding not found in your organisation.", 404);
    const rows = await db.select().from(findings).where(and(eq(findings.id, id), eq(findings.orgId, org.id), isNull(findings.deletedAt))).limit(1);
    if (!rows[0]) return fail("Finding not found in your organisation.", 404);
    const f = rows[0];
    const inv = (await db.select().from(invoices).where(eq(invoices.id, f.invoiceId)).limit(1))[0];
    const lines = inv ? await db.select().from(invoiceLines).where(eq(invoiceLines.invoiceId, inv.id)) : [];
    let po: any = null, poLineRows: any[] = [];
    if (inv?.poNumber) {
      const por = (await db.select().from(purchaseOrders).where(and(eq(purchaseOrders.orgId, org.id), eq(purchaseOrders.poNumber, inv.poNumber))).limit(1))[0];
      if (por) { po = por; poLineRows = await db.select().from(poLines).where(eq(poLines.poId, por.id)); }
    }
    const rates = f.supplierId ? await db.select({ rate: contractRates, supplier: suppliers }).from(contractRates).leftJoin(suppliers, eq(contractRates.supplierId, suppliers.id)).where(and(eq(contractRates.orgId, org.id), eq(contractRates.supplierId, f.supplierId))) : [];
    const comments = await db.select().from(findingComments).where(eq(findingComments.findingId, id)).orderBy(findingComments.createdAt);
    return ok({ finding: { ...f, amountImpact: Number(f.amountImpact) }, invoice: inv, lines, po, poLines: poLineRows, contractRates: rates.map((r) => r.rate), comments });
  });
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return withAuth(async ({ org, user }) => {
    const { id } = await params;
    if (!isUuid(id)) return fail("Finding not found in your organisation.", 404);
    const body = z.object({
      action: z.enum(["confirm", "dismiss", "recover", "comment", "reopen"]).optional(),
      reason: z.string().optional(), comment: z.string().min(1).optional(), recoveredAmount: z.coerce.number().min(0).optional(), version: z.coerce.number().optional(),
    }).parse(await req.json());
    const rows = await db.select().from(findings).where(and(eq(findings.id, id), eq(findings.orgId, org.id), isNull(findings.deletedAt))).limit(1);
    if (!rows[0]) return fail("Finding not found in your organisation.", 404);
    if (body.version != null && body.version !== rows[0].version) return fail("This finding was updated by someone else. Reload to see the latest status — your change wasn’t applied over theirs.", 409);
    const patch: any = { version: rows[0].version + 1, updatedAt: new Date() };
    if (body.action === "confirm") patch.status = "confirmed";
    if (body.action === "dismiss") { patch.status = "dismissed"; patch.dismissReason = body.reason || body.comment || "Dismissed after review"; }
    if (body.action === "recover") { patch.status = "recovered"; patch.recoveredAmount = String(body.recoveredAmount ?? Number(rows[0].amountImpact)); }
    if (body.action === "reopen") patch.status = "open";
    if (Object.keys(patch).length > 1) await db.update(findings).set(patch).where(eq(findings.id, id));
    if (body.comment && (body.action === "comment" || body.action === "dismiss" || body.action === "confirm")) {
      await db.insert(findingComments).values({ findingId: id, userId: user.id, userName: user.name, body: body.comment });
    }
    if (body.action === "comment" && body.comment) {
      // comments table already inserted above? ensure single insert: the block above covers it
    }
    await logActivity(org.id, user.id, user.name, `finding.${body.action || "comment"}`, "finding", id, { reason: body.reason });
    return ok({ ok: true, version: patch.version, status: patch.status || rows[0].status });
  });
}
