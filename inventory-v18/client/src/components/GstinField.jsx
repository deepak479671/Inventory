import { useEffect, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import api from '../api.js';
import { GSTIN_RE, STATES, gstinValid } from '../lib/gst.js';
import { Badge } from './ui.jsx';

/**
 * GSTIN input that checks the number as you type, shows the state and PAN it contains, and — when a GST lookup service
 * is configured on the server — fetches the business name, status and address. onFound(details) lets the form fill itself.
 */
export default function GstinField({ value, onChange, onFound }) {
  const g = (value || '').trim().toUpperCase(), [info, setInfo] = useState(null), [busy, setBusy] = useState(false), found = useRef(onFound);
  found.current = onFound;
  const check = g.length === 15 ? (!GSTIN_RE.test(g) ? 'format' : gstinValid(g) ? 'ok' : 'checksum') : 'typing';

  const run = (refresh) => {
    let live = true; setBusy(true);
    api.get(`/gstin/${g}`, { params: refresh ? { refresh: 1 } : {} })
      .then((r) => { if (!live) return; setInfo(r.data); if (r.data.lookup === 'ok') found.current(r.data); })
      .catch((e) => live && setInfo({ lookup: 'failed', message: e.response?.data?.message || 'Could not fetch the details right now' }))
      .finally(() => live && setBusy(false));
    return () => { live = false; };
  };
  useEffect(() => { setInfo(null); if (check !== 'ok') return undefined; return run(false); }, [g, check]); // eslint-disable-line react-hooks/exhaustive-deps

  const active = !info?.status || /^active$/i.test(info.status);
  return (
    <div className="gstin-field">
      <label className="field"><span>GSTIN</span><input maxLength={15} autoComplete="off" value={value || ''} onChange={(e) => onChange(e.target.value.toUpperCase())} /></label>
      <div className="gstin-info" aria-live="polite">
        {g.length === 0 && <span className="muted">15 characters — the business name and address are filled in for you</span>}
        {g.length > 0 && check === 'typing' && <span className="muted">{15 - g.length} more character{15 - g.length === 1 ? '' : 's'}</span>}
        {check === 'format' && <span className="neg">This does not look like a GSTIN (for example 27ABCDE1234F1Z5)</span>}
        {check === 'checksum' && <span className="neg">The check digit does not match — please re-check this GSTIN</span>}
        {check === 'ok' && <>
          <span className="muted">State: <b>{STATES[g.slice(0, 2)]}</b> · PAN: <b>{g.slice(2, 12)}</b></span>
          {busy && <span className="muted">Fetching details…</span>}
          {!busy && info?.lookup === 'ok' && (
            <div className={active ? 'gstin-ok' : 'gstin-bad'}>
              <b>{info.legalName || info.tradeName}</b>{info.tradeName && info.legalName && info.tradeName !== info.legalName ? <> · {info.tradeName}</> : null}
              <div>{[info.status && <Badge key="s" tone={active ? 'ok' : 'danger'}>{info.status}</Badge>, info.taxpayerType, info.constitution].filter(Boolean).map((x, i) => <span key={i} style={{ marginRight: 8 }}>{x}</span>)}</div>
              {!active && <div>This GSTIN is not active — check before billing.</div>}
              <small className="muted">{info.source === 'cache' ? 'Saved from an earlier lookup · ' : ''}Please verify the details before saving. <button type="button" className="linkbtn" onClick={() => run(true)}><RefreshCw size={12} /> Refresh</button></small>
            </div>)}
          {!busy && info && ['off', 'failed'].includes(info.lookup) && <span className={info.lookup === 'failed' ? 'gstin-warn' : 'muted'}>{info.message}{info.lookup === 'failed' && <> <button type="button" className="linkbtn" onClick={() => run(false)}>Retry</button></>}</span>}
        </>}
      </div>
    </div>
  );
}
