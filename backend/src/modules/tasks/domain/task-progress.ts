import type { TaskStatus } from '../../../generated/prisma/client';

interface State { status: TaskStatus; progress: number }

/**
 * Status and progress always agree:
 *  - completed means 100%, and reaching 100% completes the task;
 *  - moving back to "to do" resets progress, and a reopened task starts again from 0%;
 *  - unfinished work past its due date is "Delayed" until the date is moved out.
 */
export function nextTaskState(current: State, change: Partial<State>, due: Date, today: Date): State {
  const { status, progress } = applyChange(current, change);
  if (status === 'COMPLETED') return { status, progress: 100 };
  if (due < today) return { status: 'DELAYED', progress };
  if (status !== 'DELAYED') return { status, progress };
  return { status: progress > 0 ? 'IN_PROGRESS' : 'TODO', progress };
}

function applyChange(current: State, change: Partial<State>): State {
  const status = change.status ?? current.status;
  const progress = change.progress ?? current.progress;
  if (progress === 100 && change.status === undefined) return { status: 'COMPLETED', progress };
  switch (status) {
    case 'COMPLETED':
      return { status, progress: 100 };
    case 'TODO':
      // Only choosing "to do" resets progress; a task that is already there keeps it.
      return { status, progress: (change.status === 'TODO' && change.progress === undefined) || progress === 100 ? 0 : progress };
    default:
      return { status, progress: progress === 100 ? 0 : progress };
  }
}
