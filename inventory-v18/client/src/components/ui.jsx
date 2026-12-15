export const PageHeader = ({ title, subtitle, children }) => (
  <div className="page-h"><div><h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div><div className="row">{children}</div></div>);

export const Card = ({ title, action, children, className = '' }) => (
  <section className={`card ${className}`}>
    {(title || action) && <header className="card-h"><h3>{title}</h3>{action}</header>}{children}
  </section>);

export const Field = ({ label, hint, children }) => (
  <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>);

export const Btn = ({ variant = 'primary', icon: Icon, children, ...p }) => (
  <button type="button" className={`btn ${variant}`} {...p}>{Icon && <Icon size={16} />}{children}</button>);

export const Stat = ({ label, value, accent }) => (
  <div className={`stat ${accent ? 'accent' : ''}`}><span>{label}</span><b>{value}</b></div>);

export const PayBadge = ({ status }) => <span className={`badge ${status === 'paid' ? 'ok' : status === 'partial' ? 'warn' : 'danger'}`}>{status === 'paid' ? 'Paid' : status === 'partial' ? 'Partial' : 'Pending'}</span>;
export const Badge = ({ tone = 'muted', children }) => <span className={`badge ${tone}`}>{children}</span>;
export const Empty = ({ children }) => <p className="empty">{children}</p>;
export const Err = ({ msg }) => (msg ? <p className="err">{msg}</p> : null);
