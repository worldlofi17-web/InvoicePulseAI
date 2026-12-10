import { describe, it, expect } from "vitest";
import { parseCSV, pick, matchSupplierByName } from "../src/lib/csv";

describe("CSV parsing", () => {
  it("handles a UTF-8 BOM and the contract rate card headers", () => {
    const text = "\uFEFFsupplier_name,item_name,agreed_rate,gst_rate,valid_from,valid_to\r\nQA TEST ONLY - Synthetic Supplies,QA comparison paper,100,18,2026-01-01,2027-12-31\r\n";
    const rows = parseCSV(text);
    expect(rows).toHaveLength(1);
    expect(pick(rows[0], "supplier_name")).toBe("QA TEST ONLY - Synthetic Supplies");
    expect(pick(rows[0], "item_name")).toBe("QA comparison paper");
    expect(pick(rows[0], "agreed_rate")).toBe("100");
    expect(pick(rows[0], "gst_rate")).toBe("18");
  });

  it("handles quoted fields containing commas", () => {
    const rows = parseCSV('supplier_name,item_name,agreed_rate\n"Supplies, QA",Paper,100\n');
    expect(rows[0].supplier_name).toBe("Supplies, QA");
    expect(rows[0].item_name).toBe("Paper");
  });

  it("matches supplier names case-insensitively and ignores extra whitespace", () => {
    const suppliers = [{ id: "1", name: "QA TEST ONLY - Synthetic Supplies" }, { id: "2", name: "Other" }];
    expect(matchSupplierByName(suppliers, "  qa test only -   synthetic supplies ")[0]?.id).toBe("1");
    expect(matchSupplierByName(suppliers, "Missing supplier")).toHaveLength(0);
  });
});
