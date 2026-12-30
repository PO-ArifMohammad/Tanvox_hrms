import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../../auth/auth-context';
import { P } from '../../auth/permissions';
import { Button, Field, Select } from '../../components/ui/Controls';
import Modal from '../../components/ui/Modal';
import { api } from '../../lib/api';
import { isoDay, money, todayIso } from '../../lib/format';
import { canCreateLogin, creatableRoles, label, ROLE_DESIGNATION, SHIFTS } from '../../lib/labels';
import { peopleOptions, useDepartments, useDesignations, usePeople } from '../../lib/lookups';
import { useSave } from '../../lib/use-save';

const OTHER = '__other__';

const EMPTY = {
  newDesignation: '', firstName: '', lastName: '', email: '', mobile: '', departmentId: '', designationId: '', managerId: '', joinedOn: todayIso(),
  employmentType: 'FULL_TIME', shift: 'GENERAL', role: 'EMPLOYEE', monthlyGross: '', salaryFrom: todayIso(), gender: '', dateOfBirth: '', address: '',
  aadhaar: '', pan: '', uan: '', esiNumber: '', bankName: '', bankAccount: '', ifsc: '', taxRegime: 'NEW',
};

function fromEmployee(e) {
  return {
    ...EMPTY,
    ...Object.fromEntries(Object.keys(EMPTY).map((k) => [k, e[k] ?? EMPTY[k]])),
    joinedOn: isoDay(e.joinedOn), dateOfBirth: isoDay(e.dateOfBirth), managerId: e.managerId ?? '', role: e.account?.role ?? 'EMPLOYEE', monthlyGross: '', salaryFrom: todayIso(),
  };
}

/** Create or edit an employee. On create, returns the one-time login via onCreated. */
function emailHint(locked, editing) {
  if (locked) return 'Only the person who creates this kind of login can change it.';
  return editing ? 'Changing this also changes the login email.' : 'Used as the login.';
}

export default function EmployeeFormModal({ employee, onClose, onCreated }) {
  const { can, user, hasModule } = useAuth();
  const qc = useQueryClient();
  const editing = !!employee;
  const roleChoices = creatableRoles(user?.role);
  const [f, setF] = useState(editing ? fromEmployee(employee) : { ...EMPTY, role: roleChoices.includes('EMPLOYEE') ? 'EMPLOYEE' : roleChoices[0] ?? 'EMPLOYEE' });
  const [error, setError] = useState(null);
  /** Field name → message from the server; the matching inputs are marked. */
  const [fields, setFields] = useState({});
  const formRef = useRef(null);
  useEffect(() => { formRef.current?.querySelector('.form-field--error')?.scrollIntoView({ block: 'center' }); }, [error]);
  const departments = useDepartments();
  const designations = useDesignations();
  const people = usePeople();
  const sensitive = can(P.EmployeesSensitive);
  // Statutory & bank details are asked for full-time employees only — never for interns.
  const fullTime = f.employmentType === 'FULL_TIME';
  // HR can set or revise the salary here (a revision starts a new salary structure).
  const salaryEditable = hasModule('payroll') && can(P.PayrollProcess) && employee?.id !== user?.employee?.id;
  const salaryQ = useQuery({
    queryKey: ['payroll', 'salary', employee?.id],
    queryFn: () => api.get(`/payroll/salary/${employee.id}`),
    enabled: editing && salaryEditable && sensitive,
  });
  const currentGross = salaryQ.data?.[0]?.monthlyGross;
  // You can only give (or change) the roles whose logins you create — see CREATES_LOGINS_FOR.
  const roleLocked = editing && !!employee.account && !canCreateLogin(user?.role, employee.account.role);
  const activeDesignations = (designations.data ?? []).filter((d) => d.isActive);
  const pickRole = (role) => setF((s) => {
    const match = activeDesignations.find((d) => d.name === ROLE_DESIGNATION[role]);
    return { ...s, role, ...(match && (!s.designationId || s.designationId !== OTHER) ? { designationId: match.id } : {}) };
  });
  const set = (k) => (e) => {
    setF((s) => ({ ...s, [k]: e?.target ? e.target.value : e }));
    if (fields[k]) setFields((s) => ({ ...s, [k]: undefined }));
  };

  const save = useSave(async () => {
    const body = {
      firstName: f.firstName.trim(), lastName: f.lastName.trim(), ...(roleLocked ? {} : { email: f.email.trim() }), mobile: f.mobile.trim(),
      departmentId: f.departmentId, ...(f.designationId === OTHER ? { newDesignation: f.newDesignation.trim() } : { designationId: f.designationId }), managerId: f.managerId || null, joinedOn: f.joinedOn,
      employmentType: f.employmentType, shift: f.shift, ...(roleLocked ? {} : { role: f.role }), gender: f.gender || null, dateOfBirth: f.dateOfBirth || null, address: f.address.trim() || null,
      ...(sensitive && fullTime ? {
        aadhaar: f.aadhaar.replace(/\s/g, '') || null,
        pan: f.pan.trim().toUpperCase() || null, uan: f.uan.trim() || null, esiNumber: f.esiNumber.trim() || null,
        bankName: f.bankName.trim() || null, bankAccount: f.bankAccount.trim() || null, ifsc: f.ifsc.trim().toUpperCase() || null, taxRegime: f.taxRegime,
      } : {}),
      ...(!editing && f.monthlyGross ? { monthlyGross: Number(f.monthlyGross) } : {}),
    };
    if (!editing) return api.post('/employees', body);
    const updated = await api.patch(`/employees/${employee.id}`, body);
    if (salaryEditable && f.monthlyGross !== '' && Number(f.monthlyGross) !== currentGross) {
      await api.post(`/payroll/salary/${employee.id}`, { effectiveFrom: f.salaryFrom, monthlyGross: Number(f.monthlyGross) });
      qc.invalidateQueries({ queryKey: ['payroll'] });
    }
    return updated;
  }, {
    refresh: [['employees']],
    message: (res) => editing ? 'Employee updated' : `Employee ${res.employee.code} created`,
    onDone: (res) => { if (!editing) onCreated?.(res); onClose(); },
    onError: (e) => {
      const marked = e.fields ?? {};
      setFields(marked);
      const other = Object.entries(marked).filter(([k]) => !(k in EMPTY)).map(([, m]) => m);
      setError(e.fields ? ['Please correct the marked fields.', ...other].join(' ') : e.message);
    },
  });

  const managerChoices = peopleOptions((people.data ?? []).filter((p) => p.id !== employee?.id));

  return (
    <Modal
      title={editing ? `Edit ${employee.firstName} ${employee.lastName}` : 'Add employee'}
      size="wide"
      onClose={onClose}
      footer={<>
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button loading={save.isPending} onClick={() => save.mutate()}>{editing ? 'Save changes' : 'Create employee'}</Button>
      </>}
    >
      {error && <div className="form-error" role="alert">{error}</div>}
      <form ref={formRef} className="form-grid" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
        <Field label="First name *" error={fields.firstName}><input value={f.firstName} onChange={set('firstName')} required /></Field>
        <Field label="Last name *" error={fields.lastName}><input value={f.lastName} onChange={set('lastName')} required /></Field>
        <Field label="Work email *" error={fields.email} hint={emailHint(roleLocked, editing)}><input type="email" value={f.email} onChange={set('email')} required disabled={roleLocked} /></Field>
        <Field label="Mobile *" error={fields.mobile}><input value={f.mobile} onChange={set('mobile')} required placeholder="+91 98xxx xxxxx" /></Field>
        <Field label="Department *" error={fields.departmentId}><Select value={f.departmentId} onChange={set('departmentId')} placeholder="Select…" options={(departments.data ?? []).filter((d) => d.isActive).map((d) => ({ value: d.id, label: d.name }))} /></Field>
        <Field label="Designation *" error={fields.designationId}><Select value={f.designationId} onChange={set('designationId')} placeholder="Select…" options={[...activeDesignations.map((d) => ({ value: d.id, label: d.name })), { value: OTHER, label: 'Other — add a new designation…' }]} /></Field>
        {f.designationId === OTHER && <Field label="New designation *" error={fields.newDesignation} hint="Added to the company’s designations."><input value={f.newDesignation} onChange={set('newDesignation')} placeholder="e.g. SEO Specialist" maxLength={80} autoFocus /></Field>}
        <Field label="Reports to" error={fields.managerId}><Select value={f.managerId} onChange={set('managerId')} placeholder="— No manager —" options={managerChoices} /></Field>
        <Field label="Joining date *" error={fields.joinedOn}><input type="date" value={f.joinedOn} onChange={set('joinedOn')} required /></Field>
        <Field label="Employment type" error={fields.employmentType}><Select value={f.employmentType} onChange={set('employmentType')} options={['FULL_TIME', 'CONTRACT', 'INTERN'].map((v) => ({ value: v, label: label(v) }))} /></Field>
        <Field label="Shift *" hint="Late marks are counted from the shift start."><Select value={f.shift} onChange={set('shift')} options={SHIFTS} /></Field>
        {roleLocked
          ? <Field label="Portal role" hint="Only the person who creates this kind of login can change it."><input value={label(f.role)} disabled /></Field>
          : <Field label="Portal role *" hint="Controls what this person can access."><Select value={f.role} onChange={pickRole} options={roleChoices.map((r) => ({ value: r, label: label(r) }))} /></Field>}
        {!editing && <Field label="Monthly gross salary (₹)" error={fields.monthlyGross} hint="Creates the first salary structure (Basic/HRA split from payroll settings)."><input type="number" min="0" value={f.monthlyGross} onChange={set('monthlyGross')} /></Field>}
        {editing && salaryEditable && (
          <>
            <Field label="Monthly gross salary (₹)" hint={currentGross !== undefined ? `Current: ${money(currentGross)}. Enter a new amount to revise it.` : 'No salary set yet.'}>
              <input type="number" min="0" value={f.monthlyGross} onChange={set('monthlyGross')} placeholder={currentGross !== undefined ? String(currentGross) : ''} />
            </Field>
            {f.monthlyGross !== '' && <Field label="New salary effective from"><input type="date" value={f.salaryFrom} onChange={set('salaryFrom')} /></Field>}
          </>
        )}
        <Field label="Gender" error={fields.gender}><Select value={f.gender} onChange={set('gender')} placeholder="—" options={['Female', 'Male', 'Other']} /></Field>
        <Field label="Date of birth" error={fields.dateOfBirth}><input type="date" max={todayIso()} value={f.dateOfBirth} onChange={set('dateOfBirth')} /></Field>
        <Field label="Address" full error={fields.address}><textarea rows={2} value={f.address} onChange={set('address')} /></Field>
        {sensitive && !fullTime && (
          <p className="muted" style={{ gridColumn: '1 / -1', margin: 0 }}>Statutory and bank details (Aadhaar, PAN, PF, ESI, bank) are only collected for full-time employees.</p>
        )}
        {sensitive && fullTime && (
          <>
            <Field label="Aadhaar" error={fields.aadhaar}><input value={f.aadhaar} onChange={set('aadhaar')} placeholder="12 digits" maxLength={14} inputMode="numeric" /></Field>
            <Field label="PAN" error={fields.pan}><input value={f.pan} onChange={set('pan')} placeholder="ABCDE1234F" maxLength={10} /></Field>
            <Field label="PF No. (UAN)" error={fields.uan}><input value={f.uan} onChange={set('uan')} maxLength={12} /></Field>
            <Field label="ESI No." error={fields.esiNumber}><input value={f.esiNumber} onChange={set('esiNumber')} /></Field>
            <Field label="Tax regime"><Select value={f.taxRegime} onChange={set('taxRegime')} options={[{ value: 'NEW', label: 'New regime' }, { value: 'OLD', label: 'Old regime' }]} /></Field>
            <Field label="Bank name" error={fields.bankName}><input value={f.bankName} onChange={set('bankName')} /></Field>
            <Field label="Account number" error={fields.bankAccount}><input value={f.bankAccount} onChange={set('bankAccount')} /></Field>
            <Field label="IFSC" error={fields.ifsc}><input value={f.ifsc} onChange={set('ifsc')} placeholder="HDFC0001234" maxLength={11} /></Field>
          </>
        )}
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
