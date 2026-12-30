import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { SectionLabel, StatCard } from '../../components/Primitives';
import StatusStamp from '../../components/StatusStamp';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { Button, Select } from '../../components/ui/Controls';
import Modal from '../../components/ui/Modal';
import { QueryState } from '../../components/ui/States';
import { useToast } from '../../components/ui/toast-context';
import { api } from '../../lib/api';
import { date, dateTime, money } from '../../lib/format';
import { INDIAN_STATES } from '../../lib/labels';
import { useSave } from '../../lib/use-save';
import { usePlans } from './use-plans';
import LeadershipLogins from './LeadershipLogins';

export default function CompanyModal({ id, onClose }) {
  const qc = useQueryClient();
  const toast = useToast();
  const plans = usePlans();
  const [statusChange, setStatusChange] = useState(null);
  const [planId, setPlanId] = useState('');
  const q = useQuery({ queryKey: ['platform', 'company', id], queryFn: () => api.get(`/platform/companies/${id}`) });
  const refresh = () => qc.invalidateQueries({ queryKey: ['platform'] });
  const changePlan = useSave(() => api.post(`/platform/companies/${id}/plan`, { planId }), {
    message: 'Plan changed',
    onDone: () => { setPlanId(''); refresh(); },
  });

  return (
    <Modal title={q.data ? `${q.data.name} · ${q.data.code}` : 'Company'} size="xl" onClose={onClose}>
      <QueryState query={q}>
        {(c) => (
          <>
            <div className="inline mb-24">
              <StatusStamp status={c.status} />
              {c.status === 'TRIAL' && c.trialEndsAt && <span className="muted">Trial ends {date(c.trialEndsAt)}</span>}
              <div className="spacer" />
              {c.status !== 'ACTIVE' && <Button size="sm" onClick={() => setStatusChange('ACTIVE')}>Activate</Button>}
              {c.status !== 'SUSPENDED' && <Button size="sm" variant="danger" onClick={() => setStatusChange('SUSPENDED')}>Suspend</Button>}
            </div>
            <div className="stat-grid">
              <StatCard label="Active employees" value={c.noSubscription ? c.employeeCount : `${c.employeeCount} / ${c.plan.maxEmployees}`} sub={c.noSubscription ? 'No limit' : undefined} />
              <StatCard label="User accounts" value={c.userCount} />
              <StatCard label="Plan" value={c.plan.name} sub={c.noSubscription ? 'All modules, no fee' : `${money(c.plan.monthlyPrice)}/mo`} />
            </div>
            <div className="dash-grid-2">
              <div>
                <SectionLabel index="01">Details</SectionLabel>
                <dl className="kv-grid">
                  <div><dt>Legal name</dt><dd>{c.legalName ?? '—'}</dd></div>
                  <div><dt>Email</dt><dd>{c.email}</dd></div>
                  <div><dt>Phone</dt><dd>{c.phone ?? '—'}</dd></div>
                  <div><dt>State</dt><dd>{INDIAN_STATES.find(([k]) => k === c.state)?.[1] ?? c.state}</dd></div>
                  <div><dt>GSTIN</dt><dd className="mono">{c.gstin ?? '—'}</dd></div>
                  <div><dt>PAN / TAN</dt><dd className="mono">{c.pan ?? '—'} / {c.tan ?? '—'}</dd></div>
                  <div><dt>Registered</dt><dd>{date(c.createdAt)}</dd></div>
                  <div><dt>Address</dt><dd>{c.address ?? '—'}</dd></div>
                </dl>
                <SectionLabel index="02">Leadership logins</SectionLabel>
                <LeadershipLogins companyId={id} />
              </div>
              <div>
                <SectionLabel index="03">Subscription</SectionLabel>
                {c.noSubscription ? <p className="muted">This company needs no subscription.</p> : <div className="inline" style={{ marginBottom: 12 }}>
                  <Select className="select-sm" value={planId} onChange={setPlanId} placeholder="Change plan to…"
                    options={(plans.data ?? []).filter((p) => p.isActive && p.id !== c.planId).map((p) => ({ value: p.id, label: `${p.name} — ${money(p.monthlyPrice)}/mo, ${p.maxEmployees} seats` }))} />
                  <Button size="sm" disabled={!planId} loading={changePlan.isPending} onClick={() => changePlan.mutate()}>Change</Button>
                </div>}
                <div className="mini-list">
                  {c.subscriptions.map((s) => (
                    <div key={s.id} className="mini-list__row">
                      <span><strong>{s.plan.name}</strong>{s.note ? <span className="muted"> · {s.note}</span> : ''}</span>
                      <span className="muted">{date(s.startedAt)} → {s.endedAt ? date(s.endedAt) : 'current'}</span>
                    </div>
                  ))}
                </div>
                <p className="muted">Last updated {dateTime(c.updatedAt)}</p>
              </div>
            </div>
            {statusChange && (
              <ConfirmDialog
                title={statusChange === 'SUSPENDED' ? `Suspend ${c.name}` : `Activate ${c.name}`}
                message={statusChange === 'SUSPENDED' ? 'All users of this company will be signed out and blocked until it is reactivated.' : 'The company gets full access on its current plan.'}
                confirmLabel={statusChange === 'SUSPENDED' ? 'Suspend' : 'Activate'}
                danger={statusChange === 'SUSPENDED'}
                noteLabel="Reason"
                noteRequired={statusChange === 'SUSPENDED'}
                onConfirm={async (reason) => { await api.post(`/platform/companies/${id}/status`, { status: statusChange, reason: reason || undefined }); refresh(); toast.success(`Company ${statusChange === 'SUSPENDED' ? 'suspended' : 'activated'}`); }}
                onClose={() => setStatusChange(null)}
              />
            )}
          </>
        )}
      </QueryState>
    </Modal>
  );
}
