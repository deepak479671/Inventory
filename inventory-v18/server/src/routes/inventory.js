import { Router } from 'express';
import { Product, StockEntry } from '../models.js';
import { HttpError, wrap } from '../middleware.js';

const router = Router();

function parseProduct(b) {
  const costPrice = Number(b.costPrice), sellingPrice = Number(b.sellingPrice);
  if (!b.name?.trim()) throw new HttpError(400, 'Product name is required');
  if (!(costPrice >= 0) || !(sellingPrice >= 0)) throw new HttpError(400, 'Enter valid purchase and selling prices');
  return { name: b.name.trim(), sku: b.sku?.trim() || '', hsnCode: b.hsnCode?.trim() || '', unit: b.unit?.trim() || 'pcs', costPrice, sellingPrice, lowStockAt: Number(b.lowStockAt) || 0, gst: b.gst || null };
}

router.get('/products', wrap(async (_req, res) => res.json(await Product.find().populate('gst').sort('name'))));
router.post('/products', wrap(async (req, res) => {
  const stock = Math.max(0, Number(req.body.stock) || 0);
  const p = await Product.create({ ...parseProduct(req.body), stock });
  if (stock > 0) await StockEntry.create({ product: p._id, qty: stock, type: 'in', note: 'Opening stock' });
  res.status(201).json(p);
}));
router.put('/products/:id', wrap(async (req, res) => { // stock is never edited here — only via /stock and billing
  const p = await Product.findByIdAndUpdate(req.params.id, parseProduct(req.body), { new: true });
  if (!p) throw new HttpError(404, 'Product not found');
  res.json(p);
}));
router.delete('/products/:id', wrap(async (req, res) => { await Product.findByIdAndDelete(req.params.id); res.json({ ok: true }); }));

router.get('/stock', wrap(async (_req, res) => res.json(await StockEntry.find().populate('product', 'name unit').sort('-createdAt').limit(200))));
router.post('/stock', wrap(async (req, res) => {
  const { product, note, type = 'in' } = req.body, qty = Number(req.body.qty);
  if (!['in', 'out'].includes(type) || !(qty > 0)) throw new HttpError(400, 'Valid type and quantity required');
  const out = type === 'out';
  const hit = await Product.updateOne(out ? { _id: product, stock: { $gte: qty } } : { _id: product }, { $inc: { stock: out ? -qty : qty } });
  if (!hit.modifiedCount) throw new HttpError(409, 'Product not found or not enough stock');
  res.status(201).json(await StockEntry.create({ product, qty, type, note }));
}));
export default router;

