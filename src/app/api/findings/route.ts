import { ne } from "drizzle-orm";
import { db } from "@/db";
import { findings } from "@/db/schema";
import { eq, and, isNull, like, desc, count, or, gte, lte } from "drizzle-orm";
import { withAuth, ok } from "@/lib/api";

export async function GET(req: Request) {
  return withAuth(async ({ org }) => {
    const url = new URL(req.url);
    const q = url.searchParams.get("q") || "", type = url.searchParams.get("type") || "", sev = url.searchParams.get("severity") || "", status = url.searchParams.get("status") || "", supplier = url.searchParams.get("supplier") || "";
    const page = Math.max(1, parseInt(url.searchParams.get("page") || "1")), limit = Math.min(100, parseInt(url.searchParams.get("limit") || "20"));
    const conds: any[] = [eq(findings.orgId, org.id), isNull(findings.deletedAt), ne(findings.status, "superseded")];
    if (type) conds.push(eq(findings.type, type));
    if (sev) conds.push(eq(findings.severity, sev));
    if (status) conds.push(eq(findings.status, status));
    if (supplier) conds.push(like(findings.supplierName, `%${supplier}%`));
    if (q) conds.push(or(like(findings.title, `%${q}%`), like(findings.description, `%${q}%`), like(findings.supplierName, `%${q}%`))!);
    const [totalRows, rows] = await Promise.all([
      db.select({ c: count() }).from(findings).where(and(...conds)),
      db.select().from(findings).where(and(...conds)).orderBy(desc(findings.amountImpact), desc(findings.createdAt)).limit(limit).offset((page - 1) * limit),
    ]);
    return ok({ items: rows.map((r) => ({ ...r, amountImpact: Number(r.amountImpact) })), total: totalRows[0].c, page, limit });
  });
}
