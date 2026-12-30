import { useQuery } from '@tanstack/react-query';
import { api } from './api';

/** The signed-in user's notifications, polled every minute. */
export function useNotifications() {
  return useQuery({ queryKey: ['notifications'], queryFn: () => api.get('/notifications'), refetchInterval: 60_000 });
}

/** Shows one notification, or all of them when `id` is left out, as read. */
export const shownAsRead = (old, id) => {
  if (!old?.items) return old;
  const now = new Date().toISOString();
  const newly = old.items.filter((n) => !n.readAt && (!id || n.id === id)).length;
  return {
    ...old,
    items: old.items.map((n) => (!n.readAt && (!id || n.id === id) ? { ...n, readAt: now } : n)),
    unread: id ? Math.max(0, old.unread - newly) : 0,
  };
};
