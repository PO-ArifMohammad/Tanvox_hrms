import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { initials } from '../../lib/format';
import { progressTone } from '../../lib/tone';
import { Spinner } from './States';

export function Pagination({ page, pageSize, total, onPage }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total <= pageSize) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <div className="pagination">
      <span>{from}–{to} of {total}</span>
      <div className="pagination__buttons">
        <button className="btn btn--ghost btn--sm" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page"><ChevronLeft size={14} /></button>
        <span style={{ alignSelf: 'center' }}>Page {page} / {pages}</span>
        <button className="btn btn--ghost btn--sm" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Next page"><ChevronRight size={14} /></button>
      </div>
    </div>
  );
}

export function Tabs({ tabs, active, onChange }) {
  return (
    <div className="tabs" role="tablist">
      {tabs.filter(Boolean).map((t) => (
        <button key={t.key} role="tab" aria-selected={active === t.key} className={`tabs__tab ${active === t.key ? 'is-active' : ''}`} onClick={() => onChange(t.key)}>
          {t.label}
          {t.count ? <span className="tabs__count">{t.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

export function ChipFilter({ options, value, onChange }) {
  return (
    <div className="page-toolbar__filters">
      {options.map((o) => (
        <button key={o.value} className={`chip-filter ${value === o.value ? 'is-active' : ''}`} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}

/** Debounced search box. */
export function SearchInput({ value, onChange, placeholder = 'Search…', delay = 300 }) {
  const [text, setText] = useState(value ?? '');
  useEffect(() => {
    if (text === (value ?? '')) return undefined;
    const t = setTimeout(() => onChange(text), delay);
    return () => clearTimeout(t);
  }, [text, value, onChange, delay]);
  return (
    <label className="search-input">
      <Search size={14} />
      <input value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
    </label>
  );
}

export function ProgressBar({ value, tone }) {
  const v = Math.max(0, Math.min(100, Math.round(value ?? 0)));
  const t = tone ?? progressTone(v);
  return (
    <div className="progress-bar" role="progressbar" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100}>
      <div className="progress-bar__track"><div className={`progress-bar__fill progress-bar__fill--${t}`} style={{ width: `${v}%` }} /></div>
      <span className="progress-bar__label">{v}%</span>
    </div>
  );
}

export function Avatar({ name }) {
  return <span className="avatar" aria-hidden="true">{initials(name)}</span>;
}

export function Person({ name, sub }) {
  return (
    <span className="person">
      <Avatar name={name} />
      <span className="person__text">
        <span className="person__name">{name}</span>
        {sub && <span className="person__sub">{sub}</span>}
      </span>
    </span>
  );
}

export function Field({ label, hint, error, full, children, htmlFor }) {
  return (
    <div className={`form-field ${full ? 'form-field--full' : ''} ${error ? 'form-field--error' : ''}`}>
      {label && <label htmlFor={htmlFor}>{label}</label>}
      {children}
      {error && <span className="field-error" role="alert">{error}</span>}
      {!error && hint && <span className="field-hint">{hint}</span>}
    </div>
  );
}

export function Button({ loading, children, variant = 'primary', size, ...rest }) {
  return (
    <button className={`btn btn--${variant} ${size ? `btn--${size}` : ''}`} disabled={loading || rest.disabled} {...rest}>
      {loading && <Spinner small />}
      {children}
    </button>
  );
}

export function Select({ value, onChange, options, placeholder, ...rest }) {
  return (
    <select value={value ?? ''} onChange={(e) => onChange(e.target.value)} {...rest}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) => (typeof o === 'string' ? <option key={o} value={o}>{o}</option> : <option key={o.value} value={o.value}>{o.label}</option>))}
    </select>
  );
}
