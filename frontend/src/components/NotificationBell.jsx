import { Bell, CheckCheck } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { relative } from '../lib/format';
import { shownAsRead, useNotifications } from '../lib/notifications';
import { useSave } from '../lib/use-save';

export default function NotificationBell() {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const navigate = useNavigate();
  const { data } = useNotifications();
  const markRead = useSave((id) => api.post(`/notifications/${id}/read`), { optimistic: [[['notifications'], shownAsRead]] });
  const markAll = useSave(() => api.post('/notifications/read-all'), { optimistic: [[['notifications'], shownAsRead]] });

  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => !ref.current?.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const unread = data?.unread ?? 0;
  const go = (n) => {
    if (!n.readAt) markRead.mutate(n.id);
    setOpen(false);
    if (n.link) navigate(n.link);
  };

  return (
    <div className="notif" ref={ref}>
      <button className="topbar__icon-btn" aria-label={`Notifications${unread ? ` (${unread} unread)` : ''}`} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <Bell size={16} strokeWidth={2} />
        {unread > 0 && <span className="topbar__notif-count">{unread > 9 ? '9+' : unread}</span>}
      </button>
      {open && (
        <div className="notif__panel">
          <div className="notif__head">
            <strong>Notifications</strong>
            {unread > 0 && <button className="link-btn" onClick={() => markAll.mutate()}><CheckCheck size={13} /> Mark all read</button>}
          </div>
          <div className="notif__list">
            {(data?.items ?? []).slice(0, 8).map((n) => (
              <button key={n.id} className={`notif__item ${n.readAt ? '' : 'is-unread'}`} onClick={() => go(n)}>
                <span className="notif__title">{n.title}</span>
                {n.body && <span className="notif__body">{n.body}</span>}
                <span className="notif__time">{relative(n.createdAt)}</span>
              </button>
            ))}
            {!data?.items?.length && <div className="notif__empty">You’re all caught up.</div>}
          </div>
          <Link to="/notifications" className="notif__all" onClick={() => setOpen(false)}>View all notifications</Link>
        </div>
      )}
    </div>
  );
}
