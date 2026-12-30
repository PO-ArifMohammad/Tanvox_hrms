import './Primitives.css';

export function Card({ children, className = '', ...rest }) {
  return <div className={`ledger-card ${className}`} {...rest}>{children}</div>;
}

export function SectionLabel({ index, children }) {
  return (
    <div className="section-label">
      {index && <span className="section-label__index">{index}</span>}
      <span className="section-label__text">{children}</span>
    </div>
  );
}

export function StatCard({ label, value, sub, tone = 'ink' }) {
  return (
    <div className="stat-card">
      <span className="stat-card__label">{label}</span>
      <span className={`stat-card__value stat-card__value--${tone}`}>{value}</span>
      {sub && <span className="stat-card__sub">{sub}</span>}
    </div>
  );
}

export function EmptyState({ title, body }) {
  return (
    <div className="empty-state">
      <p className="empty-state__title">{title}</p>
      <p className="empty-state__body">{body}</p>
    </div>
  );
}
