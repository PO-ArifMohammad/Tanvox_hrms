import { nextTaskState } from '../task-progress';

const today = new Date('2026-12-24');
const later = new Date('2026-12-31');
const past = new Date('2026-12-01');

describe('task progress', () => {
  it('completes at 100% and gives 100% when completed', () => {
    expect(nextTaskState({ status: 'IN_PROGRESS', progress: 60 }, { progress: 100 }, later, today)).toEqual({ status: 'COMPLETED', progress: 100 });
    expect(nextTaskState({ status: 'TODO', progress: 0 }, { status: 'COMPLETED' }, past, today)).toEqual({ status: 'COMPLETED', progress: 100 });
  });

  it('starts again when reopened or moved back to to do', () => {
    expect(nextTaskState({ status: 'COMPLETED', progress: 100 }, { status: 'IN_PROGRESS' }, later, today)).toEqual({ status: 'IN_PROGRESS', progress: 0 });
    expect(nextTaskState({ status: 'IN_PROGRESS', progress: 40 }, { status: 'TODO' }, later, today)).toEqual({ status: 'TODO', progress: 0 });
    expect(nextTaskState({ status: 'COMPLETED', progress: 100 }, { status: 'TODO', progress: 100 }, later, today)).toEqual({ status: 'TODO', progress: 0 });
  });

  it('marks overdue work delayed, and clears it when the date moves out', () => {
    expect(nextTaskState({ status: 'IN_PROGRESS', progress: 40 }, {}, past, today)).toEqual({ status: 'DELAYED', progress: 40 });
    expect(nextTaskState({ status: 'DELAYED', progress: 40 }, {}, later, today)).toEqual({ status: 'IN_PROGRESS', progress: 40 });
    expect(nextTaskState({ status: 'DELAYED', progress: 0 }, {}, later, today)).toEqual({ status: 'TODO', progress: 0 });
  });
});
