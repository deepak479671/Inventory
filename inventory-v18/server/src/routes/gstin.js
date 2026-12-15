import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { HttpError, wrap } from '../middleware.js';
import { STATES, gstinValid } from '../gst.js';
import { lookupEnabled, lookupGstin } from '../gstLookup.js';

const router = Router();
const limiter = rateLimit({ windowMs: 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false, message: { message: 'Too many GSTIN lookups — wait a minute' } }); // lookups can be billed

/**
 * Always 200 for a well-formed GSTIN, so the form can degrade gracefully:
 *   lookup: 'ok' (details included) | 'off' (not configured) | 'invalid' (check digit wrong) | 'failed' (service problem, message says why)
 */
router.get('/gstin/:gstin', limiter, wrap(async (req, res) => {
  const g = String(req.params.gstin || '').trim().toUpperCase();
  if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/.test(g)) throw new HttpError(400, 'A GSTIN has 15 characters, like 27ABCDE1234F1Z5');
  const stateCode = g.slice(0, 2), base = { gstin: g, valid: gstinValid(g) && !!STATES[stateCode], stateCode, state: STATES[stateCode] || '', pan: g.slice(2, 12) };
  if (!base.valid) return res.json({ ...base, valid: false, lookup: 'invalid', message: 'This GSTIN does not pass the check-digit test — please re-check the number' });
  if (!lookupEnabled()) return res.json({ ...base, lookup: 'off', message: 'Automatic details are not set up — type the name and address yourself' });
  try { const { data, source } = await lookupGstin(g, { refresh: req.query.refresh === '1' }); res.json({ ...base, ...data, lookup: 'ok', source }); }
  catch (e) { res.json({ ...base, lookup: 'failed', message: e.message || 'Could not fetch details right now — fill them in yourself' }); }
}));
export default router;
