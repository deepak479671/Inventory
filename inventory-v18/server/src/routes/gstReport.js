import { Router } from 'express';
import { Bill, Product, Service } from '../models.js';
import { HttpError, wrap } from '../middleware.js';
import { gstReportBuilder, STATES, stateCodeOf } from '../gst.js';
import { writeReportWorkbook } from '../gstExcel.js';
import { getShop } from './settings.js';

const router = Router(), YMD = /^\d{4}-\d{2}-\d{2}$/, B2B_ON_SCREEN = 500;

async function prepare({ from, to }) {
  if (!YMD.test(from || '') || !YMD.test(to || '') || from > to) throw new HttpError(400, 'Choose a valid from and to date');
  const start = new Date(`${from}T00:00:00+05:30`), end = new Date(new Date(`${to}T00:00:00+05:30`).getTime() + 864e5);
  if ((end - start) / 864e5 > 400) throw new HttpError(400, 'Please choose a period of at most 13 months');
  const filter = { createdAt: { $gte: start, $lt: end } }, shop = await getShop();

  // older bills have no HSN snapshot: fall back to the item's current HSN / SAC code
  const miss = await Bill.aggregate([{ $match: filter }, { $unwind: '$items' }, { $match: { 'items.hsn': { $in: [null, ''] } } }, { $group: { _id: { s: '$items.service', p: '$items.product' } } }]);
  const [prods, svcs] = await Promise.all([
    Product.find({ _id: { $in: miss.map((m) => m._id.p).filter(Boolean) } }).select('hsnCode').lean(),
    Service.find({ _id: { $in: miss.map((m) => m._id.s).filter(Boolean) } }).select('sacCode').lean()]);
  const hsnByKey = new Map([...prods.map((p) => [`p:${p._id}`, p.hsnCode]), ...svcs.map((s) => [`s:${s._id}`, s.sacCode])]);
  const sc = stateCodeOf(shop.gstin);
  return { filter, hsnByKey, period: { from, to }, shop: { name: shop.name, gstin: shop.gstin || '', stateCode: sc, state: STATES[sc] || '' }, gstin: shop.gstin };
}
/** Every bill of the range, oldest first, read through a cursor in small batches (no limit, flat memory). */
const eachBill = async (filter, fn) => { for await (const b of Bill.find(filter).sort('createdAt').lean().cursor({ batchSize: 500 })) await fn(b); };

router.get('/gst-report', wrap(async (req, res) => {
  const p = await prepare(req.query), builder = gstReportBuilder({ shopGstin: p.gstin, hsnByKey: p.hsnByKey }), b2b = [];
  await eachBill(p.filter, (bill) => { const r = builder.add(bill); if (r.invoice.type === 'B2B' && b2b.length < B2B_ON_SCREEN) b2b.push(r.invoice); });
  res.json({ period: p.period, shop: p.shop, generatedAt: new Date().toISOString(), ...builder.finish(), b2b });
}));

router.get('/gst-report/export', wrap(async (req, res) => {
  const p = await prepare(req.query), builder = gstReportBuilder({ shopGstin: p.gstin, hsnByKey: p.hsnByKey });
  await eachBill(p.filter, (bill) => builder.add(bill)); // pass 1: totals only (small)
  res.set({ 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': 'attachment; filename="gst-report.xlsx"', 'Cache-Control': 'no-store' });
  await writeReportWorkbook(res, { period: p.period, shop: p.shop, generatedAt: new Date().toISOString(), ...builder.finish() }, (fn) => eachBill(p.filter, fn), { shopState: p.shop.stateCode, hsnByKey: p.hsnByKey });
}));
export default router;
