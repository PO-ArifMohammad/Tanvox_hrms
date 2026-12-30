import { useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, Lock, Plus, UserMinus } from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../auth/auth-context';
import { P } from '../../auth/permissions';
import DataTable from '../../components/DataTable';
import Page from '../../components/Page';
import { SectionLabel, StatCard } from '../../components/Primitives';
import StatusStamp from '../../components/StatusStamp';
import { Button, ChipFilter, Field, Person, ProgressBar, Select } from '../../components/ui/Controls';
import Modal from '../../components/ui/Modal';
import { QueryState } from '../../components/ui/States';
import { useToast } from '../../components/ui/toast-context';
import { api } from '../../lib/api';
import { date, fullName, isoDay, todayIso } from '../../lib/format';
import { label, options, PROJECT_STATUSES } from '../../lib/labels';
import { peopleOptions, usePeople } from '../../lib/lookups';
import { useSave } from '../../lib/use-save';
import { PinPrompt, SetPinModal } from './ProjectPin';
import { pinHeader } from './project-pins';

export default function ProjectsPage() {
  const { can } = useAuth();
  const [params, setParams] = useSearchParams();
  const [status, setStatus] = useState('');
  const [creating, setCreating] = useState(false);
  const q = useQuery({ queryKey: ['projects', 'list', status], queryFn: () => api.get('/projects', { status }) });
  const openId = params.get('open');

  return (
    <Page title="Projects" eyebrow="Delivery portfolio" actions={can(P.ProjectsManage) && <Button onClick={() => setCreating(true)}><Plus size={14} /> New project</Button>}>
      <QueryState query={q}>
        {(rows) => (
          <>
            {!status && (
              <div className="stat-grid">
                <StatCard label="Active" value={rows.filter((p) => p.effectiveStatus !== 'COMPLETED').length} />
                <StatCard label="At risk / delayed" value={rows.filter((p) => ['AT_RISK', 'DELAYED'].includes(p.effectiveStatus)).length} tone="clay" />
                <StatCard label="Completed" value={rows.filter((p) => p.effectiveStatus === 'COMPLETED').length} tone="approved" />
              </div>
            )}
            <div className="page-toolbar">
              <ChipFilter value={status} onChange={setStatus} options={[{ value: '', label: 'All' }, ...options(PROJECT_STATUSES)]} />
            </div>
            <DataTable rows={rows} onRowClick={(p) => setParams({ open: p.id })} empty="No projects yet." columns={[
              { key: 'code', label: 'Code', mono: true, sortable: true },
              { key: 'name', label: 'Project', sortable: true, render: (p) => <><strong>{p.name}</strong>{!p.isInsider && <span className="muted"> · <Lock size={11} /> PIN</span>}</> },
              { key: 'lead', label: 'Lead', render: (p) => fullName(p.lead) },
              { key: 'memberCount', label: 'Team', align: 'right' },
              { key: 'tasks', label: 'Tasks', render: (p) => <span className="mono">{p.taskCounts.completed}/{p.taskCounts.total}{p.taskCounts.delayed ? <span className="text-clay"> · {p.taskCounts.delayed} late</span> : ''}</span> },
              { key: 'deadline', label: 'Deadline', sortable: true, render: (p) => date(p.deadline) },
              { key: 'progress', label: 'Progress', sortable: true, render: (p) => <ProgressBar value={p.progress} /> },
              { key: 'status', label: 'Health', render: (p) => <StatusStamp status={p.effectiveStatus} /> },
            ]} />
          </>
        )}
      </QueryState>
      {creating && <ProjectFormModal onClose={() => setCreating(false)} />}
      {openId && <ProjectModal id={openId} onClose={() => setParams({})} />}
    </Page>
  );
}

function ProjectFormModal({ project, onClose }) {
  const people = usePeople();
  const [f, setF] = useState({
    name: project?.name ?? '', description: project?.description ?? '', leadId: project?.leadId ?? '',
    startDate: project ? isoDay(project.startDate) : todayIso(), deadline: project ? isoDay(project.deadline) : '',
    status: project?.status ?? 'PLANNING', progressOverride: project?.progressOverride ?? '', memberIds: [],
  });
  const [error, setError] = useState(null);
  const save = useSave(() => {
    const body = {
      name: f.name.trim(), description: f.description.trim() || undefined, leadId: f.leadId, startDate: f.startDate, deadline: f.deadline, status: f.status,
      progressOverride: f.progressOverride === '' ? null : Number(f.progressOverride), ...(project ? {} : { memberIds: f.memberIds }),
    };
    return project ? api.patch(`/projects/${project.id}`, body) : api.post('/projects', body);
  }, {
    refresh: [['projects']],
    message: (p) => project ? 'Project updated' : `${p.code} created`,
    onDone: onClose,
    onError: (e) => setError(e.message),
  });
  const set = (k) => (e) => setF({ ...f, [k]: e?.target ? e.target.value : e });
  return (
    <Modal title={project ? `Edit ${project.code}` : 'New project'} onClose={onClose} footer={<>
      <Button variant="ghost" onClick={onClose}>Cancel</Button>
      <Button loading={save.isPending} disabled={f.name.trim().length < 3 || !f.leadId || !f.deadline} onClick={() => save.mutate()}>{project ? 'Save' : 'Create project'}</Button>
    </>}>
      {error && <div className="form-error">{error}</div>}
      <div className="form-grid">
        <Field label="Name" full><input value={f.name} onChange={set('name')} maxLength={120} /></Field>
        <Field label="Description" full><textarea rows={3} value={f.description} onChange={set('description')} /></Field>
        <Field label="Project lead"><Select value={f.leadId} onChange={set('leadId')} placeholder="Select…" options={peopleOptions(people.data)} /></Field>
        <Field label="Status" hint="Delayed is set automatically once the deadline passes."><Select value={f.status} onChange={set('status')} options={options(PROJECT_STATUSES)} /></Field>
        <Field label="Start date"><input type="date" value={f.startDate} onChange={set('startDate')} /></Field>
        <Field label="Deadline"><input type="date" value={f.deadline} min={f.startDate} onChange={set('deadline')} /></Field>
        <Field label="Progress override (%)" hint="Leave blank to calculate from tasks."><input type="number" min="0" max="100" value={f.progressOverride} onChange={set('progressOverride')} /></Field>
        {!project && (
          <Field label="Team members" full hint="Hold Ctrl / Cmd to select several. The lead is added automatically.">
            <select multiple size={6} value={f.memberIds} onChange={(e) => setF({ ...f, memberIds: [...e.target.selectedOptions].map((o) => o.value) })}>
              {peopleOptions(people.data).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </Field>
        )}
      </div>
    </Modal>
  );
}

function ProjectModal({ id, onClose }) {
  const { can, user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const people = usePeople(can(P.ProjectsManage));
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState('');
  const [pinModal, setPinModal] = useState(null);
  const [unlockedAt, setUnlockedAt] = useState(0);
  const q = useQuery({ queryKey: ['projects', id, unlockedAt], queryFn: () => api.get(`/projects/${id}`, undefined, pinHeader(id)) });
  const refresh = () => qc.invalidateQueries({ queryKey: ['projects'] });
  const addMember = useSave(() => api.post(`/projects/${id}/members`, { employeeId: adding }), {
    message: 'Member added',
    onDone: () => { setAdding(''); refresh(); },
  });
  const removeMember = useSave((eid) => api.del(`/projects/${id}/members/${eid}`), {
    optimistic: [[['projects', id], (old, eid) => ({ ...old, members: old.members.filter((m) => m.employeeId !== eid) })]],
    refresh: [['projects']],
  });
  const manage = can(P.ProjectsManage);

  return (
    <Modal title={q.data ? `${q.data.code} · ${q.data.name}` : 'Project'} size="xl" onClose={onClose}>
      <QueryState query={q}>
        {(p) => (
          <>
            <div className="inline mb-24">
              <StatusStamp status={p.effectiveStatus} />
              <span className="muted">{date(p.startDate)} → {date(p.deadline)} · lead {fullName(p.lead)}</span>
              <div className="spacer" />
              {(p.isInsider || p.lead?.id === user.employee?.id) && (manage || can(P.TasksManage)) && <Button variant="ghost" size="sm" onClick={() => setPinModal('set')}><KeyRound size={13} /> {p.pinSet ? 'Change PIN' : 'Set PIN'}</Button>}
              {manage && p.isInsider && <Button variant="ghost" size="sm" onClick={() => setEditing(true)}>Edit project</Button>}
            </div>
            {p.description && <p style={{ fontSize: 13.5, marginTop: 0 }}>{p.description}</p>}
            <div style={{ maxWidth: 360 }} className="mb-24"><ProgressBar value={p.progress} /></div>
            <div className="dash-grid-2">
              <div>
                <SectionLabel index={p.tasksLocked ? '🔒' : String(p.tasks.length)}>Tasks</SectionLabel>
                {p.tasksLocked ? (
                  <div className="muted" style={{ padding: '12px 0' }}>
                    <Lock size={13} /> You’re not on this project. {p.pinSet ? 'Enter its security PIN to see its tasks.' : 'Its lead hasn’t set a security PIN yet.'}{' '}
                    {p.pinSet && <Button size="sm" variant="ghost" onClick={() => setPinModal('unlock')}>Enter PIN</Button>}
                  </div>
                ) : <DataTable rows={p.tasks} empty="No tasks linked to this project." columns={[
                  { key: 'code', label: 'ID', mono: true, render: (t) => <Link className="link-btn" to={`/tasks?task=${t.id}`}>{t.code}</Link> },
                  { key: 'title', label: 'Task' },
                  { key: 'assignee', label: 'Assignee', render: (t) => fullName(t.assignee) },
                  { key: 'dueDate', label: 'Due', render: (t) => date(t.dueDate) },
                  { key: 'status', label: 'Status', render: (t) => <StatusStamp status={t.status} /> },
                ]} />}
              </div>
              <div>
                <SectionLabel index={String(p.members.length)}>Team</SectionLabel>
                {manage && p.isInsider && (
                  <div className="inline" style={{ marginBottom: 10 }}>
                    <Select className="select-sm" value={adding} onChange={setAdding} placeholder="Add a member…"
                      options={peopleOptions((people.data ?? []).filter((x) => !p.members.some((m) => m.employeeId === x.id)))} />
                    <Button size="sm" disabled={!adding} loading={addMember.isPending} onClick={() => addMember.mutate()}>Add</Button>
                  </div>
                )}
                <div className="mini-list">
                  {p.members.map((m) => (
                    <div key={m.id} className="mini-list__row">
                      <Person name={fullName(m.employee)} sub={m.employee.designation?.name} />
                      <span className="muted">{m.role ?? label('MEMBER')}</span>
                      {manage && p.isInsider && m.employeeId !== p.leadId && (
                        <button className="icon-action icon-action--reject" title="Remove" onClick={() => removeMember.mutate(m.employeeId)}><UserMinus size={13} /></button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
            {editing && <ProjectFormModal project={p} onClose={() => setEditing(false)} />}
            {pinModal === 'set' && <SetPinModal project={p} onClose={() => setPinModal(null)} onDone={() => { refresh(); toast.success('Project PIN saved'); }} />}
            {pinModal === 'unlock' && <PinPrompt project={p} onClose={() => setPinModal(null)} onUnlocked={() => { setPinModal(null); setUnlockedAt(Date.now()); }} />}
          </>
        )}
      </QueryState>
    </Modal>
  );
}
