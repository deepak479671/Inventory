import { Router } from 'express';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import rateLimit from 'express-rate-limit';
import cfg from '../config.js';
import { HttpError, wrap } from '../middleware.js';

const digest = (s) => crypto.createHash('sha256').update(String(s ?? '')).digest();
const same = (a, b) => crypto.timingSafeEqual(digest(a), digest(b));
const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false, message: { message: 'Too many attempts, try later' } });

const router = Router();
router.post('/login', limiter, wrap(async (req, res) => {
  const okEmail = same(req.body?.email, cfg.adminEmail), okPass = same(req.body?.password, cfg.adminPassword);
  if (!(okEmail && okPass)) throw new HttpError(401, 'Invalid email or password');
  res.json({ token: jwt.sign({ role: 'admin' }, cfg.jwtSecret, { expiresIn: '7d' }) });
}));
export default router;
