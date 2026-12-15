import 'dotenv/config';

for (const k of ['MONGO_URI', 'JWT_SECRET', 'ADMIN_EMAIL', 'ADMIN_PASSWORD']) {
  if (!process.env[k]) { console.error(`Missing required env variable: ${k}`); process.exit(1); }
}

export default Object.freeze({
  port: Number(process.env.PORT) || 5000,
  mongoUri: process.env.MONGO_URI,
  jwtSecret: process.env.JWT_SECRET,
  adminEmail: process.env.ADMIN_EMAIL,
  adminPassword: process.env.ADMIN_PASSWORD,
  clientOrigin: process.env.CLIENT_ORIGIN || '',
  isProd: process.env.NODE_ENV === 'production',
});
