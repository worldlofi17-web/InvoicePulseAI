import { describe, it, expect } from "vitest";
import { auditInvoice, isValidGSTIN, type InvoiceIn } from "../src/lib/audit";

const rules = [
  { key: "duplicate_exact", enabled: true, tolerancePercent: 0 },
  { key: "duplicate_near", enabled: true, tolerancePercent: 0 },
  { key: "rate_mismatch", enabled: true, tolerancePercent: 2 },
  { key: "quantity_mismatch", enabled: true, tolerancePercent: 0 },
  { key: "not_on_po", enabled: true, tolerancePercent: 0 },
  { key: "arithmetic", enabled: true, tolerancePercent: 1 },
  { key: "gst_error", enabled: true, tolerancePercent: 0 },
  { key: "contract_validity", enabled: true, tolerancePercent: 0 },
  { key: "price_creep", enabled: true, tolerancePercent: 5 },
];
const base: InvoiceIn = {
  id: "inv-1", supplierName: "FreshFarms Foods Pvt Ltd", supplierGstin: "29AAECF4521F1Z6",
  invoiceNumber: "FF-1", invoiceDate: "2025-10-12", poNumber: "PO-1",
  subtotal: 8000, taxTotal: 400, grandTotal: 8400,
  lines: [{ description: "Tomato Desi", qty: 200, unit: "kg", rate: 40, taxRate: 5, amount: 8000 }],
};
const pos = [{ poNumber: "PO-1", lines: [{ itemName: "Tomato Desi", qty: 200, rate: 40, unit: "kg" }] }];
const rates = [{ supplierName: "FreshFarms Foods Pvt Ltd", itemName: "Tomato Desi", agreedRate: 40, validFrom: "2025-01-01", validTo: "2026-12-31", gstRate: 5 }];

describe("audit engine", () => {
  it("clean invoice produces no findings", () => {
    expect(auditInvoice(base, [base], pos, rates, rules, [])).toEqual([]);
  });
  it("exact duplicate: same supplier + invoice number", () => {
    const dup = { ...base, id: "inv-2", invoiceDate: "2025-10-13" };
    const f = auditInvoice(dup, [base, dup], pos, rates, rules, []);
    expect(f.some((x) => x.type === "duplicate_exact")).toBe(true);
    expect(f.find((x) => x.type === "duplicate_exact")?.amountImpact).toBe(8400);
  });
  it("near duplicate: same total within 7 days, typo number", () => {
    const near = { ...base, id: "inv-3", invoiceNumber: "FF-2", invoiceDate: "2025-10-15" };
    const original = { ...base, invoiceNumber: "FF-1" };
    // FF-2 vs FF-1 edit distance 1, same total
    const f = auditInvoice(near, [original, near], pos, rates, rules, []);
    expect(f.some((x) => x.type === "duplicate_near" || x.type === "duplicate_exact")).toBe(true);
  });
  it("rate mismatch outside tolerance flags, inside tolerance does not", () => {
    const over = { ...base, lines: [{ description: "Tomato Desi", qty: 200, unit: "kg", rate: 52, taxRate: 5, amount: 10400 }], subtotal: 10400, taxTotal: 520, grandTotal: 10920 };
    const f = auditInvoice(over, [over], pos, rates, rules, []);
    const rf = f.find((x) => x.type === "rate_mismatch");
    expect(rf).toBeTruthy(); expect(rf?.amountImpact).toBe(2400);
    const within = { ...base, lines: [{ description: "Tomato Desi", qty: 200, unit: "kg", rate: 40.5, taxRate: 5, amount: 8100 }], subtotal: 8100, taxTotal: 405, grandTotal: 8505 };
    expect(auditInvoice(within, [within], pos, rates, rules, []).some((x) => x.type === "rate_mismatch")).toBe(false);
  });
  it("quantity mismatch vs PO", () => {
    const over = { ...base, lines: [{ description: "Tomato Desi", qty: 350, unit: "kg", rate: 40, taxRate: 5, amount: 14000 }], subtotal: 14000, taxTotal: 700, grandTotal: 14700 };
    const f = auditInvoice(over, [over], pos, rates, rules, []);
    expect(f.some((x) => x.type === "quantity_mismatch")).toBe(true);
  });
  it("item not on PO", () => {
    const inv = { ...base, lines: [{ description: "Saffron 1kg", qty: 2, unit: "kg", rate: 90000, taxRate: 5, amount: 180000 }], subtotal: 180000, taxTotal: 9000, grandTotal: 189000 };
    expect(auditInvoice(inv, [inv], pos, rates, rules, []).some((x) => x.type === "not_on_po")).toBe(true);
  });
  it("arithmetic error: line sum vs subtotal", () => {
    const inv = { ...base, subtotal: 9999 };
    expect(auditInvoice(inv, [inv], pos, rates, rules, []).some((x) => x.type === "arithmetic")).toBe(true);
  });
  it("GST errors: invalid GSTIN, wrong slab", () => {
    expect(isValidGSTIN("29AAECF4521F1Z6")).toBe(true);
    expect(isValidGSTIN("36AAK6123K1Z")).toBe(false);
    const inv = { ...base, supplierGstin: "BAD", lines: [{ description: "Tomato Desi", qty: 200, unit: "kg", rate: 40, taxRate: 18, amount: 8000 }], taxTotal: 1440, grandTotal: 9440 };
    const f = auditInvoice(inv, [inv], pos, rates, rules, []);
    expect(f.filter((x) => x.type === "gst_error").length).toBeGreaterThanOrEqual(2);
  });
  it("contract validity: invoice after expiry", () => {
    const inv = { ...base, invoiceDate: "2027-02-01" };
    expect(auditInvoice(inv, [inv], pos, rates, rules, []).some((x) => x.type === "contract_validity")).toBe(true);
  });
  it("price creep over time without contract change", () => {
    const inv = { ...base, invoiceDate: "2026-03-01", lines: [{ description: "Tomato Desi", qty: 100, unit: "kg", rate: 60, taxRate: 5, amount: 6000 }], subtotal: 6000, taxTotal: 300, grandTotal: 6300 };
    const priors = [{ supplierName: base.supplierName, description: "Tomato Desi", rate: 40, invoiceDate: "2025-10-12", invoiceNumber: "FF-0" }];
    expect(auditInvoice(inv, [inv], pos, rates, rules, priors).some((x) => x.type === "price_creep" || x.type === "rate_mismatch")).toBe(true);
  });
  it("disabled rules produce no findings", () => {
    const disabled = rules.map((r) => ({ ...r, enabled: false }));
    const inv = { ...base, supplierGstin: "BAD", subtotal: 1 };
    expect(auditInvoice(inv, [inv], pos, rates, disabled, [])).toEqual([]);
  });
});

describe("stable finding identity", () => {
  it("missing GSTIN keeps the same business key when only a line rate changes", () => {
    const inv = { ...base, supplierGstin: null };
    const first = auditInvoice(inv, [inv], pos, rates, rules, []).find((f) => f.title === "Missing supplier GSTIN");
    const edited = { ...inv, lines: [{ ...inv.lines[0], rate: 41, amount: 8200 }], subtotal: 8200, taxTotal: 410, grandTotal: 8610 };
    const second = auditInvoice(edited, [edited], pos, rates, rules, []).find((f) => f.title === "Missing supplier GSTIN");
    expect(first?.key).toBe("gst_error:missing_gstin");
    expect(second?.key).toBe(first?.key);
  });
  it("separate lines produce separate rate-mismatch keys", () => {
    const inv: InvoiceIn = {
      ...base, poNumber: null,
      lines: [
        { description: "QA comparison paper", qty: 10, unit: "pcs", rate: 160, taxRate: 18, amount: 1600 },
        { description: "QA comparison board", qty: 5, unit: "pcs", rate: 250, taxRate: 18, amount: 1250 },
      ],
      subtotal: 2850, taxTotal: 513, grandTotal: 3363,
    };
    const contract = [
      { supplierName: base.supplierName, itemName: "QA comparison paper", agreedRate: 100, validFrom: "2026-01-01", validTo: "2027-12-31", gstRate: 18 },
      { supplierName: base.supplierName, itemName: "QA comparison board", agreedRate: 100, validFrom: "2026-01-01", validTo: "2027-12-31", gstRate: 18 },
    ];
    const f = auditInvoice(inv, [inv], [], contract, rules, []).filter((x) => x.type === "rate_mismatch");
    expect(f).toHaveLength(2);
    expect(new Set(f.map((x) => x.key)).size).toBe(2);
  });
});

describe("failure-mode simulations", () => {
  it("malformed / missing fields do not crash the engine", () => {
    const weird: InvoiceIn = { id: "x", supplierName: "?", invoiceNumber: "", invoiceDate: null, subtotal: 0, taxTotal: 0, grandTotal: 0, lines: [] };
    expect(() => auditInvoice(weird, [weird], [], [], rules, [])).not.toThrow();
  });
  it("cross-tenant shaped data: supplier rates of another supplier do not match", () => {
    const otherRates = [{ supplierName: "Someone Else", itemName: "Tomato Desi", agreedRate: 1, validFrom: "2025-01-01", validTo: "2026-12-31", gstRate: 5 }];
    const f = auditInvoice(base, [base], pos, otherRates, rules, []);
    expect(f.some((x) => x.type === "rate_mismatch")).toBe(false);
  });
});
