import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, onExpired, refreshSession, setAccessToken } from '../lib/api';
import { AuthContext } from './auth-context';

/**
 * The refresh cookie is shared by every tab, so a browser holds one signed-in person at a
 * time. Tabs tell each other about sign-in/out so none keeps showing the previous person.
 */
const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('hrm-auth');

function toSession(data) {
  return { user: data.user, company: data.company, permissions: new Set(data.permissions), nav: data.nav };
}

export default function AuthProvider({ children }) {
  const queryClient = useQueryClient();
  const [state, setState] = useState({ status: 'loading', session: null });

  const reset = useCallback(() => {
    setAccessToken(null);
    queryClient.clear();
    setState({ status: 'anonymous', session: null });
  }, [queryClient]);

  // Restore the session from the refresh cookie on first load (survives page refresh).
  useEffect(() => {
    let alive = true;
    onExpired(reset);
    (async () => {
      const refreshed = await refreshSession();
      if (!alive) return;
      if (!refreshed) return setState({ status: 'anonymous', session: null });
      try {
        const me = await api.get('/auth/me');
        if (alive) setState({ status: 'authenticated', session: toSession(me) });
      } catch {
        if (alive) setState({ status: 'anonymous', session: null });
      }
    })();
    return () => {
      alive = false;
    };
  }, [reset]);

  const currentUserId = state.session?.user.id ?? null;
  useEffect(() => {
    if (!channel) return undefined;
    const onMessage = ({ data }) => {
      if (data?.type === 'logout' && currentUserId) reset();
      // Another person signed in elsewhere: reload so this tab picks up their session.
      if (data?.type === 'login' && data.userId !== currentUserId) window.location.assign('/dashboard');
    };
    channel.addEventListener('message', onMessage);
    return () => channel.removeEventListener('message', onMessage);
  }, [currentUserId, reset]);

  const login = useCallback(async (email, password) => {
    const data = await api.post('/auth/login', { email, password });
    setAccessToken(data.accessToken);
    queryClient.clear();
    setState({ status: 'authenticated', session: toSession(data) });
    channel?.postMessage({ type: 'login', userId: data.user.id });
    return data;
  }, [queryClient]);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } finally {
      reset();
      channel?.postMessage({ type: 'logout' });
    }
  }, [reset]);

  const reload = useCallback(async () => {
    const me = await api.get('/auth/me');
    setState({ status: 'authenticated', session: toSession(me) });
  }, []);

  const value = useMemo(() => {
    const s = state.session;
    return {
      status: state.status,
      user: s?.user ?? null,
      company: s?.company ?? null,
      nav: s?.nav ?? [],
      can: (...perms) => !!s && perms.some((p) => s.permissions.has(p)),
      hasNav: (key) => !!s && s.nav.includes(key),
      hasModule: (m) => !s?.company || s.company.plan.modules.includes(m),
      login,
      logout,
      reload,
    };
  }, [state, login, logout, reload]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
