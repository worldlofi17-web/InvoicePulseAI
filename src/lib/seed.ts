import { randomUUID } from "crypto";
import bcrypt from "bcryptjs";
import { db } from "@/db";
import { organizations, users, memberships, suppliers, items, contracts, contractRates, purchaseOrders, poLines, invoices, invoiceLines, rules, activityLog, findings } from "@/db/schema";
import { eq } from "drizzle-orm";
import { ensureDefaultRules } from "./auth";
import { runAuditForOrg } from "./audit-db";

type LineSpec = [string, number, string, number, number]; // desc, qty, unit, rate, tax%
type InvSpec = {
  s: number; num: string; date: string; po?: string; lines: LineSpec[];
  subOverride?: number; grandOverride?: number; taxOverride?: number; gstinOverride?: string | null; credit?: boolean; taxType?: string;
};

const SUPPLIERS = [
  { name: "FreshFarms Foods Pvt Ltd", gstin: "29AAECF4521F1Z6", category: "Produce", city: "Bengaluru", email: "sales@freshfarms.in", contactPerson: "Kavitha Reddy" },
  { name: "BharatPack Industries", gstin: "27AAKCB8834P1Z2", category: "Packaging", city: "Pune", email: "orders@bharatpack.in", contactPerson: "Sanjay Patil" },
  { name: "Shri Ganesh Dairy", gstin: "29AAQCS2198M1ZS", category: "Dairy", city: "Bengaluru", email: "hello@ganeshdairy.in", contactPerson: "Manoj Kulkarni" },
  { name: "MetroChem Supplies", gstin: "36AAKCM6641K1Z9", category: "Housekeeping", city: "Hyderabad", email: "care@metrochem.in", contactPerson: "Anita Verma" },
  { name: "UrbanLeaf Beverages", gstin: "07AAKCU7712L1Z4", category: "Beverages", city: "Delhi", email: "trade@urbanleaf.in", contactPerson: "Rohan Kapoor" },
  { name: "SafeKart Logistics", gstin: "24AAECS3309G1Z1", category: "Logistics", city: "Ahmedabad", email: "ops@safekart.in", contactPerson: "Deepak Shah" },
];

const RATES: [number, string, number, number, string, string][] = [
  // supplierIdx, item, rate, gst, from, to
  [0, "Tomato Desi", 40, 5, "2025-01-01", "2026-12-31"],
  [0, "Onion Nashik", 32, 5, "2025-01-01", "2026-12-31"],
  [0, "Basmati Rice 25kg bag", 1420, 5, "2025-01-01", "2026-12-31"],
  [1, "Corrugated Box 500x400", 18, 18, "2025-01-01", "2025-12-31"],
  [1, "PET Bottle 750ml", 9.5, 18, "2025-01-01", "2026-12-31"],
  [1, "Paper Cups 90ml (100s)", 42, 18, "2025-01-01", "2026-12-31"],
  [2, "Full Cream Milk 1L", 62, 0, "2025-01-01", "2026-12-31"],
  [2, "Paneer Fresh 1kg", 340, 5, "2025-01-01", "2026-12-31"],
  [2, "Curd Cup 400g", 28, 5, "2025-01-01", "2026-12-31"],
  [3, "Floor Cleaner 5L", 485, 18, "2025-01-01", "2026-12-31"],
  [3, "Dishwash Liquid 5L", 620, 18, "2025-01-01", "2026-12-31"],
  [3, "Garbage Bags (50 pcs)", 145, 18, "2025-01-01", "2026-12-31"],
  [4, "Cold Brew Concentrate 1L", 890, 12, "2025-01-01", "2026-12-31"],
  [4, "Orange Juice 1L", 95, 12, "2025-01-01", "2026-12-31"],
  [5, "Transport Mumbai–Pune (trip)", 8500, 18, "2025-01-01", "2026-12-31"],
  [5, "Warehouse Handling (pallet)", 210, 18, "2025-01-01", "2026-12-31"],
];

const POS: [string, number, string, LineSpec[]][] = [
  ["PO-2510-101", 0, "2025-10-05", [["Tomato Desi", 200, "kg", 40, 5], ["Onion Nashik", 150, "kg", 32, 5]]],
  ["PO-2510-102", 1, "2025-10-07", [["Corrugated Box 500x400", 2000, "pcs", 18, 18], ["PET Bottle 750ml", 3000, "pcs", 9.5, 18], ["Paper Cups 90ml (100s)", 2000, "pack", 42, 18]]],
  ["PO-2511-103", 2, "2025-11-02", [["Full Cream Milk 1L", 300, "L", 62, 0], ["Paneer Fresh 1kg", 50, "kg", 340, 5]]],
  ["PO-2511-104", 3, "2025-11-08", [["Floor Cleaner 5L", 40, "pcs", 485, 18], ["Dishwash Liquid 5L", 30, "pcs", 620, 18], ["Garbage Bags (50 pcs)", 500, "pack", 145, 18]]],
  ["PO-2512-105", 4, "2025-12-01", [["Cold Brew Concentrate 1L", 120, "L", 890, 12], ["Orange Juice 1L", 200, "L", 95, 12]]],
  ["PO-2512-106", 5, "2025-12-10", [["Transport Mumbai–Pune (trip)", 12, "trip", 8500, 18], ["Warehouse Handling (pallet)", 500, "pallet", 210, 18]]],
  ["PO-2601-107", 0, "2026-01-06", [["Basmati Rice 25kg bag", 60, "bag", 1420, 5]]],
  ["PO-2601-108", 2, "2026-01-12", [["Full Cream Milk 1L", 250, "L", 62, 0], ["Curd Cup 400g", 400, "pcs", 28, 5]]],
];

const INVS: InvSpec[] = [
  // FreshFarms clean + errors
  { s: 0, num: "FF-8841", date: "2025-10-12", po: "PO-2510-101", lines: [["Tomato Desi", 200, "kg", 40, 5], ["Onion Nashik", 150, "kg", 32, 5]] },
  { s: 0, num: "FF-8842", date: "2025-10-26", po: "PO-2510-101", lines: [["Tomato Desi", 180, "kg", 40, 5]] },
  { s: 0, num: "FF-8841", date: "2025-10-13", po: "PO-2510-101", lines: [["Tomato Desi", 200, "kg", 40, 5], ["Onion Nashik", 150, "kg", 32, 5]] }, // exact duplicate number
  { s: 0, num: "FF-9020", date: "2026-01-09", po: "PO-2601-107", lines: [["Basmati Rice 25kg bag", 60, "bag", 1420, 5], ["Tomato Desi", 100, "kg", 52, 5]] }, // rate mismatch + not on PO
  { s: 0, num: "FF-9021", date: "2026-02-04", po: "PO-2601-107", lines: [["Basmati Rice 25kg bag", 40, "bag", 1490, 5]] }, // rate mismatch
  // BharatPack
  { s: 1, num: "BP-5520", date: "2025-10-15", po: "PO-2510-102", lines: [["Corrugated Box 500x400", 2000, "pcs", 18, 18], ["PET Bottle 750ml", 3000, "pcs", 9.5, 18]] },
  { s: 1, num: "BP-5521", date: "2025-10-17", po: "PO-2510-102", lines: [["Corrugated Box 500x400", 2000, "pcs", 18, 18], ["PET Bottle 750ml", 3000, "pcs", 9.5, 18]] }, // near duplicate amount differs slightly? make numbers typo: actually same total diff number -> near dup check requires same total within 7d and date diff -> counts
  { s: 1, num: "BP-6104", date: "2026-01-20", po: "PO-2510-102", lines: [["Corrugated Box 500x400", 1000, "pcs", 21, 18]] }, // outside validity (contract to 2025-12-31) + rate mismatch
  { s: 1, num: "BP-6105", date: "2026-02-10", po: "PO-2510-102", lines: [["Paper Cups 90ml (100s)", 500, "pack", 44, 18], ["PET Bottle 750ml", 1000, "pcs", 10.2, 18]] },
  // Dairy
  { s: 2, num: "GD-3310", date: "2025-11-05", po: "PO-2511-103", lines: [["Full Cream Milk 1L", 300, "L", 62, 0], ["Paneer Fresh 1kg", 50, "kg", 340, 5]] },
  { s: 2, num: "GD-3315", date: "2025-11-19", po: "PO-2511-103", lines: [["Full Cream Milk 1L", 350, "L", 62, 0]] }, // quantity mismatch vs PO 300
  { s: 2, num: "GD-3319", date: "2025-12-03", po: "PO-2511-103", lines: [["Paneer Fresh 1kg", 80, "kg", 340, 18]] }, // wrong GST 18 vs 5
  { s: 2, num: "GD-3402", date: "2026-01-15", po: "PO-2601-108", lines: [["Full Cream Milk 1L", 250, "L", 62, 0], ["Curd Cup 400g", 400, "pcs", 28, 5]] },
  { s: 2, num: "GD-3410", date: "2026-02-08", po: "PO-2601-108", lines: [["Curd Cup 400g", 300, "pcs", 31, 5]] }, // rate mismatch
  // MetroChem + arithmetic
  { s: 3, num: "MC-7780", date: "2025-11-12", po: "PO-2511-104", lines: [["Floor Cleaner 5L", 40, "pcs", 485, 18], ["Dishwash Liquid 5L", 30, "pcs", 620, 18]] },
  { s: 3, num: "MC-7787", date: "2025-12-02", po: "PO-2511-104", lines: [["Floor Cleaner 5L", 20, "pcs", 485, 18], ["Garbage Bags (50 pcs)", 100, "pack", 145, 18]], grandOverride: undefined, subOverride: 28500 }, // subtotal should 24200, arithmetic
  { s: 3, num: "MC-7795", date: "2026-01-22", po: "PO-2511-104", lines: [["Dishwash Liquid 5L", 25, "pcs", 620, 18]], gstinOverride: "36AAK6123K1Z" }, // invalid GSTIN (short)
  { s: 3, num: "MC-7801", date: "2026-03-02", po: "PO-2511-104", lines: [["Floor Cleaner 5L", 30, "pcs", 510, 18], ["Garbage Bags (50 pcs)", 60, "pack", 145, 18]] },
  // UrbanLeaf price creep series
  { s: 4, num: "UL-2201", date: "2025-12-08", po: "PO-2512-105", lines: [["Cold Brew Concentrate 1L", 120, "L", 890, 12], ["Orange Juice 1L", 200, "L", 95, 12]] },
  { s: 4, num: "UL-2210", date: "2026-01-18", po: "PO-2512-105", lines: [["Cold Brew Concentrate 1L", 100, "L", 945, 12]] }, // creep + rate mismatch
  { s: 4, num: "UL-2218", date: "2026-02-15", po: "PO-2512-105", lines: [["Cold Brew Concentrate 1L", 90, "L", 1025, 12]] },
  { s: 4, num: "UL-2224", date: "2026-03-10", po: "PO-2512-105", lines: [["Cold Brew Concentrate 1L", 80, "L", 1080, 12], ["Orange Juice 1L", 150, "L", 99, 12]] },
  // SafeKart
  { s: 5, num: "SK-9901", date: "2025-12-18", po: "PO-2512-106", lines: [["Transport Mumbai–Pune (trip)", 12, "trip", 8500, 18]] },
  { s: 5, num: "SK-9902", date: "2026-01-09", po: "PO-2512-106", lines: [["Transport Mumbai–Pune (trip)", 14, "trip", 8500, 18]] }, // qty exceed PO 12
  { s: 5, num: "SK-9903", date: "2026-02-20", po: "PO-2512-106", lines: [["Transport Mumbai–Pune (trip)", 10, "trip", 9200, 18]] }, // rate mismatch
  { s: 5, num: "SK-9904", date: "2026-03-05", po: "PO-2512-106", lines: [["Warehouse Handling (pallet)", 200, "pallet", 210, 18]], taxOverride: 5400 }, // tax should 7560 -> grand/ arithmetic via tax mismatch? subtotal 42000 taxOverride leads grand = sub+taxOverride generated below, then implied gst check flags
  // more clean fillers to reach 30+
  { s: 0, num: "FF-8850", date: "2025-10-20", po: "PO-2510-101", lines: [["Onion Nashik", 120, "kg", 32, 5]] },
  { s: 1, num: "BP-5528", date: "2025-11-25", po: "PO-2510-102", lines: [["Paper Cups 90ml (100s)", 800, "pack", 42, 18]] },
  { s: 2, num: "GD-3322", date: "2025-11-28", po: "PO-2511-103", lines: [["Paneer Fresh 1kg", 40, "kg", 340, 5]] },
  { s: 3, num: "MC-7790", date: "2025-12-15", po: "PO-2511-104", lines: [["Garbage Bags (50 pcs)", 80, "pack", 145, 18]] },
  { s: 4, num: "UL-2205", date: "2025-12-22", po: "PO-2512-105", lines: [["Orange Juice 1L", 180, "L", 95, 12]] },
  { s: 5, num: "SK-9900", date: "2025-12-12", po: "PO-2512-106", lines: [["Warehouse Handling (pallet)", 150, "pallet", 210, 18]] },
  { s: 0, num: "FF-9033", date: "2026-03-01", po: "PO-2601-107", lines: [["Basmati Rice 25kg bag", 30, "bag", 1420, 5]] },
  { s: 1, num: "BP-6120", date: "2026-03-08", po: "PO-2510-102", lines: [["PET Bottle 750ml", 2000, "pcs", 9.5, 18]] },
];

function compute(spec: InvSpec) {
  const lineAmts = spec.lines.map(([, qty, , rate]) => Math.round(qty * rate * 100) / 100);
  const lineSum = lineAmts.reduce((a, b) => a + b, 0);
  const subtotal = spec.subOverride ?? lineSum;
  const taxTotal = spec.taxOverride ?? Math.round(spec.lines.reduce((s, [_, qty, __, rate, tax]) => s + qty * rate * (tax / 100), 0) * 100) / 100;
  const grand = spec.grandOverride ?? Math.round((subtotal + taxTotal) * 100) / 100;
  return { lineAmts, subtotal, taxTotal, grand };
}

export async function ensureDemoSeed(): Promise<boolean> {
  const existing = await db.select({ id: organizations.id }).from(organizations).limit(1);
  if (existing.length) return false;
  const orgId = randomUUID();
  await db.insert(organizations).values({
    id: orgId, name: "Sunrise Hospitality Group", slug: "sunrise-hospitality", gstin: "29AAECS4820P1Z3",
    email: "ap@sunrisehospitality.in", phone: "+91 80 4550 2200", city: "Bengaluru", industry: "Restaurant chain - 42 outlets", plan: "Free Pilot", pilotLimit: 100,
  });
  const org = { id: orgId };
  const passwordHash = await bcrypt.hash("Demo1234!", 10);
  const userIds = [randomUUID(), randomUUID(), randomUUID()];
  await db.insert(users).values([
    { id: userIds[0], email: "demo@zeram.in", name: "Aarav Mehta", passwordHash },
    { id: userIds[1], email: "priya@zeram.in", name: "Priya Sharma", passwordHash },
    { id: userIds[2], email: "rohan@zeram.in", name: "Rohan Iyer", passwordHash },
  ]);
  await db.insert(memberships).values([
    { orgId: org.id, userId: userIds[0], role: "owner" },
    { orgId: org.id, userId: userIds[1], role: "admin" },
    { orgId: org.id, userId: userIds[2], role: "reviewer" },
  ]);
  await ensureDefaultRules(org.id);

  const supplierIds: string[] = [];
  for (const s of SUPPLIERS) {
    const sid = randomUUID();
    await db.insert(suppliers).values({ id: sid, orgId: org.id, ...s });
    supplierIds.push(sid);
  }
  // items + rates + contracts
  const itemNames = [...new Set(RATES.map((r) => r[1]))];
  const itemIds = new Map<string, string>();
  for (const name of itemNames) {
    const rate = RATES.find((r) => r[1] === name)!;
    const iid = randomUUID();
    await db.insert(items).values({ id: iid, orgId: org.id, name, sku: name.slice(0, 3).toUpperCase() + "-" + rate[3], unit: "pcs", category: SUPPLIERS[rate[0]].category, gstRate: String(rate[3]) });
    itemIds.set(name, iid);
  }
  for (let i = 0; i < SUPPLIERS.length; i++) {
    await db.insert(contracts).values({ orgId: org.id, supplierId: supplierIds[i], name: `${SUPPLIERS[i].name} — FY2025-26 rate card`, startsOn: "2025-01-01", endsOn: "2026-12-31", status: "active" });
  }
  for (const [si, itemName, rate, gst, from, to] of RATES) {
    await db.insert(contractRates).values({ id: randomUUID(), orgId: org.id, supplierId: supplierIds[si], itemId: itemIds.get(itemName) || null, itemName, agreedRate: String(rate), gstRate: String(gst), validFrom: from, validTo: to });
  }
  // POs
  for (const [poNumber, si, poDate, lines] of POS) {
    const total = lines.reduce((s, [, q, , r]) => s + q * r, 0);
    const poId = randomUUID();
    await db.insert(purchaseOrders).values({ id: poId, orgId: org.id, supplierId: supplierIds[si], supplierName: SUPPLIERS[si].name, poNumber, poDate, status: "received", totalAmount: String(total) });
    for (const [desc, qty, unit, rate] of lines) {
      await db.insert(poLines).values({ id: randomUUID(), poId, itemName: desc, qty: String(qty), unit, rate: String(rate), amount: String(qty * rate) });
    }
  }
  // invoices
  for (const spec of INVS) {
    const { lineAmts, subtotal, taxTotal, grand } = compute(spec);
    const invId = randomUUID();
    await db.insert(invoices).values({
      id: invId, orgId: org.id, supplierId: supplierIds[spec.s], supplierName: SUPPLIERS[spec.s].name,
      supplierGstin: spec.gstinOverride === undefined ? SUPPLIERS[spec.s].gstin : spec.gstinOverride,
      invoiceNumber: spec.num, invoiceDate: spec.date, poNumber: spec.po || null,
      subtotal: String(subtotal), taxTotal: String(taxTotal), grandTotal: String(grand),
      status: "extracted", source: "seed", isCreditNote: !!spec.credit, taxType: spec.taxType || (SUPPLIERS[spec.s].gstin?.startsWith("29") ? "CGST+SGST" : "IGST"),
      confidence: { supplierName: 98, invoiceNumber: 99, invoiceDate: 97, grandTotal: 96, lines: 95 },
      createdBy: userIds[0],
    });
    for (let i = 0; i < spec.lines.length; i++) {
      const [desc, qty, unit, rate, tax] = spec.lines[i];
      await db.insert(invoiceLines).values({ id: randomUUID(), invoiceId: invId, description: desc, qty: String(qty), unit, rate: String(rate), taxRate: String(tax), amount: String(lineAmts[i]) });
    }
  }
  await db.insert(activityLog).values({ id: randomUUID(), orgId: org.id, userId: userIds[0], userName: "Aarav Mehta", action: "seed.created", entity: "organization", entityId: org.id, details: { invoices: INVS.length } });
  await runAuditForOrg(org.id, userIds[0]);
  // Preset a realistic review trail so Recovered/Confirmed KPIs are populated in the demo
  const seededFindings = await db.select().from(findings).where(eq(findings.orgId, org.id)).orderBy(findings.amountImpact);
  const byType = (t: string) => seededFindings.filter((f) => f.type === t);
  const arithmetic = byType("arithmetic")[0];
  if (arithmetic) await db.update(findings).set({ status: "recovered", recoveredAmount: arithmetic.amountImpact }).where(eq(findings.id, arithmetic.id));
  const gst = byType("gst_error")[0];
  if (gst) await db.update(findings).set({ status: "confirmed" }).where(eq(findings.id, gst.id));
  const creep = byType("price_creep")[0];
  if (creep) await db.update(findings).set({ status: "dismissed", dismissReason: "Rate revision approved by purchase head — revision note on file" }).where(eq(findings.id, creep.id));
  return true;
}
