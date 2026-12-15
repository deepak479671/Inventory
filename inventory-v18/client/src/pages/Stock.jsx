import { useEffect, useState } from 'react';
import { PackagePlus } from 'lucide-react';
import api, { errMsg } from '../api.js';
import { useApp } from '../context/AppContext.jsx';
import { dateTime } from '../lib/format.js';
import { Badge, Btn, Card, Empty, Field, PageHeader } from '../components/ui.jsx';

export default function Stock() {
  const { toast } = useApp();
  const [products, setProducts] = useState([]), [hist, setHist] = useState([]), [f, setF] = useState({ product: '', qty: '', type: 'in', note: '' });
  const load = () => { api.get('/products').then((r) => setProducts(r.data)); api.get('/stock').then((r) => setHist(r.data)); };
  useEffect(load, []);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    try { await api.post('/stock', f); toast('Stock updated'); setF({ ...f, qty: '', note: '' }); load(); } catch (x) { toast(errMsg(x), 'err'); }
  };
  const current = products.find((p) => p._id === f.product);

  return (<>
    <PageHeader title="Stock" subtitle="Add purchases and adjust inventory" />
    <Card title="Update stock">
      <form onSubmit={submit}><div className="grid-4">
        <Field label="Product" hint={current ? `Current stock: ${current.stock} ${current.unit}` : ''}>
          <select required value={f.product} onChange={set('product')}><option value="">Select product</option>{products.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}</select></Field>
        <Field label="Type"><select value={f.type} onChange={set('type')}><option value="in">Stock in (purchase)</option><option value="out">Stock out (damage / adjust)</option></select></Field>
        <Field label="Quantity"><input required type="number" min="0.01" step="any" value={f.qty} onChange={set('qty')} /></Field>
        <Field label="Note"><input value={f.note} onChange={set('note')} placeholder="Optional" /></Field>
      </div>
        {current && <div className="row" style={{ marginBottom: 14 }}><div><b>{current.name}</b><small className="muted block">{current.stock} {current.unit} in stock</small></div></div>}
        <Btn type="submit" icon={PackagePlus}>Save</Btn></form>
    </Card>
    <Card title="History">
      {hist.length ? <div className="scroll"><table className="rtable">
        <thead><tr><th>Date</th><th>Product</th><th>Type</th><th className="r">Qty</th><th>Note</th></tr></thead>
        <tbody>{hist.map((h) => <tr key={h._id}><td data-label="Date">{dateTime(h.createdAt)}</td><td data-label="Product">{h.product?.name || '—'}</td>
          <td data-label="Type"><Badge tone={h.type === 'in' ? 'ok' : 'danger'}>{h.type === 'in' ? 'IN' : 'OUT'}</Badge></td><td data-label="Qty" className="r">{h.qty}</td><td data-label="Note" className="muted">{h.note}</td></tr>)}</tbody>
      </table></div> : <Empty>No stock movements yet.</Empty>}
    </Card>
  </>);
}
