/** Minimal RFC 5545 calendar invite so meetings can be added to Outlook / Google Calendar. */
export function toIcs(m: { id: string; title: string; agenda?: string | null; startAt: Date; endAt: Date; location?: string | null; meetingUrl?: string | null; hostEmail: string; hostName: string; attendees: Array<{ name: string; email: string }>; cancelled: boolean }): string {
  const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  // Names sit in a parameter, where special characters are protected by quotes instead of backslashes.
  const cn = (s: string) => `"${s.replace(/["\r\n]/g, '')}"`;
  const description = [m.agenda, m.meetingUrl && `Join: ${m.meetingUrl}`].filter(Boolean).join('\n');
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//HRM Portal//Meetings//EN', 'CALSCALE:GREGORIAN', `METHOD:${m.cancelled ? 'CANCEL' : 'REQUEST'}`,
    'BEGIN:VEVENT',
    `UID:${m.id}@hrm-portal`,
    `DTSTAMP:${fmt(new Date())}`,
    `DTSTART:${fmt(m.startAt)}`,
    `DTEND:${fmt(m.endAt)}`,
    `SUMMARY:${esc(m.title)}`,
    ...(description ? [`DESCRIPTION:${esc(description)}`] : []),
    ...(m.location || m.meetingUrl ? [`LOCATION:${esc(m.location ?? m.meetingUrl ?? '')}`] : []),
    `ORGANIZER;CN=${cn(m.hostName)}:mailto:${m.hostEmail}`,
    ...m.attendees.map((a) => `ATTENDEE;CN=${cn(a.name)};RSVP=TRUE:mailto:${a.email}`),
    `STATUS:${m.cancelled ? 'CANCELLED' : 'CONFIRMED'}`,
    'END:VEVENT', 'END:VCALENDAR', '',
  ].join('\r\n');
}
