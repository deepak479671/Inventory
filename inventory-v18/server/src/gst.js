import { r2 } from './calc.js';

/** GST state codes (first two digits of a GSTIN). */
export const STATES = {
  '01': 'Jammu & Kashmir', '02': 'Himachal Pradesh', '03': 'Punjab', '04': 'Chandigarh', '05': 'Uttarakhand', '06': 'Haryana', '07': 'Delhi', '08': 'Rajasthan', '09': 'Uttar Pradesh',
  '10': 'Bihar', '11': 'Sikkim', '12': 'Arunachal Pradesh', '13': 'Nagaland', '14': 'Manipur', '15': 'Mizoram', '16': 'Tripura', '17': 'Meghalaya', '18': 'Assam', '19': 'West Bengal',
  '20': 'Jharkhand', '21': 'Odisha', '22': 'Chhattisgarh', '23': 'Madhya Pradesh', '24': 'Gujarat', '26': 'Dadra & Nagar Haveli and Daman & Diu', '27': 'Maharashtra', '29': 'Karnataka',
  '30': 'Goa', '31': 'Lakshadweep', '32': 'Kerala', '33': 'Tamil Nadu', '34': 'Puducherry', '35': 'Andaman & Nicobar Islands', '36': 'Telangana', '37': 'Andhra Pradesh', '38': 'Ladakh', '97': 'Other Territory',
};
export const stateCodeOf = (gstin) => { const c = String(gstin || '').trim().slice(0, 2); return STATES[c] ? c : ''; };

const CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
/** Format + check-digit validation of a 15-character GSTIN. */
export function gstinValid(g) {
  g = String(g || '').trim().toUpperCase();
  if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/.test(g)) return false;
  let sum = 0;
  for (let i = 0; i < 14; i++) { const v = CHARS.indexOf(g[i]) * (i % 2 === 0 ? 1 : 2); sum += Math.floor(v / 36) + (v % 36); }
  return CHARS[(36 - (sum % 36)) % 36] === g[14];
}

const UQC = { pcs: 'PCS', piece: 'PCS', nos: 'NOS', kg: 'KGS', gm: 'GMS', bag: 'BAG', box: 'BOX', mtr: 'MTR', m: 'MTR', ltr: 'LTR', l: 'LTR', 'sq ft': 'SQF', sqft: 'SQF', pair: 'PRS', set: 'SET', roll: 'ROL', bundle: 'BDL', ton: 'TON', dozen: 'DOZ', pack: 'PAC', bottle: 'BTL', can: 'CAN' };
const uqc = (u) => UQC[String(u || '').trim().toLowerCase()] || 'OTH';
export const dayIST = (d) => new Date(new Date(d).getTime() + 5.5 * 3600e3).toISOString().slice(0, 10);
const TAX = ['taxable', 'cgst', 'sgst', 'igst'];
const sum = (arr, k) => r2(arr.reduce((a, x) => a + (x[k] || 0), 0));

/**
 * Turns ONE bill into its GST rows: the invoice row, the invoice x rate rows and the HSN pieces.
 * Pure and stateless, so a year of bills can be streamed through it without holding them in memory.
 * Tax is CGST+SGST when the place of supply is the shop's state, IGST when the customer's GSTIN is in another state.
 */
export function rowsOfBill(b, { shopState = '', hsnByKey = new Map() } = {}) {
  const no = b.invoiceNumber || `#${b.invoiceNo}`, gstin = String(b.customer?.gstin || '').trim().toUpperCase(), b2b = !!gstin;
  const pos = stateCodeOf(gstin) || shopState, inter = !!(shopState && pos && pos !== shopState);
  const byRate = new Map(), hsnLines = []; let noHsn = 0;
  for (const l of b.items || []) {
    const rate = Number(l.gstRate) || 0, g = byRate.get(rate) || { taxable: 0, tax: 0 };
    g.taxable += l.taxable || 0; g.tax += l.gstAmt || 0; byRate.set(rate, g);
    const code = String(l.hsn || hsnByKey.get(l.kind === 'service' ? `s:${l.service}` : `p:${l.product}`) || '').trim();
    if (!code) noHsn++;
    hsnLines.push({ code, rate, name: l.name, unit: l.unit, qty: l.qty || 0, taxable: l.taxable || 0, value: l.total || 0, tax: l.gstAmt || 0 });
  }
  const date = dayIST(b.createdAt), customer = b.customer?.name || (b2b ? '' : 'Walk-in / unregistered');
  const lines = [...byRate].sort((a, c) => a[0] - c[0]).map(([rate, g]) => {
    const tax = r2(g.tax), cgst = inter ? 0 : r2(tax / 2);
    return { invoiceNo: no, date, customer, gstin, type: b2b ? 'B2B' : 'B2C', posCode: pos, pos: STATES[pos] || '', rate, taxable: r2(g.taxable), cgst, sgst: inter ? 0 : r2(tax - cgst), igst: inter ? tax : 0 };
  });
  const invoice = { invoiceNo: no, date, customer, gstin, type: b2b ? 'B2B' : 'B2C', posCode: pos, pos: STATES[pos] || '', inter,
    rates: lines.map((r) => `${r.rate}%`).join(', '), ...Object.fromEntries(TAX.map((k) => [k, sum(lines, k)])), value: r2(b.total || 0) };
  invoice.tax = r2(invoice.cgst + invoice.sgst + invoice.igst);
  return { no, invoice, lines, hsnLines, inter, noHsn, badGstin: b2b && !gstinValid(gstin), regNoGstin: !b2b && b.customer?.kind === 'registered' };
}

/**
 * Running totals for a GSTR-1 style report. Call add(bill) for every bill (in any amount — memory stays flat),
 * then finish(). Rate-wise, B2B/B2C and the summary are all summed from the same invoice-rate rows, so they always reconcile.
 */
export function gstReportBuilder({ shopGstin = '', hsnByKey = new Map() } = {}) {
  const ctx = { shopState: stateCodeOf(shopGstin), hsnByKey };
  const KEYS = [...TAX, 'tax', 'value'], bump = (acc, row, keys) => { for (const k of keys) acc[k] = r2((acc[k] || 0) + row[k]); };
  const tot = { invoices: 0, b2bInvoices: 0, b2cInvoices: 0, taxable: 0, cgst: 0, sgst: 0, igst: 0, tax: 0, value: 0 };
  const b2bTot = { taxable: 0, cgst: 0, sgst: 0, igst: 0, tax: 0, value: 0 };
  const rates = new Map(), b2c = new Map(), hsn = new Map(), warn = { bad: [], badN: 0, regN: 0, noHsn: 0 };
  return {
    add(bill) {
      const r = rowsOfBill(bill, ctx), inv = r.invoice;
      tot.invoices++; tot[inv.type === 'B2B' ? 'b2bInvoices' : 'b2cInvoices']++;
      bump(tot, inv, KEYS); if (inv.type === 'B2B') bump(b2bTot, inv, KEYS);
      for (const l of r.lines) {
        const rt = rates.get(l.rate) || { rate: l.rate }; bump(rt, l, TAX); rates.set(l.rate, rt);
        if (l.type === 'B2C') { const k = `${l.posCode}|${l.rate}`, c = b2c.get(k) || { posCode: l.posCode, pos: l.pos, rate: l.rate }; bump(c, l, TAX); b2c.set(k, c); }
      }
      for (const h of r.hsnLines) {
        const k = `${h.code}|${h.rate}`, x = hsn.get(k) || { hsn: h.code, rate: h.rate, names: new Set(), uqc: uqc(h.unit), qty: 0, taxable: 0, value: 0, igst: 0, intra: 0 };
        x.names.add(h.name); x.qty += h.qty; x.taxable += h.taxable; x.value += h.value; x[r.inter ? 'igst' : 'intra'] += h.tax; hsn.set(k, x);
      }
      warn.noHsn += r.noHsn;
      if (r.badGstin) { warn.badN++; if (warn.bad.length < 8) warn.bad.push(r.no); }
      if (r.regNoGstin) warn.regN++;
      return r;
    },
    finish() {
      const withTax = (r) => ({ ...r, tax: r2(r.cgst + r.sgst + r.igst) });
      const rateWise = [...rates.values()].sort((a, b) => a.rate - b.rate).map(withTax);
      const b2cSummary = [...b2c.values()].sort((a, b) => a.rate - b.rate).map(withTax);
      const hsnRows = [...hsn.values()].sort((a, b) => a.hsn.localeCompare(b.hsn) || a.rate - b.rate).map((h) => {
        const cgst = r2(h.intra / 2);
        return { hsn: h.hsn, description: [...h.names].slice(0, 2).join('; ') + (h.names.size > 2 ? '…' : ''), uqc: h.uqc, qty: r2(h.qty), rate: h.rate, taxable: r2(h.taxable), igst: r2(h.igst), cgst, sgst: r2(h.intra - cgst), value: r2(h.value) };
      });
      const warnings = [];
      if (!gstinValid(shopGstin)) warnings.push('Your shop GSTIN is missing or invalid (Admin → Shop details). Place of supply / IGST cannot be decided without it.');
      if (warn.badN) warnings.push(`Customer GSTIN looks invalid (check digit mismatch) on invoice ${warn.bad.join(', ')}${warn.badN > warn.bad.length ? ` and ${warn.badN - warn.bad.length} more` : ''}. Please correct it before filing.`);
      if (warn.regN) warnings.push(`${warn.regN} invoice(s) are for registered customers without a GSTIN, so they are counted as B2C.`);
      if (warn.noHsn) warnings.push(`${warn.noHsn} item line(s) have no HSN/SAC code. Add it on the Products / Services page for a proper HSN summary.`);
      return { summary: { ...tot }, rateWise, b2bTotals: { ...b2bTot }, b2c: { summary: b2cSummary }, hsn: hsnRows, warnings };
    },
  };
}

/** Same report built from an in-memory array of bills (small ranges, tests). Also returns every invoice and line row. */
export function buildGstReport(bills, opts = {}) {
  const b = gstReportBuilder(opts), invoices = [], lines = [];
  for (const bill of bills) { const r = b.add(bill); invoices.push(r.invoice); lines.push(...r.lines); }
  const f = b.finish();
  return { ...f, b2b: invoices.filter((i) => i.type === 'B2B'), b2c: { summary: f.b2c.summary, invoices: invoices.filter((i) => i.type === 'B2C') }, invoices, lines };
}
