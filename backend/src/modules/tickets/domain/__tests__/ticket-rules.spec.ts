import { canMoveStatus, isOverdue } from '../ticket-rules';

const nobody = { isManager: false, isAssignee: false, isRaiser: false, isTester: false };

describe('ticket rules', () => {
  it('lets managers and the assignee make any move', () => {
    expect(canMoveStatus({ ...nobody, isManager: true }, 'OPEN', 'CLOSED')).toBe(true);
    expect(canMoveStatus({ ...nobody, isAssignee: true }, 'IN_PROGRESS', 'RESOLVED')).toBe(true);
  });

  it('lets the raiser close or reopen only a finished ticket', () => {
    const raiser = { ...nobody, isRaiser: true };
    expect(canMoveStatus(raiser, 'RESOLVED', 'CLOSED')).toBe(true);
    expect(canMoveStatus(raiser, 'CLOSED', 'OPEN')).toBe(true);
    expect(canMoveStatus(raiser, 'RESOLVED', 'IN_PROGRESS')).toBe(false);
    expect(canMoveStatus(raiser, 'IN_PROGRESS', 'CLOSED')).toBe(false);
  });

  it('lets the tester close a resolved ticket or send it back', () => {
    const tester = { ...nobody, isTester: true };
    expect(canMoveStatus(tester, 'RESOLVED', 'IN_PROGRESS')).toBe(true);
    expect(canMoveStatus(tester, 'CLOSED', 'OPEN')).toBe(false);
    expect(canMoveStatus(nobody, 'RESOLVED', 'CLOSED')).toBe(false);
  });

  it('is overdue only while unfinished', () => {
    const now = new Date('2026-12-24');
    const dueAt = new Date('2026-12-23');
    expect(isOverdue({ status: 'OPEN', dueAt }, now)).toBe(true);
    expect(isOverdue({ status: 'RESOLVED', dueAt }, now)).toBe(false);
    expect(isOverdue({ status: 'OPEN', dueAt: null }, now)).toBe(false);
  });
});
