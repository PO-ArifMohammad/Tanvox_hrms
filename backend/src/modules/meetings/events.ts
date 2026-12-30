export const MeetingEvents = {
  Scheduled: 'meeting.scheduled',
  Updated: 'meeting.updated',
  Cancelled: 'meeting.cancelled',
} as const;

export interface MeetingEvent {
  companyId: string;
  meetingId: string;
  title: string;
  startAt: Date;
  hostId: string;
  participantIds: string[];
  actorUserId: string;
}
