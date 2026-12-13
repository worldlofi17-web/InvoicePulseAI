import { parseMoney } from "./utils";

export function parseCSV(text: string, strict = false): Record<string, string>[] {
  const source = text.replace(/^\uFEFF/, "");
  const rows: string[][] = []; let cur: string[] = [], field = "", inQ = false;
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (inQ) { if (c === '"') { if (source[i + 1] === '"') { field += '"'; i++; } else inQ = false; } else field += c; }
    else if (c === '"') {
      if (strict && field.trim()) throw new Error(`Row ${rows.length + 1}: unexpected quote.`);
      inQ = true;
    }
    else if (c === ",") { cur.push(field.trim()); field = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && source[i + 1] === "\n") i++; cur.push(field.trim()); field = ""; if (cur.some((x) => x !== "")) rows.push(cur); cur = []; }
    else field += c;
  }
  if (strict && inQ) throw new Error(`Row ${rows.length + 1}: unclosed quote.`);
  if (field.trim() || cur.length) { cur.push(field.trim()); rows.push(cur); }
  if (!rows.length) return [];
  const headers = rows[0].map((h) => h.replace(/^\uFEFF/, "").toLowerCase().replace(/[^a-z0-9]+/g, "_"));
  if (strict) {
    if (new Set(headers).size !== headers.length) throw new Error("Duplicate CSV column name.");
    const missing = Object.entries(required).filter(([, names]) => !names.some(n => headers.includes(n)));
    if (missing.length) throw new Error("Missing required columns: " + missing.map(([name]) => name).join(", "));
    const bad = rows.findIndex(r => r.length !== headers.length);
    if (bad >= 0) throw new Error(`Row ${bad + 1}: expected ${headers.length} columns.`);
  }
  return rows.slice(1).map((r) => Object.fromEntries(headers.map((h, i) => [h, r[i] || ""])));
}

export const pick = (r: Record<string, string>, ...keys: string[]) => { for (const k of keys) if (r[k]) return r[k]; return ""; };

const required = {
  supplier_name: ["supplier_name", "supplier", "vendor"],
  invoice_number: ["invoice_number", "invoice_no", "invoice"],
  description: ["description", "item", "item_name"],
  qty: ["qty", "quantity"],
  rate: ["rate", "unit_price", "price"],
};

export function invoiceGroups(text: string) {
  const rows = parseCSV(text, true);
  if (!rows.length) throw new Error("No invoice rows found in this CSV.");
  const groups = new Map<string, typeof rows>();
  for (const [i, row] of rows.entries()) {
    const invalid = (field: string) => new Error(`Row ${i + 2}: missing or invalid ${field}.`);
    for (const [name, aliases] of Object.entries(required)) {
      row[name] = pick(row, ...aliases);
      if (!row[name]) throw invalid(name);
    }
    row.invoice_date = pick(row, "invoice_date", "date");
    row.tax_rate = pick(row, "tax_rate", "gst_rate", "tax") || "18";
    const date = row.invoice_date;
    if (date && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date)) ||
      new Date(date).toISOString().slice(0, 10) !== date || date.startsWith("0000"))) throw invalid("invoice_date (YYYY-MM-DD)");
    for (const field of ["qty", "rate", "tax_rate"]) {
      if (!/^₹?\s*(?:\d+|\d{1,3}(?:,\d{2,3})*,\d{3})(?:\.\d+)?$/.test(row[field]) ||
        parseMoney(row[field]) >= 1e12) throw invalid(field);
    }
    if (!parseMoney(row.qty)) throw invalid("qty");
    for (const [field, limit] of Object.entries({ supplier_name: 255, invoice_number: 128, description: 500,
      unit: 32, supplier_gstin: 32, gstin: 32, po_number: 128, po: 128 })) {
      if (row[field]?.length > limit) throw invalid(field);
    }
    if (Object.values(row).some(v => v.includes("\0"))) throw invalid("text");
    const key = JSON.stringify([row.supplier_name, row.invoice_number]);
    const group = groups.get(key) ?? [];
    if (group.length && group[0].invoice_date !== date) throw invalid("inconsistent invoice_date");
    group.push(row);
    groups.set(key, group);
  }
  for (const group of groups.values()) {
    const total = group.reduce((sum, r) => sum + Math.round(parseMoney(r.qty) * parseMoney(r.rate) * 100) / 100 * (1 + parseMoney(r.tax_rate) / 100), 0);
    if (Math.round(total * 100) >= 1e14) throw new Error(`Invoice ${group[0].invoice_number}: total too large.`);
  }
  return groups;
}

export function normalizeName(value: string) { return value.trim().toLowerCase().replace(/\s+/g, " "); }

export function matchSupplierByName<T extends { name: string }>(suppliers: T[], name: string): T[] {
  const wanted = normalizeName(name);
  return suppliers.filter((s) => normalizeName(s.name) === wanted);
}
