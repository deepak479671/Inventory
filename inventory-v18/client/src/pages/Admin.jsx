import { useEffect, useRef, useState } from 'react';
import { Save, Plus, Trash2, Check, Pencil, X } from 'lucide-react';
import api, { errMsg } from '../api.js';
import { useApp } from '../context/AppContext.jsx';
import { applyTheme, DEFAULT_THEME, isHex, THEME_KEYS, THEME_PRESETS } from '../lib/theme.js';
import { Badge, Btn, Card, Empty, Field, PageHeader } from '../components/ui.jsx';

// Bank / UPI details printed on bills (all optional). [key, label, hint, input props]
const BANK_FIELDS = [
  ['accountHolder', 'Account holder name', 'Name as in the bank account', {}],
  ['bankName', 'Bank name', '', {}],
  ['accountNumber', 'Account number', '', { inputMode: 'numeric', pattern: '[0-9 \\-]{6,24}', title: 'Digits only, 6 to 20 digits' }],
  ['ifsc', 'IFSC code', 'e.g. HDFC0001234', { maxLength: 11, pattern: '[A-Za-z]{4}0[A-Za-z0-9]{6}', title: '4 letters, a zero, then 6 letters or digits' }],
  ['branch', 'Branch', '', {}],
  ['accountType', 'Account type', 'Current / Savings', {}],
  ['upiId', 'UPI ID', 'e.g. shopname@okhdfcbank — a QR for the amount due is printed on bills', { pattern: '[A-Za-z0-9._\\-]{2,64}@[A-Za-z][A-Za-z0-9.\\-]{1,63}', title: 'Looks like name@bank' }],
];
const SHOP_FIELDS = [['name', 'Shop name'], ['phone', 'Phone'], ['email', 'Email'], ['gstin', 'GSTIN'], ['address', 'Address'], ['footer', 'Bill footer note']];
const pickTheme = (t) => Object.fromEntries(Object.keys(DEFAULT_THEME).map((k) => [k, t?.[k] || DEFAULT_THEME[k]]));

export default function Admin() {
  const { settings, save, toast } = useApp();
  const [draft, setDraft] = useState(null), [gsts, setGsts] = useState([]), [g, setG] = useState({ name: '', rate: '' }), [saving, setSaving] = useState(false), [editing, setEditing] = useState(null);
  const saved = useRef(null);
  const [num, setNum] = useState(null), [numF, setNumF] = useState({ prefix: 'GST', next: '' }), [numBusy, setNumBusy] = useState(false);
  const loadNum = () => api.get('/numbering').then((r) => { setNum(r.data); setNumF({ prefix: r.data.prefix, next: String(r.data.next) }); });
  useEffect(() => { loadNum(); }, []);
  useEffect(() => { saved.current = settings?.theme; if (settings && !draft) setDraft({ ...settings, theme: pickTheme(settings.theme) }); }, [settings, draft]);
  useEffect(() => () => applyTheme(saved.current), []); // discard unsaved theme preview when leaving the page
  const loadGst = () => api.get('/gst').then((r) => setGsts(r.data));
  useEffect(() => { loadGst(); }, []);
  if (!draft) return null;

  const set = (k, v) => setDraft((d) => ({ ...d, [k]: v }));
  const setTheme = (t) => { set('theme', t); applyTheme(t); }; // live preview across the whole app
  const th = draft.theme;

  const submit = async (e) => {
    e.preventDefault();
    if (!Object.values(th).every(isHex)) return toast('Every colour must be a valid hex like #0ea5e9', 'err');
    setSaving(true);
    try {
      const d = await save({ ...Object.fromEntries([...SHOP_FIELDS, ...BANK_FIELDS].map(([k]) => [k, draft[k] || ''])), pricesIncludeGst: !!draft.pricesIncludeGst, bankOnlyWhenDue: !!draft.bankOnlyWhenDue, theme: th });
      setDraft((x) => ({ ...x, ...Object.fromEntries(BANK_FIELDS.map(([k]) => [k, d[k] || ''])) })); // show the cleaned-up values (spaces removed, IFSC in capitals…)
      toast('Settings saved');
    }
    catch (x) { toast(errMsg(x), 'err'); } finally { setSaving(false); }
  };
  const addGst = async (e) => {
    e.preventDefault();
    try { await api.post('/gst', g); setG({ name: '', rate: '' }); loadGst(); } catch (x) { toast(errMsg(x), 'err'); }
  };
  const saveGst = async (e) => {
    e.preventDefault();
    try { await api.put(`/gst/${editing.id}`, { name: editing.name, rate: editing.rate }); setEditing(null); loadGst(); toast('GST rate updated'); } catch (x) { toast(errMsg(x), 'err'); }
  };
  const saveNum = async (e) => {
    e.preventDefault(); setNumBusy(true);
    try { const { data } = await api.put('/numbering', { prefix: numF.prefix, next: Number(numF.next) }); setNum(data); setNumF({ prefix: data.prefix, next: String(data.next) }); toast(`Saved — next bill will be ${data.nextBill}`); }
    catch (x) { toast(errMsg(x), 'err'); } finally { setNumBusy(false); }
  };
  const delGst = async (x, force = false) => {
    try { await api.delete(`/gst/${x._id}${force ? '?force=1' : ''}`); loadGst(); toast('GST rate deleted'); }
    catch (e) {
      const used = e.response?.status === 409;
      if (used && !force && confirm(`${errMsg(e)}.\nDelete anyway? Those products will be set to "No GST". Old bills stay unchanged.`)) return delGst(x, true);
      if (!used || force) toast(errMsg(e), 'err');
    }
  };

  return (<>
    <PageHeader title="Admin" subtitle="Shop details, billing rules, GST rates and global theme" />
    <form onSubmit={submit}>
      <Card title="Shop details">
        <div className="grid-2">{SHOP_FIELDS.map(([k, l]) => <Field key={k} label={l}><input value={draft[k] || ''} onChange={(e) => set(k, e.target.value)} /></Field>)}</div>
      </Card>
      <Card title="Billing">
        <label className="switch"><input type="checkbox" checked={!!draft.pricesIncludeGst} onChange={(e) => set('pricesIncludeGst', e.target.checked)} />
          <span><b>Selling prices already include GST</b><small>On: GST is extracted from the price (typical MRP billing). Off: GST is added on top of the price.</small></span></label>
      </Card>
      <Card title="Bank &amp; UPI details" action={<Badge>Printed on bills so customers can pay</Badge>}>
        <div className="grid-2">{BANK_FIELDS.map(([k, l, hint, props]) => <Field key={k} label={l} hint={hint}><input value={draft[k] || ''} onChange={(e) => set(k, e.target.value)} {...props} /></Field>)}</div>
        <label className="switch" style={{ marginTop: 14 }}><input type="checkbox" checked={!!draft.bankOnlyWhenDue} onChange={(e) => set('bankOnlyWhenDue', e.target.checked)} />
          <span><b>Print only when a balance is due</b><small>Off: shown on every bill. On: shown only on bills that still have an amount to pay.</small></span></label>
      </Card>
      <Card title="Global theme" action={<Badge>Applies to the whole app &amp; customer bills</Badge>}>
        <p className="muted" style={{ marginBottom: 10 }}>Pick a ready palette, or set each colour yourself. Changes preview instantly — press Save to keep them.</p>
        <div className="presets">{THEME_PRESETS.map(({ name, ...p }) => {
          const on = THEME_KEYS.every(([k]) => th[k].toLowerCase() === p[k]);
          return (<button type="button" key={name} className={`preset ${on ? 'on' : ''}`} onClick={() => setTheme(p)}>
            <span className="dots">{THEME_KEYS.map(([k]) => <i key={k} style={{ background: p[k] }} />)}</span>{name}{on && <Check size={14} />}</button>);
        })}</div>
        <div className="color-grid">{THEME_KEYS.map(([k, label, hint]) => (
          <div className="color-field" key={k}>
            <div><b>{label}</b><small className="muted block">{hint}</small></div>
            <div className="row">
              <input type="color" className="colorpick" aria-label={label} value={isHex(th[k]) ? th[k] : DEFAULT_THEME[k]} onChange={(e) => setTheme({ ...th, [k]: e.target.value })} />
              <input value={th[k]} maxLength={7} aria-label={`${label} hex`} onChange={(e) => setTheme({ ...th, [k]: e.target.value })} />
            </div>
          </div>))}
        </div>
        <div className="theme-sample">
          <Btn>Primary button</Btn><Btn variant="secondary">Secondary button</Btn><Badge tone="primary">Badge</Badge><b className="sample-price">₹1,499.00</b><span className="muted">Muted text</span>
        </div>
      </Card>
      <Btn type="submit" icon={Save} disabled={saving}>{saving ? 'Saving…' : 'Save settings'}</Btn>
    </form>

    <Card title={`Bill numbering — financial year ${num?.fy || ''}`} className="mt">
      <form className="row end" onSubmit={saveNum}>
        <Field label="Bill prefix" hint="Letters / numbers, e.g. GST or INV"><input required maxLength={12} value={numF.prefix} onChange={(e) => setNumF({ ...numF, prefix: e.target.value.toUpperCase() })} /></Field>
        <Field label="Next bill number" hint={num?.lastBill ? `Last bill issued: ${num.lastBill}` : 'Already billed on paper? Enter the number after your last bill'}><input required type="number" min={num?.next || 1} step="1" value={numF.next} onChange={(e) => setNumF({ ...numF, next: e.target.value })} /></Field>
        <Btn type="submit" disabled={numBusy || !num}>{numBusy ? 'Saving…' : 'Save numbering'}</Btn>
      </form>
      {num && <p className="muted" style={{ marginTop: 12 }}>Your next bill will be <b>{(numF.prefix || 'GST')}/{num.fy}/{numF.next || num.next}</b>. Numbers restart at 1 on every 1 April. If your last paper bill was 349, enter 350 — you can move the number forward but never back, so no bill number repeats.</p>}
    </Card>

    <Card title="GST rates" className="mt">
      <form className="row end" onSubmit={addGst}>
        <Field label="Name"><input required placeholder="e.g. GST 18%" value={g.name} onChange={(e) => setG({ ...g, name: e.target.value })} /></Field>
        <Field label="Rate %"><input required type="number" min="0" max="100" step="0.01" value={g.rate} onChange={(e) => setG({ ...g, rate: e.target.value })} /></Field>
        <Btn type="submit" icon={Plus}>Add rate</Btn>
      </form>
      {gsts.length ? <div className="chips">{gsts.map((x) => (editing?.id === x._id ? (
        <form className="chip editing" key={x._id} onSubmit={saveGst}>
          <input aria-label="GST name" required value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
          <input aria-label="GST rate" required type="number" min="0" max="100" step="0.01" value={editing.rate} onChange={(e) => setEditing({ ...editing, rate: e.target.value })} />
          <button type="submit" aria-label="Save"><Check size={14} /></button><button type="button" aria-label="Cancel" onClick={() => setEditing(null)}><X size={14} /></button>
        </form>) : (
        <span className="chip" key={x._id}>{x.name} <b>{x.rate}%</b>
          <button type="button" aria-label={`Edit ${x.name}`} onClick={() => setEditing({ id: x._id, name: x.name, rate: String(x.rate) })}><Pencil size={14} /></button>
          <button type="button" aria-label={`Delete ${x.name}`} onClick={() => delGst(x)}><Trash2 size={14} /></button></span>)))}</div>
        : <Empty>No GST rates yet. Add the rates you want to assign to products.</Empty>}
    </Card>
  </>);
}
