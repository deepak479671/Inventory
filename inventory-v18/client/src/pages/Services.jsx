import { useEffect, useMemo, useState } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import api, { errMsg } from '../api.js';
import { useApp } from '../context/AppContext.jsx';
import { inr } from '../lib/format.js';
import { sortBy } from '../lib/sort.js';
import { Badge, Btn, Card, Empty, Err, Field, PageHeader } from '../components/ui.jsx';
import Controls from '../components/Controls.jsx';

const S_SORTS = [
  { id: 'name', label: 'Name (A–Z)', dir: 'asc', get: (s) => s.name },
  { id: 'price', label: 'Price', dir: 'desc', get: (s) => s.price },
  { id: 'profit', label: 'Profit per unit', dir: 'desc', get: (s) => s.price - (s.costPrice || 0) },
  { id: 'recent', label: 'Recently added', dir: 'desc', get: (s) => s.createdAt },
];
const EMPTY = { name: '', sacCode: '', unit: 'job', price: '', costPrice: '', gst: '', description: '' };
const UNITS = ['job', 'hour', 'visit', 'day', 'sq ft', 'point', 'piece'];

/** Services: work you charge for that has no stock (installation, repair, labour, delivery…). Added to bills like products. */
export default function Services() {
  const { toast } = useApp();
  const [list, setList] = useState([]), [gsts, setGsts] = useState([]), [f, setF] = useState(EMPTY), [editId, setEditId] = useState(null), [open, setOpen] = useState(false), [err, setErr] = useState('');
  const [q, setQ] = useState(''), [gstF, setGstF] = useState('all'), [sortKey, setSortKey] = useState('name'), [dir, setDir] = useState('asc');
  const load = () => api.get('/services').then((r) => setList(r.data));
  useEffect(() => { load(); api.get('/gst').then((r) => setGsts(r.data)); }, []);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const sortOpt = S_SORTS.find((s) => s.id === sortKey);
  const shown = useMemo(() => sortBy(list.filter((s) => `${s.name} ${s.sacCode || ''} ${s.description || ''}`.toLowerCase().includes(q.toLowerCase())
    && (gstF === 'all' || (gstF === 'none' ? !s.gst : s.gst?._id === gstF))), sortOpt.get, dir), [list, q, gstF, sortOpt, dir]);
  const dirty = !!q || gstF !== 'all';
  const profit = (+f.price || 0) - (+f.costPrice || 0);

  const close = () => { setOpen(false); setEditId(null); setF(EMPTY); setErr(''); };
  const edit = (s) => { setEditId(s._id); setF({ ...EMPTY, ...s, gst: s.gst?._id || '' }); setOpen(true); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const submit = async (e) => {
    e.preventDefault(); setErr('');
    try { editId ? await api.put(`/services/${editId}`, f) : await api.post('/services', f); toast(editId ? 'Service updated' : 'Service added'); close(); load(); }
    catch (x) { setErr(errMsg(x)); }
  };
  const del = async (s) => { if (confirm(`Delete "${s.name}"? Old bills keep it.`)) { await api.delete(`/services/${s._id}`); toast('Service deleted'); load(); } };

  return (<>
    <PageHeader title="Services" subtitle="Installation, repair, labour, delivery… add them to any bill — no stock needed">{!open && <Btn icon={Plus} onClick={() => setOpen(true)}>Add service</Btn>}</PageHeader>
    {open && (
      <Card title={editId ? 'Edit service' : 'New service'} action={<button className="icon-btn" onClick={close} aria-label="Close"><X size={18} /></button>}>
        <form onSubmit={submit}>
          <div className="grid-3">
            <Field label="Service name"><input required autoFocus value={f.name} onChange={set('name')} placeholder="e.g. Gypsum ceiling installation" /></Field>
            <Field label="SAC code" hint="Optional service code"><input value={f.sacCode || ''} onChange={set('sacCode')} /></Field>
            <Field label="Unit"><input list="svc-units" value={f.unit} onChange={set('unit')} /><datalist id="svc-units">{UNITS.map((u) => <option key={u} value={u} />)}</datalist></Field>
            <Field label="Price (rate per unit)" hint="You can still change the rate while billing"><input required type="number" min="0" step="0.01" value={f.price} onChange={set('price')} /></Field>
            <Field label="Your cost per unit" hint={f.price !== '' && f.costPrice !== '' ? `Profit ${inr(profit)} per unit` : 'Optional — e.g. labour. Only you see this'}><input type="number" min="0" step="0.01" value={f.costPrice} onChange={set('costPrice')} /></Field>
            <Field label="GST"><select value={f.gst} onChange={set('gst')}><option value="">No GST</option>{gsts.map((g) => <option key={g._id} value={g._id}>{g.name}</option>)}</select></Field>
          </div>
          <Field label="Description (optional)"><input value={f.description || ''} onChange={set('description')} /></Field>
          <Err msg={err} />
          <div className="row mt"><Btn type="submit">{editId ? 'Update service' : 'Add service'}</Btn><Btn variant="ghost" onClick={close}>Cancel</Btn></div>
        </form>
      </Card>)}
    <Card>
      <Controls search={{ value: q, onChange: setQ, placeholder: 'Search services' }}
        filters={[{ label: 'GST', value: gstF, onChange: setGstF, options: [['all', 'All'], ['none', 'No GST'], ...gsts.map((g) => [g._id, g.name])] }]}
        sort={{ options: S_SORTS, value: sortKey, dir, onChange: (id) => { setSortKey(id); setDir(S_SORTS.find((s) => s.id === id).dir); }, onDir: () => setDir(dir === 'asc' ? 'desc' : 'asc') }}
        dirty={dirty} onClear={() => { setQ(''); setGstF('all'); }} summary={`Showing ${shown.length} of ${list.length} services`} />
      {shown.length ? <div className="scroll"><table className="rtable">
        <thead><tr><th>Service</th><th className="r">Price</th><th className="r">Cost</th><th>Profit / unit</th><th>GST</th><th /></tr></thead>
        <tbody>{shown.map((s) => { const pr = s.price - (s.costPrice || 0); return (
          <tr key={s._id}><td><b>{s.name}</b><small className="muted block">{[s.sacCode && `SAC ${s.sacCode}`, `per ${s.unit}`, s.description].filter(Boolean).join(' · ')}</small></td>
            <td data-label="Price" className="r"><b>{inr(s.price)}</b></td><td data-label="Cost" className="r">{s.costPrice ? inr(s.costPrice) : '—'}</td>
            <td data-label="Profit / unit"><Badge tone={pr >= 0 ? 'ok' : 'danger'}>{inr(pr)}</Badge></td><td data-label="GST">{s.gst ? `${s.gst.rate}%` : '—'}</td>
            <td className="r nowrap"><button className="icon-btn" onClick={() => edit(s)} aria-label="Edit"><Pencil size={16} /></button><button className="icon-btn danger" onClick={() => del(s)} aria-label="Delete"><Trash2 size={16} /></button></td></tr>); })}
        </tbody></table></div> : <Empty>{list.length ? 'No services match these filters.' : 'No services yet. Add your first one — e.g. "Installation", "Delivery", "Repair".'}</Empty>}
    </Card>
  </>);
}
