import { Router } from 'express';
import { Service } from '../models.js';
import { HttpError, wrap } from '../middleware.js';

const router = Router();

function parse(b) {
  const name = b.name?.trim(), price = Number(b.price), costPrice = Number(b.costPrice || 0);
  if (!name) throw new HttpError(400, 'Service name is required');
  if (!(price >= 0) || !(costPrice >= 0)) throw new HttpError(400, 'Enter a valid price and cost');
  return { name, sacCode: b.sacCode?.trim() || '', description: b.description?.trim() || '', unit: b.unit?.trim() || 'job', price, costPrice, gst: b.gst || null };
}

router.get('/services', wrap(async (_req, res) => res.json(await Service.find().populate('gst').sort('name'))));
router.post('/services', wrap(async (req, res) => res.status(201).json(await Service.create(parse(req.body)))));
router.put('/services/:id', wrap(async (req, res) => {
  const s = await Service.findByIdAndUpdate(req.params.id, parse(req.body), { new: true });
  if (!s) throw new HttpError(404, 'Service not found');
  res.json(s);
}));
router.delete('/services/:id', wrap(async (req, res) => { await Service.findByIdAndDelete(req.params.id); res.json({ ok: true }); })); // old bills keep their own copy
export default router;
