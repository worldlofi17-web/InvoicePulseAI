import { randomUUID } from "crypto";
import { db } from "@/db";
import { invoices, invoiceLines } from "@/db/schema";
import { eq, and, isNull, like, desc, count, or, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { withAuth, ok, fail } from "@/lib/api";
import { logActivity } from "@/lib/auth";
import { runAuditForOrg } from "@/lib/audit-db";
import { parseMoney } from "@/lib/utils";
import { findOrCreateSupplier, loadSuppliersByName } from "@/lib/supplier-match";

const lineSchema = z.object({ description: z.string().min(1), qty: z.coerce.number().min(0), unit: z.string().default("pcs"), rate: z.coerce.number().min(0), taxRate: z.coerce.number().min(0).max(100).default(18), amount: z.coerce.number().optional() });
const invSchema = z.object({
  supplierName: z.string().min(1), supplierGstin: z.string().optional().nullable(), invoiceNumber: z.string().min(1),
  invoiceDate: z.string().optional().nullable(), poNumber: z.string().optional().nullable(), taxType: z.string().optional().nullable(),
  subtotal: z.coerce.number().optional(), taxTotal: z.coerce.number().optional(), grandTotal: z.coerce.number().optional(),
  lines: z.array(lineSchema).min(1),
});

export async function GET(req: Request) {
  return withAuth(async ({ org, user }) => {
    const url = new URL(req.url);
    const q = url.searchParams.get("q") || ""; const status = url.searchParams.get("status") || "";
    const page = Math.max(1, parseInt(url.searchParams.get("page") || "1")); const limit = Math.min(100, parseInt(url.searchParams.get("limit") || "20"));
    const conds = [eq(invoices.orgId, org.id), isNull(invoices.deletedAt)];
    if (status) conds.push(eq(invoices.status, status));
    if (q) conds.push(or(like(invoices.invoiceNumber, `%${q}%`), like(invoices.supplierName, `%${q}%`), like(invoices.poNumber, `%${q}%`))!);
    const [totalRows, rows] = await Promise.all([
      db.select({ c: count() }).from(invoices).where(and(...conds)),
      db.select().from(invoices).where(and(...conds)).orderBy(desc(invoices.invoiceDate), desc(invoices.createdAt)).limit(limit).offset((page - 1) * limit),
    ]);
    const linesByInvoice = new Map<string, (typeof invoiceLines.$inferSelect)[]>();
    if (rows.length) {
      const lines = await db.select().from(invoiceLines).where(inArray(invoiceLines.invoiceId, rows.map((invoice) => invoice.id)));
      for (const line of lines) {
        const group = linesByInvoice.get(line.invoiceId);
        if (group) group.push(line);
        else linesByInvoice.set(line.invoiceId, [line]);
      }
    }
    const withLines = rows.map((inv) => ({
      ...inv, lines: linesByInvoice.get(inv.id) || [], grandTotal: Number(inv.grandTotal),
      subtotal: Number(inv.subtotal), taxTotal: Number(inv.taxTotal),
    }));
    return ok({ items: withLines, total: totalRows[0].c, page, limit });
  });
}

export async function POST(req: Request) {
  return withAuth(async ({ org, user }) => {
    // Support single invoice or { invoices: [...] } bulk (CSV import parsed client-side, validated here)
    const raw = await req.json().catch(() => ({}));
    const list = Array.isArray(raw?.invoices) ? raw.invoices : [raw];
    if (list.length > 200) return fail("Please import at most 200 invoices at a time.", 400);
    // pilot guard
    const [{ value: existingCount }] = await db.select({ value: count() }).from(invoices).where(and(eq(invoices.orgId, org.id), isNull(invoices.deletedAt)));
    const created: any[] = []; const errors: string[] = []; const skipped: { invoiceNumber: string; reason: string }[] = [];
    const supplierByName = await loadSuppliersByName(org.id);
    for (const item of list) {
      const parsed = invSchema.safeParse(item);
      if (!parsed.success) { errors.push(parsed.error.issues[0]?.message || "Invalid invoice"); continue; }
      const d = parsed.data;
      const invoiceDate = d.invoiceDate || null;
      const lines = d.lines.map((l) => ({ ...l, amount: l.amount ?? Math.round(l.qty * l.rate * 100) / 100 }));
      const subtotal = d.subtotal ?? lines.reduce((s, l) => s + l.amount, 0);
      const taxTotal = d.taxTotal ?? Math.round(lines.reduce((s, l) => s + l.amount * (l.taxRate / 100), 0) * 100) / 100;
      const grandTotal = d.grandTotal ?? Math.round((subtotal + taxTotal) * 100) / 100;
      const duplicate = (await db.select().from(invoices).where(and(
        eq(invoices.orgId, org.id),
        sql`lower(${invoices.supplierName}) = ${d.supplierName.trim().toLowerCase()}`,
        eq(invoices.invoiceNumber, d.invoiceNumber),
        invoiceDate ? eq(invoices.invoiceDate, invoiceDate) : isNull(invoices.invoiceDate),
        isNull(invoices.deletedAt),
      )).limit(1))[0];
      if (duplicate) {
        skipped.push({ invoiceNumber: d.invoiceNumber, reason: `Invoice ${d.invoiceNumber} from ${d.supplierName} already exists — skipped.` });
        continue;
      }
      if (existingCount + created.length >= org.pilotLimit) {
        errors.push(`${d.invoiceNumber}: Free Pilot limit (${org.pilotLimit}) reached. Contact ZERAM at pilot@zeram.online to upgrade.`);
        continue;
      }
      const sup = await findOrCreateSupplier(org.id, d.supplierName, d.supplierGstin, supplierByName);
      try {
        const invId = randomUUID();
  await db.insert(invoices).values({ id: invId, ...({
          orgId: org.id, supplierId: sup.id, supplierName: d.supplierName, supplierGstin: d.supplierGstin || sup.gstin || null,
          invoiceNumber: d.invoiceNumber, invoiceDate, poNumber: d.poNumber || null, taxType: d.taxType || "CGST+SGST",
          subtotal: String(parseMoney(subtotal)), taxTotal: String(parseMoney(taxTotal)), grandTotal: String(parseMoney(grandTotal)),
          status: "extracted", source: raw?.invoices ? "csv" : "manual", confidence: { supplierName: 90, invoiceNumber: 90, grandTotal: 88, lines: 85 }, createdBy: user.id,
        }) });
  const inv = (await db.select().from(invoices).where(eq(invoices.id, invId)).limit(1))[0];
        for (const l of lines) await db.insert(invoiceLines).values({ invoiceId: inv.id, description: l.description, qty: String(l.qty), unit: l.unit, rate: String(l.rate), taxRate: String(l.taxRate), amount: String(l.amount) });
        created.push(inv);
      } catch (e: any) {
        if (e?.code === "23505") skipped.push({ invoiceNumber: d.invoiceNumber, reason: `Invoice ${d.invoiceNumber} from ${d.supplierName} already exists — skipped.` });
        else errors.push(`${d.invoiceNumber}: ${e instanceof Error ? e.message : "could not be imported"}`);
      }
    }
    if (created.length) {
      await logActivity(org.id, user.id, user.name, "invoice.imported", "invoice", created[0].id, { count: created.length });
      try { await runAuditForOrg(org.id, user.id); } catch (e) { console.error("audit after import", e); }
    }
    const status = created.length ? 201 : skipped.length && !errors.length ? 200 : 400;
    return ok({ created: created.length, invoices: created, skipped, errors }, status);
  });
}
