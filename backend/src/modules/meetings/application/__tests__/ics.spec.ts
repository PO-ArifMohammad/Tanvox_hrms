import { toIcs } from '../ics';

describe('calendar file', () => {
  const file = toIcs({
    id: 'm1', title: 'Plan; review, sync', startAt: new Date('2026-12-24T10:00:00Z'), endAt: new Date('2026-12-24T11:00:00Z'),
    hostEmail: 'host@example.com', hostName: 'Rao, Meera', attendees: [{ name: 'Das; "Dev"', email: 'dev@example.com' }], cancelled: false,
  });

  it('escapes semicolons and commas in text', () => {
    expect(file).toContain('SUMMARY:Plan\\; review\\, sync\r\n');
  });

  it('quotes names, which may contain commas and semicolons', () => {
    expect(file).toContain('ORGANIZER;CN="Rao, Meera":mailto:host@example.com');
    expect(file).toContain('ATTENDEE;CN="Das; Dev";RSVP=TRUE:mailto:dev@example.com');
  });
});
