import { Router } from 'express';
import { Bill, Product } from '../models.js';
import { HttpError, wrap } from '../middleware.js';
import { billsFacet, duesFacet, productsFacet, shapeReport } from '../reportQueries.js';

const OFFSET = '+05:30', router = Router();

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
  const [start, end] = range(req.query), t0 = performance.now();
  const [[bills], [owed], [goods]] = await Promise.all([
    Bill.aggregate(billsFacet({ createdAt: { $gte: start, $lt: end } })), Bill.aggregate(duesFacet()), Product.aggregate(productsFacet())]);
  const ms = Math.round(performance.now() - t0);
  res.set('Server-Timing', `db;dur=${ms}`); // visible in the browser's Network tab -> Timing
  if (ms > 1500) console.warn(`Slow dashboard report: ${ms} ms (run "npm run bench" to see which query is slow)`);
  res.json(shapeReport(bills, owed, goods));
}));
export default router;
