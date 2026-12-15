const inrFmt = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2 });
export const inr = (n) => inrFmt.format(Number(n) || 0);
export const dateTime = (d) => new Date(d).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
/** The bill number as printed: GST/2026-27/350 (older bills, made before numbering existed: #12). */
export const billNo = (b) => (b ? b.invoiceNumber || `#${b.invoiceNo}` : '');
/** Older bills (made before payment tracking) were always paid in full. */
export const payStatus = (b) => b?.paymentStatus || 'paid';
export const dateOnly = (d) => new Date(d).toLocaleDateString('en-IN', { dateStyle: 'medium' });
export const todayIST = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
/** Profit as % of selling price — also the max discount you can give before selling at a loss. */
export const marginPct = (cost, sell) => (sell > 0 ? Math.round(((sell - cost) / sell) * 1000) / 10 : 0);
