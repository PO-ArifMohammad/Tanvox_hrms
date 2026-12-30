const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const num = new Intl.NumberFormat('en-IN');

export const money = (v) => (v === null || v === undefined ? '—' : inr.format(v));
const inrPaise = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** Expense amounts: paise are shown only when there are some (₹249.50, ₹300). */
export function moneyExact(v) {
  if (v === null || v === undefined) return '—';
  return (Number.isInteger(Number(v)) ? inr : inrPaise).format(v);
}
export const number = (v) => (v === null || v === undefined ? '—' : num.format(v));

/** ₹14.4L / ₹1.2Cr style for chart axes and stat cards. */
export function moneyShort(v) {
  if (v === null || v === undefined) return '—';
  const a = Math.abs(v);
  if (a >= 1e7) return `₹${(v / 1e7).toFixed(2)}Cr`;
  if (a >= 1e5) return `₹${(v / 1e5).toFixed(1)}L`;
  if (a >= 1e3) return `₹${(v / 1e3).toFixed(1)}k`;
  return `₹${v}`;
}

/** Calendar dates come from the API as UTC midnight — format them in UTC so they never shift a day. */
export function date(v, opts = { day: '2-digit', month: 'short', year: 'numeric' }) {
  if (!v) return '—';
  return new Date(v).toLocaleDateString('en-IN', { ...opts, timeZone: 'UTC' });
}

export const shortDate = (v) => date(v, { day: '2-digit', month: 'short' });

/** Timestamps (check-in, meeting start, created at) are shown in the viewer's local time. */
export function dateTime(v) {
  if (!v) return '—';
  return new Date(v).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function time(v) {
  if (!v) return '—';
  return new Date(v).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
}

export function relative(v) {
  if (!v) return '';
  const diff = (Date.now() - new Date(v).getTime()) / 1000;
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  if (diff < 7 * 86400) return `${Math.floor(diff / 86400)}d ago`;
  return date(v);
}

export function hours(minutes) {
  if (!minutes) return '—';
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`;
}

export const fullName = (p) => (p ? `${p.firstName} ${p.lastName}` : '—');
export const initials = (name = '') => name.split(' ').filter(Boolean).map((s) => s[0]).slice(0, 2).join('').toUpperCase();

/** Today as YYYY-MM-DD in the browser's timezone (for date inputs). */
export function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const isoDay = (v) => (v ? String(v).slice(0, 10) : '');

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function bytes(n) {
  if (!n) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(n) / Math.log(1024)));
  return `${(n / 1024 ** i).toFixed(i ? 1 : 0)} ${units[i]}`;
}
