import { expect, test } from "vitest";
import { totals, lineAmount } from "../src/lib/totals";
test("rounds half paise and preserves explicit zero", () => {
  expect(lineAmount({qty: 0.5, rate: 2.01})).toBe(1.01);
  expect(totals([{qty:1,rate:50,taxRate:18,amount:0}]).grandTotal).toBe("0.00");
});
test("mixed GST with fractional quantity", () => {
  expect(totals([{qty:"1.5",rate:"100",taxRate:18},{qty:2, rate:25, taxRate:5}]))
    .toEqual({subtotal:"200.00", taxTotal:"29.50", grandTotal:"229.50"});
});
