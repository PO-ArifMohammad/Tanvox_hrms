import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Cake, Pin } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../auth/auth-context';
import { AreaSeries, BarSeries, Donut } from '../../components/Charts';
import Page from '../../components/Page';
import { Card, EmptyState, SectionLabel, StatCard } from '../../components/Primitives';
import StatusStamp from '../../components/StatusStamp';
import { ProgressBar } from '../../components/ui/Controls';
import { QueryState } from '../../components/ui/States';
import { api } from '../../lib/api';
import { dateTime, money, moneyShort, number, relative, shortDate, time } from '../../lib/format';
import { usageTone } from '../../lib/tone';
import CheckInCard from '../attendance/CheckInCard';

function greeting(hour = new Date().getHours()) {
  if (hour < 12) return 'Good morning';
  return hour < 17 ? 'Good afternoon' : 'Good evening';
}

export default function DashboardPage() {
  const { user, company, hasNav } = useAuth();
  const q = useQuery({ queryKey: ['dashboard'], queryFn: () => api.get('/dashboard') });

  return (
    <Page title={`${greeting()}, ${user.name.split(' ')[0]}`} eyebrow={company ? `${company.name} · ${user.roleLabel}` : 'Platform overview'}>
      <QueryState query={q}>
        {(d) => (d.role === 'SUPER_ADMIN' ? <PlatformDashboard p={d.platform} /> : <CompanyDashboard d={d} hasNav={hasNav} />)}
      </QueryState>
    </Page>
  );
}

/* ───────────────────────── Company roles ───────────────────────── */

const APPROVAL_LINKS = {
  leave: ['Leave requests', '/leave?tab=approvals'],
  regularizations: ['Attendance corrections', '/attendance?tab=approvals'],
  expenses: ['Expense claims', '/expenses?tab=approvals'],
  payroll: ['Payroll runs to approve', '/payroll'],
  payrollToDisburse: ['Payroll runs to disburse', '/payroll'],
};

function CompanyDashboard({ d, hasNav }) {
  const me = d.me;
  const approvals = Object.entries(d.approvals ?? {}).filter(([, n]) => n > 0);
  let section = 0;
  const idx = () => String(++section).padStart(2, '0');

  return (
    <>
      {d.attendanceToday && (
        <div className="stat-grid">
          <StatCard label="Headcount" value={number(d.people?.headcount ?? d.attendanceToday.total)} sub={d.people ? `${d.people.joinersThisMonth} joined · ${d.people.exitsThisMonth} left this month` : 'In your team'} />
          <StatCard label="Present today" value={`${d.attendanceToday.present}/${d.attendanceToday.total}`} sub={`${d.attendanceToday.late} late · ${d.attendanceToday.wfh} WFH`} tone="approved" />
          <StatCard label="On leave today" value={d.attendanceToday.onLeave} tone="ochre" />
          <StatCard label="Not checked in" value={d.attendanceToday.notIn} tone={d.attendanceToday.notIn ? 'clay' : 'ink'} />
        </div>
      )}

      <div className="dash-grid-2">
        {hasNav('attendance') && me ? <CheckInCard index={idx()} /> : <div />}
        <Card className="card-pad">
          <SectionLabel index={idx()}>Waiting on you</SectionLabel>
          {approvals.length ? (
            <div className="mini-list">
              {approvals.map(([k, n]) => (
                <Link key={k} to={APPROVAL_LINKS[k]?.[1] ?? '/dashboard'} className="mini-list__row">
                  <span className="mini-list__name">{APPROVAL_LINKS[k]?.[0] ?? k}</span>
                  <StatusStamp tone="ochre">{n} pending</StatusStamp>
                  <ArrowRight size={14} />
                </Link>
              ))}
            </div>
          ) : (
            <EmptyState title="Nothing to approve" body="Requests that need your decision will appear here." />
          )}
        </Card>
      </div>

      {me && (
        <div className="dash-grid-2">
          <Card className="card-pad">
            <SectionLabel index={idx()}>My month</SectionLabel>
            <div className="stat-grid" style={{ marginBottom: 14 }}>
              <StatCard label="Days worked" value={me.monthDaysWorked} />
              <StatCard label="Hours logged" value={me.monthHours} />
              {me.lastPayslip && <StatCard label={`Net pay · ${me.lastPayslip.label}`} value={moneyShort(me.lastPayslip.net)} tone="approved" />}
            </div>
            {me.leave?.length > 0 && (
              <div className="inline">
                {me.leave.map((l) => (
                  <span key={l.code} className="stamp stamp--ledger" title={l.name}><span className="stamp__label">{l.code} · {l.available} left</span></span>
                ))}
                {hasNav('leave') && <Link className="link-btn" to="/leave">Apply for leave</Link>}
              </div>
            )}
          </Card>
          <Card className="card-pad">
            <SectionLabel index={idx()}>My open tasks</SectionLabel>
            {me.openTasks?.length ? (
              <div className="mini-list">
                {me.openTasks.map((t) => (
                  <Link key={t.id} to={`/tasks?task=${t.id}`} className="mini-list__row">
                    <span className="mono muted">{t.code}</span>
                    <span className="mini-list__name">{t.title}</span>
                    <StatusStamp status={t.status} />
                    <span className="mini-list__date">due {shortDate(t.dueDate)}</span>
                  </Link>
                ))}
              </div>
            ) : <EmptyState title="No open tasks" body="You’re all caught up." />}
          </Card>
        </div>
      )}

      {d.payroll && (
        <div className="dash-grid-2">
          <Card className="card-pad chart-card">
            <SectionLabel index={idx()}>Payroll trend</SectionLabel>
            {d.payroll.trend.length ? (
              <BarSeries data={d.payroll.trend} x="label" bars={[{ key: 'gross', name: 'Gross' }, { key: 'net', name: 'Net' }]} format={moneyShort} />
            ) : <EmptyState title="No payroll runs yet" body="Processed runs will be charted here." />}
          </Card>
          <Card className="card-pad">
            <SectionLabel index={idx()}>Payroll status</SectionLabel>
            <dl className="kv-grid">
              <div><dt>{d.payroll.currentMonth.label}</dt><dd>{d.payroll.currentMonth.run ? <StatusStamp status={d.payroll.currentMonth.run.status} /> : <span className="muted">Not started</span>}</dd></div>
              <div><dt>Last disbursed</dt><dd>{d.payroll.lastDisbursed?.label ?? '—'}</dd></div>
              {d.payroll.lastDisbursed && (
                <>
                  <div><dt>Net paid</dt><dd>{money(d.payroll.lastDisbursed.totalNet)}</dd></div>
                  <div><dt>Employer cost</dt><dd>{money(d.payroll.lastDisbursed.totalEmployerCost)}</dd></div>
                </>
              )}
            </dl>
            {hasNav('payroll') && <Link className="btn btn--ghost btn--sm" style={{ marginTop: 16 }} to="/payroll">Open payroll <ArrowRight size={13} /></Link>}
          </Card>
        </div>
      )}

      {d.projects && (
        <Card className="card-pad mb-24">
          <SectionLabel index={idx()}>Active projects</SectionLabel>
          {d.projects.length ? (
            <div className="mini-list">
              {d.projects.map((p) => (
                <Link key={p.id} to={`/projects?open=${p.id}`} className="mini-list__row">
                  <span className="mono muted" style={{ width: 70 }}>{p.code}</span>
                  <span className="mini-list__name">{p.name} <span className="muted">· {p.lead}</span></span>
                  <ProgressBar value={p.progress} />
                  <StatusStamp status={p.status} />
                  <span className="mini-list__date">{shortDate(p.deadline)}</span>
                </Link>
              ))}
            </div>
          ) : <EmptyState title="No active projects" body="" />}
        </Card>
      )}

      {(d.tasks || d.tickets) && (
        <div className="stat-grid">
          {d.tasks && <StatCard label="Tasks in progress" value={d.tasks.IN_PROGRESS ?? 0} sub={`${d.tasks.TODO ?? 0} to do`} />}
          {d.tasks && <StatCard label="Delayed tasks" value={d.tasks.DELAYED ?? 0} tone={d.tasks.DELAYED ? 'clay' : 'ink'} />}
          {d.tickets && <StatCard label="Open tickets" value={(d.tickets.byStatus.OPEN ?? 0) + (d.tickets.byStatus.IN_PROGRESS ?? 0)} sub={`${d.tickets.byStatus.PENDING ?? 0} pending`} tone="ochre" />}
          {d.tickets && <StatCard label="Tickets past SLA" value={d.tickets.overdue} tone={d.tickets.overdue ? 'clay' : 'ink'} />}
        </div>
      )}

      <div className="dash-grid-2">
        {d.people && (
          <Card className="card-pad chart-card">
            <SectionLabel index={idx()}>Headcount by department</SectionLabel>
            <BarSeries data={d.people.byDepartment} x="department" bars={[{ key: 'count', name: 'Employees' }]} layout="vertical" height={Math.max(160, d.people.byDepartment.length * 34)} />
          </Card>
        )}
        {!d.people && me?.meetings && (
          <Card className="card-pad">
            <SectionLabel index={idx()}>Upcoming meetings</SectionLabel>
            <MeetingsList meetings={me.meetings} />
          </Card>
        )}
        {!d.people && !me?.meetings && <div />}
        <div className="stack">
          {d.announcements && (
            <Card className="card-pad">
              <SectionLabel index={idx()}>Announcements</SectionLabel>
              {d.announcements.length ? (
                <div className="mini-list">
                  {d.announcements.map((a) => (
                    <Link key={a.id} to="/announcements" className="mini-list__row">
                      {a.pinned && <Pin size={12} color="var(--clay)" />}
                      <span className="mini-list__name">{a.title}</span>
                      <span className="mini-list__date">{relative(a.publishedAt)}</span>
                    </Link>
                  ))}
                </div>
              ) : <EmptyState title="No announcements" body="" />}
            </Card>
          )}
          {d.people && me?.meetings && (
            <Card className="card-pad">
              <SectionLabel index={idx()}>Upcoming meetings</SectionLabel>
              <MeetingsList meetings={me.meetings} />
            </Card>
          )}
          {d.people?.upcomingBirthdays?.length > 0 && (
            <Card className="card-pad">
              <SectionLabel index={idx()}>Birthdays in the next two weeks</SectionLabel>
              <div className="mini-list">
                {d.people.upcomingBirthdays.map((b) => (
                  <div key={b.id} className="mini-list__row">
                    <Cake size={14} color="var(--ochre)" />
                    <span className="mini-list__name">{b.name}</span>
                    <span className="mini-list__date">{shortDate(b.date)}</span>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}

function MeetingsList({ meetings }) {
  if (!meetings.length) return <EmptyState title="No meetings scheduled" body="" />;
  return (
    <div className="mini-list">
      {meetings.map((m) => (
        <Link key={m.id} to="/meetings" className="mini-list__row">
          <span className="mini-list__name">{m.title}</span>
          <span className="mini-list__date">{dateTime(m.startAt)} – {time(m.endAt)}</span>
        </Link>
      ))}
    </div>
  );
}

/* ───────────────────────── Super Admin ───────────────────────── */

function PlatformDashboard({ p }) {
  return (
    <>
      <div className="stat-grid">
        <StatCard label="Companies" value={p.companies.total} sub={`${p.companies.ACTIVE} active · ${p.companies.TRIAL} trial · ${p.companies.SUSPENDED} suspended`} />
        <StatCard label="Monthly recurring revenue" value={moneyShort(p.mrr)} sub="Active subscriptions" tone="approved" />
        <StatCard label="Users" value={number(p.users.total)} sub={`${p.users.active30d} signed in last 30 days`} />
        <StatCard label="Employees managed" value={number(p.employees)} />
      </div>
      <div className="dash-grid-2">
        <Card className="card-pad chart-card">
          <SectionLabel index="01">Growth (cumulative)</SectionLabel>
          <AreaSeries data={p.growth} x="label" areas={[{ key: 'companies', name: 'Companies' }, { key: 'users', name: 'Users' }]} />
        </Card>
        <Card className="card-pad chart-card">
          <SectionLabel index="02">Companies by plan</SectionLabel>
          <Donut data={p.plans.map((x) => ({ name: x.name, value: x.companies }))} />
        </Card>
      </div>
      <SectionLabel index="03">Plan utilisation</SectionLabel>
      <div className="util-grid">
        {p.utilisation.slice(0, 12).map((c) => (
          <Link key={c.id} to={`/companies?open=${c.id}`} className="ledger-card util-card">
            <span className="util-card__name">{c.name}</span>
            <span className="util-card__plan">{c.plan} · {c.employees}{c.maxEmployees === null ? '' : `/${c.maxEmployees}`} employees</span>
            {c.maxEmployees !== null && <ProgressBar value={c.utilisation} tone={usageTone(c.utilisation)} />}
            <StatusStamp status={c.status} />
          </Link>
        ))}
      </div>
    </>
  );
}
