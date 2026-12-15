import jwt from 'jsonwebtoken';
import cfg from './config.js';

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

/** Forwards async errors to the central error handler. */
export const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

export const pick = (obj = {}, keys) => Object.fromEntries(keys.filter((k) => obj[k] !== undefined).map((k) => [k, obj[k]]));

export const requireAuth = (req, _res, next) => {
  try { jwt.verify((req.headers.authorization || '').replace(/^Bearer /, ''), cfg.jwtSecret); next(); }
  catch { next(new HttpError(401, 'Unauthorized')); }
};

export const notFound = (_req, _res, next) => next(new HttpError(404, 'Not found'));

// eslint-disable-next-line no-unused-vars
export const errorHandler = (err, _req, res, _next) => {
  if (res.headersSent) { console.error('Error after the response had started:', err.message); return res.end(); } // e.g. a failure half-way through a streamed Excel file
  const status = err.status || (['ValidationError', 'CastError'].includes(err.name) ? 400 : 500);
  if (status === 500) console.error(err);
  res.status(status).json({ message: status === 500 ? 'Something went wrong' : err.message });
};
