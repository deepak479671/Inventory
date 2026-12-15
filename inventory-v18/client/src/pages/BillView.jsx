import { useEffect, useState } from 'react';
import { ArrowLeft, Link2, MessageCircle, Pencil, Printer, Trash2 } from 'lucide-react';
import api, { errMsg } from '../api.js';
import { useApp } from '../context/AppContext.jsx';
import { billNo, inr } from '../lib/format.js';
import { Btn } from '../components/ui.jsx';
import Invoice from '../components/Invoice.jsx';
import PaymentsCard from '../components/PaymentsCard.jsx';

export default function BillView({ id, onBack, onEdit }) {
  const { settings: shop, toast } = useApp();
  const [bill, setBill] = useState(null);
  useEffect(() => { api.get(`/bills/${id}`).then((r) => setBill(r.data)).catch(() => { toast('This bill no longer exists', 'err'); onBack(); }); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!bill || !shop) return <p className="empty">Loading…</p>;

  const link = `${location.origin}/b/${bill.token}`;
  const whatsapp = () => {
    let p = (bill.customer?.phone || '').replace(/\D/g, '');
    if (p.length === 10) p = '91' + p; // default to India country code
    const text = `*${shop.name}*\nInvoice ${billNo(bill)} · Total ${inr(bill.total)}${bill.balance > 0 ? ` · Balance due ${inr(bill.balance)}` : ''}${bill.balance > 0 && shop.upiId ? `\nPay via UPI: ${shop.upiId}` : ''}\n\nView / download your bill:\n${link}\n\n${shop.footer || 'Thank you, visit again!'}`;
    window.open(`https://wa.me/${p}?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
  };
  const remove = async () => {
    if (!confirm(`Delete bill ${billNo(bill)}? Its items go back to stock, and your GST bill numbers will have a gap. This cannot be undone.`)) return;
    try { await api.delete(`/bills/${id}`); toast(`Bill ${billNo(bill)} deleted`); onBack(); } catch (x) { toast(errMsg(x), 'err'); }
  };
  const copy = async () => { await navigator.clipboard.writeText(link); toast('Bill link copied'); };

  return (<>
    <div className="noprint"><Btn variant="ghost" icon={ArrowLeft} onClick={onBack}>Back to bills</Btn></div>
    <Invoice bill={bill} shop={shop}>
      <Btn icon={Printer} onClick={() => window.print()}>Print</Btn>
      <Btn variant="whatsapp" icon={MessageCircle} onClick={whatsapp}>Send on WhatsApp</Btn>
      <Btn variant="ghost" icon={Link2} onClick={copy}>Copy bill link</Btn>
      <Btn variant="ghost" icon={Pencil} onClick={() => onEdit(id)}>Edit</Btn>
      <Btn variant="danger" icon={Trash2} onClick={remove}>Delete</Btn>
    </Invoice>
    <PaymentsCard bill={bill} onChange={setBill} />
  </>);
}
