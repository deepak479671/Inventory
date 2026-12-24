/**
 * The Dashboard's numbers, built as THREE database round trips instead of ten.
 * Each $facet reads the matching bills once and fills several result lists from that single pass
 * (the date / balance index is used by the $match in front of it).
 */
export const TZ = 'Asia/Kolkata';
export const EMPTY_SUMMARY = { bills: 0, subtotal: 0, gstTotal: 0, total: 0, costTotal: 0, profit: 0, discount: 0, received: 0, due: 0 };

/** Bills of one day / month: summary, day-wise series, top items, GST-wise and walk-in vs registered. */
export const billsFacet = (match) => [{ $match: match }, { $facet: {
  summary: [{ $group: { _id: null, bills: { $sum: 1 }, subtotal: { $sum: '$subtotal' }, gstTotal: { $sum: '$gstTotal' }, total: { $sum: '$total' }, costTotal: { $sum: '$costTotal' }, profit: { $sum: '$profit' }, discount: { $sum: '$discount' },
    received: { $sum: { $ifNull: ['$amountPaid', '$total'] } }, due: { $sum: { $ifNull: ['$balance', 0] } } } }],
  series: [{ $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: TZ } }, bills: { $sum: 1 }, gst: { $sum: '$gstTotal' }, total: { $sum: '$total' }, profit: { $sum: '$profit' } } }, { $sort: { _id: 1 } }],
  top: [{ $unwind: '$items' }, { $group: { _id: { $ifNull: ['$items.product', '$items.service'] }, kind: { $first: '$items.kind' }, name: { $first: '$items.name' }, qty: { $sum: '$items.qty' }, total: { $sum: '$items.total' }, profit: { $sum: '$items.profit' } } }, { $sort: { qty: -1 } }, { $limit: 10 }],
  gstWise: [{ $unwind: '$items' }, { $group: { _id: '$items.gstRate', taxable: { $sum: '$items.taxable' }, gst: { $sum: '$items.gstAmt' } } }, { $sort: { _id: 1 } }],
  byCustomer: [{ $group: { _id: '$customer.kind', bills: { $sum: 1 }, total: { $sum: '$total' } } }],
} }];

/** Everything still owed, across all dates: per customer (walk-ins by name + phone) and the grand total. Uses the partial index on balance. */
export const duesFacet = () => [{ $match: { balance: { $gt: 0.004 } } }, { $facet: {
  dues: [{ $group: { _id: { $ifNull: ['$customer.customerId', { $concat: ['walkin:', { $ifNull: ['$customer.name', ''] }, '|', { $ifNull: ['$customer.phone', ''] }] }] }, name: { $first: '$customer.name' }, phone: { $first: '$customer.phone' },
    kind: { $first: '$customer.kind' }, balance: { $sum: '$balance' }, bills: { $sum: 1 }, oldest: { $min: '$createdAt' } } }, { $sort: { balance: -1 } }, { $limit: 10 }],
  outstanding: [{ $group: { _id: null, amount: { $sum: '$balance' }, bills: { $sum: 1 } } }],
} }];

/** Stock value (at cost and at selling price) and the low-stock list. */
export const productsFacet = () => [{ $facet: {
  stockValue: [{ $group: { _id: null, cost: { $sum: { $multiply: ['$stock', '$costPrice'] } }, retail: { $sum: { $multiply: ['$stock', '$sellingPrice'] } } } }],
  lowStock: [{ $match: { $expr: { $lte: ['$stock', '$lowStockAt'] } } }, { $sort: { stock: 1 } }, { $project: { name: 1, stock: 1, unit: 1 } }],
} }];

export function shapeReport(bills = {}, owed = {}, goods = {}) {
  const { _id: _a, ...summary } = bills.summary?.[0] || {}, sv = goods.stockValue?.[0], out = owed.outstanding?.[0];
  return { summary: Object.keys(summary).length ? summary : EMPTY_SUMMARY, series: bills.series || [], top: bills.top || [], gstWise: bills.gstWise || [], lowStock: goods.lowStock || [], byCustomer: bills.byCustomer || [],
    stockValue: sv ? { cost: sv.cost, retail: sv.retail } : { cost: 0, retail: 0 }, dues: owed.dues || [], outstanding: out ? { amount: out.amount, bills: out.bills } : { amount: 0, bills: 0 } };
}
