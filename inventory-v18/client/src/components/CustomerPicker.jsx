import { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, Search, UserCheck, X } from 'lucide-react';
import api, { errMsg } from '../api.js';
import { Badge, Btn, Err, Field } from './ui.jsx';
import GstinField from './GstinField.jsx';

const EMPTY = { name: '', phone: '', gstin: '', address: '' };

/** Walk-in (anonymous) vs Registered (permanent / GST) customer chooser for the billing screen. */
export default function CustomerPicker({ value, onChange }) {
  const [list, setList] = useState([]), [q, setQ] = useState(''), [adding, setAdding] = useState(false), [nf, setNf] = useState(EMPTY), [err, setErr] = useState('');
  useEffect(() => { api.get('/customers').then((r) => setList(r.data)); }, []);
  const matches = useMemo(() => {
    const s = q.toLowerCase();
    return list.filter((c) => `${c.name} ${c.phone || ''} ${c.gstin || ''}`.toLowerCase().includes(s)).slice(0, 6);
  }, [list, q]);

  const autoName = useRef('');
  const onFound = (d) => setNf((x) => { // fill from the fetched GST details, but never over what the user typed
    const nm = d.tradeName || d.legalName || '', own = x.name && x.name !== autoName.current, out = { ...x, legalName: d.legalName || '', tradeName: d.tradeName || '', gstStatus: d.status || '', taxpayerType: d.taxpayerType || '', constitution: d.constitution || '', registeredOn: d.registeredOn || '' };
    if (!own && nm) { out.name = nm; autoName.current = nm; }
    if (!x.address && d.address) out.address = d.address;
    return out;
  });
  const choose = (c) => { onChange({ ...value, kind: 'registered', customer: c }); setQ(''); };
  const create = async () => {
    setErr('');
    try { const { data } = await api.post('/customers', nf); setList((l) => [...l, data]); choose(data); setAdding(false); setNf(EMPTY); }
    catch (x) { setErr(errMsg(x)); }
  };
  const c = value.customer;

  return (
    <div className="cust-picker">
      <div className="seg">
        <button type="button" className={value.kind === 'walkin' ? 'on' : ''} onClick={() => onChange({ ...value, kind: 'walkin' })}>Walk-in customer</button>
        <button type="button" className={value.kind === 'registered' ? 'on' : ''} onClick={() => onChange({ ...value, kind: 'registered' })}>Registered (GST)</button>
      </div>

      {value.kind === 'walkin' && (
        <div className="grid-2">
          <Field label="Name (optional)"><input value={value.name} onChange={(e) => onChange({ ...value, name: e.target.value })} /></Field>
          <Field label="Phone (optional)"><input inputMode="tel" value={value.phone} onChange={(e) => onChange({ ...value, phone: e.target.value })} /></Field>
        </div>)}

      {value.kind === 'registered' && c && (
        <div className="cust-card">
          <UserCheck size={20} />
          <div><b>{c.name}</b> <Badge tone="primary">Registered</Badge>
            <small className="muted block">{[c.gstin && `GSTIN: ${c.gstin}`, c.phone].filter(Boolean).join(' · ') || 'No GSTIN / phone saved'}</small>
            {c.address && <small className="muted block">{c.address}</small>}</div>
          <button type="button" className="icon-btn" aria-label="Change customer" onClick={() => onChange({ ...value, customer: null })}><X size={16} /></button>
        </div>)}

      {value.kind === 'registered' && !c && !adding && (<>
        <div className="search"><Search size={16} /><input placeholder="Search by name, phone or GSTIN" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <div className="cust-list">{matches.map((m) => (
          <button type="button" key={m._id} onClick={() => choose(m)}><b>{m.name}</b><small className="muted">{[m.gstin, m.phone].filter(Boolean).join(' · ')}</small></button>))}
          {!matches.length && <p className="muted" style={{ padding: 8 }}>{list.length ? 'No match found.' : 'No registered customers yet.'}</p>}
        </div>
        <Btn variant="ghost" icon={Plus} onClick={() => setAdding(true)}>New registered customer</Btn>
      </>)}

      {value.kind === 'registered' && !c && adding && (
        <div>
          <div className="grid-2">
            <Field label="Name / firm"><input autoFocus value={nf.name} onChange={(e) => setNf({ ...nf, name: e.target.value })} /></Field>
            <div className="span-all"><GstinField value={nf.gstin} onChange={(v) => setNf((x) => ({ ...x, gstin: v }))} onFound={onFound} /></div>
            <Field label="Phone"><input inputMode="tel" value={nf.phone} onChange={(e) => setNf({ ...nf, phone: e.target.value })} /></Field>
            <Field label="Address"><input value={nf.address} onChange={(e) => setNf({ ...nf, address: e.target.value })} /></Field>
          </div>
          <Err msg={err} />
          <div className="row"><Btn onClick={create}>Save &amp; select</Btn><Btn variant="ghost" onClick={() => { setAdding(false); setErr(''); }}>Cancel</Btn></div>
        </div>)}
    </div>
  );
}
