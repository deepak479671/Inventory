import { Router } from 'express';
import { Bill, Product } from '../models.js';
import { HttpError, wrap } from '../middleware.js';

const TZ = 'Asia/Kolkata', OFFSET = '+05:30';
const router = Router();

function range({ type, date, month }) {
  if (type === 'monthly' && /^\d{4}-\d{2}$/.test(month)) {
    const [y, m] = month.split('-').map(Number), next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
    return [new Date(`${month}-01T00:00:00${OFFSET}`), new Date(`${next}-01T00:00:00${OFFSET}`)];
  }
  if (type === 'daily' && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
    const s = new Date(`${date}T00:00:00${OFFSET}`);
    return [s, new Date(s.getTime() + 864e5)];
  }
  throw new HttpError(400, 'Provide type=daily&date=YYYY-MM-DD or type=monthly&month=YYYY-MM');
}

router.get('/reports', wrap(async (req, res) => {
  const [start, end] = range(req.query), $match = { createdAt: { $gte: start, $lt: end } };
  const byItem = (g) => [{ $match }, { $unwind: '$items' }, { $group: g }];
  const [[summary], series, top, gstWise, lowStock, byCustomer, [stockValue], dues, [outstanding]] = await Promise.all([
    Bill.aggregate([{ $match }, { $group: { _id: null, bills: { $sum: 1 }, subtotal: { $sum: '$subtotal' }, gstTotal: { $sum: '$gstTotal' }, total: { $sum: '$total' }, costTotal: { $sum: '$costTotal' }, profit: { $sum: '$profit' }, discount: { $sum: '$discount' }, received: { $sum: { $ifNull: ['$amountPaid', '$total'] } }, due: { $sum: { $ifNull: ['$balance', 0] } } } }]),
    Bill.aggregate([{ $match }, { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: TZ } }, bills: { $sum: 1 }, gst: { $sum: '$gstTotal' }, total: { $sum: '$total' }, profit: { $sum: '$profit' } } }, { $sort: { _id: 1 } }]),
    Bill.aggregate([...byItem({ _id: { $ifNull: ['$items.product', '$items.service'] }, kind: { $first: '$items.kind' }, name: { $first: '$items.name' }, qty: { $sum: '$items.qty' }, total: { $sum: '$items.total' }, profit: { $sum: '$items.profit' } }), { $sort: { qty: -1 } }, { $limit: 10 }]),
    Bill.aggregate([...byItem({ _id: '$items.gstRate', taxable: { $sum: '$items.taxable' }, gst: { $sum: '$items.gstAmt' } }), { $sort: { _id: 1 } }]),
    Product.find({ $expr: { $lte: ['$stock', '$lowStockAt'] } }).select('name stock unit').sort('stock'),
    Bill.aggregate([{ $match }, { $group: { _id: '$customer.kind', bills: { $sum: 1 }, total: { $sum: '$total' } } }]),
    Product.aggregate([{ $group: { _id: null, cost: { $sum: { $multiply: ['$stock', '$costPrice'] } }, retail: { $sum: { $multiply: ['$stock', '$sellingPrice'] } } } }]),
    // everything still owed, across all dates, grouped per customer (walk-ins by name + phone)
    Bill.aggregate([{ $match: { balance: { $gt: 0.004 } } }, { $group: { _id: { $ifNull: ['$customer.customerId', { $concat: ['walkin:', { $ifNull: ['$customer.name', ''] }, '|', { $ifNull: ['$customer.phone', ''] }] }] }, name: { $first: '$customer.name' }, phone: { $first: '$customer.phone' }, kind: { $first: '$customer.kind' }, balance: { $sum: '$balance' }, bills: { $sum: 1 }, oldest: { $min: '$createdAt' } } }, { $sort: { balance: -1 } }, { $limit: 10 }]),
    Bill.aggregate([{ $match: { balance: { $gt: 0.004 } } }, { $group: { _id: null, amount: { $sum: '$balance' }, bills: { $sum: 1 } } }]),
  ]);
  res.json({ summary: summary || { bills: 0, subtotal: 0, gstTotal: 0, total: 0, costTotal: 0, profit: 0, discount: 0, received: 0, due: 0 }, series, top, gstWise, lowStock, byCustomer, stockValue: stockValue || { cost: 0, retail: 0 }, dues, outstanding: outstanding || { amount: 0, bills: 0 } });
}));
export default router;
