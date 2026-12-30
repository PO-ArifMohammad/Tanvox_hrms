import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useToast } from '../../components/ui/toast-context';
import { api } from '../../lib/api';
import { showEarly } from '../../lib/optimistic';

/**
 * Today's punch state. The server sends `workedSeconds`/`breakSeconds` computed with its own
 * clock; `receivedAt` lets the UI tick forward from there without trusting the PC clock.
 */
export function useToday(enabled = true) {
  return useQuery({
    queryKey: ['attendance', 'today'],
    queryFn: async () => {
      const sent = Date.now();
      const t = await api.get('/attendance/today');
      const receivedAt = Date.now();
      // Server time at the midpoint of the round trip → offset between PC and server clocks.
      const clockOffset = new Date(t.serverTime).getTime() - (sent + receivedAt) / 2;
      return { ...t, receivedAt, clockOffset };
    },
    enabled,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  });
}

/** Re-renders every second while `active`. Returns Date.now(). */
function useNow(active) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return undefined;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [active]);
  return now;
}

/** Live worked and break seconds; only the counter for the current state advances. */
export function useLiveTimer(t) {
  const ticking = t?.state === 'WORKING' || t?.state === 'ON_BREAK';
  const now = useNow(ticking);
  if (!t) return { worked: 0, onBreak: 0 };
  const since = ticking ? Math.max(0, Math.floor((now - t.receivedAt) / 1000)) : 0;
  return {
    worked: t.workedSeconds + (t.state === 'WORKING' ? since : 0),
    onBreak: t.breakSeconds + (t.state === 'ON_BREAK' ? since : 0),
  };
}

/** Wall clock in the company's timezone, corrected for PC clock drift. */
export function useServerClock(t) {
  const now = useNow(true);
  return new Date(now + (t?.clockOffset ?? 0));
}

export const hms = (secs) => {
  const s = Math.max(0, Math.floor(secs));
  return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((n) => String(n).padStart(2, '0')).join(':');
};

const MESSAGES = {
  'check-in': 'Checked in — have a good day!',
  'break/start': 'Break started — the work timer is paused.',
  'break/end': 'Welcome back — the work timer is running again.',
  'check-out': 'Checked out. See you tomorrow.',
};

/** Where each button takes the day. The server's answer replaces this guess moments later. */
const NEXT_STATE = { 'check-in': 'WORKING', 'break/start': 'ON_BREAK', 'break/end': 'WORKING', 'check-out': 'CHECKED_OUT' };

function punched(t, action) {
  if (!t) return t;
  const now = Date.now();
  // Bank the time counted so far, so the timer carries on from the same figure.
  const since = Math.max(0, Math.floor((now - t.receivedAt) / 1000));
  const state = NEXT_STATE[action];
  return {
    ...t,
    state,
    receivedAt: now,
    workedSeconds: t.workedSeconds + (t.state === 'WORKING' ? since : 0),
    breakSeconds: t.breakSeconds + (t.state === 'ON_BREAK' ? since : 0),
    canCheckIn: false,
    canStartBreak: state === 'WORKING',
    canEndBreak: state === 'ON_BREAK',
    canCheckOut: state === 'WORKING' || state === 'ON_BREAK',
  };
}

export function usePunch() {
  const qc = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: (action) => api.post(`/attendance/${action}`),
    onMutate: (action) => showEarly(qc, [[['attendance', 'today'], punched]], action),
    onSuccess: (_r, action) => {
      toast.success(MESSAGES[action]);
      qc.invalidateQueries({ queryKey: ['attendance'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (e, _action, early) => {
      early?.undo();
      toast.error(e);
      qc.invalidateQueries({ queryKey: ['attendance', 'today'] });
    },
  });
}
