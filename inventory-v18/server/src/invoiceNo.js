/** Indian financial year of a moment, e.g. 2026-11-30 -> "2026-27" (FY runs 1 April – 31 March, IST). */
export const fyOf = (d = new Date()) => {
  const ist = new Date(new Date(d).getTime() + 5.5 * 3600e3), y = ist.getUTCFullYear(), m = ist.getUTCMonth() + 1, start = m >= 4 ? y : y - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
};
export const fyCounter = (fy) => `inv-fy:${fy}`; // one gap-free serial counter per financial year
export const invoiceLabel = (prefix, fy, serial) => `${prefix || 'GST'}/${fy}/${serial}`; // e.g. GST/2026-27/350
export const PREFIX_RE = /^[A-Z0-9-]{1,12}$/;
