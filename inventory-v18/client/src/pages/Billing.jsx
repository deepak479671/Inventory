import { useEffect, useMemo, useRef, useState } from 'react';
import { Minus, Plus, Receipt, Search, Trash2 } from 'lucide-react';
import api, { errMsg } from '../api.js';
import { useApp } from '../context/AppContext.jsx';
import { applyDiscount, breakEvenRate, priceLine, r2 } from '../lib/calc.js';
import { billNo, inr } from '../lib/format.js';
import { Badge, Btn, Card, Empty, Err, Field, PageHeader } from '../components/ui.jsx';
import CustomerPicker from '../components/CustomerPicker.jsx';

/** New bill, or — when `editId` is given — edit an existing one (same screen, pre-filled). */
export default function Billing({ onCreated, editId, onCancel }) {
  const { settings, toast } = useApp();
  const [editing, setEditing] = useState(null); // the original bill while editing
  const inclusive = editing ? !!editing.pricesIncludeGst : !!settings?.pricesIncludeGst;
  const [products, setProducts] = useState([]), [q, setQ] = useState(''), [cart, setCart] = useState({}), [tab, setTab] = useState('product'); // products = goods + services; cart: { [itemId]: { qty, rate } }
  const [cust, setCust] = useState({ kind: 'walkin', name: '', phone: '', customer: null }), [paymentMode, setPM] = useState('cash'), [pay, setPay] = useState({ status: 'paid', amount: '' }), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const [disc, setDisc] = useState({ type: 'amount', value: '' }), cartRef = useRef(null), [ready, setReady] = useState(false);
  const DRAFT = 'billDraft'; // an unfinished new bill is kept in this browser, so a refresh or an accidental tab close does not lose it
  const clearDraft = () => {
    setCart({}); setCust({ kind: 'walkin', name: '', phone: '', customer: null }); setDisc({ type: 'amount', value: '' }); setPay({ status: 'paid', amount: '' }); setPM('cash'); setErr('');
    localStorage.removeItem(DRAFT);
  };

  useEffect(() => {
    Promise.all([api.get('/products'), api.get('/services'), editId ? api.get(`/bills/${editId}`) : null]).then(([p, sv, b]) => {
      // services behave like items with unlimited stock, so the cart/totals code is shared
      const all = [...p.data.map((x) => ({ ...x, kind: 'product' })), ...sv.data.map((x) => ({ ...x, kind: 'service', sellingPrice: x.price, costPrice: x.costPrice || 0, stock: Infinity }))];
      setProducts(all);
      if (!b) {
        try { // new bill: bring back the unfinished one (only items that still exist, quantities limited to current stock)
          const d = JSON.parse(localStorage.getItem(DRAFT) || 'null'), c = {};
          for (const [id, v] of Object.entries(d?.cart || {})) { const it = all.find((x) => x._id === id); if (it && it.stock > 0) c[id] = { ...v, qty: Math.min(Number(v.qty) || 1, it.stock) }; }
          if (Object.keys(c).length) { setCart(c); setCust(d.cust); setPM(d.paymentMode); setDisc(d.disc); setPay(d.pay); toast('Your unfinished bill was restored'); }
        } catch { localStorage.removeItem(DRAFT); }
        setReady(true); return;
      }
      const bill = b.data, known = new Set(all.map((x) => x._id)), c = {};
      bill.items.forEach((l) => { const id = l.service || l.product; if (known.has(id)) c[id] = { qty: l.qty, rate: String(l.price), note: l.description || '' }; });
      if (Object.keys(c).length < bill.items.length) toast('Some items of this bill no longer exist and were skipped', 'err');
      const reg = bill.customer?.kind === 'registered', bc = bill.customer || {};
      setCart(c); setPM(bill.paymentMode);
      setDisc({ type: bill.discountType || 'amount', value: bill.discountValue ? String(bill.discountValue) : '' });
      setCust({ kind: reg ? 'registered' : 'walkin', name: reg ? '' : bc.name || '', phone: reg ? '' : bc.phone || '',
        customer: reg ? { _id: bc.customerId, name: bc.name, phone: bc.phone, gstin: bc.gstin, address: bc.address } : null });
      setEditing(bill);
    }).catch(() => { toast('This bill no longer exists', 'err'); onCancel?.(); });
  }, [editId]); // eslint-disable-line react-hooks/exhaustive-deps

  const before = useMemo(() => new Map((editing?.items || []).map((l) => [String(l.service || l.product), l])), [editing]);
  const avail = (p) => p.stock + (before.get(p._id)?.qty || 0); // stock this bill may still use (its own quantities are free again)
  const shown = useMemo(() => products.filter((p) => p.kind === tab && p.name.toLowerCase().includes(q.toLowerCase())), [products, q, tab]);
  const count = (k) => products.filter((p) => p.kind === k).length;
  const base = useMemo(() => products.filter((p) => cart[p._id]).map((p) => {
    const { qty: rawQty, rate, note } = cart[p._id], qty = Number(rawQty) || 0, price = Number(rate) || 0, o = before.get(p._id); // rawQty keeps what the user is typing ("" or "2.")
    const gstRate = o ? o.gstRate : p.gst?.rate || 0, unitCost = o ? o.cost / o.qty : p.costPrice, floor = breakEvenRate(unitCost, gstRate, inclusive);
    return { p, qty, rawQty, rate, note: note || '', price, gstRate, maxDisc: p.sellingPrice > 0 ? Math.max(0, ((p.sellingPrice - floor) / p.sellingPrice) * 100) : 0,
      ...priceLine({ sellingPrice: price, costPrice: unitCost, qty, gstRate, inclusive }) };
  }), [products, cart, inclusive, before]);

  const priced = useMemo(() => applyDiscount(base, disc), [base, disc]);
  const sum = (k) => r2(priced.lines.reduce((a, l) => a + l[k], 0));
  const totals = { taxable: sum('taxable'), gst: sum('gstAmt'), total: sum('total'), profit: sum('profit') };
  const dv = Number(disc.value) || 0, discInvalid = dv < 0 || (disc.type === 'percent' ? dv > 100 : dv > priced.gross);
  // payment: paid in full / part now / nothing now (balance stays due)
  const recv = pay.status === 'paid' ? totals.total : pay.status === 'pending' ? 0 : r2(Number(pay.amount) || 0), dueNow = r2(totals.total - recv);
  const partialBad = pay.status === 'partial' && !(recv > 0 && recv < totals.total);
  const walkinBad = !editId && dueNow > 0 && cust.kind === 'walkin' && !cust.name.trim() && !cust.phone.trim();
  const payInvalid = !editId && (partialBad || walkinBad);

  useEffect(() => {
    if (editId || !ready) return;
    if (Object.keys(cart).length) localStorage.setItem(DRAFT, JSON.stringify({ cart, cust, paymentMode, disc, pay })); else localStorage.removeItem(DRAFT);
  }, [cart, cust, paymentMode, disc, pay, editId, ready]);

  const setQty = (p, qty) => {
    if (qty <= 0) return setCart(({ [p._id]: _, ...rest }) => rest);
    if (qty > avail(p)) return toast(`Only ${avail(p)} ${p.unit} of ${p.name} available`, 'err');
    setCart((c) => ({ ...c, [p._id]: { ...c[p._id], qty, rate: c[p._id]?.rate ?? String(before.get(p._id)?.price ?? p.sellingPrice) } }));
  };
  const r3 = (n) => Math.round(n * 1000) / 1000;
  const patchLine = (p, patch) => setCart((c) => (c[p._id] ? { ...c, [p._id]: { ...c[p._id], ...patch } } : c));
  /** Typing a quantity: allows blank / decimals while editing and never exceeds available stock. */
  const typeQty = (p, raw) => {
    if (raw === '') return patchLine(p, { qty: '' });
    const n = Number(raw);
    if (Number.isNaN(n) || n < 0) return;
    if (n > avail(p)) { toast(`Only ${avail(p)} ${p.unit} of ${p.name} available`, 'err'); return patchLine(p, { qty: avail(p) }); }
    patchLine(p, { qty: raw });
  };
  const fixQty = (p) => setCart((c) => (!c[p._id] || Number(c[p._id].qty) > 0 ? c : { ...c, [p._id]: { ...c[p._id], qty: 1 } })); // blank/0 on leaving the field -> 1
  const setNote = (p, note) => patchLine(p, { note }); // free text shown on the bill: serial no., warranty…
  const setRate = (p, rate) => setCart((c) => ({ ...c, [p._id]: { ...c[p._id], rate } }));

  const save = async () => {
    setBusy(true); setErr('');
    try {
      const customer = cust.kind === 'registered' ? { kind: 'registered', id: cust.customer?._id } : { kind: 'walkin', name: cust.name, phone: cust.phone };
      const payload = { customer, paymentMode, ...(editId ? {} : { payment: { status: pay.status, amount: Number(pay.amount) || 0, mode: paymentMode } }), discount: { type: disc.type, value: dv }, items: base.map((l) => (l.p.kind === 'service' ? { kind: 'service', service: l.p._id, qty: l.qty, price: l.price, description: l.note } : { product: l.p._id, qty: l.qty, price: l.price, description: l.note })) };
      const { data } = editId ? await api.put(`/bills/${editId}`, payload) : await api.post('/bills', payload);
      localStorage.removeItem(DRAFT); toast(editId ? `Bill ${billNo(data)} updated` : `Bill ${billNo(data)} created`); onCreated(data._id);
    } catch (x) { setErr(errMsg(x)); setBusy(false); }
  };

  return (<>
    <PageHeader title={editId ? `Edit bill${editing ? ` ${billNo(editing)}` : ''}` : 'New bill'} subtitle={editId ? 'Stock is corrected automatically when you save' : inclusive ? 'Prices include GST' : 'GST is added on top of prices'}>
      {editId && <Btn variant="ghost" onClick={onCancel}>Cancel</Btn>}
    </PageHeader>
    <div className="pos">
      <div>
        <div className="seg tabs" role="tablist"><button role="tab" className={tab === 'product' ? 'on' : ''} onClick={() => setTab('product')}>Products ({count('product')})</button>
          <button role="tab" className={tab === 'service' ? 'on' : ''} onClick={() => setTab('service')}>Services ({count('service')})</button></div>
        <div className="search"><Search size={16} /><input placeholder={tab === 'service' ? 'Search services' : 'Search products'} value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <div className="tiles">{shown.map((p) => { const out = avail(p) <= 0; return (
          <button key={p._id} className="tile" disabled={out || (Number(cart[p._id]?.qty) || 0) >= avail(p)} onClick={() => setQty(p, r3((Number(cart[p._id]?.qty) || 0) + 1))}>
            <b>{p.name}</b>
            <span className="price">{inr(p.sellingPrice)}</span>
            <Badge tone={out ? 'danger' : 'muted'}>{p.kind === 'service' ? `per ${p.unit}` : out ? 'Out of stock' : `${avail(p)} ${p.unit}`}</Badge>
          </button>); })}
          {!shown.length && <Empty>{tab === 'service' ? 'No services yet — add them from the Services page.' : 'No products found.'}</Empty>}
        </div>
      </div>

      <div className="cart-wrap" ref={cartRef}>
        <Card title="Current bill" className="cart" action={!editId && base.length > 0 ? <button type="button" className="linkbtn" onClick={clearDraft}>Clear bill</button> : null}>
          {base.length ? base.map((l) => (
            <div className="cart-row" key={l.p._id}>
              <div className="cr-info"><b>{l.p.name}</b>
                {l.profit < 0 ? <small className="hint bad">Below cost! Loss {inr(-l.profit)}</small>
                  : l.p.kind === 'service' && !l.p.costPrice ? <small className="hint good">Service charge · {inr(l.profit)}</small>
                  : <small className="hint good">Profit {inr(l.profit)} · can discount up to {l.maxDisc.toFixed(1)}%</small>}
              </div>
              <label className="cr-rate"><span className="muted">Rate ₹</span>
                <input className="rate-in" type="number" inputMode="decimal" min="0" step="0.01" aria-label={`Rate for ${l.p.name}`} value={l.rate} onChange={(e) => setRate(l.p, e.target.value)} /></label>
              <div className="stepper"><button aria-label="Decrease" onClick={() => setQty(l.p, r3(l.qty - 1))}><Minus size={14} /></button>
                <input className="qty-in" type="number" inputMode="decimal" min="0" step="any" aria-label={`Quantity of ${l.p.name}`} value={l.rawQty} onChange={(e) => typeQty(l.p, e.target.value)} onBlur={() => fixQty(l.p)} onFocus={(e) => e.target.select()} />
                <button aria-label="Increase" onClick={() => setQty(l.p, r3(l.qty + 1))}><Plus size={14} /></button></div>
              <b className="amt">{inr(l.total)}</b>
              <button className="icon-btn danger cr-del" aria-label="Remove" onClick={() => setQty(l.p, 0)}><Trash2 size={15} /></button>
              <textarea className="cr-note" rows="2" maxLength="300" placeholder="Description for the bill — serial no., warranty… (optional)" aria-label={`Description for ${l.p.name}`} value={l.note} onChange={(e) => setNote(l.p, e.target.value)} />
            </div>)) : <Empty>Tap a product to add it.</Empty>}
          <div className="mt"><CustomerPicker value={cust} onChange={setCust} /></div>
          {!editId ? (
            <div className="pay-box">
              <div className="seg">{[['paid', 'Paid'], ['partial', 'Partial'], ['pending', 'Pending']].map(([k, l]) => <button key={k} className={pay.status === k ? 'on' : ''} onClick={() => setPay({ ...pay, status: k })}>{l}</button>)}</div>
              {pay.status === 'partial' && (
                <div className="row end">
                  <Field label="Received now (₹)"><input type="number" inputMode="decimal" min="0" step="0.01" aria-label="Amount received now" value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} /></Field>
                  <button type="button" className="linkbtn" onClick={() => setPay({ ...pay, amount: String(r2(totals.total / 2)) })}>Half</button>
                </div>)}
              {pay.status !== 'pending' && <div className="seg">{['cash', 'upi', 'card'].map((m) => <button key={m} className={paymentMode === m ? 'on' : ''} onClick={() => setPM(m)}>{m.toUpperCase()}</button>)}</div>}
              {partialBad && <small className="hint bad">Enter an amount above ₹0 and below the bill total</small>}
              {walkinBad && <small className="hint bad">Add the customer’s name or phone (or pick a registered customer) so this balance can be followed up</small>}
            </div>
          ) : editing && <p className="muted pay-note">Payments are managed on the bill page. Received so far: {inr(editing.amountPaid ?? editing.total)} of {inr(editing.total)}.</p>}

          <div className="disc-row">
            <b>Discount</b>
            <div className="seg"><button type="button" className={disc.type === 'amount' ? 'on' : ''} onClick={() => setDisc({ ...disc, type: 'amount' })}>₹</button>
              <button type="button" className={disc.type === 'percent' ? 'on' : ''} onClick={() => setDisc({ ...disc, type: 'percent' })}>%</button></div>
            <input type="number" inputMode="decimal" min="0" step="0.01" aria-label="Discount" placeholder={disc.type === 'percent' ? 'e.g. 5' : 'e.g. 100'} value={disc.value} onChange={(e) => setDisc({ ...disc, value: e.target.value })} />
          </div>
          {discInvalid && <small className="hint bad">Discount cannot exceed the bill total{disc.type === 'percent' ? ' (100%)' : ''}</small>}

          <div className="inv-totals">
            {priced.discount > 0 && <><div><span>Sub-total</span><span>{inr(priced.gross)}</span></div><div className="disc"><span>Discount</span><span>− {inr(priced.discount)}</span></div></>}
            <div><span>Taxable value</span><span>{inr(totals.taxable)}</span></div><div><span>GST</span><span>{inr(totals.gst)}</span></div>
            <div className="grand"><span>Total</span><span>{inr(totals.total)}</span></div>
            {!editId && pay.status !== 'paid' && <><div><span>Received now</span><span>{inr(recv)}</span></div><div className="due"><span>Balance due</span><span>{inr(dueNow)}</span></div></>}
            <div className="profit-line"><span>Your profit on this bill</span><b className={totals.profit < 0 ? 'neg' : ''}>{inr(totals.profit)}</b></div>
          </div>
          {base.length > 0 && totals.profit < 0 && <small className="hint bad">This bill sells below your purchase cost.</small>}
          <Err msg={err} />
          <Btn icon={Receipt} disabled={!base.length || busy || discInvalid || base.some((l) => l.qty <= 0) || payInvalid || (cust.kind === 'registered' && !cust.customer)} onClick={save}>{busy ? 'Saving…' : editId ? 'Save changes' : 'Create bill'}</Btn>
        </Card>
      </div>
    </div>

    {base.length > 0 && (
      <div className="cartbar">
        <div><small>{base.length} item{base.length > 1 ? 's' : ''}</small><b>{inr(totals.total)}</b></div>
        <Btn onClick={() => cartRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>Review bill</Btn>
      </div>)}
  </>);
}
