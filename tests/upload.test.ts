import { beforeEach, describe, expect, it, vi } from "vitest";
import { PgDialect, type PgTable } from "drizzle-orm/pg-core";
import { getTableColumns, type SQL } from "drizzle-orm";
import { documents, invoiceLines, invoices } from "@/db/schema";
import { POST } from "@/app/api/upload/route";

const { org, rows } = vi.hoisted(() => ({
  org: { id: "test-org", pilotLimit: 100 },
  rows: new Map<object, Record<string, unknown>[]>(),
}));

vi.mock("@/lib/auth", () => ({
  requireAuth: async () => ({ org, user: { id: "test-user", name: "QA" } }),
  logActivity: async () => {},
  rateLimited: () => false,
}));
vi.mock("@/lib/audit-db", () => ({ runAuditForOrg: async () => {} }));
vi.mock("@/lib/supplier-match", () => ({
  loadSuppliersByName: async () => new Map(),
  findOrCreateSupplier: async () => ({ id: "test-supplier" }),
}));
vi.mock("fs/promises", () => ({ mkdir: async () => {}, writeFile: async () => {} }));

// Run the real upload handler against isolated in-memory invoice and document rows.
vi.mock("@/db", () => {
  const dialect = new PgDialect();
  const matches = (table: PgTable, row: Record<string, unknown>, condition: SQL) => {
    const { sql, params } = dialect.sqlToQuery(condition);
    const predicates = [...sql.matchAll(/(lower\()?"[^"]+"\."([^"]+)"\)? (?:= \$(\d+)|(is null))/gi)];
    if (!predicates.length) throw new Error("Unexpected query in upload test: " + sql);
    const columns = Object.entries(getTableColumns(table));
    return predicates.every(([, lower, column, index, isNull]) => {
      const key = columns.find(([, definition]) => definition.name === column)?.[0];
      if (!key) throw new Error("Unexpected column in upload test: " + column);
      const value = row[key];
      if (isNull) return value == null;
      return (lower ? String(value).toLowerCase() : value) === params[Number(index) - 1];
    });
  };
  return { db: {
    select: (fields?: object) => ({
      from: (table: PgTable) => ({
        where: (condition: SQL) => {
          const found = rows.get(table)!.filter((row) => matches(table, row, condition));
          return Object.assign(Promise.resolve(fields ? [{ value: found.length }] : found), {
            limit: async (limit: number) => found.slice(0, limit),
          });
        },
      }),
    }),
    insert: (table: PgTable) => ({
      values: async (row: Record<string, unknown>) => { rows.get(table)!.push(row); },
    }),
    update: (table: PgTable) => ({
      set: (values: Record<string, unknown>) => ({
        where: async (condition: SQL) => {
          for (const row of rows.get(table)!) {
            if (matches(table, row, condition)) Object.assign(row, values);
          }
        },
      }),
    }),
  } };
});

const header = "supplier_name,invoice_number,invoice_date,description,qty,rate\n";
const original = "Synthetic Supplier,QA-001,2026-01-01,First item,1,50\n";
const changed = original.replace("First item", "Edited description");
const newRow = "Synthetic Supplier,QA-002,2026-01-02,Second item,1,75\n";

async function upload(name: string, content: string) {
  const form = new FormData();
  form.append("files", new File([content], name, { type: "text/csv" }));
  const response = await POST(new Request("http://localhost/api/upload", { method: "POST", body: form }));
  expect(response.status).toBe(200);
  return response.json();
}

function expectUsage(actualUsage: number, invoiceNumbers: string[]) {
  expect(actualUsage).toBe(invoiceNumbers.length);
  expect(rows.get(invoices)?.map((row) => row.invoiceNumber)).toEqual(invoiceNumbers);
  expect(rows.get(invoiceLines)).toHaveLength(invoiceNumbers.length);
}

beforeEach(() => {
  org.pilotLimit = 100;
  rows.clear();
  for (const table of [documents, invoices, invoiceLines]) rows.set(table, []);
});

describe("CSV upload", () => {
  it("imports a new invoice and returns its committed pilot usage", async () => {
    const { results, pilotUsage } = await upload("original.csv", header + original);
    expect(results).toMatchObject([{ status: "audited", importedCount: 1, skippedCount: 0 }]);
    expectUsage(pilotUsage, ["QA-001"]);
  });

  it("skips identical file bytes under a different name", async () => {
    await upload("original.csv", header + original);
    const { results, pilotUsage } = await upload("renamed.csv", header + original);
    expect(results).toMatchObject([{ status: "skipped", skipReason: "duplicate file" }]);
    expect(rows.get(documents)?.at(-1)?.status).toBe("skipped");
    expectUsage(pilotUsage, ["QA-001"]);
  });

  it("skips the same invoice from changed bytes even when the pilot is full", async () => {
    org.pilotLimit = 1;
    await upload("original.csv", header + original);
    const { results, pilotUsage } = await upload("changed.csv", header + changed);
    expect(results).toMatchObject([{ status: "skipped", skipReason: "duplicate invoice", importedCount: 0, skippedCount: 1 }]);
    expectUsage(pilotUsage, ["QA-001"]);
  });

  it("imports new invoices and reports duplicate invoices separately in a mixed CSV", async () => {
    await upload("original.csv", header + original);
    const { results, pilotUsage } = await upload("mixed.csv", header + changed + newRow);
    expect(results).toMatchObject([{ status: "audited", importedCount: 1, skippedCount: 1 }]);
    expect(results[0].message).toMatch(/Imported 1.*Skipped 1 duplicate invoice/);
    expectUsage(pilotUsage, ["QA-001", "QA-002"]);
  });

  it("keeps a new invoice over the pilot limit marked failed", async () => {
    org.pilotLimit = 1;
    await upload("original.csv", header + original);
    const { results, pilotUsage } = await upload("over-limit.csv", header + newRow);
    expect(results).toMatchObject([{ status: "failed", importedCount: 0, skippedCount: 0 }]);
    expectUsage(pilotUsage, ["QA-001"]);
  });
});
