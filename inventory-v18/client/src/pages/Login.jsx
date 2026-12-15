import { useState } from 'react';
import { LogIn } from 'lucide-react';
import api, { errMsg } from '../api.js';
import { Btn, Err, Field } from '../components/ui.jsx';

export default function Login({ onLogin }) {
  const [f, setF] = useState({ email: '', password: '' }), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr('');
    try { const { data } = await api.post('/auth/login', f); localStorage.setItem('token', data.token); onLogin(); }
    catch (x) { setErr(errMsg(x)); } finally { setBusy(false); }
  };
  return (
    <div className="login">
      <form className="card login-card" onSubmit={submit}>
        <div className="logo-mark">₹</div>
        <h1>Welcome back</h1><p className="muted">Sign in to manage your shop</p>
        <Field label="Email"><input type="email" autoFocus required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <Field label="Password"><input type="password" required value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field>
        <Err msg={err} />
        <Btn type="submit" icon={LogIn} disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</Btn>
      </form>
    </div>
  );
}
