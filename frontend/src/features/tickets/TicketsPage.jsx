import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../auth/auth-context';
import { P } from '../../auth/permissions';
import DataTable from '../../components/DataTable';
import Page from '../../components/Page';
import { SectionLabel, StatCard } from '../../components/Primitives';
import StatusStamp from '../../components/StatusStamp';
import { Button, ChipFilter, Field, Pagination, Person, SearchInput, Select } from '../../components/ui/Controls';
import Modal from '../../components/ui/Modal';
import { QueryState } from '../../components/ui/States';
import { useToast } from '../../components/ui/toast-context';
import { api } from '../../lib/api';
import { dateTime, fullName, relative } from '../../lib/format';
import { label, options, PRIORITIES, TICKET_STATUSES } from '../../lib/labels';
import { peopleOptions, usePeople } from '../../lib/lookups';
import '../tasks/Tasks.css';
import { useSave } from '../../lib/use-save';

const useCategories = () => useQuery({ queryKey: ['tickets', 'categories'], queryFn: () => api.get('/tickets/categories'), staleTime: Infinity });

/** The counters above the list, in order. */
const COUNT_TONES = { OPEN: 'clay', IN_PROGRESS: 'ink', PENDING: 'ink', RESOLVED: 'approved' };

export default function TicketsPage() {
  const { can } = useAuth();
  const manage = can(P.TicketsManage);
  const [params, setParams] = useSearchParams();
  const [scope, setScope] = useState(manage ? 'all' : 'mine');
  const [status, setStatus] = useState('');
  const [priority, setPriority] = useState('');
  const [category, setCategory] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const categories = useCategories();
  const filters = { scope, status, priority, category, search, page, pageSize: 25 };
  const q = useQuery({ queryKey: ['tickets', 'list', filters], queryFn: () => api.get('/tickets', filters), placeholderData: (p) => p });
  const reset = (fn) => (v) => { fn(v); setPage(1); };
  const openId = params.get('ticket');

  return (
    <Page title="Helpdesk" eyebrow="Support tickets" actions={<Button onClick={() => setCreating(true)}><Plus size={14} /> Raise ticket</Button>}>
      {q.data && (
        <div className="stat-grid">
          {Object.entries(COUNT_TONES).map(([s, tone]) => (
            <StatCard key={s} label={label(s)} value={q.data.statusCounts?.[s] ?? 0} tone={tone} />
          ))}
        </div>
      )}
      <div className="page-toolbar">
        <div className="page-toolbar__filters">
          <SearchInput value={search} onChange={reset(setSearch)} placeholder="Search title or ID" />
          <Select className="select-sm" value={priority} onChange={reset(setPriority)} placeholder="Any priority" options={options(PRIORITIES)} />
          <Select className="select-sm" value={category} onChange={reset(setCategory)} placeholder="Any category" options={categories.data ?? []} />
        </div>
        <ChipFilter value={scope} onChange={reset(setScope)} options={[
          { value: 'mine', label: 'Raised by me' }, { value: 'assigned', label: 'Assigned to me' }, { value: 'testing', label: 'To test' }, ...(manage ? [{ value: 'all', label: 'All' }] : []),
        ]} />
      </div>
      <div className="page-toolbar">
        <ChipFilter value={status} onChange={reset(setStatus)} options={[{ value: '', label: 'Any status' }, ...options(TICKET_STATUSES)]} />
      </div>
      <QueryState query={q}>
        {(d) => (
          <>
            <DataTable rows={d.items} onRowClick={(t) => setParams({ ticket: t.id })} empty="No tickets match." columns={[
              { key: 'code', label: 'ID', mono: true },
              { key: 'title', label: 'Subject', render: (t) => <strong>{t.title}</strong> },
              { key: 'category', label: 'Category' },
              { key: 'raisedBy', label: 'Raised by', render: (t) => fullName(t.raisedBy) },
              { key: 'assignee', label: 'Assignee', render: (t) => (t.assignee ? fullName(t.assignee) : <span className="muted">Unassigned</span>) },
              { key: 'tester', label: 'Tester', render: (t) => (t.tester ? fullName(t.tester) : <span className="muted">—</span>) },
              { key: 'priority', label: 'Priority', render: (t) => <StatusStamp status={t.priority} /> },
              { key: 'createdAt', label: 'Opened', render: (t) => relative(t.createdAt) },
              { key: 'status', label: 'Status', render: (t) => <>{<StatusStamp status={t.status} />}{t.overdue && <StatusStamp tone="clay">SLA breached</StatusStamp>}</> },
            ]} />
            <Pagination page={d.page} pageSize={d.pageSize} total={d.total} onPage={setPage} />
          </>
        )}
      </QueryState>
      {creating && <CreateTicketModal onClose={() => setCreating(false)} onCreated={(t) => { setCreating(false); setParams({ ticket: t.id }); }} />}
      {openId && <TicketModal id={openId} onClose={() => setParams({})} />}
    </Page>
  );
}

function CreateTicketModal({ onClose, onCreated }) {
  const { can } = useAuth();
  const manage = can(P.TicketsManage);
  const categories = useCategories();
  const people = usePeople(manage);
  const [f, setF] = useState({ title: '', description: '', category: '', priority: 'MEDIUM', assigneeId: '', testerId: '' });
  const [error, setError] = useState(null);
  const save = useSave(() => api.post('/tickets', { ...f, title: f.title.trim(), description: f.description.trim() || undefined, assigneeId: f.assigneeId || undefined, testerId: f.testerId || undefined }), {
    refresh: [['tickets']],
    message: (t) => `${t.code} raised`,
    onDone: (t) => onCreated(t),
    onError: (e) => setError(e.message),
  });
  const set = (k) => (e) => setF({ ...f, [k]: e?.target ? e.target.value : e });
  return (
    <Modal title="Raise a ticket" onClose={onClose} footer={<>
      <Button variant="ghost" onClick={onClose}>Cancel</Button>
      <Button loading={save.isPending} disabled={f.title.trim().length < 5 || !f.category} onClick={() => save.mutate()}>Submit</Button>
    </>}>
      {error && <div className="form-error">{error}</div>}
      <div className="form-grid">
        <Field label="Subject" full hint="At least 5 characters."><input value={f.title} onChange={set('title')} maxLength={200} /></Field>
        <Field label="Category"><Select value={f.category} onChange={set('category')} placeholder="Select…" options={categories.data ?? []} /></Field>
        <Field label="Priority"><Select value={f.priority} onChange={set('priority')} options={options(PRIORITIES)} /></Field>
        {manage && <Field label="Assign to"><Select value={f.assigneeId} onChange={set('assigneeId')} placeholder="— Unassigned —" options={peopleOptions(people.data)} /></Field>}
        {manage && <Field label="Tester" hint="Checks the fix before the ticket is closed."><Select value={f.testerId} onChange={set('testerId')} placeholder="— None —" options={peopleOptions(people.data)} /></Field>}
        <Field label="Details" full><textarea rows={4} value={f.description} onChange={set('description')} maxLength={4000} /></Field>
      </div>
    </Modal>
  );
}

function TicketModal({ id, onClose }) {
  const { can, user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const manage = can(P.TicketsManage);
  const people = usePeople();
  const [comment, setComment] = useState('');
  const q = useQuery({ queryKey: ['tickets', id], queryFn: () => api.get(`/tickets/${id}`) });
  const refresh = () => { qc.invalidateQueries({ queryKey: ['tickets'] }); qc.invalidateQueries({ queryKey: ['dashboard'] }); };
  const update = useSave((body) => api.patch(`/tickets/${id}`, body), {
    optimistic: [[['tickets', id], (old, body) => ({ ...old, ...body })]],
    message: 'Ticket updated',
    onDone: refresh,
  });
  const addComment = useSave((body) => api.post(`/tickets/${id}/comments`, { body }), {
    optimistic: [[['tickets', id], (old, body) => {
      setComment('');
      return { ...old, activity: [...old.activity, { id: `sending-${Date.now()}`, kind: 'COMMENT', authorName: user.name, body, createdAt: new Date().toISOString() }] };
    }]],
    onDone: refresh,
    onError: (e, body) => { setComment(body); toast.error(e); },
  });

  return (
    <Modal title={q.data ? `${q.data.code} · ${q.data.title}` : 'Ticket'} size="wide" onClose={onClose}>
      <QueryState query={q}>
        {(t) => {
          const me = user.employee?.id;
          const isAssignee = t.assigneeId === me;
          const isRaiser = t.raisedById === me;
          const canWork = manage || isAssignee;
          const isTester = t.testerId === me;
          return (
            <>
              <div className="inline mb-24">
                <StatusStamp status={t.status} />
                <StatusStamp status={t.priority} />
                <span className="muted">{t.category} · opened {dateTime(t.createdAt)}{t.dueAt ? ` · target ${dateTime(t.dueAt)}` : ''}</span>
              </div>
              {t.description && <p style={{ fontSize: 13.5, whiteSpace: 'pre-wrap', marginTop: 0 }}>{t.description}</p>}
              <dl className="kv-grid mb-24">
                <div><dt>Raised by</dt><dd><Person name={fullName(t.raisedBy)} sub={t.raisedBy.code} /></dd></div>
                <div><dt>Assignee</dt><dd>{t.assignee ? <Person name={fullName(t.assignee)} sub={t.assignee.code} /> : 'Unassigned'}</dd></div>
                <div><dt>Tester</dt><dd>{t.tester ? <Person name={fullName(t.tester)} sub={t.tester.code} /> : '—'}</dd></div>
              </dl>
              {(canWork || isRaiser || isTester) && (
                <div className="form-grid mb-24">
                  {canWork && (
                    <Field label="Status"><Select value={t.status} onChange={(status) => update.mutate({ status })} options={options(TICKET_STATUSES)} /></Field>
                  )}
                  {manage && (
                    <>
                      <Field label="Priority"><Select value={t.priority} onChange={(priority) => update.mutate({ priority })} options={options(PRIORITIES)} /></Field>
                      <Field label="Assignee"><Select value={t.assigneeId ?? ''} onChange={(v) => update.mutate({ assigneeId: v || null })} placeholder="— Unassigned —" options={peopleOptions(people.data)} /></Field>
                    </>
                  )}
                  {canWork && (
                    <Field label="Tester" hint="Who checks the fix."><Select value={t.testerId ?? ''} onChange={(v) => update.mutate({ testerId: v || null })} placeholder="— None —" options={peopleOptions((people.data ?? []).filter((p) => p.id !== t.assigneeId))} /></Field>
                  )}
                  {!canWork && isTester && t.status === 'RESOLVED' && (
                    <Field label="Does the fix work?">
                      <div className="inline">
                        <Button size="sm" onClick={() => update.mutate({ status: 'CLOSED' })}>Yes, close it</Button>
                        <Button size="sm" variant="ghost" onClick={() => update.mutate({ status: 'IN_PROGRESS' })}>No, send it back</Button>
                      </div>
                    </Field>
                  )}
                  {!canWork && isRaiser && !isTester && t.status === 'RESOLVED' && (
                    <Field label="Is this sorted?">
                      <div className="inline">
                        <Button size="sm" onClick={() => update.mutate({ status: 'CLOSED' })}>Yes, close it</Button>
                        <Button size="sm" variant="ghost" onClick={() => update.mutate({ status: 'OPEN' })}>No, reopen</Button>
                      </div>
                    </Field>
                  )}
                  {!canWork && isRaiser && t.status === 'CLOSED' && (
                    <Field label=" "><Button size="sm" variant="ghost" onClick={() => update.mutate({ status: 'OPEN' })}>Reopen ticket</Button></Field>
                  )}
                </div>
              )}
              <SectionLabel index={String(t.activity.length)}>Activity</SectionLabel>
              {t.activity.map((a) => (
                <div key={a.id} className="comment" style={a.kind === 'COMMENT' ? undefined : { borderLeftStyle: 'dotted' }}>
                  <div className="comment__head"><strong>{a.authorName}</strong> · {dateTime(a.createdAt)}{a.kind !== 'COMMENT' ? ` · ${label(a.kind)}` : ''}</div>
                  <div className="comment__body" style={a.kind === 'COMMENT' ? undefined : { color: 'var(--slate)' }}>{a.body}</div>
                </div>
              ))}
              <div className="form-field">
                <textarea rows={2} placeholder="Add a reply…" value={comment} onChange={(e) => setComment(e.target.value)} maxLength={4000} />
              </div>
              <div className="inline" style={{ justifyContent: 'flex-end', marginTop: 8 }}>
                <Button size="sm" loading={addComment.isPending} disabled={!comment.trim()} onClick={() => addComment.mutate(comment.trim())}>Reply</Button>
              </div>
            </>
          );
        }}
      </QueryState>
    </Modal>
  );
}
