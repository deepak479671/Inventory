import { useEffect, useState } from 'react';
import { CheckCheck, Plus, Trash2 } from 'lucide-react';
import api, { errMsg } from '../api.js';
import { useApp } from '../context/AppContext.jsx';
import { dateTime, inr, payStatus } from '../lib/format.js';
import { Badge, Btn, Card, Field, PayBadge } from './ui.jsx';

/** Payments received against a bill: shows what is paid/due, lets you record instalments and undo a wrong entry. */
export default function PaymentsCard({ bill, onChange }) {
  const { toast } = useApp();
  const status = payStatus(bill), legacy = !bill.paymentStatus, paid = bill.amountPaid ?? bill.total, due = bill.balance || 0;
  const list = legacy ? [{ _id: 'legacy', amount: bill.total, mode: bill.paymentMode, at: bill.createdAt, note: '' }] : bill.payments || [];
  const [f, setF] = useState({ amount: '', mode: 'cash', note: '' }), [busy, setBusy] = useState(false);
  useEffect(() => { setF((x) => ({ ...x, amount: due ? String(due) : '' })); }, [due, bill._id]);

  const receive = async (amount) => {
    setBusy(true);
    try { const { data } = await api.post(`/bills/${bill._id}/payments`, { amount, mode: f.mode, note: f.note }); onChange(data); setF((x) => ({ ...x, note: '' })); toast(data.balance > 0 ? `${inr(amount)} received — ${inr(data.balance)} still due` : 'Payment complete — bill fully paid'); }
    catch (x) { toast(errMsg(x), 'err'); } finally { setBusy(false); }
  };
  const remove = async (p) => {
    if (!confirm(`Remove this ${inr(p.amount)} payment? The amount will be due again.`)) return;
    try { const { data } = await api.delete(`/bills/${bill._id}/payments/${p._id}`); onChange(data); toast('Payment removed'); } catch (x) { toast(errMsg(x), 'err'); }
  };

  return (
    <Card className="noprint" title="Payments" action={<PayBadge status={status} />}>
      <div className="pay-sum">
        <div><small>Bill total</small><b>{inr(bill.total)}</b></div>
        <div><small>Received</small><b className="ok-text">{inr(paid)}</b></div>
        <div><small>Balance due</small><b className={due > 0 ? 'neg' : ''}>{inr(due)}</b></div>
      </div>
      {list.length > 0 && <div className="pay-list">{list.map((p) => (
        <div className="pay-row" key={p._id}>
          <div><b>{inr(p.amount)}</b> <Badge>{(p.mode || '').toUpperCase()}</Badge>{p.note && <small className="muted block">{p.note}</small>}</div>
          <small className="muted">{dateTime(p.at)}</small>
          {!legacy && <button type="button" className="icon-btn danger" aria-label="Remove payment" onClick={() => remove(p)}><Trash2 size={15} /></button>}
        </div>))}</div>}
      {due > 0 && (
        <form className="pay-form" onSubmit={(e) => { e.preventDefault(); receive(Number(f.amount)); }}>
          <div className="grid-2">
            <Field label="Amount received (₹)"><input required type="number" inputMode="decimal" min="0.01" max={due} step="0.01" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field>
            <Field label="Note (optional)"><input maxLength={120} placeholder="e.g. cheque no., UPI ref" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
          </div>
          <div className="seg">{['cash', 'upi', 'card'].map((m) => <button key={m} type="button" className={f.mode === m ? 'on' : ''} onClick={() => setF({ ...f, mode: m })}>{m.toUpperCase()}</button>)}</div>
          <div className="row"><Btn type="submit" icon={Plus} disabled={busy}>Receive payment</Btn><Btn variant="ghost" icon={CheckCheck} disabled={busy} onClick={() => receive(due)}>Mark fully paid ({inr(due)})</Btn></div>
        </form>)}
    </Card>
  );
}
