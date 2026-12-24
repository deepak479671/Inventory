import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import cfg from './config.js';
import { requireAuth, notFound, errorHandler } from './middleware.js';
import authRouter from './routes/auth.js';
import settingsRouter from './routes/settings.js';
import inventoryRouter from './routes/inventory.js';
import billingRouter, { publicRouter } from './routes/billing.js';
import customersRouter from './routes/customers.js';
import servicesRouter from './routes/services.js';
import gstinRouter from './routes/gstin.js';
import gstReportRouter from './routes/gstReport.js';
import reportsRouter from './routes/reports.js';

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1); // behind Render's proxy: use the real client IP (needed for login rate limiting)
app.use(helmet({ contentSecurityPolicy: false }));
app.use(compression()); // JSON lists shrink about 5x on the wire (Excel files are left alone: already zipped)
// CLIENT_ORIGIN: comma-separated list of allowed site URLs, e.g. https://my-shop.vercel.app,https://shop.mydomain.com
const origins = cfg.clientOrigin.split(',').map((o) => o.trim().replace(/\/+$/, '')).filter(Boolean);
if (origins.length) app.use(cors({ origin: origins }));
app.use(express.json({ limit: '200kb' }));

app.get('/api/health', (_req, res) => res.json({ ok: true })); // for uptime checks / Render health check
app.use('/api/auth', authRouter);
app.use('/api/public', publicRouter);
app.use('/api', requireAuth, settingsRouter, inventoryRouter, billingRouter, customersRouter, servicesRouter, gstinRouter, gstReportRouter, reportsRouter);
app.use('/api', notFound);

// Single-deployment mode: serve the built React app (SPA fallback keeps /b/<token> links working).
const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../client/dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

app.use(errorHandler);
export default app;
