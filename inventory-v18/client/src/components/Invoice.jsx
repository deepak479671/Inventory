import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { billNo, dateTime, inr, payStatus } from '../lib/format.js';
import { isInterState, placeOfSupply } from '../lib/gst.js';

/** Shared by the in-app bill view and the public customer link. */
export default function Invoice({ bill: b, shop, children }) {
  const due = payStatus(b) === 'paid' ? 0 : b.balance ?? b.total;
  const showBank = !!(shop.accountNumber || shop.upiId || shop.bankName) && (!shop.bankOnlyWhenDue || due > 0);
  // UPI payment link for exactly the amount still due — scanning it opens any UPI app with the amount filled in
  const upiLink = shop.upiId && due > 0 ? `upi://pay?pa=${encodeURIComponent(shop.upiId)}&pn=${encodeURIComponent(shop.accountHolder || shop.name || '')}&am=${due.toFixed(2)}&cu=INR&tn=${encodeURIComponent(`Bill ${billNo(b)}`)}` : '';
  const [qr, setQr] = useState('');
  useEffect(() => {
    let live = true;
    if (!upiLink) setQr(''); else QRCode.toDataURL(upiLink, { margin: 1, width: 240, errorCorrectionLevel: 'M' }).then((u) => live && setQr(u)).catch(() => live && setQr(''));
    return () => { live = false; };
  }, [upiLink]);

  const status = payStatus(b), half = b.gstTotal / 2, inter = isInterState(shop.gstin, b.customer?.gstin), pos = placeOfSupply(shop.gstin, b.customer?.gstin); // other-state customer => IGST
  return (
    <article className="invoice card">
      <header className="inv-head">
        <small className="inv-title">{b.customer?.gstin ? 'TAX INVOICE' : 'INVOICE'}</small>
        <h2>{shop.name || 'Your Shop'}</h2>
        {shop.address && <div>{shop.address}</div>}
        <div>{[shop.phone, shop.email].filter(Boolean).join(' · ')}</div>
        {shop.gstin && <div><b>GSTIN:</b> {shop.gstin}</div>}
      </header>
      <div className="inv-meta">
        <div><small>Invoice</small><b>{billNo(b)}</b></div>
        <div><small>Date</small><b>{dateTime(b.createdAt)}</b></div>
        <div className="bill-to"><small>Bill to</small><b>{b.customer?.name || 'Walk-in Customer'}</b>{b.customer?.gstin && <span>GSTIN: {b.customer.gstin}</span>}{b.customer?.address && <span>{b.customer.address}</span>}{b.customer?.phone && <span>{b.customer.phone}</span>}{pos && <span>Place of supply: {pos}</span>}</div>
        <div><small>Payment</small><b style={{ textTransform: 'uppercase' }}>{status === 'paid' ? `Paid · ${b.paymentMode}` : status === 'partial' ? 'Partly paid' : 'Payment pending'}</b></div>
      </div>
      <div className="scroll"><table>
        <thead><tr><th>#</th><th>Item</th><th className="r">Qty</th><th className="r">Price</th><th className="r">GST</th><th className="r">Amount</th></tr></thead>
        <tbody>{b.items.map((i, k) => (
          <tr key={k}><td>{k + 1}</td><td>{i.name}{i.kind === 'service' && <small className="muted block">Service</small>}{i.description && <small className="muted block desc">{i.description}</small>}</td><td className="r">{i.qty} {i.unit}</td>
            <td className="r">{inr(i.price)}</td><td className="r">{i.gstRate}%</td><td className="r">{inr(i.gross ?? i.total)}</td></tr>))}
        </tbody>
      </table></div>
      <div className="inv-totals">
        {b.discount > 0 && <><div><span>Sub-total</span><span>{inr(b.grossTotal)}</span></div><div className="disc"><span>Discount{b.discountType === 'percent' ? ` (${b.discountValue}%)` : ''}</span><span>− {inr(b.discount)}</span></div></>}
        <div><span>Taxable value</span><span>{inr(b.subtotal)}</span></div>
        {inter ? <div><span>IGST</span><span>{inr(b.gstTotal)}</span></div> : <><div><span>CGST</span><span>{inr(half)}</span></div><div><span>SGST</span><span>{inr(half)}</span></div></>}
        <div className="grand"><span>Grand Total</span><span>{inr(b.total)}</span></div>
        {status !== 'paid' && <><div><span>Amount paid</span><span>{inr(b.amountPaid || 0)}</span></div><div className="grand due"><span>Balance due</span><span>{inr(b.balance ?? b.total)}</span></div></>}
      </div>
      {showBank && (
        <section className="inv-bank">
          <div className="bank-info">
            <h4>{due > 0 ? 'Pay by bank transfer or UPI' : 'Bank details'}</h4>
            <dl>{[['Account name', shop.accountHolder || shop.name], ['Bank', shop.bankName], ['Account no.', shop.accountNumber], ['IFSC', shop.ifsc], ['Branch', shop.branch], ['Account type', shop.accountType], ['UPI ID', shop.upiId]]
              .filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
            {due > 0 && <p className="bank-note">Please mention bill no. <b>{billNo(b)}</b> while paying.</p>}
          </div>
          {qr && <div className="bank-qr"><img src={qr} alt={`UPI QR code to pay ${inr(due)}`} /><small>Scan to pay <b>{inr(due)}</b></small></div>}
        </section>)}
      <p className="inv-foot">{b.pricesIncludeGst ? 'Prices are inclusive of GST. ' : ''}{shop.footer || 'Thank you, visit again!'}</p>
      {children && <div className="noprint row">{children}</div>}
    </article>
  );
}
