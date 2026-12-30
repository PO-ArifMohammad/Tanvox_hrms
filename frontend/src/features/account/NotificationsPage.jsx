import { useNavigate } from 'react-router-dom';
import { shownAsRead, useNotifications } from '../../lib/notifications';
import Page from '../../components/Page';
import { Card } from '../../components/Primitives';
import { Button } from '../../components/ui/Controls';
import { QueryState } from '../../components/ui/States';
import { api } from '../../lib/api';
import { dateTime } from '../../lib/format';
import { label } from '../../lib/labels';
import { useSave } from '../../lib/use-save';

export default function NotificationsPage() {
  const q = useNotifications();
  const navigate = useNavigate();
  const markAll = useSave(() => api.post('/notifications/read-all'), { optimistic: [[['notifications'], shownAsRead]] });
  const markRead = useSave((id) => api.post(`/notifications/${id}/read`), { optimistic: [[['notifications'], shownAsRead]] });

  return (
    <Page title="Notifications" eyebrow="Inbox" actions={q.data?.unread ? <Button variant="ghost" onClick={() => markAll.mutate()}>Mark all as read</Button> : null}>
      <QueryState query={q} empty={(d) => !d.items.length} emptyTitle="No notifications" emptyBody="Approvals, assignments and announcements will show up here.">
        {(d) => (
          <Card>
            <div className="mini-list" style={{ padding: '4px 18px' }}>
              {d.items.map((n) => (
                <button
                  key={n.id}
                  className="mini-list__row"
                  style={{ background: 'none', border: 'none', borderBottom: '1px solid var(--rule)', textAlign: 'left', width: '100%', opacity: n.readAt ? 0.7 : 1 }}
                  onClick={() => { if (!n.readAt) markRead.mutate(n.id); if (n.link) navigate(n.link); }}
                >
                  <span className="mono muted" style={{ width: 90 }}>{label(n.type)}</span>
                  <span className="mini-list__name">
                    <strong style={{ fontWeight: n.readAt ? 500 : 700 }}>{n.title}</strong>
                    {n.body && <span className="muted"> — {n.body}</span>}
                  </span>
                  <span className="mini-list__date">{dateTime(n.createdAt)}</span>
                </button>
              ))}
            </div>
          </Card>
        )}
      </QueryState>
    </Page>
  );
}
