export const TaskEvents = {
  Assigned: 'task.assigned',
  Commented: 'task.commented',
  Completed: 'task.completed',
} as const;

export interface TaskEvent {
  companyId: string;
  taskId: string;
  code: string;
  title: string;
  assigneeId: string;
  createdByUserId: string;
  actorUserId: string;
  actorName: string;
  comment?: string;
}
