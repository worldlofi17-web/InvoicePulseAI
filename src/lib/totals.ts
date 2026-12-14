import Decimal from "decimal.js";

type Value = number | string;
type Line = { qty: Value; rate: Value; taxRate: Value; amount?: Value };

export function lineAmount(line: Pick<Line, "qty" | "rate">) {
  return new Decimal(line.qty || 0).times(line.rate || 0).toDecimalPlaces(2).toNumber();
}

export function totals(lines: Line[]) {
  let net = new Decimal(0), tax = new Decimal(0);
  for (const line of lines) {
    const amount = new Decimal(line.amount === "" || line.amount == null ? lineAmount(line) : line.amount);
    net = net.plus(amount);
    tax = tax.plus(amount.times(line.taxRate || 0).div(100));
  }
  tax = tax.toDecimalPlaces(2);
  return { subtotal: net.toFixed(2), taxTotal: tax.toFixed(2), grandTotal: net.plus(tax).toFixed(2) };
}
