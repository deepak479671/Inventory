import { useEffect, useMemo, useState } from 'react';
import { Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import api, { errMsg } from '../api.js';
import { useApp } from '../context/AppContext.jsx';
import { inr, marginPct } from '../lib/format.js';
import Controls from '../components/Controls.jsx';
import { sortBy } from '../lib/sort.js';
import { Badge, Btn, Card, Empty, Err, Field, PageHeader } from '../components/ui.jsx';

const P_SORTS = [
  { id: 'name', label: 'Name (A–Z)', dir: 'asc', get: (p) => p.name },
  { id: 'selling', label: 'Selling price', dir: 'asc', get: (p) => p.sellingPrice },
  { id: 'cost', label: 'Purchase cost', dir: 'asc', get: (p) => p.costPrice },
  { id: 'profit', label: 'Profit per unit', dir: 'desc', get: (p) => p.sellingPrice - p.costPrice },
  { id: 'margin', label: 'Profit margin %', dir: 'desc', get: (p) => (p.sellingPrice > 0 ? (p.sellingPrice - p.costPrice) / p.sellingPrice : 0) },
  { id: 'stock', label: 'Stock quantity', dir: 'asc', get: (p) => p.stock },
  { id: 'recent', label: 'Recently added', dir: 'desc', get: (p) => p.createdAt },
];
const EMPTY = { name: '', sku: '', hsnCode: '', unit: 'pcs', costPrice: '', sellingPrice: '', stock: 0, lowStockAt: 5, gst: '' };

export default function Products() {
  const { toast } = useApp();
  const [list, setList] = useState([]), [gsts, setGsts] = useState([]), [f, setF] = useState(EMPTY), [editId, setEditId] = useState(null), [open, setOpen] = useState(false), [q, setQ] = useState(''), [err, setErr] = useState('');
  const [stockF, setStockF] = useState('all'), [gstF, setGstF] = useState('all'), [priceF, setPriceF] = useState('all'), [sortKey, setSortKey] = useState('name'), [dir, setDir] = useState('asc');
  const load = () => api.get('/products').then((r) => setList(r.data));
  useEffect(() => { load(); api.get('/gst').then((r) => setGsts(r.data)); }, []);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const sortOpt = P_SORTS.find((s) => s.id === sortKey);
  const shown = useMemo(() => sortBy(list.filter((p) => {
    const m = p.sellingPrice > 0 ? (p.sellingPrice - p.costPrice) / p.sellingPrice : 0;
    return `${p.name} ${p.sku || ''}`.toLowerCase().includes(q.toLowerCase())
      && (stockF === 'all' || (stockF === 'out' ? p.stock <= 0 : stockF === 'low' ? p.stock > 0 && p.stock <= p.lowStockAt : p.stock > p.lowStockAt))
      && (gstF === 'all' || (gstF === 'none' ? !p.gst : p.gst?._id === gstF))
      && (priceF === 'all' || (priceF === 'loss' ? p.sellingPrice < p.costPrice : m >= 0 && m < 0.1));
  }), sortOpt.get, dir), [list, q, stockF, gstF, priceF, sortOpt, dir]);
  const dirty = !!q || stockF !== 'all' || gstF !== 'all' || priceF !== 'all';
  const clear = () => { setQ(''); setStockF('all'); setGstF('all'); setPriceF('all'); };
  const profit = (+f.sellingPrice || 0) - (+f.costPrice || 0), margin = marginPct(+f.costPrice, +f.sellingPrice), filled = f.costPrice !== '' && f.sellingPrice !== '';

  const close = () => { setOpen(false); setEditId(null); setF(EMPTY); setErr(''); };
  const edit = (p) => { setEditId(p._id); setF({ ...p, gst: p.gst?._id || '' }); setOpen(true); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const submit = async (e) => {
    e.preventDefault(); setErr('');
    try { editId ? await api.put(`/products/${editId}`, f) : await api.post('/products', f); toast(editId ? 'Product updated' : 'Product added'); close(); load(); }
    catch (x) { setErr(errMsg(x)); }
  };
  const del = async (p) => { if (confirm(`Delete "${p.name}"?`)) { await api.delete(`/products/${p._id}`); toast('Product deleted'); load(); } };

  return (<>
    <PageHeader title="Products" subtitle={`${list.length} products`}>{!open && <Btn icon={Plus} onClick={() => setOpen(true)}>Add product</Btn>}</PageHeader>
    {open && (
      <Card title={editId ? 'Edit product' : 'New product'} action={<button className="icon-btn" onClick={close} aria-label="Close"><X size={18} /></button>}>
        <form onSubmit={submit}>
          <div className="grid-3">
            <Field label="Product name"><input required autoFocus value={f.name} onChange={set('name')} /></Field>
            <Field label="SKU / code"><input value={f.sku || ''} onChange={set('sku')} /></Field>
            <Field label="HSN code" hint="Needed for GST reports"><input inputMode="numeric" value={f.hsnCode || ''} onChange={set('hsnCode')} /></Field>
            <Field label="Unit"><input value={f.unit} onChange={set('unit')} /></Field>
            <Field label="Purchase price (cost)" hint="Only you see this — never printed on bills"><input required type="number" min="0" step="0.01" value={f.costPrice} onChange={set('costPrice')} /></Field>
            <Field label="Selling price" hint={filled ? (profit >= 0 ? `Profit ${inr(profit)} per unit · margin ${margin}% (max discount before loss)` : `Loss of ${inr(-profit)} per unit`) : 'Price you sell at'}><input required type="number" min="0" step="0.01" value={f.sellingPrice} onChange={set('sellingPrice')} /></Field>
            <Field label="GST"><select value={f.gst} onChange={set('gst')}><option value="">No GST</option>{gsts.map((g) => <option key={g._id} value={g._id}>{g.name}</option>)}</select></Field>
            {!editId && <Field label="Opening stock"><input type="number" min="0" step="any" value={f.stock} onChange={set('stock')} /></Field>}
            <Field label="Low-stock alert at"><input type="number" min="0" step="any" value={f.lowStockAt} onChange={set('lowStockAt')} /></Field>
          </div>
          <Err msg={err} />
          <div className="row"><Btn type="submit">{editId ? 'Update product' : 'Add product'}</Btn><Btn variant="ghost" onClick={close}>Cancel</Btn></div>
        </form>
      </Card>)}
    <Card>
      <Controls search={{ value: q, onChange: setQ, placeholder: 'Search by name or SKU' }}
        filters={[
          { label: 'Stock', value: stockF, onChange: setStockF, options: [['all', 'All'], ['in', 'In stock'], ['low', 'Low stock'], ['out', 'Out of stock']] },
          { label: 'GST', value: gstF, onChange: setGstF, options: [['all', 'All'], ['none', 'No GST'], ...gsts.map((g) => [g._id, g.name])] },
          { label: 'Price check', value: priceF, onChange: setPriceF, options: [['all', 'All'], ['loss', 'Selling below cost'], ['thin', 'Margin under 10%']] }]}
        sort={{ options: P_SORTS, value: sortKey, dir, onChange: (id) => { setSortKey(id); setDir(P_SORTS.find((s) => s.id === id).dir); }, onDir: () => setDir(dir === 'asc' ? 'desc' : 'asc') }}
        dirty={dirty} onClear={clear} summary={`Showing ${shown.length} of ${list.length} products`} />
      {shown.length ? <div className="scroll"><table className="rtable">
        <thead><tr><th>Product</th><th className="r">Cost</th><th className="r">Selling</th><th>Profit / unit</th><th>GST</th><th>Stock</th><th /></tr></thead>
        <tbody>{shown.map((p) => { const pr = p.sellingPrice - p.costPrice; return (
          <tr key={p._id}><td><b>{p.name}</b>{p.sku && <small className="muted block">{p.sku}</small>}</td>
            <td data-label="Cost" className="r">{inr(p.costPrice)}</td><td data-label="Selling" className="r"><b>{inr(p.sellingPrice)}</b></td>
            <td data-label="Profit / unit"><Badge tone={pr >= 0 ? 'ok' : 'danger'}>{inr(pr)} · {marginPct(p.costPrice, p.sellingPrice)}%</Badge></td><td data-label="GST">{p.gst ? `${p.gst.rate}%` : '—'}</td>
            <td data-label="Stock"><Badge tone={p.stock <= p.lowStockAt ? 'danger' : 'muted'}>{p.stock} {p.unit}</Badge></td>
            <td className="r nowrap"><button className="icon-btn" onClick={() => edit(p)} aria-label="Edit"><Pencil size={16} /></button><button className="icon-btn danger" onClick={() => del(p)} aria-label="Delete"><Trash2 size={16} /></button></td></tr>); })}
        </tbody></table></div> : <Empty>No products found.</Empty>}
    </Card>
  </>);
}
