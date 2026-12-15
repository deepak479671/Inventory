import mongoose from 'mongoose';
import cfg from './config.js';
import app from './app.js';

try {
  await mongoose.connect(cfg.mongoUri, { serverSelectionTimeoutMS: 15000 });
  app.listen(cfg.port, () => console.log(`API running on http://localhost:${cfg.port}`));
} catch (e) { console.error('Startup failed:', e.message); process.exit(1); }
