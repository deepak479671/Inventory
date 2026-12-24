import { useEffect, useState } from 'react';
import { BarChart3, Boxes, FileSpreadsheet, FileText, LogOut, Menu, Package, Receipt, Settings, Users, Wrench } from 'lucide-react';
import { AppProvider, useApp } from './context/AppContext.jsx';
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Billing from './pages/Billing.jsx';
import Bills from './pages/Bills.jsx';
import BillView from './pages/BillView.jsx';
import Customers from './pages/Customers.jsx';
import Products from './pages/Products.jsx';
import Services from './pages/Services.jsx';
import GstReport from './pages/GstReport.jsx';
import Stock from './pages/Stock.jsx';
import Admin from './pages/Admin.jsx';
import PublicBill from './pages/PublicBill.jsx';

const NAV = [
  { id: 'dashboard', label: 'Dashboard', icon: BarChart3 }, { id: 'billing', label: 'New Bill', icon: Receipt },
  { id: 'bills', label: 'Bills', icon: FileText }, { id: 'customers', label: 'Customers', icon: Users }, { id: 'products', label: 'Products', icon: Package }, { id: 'services', label: 'Services', icon: Wrench },
  { id: 'stock', label: 'Stock', icon: Boxes }, { id: 'gst', label: 'GST Reports', icon: FileSpreadsheet }, { id: 'admin', label: 'Admin', icon: Settings },
];

const PAGES = NAV.map((n) => n.id);
/** The address bar keeps your place: #products, #bills/<id> (open bill), #billing/<id> (editing). Refresh and Back/Forward just work. */
const parseHash = () => { const [p, id] = window.location.hash.replace(/^#\/?/, '').split('/'); return { page: PAGES.includes(p) ? p : 'dashboard', id: id || null }; };

function Shell({ onLogout }) {
  const { settings } = useApp();
  const [route, setRoute] = useState(parseHash), [menu, setMenu] = useState(false);
  useEffect(() => { const f = () => { setRoute(parseHash()); setMenu(false); }; window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f); }, []);
  const to = (p, id) => { window.location.hash = id ? `${p}/${id}` : p; window.scrollTo(0, 0); };
  const { page } = route, billId = page === 'bills' ? route.id : null, editId = page === 'billing' ? route.id : null;
  const go = (p) => { setMenu(false); to(p); }, openBill = (id) => to('bills', id), startEdit = (id) => to('billing', id);

  let view;
  if (page === 'bills' && billId) view = <BillView id={billId} onBack={() => to('bills')} onEdit={startEdit} />;
  else if (page === 'bills') view = <Bills onOpen={openBill} onEdit={startEdit} />;
  else if (page === 'billing') view = <Billing key={editId || 'new'} editId={editId} onCreated={openBill} onCancel={() => openBill(editId)} />;
  else if (page === 'customers') view = <Customers />;
  else if (page === 'services') view = <Services />;
  else if (page === 'products') view = <Products />;
  else if (page === 'gst') view = <GstReport />;
  else if (page === 'stock') view = <Stock />;
  else if (page === 'admin') view = <Admin />;
  else view = <Dashboard />;

  return (
    <div className="shell">
      <header className="topbar"><button className="icon-btn" aria-label="Open menu" onClick={() => setMenu(true)}><Menu size={22} /></button><b>{settings?.name || 'Inventory'}</b></header>
      {menu && <div className="backdrop" onClick={() => setMenu(false)} />}
      <aside className={`sidebar ${menu ? 'open' : ''}`}>
        <div className="brand"><span className="logo-mark sm">₹</span><b>{settings?.name || 'Inventory'}</b></div>
        <nav>{NAV.map(({ id, label, icon: Icon }) => (
          <button key={id} className={page === id ? 'on' : ''} onClick={() => go(id)}><Icon size={18} /><span>{label}</span></button>))}
        </nav>
        <button className="logout" onClick={onLogout}><LogOut size={18} /><span>Logout</span></button>
      </aside>
      <main className="content">{view}</main>
    </div>
  );
}

export default function App() {
  const pub = window.location.pathname.match(/^\/b\/([a-f0-9]+)\/?$/);
  const [authed, setAuthed] = useState(() => !!localStorage.getItem('token'));
  useEffect(() => { const out = () => setAuthed(false); window.addEventListener('auth:expired', out); return () => window.removeEventListener('auth:expired', out); }, []);
  if (pub) return <PublicBill token={pub[1]} />;
  if (!authed) return <Login onLogin={() => setAuthed(true)} />;
  return <AppProvider><Shell onLogout={() => { localStorage.removeItem('token'); localStorage.removeItem('billDraft'); sessionStorage.clear(); setAuthed(false); }} /></AppProvider>;
}
