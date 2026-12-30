import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, CalendarPlus, ChevronLeft, ChevronRight, List, MapPin, Plus, Video } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useAuth } from '../../auth/auth-context';
import { P } from '../../auth/permissions';
import Page from '../../components/Page';
import { SectionLabel } from '../../components/Primitives';
import StatusStamp from '../../components/StatusStamp';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { Button, ChipFilter, Field, Person } from '../../components/ui/Controls';
import Modal from '../../components/ui/Modal';
import { QueryState } from '../../components/ui/States';
import { useToast } from '../../components/ui/toast-context';
import { api, download } from '../../lib/api';
import { fullName, MONTHS } from '../../lib/format';
import { label } from '../../lib/labels';
import { usePeople } from '../../lib/lookups';
import { useSave } from '../../lib/use-save';
import './Meetings.css';

const pad = (n) => String(n).padStart(2, '0');
/** Value for <input type="datetime-local"> in the browser's zone. */
const toLocalInput = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const when = (m) => {
  const s = new Date(m.startAt);
  const e = new Date(m.endAt);
  const day = s.toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' });
  const t = (d) => d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  return `${day} · ${t(s)} – ${t(e)}`;
};

export default function MeetingsPage() {
  const { can } = useAuth();
  const [view, setView] = useState('list');
  const [range, setRange] = useState('upcoming');
  const [scope, setScope] = useState('mine');
  const [open, setOpen] = useState(null);
  const [creating, setCreating] = useState(null);
  const effectiveRange = view === 'calendar' ? 'all' : range;
  const q = useQuery({ queryKey: ['meetings', effectiveRange, scope], queryFn: () => api.get('/meetings', { range: effectiveRange, scope }) });

  return (
    <Page title="Meetings" eyebrow="Schedule" actions={<Button onClick={() => setCreating({})}><Plus size={14} /> Schedule meeting</Button>}>
      <div className="page-toolbar">
        <div className="page-toolbar__filters">
          {view === 'list' && <ChipFilter value={range} onChange={setRange} options={[{ value: 'upcoming', label: 'Upcoming' }, { value: 'past', label: 'Past' }, { value: 'all', label: 'All' }]} />}
          {can(P.MeetingsViewAll) && <ChipFilter value={scope} onChange={setScope} options={[{ value: 'mine', label: 'My meetings' }, { value: 'all', label: 'Company' }]} />}
        </div>
        <div className="page-toolbar__filters">
          <button className={`chip-filter ${view === 'list' ? 'is-active' : ''}`} onClick={() => setView('list')}><List size={12} /> List</button>
          <button className={`chip-filter ${view === 'calendar' ? 'is-active' : ''}`} onClick={() => setView('calendar')}><CalendarDays size={12} /> Calendar</button>
        </div>
      </div>
      <QueryState query={q} empty={view === 'list' ? (d) => !d.length : undefined} emptyTitle="No meetings" emptyBody="Meetings you host or are invited to show up here.">
        {(rows) => (view === 'list' ? <MeetingList rows={rows} onOpen={setOpen} /> : <Calendar rows={rows} onOpen={setOpen} onCreate={(day) => setCreating({ day })} />)}
      </QueryState>
      {creating && <MeetingFormModal day={creating.day} onClose={() => setCreating(null)} />}
      {open && <MeetingModal id={open} onClose={() => setOpen(null)} />}
    </Page>
  );
}

function MeetingList({ rows, onOpen }) {
  return (
    <div className="meeting-list">
      {rows.map((m) => (
        <button key={m.id} type="button" className="meeting-card" onClick={() => onOpen(m.id)} style={{ textAlign: 'left', width: '100%', cursor: 'pointer', opacity: m.status === 'CANCELLED' ? 0.6 : 1 }}>
          <span className="meeting-card__icon">{m.meetingUrl ? <Video size={16} /> : <MapPin size={16} />}</span>
          <span className="meeting-card__body">
            <span className="meeting-card__title">{m.title}</span>
            <span className="meeting-card__meta">{when(m)}{m.location ? ` · ${m.location}` : ''} · host {fullName(m.host)}</span>
          </span>
          <span className="meeting-card__right">
            <StatusStamp status={m.status} />
            {!m.isHost && m.myResponse && m.status === 'SCHEDULED' && <StatusStamp status={m.myResponse} />}
            <span className="meeting-card__participants">{m.participants.length} invited</span>
          </span>
        </button>
      ))}
    </div>
  );
}

function Calendar({ rows, onOpen, onCreate }) {
  const [cursor, setCursor] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const byDay = useMemo(() => {
    const map = {};
    rows.forEach((m) => { (map[dayKey(new Date(m.startAt))] ??= []).push(m); });
    return map;
  }, [rows]);
  // Monday-first grid covering the whole month.
  const start = new Date(cursor);
  start.setDate(1 - ((cursor.getDay() + 6) % 7));
  const cells = Array.from({ length: 42 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
  const weeks = cells[35].getMonth() === cursor.getMonth() ? 6 : 5;
  const today = dayKey(new Date());
  const now = new Date();
  const shift = (n) => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + n, 1));

  return (
    <div className="mcal">
      <div className="mcal__head">
        <button className="icon-action" onClick={() => shift(-1)} aria-label="Previous month"><ChevronLeft size={14} /></button>
        <span>{MONTHS[cursor.getMonth()]} {cursor.getFullYear()}</span>
        <button className="icon-action" onClick={() => shift(1)} aria-label="Next month"><ChevronRight size={14} /></button>
        <div className="spacer" />
        <Button variant="ghost" size="sm" onClick={() => { const d = new Date(); setCursor(new Date(d.getFullYear(), d.getMonth(), 1)); }}>Today</Button>
      </div>
      <div className="mcal__grid">
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <div key={d} className="mcal__dow">{d}</div>)}
        {cells.slice(0, weeks * 7).map((d) => {
          const k = dayKey(d);
          const events = byDay[k] ?? [];
          const future = k >= today;
          return (
            <div key={k} className={`mcal__cell ${d.getMonth() !== cursor.getMonth() ? 'is-other' : ''} ${k === today ? 'is-today' : ''}`}
              onDoubleClick={() => future && onCreate(k)} title={future ? 'Double-click to schedule' : undefined}>
              <span className="mcal__day">{d.getDate()}</span>
              {events.map((m) => (
                <button key={m.id} className={`mcal__event ${m.status === 'CANCELLED' ? 'is-cancelled' : ''} ${new Date(m.endAt) < now ? 'is-past' : ''}`}
                  onClick={() => onOpen(m.id)} title={`${m.title} — ${when(m)}`}>
                  {new Date(m.startAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })} {m.title}
                </button>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function MeetingFormModal({ meeting, day, onClose }) {
  const { user } = useAuth();
  const people = usePeople();
  const initialStart = meeting ? new Date(meeting.startAt) : (() => {
    const d = day ? new Date(`${day}T10:00`) : new Date();
    if (!day) { d.setMinutes(0, 0, 0); d.setHours(d.getHours() + 1); }
    return d;
  })();
  const initialEnd = meeting ? new Date(meeting.endAt) : new Date(initialStart.getTime() + 30 * 60_000);
  const [f, setF] = useState({
    title: meeting?.title ?? '', agenda: meeting?.agenda ?? '', location: meeting?.location ?? '', meetingUrl: meeting?.meetingUrl ?? '',
    startAt: toLocalInput(initialStart), endAt: toLocalInput(initialEnd),
    participantIds: meeting?.participants.map((p) => p.employeeId).filter((id) => id !== meeting.hostId) ?? [],
  });
  const [filter, setFilter] = useState('');
  const [error, setError] = useState(null);
  const me = user.employee?.id;
  const save = useSave(() => {
    const body = {
      title: f.title.trim(), agenda: f.agenda.trim() || undefined, location: f.location.trim() || undefined, meetingUrl: f.meetingUrl.trim() || undefined,
      startAt: new Date(f.startAt).toISOString(), endAt: new Date(f.endAt).toISOString(), participantIds: f.participantIds,
    };
    return meeting ? api.patch(`/meetings/${meeting.id}`, body) : api.post('/meetings', body);
  }, {
    refresh: [['meetings'], ['dashboard']],
    message: meeting ? 'Meeting updated — participants notified' : 'Meeting scheduled — invites sent',
    onDone: onClose,
    onError: (e) => setError(e.message),
  });
  const toggle = (id) => setF((s) => ({ ...s, participantIds: s.participantIds.includes(id) ? s.participantIds.filter((x) => x !== id) : [...s.participantIds, id] }));
  const candidates = (people.data ?? []).filter((p) => p.id !== me && (!filter || p.name.toLowerCase().includes(filter.toLowerCase())));
  const setStart = (v) => {
    const dur = new Date(f.endAt) - new Date(f.startAt);
    setF({ ...f, startAt: v, endAt: toLocalInput(new Date(new Date(v).getTime() + (dur > 0 ? dur : 30 * 60_000))) });
  };

  return (
    <Modal title={meeting ? 'Edit meeting' : 'Schedule a meeting'} size="wide" onClose={onClose} footer={<>
      <Button variant="ghost" onClick={onClose}>Cancel</Button>
      <Button loading={save.isPending} disabled={f.title.trim().length < 3 || !f.participantIds.length} onClick={() => save.mutate()}>{meeting ? 'Save changes' : 'Send invites'}</Button>
    </>}>
      {error && <div className="form-error">{error}</div>}
      <div className="form-grid">
        <Field label="Title" full><input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} maxLength={160} /></Field>
        <Field label="Starts"><input type="datetime-local" value={f.startAt} onChange={(e) => setStart(e.target.value)} /></Field>
        <Field label="Ends"><input type="datetime-local" value={f.endAt} min={f.startAt} onChange={(e) => setF({ ...f, endAt: e.target.value })} /></Field>
        <Field label="Location"><input value={f.location} onChange={(e) => setF({ ...f, location: e.target.value })} placeholder="Board room, 3rd floor" maxLength={160} /></Field>
        <Field label="Video link"><input value={f.meetingUrl} onChange={(e) => setF({ ...f, meetingUrl: e.target.value })} placeholder="https://meet.google.com/…" /></Field>
        <Field label="Agenda" full><textarea rows={3} value={f.agenda} onChange={(e) => setF({ ...f, agenda: e.target.value })} maxLength={4000} /></Field>
        <Field label={`Participants (${f.participantIds.length})`} full>
          <input placeholder="Filter people…" value={filter} onChange={(e) => setFilter(e.target.value)} style={{ marginBottom: 6 }} />
          <div style={{ maxHeight: 200, overflow: 'auto', border: '1px solid var(--rule)', borderRadius: 'var(--radius)', padding: '4px 8px' }}>
            {candidates.map((p) => (
              <label key={p.id} className="check-row" style={{ padding: '3px 0' }}>
                <input type="checkbox" checked={f.participantIds.includes(p.id)} onChange={() => toggle(p.id)} /> {p.name} <span className="muted">· {p.designation?.name ?? p.code}</span>
              </label>
            ))}
          </div>
        </Field>
      </div>
      {meeting && <p className="muted">Changing the time resets everyone’s RSVP.</p>}
    </Modal>
  );
}

function MeetingModal({ id, onClose }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const q = useQuery({ queryKey: ['meetings', 'detail', id], queryFn: () => api.get(`/meetings/${id}`) });
  const refresh = () => { qc.invalidateQueries({ queryKey: ['meetings'] }); qc.invalidateQueries({ queryKey: ['dashboard'] }); };
  const { user } = useAuth();
  const respond = useSave((response) => api.post(`/meetings/${id}/respond`, { response }), {
    optimistic: [[['meetings', 'detail', id], (old, response) => ({
      ...old,
      myResponse: response,
      participants: old.participants.map((p) => (p.employeeId === user.employee?.id ? { ...p, response } : p)),
    })]],
    message: (_r, response) => response === 'ACCEPTED' ? 'You accepted' : 'You declined',
    onDone: refresh,
  });

  return (
    <Modal title={q.data?.title ?? 'Meeting'} size="wide" onClose={onClose}>
      <QueryState query={q}>
        {(m) => {
          const live = m.status === 'SCHEDULED';
          const counts = m.participants.reduce((acc, p) => ({ ...acc, [p.response]: (acc[p.response] ?? 0) + 1 }), {});
          return (
            <>
              <div className="inline mb-24">
                <StatusStamp status={m.status} />
                <span className="muted">{m.code} · {when(m)}</span>
                <div className="spacer" />
                {live && <Button variant="ghost" size="sm" onClick={() => download(`/meetings/${m.id}/ics`, `${m.code}.ics`)}><CalendarPlus size={13} /> Add to calendar</Button>}
                {m.isHost && live && <Button variant="ghost" size="sm" onClick={() => setEditing(true)}>Edit</Button>}
                {m.isHost && live && <Button variant="danger" size="sm" onClick={() => setCancelling(true)}>Cancel meeting</Button>}
              </div>
              <dl className="kv-grid mb-24">
                <div><dt>Host</dt><dd>{fullName(m.host)}</dd></div>
                <div><dt>Where</dt><dd>{m.location ?? '—'}</dd></div>
                {m.meetingUrl && <div><dt>Video link</dt><dd><a href={m.meetingUrl} target="_blank" rel="noreferrer" className="link-btn">{m.meetingUrl}</a></dd></div>}
              </dl>
              {m.agenda && <><SectionLabel index="§">Agenda</SectionLabel><p style={{ whiteSpace: 'pre-wrap', fontSize: 13.5 }}>{m.agenda}</p></>}
              {!m.isHost && m.myResponse && live && (
                <div className="banner" style={{ justifyContent: 'space-between' }}>
                  <span>Your response: <strong>{label(m.myResponse)}</strong></span>
                  <span className="inline">
                    <Button size="sm" disabled={m.myResponse === 'ACCEPTED'} onClick={() => respond.mutate('ACCEPTED')}>Accept</Button>
                    <Button size="sm" variant="ghost" disabled={m.myResponse === 'DECLINED'} onClick={() => respond.mutate('DECLINED')}>Decline</Button>
                  </span>
                </div>
              )}
              <SectionLabel index={String(m.participants.length)}>Participants</SectionLabel>
              <p className="muted" style={{ marginTop: 0 }}>{counts.ACCEPTED ?? 0} accepted · {counts.DECLINED ?? 0} declined · {counts.PENDING ?? 0} awaiting</p>
              <div className="mini-list">
                {m.participants.map((p) => (
                  <div key={p.employeeId} className="mini-list__row">
                    <Person name={fullName(p.employee)} sub={p.employee.code} />
                    <StatusStamp status={p.response} />
                  </div>
                ))}
              </div>
              {editing && <MeetingFormModal meeting={m} onClose={() => setEditing(false)} />}
              {cancelling && (
                <ConfirmDialog title="Cancel meeting" message={`Cancel “${m.title}”? All participants are notified.`} danger confirmLabel="Cancel meeting"
                  onConfirm={async () => { await api.post(`/meetings/${m.id}/cancel`); refresh(); toast.success('Meeting cancelled'); }} onClose={() => setCancelling(false)} />
              )}
            </>
          );
        }}
      </QueryState>
    </Modal>
  );
}
