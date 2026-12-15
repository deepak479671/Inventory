import { Router } from 'express';
import crypto from 'crypto';
import { Bill, Counter, Customer, Product, Service, StockEntry } from '../models.js';
import { HttpError, wrap } from '../middleware.js';
import { applyDiscount, priceLine, r2, settle } from '../calc.js';
import { getShop } from './settings.js';
import { fyCounter, fyOf, invoiceLabel } from '../invoiceNo.js';

const router = Router();
const sid = String;

async function resolveCustomer(c = {}, old) {
  if (c.kind === 'registered') {
    const doc = c.id ? await Customer.findById(c.id) : null;
    if (doc) return { kind: 'registered', customerId: doc._id, name: doc.name, phone: doc.phone, gstin: doc.gstin, address: doc.address };
    const prev = old?.toObject().customer; // customer deleted since the bill was made: keep the saved snapshot
    if (prev?.kind === 'registered' && sid(prev.customerId) === sid(c.id)) return prev;
    throw new HttpError(400, 'Select a registered customer');
  }
  // explicit blanks so switching a bill from registered to walk-in clears the old GSTIN / address
  return { kind: 'walkin', customerId: null, name: String(c.name || '').trim(), phone: String(c.phone || '').replace(/[^\d+]/g, ''), gstin: '', address: '' };
}

function parseDiscount(d = {}) {
  const type = d.type === 'percent' ? 'percent' : 'amount', value = Number(d.value) || 0;
  if (value < 0 || (type === 'percent' && value > 100)) throw new HttpError(400, 'Invalid discount');
  return { type, value };
}
/** Applies the bill discount to priced lines and returns everything that must be saved on the bill. */
function withDiscount(lines, input) {
  const disc = parseDiscount(input), priced = applyDiscount(lines, disc);
  if (disc.type === 'amount' && disc.value > priced.gross) throw new HttpError(400, 'Discount cannot exceed the bill total');
  return { items: priced.lines, ...totals(priced.lines), discountType: disc.type, discountValue: disc.value, discount: priced.discount, grossTotal: priced.gross };
}

const MODES = ['cash', 'upi', 'card'];
export { settle }; // lives in calc.js so the seed script uses the very same rule
/** What is received while creating the bill: { status: 'paid'|'partial'|'pending', amount?, mode }. */
export function parsePayment(p = {}, total, customer = {}) {
  const mode = MODES.includes(p.mode) ? p.mode : 'cash', status = ['paid', 'partial', 'pending'].includes(p.status) ? p.status : 'paid';
  const amount = status === 'paid' ? total : status === 'pending' ? 0 : r2(Number(p.amount) || 0);
  if (status === 'partial' && !(amount > 0 && amount < total)) throw new HttpError(400, 'For a partial payment enter an amount above 0 and below the bill total');
  if (amount < total && customer.kind !== 'registered' && !customer.name && !customer.phone) throw new HttpError(400, 'Add the customer name or phone (or pick a registered customer) so the balance can be followed up');
  return { mode, payments: amount > 0 ? [{ amount, mode, note: '', at: new Date() }] : [] };
}

function checkPayment(mode) { if (!['cash', 'upi', 'card'].includes(mode)) throw new HttpError(400, 'Invalid payment mode'); }

const isSvc = (l) => l.kind === 'service';
const label = (b) => b.invoiceNumber || `#${b.invoiceNo}`;
const lineKey = (l) => (isSvc(l) ? `s:${l.service}` : `p:${l.product}`);

/**
 * Validates cart items (products and services) and prices them.
 * Item shapes: { product, qty, price? }  or  { kind: 'service', service, qty, price? }.
 * When editing, GST rate and unit cost stay as originally billed.
 */
export async function buildLines(items, inclusive, old) {
  if (!Array.isArray(items) || !items.length) throw new HttpError(400, 'Add at least one item');
  const wanted = new Map(); // merge duplicate lines; optional per-line rate (for discounts)
  for (const it of items) {
    const svc = it.kind === 'service', id = sid(svc ? it.service : it.product), key = `${svc ? 's' : 'p'}:${id}`, prev = wanted.get(key) || { qty: 0 };
    const desc = it.description === undefined ? undefined : String(it.description).trim().slice(0, 300); // free text: serial no., warranty…
    const qty = Number(it.qty);
    if (!(qty > 0)) throw new HttpError(400, 'Invalid quantity');
    const rate = it.price === undefined || it.price === null || it.price === '' ? undefined : Number(it.price);
    if (rate !== undefined && !(rate >= 0)) throw new HttpError(400, 'Invalid price');
    wanted.set(key, { svc, id, qty: prev.qty + qty, rate: prev.rate ?? rate, desc: prev.desc || desc });
  }
  const idsOf = (svc) => [...wanted.values()].filter((w) => w.svc === svc).map((w) => w.id);
  const [products, services] = await Promise.all([Product.find({ _id: { $in: idsOf(false) } }).populate('gst'), Service.find({ _id: { $in: idsOf(true) } }).populate('gst')]);
  if (products.length + services.length !== wanted.size) throw new HttpError(400, 'One or more items not found');
  const before = new Map((old?.items || []).map((l) => [lineKey(l), l]));
  const make = (doc, svc) => {
    const key = `${svc ? 's' : 'p'}:${sid(doc._id)}`, { qty, rate, desc } = wanted.get(key), o = before.get(key);
    const price = rate ?? o?.price ?? (svc ? doc.price : doc.sellingPrice), gstRate = o ? o.gstRate : doc.gst?.rate || 0, costPrice = o ? o.cost / o.qty : doc.costPrice || 0;
    return { kind: svc ? 'service' : 'product', ...(svc ? { service: doc._id } : { product: doc._id }), hsn: (svc ? doc.sacCode : doc.hsnCode) || '', description: desc ?? o?.description ?? '', name: doc.name, unit: doc.unit, qty, price, gstRate,
      ...priceLine({ sellingPrice: price, costPrice, qty, gstRate, inclusive }) };
  };
  return [...products.map((p) => make(p, false)), ...services.map((s) => make(s, true))];
}

const totals = (lines) => {
  const sum = (k) => r2(lines.reduce((a, l) => a + l[k], 0));
  return { subtotal: sum('taxable'), gstTotal: sum('gstAmt'), total: sum('total'), costTotal: sum('cost'), profit: sum('profit') };
};

/** Applies stock changes atomically per product (delta > 0 takes stock out). Returns what was applied so it can be undone. */
async function adjustStock(deltas, names) {
  const done = [];
  try {
    for (const [id, d] of deltas) {
      if (d === 0) continue;
      const hit = await Product.updateOne(d > 0 ? { _id: id, stock: { $gte: d } } : { _id: id }, { $inc: { stock: -d } });
      if (hit.modifiedCount) done.push([id, d]);
      else if (d > 0) throw new HttpError(409, `${names.get(id) || 'Product'}: not enough stock`);
    }
  } catch (e) { await undo(done); throw e; }
  return done;
}
const undo = (done) => Promise.all(done.map(([id, d]) => Product.updateOne({ _id: id }, { $inc: { stock: d } })));

// Optional ?from=YYYY-MM-DD&to=YYYY-MM-DD (IST) so long histories can be narrowed on the server.
router.get('/bills', wrap(async (req, res) => {
  const { from, to } = req.query, ymd = /^\d{4}-\d{2}-\d{2}$/, range = {};
  if (ymd.test(from || '')) range.$gte = new Date(`${from}T00:00:00+05:30`);
  if (ymd.test(to || '')) range.$lt = new Date(new Date(`${to}T00:00:00+05:30`).getTime() + 864e5);
  res.json(await Bill.find(Object.keys(range).length ? { createdAt: range } : {}).select('-items').sort('-createdAt').limit(1000));
}));
router.get('/bills/:id', wrap(async (req, res) => {
  const bill = await Bill.findById(req.params.id);
  if (!bill) throw new HttpError(404, 'Bill not found');
  res.json(bill);
}));

router.post('/bills', wrap(async (req, res) => {
  const { items, customer = {}, paymentMode = 'cash' } = req.body;
  checkPayment(paymentMode);
  const customerSnap = await resolveCustomer(customer);
  const shop = await getShop(), inclusive = !!shop.pricesIncludeGst;
  const lines = await buildLines(items, inclusive);
  const money = withDiscount(lines, req.body.discount);
  const pay = parsePayment(req.body.payment ?? { status: 'paid', mode: paymentMode }, money.total, customerSnap); // fails early, before any stock moves
  const goods = lines.filter((l) => !isSvc(l)); // services never touch stock
  const done = await adjustStock(new Map(goods.map((l) => [sid(l.product), l.qty])), new Map(goods.map((l) => [sid(l.product), l.name])));
  let claimed = null, bill; // the FY serial is handed back if saving fails, so GST bill numbers never get gaps
  try {
    const { seq } = await Counter.findOneAndUpdate({ _id: 'invoice' }, { $inc: { seq: 1 } }, { new: true, upsert: true });
    const fy = fyOf(), { seq: serial } = await Counter.findOneAndUpdate({ _id: fyCounter(fy) }, { $inc: { seq: 1 } }, { new: true, upsert: true });
    claimed = { id: fyCounter(fy), serial };
    bill = await Bill.create({ invoiceNo: seq, invoiceNumber: invoiceLabel(shop.invoicePrefix, fy, serial), fy, serial, token: crypto.randomBytes(16).toString('hex'), paymentMode: pay.mode, pricesIncludeGst: inclusive, customer: customerSnap, ...money, payments: pay.payments, ...settle(pay.payments, money.total) });
  } catch (e) {
    await undo(done);
    if (claimed) await Counter.updateOne({ _id: claimed.id, seq: claimed.serial }, { $set: { seq: claimed.serial - 1 } });
    throw e;
  }
  try { if (goods.length) await StockEntry.insertMany(goods.map((l) => ({ product: l.product, qty: l.qty, type: 'out', note: `Bill ${label(bill)}` }))); }
  catch (e) { console.error('Stock history entry failed', e.message); } // the bill is saved and stock already reduced
  res.status(201).json(bill);
}));

/** Edit a bill: items, rates, customer, payment. Stock is corrected by the difference only. */
router.put('/bills/:id', wrap(async (req, res) => {
  const bill = await Bill.findById(req.params.id);
  if (!bill) throw new HttpError(404, 'Bill not found');
  const { items, customer = {}, paymentMode = bill.paymentMode } = req.body;
  checkPayment(paymentMode);
  const customerSnap = await resolveCustomer(customer, bill);
  const lines = await buildLines(items, !!bill.pricesIncludeGst, bill);
  const money = withDiscount(lines, req.body.discount);
  if (!bill.paymentStatus) bill.payments = [{ amount: money.total, mode: bill.paymentMode, note: '', at: bill.createdAt }]; // older bill: always settled in full
  else {
    const paid = r2(bill.payments.reduce((a, p) => a + p.amount, 0));
    if (paid > money.total + 0.004) throw new HttpError(400, `Payments received (₹${paid}) are more than the new total (₹${money.total}). Remove a payment on the bill page first.`);
  }

  const deltas = new Map(), names = new Map();
  for (const l of lines.filter((x) => !isSvc(x))) { deltas.set(sid(l.product), (deltas.get(sid(l.product)) || 0) + l.qty); names.set(sid(l.product), l.name); }
  for (const l of bill.items.filter((x) => !isSvc(x))) { deltas.set(sid(l.product), (deltas.get(sid(l.product)) || 0) - l.qty); names.set(sid(l.product), names.get(sid(l.product)) || l.name); }
  const done = await adjustStock(deltas, names);
  try {
    bill.customer = customerSnap; bill.paymentMode = paymentMode; bill.editedAt = new Date();
    Object.assign(bill, money, settle(bill.payments, money.total));
    await bill.save();
    if (done.length) await StockEntry.insertMany(done.map(([id, d]) => ({ product: id, qty: Math.abs(d), type: d > 0 ? 'out' : 'in', note: `Bill ${label(bill)} edited` })));
    res.json(bill);
  } catch (e) { await undo(done); throw e; }
}));

/** Receive a payment against a bill that still has a balance. */
router.post('/bills/:id/payments', wrap(async (req, res) => {
  const bill = await Bill.findById(req.params.id);
  if (!bill) throw new HttpError(404, 'Bill not found');
  if (!bill.paymentStatus) throw new HttpError(400, 'This bill is already fully paid');
  const amount = r2(Number(req.body.amount)), mode = req.body.mode, { balance } = settle(bill.payments, bill.total);
  if (!MODES.includes(mode)) throw new HttpError(400, 'Choose cash, UPI or card');
  if (!(amount > 0)) throw new HttpError(400, 'Enter the amount received');
  if (amount > balance + 0.004) throw new HttpError(400, `Amount is more than the balance due (₹${balance})`);
  bill.payments.push({ amount, mode, note: String(req.body.note || '').trim().slice(0, 120), at: new Date() });
  Object.assign(bill, settle(bill.payments, bill.total));
  await bill.save();
  res.status(201).json(bill);
}));

/** Remove a wrongly entered payment (the balance comes back). */
router.delete('/bills/:id/payments/:pid', wrap(async (req, res) => {
  const bill = await Bill.findById(req.params.id);
  if (!bill) throw new HttpError(404, 'Bill not found');
  const p = bill.paymentStatus ? bill.payments.id(req.params.pid) : null;
  if (!p) throw new HttpError(404, 'Payment not found');
  p.deleteOne();
  Object.assign(bill, settle(bill.payments, bill.total));
  await bill.save();
  res.json(bill);
}));

/** Delete a bill and put its items back into stock. */
router.delete('/bills/:id', wrap(async (req, res) => {
  const bill = await Bill.findById(req.params.id);
  if (!bill) throw new HttpError(404, 'Bill not found');
  const goods = bill.items.filter((l) => !isSvc(l));
  await Promise.all(goods.map((l) => Product.updateOne({ _id: l.product }, { $inc: { stock: l.qty } })));
  if (goods.length) await StockEntry.insertMany(goods.map((l) => ({ product: l.product, qty: l.qty, type: 'in', note: `Bill ${label(bill)} deleted` })));
  await bill.deleteOne();
  res.json({ ok: true });
}));

/** Public, token-protected bill for sharing with the customer. */
export const publicRouter = Router();
// NOTE: cost price and profit are excluded below — customers must never see them.
publicRouter.get('/bill/:token', wrap(async (req, res) => {
  const [bill, shop] = await Promise.all([Bill.findOne({ token: req.params.token }).select('-__v -token -costTotal -profit -items.cost -items.profit'), getShop()]);
  if (!bill) throw new HttpError(404, 'Bill not found');
  res.json({ bill, shop: { name: shop.name, address: shop.address, phone: shop.phone, email: shop.email, gstin: shop.gstin, footer: shop.footer, theme: shop.theme,
    accountHolder: shop.accountHolder, bankName: shop.bankName, accountNumber: shop.accountNumber, ifsc: shop.ifsc, branch: shop.branch, accountType: shop.accountType, upiId: shop.upiId, bankOnlyWhenDue: shop.bankOnlyWhenDue } });
}));
export default router;
