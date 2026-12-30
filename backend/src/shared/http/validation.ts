import { BadRequestException, Injectable, ValidationPipe, type ArgumentMetadata, type PipeTransform, type ValidationError } from '@nestjs/common';

/** Names people see on the forms, where the field's own name would not read well. */
const LABELS: Record<string, string> = {
  departmentId: 'Department', designationId: 'Designation', newDesignation: 'Designation', managerId: 'Reporting manager',
  leaveTypeId: 'Leave type', leadId: 'Project lead', assigneeId: 'Assignee', testerId: 'Tester', employeeId: 'Employee', planId: 'Plan',
  joinedOn: 'Joining date', exitedOn: 'Last working day', dateOfBirth: 'Date of birth', body: 'Text', title: 'Title',
  pan: 'PAN', tan: 'TAN', uan: 'UAN', gstin: 'GSTIN', ifsc: 'IFSC', pin: 'PIN', bankAccount: 'Account number', esiNumber: 'ESI number',
  pfRegNo: 'PF registration number', esiRegNo: 'ESI registration number', monthlyGross: 'Monthly gross salary', hra: 'HRA',
  startAt: 'Start time', endAt: 'End time', meetingUrl: 'Meeting link', participantIds: 'Participants', expiresAt: 'Expiry date',
};

export function fieldLabel(name: string): string {
  if (LABELS[name]) return LABELS[name];
  const words = name.replace(/([a-z\d])([A-Z])/g, '$1 $2').replace(/_/g, ' ').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** One plain sentence for a failed field. Messages written by hand in the DTOs are kept as they are. */
function sentence(e: ValidationError): string {
  const label = fieldLabel(e.property);
  const c = e.constraints ?? {};
  const technical = (key: string) => c[key]?.startsWith(e.property) || c[key]?.startsWith('each value in');
  const custom = Object.keys(c).find((k) => !technical(k) && k !== 'whitelistValidation');
  const empty = e.value === undefined || e.value === null || e.value === '';
  if (c.whitelistValidation) return `${label} cannot be sent here`;
  if (empty) return `${label} is required`;
  if (custom) return c[custom].startsWith('Use ') ? `${label}: ${c[custom].charAt(0).toLowerCase()}${c[custom].slice(1)}` : c[custom];
  const number = (key: string) => /(-?[\d.]+)(?!.*\d)/.exec(c[key])?.[1];
  const count = (key: string) => `${number(key)} character${number(key) === '1' ? '' : 's'}`;
  if (c.isEmail) return `${label}: enter a valid email address`;
  if (c.isUrl) return `${label}: enter a full web address, starting with https://`;
  if (c.minLength) return `${label} must be at least ${count('minLength')}`;
  if (c.maxLength) return `${label} must be at most ${count('maxLength')}`;
  if (c.min) return `${label} must be ${number('min')} or more`;
  if (c.max) return `${label} must be ${number('max')} or less`;
  if (c.isInt) return `${label} must be a whole number`;
  if (c.isNumber) return `${label} must be a number with at most 2 decimals`;
  if (c.isIso8601) return `${label} must be a valid date`;
  if (c.isIn) return `${label}: choose one of the listed options`;
  if (c.arrayMinSize) return `${label}: choose at least one`;
  if (c.arrayMaxSize) return `${label}: too many selected`;
  return `${label} is not valid`;
}

/** Field name → message, looking inside nested objects and lists. */
export function fieldErrors(errors: ValidationError[], prefix = ''): Record<string, string> {
  const out: Record<string, string> = {};
  for (const e of errors) {
    const path = prefix ? `${prefix}.${e.property}` : e.property;
    if (e.constraints) out[path] = sentence(e);
    if (e.children?.length) Object.assign(out, fieldErrors(e.children, path));
  }
  return out;
}

/** Secrets are used exactly as typed. */
const AS_TYPED = /password|token/i;

function trimmed(value: unknown, key = ''): unknown {
  if (typeof value === 'string') return AS_TYPED.test(key) ? value : value.trim();
  if (Array.isArray(value)) return value.map((v) => trimmed(v, key));
  if (value && typeof value === 'object' && [Object.prototype, null].includes(Object.getPrototypeOf(value))) {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, trimmed(v, k)]));
  }
  return value;
}

/** Removes spaces around everything typed into a form, so a field holding only spaces counts as empty. */
@Injectable()
export class TrimPipe implements PipeTransform {
  transform(value: unknown, meta: ArgumentMetadata) {
    return meta.type === 'body' ? trimmed(value) : value;
  }
}

export const appPipes = () => [
  new TrimPipe(),
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    exceptionFactory: (errors) => {
      const fields = fieldErrors(errors);
      return new BadRequestException({ message: Object.values(fields), fields });
    },
  }),
];
