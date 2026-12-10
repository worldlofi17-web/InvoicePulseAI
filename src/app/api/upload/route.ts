import { db } from "@/db";
import { documents, invoices, invoiceLines, suppliers } from "@/db/schema";
import { eq, and, desc, count, isNull, sql } from "drizzle-orm";
import { createHash, randomUUID } from "crypto";
import { mkdir, writeFile, readFile } from "fs/promises";
import path from "path";
import os from "os";
import { z } from "zod";
import { withAuth, ok, fail } from "@/lib/api";
import { logActivity, rateLimited } from "@/lib/auth";
import { runAuditForOrg } from "@/lib/audit-db";
import { parseMoney } from "@/lib/utils";
import { findOrCreateSupplier, loadSuppliersByName } from "@/lib/supplier-match";
import { parseCSV, pick } from "@/lib/csv";

export const runtime = "nodejs";

const MAX = 10 * 1024 * 1024;
function magicOk(buf: Buffer, type: string): boolean {
  if (type.includes("pdf")) return buf.subarray(0, 4).toString() === "%PDF";
  if (type.includes("png")) return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  if (type.includes("jpeg") || type.includes("jpg")) return buf[0] === 0xff && buf[1] === 0xd8;
  return true; // csv/text
}
function sanitize(name: string) { return path.basename(name).replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120) || "upload.bin"; }
function isUniqueViolation(e: unknown): boolean {
  return typeof e === "object" && e !== null && (e as { code?: string }).code === "23505";
}
function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : "Unknown import error";
}

function extractTextHeuristic(text: string, fileName: string) {
  const invNo = text.match(/invoice\s*(?:no\.?|number)?\s*[:#-]?\s*([A-Z0-9/-]{3,})/i)?.[1];
  const gstin = text.match(/[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]/i)?.[0];
  const totalMatch = text.match(/(?:grand total|total payable|amount due)[:\s₹]*([0-9,]+(?:\.[0-9]{2})?)/i);
  const dateMatch = text.match(/(\d{4}-\d{2}-\d{2}|\d{2}[-/]\d{2}[-/]\d{4})/);
  if (!invNo || !totalMatch) return null;
  let date: string | null = null;
  if (dateMatch) { const d = dateMatch[1]; date = d.includes("/") || (d.split("-").length === 3 && d.split("-")[0].length === 2) ? (() => { const p = d.split(/[-/]/); return `${p[2]}-${p[1].padStart(2, "0")}-${p[0].padStart(2, "0")}`; })() : d; }
  const grand = parseMoney(totalMatch[1]);
  return { supplierName: "Supplier from document — please confirm", supplierGstin: gstin || null, invoiceNumber: invNo, invoiceDate: date, poNumber: text.match(/PO[-\s]?([A-Z0-9/-]+)/i)?.[1] || null, grandTotal: grand, subtotal: grand, taxTotal: 0, lines: [{ description: "Imported total — add line items", qty: 1, unit: "pcs", rate: grand, taxRate: 0, amount: grand }] };
}

export async function GET() {
  return withAuth(async ({ org }) => {
    const rows = await db.select().from(documents).where(eq(documents.orgId, org.id)).orderBy(desc(documents.createdAt)).limit(50);
    return ok({ items: rows });
  });
}

export async function POST(req: Request) {
  return withAuth(async ({ org, user }) => {
    if (rateLimited("upload:" + user.id, 60, 60000)) return fail("Too many uploads in a short time. Please wait a minute.", 429);
    let form: FormData;
    try { form = await req.formData(); } catch { return fail("Couldn't read that upload. Please choose PDF, JPG or PNG files and try again.", 400); }
    const files = form.getAll("files").filter((f): f is File => f instanceof File);
    if (!files.length) return fail("No files were received. Drag files here or choose them again.", 400);
    if (files.length > 30) return fail("Please upload at most 30 files at once — the rest of your batch stays safe.", 400);
    const dir = path.join(os.tmpdir(), "invoicepulse", org.id);
    await mkdir(dir, { recursive: true }).catch(() => {});
    const results: any[] = []; let auditNeeded = false; let invoicesCreatedThisRequest = 0;
    const [{ value: invCount }] = await db.select({ value: count() }).from(invoices).where(and(eq(invoices.orgId, org.id), isNull(invoices.deletedAt)));
    const supplierByName = await loadSuppliersByName(org.id);

    for (const file of files) {
      const safe = sanitize(file.name);
      const buf = Buffer.from(await file.arrayBuffer());
      const hash = createHash("sha256").update(buf).digest("hex");
      const baseDoc = { orgId: org.id, fileName: safe, fileType: file.type || "application/octet-stream", sizeBytes: buf.length, fileHash: hash };
      try {
        if (buf.length === 0) { const dId = randomUUID();
  await db.insert(documents).values({ id: dId, ...({ ...baseDoc, status: "failed", errorMessage: "This file is empty (0 bytes). Please re-export it and upload again." }) });
  const d = (await db.select().from(documents).where(eq(documents.id, dId)).limit(1))[0]; results.push({ ...d, message: "Empty file — skipped, the rest of your batch was processed." }); continue; }
        if (buf.length > MAX) { const dId = randomUUID();
  await db.insert(documents).values({ id: dId, ...({ ...baseDoc, status: "failed", errorMessage: "File is larger than 10 MB. Compress the scan or split the PDF." }) });
  const d = (await db.select().from(documents).where(eq(documents.id, dId)).limit(1))[0]; results.push({ ...d, message: "Too large (max 10 MB) — skipped." }); continue; }
        const allowed = ["application/pdf", "image/jpeg", "image/png", "text/csv", "text/plain", "application/vnd.ms-excel"];
        if (file.type && !allowed.some((a) => file.type.includes(a.split("/")[1]) || file.type === a) && !/\.(pdf|jpg|jpeg|png|csv|txt)$/i.test(safe)) {
          const dId = randomUUID();
  await db.insert(documents).values({ id: dId, ...({ ...baseDoc, status: "failed", errorMessage: "Unsupported file type. Please upload PDF, JPG, PNG or CSV." }) });
  const d = (await db.select().from(documents).where(eq(documents.id, dId)).limit(1))[0]; results.push({ ...d, message: "Unsupported type — skipped." }); continue;
        }
        if (!magicOk(buf, file.type || safe)) { const dId = randomUUID();
  await db.insert(documents).values({ id: dId, ...({ ...baseDoc, status: "failed", errorMessage: "This file looks corrupt or password-protected. Try a fresh export without a password." }) });
  const d = (await db.select().from(documents).where(eq(documents.id, dId)).limit(1))[0]; results.push({ ...d, message: "Couldn't read this file. Try a clearer scan or upload again." }); continue; }
        const dup = (await db.select().from(documents).where(and(eq(documents.orgId, org.id), eq(documents.fileHash, hash))).limit(1))[0];
        if (dup) {
          const message = "Identical bytes already uploaded as " + dup.fileName + ".";
          const skipped = { id: randomUUID(), ...baseDoc, status: "skipped", errorMessage: message };
          await db.insert(documents).values(skipped);
          results.push({ ...skipped, skipReason: "duplicate file", message });
          continue;
        }
        const isCsv = /csv|text\/plain/i.test(file.type) || /\.csv$/i.test(safe);
        if (!isCsv && invCount + invoicesCreatedThisRequest >= org.pilotLimit) {
          const dId = randomUUID();
  await db.insert(documents).values({ id: dId, ...({ ...baseDoc, status: "failed", errorMessage: `Free Pilot limit (${org.pilotLimit}) reached. Contact pilot@zeram.online to continue.` }) });
  const d = (await db.select().from(documents).where(eq(documents.id, dId)).limit(1))[0]; results.push({ ...d, message: "Pilot limit reached." }); continue;
        }
        const storagePath = path.join(dir, `${hash.slice(0, 12)}-${safe}`);
        await writeFile(storagePath, buf).catch(() => {});
        const docId = randomUUID();
  await db.insert(documents).values({ id: docId, ...({ ...baseDoc, status: "extracting", storagePath }) });
  const doc = (await db.select().from(documents).where(eq(documents.id, docId)).limit(1))[0];

        // CSV path
        if (isCsv) {
          const text = buf.toString("utf-8");
          const rows = parseCSV(text);
          const groups = new Map<string, Record<string, string>[]>();
          for (const r of rows) { const key = `${pick(r, "supplier_name", "supplier", "vendor") || "Unknown supplier"}|${pick(r, "invoice_number", "invoice_no", "invoice") || "CSV-" + Math.random().toString(36).slice(2, 7)}`; groups.set(key, [...(groups.get(key) || []), r]); }
          let createdCount = 0; let duplicateCount = 0; const rowErrors: string[] = [];
          for (const [, grows] of groups) {
            const first = grows[0];
            const supplierName = (pick(first, "supplier_name", "supplier", "vendor") || "Unknown supplier").trim();
            const invNo = pick(first, "invoice_number", "invoice_no", "invoice") || `CSV-${Date.now()}`;
            const invoiceDate = pick(first, "invoice_date", "date") || null;
            const lines = grows.map((r) => { const qty = parseMoney(pick(r, "qty", "quantity") || "1"); const rate = parseMoney(pick(r, "rate", "unit_price", "price")); return { description: pick(r, "description", "item", "item_name") || "Item", qty, unit: pick(r, "unit") || "pcs", rate, taxRate: parseMoney(pick(r, "tax_rate", "gst_rate", "tax") || "18"), amount: Math.round(qty * rate * 100) / 100 }; });
            const subtotal = lines.reduce((s, l) => s + l.amount, 0);
            const taxTotal = Math.round(lines.reduce((s, l) => s + l.amount * (l.taxRate / 100), 0) * 100) / 100;
            try {
              const existing = (await db.select().from(invoices).where(and(
                eq(invoices.orgId, org.id),
                sql`lower(${invoices.supplierName}) = ${supplierName.toLowerCase()}`,
                eq(invoices.invoiceNumber, invNo),
                invoiceDate ? eq(invoices.invoiceDate, invoiceDate) : isNull(invoices.invoiceDate),
                isNull(invoices.deletedAt),
              )).limit(1))[0];
              if (existing) {
                duplicateCount++;
                continue;
              }
              if (invCount + invoicesCreatedThisRequest >= org.pilotLimit) {
                rowErrors.push(`Free Pilot limit (${org.pilotLimit}) reached for ${invNo}.`);
                continue;
              }
              const gstin = pick(first, "supplier_gstin", "gstin") || null;
              const sup = await findOrCreateSupplier(org.id, supplierName, gstin, supplierByName);
              const invId = randomUUID();
              await db.insert(invoices).values({ id: invId, ...({ orgId: org.id, supplierId: sup.id, supplierName, supplierGstin: gstin || sup.gstin || null, invoiceNumber: invNo, invoiceDate, poNumber: pick(first, "po_number", "po") || null, subtotal: String(subtotal), taxTotal: String(taxTotal), grandTotal: String((subtotal + taxTotal).toFixed(2)), status: "audited", source: "csv", confidence: { supplierName: 90, invoiceNumber: 92, lines: 88, grandTotal: 90 }, createdBy: user.id }) });
              const inv = (await db.select().from(invoices).where(eq(invoices.id, invId)).limit(1))[0];
              for (const l of lines) await db.insert(invoiceLines).values({ invoiceId: inv.id, ...l, qty: String(l.qty), rate: String(l.rate), taxRate: String(l.taxRate), amount: String(l.amount) });
              createdCount++; invoicesCreatedThisRequest++; auditNeeded = true;
            } catch (e) {
              if (isUniqueViolation(e)) duplicateCount++;
              else rowErrors.push(`Invoice ${invNo}: ${errorMessage(e)}`);
            }
          }
          const parts = [
            createdCount ? `Imported ${createdCount} invoice(s) from CSV.` : "",
            duplicateCount ? `Skipped ${duplicateCount} duplicate invoice(s) — no new invoice or pilot slot used.` : "",
            rowErrors.length ? `Failed to import ${rowErrors.length} row(s): ${rowErrors.slice(0, 3).join("; ")}` : "",
          ].filter(Boolean);
          const status = createdCount ? "audited" : duplicateCount && !rowErrors.length ? "skipped" : "failed";
          const message = parts.length ? parts.join(" ") : "No invoice rows found in this CSV. Check the header row (supplier_name, invoice_number, description, qty, rate).";
          await db.update(documents).set({ status, errorMessage: createdCount ? null : message }).where(eq(documents.id, doc.id));
          results.push({
            ...doc, status, message, importedCount: createdCount, skippedCount: duplicateCount,
            ...(status === "skipped" ? { skipReason: "duplicate invoice" } : {}),
          });
          continue;
        }

        // PDF/image: no AI - simple text read -> draft for manual review
        const textContent = buf.toString("latin1");
        const extracted = extractTextHeuristic(textContent, safe);
        if (extracted) {
          const sup = (await db.select().from(suppliers).where(and(eq(suppliers.orgId, org.id), eq(suppliers.name, extracted.supplierName))).limit(1))[0];
          const invId = randomUUID();
          await db.insert(invoices).values({ id: invId, ...({ orgId: org.id, supplierId: sup?.id || null, supplierName: extracted.supplierName, supplierGstin: extracted.supplierGstin || null, invoiceNumber: String(extracted.invoiceNumber), invoiceDate: extracted.invoiceDate || null, poNumber: extracted.poNumber || null, subtotal: String(extracted.subtotal ?? 0), taxTotal: String(extracted.taxTotal ?? 0), grandTotal: String(extracted.grandTotal ?? 0), status: "needs_review", source: "upload", confidence: { supplierName: 55, invoiceNumber: 70, grandTotal: 68, lines: 50 }, createdBy: user.id }) });
          const inv = (await db.select().from(invoices).where(eq(invoices.id, invId)).limit(1))[0];
          invoicesCreatedThisRequest++;
          for (const l of (extracted as any).lines || []) await db.insert(invoiceLines).values({ invoiceId: inv.id, description: l.description, qty: String(l.qty ?? 1), unit: l.unit || "pcs", rate: String(l.rate ?? 0), taxRate: String(l.taxRate ?? 18), amount: String(l.amount ?? (l.qty || 1) * (l.rate || 0)) });
          await db.update(documents).set({ status: "needs_review", invoiceId: inv.id, errorMessage: "Auto-read limited - please review fields before auditing." }).where(eq(documents.id, doc.id));
          results.push({ ...doc, status: "needs_review", invoiceId: inv.id, message: "Draft created. Review and save the invoice to run the audit." });
        } else {
          const invNo = safe.replace(/\.[^.]+$/, "").slice(0, 40);
          const invId = randomUUID();
          await db.insert(invoices).values({ id: invId, ...({ orgId: org.id, supplierName: "To be confirmed from upload", invoiceNumber: invNo, subtotal: "0", taxTotal: "0", grandTotal: "0", status: "needs_review", source: "upload", confidence: { supplierName: 25, invoiceNumber: 40, grandTotal: 20, lines: 20 }, createdBy: user.id }) });
          const inv = (await db.select().from(invoices).where(eq(invoices.id, invId)).limit(1))[0];
          invoicesCreatedThisRequest++;
          await db.insert(invoiceLines).values({ invoiceId: inv.id, description: "Add line items from this document", qty: "1", unit: "pcs", rate: "0", taxRate: "18", amount: "0" });
          await db.update(documents).set({ status: "needs_review", invoiceId: inv.id, errorMessage: "Open the draft invoice and enter the details." }).where(eq(documents.id, doc.id));
          results.push({ ...doc, status: "needs_review", invoiceId: inv.id, message: "Draft created. Enter the invoice details and run the audit." });
        }
      } catch (e) {
        console.error("upload file failed", e);
        results.push({ fileName: safe, status: "failed", message: "Couldn't process this file. The rest of your batch was unaffected - please upload it again." });
      }
    }
    await logActivity(org.id, user.id, user.name, "document.uploaded", "document", null, { files: files.length });
    if (auditNeeded) { try { await runAuditForOrg(org.id, user.id); } catch {} }
    const [{ value: pilotUsage }] = await db.select({ value: count() }).from(invoices)
      .where(and(eq(invoices.orgId, org.id), isNull(invoices.deletedAt)));
    return ok({ results, pilotUsage });
  });
}

export async function PATCH(req: Request) {
  return withAuth(async ({ org, user }) => {
    const b = z.object({ documentId: z.string().uuid() }).parse(await req.json());
    const doc = (await db.select().from(documents).where(and(eq(documents.id, b.documentId), eq(documents.orgId, org.id))).limit(1))[0];
    if (!doc) return fail("Document not found in your organisation.", 404);
    await db.update(documents).set({ status: "needs_review", errorMessage: "Open the draft invoice, enter the details, and run the audit." }).where(eq(documents.id, doc.id));
    return ok({ ok: true, message: "Manual review is needed. Open the draft invoice, enter the details, and run the audit." });
  });
}
