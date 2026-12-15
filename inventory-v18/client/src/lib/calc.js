// Mirrors server/src/calc.js so the billing preview always matches the saved bill.
export const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

export function priceLine({ sellingPrice, costPrice, qty, gstRate, inclusive }) {
  const gross = sellingPrice * qty;
  let taxable, gstAmt, total;
  if (inclusive) { total = r2(gross); taxable = r2(gross / (1 + gstRate / 100)); gstAmt = r2(total - taxable); }
  else { taxable = r2(gross); gstAmt = r2((taxable * gstRate) / 100); total = r2(taxable + gstAmt); }
  const cost = r2((costPrice || 0) * qty);
  return { taxable, gstAmt, total, cost, profit: r2(taxable - cost) };
}

/** Lowest rate at which a sale still breaks even (cost is excl. GST). */
export const breakEvenRate = (costPrice, gstRate, inclusive) => (inclusive ? costPrice * (1 + gstRate / 100) : costPrice);

/** Mirrors server applyDiscount: discount reduces the payable amount, GST/profit recomputed per line pro-rata. */
export function applyDiscount(lines, { type, value } = {}) {
  const gross = r2(lines.reduce((a, l) => a + l.total, 0));
  const v = Math.max(Number(value) || 0, 0);
  const d = Math.min(type === 'percent' ? r2((gross * Math.min(v, 100)) / 100) : r2(v), gross);
  let left = d;
  const out = lines.map((l, i) => {
    const share = Math.min(l.total, i === lines.length - 1 ? left : r2((d * l.total) / (gross || 1)));
    left = r2(left - share);
    if (!share) return { ...l, gross: l.total, discount: 0 };
    const total = r2(l.total - share), taxable = r2(total / (1 + l.gstRate / 100));
    return { ...l, gross: l.total, discount: share, total, taxable, gstAmt: r2(total - taxable), profit: r2(taxable - l.cost) };
  });
  return { lines: out, gross, discount: d };
}
