import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/auth-context';
import { P } from '../auth/permissions';
import { api } from '../lib/api';
import { fullName } from '../lib/format';
import { label } from '../lib/labels';

/** Searches people (company users) or companies (Super Admin). */
export default function GlobalSearch() {
  const { user, can, hasNav } = useAuth();
  const navigate = useNavigate();
  const [text, setText] = useState('');
  const [term, setTerm] = useState('');
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const platform = user.role === 'SUPER_ADMIN';
  const enabled = term.length >= 2 && (platform || can(P.EmployeesDirectory));

  useEffect(() => {
    const t = setTimeout(() => setTerm(text.trim()), 250);
    return () => clearTimeout(t);
  }, [text]);
  useEffect(() => {
    const close = (e) => !ref.current?.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const { data, isFetching } = useQuery({
    queryKey: ['global-search', platform, term],
    queryFn: () => (platform ? api.get('/platform/companies', { search: term, pageSize: 6 }) : api.get('/employees', { search: term, pageSize: 6 })),
    enabled,
  });

  const pick = (item) => {
    setOpen(false);
    setText('');
    if (platform) navigate(`/companies?open=${item.id}`);
    else if (hasNav('employees')) navigate(`/employees?open=${item.id}`);
  };

  return (
    <div className="gsearch" ref={ref}>
      <label className="topbar__search">
        <Search size={14} strokeWidth={2} />
        <input
          value={text}
          onChange={(e) => { setText(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
          placeholder={platform ? 'Search companies…' : 'Search people…'}
          aria-label="Search"
        />
      </label>
      {open && enabled && (
        <div className="gsearch__panel">
          {isFetching && !data && <div className="notif__empty">Searching…</div>}
          {data?.items?.map((item) => (
            <button key={item.id} className="gsearch__item" onClick={() => pick(item)}>
              {platform ? (
                <>
                  <strong>{item.name}</strong>
                  <span>{item.code} · {item.plan?.name} · {label(item.status)}</span>
                </>
              ) : (
                <>
                  <strong>{fullName(item)}</strong>
                  <span>{item.designation?.name} · {item.department?.name}</span>
                  <span>{item.email} · {item.mobile}</span>
                </>
              )}
            </button>
          ))}
          {data && !data.items.length && <div className="notif__empty">No matches for “{term}”.</div>}
        </div>
      )}
    </div>
  );
}
