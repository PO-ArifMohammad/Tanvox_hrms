import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Pin, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAuth } from '../../auth/auth-context';
import { P } from '../../auth/permissions';
import Page from '../../components/Page';
import StatusStamp from '../../components/StatusStamp';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { Button, Field, Select } from '../../components/ui/Controls';
import Modal from '../../components/ui/Modal';
import { QueryState } from '../../components/ui/States';
import { useToast } from '../../components/ui/toast-context';
import { api } from '../../lib/api';
import { date, isoDay, relative, todayIso } from '../../lib/format';
import { useDepartments } from '../../lib/lookups';
import { useSave } from '../../lib/use-save';
import './Announcements.css';

export default function AnnouncementsPage() {
  const { can } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const publish = can(P.AnnouncementsPublish);
  const [includeExpired, setIncludeExpired] = useState(false);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const q = useQuery({ queryKey: ['announcements', includeExpired], queryFn: () => api.get('/announcements', { includeExpired: includeExpired || undefined }) });

  // Mark everything visible as read once the list is on screen.
  const unread = q.data?.filter((a) => !a.read).map((a) => a.id).join(',');
  useEffect(() => {
    if (!unread) return;
    Promise.all(unread.split(',').map((id) => api.post(`/announcements/${id}/read`).catch(() => {})))
      .then(() => { qc.invalidateQueries({ queryKey: ['announcements'] }); qc.invalidateQueries({ queryKey: ['dashboard'] }); });
  }, [unread, qc]);

  return (
    <Page title="Announcements" eyebrow="Company noticeboard" actions={publish && <Button onClick={() => setEditing({})}><Plus size={14} /> New announcement</Button>}>
      {publish && (
        <div className="page-toolbar">
          <label className="check-row"><input type="checkbox" checked={includeExpired} onChange={(e) => setIncludeExpired(e.target.checked)} /> Show expired</label>
        </div>
      )}
      <QueryState query={q} empty={(d) => !d.length} emptyTitle="No announcements" emptyBody="Company news and notices will appear here.">
        {(rows) => (
          <div className="announce-list">
            {rows.map((a) => {
              const expired = a.expiresAt && new Date(a.expiresAt) < new Date();
              return (
                <article key={a.id} className={`announce-card ${a.pinned ? 'is-pinned' : ''}`} style={expired ? { opacity: 0.6 } : undefined}>
                  {a.pinned && <span className="announce-card__pin"><Pin size={12} /> Pinned</span>}
                  <div className="announce-card__head">
                    <h3>{a.title}</h3>
                    <span className="announce-card__dept">{a.department?.name ?? 'Company-wide'}</span>
                  </div>
                  <div className="announce-card__body" style={{ whiteSpace: 'pre-wrap' }}>{a.body}</div>
                  <div className="announce-card__footer">
                    <span>{a.authorName ?? ''}{a.authorName ? ' · ' : ''}{relative(a.publishedAt)}{a.expiresAt ? ` · ${expired ? 'expired' : 'until'} ${date(a.expiresAt)}` : ''}</span>
                    <span className="inline">
                      {!a.read && <StatusStamp tone="ochre">New</StatusStamp>}
                      {publish && a.readCount !== undefined && <span className="muted">{a.readCount} read</span>}
                      {publish && <button className="icon-action" title="Edit" onClick={() => setEditing(a)}><Pencil size={13} /></button>}
                      {publish && <button className="icon-action icon-action--reject" title="Delete" onClick={() => setDeleting(a)}><Trash2 size={13} /></button>}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </QueryState>
      {editing && <AnnouncementModal a={editing.id ? editing : null} onClose={() => setEditing(null)} />}
      {deleting && (
        <ConfirmDialog title="Delete announcement" message={`Delete “${deleting.title}”?`} danger confirmLabel="Delete"
          onConfirm={async () => { await api.del(`/announcements/${deleting.id}`); qc.invalidateQueries({ queryKey: ['announcements'] }); toast.success('Announcement deleted'); }}
          onClose={() => setDeleting(null)} />
      )}
    </Page>
  );
}

function AnnouncementModal({ a, onClose }) {
  const departments = useDepartments();
  const [f, setF] = useState({ title: a?.title ?? '', body: a?.body ?? '', departmentId: a?.departmentId ?? '', pinned: a?.pinned ?? false, expiresAt: a?.expiresAt ? isoDay(a.expiresAt) : '' });
  const [error, setError] = useState(null);
  const save = useSave(() => {
    const body = {
      title: f.title.trim(), body: f.body.trim(), departmentId: f.departmentId || null, pinned: f.pinned,
      expiresAt: f.expiresAt ? new Date(`${f.expiresAt}T23:59:59`).toISOString() : null,
    };
    return a ? api.patch(`/announcements/${a.id}`, body) : api.post('/announcements', body);
  }, {
    refresh: [['announcements']],
    message: a ? 'Announcement updated' : 'Announcement published — everyone in the audience is notified',
    onDone: onClose,
    onError: (e) => setError(e.message),
  });
  return (
    <Modal title={a ? 'Edit announcement' : 'New announcement'} onClose={onClose} footer={<>
      <Button variant="ghost" onClick={onClose}>Cancel</Button>
      <Button loading={save.isPending} disabled={f.title.trim().length < 3 || f.body.trim().length < 3} onClick={() => save.mutate()}>{a ? 'Save' : 'Publish'}</Button>
    </>}>
      {error && <div className="form-error">{error}</div>}
      <div className="form-grid">
        <Field label="Title" full><input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} maxLength={160} /></Field>
        <Field label="Message" full><textarea rows={6} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} maxLength={5000} /></Field>
        <Field label="Audience">
          <Select value={f.departmentId} onChange={(v) => setF({ ...f, departmentId: v })} placeholder="Company-wide"
            options={(departments.data ?? []).filter((d) => d.isActive !== false).map((d) => ({ value: d.id, label: d.name }))} />
        </Field>
        <Field label="Expires on" hint="Optional"><input type="date" min={todayIso()} value={f.expiresAt} onChange={(e) => setF({ ...f, expiresAt: e.target.value })} /></Field>
        <Field full><label className="check-row"><input type="checkbox" checked={f.pinned} onChange={(e) => setF({ ...f, pinned: e.target.checked })} /> Pin to the top</label></Field>
      </div>
    </Modal>
  );
}
