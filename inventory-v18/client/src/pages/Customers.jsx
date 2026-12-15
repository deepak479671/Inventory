import { useEffect, useMemo, useRef, useState } from 'react';
import { Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import api, { errMsg } from '../api.js';
import { useApp } from '../context/AppContext.jsx';
import { dateOnly, inr } from '../lib/format.js';
import Controls from '../components/Controls.jsx';
import GstinField from '../components/GstinField.jsx';
import { sortBy } from '../lib/sort.js';
import { Badge, Btn, Card, Empty, Err, Field, PageHeader } from '../components/ui.jsx';

const C_SORTS = [
  { id: 'name', label: 'Name (A–Z)', dir: 'asc', get: (c) => c.name },
  { id: 'billed', label: 'Total billed', dir: 'desc', get: (c) => c.billed },
  { id: 'due', label: 'Balance due', dir: 'desc', get: (c) => c.due || 0 },
  { id: 'bills', label: 'Number of bills', dir: 'desc', get: (c) => c.bills },
  { id: 'last', label: 'Last bill date', dir: 'desc', get: (c) => c.lastBill || '' },
  { id: 'recent', label: 'Recently added', dir: 'desc', get: (c) => c.createdAt },
];
const EMPTY = { name: '', gstin: '', phone: '', email: '', address: '' };

export default function Customers() {
  const { toast } = useApp();
  const [gstinF, setGstinF] = useState('all'), [actF, setActF] = useState('all'), [dueF, setDueF] = useState('all'), [sortKey, setSortKey] = useState('name'), [dir, setDir] = useState('asc');
  const [list, setList] = useState([]), [f, setF] = useState(EMPTY), [editId, setEditId] = useState(null), [open, setOpen] = useState(false), [q, setQ] = useState(''), [err, setErr] = useState('');
  const load = () => api.get('/customers').then((r) => setList(r.data));
  useEffect(() => { load(); }, []);
  const set = (k) => (e) => setF({ ...f, [k]: k === 'gstin' ? e.target.value.toUpperCase() : e.target.value });
  const autoName = useRef('');
  // fills the form from the fetched GST details — never overwrites a name or address the user typed themselves
  const onFound = (d) => setF((x) => {
    const nm = d.tradeName || d.legalName || '', own = x.name && x.name !== autoName.current, out = { ...x, legalName: d.legalName || '', tradeName: d.tradeName || '', gstStatus: d.status || '', taxpayerType: d.taxpayerType || '', constitution: d.constitution || '', registeredOn: d.registeredOn || '' };
    if (!own && nm) { out.name = nm; autoName.current = nm; }
    if (!x.address && d.address) out.address = d.address;
    return out;
  });
  const sortOpt = C_SORTS.find((s) => s.id === sortKey);
  const shown = useMemo(() => sortBy(list.filter((c) => `${c.name} ${c.gstin || ''} ${c.phone || ''}`.toLowerCase().includes(q.toLowerCase())
    && (gstinF === 'all' || (gstinF === 'with' ? !!c.gstin : !c.gstin))
    && (actF === 'all' || (actF === 'active' ? c.bills > 0 : c.bills === 0))
    && (dueF === 'all' || c.due > 0)), sortOpt.get, dir), [list, q, gstinF, actF, dueF, sortOpt, dir]);
  const dirty = !!q || gstinF !== 'all' || actF !== 'all' || dueF !== 'all';
  const clear = () => { setQ(''); setGstinF('all'); setActF('all'); setDueF('all'); };

  const close = () => { setOpen(false); setEditId(null); setF(EMPTY); setErr(''); };
  const edit = (c) => { setEditId(c._id); setF({ ...EMPTY, ...c }); setOpen(true); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const submit = async (e) => {
    e.preventDefault(); setErr('');
    try { editId ? await api.put(`/customers/${editId}`, f) : await api.post('/customers', f); toast(editId ? 'Customer updated' : 'Customer added'); close(); load(); }
    catch (x) { setErr(errMsg(x)); }
  };
  const del = async (c) => { if (confirm(`Delete "${c.name}"? Their old bills stay unchanged.`)) { await api.delete(`/customers/${c._id}`); toast('Customer deleted'); load(); } };

  return (<>
    <PageHeader title="Customers" subtitle="Permanent / GST customers. Everyone else is billed as a walk-in customer.">{!open && <Btn icon={Plus} onClick={() => setOpen(true)}>Add customer</Btn>}</PageHeader>
    {open && (
      <Card title={editId ? 'Edit customer' : 'New registered customer'} action={<button className="icon-btn" onClick={close} aria-label="Close"><X size={18} /></button>}>
        <form onSubmit={submit}>
          <div className="grid-3">
            <Field label="Name / firm"><input required autoFocus value={f.name} onChange={set('name')} /></Field>
            <div className="span-all"><GstinField value={f.gstin || ''} onChange={(v) => setF((x) => ({ ...x, gstin: v }))} onFound={onFound} /></div>
            <Field label="Phone"><input inputMode="tel" value={f.phone || ''} onChange={set('phone')} /></Field>
            <Field label="Email"><input type="email" value={f.email || ''} onChange={set('email')} /></Field>
            <Field label="Address"><input value={f.address || ''} onChange={set('address')} /></Field>
          </div>
          <Err msg={err} />
          <div className="row"><Btn type="submit">{editId ? 'Update customer' : 'Add customer'}</Btn><Btn variant="ghost" onClick={close}>Cancel</Btn></div>
        </form>
      </Card>)}
    <Card>
      <Controls search={{ value: q, onChange: setQ, placeholder: 'Search by name, GSTIN or phone' }}
        filters={[
          { label: 'GSTIN', value: gstinF, onChange: setGstinF, options: [['all', 'All'], ['with', 'With GSTIN'], ['without', 'Without GSTIN']] },
          { label: 'Activity', value: actF, onChange: setActF, options: [['all', 'All'], ['active', 'Has bills'], ['none', 'No bills yet']] },
          { label: 'Dues', value: dueF, onChange: setDueF, options: [['all', 'All'], ['due', 'With balance due']] }]}
        sort={{ options: C_SORTS, value: sortKey, dir, onChange: (id) => { setSortKey(id); setDir(C_SORTS.find((s) => s.id === id).dir); }, onDir: () => setDir(dir === 'asc' ? 'desc' : 'asc') }}
        dirty={dirty} onClear={clear} summary={`Showing ${shown.length} of ${list.length} customers`} />
      {shown.length ? <div className="scroll"><table className="rtable">
        <thead><tr><th>Customer</th><th>GSTIN</th><th>Phone</th><th className="r">Bills</th><th className="r">Total billed</th><th className="r">Due</th><th className="r">Last bill</th><th /></tr></thead>
        <tbody>{shown.map((c) => (
          <tr key={c._id}><td><b>{c.name}</b>{c.gstStatus && !/^active$/i.test(c.gstStatus) && <> <Badge tone="danger">{c.gstStatus}</Badge></>}{c.address && <small className="muted block">{c.address}</small>}{c.state && <small className="muted block">{c.state}</small>}</td>
            <td data-label="GSTIN">{c.gstin ? <Badge tone="primary">{c.gstin}</Badge> : '—'}</td><td data-label="Phone">{c.phone || '—'}</td><td data-label="Bills" className="r">{c.bills}</td><td data-label="Total billed" className="r"><b>{inr(c.billed)}</b></td><td data-label="Due" className="r">{c.due > 0 ? <b className="neg">{inr(c.due)}</b> : '—'}</td><td data-label="Last bill" className="r">{c.lastBill ? dateOnly(c.lastBill) : '—'}</td>
            <td className="r nowrap"><button className="icon-btn" onClick={() => edit(c)} aria-label="Edit"><Pencil size={16} /></button><button className="icon-btn danger" onClick={() => del(c)} aria-label="Delete"><Trash2 size={16} /></button></td></tr>))}
        </tbody></table></div> : <Empty>{list.length ? 'No customers found.' : 'No registered customers yet. Walk-in customers need no registration.'}</Empty>}
    </Card>
  </>);
}
