import { Router } from 'express';
import { Bill, Customer } from '../models.js';
import { HttpError, wrap } from '../middleware.js';
import { STATES, stateCodeOf } from '../gst.js';

const router = Router();
const GSTIN = /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/;

async function parse(b, id) {
  const name = b.name?.trim();
  if (!name) throw new HttpError(400, 'Customer name is required');
  const gstin = String(b.gstin || '').trim().toUpperCase();
  if (gstin && !GSTIN.test(gstin)) throw new HttpError(400, 'Invalid GSTIN — must be 15 characters, e.g. 27ABCDE1234F1Z5');
  if (gstin && (await Customer.exists({ gstin, _id: { $ne: id } }))) throw new HttpError(409, 'A customer with this GSTIN already exists');
  const str = (v, n = 160) => String(v ?? '').trim().slice(0, n), sc = stateCodeOf(gstin), extra = gstin ? { legalName: str(b.legalName), tradeName: str(b.tradeName), gstStatus: str(b.gstStatus, 40), taxpayerType: str(b.taxpayerType, 60), constitution: str(b.constitution, 80), registeredOn: str(b.registeredOn, 30) } : {};
  // state and PAN always come from the GSTIN itself, never from what the browser sends
  return { name, gstin, stateCode: sc, state: STATES[sc] || '', pan: gstin ? gstin.slice(2, 12) : '', legalName: '', tradeName: '', gstStatus: '', taxpayerType: '', constitution: '', registeredOn: '', ...extra, phone: String(b.phone || '').replace(/[^\d+]/g, ''), email: b.email?.trim() || '', address: b.address?.trim() || '' };
}

router.get('/customers', wrap(async (_req, res) => {
  const [customers, stats] = await Promise.all([
    Customer.find().sort('name').lean(),
    Bill.aggregate([{ $match: { 'customer.customerId': { $ne: null } } }, { $group: { _id: '$customer.customerId', bills: { $sum: 1 }, billed: { $sum: '$total' }, due: { $sum: '$balance' }, last: { $max: '$createdAt' } } }]),
  ]);
  const byId = new Map(stats.map((s) => [String(s._id), s]));
  res.json(customers.map((c) => ({ ...c, bills: byId.get(String(c._id))?.bills || 0, billed: byId.get(String(c._id))?.billed || 0, due: byId.get(String(c._id))?.due || 0, lastBill: byId.get(String(c._id))?.last || null })));
}));
router.post('/customers', wrap(async (req, res) => res.status(201).json(await Customer.create(await parse(req.body)))));
router.put('/customers/:id', wrap(async (req, res) => {
  const c = await Customer.findByIdAndUpdate(req.params.id, await parse(req.body, req.params.id), { new: true });
  if (!c) throw new HttpError(404, 'Customer not found');
  res.json(c);
}));
router.delete('/customers/:id', wrap(async (req, res) => { await Customer.findByIdAndDelete(req.params.id); res.json({ ok: true }); })); // past bills keep their snapshot
export default router;
