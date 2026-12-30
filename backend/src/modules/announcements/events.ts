export const AnnouncementEvents = { Published: 'announcement.published' } as const;

export interface AnnouncementEvent {
  companyId: string;
  announcementId: string;
  title: string;
  departmentId: string | null;
  authorUserId: string;
  pinned: boolean;
}
