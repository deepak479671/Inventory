import ExcelJS from 'exceljs';
import { rowsOfBill } from './gst.js';

const NUM = '#,##0.00', HEAD = { bold: true, color: { argb: 'FFFFFFFF' } }, FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F4C81' } };
const tax = [{ k: 'taxable', h: 'Taxable value', n: 1, w: 16 }, { k: 'cgst', h: 'CGST', n: 1 }, { k: 'sgst', h: 'SGST/UTGST', n: 1 }, { k: 'igst', h: 'IGST', n: 1 }];
const inv = [{ k: 'invoiceNo', h: 'Invoice no.', w: 22 }, { k: 'date', h: 'Date', w: 12 }, { k: 'customer', h: 'Customer', w: 28 }, { k: 'gstin', h: 'GSTIN', w: 18 }, { k: 'pos', h: 'Place of supply', w: 20 }];
const breathe = () => new Promise((r) => setTimeout(r, 2)); // lets the zip/deflate stage catch up so buffers never pile up, however fast the database is
const money = (cols) => cols.filter((c) => c.n).map((c) => c.k);

/**
 * Writes the CA workbook straight into `stream` (the HTTP response). Small sheets come from the report object;
 * the big ones (B2B, all invoices, invoice lines) are streamed bill by bill through `forEachBill(fn)`, so memory stays
 * flat even for a whole year of bills. ctx = { shopState, hsnByKey } (same as rowsOfBill).
 */
export async function writeReportWorkbook(stream, r, forEachBill, ctx) {
  const wb = new ExcelJS.stream.xlsx.WorkbookWriter({ stream, useStyles: true, useSharedStrings: false });
  wb.creator = 'Inventory & Billing'; wb.created = new Date();

  const sheet = (name, cols) => {
    const ws = wb.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] });
    ws.columns = cols.map((c) => ({ key: c.k, width: c.w || 14, style: c.n ? { numFmt: NUM } : {} }));
    const h = ws.getRow(1); h.values = cols.map((c) => c.h); h.font = HEAD; h.alignment = { vertical: 'middle', wrapText: true }; h.height = 30;
    h.eachCell((c) => { c.fill = FILL; }); h.commit();
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length } };
    return ws;
  };
  const put = (ws, obj, bold) => { const row = ws.addRow(obj); if (bold) row.font = { bold: true }; row.commit(); };
  const totalRow = (ws, cols, totals, count) => { if (count) put(ws, { [cols[0].k]: 'TOTAL', ...totals }, true); };
  const small = (name, cols, rows) => {
    const ws = sheet(name, cols), tot = {}; for (const k of money(cols)) tot[k] = 0;
    for (const row of rows) { put(ws, row); for (const k of money(cols)) tot[k] += row[k] || 0; }
    for (const k of Object.keys(tot)) tot[k] = Math.round(tot[k] * 100) / 100;
    totalRow(ws, cols, tot, rows.length); ws.commit();
  };
  const streamed = async (name, cols, pick) => {
    const ws = sheet(name, cols), tot = {}; let n = 0; for (const k of money(cols)) tot[k] = 0;
    await forEachBill((bill) => {
      for (const row of pick(rowsOfBill(bill, ctx))) { put(ws, row); n++; for (const k of money(cols)) tot[k] = Math.round((tot[k] + (row[k] || 0)) * 100) / 100; }
      if (n % 2000 < 4) return breathe(); // roughly every 2,000 rows
    });
    totalRow(ws, cols, tot, n); ws.commit();
  };

  // ---- Summary ----
  const s = r.summary, ws = wb.addWorksheet('Summary');
  ws.columns = [{ width: 34 }, { width: 24 }];
  const kv = (k, v, bold) => { const row = ws.addRow([k, v]); if (bold) row.font = { bold: true }; if (typeof v === 'number') row.getCell(2).numFmt = NUM; row.commit(); };
  const blank = () => ws.addRow([]).commit(), note = (k, v, color) => { const row = ws.addRow([k, v]); if (color) row.getCell(1).font = { bold: true, color: { argb: color } }; row.getCell(2).alignment = { wrapText: true, vertical: 'top' }; row.height = 32; row.commit(); };
  const title = ws.addRow([`GST Sales Summary — ${r.shop.name || ''}`]); title.font = { bold: true, size: 14 }; title.commit();
  kv('GSTIN', r.shop.gstin || '—'); kv('State', r.shop.state || '—'); kv('Period', `${r.period.from}  to  ${r.period.to}`); kv('Generated on', new Date(r.generatedAt).toLocaleString('en-IN')); blank();
  kv('Total invoices', s.invoices, true); kv('  B2B invoices', s.b2bInvoices); kv('  B2C invoices', s.b2cInvoices); blank();
  kv('Taxable value', s.taxable, true); kv('CGST', s.cgst); kv('SGST / UTGST', s.sgst); kv('IGST', s.igst); kv('Total GST (output tax)', s.tax, true); kv('Total invoice value', s.value, true); blank();
  note('Basis', 'Invoice date; amounts are after discount. Sales side only — purchases / input tax credit are not tracked in this software.');
  note('Tax type', 'CGST+SGST when place of supply is the shop state; IGST when the customer GSTIN belongs to another state.');
  note('HSN sheet', 'Grouped by HSN/SAC and rate.');
  if (r.warnings.length) { blank(); const h = ws.addRow(['Please check']); h.font = { bold: true, color: { argb: 'FFB45309' } }; h.commit(); r.warnings.forEach((w) => note('•', w)); }
  ws.commit();

  small('Rate-wise', [{ k: 'rate', h: 'GST rate %', w: 12 }, ...tax, { k: 'tax', h: 'Total GST', n: 1 }], r.rateWise);
  await streamed('B2B Invoices', [...inv, { k: 'rates', h: 'Rates', w: 12 }, ...tax, { k: 'tax', h: 'Total GST', n: 1 }, { k: 'value', h: 'Invoice value', n: 1, w: 16 }], (x) => (x.invoice.type === 'B2B' ? [x.invoice] : []));
  small('B2C Summary', [{ k: 'pos', h: 'Place of supply', w: 22 }, { k: 'rate', h: 'GST rate %', w: 12 }, ...tax, { k: 'tax', h: 'Total GST', n: 1 }], r.b2c.summary);
  small('HSN Summary', [{ k: 'hsn', h: 'HSN / SAC', w: 14 }, { k: 'description', h: 'Description', w: 30 }, { k: 'uqc', h: 'UQC', w: 8 }, { k: 'qty', h: 'Total quantity', n: 1 }, { k: 'rate', h: 'GST rate %', w: 12 }, ...tax, { k: 'value', h: 'Total value', n: 1, w: 16 }], r.hsn);
  await streamed('All Invoices', [...inv, { k: 'type', h: 'Type', w: 8 }, { k: 'rates', h: 'Rates', w: 12 }, ...tax, { k: 'tax', h: 'Total GST', n: 1 }, { k: 'value', h: 'Invoice value', n: 1, w: 16 }], (x) => [x.invoice]);
  await streamed('Invoice Lines', [...inv, { k: 'type', h: 'Type', w: 8 }, { k: 'rate', h: 'GST rate %', w: 12 }, ...tax], (x) => x.lines);
  await wb.commit();
}
