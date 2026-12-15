import { useEffect, useState } from 'react';
import axios from 'axios';
import { API_BASE } from '../api.js';
import { Printer } from 'lucide-react';
import { applyTheme } from '../lib/theme.js';
import { Btn } from '../components/ui.jsx';
import Invoice from '../components/Invoice.jsx';

/** Customer-facing bill — no login, opened via /b/<token>. */
export default function PublicBill({ token }) {
  const [d, setD] = useState(null), [err, setErr] = useState('');
  useEffect(() => {
    axios.get(`${API_BASE}/api/public/bill/${token}`).then((r) => { setD(r.data); applyTheme(r.data.shop.theme); }).catch(() => setErr('This bill link is invalid or has expired.'));
  }, [token]);
  if (err) return <p className="empty" style={{ marginTop: 80 }}>{err}</p>;
  if (!d) return <p className="empty" style={{ marginTop: 80 }}>Loading…</p>;
  return (<main className="public"><Invoice bill={d.bill} shop={d.shop}><Btn icon={Printer} onClick={() => window.print()}>Download / Print (Save as PDF)</Btn></Invoice></main>);
}
