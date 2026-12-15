import { useEffect, useMemo, useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import api, { errMsg } from '../api.js';
import { useApp } from '../context/AppContext.jsx';
import { billNo, dateTime, inr, payStatus, todayIST } from '../lib/format.js';
import { sortBy } from '../lib/sort.js';
import { Badge, Card, Empty, PageHeader, PayBadge } from '../components/ui.jsx';
import Controls from '../components/Controls.jsx';

const B_SORTS = [
  { id: 'date', label: 'Date', dir: 'desc', get: (b) => b.createdAt },
  { id: 'invoice', label: 'Invoice no.', dir: 'desc', get: (b) => `${b.fy || '0000-00'}${String(b.serial ?? b.invoiceNo).padStart(9, '0')}` },
  { id: 'total', label: 'Total amount', dir: 'desc', get: (b) => b.total },
  { id: 'profit', label: 'Profit', dir: 'desc', get: (b) => b.profit || 0 },
  { id: 'gst', label: 'GST amount', dir: 'desc', get: (b) => b.gstTotal },
  { id: 'due', label: 'Balance due', dir: 'desc', get: (b) => b.balance || 0 },
  { id: 'discount', label: 'Discount given', dir: 'desc', get: (b) => b.discount || 0 },
  { id: 'customer', label: 'Customer name', dir: 'asc', get: (b) => b.customer?.name || '' },
];
const addDays = (ymd, n) => { const d = new Date(`${ymd}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
function periodRange(period, custom) {
  const t = todayIST();
  if (period === 'today') return { from: t, to: t };
  if (period === 'week') return { from: addDays(t, -6), to: t };
  if (period === 'month') return { from: `${t.slice(0, 7)}-01`, to: t };
  if (period === 'custom') return custom;
  return {};
}

export default function Bills({ onOpen, onEdit }) {
  const { toast } = useApp();
  const [list, setList] = useState(null), [q, setQ] = useState('');
  const [period, setPeriod] = useState('all'), [custom, setCustom] = useState({ from: '', to: '' });
  const [st, setSt] = useState('all'), [pay, setPay] = useState('all'), [kind, setKind] = useState('all'), [disc, setDisc] = useState('all');
  const [sortKey, setSortKey] = useState('date'), [dir, setDir] = useState('desc');
  const { from, to } = periodRange(period, custom);

  const load = () => api.get('/bills', { params: { from: from || undefined, to: to || undefined } }).then((r) => setList(r.data));
  useEffect(() => { setList(null); load(); }, [from, to]); // eslint-disable-line react-hooks/exhaustive-deps

  const sortOpt = B_SORTS.find((s) => s.id === sortKey);
  const shown = useMemo(() => sortBy((list || []).filter((b) => `${billNo(b)} ${b.customer?.name || ''} ${b.customer?.phone || ''} ${b.customer?.gstin || ''}`.toLowerCase().includes(q.toLowerCase())
    && (st === 'all' || (st === 'due' ? b.balance > 0 : payStatus(b) === st))
    && (pay === 'all' || b.paymentMode === pay)
    && (kind === 'all' || (b.customer?.kind || 'walkin') === kind)
    && (disc === 'all' || (disc === 'with' ? b.discount > 0 : !(b.discount > 0)))), sortOpt.get, dir), [list, q, st, pay, kind, disc, sortOpt, dir]);
  const sum = (k) => shown.reduce((a, b) => a + (b[k] || 0), 0);
  const dirty = !!q || period !== 'all' || st !== 'all' || pay !== 'all' || kind !== 'all' || disc !== 'all';
  const clear = () => { setQ(''); setPeriod('all'); setCustom({ from: '', to: '' }); setSt('all'); setPay('all'); setKind('all'); setDisc('all'); };

  const del = async (b) => {
    if (!confirm(`Delete bill ${billNo(b)}? Its items will be added back to stock (your GST bill numbers will have a gap).`)) return;
    try { await api.delete(`/bills/${b._id}`); toast(`Bill ${billNo(b)} deleted`); load(); } catch (x) { toast(errMsg(x), 'err'); }
  };
  const stop = (fn) => (e) => { e.stopPropagation(); fn(); };

  const dateInput = (label, key) => (
    <label className="filter" key={key}><span>{label}</span><input type="date" value={custom[key]} max={todayIST()} onChange={(e) => setCustom({ ...custom, [key]: e.target.value })} /></label>);

  return (<>
    <PageHeader title="Bills" subtitle="Open a bill to print or share it" />
    <Card>
      <Controls search={{ value: q, onChange: setQ, placeholder: 'Search by invoice no., name, phone or GSTIN' }}
        filters={[
          { label: 'Period', value: period, onChange: setPeriod, options: [['all', 'All time'], ['today', 'Today'], ['week', 'Last 7 days'], ['month', 'This month'], ['custom', 'Custom range']] },
          { label: 'Status', value: st, onChange: setSt, options: [['all', 'All'], ['paid', 'Paid'], ['partial', 'Partial'], ['pending', 'Pending'], ['due', 'Any balance due']] },
          { label: 'Mode', value: pay, onChange: setPay, options: [['all', 'All'], ['cash', 'Cash'], ['upi', 'UPI'], ['card', 'Card']] },
          { label: 'Customer', value: kind, onChange: setKind, options: [['all', 'All'], ['walkin', 'Walk-in'], ['registered', 'Registered (GST)']] },
          { label: 'Discount', value: disc, onChange: setDisc, options: [['all', 'All'], ['with', 'With discount'], ['without', 'No discount']] }]}
        extra={period === 'custom' ? [dateInput('From', 'from'), dateInput('To', 'to')] : null}
        sort={{ options: B_SORTS, value: sortKey, dir, onChange: (id) => { setSortKey(id); setDir(B_SORTS.find((s) => s.id === id).dir); }, onDir: () => setDir(dir === 'asc' ? 'desc' : 'asc') }}
        dirty={dirty} onClear={clear}
        summary={list ? `${shown.length} of ${list.length} bills · Sales ${inr(sum('total'))} · Profit ${inr(sum('profit'))} · Due ${inr(sum('balance'))}${list.length >= 1000 ? ' · showing latest 1000, narrow the period to see older bills' : ''}` : 'Loading…'} />
      {shown.length ? <div className="scroll"><table className="rtable">
        <thead><tr><th>Invoice</th><th>Date</th><th>Customer</th><th>Payment</th><th className="r">GST</th><th className="r">Total</th><th className="r">Due</th><th className="r">Profit</th><th /></tr></thead>
        <tbody>{shown.map((b) => (
          <tr key={b._id} className="click" onClick={() => onOpen(b._id)}><td><b>{billNo(b)}</b>{b.editedAt && <small className="muted block">edited</small>}</td><td data-label="Date">{dateTime(b.createdAt)}</td>
            <td data-label="Customer">{b.customer?.name || 'Walk-in'} <Badge tone={b.customer?.kind === 'registered' ? 'primary' : 'muted'}>{b.customer?.kind === 'registered' ? 'Registered' : 'Walk-in'}</Badge></td>
            <td data-label="Payment"><PayBadge status={payStatus(b)} /></td><td data-label="GST" className="r">{inr(b.gstTotal)}</td><td data-label="Total" className="r"><b>{inr(b.total)}</b></td><td data-label="Due" className="r">{b.balance > 0 ? <b className="neg">{inr(b.balance)}</b> : '—'}</td><td data-label="Profit" className="r">{inr(b.profit || 0)}</td>
            <td className="r nowrap"><button className="icon-btn" aria-label="Edit bill" onClick={stop(() => onEdit(b._id))}><Pencil size={16} /></button>
              <button className="icon-btn danger" aria-label="Delete bill" onClick={stop(() => del(b))}><Trash2 size={16} /></button></td></tr>))}</tbody>
      </table></div> : <Empty>{list ? 'No bills match these filters.' : 'Loading…'}</Empty>}
    </Card>
  </>);
}
