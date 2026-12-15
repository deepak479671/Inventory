import { GstinCache } from './models.js';

/**
 * GSTIN -> business details, through ANY JSON GST-lookup service you sign up with (configured in .env, see .env.example):
 *   GST_LOOKUP_URL      e.g. https://api.provider.com/gstin/{gstin}      ({gstin} is replaced)  — lookup is OFF while this is empty
 *   GST_LOOKUP_METHOD   GET (default) or POST
 *   GST_LOOKUP_HEADERS  JSON, e.g. {"x-api-key":"YOUR_KEY"}
 *   GST_LOOKUP_BODY     for POST, e.g. {"gstin":"{gstin}"}
 *   GST_LOOKUP_MAP      optional JSON to say where each value sits in the response, e.g. {"legalName":"data.lgnm"}
 * Most services return either the GST-portal field names (lgnm, tradeNam, sts, dty, ctb, rgdt, pradr) or readable ones;
 * both are understood without any mapping.
 */
const CANDIDATES = {
  legalName: ['lgnm', 'legal_name_of_business', 'legalName', 'legal_name', 'legalNameOfBusiness'],
  tradeName: ['tradeNam', 'trade_name_of_business', 'tradeName', 'trade_name', 'tradeNameOfBusiness'],
  status: ['sts', 'gst_in_status', 'gstin_status', 'gstinStatus', 'status'],
  taxpayerType: ['dty', 'taxpayer_type', 'taxpayerType', 'taxpayerTypeCode'],
  constitution: ['ctb', 'constitution_of_business', 'constitutionOfBusiness', 'constitution'],
  registeredOn: ['rgdt', 'date_of_registration', 'registrationDate', 'registered_on', 'dateOfRegistration'],
  address: ['pradr.adr', 'principal_place_address', 'principalPlaceAddress', 'address', 'pradr.addr', 'pradr'],
};
const ADDR_KEYS = ['bno', 'flno', 'bnm', 'st', 'loc', 'dst', 'stcd', 'pncd'];
const get = (o, path) => path.split('.').reduce((a, k) => (a == null ? undefined : a[k]), o);
const text = (v) => (v == null ? '' : String(v).trim());
const parseJson = (s, fallback = {}) => { try { return s ? JSON.parse(s) : fallback; } catch { return fallback; } };

function addressText(v) {
  if (typeof v === 'string') return v.trim();
  if (v && typeof v === 'object') {
    const inner = v.addr || v.address || v; // GST portal keeps the parts under pradr.addr
    const parts = ADDR_KEYS.map((k) => text(inner[k])).filter(Boolean);
    return (parts.length ? parts : Object.values(inner).map(text).filter(Boolean)).join(', ');
  }
  return '';
}

/** Picks the same few facts out of whatever shape the service returns. Returns null if there is no business name in it. */
export function normalize(body, custom = parseJson(process.env.GST_LOOKUP_MAP)) {
  for (const root of [body, body?.data, body?.result, body?.response, body?.payload, body?.data?.data, body?.taxpayerInfo].filter((r) => r && typeof r === 'object')) {
    const out = {};
    for (const [field, paths] of Object.entries(CANDIDATES)) {
      for (const p of [custom[field], ...paths].filter(Boolean)) {
        const v = get(root, p), s = field === 'address' ? addressText(v) : text(typeof v === 'object' ? '' : v);
        if (s) { out[field] = s; break; }
      }
    }
    if (out.legalName || out.tradeName) return out;
  }
  return null;
}

export const lookupEnabled = () => !!process.env.GST_LOOKUP_URL;

async function fetchProvider(gstin) {
  const method = (process.env.GST_LOOKUP_METHOD || 'GET').toUpperCase(), headers = { Accept: 'application/json', ...parseJson(process.env.GST_LOOKUP_HEADERS) };
  let body;
  if (method !== 'GET') { body = (process.env.GST_LOOKUP_BODY || '{"gstin":"{gstin}"}').split('{gstin}').join(gstin); headers['Content-Type'] ??= 'application/json'; }
  const res = await fetch(process.env.GST_LOOKUP_URL.split('{gstin}').join(encodeURIComponent(gstin)), { method, headers, body, signal: AbortSignal.timeout(Number(process.env.GST_LOOKUP_TIMEOUT_MS) || 10000) });
  if (!res.ok) { // never pass the provider's own error text on — it can echo keys or internals
    throw new Error(res.status === 401 || res.status === 403 ? 'The GST lookup service rejected the API key' : res.status === 404 ? 'No details found for this GSTIN' : res.status === 429 ? 'GST lookup limit reached — try again later' : `The GST lookup service is not responding (${res.status})`);
  }
  let json = null; try { json = await res.json(); } catch { /* not JSON */ }
  const data = json && normalize(json);
  if (!data) throw new Error('No details found for this GSTIN');
  return data;
}

/** Cached for 30 days (a lookup can cost money). `refresh` skips the cache. */
export async function lookupGstin(gstin, { refresh = false } = {}) {
  if (!refresh) { const hit = await GstinCache.findById(gstin).lean(); if (hit) return { data: hit.data, source: 'cache' }; }
  const data = await fetchProvider(gstin);
  await GstinCache.updateOne({ _id: gstin }, { $set: { data, fetchedAt: new Date() } }, { upsert: true });
  return { data, source: 'api' };
}
