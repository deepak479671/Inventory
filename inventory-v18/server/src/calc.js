export const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

/**
 * Price one bill line.
 * inclusive=false: rate is excl. GST, GST is added on top.
 * inclusive=true : rate already contains GST, taxable value is backed out.
 * profit = taxable value − purchase cost (cost price is treated as excl. GST).
 */
export function priceLine({ sellingPrice, costPrice, qty, gstRate, inclusive }) {
  const gross = sellingPrice * qty;
  let taxable, gstAmt, total;
  if (inclusive) { total = r2(gross); taxable = r2(gross / (1 + gstRate / 100)); gstAmt = r2(total - taxable); }
  else { taxable = r2(gross); gstAmt = r2((taxable * gstRate) / 100); total = r2(taxable + gstAmt); }
  const cost = r2((costPrice || 0) * qty);
  return { taxable, gstAmt, total, cost, profit: r2(taxable - cost) };
}

/**
 * Bill-level discount. It reduces the amount the customer pays; GST and profit are recomputed per line
 * (discount is shared across lines in proportion to their totals), so GST slabs stay correct.
 */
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

/** Totals from the payment list: how much is received, what is still due, and the resulting status. */
export function settle(payments, total) {
  const amountPaid = r2(payments.reduce((a, p) => a + p.amount, 0)), due = r2(total - amountPaid), balance = due > 0.004 ? due : 0;
  return { amountPaid, balance, paymentStatus: balance === 0 ? 'paid' : amountPaid > 0 ? 'partial' : 'pending' };
}
