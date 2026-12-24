import { useEffect, useState } from 'react';
import api from '../api.js';
import { dateOnly, inr, todayIST } from '../lib/format.js';
import { Card, Empty, PageHeader, Stat } from '../components/ui.jsx';

export default function Dashboard() {
  const [type, setType] = useState('daily'), [date, setDate] = useState(todayIST()), [month, setMonth] = useState(todayIST().slice(0, 7)), [d, setD] = useState(null), [stale, setStale] = useState(false);
  useEffect(() => {
    // show the last numbers for this period straight away, then swap in the fresh ones
    let live = true, cached = null; const key = `dash:${type}:${type === 'daily' ? date : month}`;
    try { cached = JSON.parse(sessionStorage.getItem(key)); } catch { /* nothing saved */ }
    setD(cached); setStale(!!cached);
    api.get('/reports', { params: { type, date, month } })
      .then((r) => { if (!live) return; setD(r.data); setStale(false); try { sessionStorage.setItem(key, JSON.stringify(r.data)); } catch { /* storage full */ } })
      .catch(() => live && setStale(false));
    return () => { live = false; };
  }, [type, date, month]);
  const max = Math.max(1, ...(d?.series || []).map((s) => s.total));

  return (<>
    <PageHeader title="Dashboard" subtitle="Sales and GST at a glance">
      <div className="seg">{['daily', 'monthly'].map((t) => <button key={t} className={type === t ? 'on' : ''} onClick={() => setType(t)}>{t === 'daily' ? 'Daily' : 'Monthly'}</button>)}</div>
      {type === 'daily' ? <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} /> : <input type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />}
    </PageHeader>
    {!d ? <Empty>Loading…</Empty> : <>
      {stale && <p className="muted" style={{ fontSize: 13, marginTop: -8 }}>Showing the last numbers — updating…</p>}
      <div className="stats">
        <Stat label="Bills" value={d.summary.bills} /><Stat label="Sales (excl. GST)" value={inr(d.summary.subtotal)} />
        <Stat label="GST collected" value={inr(d.summary.gstTotal)} /><Stat label="Total sales (incl. GST)" value={inr(d.summary.total)} /><Stat label="Discount given" value={inr(d.summary.discount)} /><Stat label="Payment received" value={inr(d.summary.received)} /><Stat label="Pending in this period" value={inr(d.summary.due)} />
        <Stat label="Invested (cost of items sold)" value={inr(d.summary.costTotal)} />
        <Stat accent label="Net profit" value={inr(d.summary.profit)} />
        <Stat label="Profit margin" value={`${d.summary.subtotal > 0 ? Math.round((d.summary.profit / d.summary.subtotal) * 1000) / 10 : 0}%`} />
      </div>
      {type === 'monthly' && <Card title="Day-wise sales">{d.series.length ? <div className="chart">{d.series.map((s) => (
        <div key={s._id} className="bar" title={`${s._id}: ${inr(s.total)} · profit ${inr(s.profit)}`}><i style={{ height: `${(s.total / max) * 100}%` }} /><span>{s._id.slice(8)}</span></div>))}</div> : <Empty>No sales this month.</Empty>}</Card>}
      <div className="grid-2">
        <Card title="GST-wise">{d.gstWise.length ? <div className="scroll"><table><thead><tr><th>Rate</th><th className="r">Taxable</th><th className="r">GST</th></tr></thead>
          <tbody>{d.gstWise.map((g) => <tr key={g._id}><td>{g._id}%</td><td className="r">{inr(g.taxable)}</td><td className="r">{inr(g.gst)}</td></tr>)}</tbody></table></div> : <Empty>No data.</Empty>}</Card>
        <Card title="Top products">{d.top.length ? <div className="scroll"><table><thead><tr><th>Product</th><th className="r">Qty</th><th className="r">Amount</th><th className="r">Profit</th></tr></thead>
          <tbody>{d.top.map((t) => <tr key={t._id}><td>{t.name}{t.kind === 'service' && <> <span className="badge primary">Service</span></>}</td><td className="r">{t.qty}</td><td className="r">{inr(t.total)}</td><td className="r">{inr(t.profit)}</td></tr>)}</tbody></table></div> : <Empty>No data.</Empty>}</Card>
      </div>
      <Card title="Stock in hand"><div className="stats" style={{ marginBottom: 0 }}>
        <Stat label="Invested (at purchase cost)" value={inr(d.stockValue?.cost)} /><Stat label="Worth at selling price" value={inr(d.stockValue?.retail)} />
        <Stat label="Potential profit" value={inr((d.stockValue?.retail || 0) - (d.stockValue?.cost || 0))} /></div></Card>
      <Card title={`Pending payments — ${inr(d.outstanding?.amount)} from ${d.outstanding?.bills || 0} bill${d.outstanding?.bills === 1 ? '' : 's'} (all dates)`}>{d.dues?.length ? <div className="scroll"><table><thead><tr><th>Customer</th><th className="r">Bills</th><th>Oldest bill</th><th className="r">Due</th></tr></thead>
        <tbody>{d.dues.map((x) => <tr key={x._id}><td><b>{x.name || 'Walk-in'}</b>{x.phone && <small className="muted block">{x.phone}</small>}</td><td className="r">{x.bills}</td><td>{dateOnly(x.oldest)}</td><td className="r"><b className="neg">{inr(x.balance)}</b></td></tr>)}</tbody></table></div> : <Empty>No pending payments 🎉</Empty>}</Card>
      <Card title="Walk-in vs registered customers">{d.byCustomer?.length ? <div className="scroll"><table><thead><tr><th>Customer type</th><th className="r">Bills</th><th className="r">Sales</th></tr></thead>
        <tbody>{d.byCustomer.map((c) => <tr key={c._id}><td>{c._id === 'registered' ? 'Registered (GST)' : 'Walk-in'}</td><td className="r">{c.bills}</td><td className="r">{inr(c.total)}</td></tr>)}</tbody></table></div> : <Empty>No data.</Empty>}</Card>
      <Card title="Low stock">{d.lowStock.length ? <div className="chips">{d.lowStock.map((p) => <span key={p._id} className="low-item">{p.name}<b>{p.stock} {p.unit}</b></span>)}</div> : <Empty>All products are well stocked ✅</Empty>}</Card>
    </>}
  </>);
}
