export function parseCSV(text: string): Record<string, string>[] {
  const source = text.replace(/^\uFEFF/, "");
  const rows: string[][] = []; let cur: string[] = [], field = "", inQ = false;
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (inQ) { if (c === '"') { if (source[i + 1] === '"') { field += '"'; i++; } else inQ = false; } else field += c; }
    else if (c === '"') inQ = true;
    else if (c === ",") { cur.push(field.trim()); field = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && source[i + 1] === "\n") i++; cur.push(field.trim()); field = ""; if (cur.some((x) => x !== "")) rows.push(cur); cur = []; }
    else field += c;
  }
  if (field || cur.length) { cur.push(field.trim()); rows.push(cur); }
  if (!rows.length) return [];
  const headers = rows[0].map((h) => h.replace(/^\uFEFF/, "").toLowerCase().replace(/[^a-z0-9]+/g, "_"));
  return rows.slice(1).map((r) => Object.fromEntries(headers.map((h, i) => [h, r[i] || ""])));
}

export const pick = (r: Record<string, string>, ...keys: string[]) => { for (const k of keys) if (r[k]) return r[k]; return ""; };

export function normalizeName(value: string) { return value.trim().toLowerCase().replace(/\s+/g, " "); }

export function matchSupplierByName<T extends { name: string }>(suppliers: T[], name: string): T[] {
  const wanted = normalizeName(name);
  return suppliers.filter((s) => normalizeName(s.name) === wanted);
}
