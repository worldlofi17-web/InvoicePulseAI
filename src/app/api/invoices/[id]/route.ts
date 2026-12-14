import { lineAmount } from "@/lib/totals";
import { db } from "@/db";
import { invoices, invoiceLines, findings } from "@/db/schema";
import { eq, and, isNull } from "drizzle-orm";
import { z } from "zod";
import { withAuth, ok, fail } from "@/lib/api";
import { logActivity } from "@/lib/auth";
import { runAuditForOrg } from "@/lib/audit-db";
import { isUuid } from "@/lib/utils";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return withAuth(async ({ org }) => {
    const { id } = await params;
    if (!isUuid(id)) return fail("Invoice not found in your organisation.", 404);
    const rows = await db.select().from(invoices).where(and(eq(invoices.id, id), eq(invoices.orgId, org.id), isNull(invoices.deletedAt))).limit(1);
    if (!rows[0]) return fail("Invoice not found in your organisation.", 404);
    const lines = await db.select().from(invoiceLines).where(eq(invoiceLines.invoiceId, id));
    return ok({ invoice: rows[0], lines });
  });
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return withAuth(async ({ org, user }) => {
    const { id } = await params;
    if (!isUuid(id)) return fail("Invoice not found in your organisation.", 404);
    const body = z.object({
      supplierName: z.string().min(1).optional(), supplierGstin: z.string().nullable().optional(), invoiceNumber: z.string().min(1).optional(),
      invoiceDate: z.string().nullable().optional(), poNumber: z.string().nullable().optional(), taxType: z.string().nullable().optional(),
      subtotal: z.coerce.number().optional(), taxTotal: z.coerce.number().optional(), grandTotal: z.coerce.number().optional(),
      status: z.string().optional(), version: z.coerce.number().optional(),
      lines: z.array(z.object({ id: z.string().uuid().optional(), description: z.string().min(1), qty: z.coerce.number().min(0), unit: z.string().default("pcs"), rate: z.coerce.number().min(0), taxRate: z.coerce.number().min(0).max(100).default(18), amount: z.coerce.number().optional() })).optional(),
    }).parse(await req.json());
    const rows = await db.select().from(invoices).where(and(eq(invoices.id, id), eq(invoices.orgId, org.id), isNull(invoices.deletedAt))).limit(1);
    if (!rows[0]) return fail("Invoice not found in your organisation.", 404);
    if (body.version != null && body.version !== rows[0].version) return fail("This invoice was changed by someone else moments ago. Reload the page to see the latest version — your edits were not saved over theirs.", 409);
    const { lines, version, ...rest } = body;
    const patch: any = { ...rest, version: rows[0].version + 1, updatedAt: new Date() };
    for (const k of ["subtotal", "taxTotal", "grandTotal"]) if (patch[k] != null) patch[k] = String(patch[k]);
    const saved = await db.transaction(async tx => {
      const changed = await tx.update(invoices).set(patch).where(and(eq(invoices.id, id), eq(invoices.orgId, org.id), isNull(invoices.deletedAt), eq(invoices.version, rows[0].version))).returning({ id: invoices.id });
      if (!changed.length) return false;
      if (lines) {
        await tx.delete(invoiceLines).where(eq(invoiceLines.invoiceId, id));
        if (lines.length) await tx.insert(invoiceLines).values(lines.map(l => ({
          invoiceId: id, description: l.description, qty: String(l.qty), unit: l.unit,
          rate: String(l.rate), taxRate: String(l.taxRate), amount: String(l.amount ?? lineAmount(l))
        })));
      }
      return true;
    });
    if (!saved) return fail("Invoice changed. Reload before saving.", 409);
    await logActivity(org.id, user.id, user.name, "invoice.updated", "invoice", id);
    try { await runAuditForOrg(org.id, user.id); } catch { return ok({ ok: true, auditFailed: true }); }
    return ok({ ok: true, version: patch.version });
  });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return withAuth(async ({ org, user }) => {
    const { id } = await params;
    if (!isUuid(id)) return fail("Invoice not found in your organisation.", 404);
    const rows = await db.select().from(invoices).where(and(eq(invoices.id, id), eq(invoices.orgId, org.id))).limit(1);
    if (!rows[0]) return fail("Invoice not found in your organisation.", 404);
    await db.update(invoices).set({ deletedAt: new Date() }).where(eq(invoices.id, id));
    await logActivity(org.id, user.id, user.name, "invoice.deleted_soft", "invoice", id);
    return ok({ ok: true });
  });
}
