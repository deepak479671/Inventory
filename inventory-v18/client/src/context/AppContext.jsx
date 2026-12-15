import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import api from '../api.js';
import { applyTheme } from '../lib/theme.js';

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

export function AppProvider({ children }) {
  const [settings, setSettings] = useState(null), [toasts, setToasts] = useState([]);

  const toast = useCallback((msg, type = 'ok') => {
    const id = Math.random();
    setToasts((t) => [...t, { id, msg, type }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3500);
  }, []);

  useEffect(() => { api.get('/shop').then((r) => { setSettings(r.data); applyTheme(r.data.theme); }).catch(() => {}); }, []);

  const save = useCallback(async (patch) => {
    const { data } = await api.put('/shop', patch);
    setSettings(data); applyTheme(data.theme);
    return data;
  }, []);

  const value = useMemo(() => ({ settings, save, toast }), [settings, save, toast]);
  return (<Ctx.Provider value={value}>{children}
    <div className="toasts" role="status">{toasts.map((t) => <div key={t.id} className={`toast ${t.type}`}>{t.msg}</div>)}</div>
  </Ctx.Provider>);
}
