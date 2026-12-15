// Mirrors server/src/gst.js (state codes) so the invoice and the GST report always agree on CGST+SGST vs IGST.
export const STATES = {
  '01': 'Jammu & Kashmir', '02': 'Himachal Pradesh', '03': 'Punjab', '04': 'Chandigarh', '05': 'Uttarakhand', '06': 'Haryana', '07': 'Delhi', '08': 'Rajasthan', '09': 'Uttar Pradesh',
  '10': 'Bihar', '11': 'Sikkim', '12': 'Arunachal Pradesh', '13': 'Nagaland', '14': 'Manipur', '15': 'Mizoram', '16': 'Tripura', '17': 'Meghalaya', '18': 'Assam', '19': 'West Bengal',
  '20': 'Jharkhand', '21': 'Odisha', '22': 'Chhattisgarh', '23': 'Madhya Pradesh', '24': 'Gujarat', '26': 'Dadra & Nagar Haveli and Daman & Diu', '27': 'Maharashtra', '29': 'Karnataka',
  '30': 'Goa', '31': 'Lakshadweep', '32': 'Kerala', '33': 'Tamil Nadu', '34': 'Puducherry', '35': 'Andaman & Nicobar Islands', '36': 'Telangana', '37': 'Andhra Pradesh', '38': 'Ladakh', '97': 'Other Territory',
};
export const stateCodeOf = (g) => { const c = String(g || '').trim().slice(0, 2); return STATES[c] ? c : ''; };
/** Place of supply = customer's state (from GSTIN), else the shop's state. */
export const placeOfSupply = (shopGstin, custGstin) => { const c = stateCodeOf(custGstin) || stateCodeOf(shopGstin); return c ? `${STATES[c]} (${c})` : ''; };
export const isInterState = (shopGstin, custGstin) => { const s = stateCodeOf(shopGstin), c = stateCodeOf(custGstin); return !!(s && c && s !== c); };
export const GSTIN_RE = /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/;
const CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
/** Format + check-digit test of a 15-character GSTIN (same rule as the server). */
export function gstinValid(g) {
  g = String(g || '').trim().toUpperCase();
  if (!GSTIN_RE.test(g) || !STATES[g.slice(0, 2)]) return false;
  let sum = 0;
  for (let i = 0; i < 14; i++) { const v = CHARS.indexOf(g[i]) * (i % 2 === 0 ? 1 : 2); sum += Math.floor(v / 36) + (v % 36); }
  return CHARS[(36 - (sum % 36)) % 36] === g[14];
}
