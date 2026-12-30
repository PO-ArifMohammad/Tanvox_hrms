import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Lock, LayoutGrid, List, MessageSquare, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../auth/auth-context';
import { P } from '../../auth/permissions';
import DataTable from '../../components/DataTable';
import Page from '../../components/Page';
import { SectionLabel } from '../../components/Primitives';
import StatusStamp from '../../components/StatusStamp';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { Button, ChipFilter, Field, Person, ProgressBar, Select } from '../../components/ui/Controls';
import Modal from '../../components/ui/Modal';
import { QueryState } from '../../components/ui/States';
import { useToast } from '../../components/ui/toast-context';
import { api } from '../../lib/api';
import { date, dateTime, fullName, isoDay, shortDate, todayIso } from '../../lib/format';
import { label, options, PRIORITIES, TASK_STATUSES } from '../../lib/labels';
import { peopleOptions, usePeople } from '../../lib/lookups';
import { PinPrompt } from '../projects/ProjectPin';
import { forgetPin, pinHeader } from '../projects/project-pins';
import { useSave } from '../../lib/use-save';
import './Tasks.css';

const useProjects = (enabled) => useQuery({ queryKey: ['projects', 'options'], queryFn: () => api.get('/projects/options'), enabled, staleTime: 60_000 });

export default function TasksPage() {
  const { can, hasModule } = useAuth();
  const [params, setParams] = useSearchParams();
  const manage = can(P.TasksManage);
  // Leads and managers see everyone reporting to them; everyone else sees their own tasks.
  const teamView = manage || can(P.TeamView);
  const [scope, setScope] = useState(teamView ? 'team' : 'mine');
  const [projectId, setProjectId] = useState('');
  const [pinFor, setPinFor] = useState(null);
  const [view, setView] = useState('board');
  const [creating, setCreating] = useState(false);
  const projects = useProjects(hasModule('projects'));
  const key = ['tasks', 'list', scope, projectId];
  const q = useQuery({
    queryKey: key,
    queryFn: () => api.get('/tasks', projectId ? { projectId } : { scope }, pinHeader(projectId)),
    retry: false,
  });
  // Another project's tasks need its PIN; picking one you're not on asks for it first.
  const pickProject = (id) => {
    if (!id) return setProjectId('');
    const p = (projects.data ?? []).find((x) => x.id === id);
    if (p && !p.isInsider && !pinHeader(id)) return setPinFor(p);
    setProjectId(id);
  };
  const pinRejected = q.error?.body?.code?.startsWith('PROJECT_PIN');
  const openId = params.get('task');

  return (
    <Page title="Tasks" eyebrow="Work tracking" actions={<Button onClick={() => setCreating(true)}><Plus size={14} /> New task</Button>}>
      <div className="page-toolbar">
        <div className="page-toolbar__filters">
          {teamView && !projectId && <ChipFilter value={scope} onChange={setScope} options={[{ value: 'team', label: 'My team' }, { value: 'mine', label: 'Mine' }]} />}
          {hasModule('projects') && <Select className="select-sm" value={projectId} onChange={pickProject} placeholder={teamView ? 'My team / my tasks' : 'My tasks'} options={(projects.data ?? []).map((p) => ({ value: p.id, label: `${p.isInsider ? '' : '🔒 '}${p.code} · ${p.name}` }))} />}
        </div>
        <div className="page-toolbar__filters">
          <button className={`chip-filter ${view === 'board' ? 'is-active' : ''}`} onClick={() => setView('board')} aria-label="Board view"><LayoutGrid size={12} /> Board</button>
          <button className={`chip-filter ${view === 'list' ? 'is-active' : ''}`} onClick={() => setView('list')} aria-label="List view"><List size={12} /> List</button>
        </div>
      </div>
      {pinRejected && (
        <div className="form-error" role="alert">
          <Lock size={13} /> {q.error.message}{' '}
          <Button size="sm" variant="ghost" onClick={() => { const p = (projects.data ?? []).find((x) => x.id === projectId); forgetPin(projectId); setProjectId(''); if (p) setPinFor(p); }}>Enter PIN again</Button>
        </div>
      )}
      {!pinRejected && <QueryState query={q}>
        {(tasks) => (view === 'board'
          ? <Board tasks={tasks} queryKey={key} onOpen={(t) => setParams({ task: t.id })} />
          : (
            <DataTable rows={tasks} onRowClick={(t) => setParams({ task: t.id })} columns={[
              { key: 'code', label: 'ID', mono: true, sortable: true },
              { key: 'title', label: 'Task', sortable: true, render: (t) => <><strong>{t.title}</strong>{t.isPrivate && <span className="muted"> · <Lock size={11} /> only you</span>}</> },
              { key: 'project', label: 'Project', render: (t) => t.project?.name ?? '—' },
              { key: 'assignee', label: 'Assignee', render: (t) => fullName(t.assignee) },
              { key: 'priority', label: 'Priority', render: (t) => <StatusStamp status={t.priority} /> },
              { key: 'dueDate', label: 'Due', sortable: true, render: (t) => date(t.dueDate) },
              { key: 'progress', label: 'Progress', render: (t) => <ProgressBar value={t.progress} /> },
              { key: 'status', label: 'Status', render: (t) => <StatusStamp status={t.status} /> },
            ]} />
          ))}
      </QueryState>}
      {creating && <TaskFormModal onClose={() => setCreating(false)} />}
      {openId && <TaskModal id={openId} projectId={projectId} onClose={() => setParams({})} />}
      {pinFor && <PinPrompt project={pinFor} onClose={() => setPinFor(null)} onUnlocked={() => { setProjectId(pinFor.id); setPinFor(null); }} />}
    </Page>
  );
}

/* ─────────── Kanban board with native drag & drop ─────────── */

function Board({ tasks, queryKey, onOpen }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [dragging, setDragging] = useState(null);
  const [over, setOver] = useState(null);
  const move = useMutation({
    mutationFn: ({ id, status }) => api.patch(`/tasks/${id}`, { status }),
    onMutate: async ({ id, status }) => {
      await qc.cancelQueries({ queryKey });
      const prev = qc.getQueryData(queryKey);
      qc.setQueryData(queryKey, (old) => old?.map((t) => (t.id === id ? { ...t, status, progress: status === 'COMPLETED' ? 100 : t.progress } : t)));
      return { prev };
    },
    onError: (e, _v, ctx) => { qc.setQueryData(queryKey, ctx.prev); toast.error(e); },
    onSettled: (res) => {
      qc.invalidateQueries({ queryKey: ['tasks'] });
      if (res?.status === 'DELAYED') toast.info(`${res.code} is past its due date, so it stays in Delayed — move the due date to change that.`);
    },
  });

  const drop = (status) => {
    setOver(null);
    const t = tasks.find((x) => x.id === dragging);
    setDragging(null);
    if (!t || t.status === status || status === 'DELAYED') return;
    move.mutate({ id: t.id, status });
  };

  return (
    <div className="kanban">
      {TASK_STATUSES.map((status) => {
        const col = tasks.filter((t) => t.status === status);
        const locked = status === 'DELAYED';
        return (
          <div
            key={status}
            className={`kanban__col ${over === status && !locked ? 'is-over' : ''} ${locked ? 'is-locked' : ''}`}
            onDragOver={(e) => { if (!locked) { e.preventDefault(); setOver(status); } }}
            onDragLeave={() => setOver((o) => (o === status ? null : o))}
            onDrop={(e) => { e.preventDefault(); drop(status); }}
          >
            <div className="kanban__col-head">{label(status)} <span className="kanban__count">{col.length}</span></div>
            <div className="kanban__col-body">
              {col.length === 0 && <div className="kanban__empty">{locked ? 'Overdue tasks land here automatically' : 'Drop tasks here'}</div>}
              {col.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`task-card ${dragging === t.id ? 'is-dragging' : ''}`}
                  draggable
                  onDragStart={(e) => { setDragging(t.id); e.dataTransfer.effectAllowed = 'move'; }}
                  onDragEnd={() => { setDragging(null); setOver(null); }}
                  onClick={() => onOpen(t)}
                >
                  <span className="task-card__id">{t.code}{t.project ? ` · ${t.project.code}` : ''}</span>
                  <span className="task-card__title">{t.title}</span>
                  <span className="task-card__meta">{fullName(t.assignee)}</span>
                  {t.status !== 'TODO' && t.status !== 'COMPLETED' && <ProgressBar value={t.progress} />}
                  <span className="task-card__footer">
                    <StatusStamp status={t.priority} />
                    <span className="task-card__due">
                      {t._count?.comments ? <><MessageSquare size={11} /> {t._count.comments} · </> : null}
                      due {shortDate(t.dueDate)}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ─────────── Create / edit ─────────── */

function TaskFormModal({ task, onClose }) {
  const { can, user, hasModule } = useAuth();
  const manage = can(P.TasksManage);
  const people = usePeople(manage);
  const projects = useProjects(hasModule('projects'));
  const [f, setF] = useState({
    title: task?.title ?? '', description: task?.description ?? '', projectId: task?.projectId ?? '',
    assigneeId: task?.assigneeId ?? user.employee?.id ?? '', dueDate: task ? isoDay(task.dueDate) : todayIso(), priority: task?.priority ?? 'MEDIUM',
    // Employees' own tasks are private; managers can choose.
    isPrivate: task?.isPrivate ?? !manage,
  });
  const forMe = f.assigneeId === user.employee?.id;
  const isCreator = !task || task.createdByUserId === user.id;
  const [error, setError] = useState(null);
  const save = useSave(() => {
    const { isPrivate, ...rest } = f;
    const body = {
      ...rest, title: f.title.trim(), description: f.description.trim() || undefined, projectId: f.projectId || null,
      ...(isCreator && forMe ? { isPrivate } : {}),
    };
    return task ? api.patch(`/tasks/${task.id}`, body) : api.post('/tasks', body);
  }, {
    refresh: [['tasks']],
    message: (t) => task ? 'Task updated' : `${t.code} created`,
    onDone: onClose,
    onError: (e) => setError(e.message),
  });
  const set = (k) => (e) => setF({ ...f, [k]: e?.target ? e.target.value : e });
  return (
    <Modal title={task ? `Edit ${task.code}` : 'New task'} onClose={onClose} footer={<>
      <Button variant="ghost" onClick={onClose}>Cancel</Button>
      <Button loading={save.isPending} disabled={f.title.trim().length < 3} onClick={() => save.mutate()}>{task ? 'Save' : 'Create task'}</Button>
    </>}>
      {error && <div className="form-error">{error}</div>}
      <div className="form-grid">
        <Field label="Title" full><input value={f.title} onChange={set('title')} maxLength={160} /></Field>
        <Field label="Description" full><textarea rows={3} value={f.description} onChange={set('description')} /></Field>
        {hasModule('projects') && <Field label="Project"><Select value={f.projectId} onChange={set('projectId')} placeholder="— None —" options={(projects.data ?? []).filter((p) => p.isInsider || p.id === f.projectId).map((p) => ({ value: p.id, label: `${p.code} · ${p.name}` }))} /></Field>}
        <Field label="Assignee">
          {manage ? <Select value={f.assigneeId} onChange={set('assigneeId')} options={peopleOptions(people.data)} /> : <input value="Me" disabled />}
        </Field>
        <Field label="Due date"><input type="date" value={f.dueDate} onChange={set('dueDate')} /></Field>
        <Field label="Priority"><Select value={f.priority} onChange={set('priority')} options={options(PRIORITIES)} /></Field>
        {isCreator && forMe && (
          manage
            ? <Field label="Visibility" full><label className="inline"><input type="checkbox" checked={f.isPrivate} onChange={(e) => setF({ ...f, isPrivate: e.target.checked })} /> Private — only I can see this task</label></Field>
            : <p className="muted" style={{ gridColumn: '1 / -1', margin: 0 }}><Lock size={12} /> Tasks you create for yourself are visible only to you.</p>
        )}
      </div>
    </Modal>
  );
}

/* ─────────── Detail with comments ─────────── */

function TaskModal({ id, projectId, onClose }) {
  const { can, user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [comment, setComment] = useState('');
  const q = useQuery({ queryKey: ['tasks', id], queryFn: () => api.get(`/tasks/${id}`, undefined, pinHeader(projectId)) });
  const refresh = () => qc.invalidateQueries({ queryKey: ['tasks'] });
  const update = useSave((body) => api.patch(`/tasks/${id}`, body), {
    optimistic: [[['tasks', id], (old, body) => ({ ...old, ...body, ...(body.status === 'COMPLETED' ? { progress: 100 } : {}) })]],
    refresh: [['tasks']],
  });
  const addComment = useSave((body) => api.post(`/tasks/${id}/comments`, { body }), {
    optimistic: [[['tasks', id], (old, body) => {
      setComment('');
      return { ...old, comments: [...old.comments, { id: `sending-${Date.now()}`, authorName: user.name, body, createdAt: new Date().toISOString() }] };
    }]],
    refresh: [['tasks']],
    onError: (e, body) => { setComment(body); toast.error(e); },
  });

  return (
    <Modal title={q.data ? `${q.data.code} · ${q.data.title}` : 'Task'} size="wide" onClose={onClose}>
      <QueryState query={q}>
        {(t) => {
          const owner = can(P.TasksManage) || t.createdByUserId === user.id;
          return (
            <>
              <div className="inline mb-24">
                <StatusStamp status={t.status} />
                <StatusStamp status={t.priority} />
                <span className="muted">Due {date(t.dueDate)}{t.completedAt ? ` · completed ${date(t.completedAt)}` : ''}</span>
                <div className="spacer" />
                {owner && <Button variant="ghost" size="sm" onClick={() => setEditing(true)}>Edit</Button>}
                {owner && <Button variant="danger" size="sm" onClick={() => setDeleting(true)}><Trash2 size={13} /></Button>}
              </div>
              {t.description && <p style={{ fontSize: 13.5, whiteSpace: 'pre-wrap', marginTop: 0 }}>{t.description}</p>}
              <dl className="kv-grid mb-24">
                <div><dt>Assignee</dt><dd><Person name={fullName(t.assignee)} sub={t.assignee.code} /></dd></div>
                <div><dt>Project</dt><dd>{t.project ? `${t.project.code} · ${t.project.name}` : '—'}</dd></div>
              </dl>
              <div className="form-grid mb-24">
                <Field label="Status">
                  <Select value={t.status} onChange={(status) => update.mutate({ status })} options={options(TASK_STATUSES.filter((s) => s !== 'DELAYED' || t.status === 'DELAYED'))} />
                </Field>
                <Field label={`Progress — ${t.progress}%`}>
                  <input type="range" min="0" max="100" step="10" defaultValue={t.progress} key={t.progress} onMouseUp={(e) => update.mutate({ progress: Number(e.currentTarget.value) })} onKeyUp={(e) => update.mutate({ progress: Number(e.currentTarget.value) })} disabled={t.status === 'COMPLETED'} />
                </Field>
              </div>
              <SectionLabel index={String(t.comments.length)}>Comments</SectionLabel>
              {t.comments.map((c) => (
                <div key={c.id} className="comment">
                  <div className="comment__head"><strong>{c.authorName}</strong> · {dateTime(c.createdAt)}</div>
                  <div className="comment__body">{c.body}</div>
                </div>
              ))}
              <div className="form-field">
                <textarea rows={2} placeholder="Add a comment…" value={comment} onChange={(e) => setComment(e.target.value)} maxLength={2000} />
              </div>
              <div className="inline" style={{ justifyContent: 'flex-end', marginTop: 8 }}>
                <Button size="sm" loading={addComment.isPending} disabled={!comment.trim()} onClick={() => addComment.mutate(comment.trim())}>Comment</Button>
              </div>
              {editing && <TaskFormModal task={t} onClose={() => setEditing(false)} />}
              {deleting && (
                <ConfirmDialog title="Delete task" message={`Delete ${t.code}? This also removes its comments.`} danger confirmLabel="Delete"
                  onConfirm={async () => { await api.del(`/tasks/${t.id}`, pinHeader(t.project?.id)); refresh(); onClose(); toast.success('Task deleted'); }} onClose={() => setDeleting(false)} />
              )}
            </>
          );
        }}
      </QueryState>
    </Modal>
  );
}
