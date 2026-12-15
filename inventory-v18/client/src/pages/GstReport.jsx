import { useEffect, useState } from 'react';
import { Download, Printer, Share2 } from 'lucide-react';
import api, { errMsg } from '../api.js';
import { useApp } from '../context/AppContext.jsx';
import { dateOnly, inr, todayIST } from '../lib/format.js';
import { Badge, Btn, Card, Empty, PageHeader, Stat } from '../components/ui.jsx';

const pad = (n) => String(n).padStart(2, '0'), ymd = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`, lastDay = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const PERIODS = [['this-month', 'This month'], ['last-month', 'Last month'], ['this-quarter', 'This quarter'], ['last-quarter', 'Last quarter'], ['this-fy', 'This financial year'], ['last-fy', 'Last financial year'], ['custom', 'Custom range']];

/** GST quarters follow the financial year: Apr–Jun, Jul–Sep, Oct–Dec, Jan–Mar. */
export function periodRange(kind, today, custom) {
  const [y, m] = today.split('-').map(Number);
  const month = (yy, mm) => ({ from: ymd(yy, mm, 1), to: ymd(yy, mm, lastDay(yy, mm)) });
  const shift = (yy, mm, k) => { const t = yy * 12 + (mm - 1) + k; return [Math.floor(t / 12), (t % 12) + 1]; };
  const qStart = (mm) => (mm >= 4 ? 4 + 3 * Math.floor((mm - 4) / 3) : 1);
  const quarter = (yy, mm) => { const s = qStart(mm), [ey, em] = shift(yy, s, 2); return { from: ymd(yy, s, 1), to: ymd(ey, em, lastDay(ey, em)) }; };
  const fy = m >= 4 ? y : y - 1;
  switch (kind) {
    case 'this-month': return month(y, m);
    case 'last-month': return month(...shift(y, m, -1));
    case 'this-quarter': return quarter(y, m);
    case 'last-quarter': return quarter(...shift(y, qStart(m), -3));
    case 'this-fy': return { from: ymd(fy, 4, 1), to: ymd(fy + 1, 3, 31) };
    case 'last-fy': return { from: ymd(fy - 1, 4, 1), to: ymd(fy, 3, 31) };
    default: return custom;
  }
}
const total = (rows, k) => Math.round(rows.reduce((a, r) => a + (r[k] || 0), 0) * 100) / 100;
const save = (blob, name) => { const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name }); document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };

export default function GstReport() {
  const { toast } = useApp();
  const [period, setPeriod] = useState('this-month'), [custom, setCustom] = useState({ from: '', to: '' }), [d, setD] = useState(null), [err, setErr] = useState(''), [busy, setBusy] = useState('');
  const { from, to } = periodRange(period, todayIST(), custom), ready = !!(from && to && from <= to);

  useEffect(() => {
    if (!ready) return; let live = true; setD(null); setErr('');
    api.get('/gst-report', { params: { from, to } }).then((r) => live && setD(r.data)).catch((e) => live && setErr(errMsg(e)));
    return () => { live = false; };
  }, [from, to, ready]);

  const fileName = () => `GST-Report_${(d?.shop.name || 'shop').replace(/[^\w]+/g, '-')}_${from}_to_${to}.xlsx`;
  const fetchExcel = async () => (await api.get('/gst-report/export', { params: { from, to }, responseType: 'blob' })).data;
  const download = async () => { setBusy('dl'); try { save(await fetchExcel(), fileName()); } catch { toast('Could not create the Excel file', 'err'); } finally { setBusy(''); } };
  const share = async () => {
    setBusy('share');
    try {
      const blob = await fetchExcel(), file = new File([blob], fileName(), { type: blob.type });
      if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: `GST report ${from} to ${to}`, text: `GST sales report — ${d?.shop.name || ''}` }); return; } catch (e) { if (e.name === 'AbortError') return; } }
      save(blob, fileName()); toast('Sharing is not available on this device — the file was downloaded, send it to your CA');
    } catch { toast('Could not create the Excel file', 'err'); } finally { setBusy(''); }
  };

  const s = d?.summary;
  return (<div className="report">
    <PageHeader title="GST Reports" subtitle="Sales summary in GSTR-1 style — download the Excel and share it with your CA" />
    <Card className="noprint">
      <div className="period-bar">
        <label className="filter"><span>Period</span><select value={period} onChange={(e) => setPeriod(e.target.value)}>{PERIODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        <label className="filter"><span>From</span><input type="date" value={from || ''} disabled={period !== 'custom'} onChange={(e) => setCustom({ ...custom, from: e.target.value })} /></label>
        <label className="filter"><span>To</span><input type="date" value={to || ''} disabled={period !== 'custom'} onChange={(e) => setCustom({ ...custom, to: e.target.value })} /></label>
      </div>
      <div className="row">
        <Btn icon={Download} onClick={download} disabled={!d || !!busy}>{busy === 'dl' ? 'Preparing…' : 'Download Excel'}</Btn>
        <Btn variant="whatsapp" icon={Share2} onClick={share} disabled={!d || !!busy}>{busy === 'share' ? 'Preparing…' : 'Share with CA'}</Btn>
        <Btn variant="ghost" icon={Printer} onClick={() => window.print()} disabled={!d}>Print / PDF</Btn>
      </div>
    </Card>
    {!ready && <Empty>Choose a valid From and To date.</Empty>}
    {err && <p className="err">{err}</p>}
    {ready && !d && !err && <Empty>Preparing report…</Empty>}
    {d && (<>
      <div className="print-only"><h2 style={{ margin: 0 }}>{d.shop.name}</h2><div>GSTIN: {d.shop.gstin || '—'} · {d.shop.state}</div><div>GST sales summary: {dateOnly(`${d.period.from}T00:00:00+05:30`)} to {dateOnly(`${d.period.to}T00:00:00+05:30`)}</div></div>
      {d.warnings.length > 0 && <Card className="warn-box" title="Please check before sharing"><ul>{d.warnings.map((w) => <li key={w}>{w}</li>)}</ul></Card>}
      <div className="stats">
        <Stat label="Invoices" value={`${s.invoices} (B2B ${s.b2bInvoices} · B2C ${s.b2cInvoices})`} /><Stat label="Taxable value" value={inr(s.taxable)} />
        <Stat label="CGST" value={inr(s.cgst)} /><Stat label="SGST / UTGST" value={inr(s.sgst)} /><Stat label="IGST" value={inr(s.igst)} />
        <Stat accent label="Total GST (output tax)" value={inr(s.tax)} /><Stat label="Total invoice value" value={inr(s.value)} />
      </div>
      {!s.invoices ? <Empty>No bills in this period.</Empty> : (<>
        <Card title="Rate-wise summary"><div className="scroll"><table>
          <thead><tr><th>GST rate</th><th className="r">Taxable value</th><th className="r">CGST</th><th className="r">SGST</th><th className="r">IGST</th><th className="r">Total GST</th></tr></thead>
          <tbody>{d.rateWise.map((r) => <tr key={r.rate}><td><b>{r.rate}%</b></td><td className="r">{inr(r.taxable)}</td><td className="r">{inr(r.cgst)}</td><td className="r">{inr(r.sgst)}</td><td className="r">{inr(r.igst)}</td><td className="r">{inr(r.tax)}</td></tr>)}</tbody>
          <tfoot><tr><td>Total</td>{['taxable', 'cgst', 'sgst', 'igst', 'tax'].map((k) => <td key={k} className="r">{inr(total(d.rateWise, k))}</td>)}</tr></tfoot></table></div></Card>

        <Card title={`B2B invoices (customers with GSTIN) — ${s.b2bInvoices}`}>{d.b2b.length ? <div className="scroll"><table className="rtable">
          <thead><tr><th>Invoice</th><th>Date</th><th>Place of supply</th><th className="r">Taxable</th><th className="r">CGST</th><th className="r">SGST</th><th className="r">IGST</th><th className="r">Invoice value</th></tr></thead>
          <tbody>{d.b2b.map((i) => <tr key={i.invoiceNo}><td><b>{i.invoiceNo}</b> {i.customer}<small className="muted block">{i.gstin} · {i.rates}</small></td><td data-label="Date">{i.date}</td><td data-label="Place of supply">{i.pos}{i.inter && <> <Badge tone="primary">IGST</Badge></>}</td>
            <td data-label="Taxable" className="r">{inr(i.taxable)}</td><td data-label="CGST" className="r">{inr(i.cgst)}</td><td data-label="SGST" className="r">{inr(i.sgst)}</td><td data-label="IGST" className="r">{inr(i.igst)}</td><td data-label="Invoice value" className="r"><b>{inr(i.value)}</b></td></tr>)}</tbody>
          <tfoot><tr><td colSpan="3">Total of all {s.b2bInvoices} B2B invoices</td>{['taxable', 'cgst', 'sgst', 'igst', 'value'].map((k) => <td key={k} className="r">{inr(d.b2bTotals[k])}</td>)}</tr></tfoot></table>{d.b2b.length < s.b2bInvoices && <p className="muted" style={{ fontSize: 13, marginTop: 8 }}>Showing the first {d.b2b.length} of {s.b2bInvoices} B2B invoices — the Excel file has every invoice.</p>}</div> : <Empty>No B2B invoices in this period.</Empty>}</Card>

        <Card title={`B2C / unregistered customers — ${s.b2cInvoices} invoices`}>{d.b2c.summary.length ? <div className="scroll"><table>
          <thead><tr><th>Place of supply</th><th>GST rate</th><th className="r">Taxable value</th><th className="r">CGST</th><th className="r">SGST</th><th className="r">IGST</th></tr></thead>
          <tbody>{d.b2c.summary.map((r) => <tr key={r.posCode + r.rate}><td>{r.pos || '—'}</td><td>{r.rate}%</td><td className="r">{inr(r.taxable)}</td><td className="r">{inr(r.cgst)}</td><td className="r">{inr(r.sgst)}</td><td className="r">{inr(r.igst)}</td></tr>)}</tbody></table></div> : <Empty>No B2C sales in this period.</Empty>}</Card>

        <Card title="HSN / SAC summary"><div className="scroll"><table>
          <thead><tr><th>HSN / SAC</th><th>Description</th><th>UQC</th><th className="r">Qty</th><th className="r">Rate</th><th className="r">Taxable</th><th className="r">CGST</th><th className="r">SGST</th><th className="r">IGST</th></tr></thead>
          <tbody>{d.hsn.map((h) => <tr key={h.hsn + h.rate}><td>{h.hsn || <Badge tone="danger">not set</Badge>}</td><td>{h.description}</td><td>{h.uqc}</td><td className="r">{h.qty}</td><td className="r">{h.rate}%</td><td className="r">{inr(h.taxable)}</td><td className="r">{inr(h.cgst)}</td><td className="r">{inr(h.sgst)}</td><td className="r">{inr(h.igst)}</td></tr>)}</tbody></table></div></Card>
        <p className="muted noprint" style={{ fontSize: 13 }}>Invoice-wise lists and the full data are in the Excel file. This report covers sales only — purchases / input tax credit are not tracked here, so share your purchase data with your CA separately.</p>
      </>)}
    </>)}
  </div>);
}
