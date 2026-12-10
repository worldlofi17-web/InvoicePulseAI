import { randomUUID } from "crypto";
import { db } from "@/db";
import { suppliers } from "@/db/schema";
import { and, eq, isNull, sql } from "drizzle-orm";

export type SupplierRow = typeof suppliers.$inferSelect;

export async function loadSuppliersByName(orgId: string): Promise<Map<string, SupplierRow>> {
  const rows = await db.select().from(suppliers).where(and(eq(suppliers.orgId, orgId), isNull(suppliers.deletedAt)));
  return new Map(rows.map((s) => [s.name.trim().toLowerCase(), s]));
}

export async function findOrCreateSupplier(orgId: string, name: string, gstin?: string | null, cache?: Map<string, SupplierRow>): Promise<SupplierRow> {
  const trimmed = name.trim() || "Unknown supplier";
  const key = trimmed.toLowerCase();
  const cached = cache?.get(key);
  if (cached) return cached;

  const existing = (await db.select().from(suppliers).where(and(
    eq(suppliers.orgId, orgId),
    isNull(suppliers.deletedAt),
    sql`lower(trim(${suppliers.name})) = ${key}`,
  )).limit(1))[0];
  if (existing) { cache?.set(key, existing); return existing; }

  const id = randomUUID();
  await db.insert(suppliers).values({ id, orgId, name: trimmed, gstin: gstin || null });
  const created = (await db.select().from(suppliers).where(eq(suppliers.id, id)).limit(1))[0];
  cache?.set(key, created);
  return created;
}
