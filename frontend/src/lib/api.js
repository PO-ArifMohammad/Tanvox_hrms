/**
 * Thin fetch wrapper for the HRM API.
 *
 * - The access token lives in memory only (never localStorage) to limit XSS exposure.
 * - The refresh token is an httpOnly cookie; on a 401 we refresh once (shared across
 *   concurrent requests) and retry, otherwise the session is ended.
 */
const BASE = import.meta.env.VITE_API_URL ?? '/api';

let accessToken = null;
let refreshing = null;
let onSessionExpired = () => {};

export function setAccessToken(token) {
  accessToken = token;
}

export function onExpired(handler) {
  onSessionExpired = handler;
}

export class ApiError extends Error {
  constructor(status, message, body) {
    super(Array.isArray(message) ? message.join('. ') : message || 'Request failed');
    this.status = status;
    this.body = body;
    /** Form field name → message, when the server refused specific fields */
    this.fields = body?.fields ?? null;
  }
}

function buildUrl(path, query) {
  const url = `${BASE}${path}`;
  if (!query) return url;
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v !== undefined && v !== null && v !== '') params.set(k, String(v));
  }
  const qs = params.toString();
  return qs ? `${url}?${qs}` : url;
}

/**
 * Each refresh cookie works once and is shared by every tab, so tabs take turns: two tabs using the
 * same cookie together would look like a stolen session and sign the person out.
 */
const oneTabAtATime = (work) => (navigator.locks ? navigator.locks.request('hrm-refresh', work) : work());

export async function refreshSession() {
  if (!refreshing) {
    refreshing = oneTabAtATime(() => fetch(`${BASE}/auth/refresh`, { method: 'POST', credentials: 'include' }))
      .then(async (r) => {
        if (!r.ok) return null;
        const data = await r.json();
        setAccessToken(data.accessToken);
        return data;
      })
      .catch(() => null)
      .finally(() => {
        refreshing = null;
      });
  }
  return refreshing;
}

async function send(method, path, { body, query, form, headers: extra } = {}) {
  const headers = { ...(extra ?? {}) };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  return fetch(buildUrl(path, query), { method, headers, body: payload, credentials: 'include' });
}

async function request(method, path, opts = {}) {
  let res = await send(method, path, opts);
  const isAuthCall = path.startsWith('/auth/login') || path.startsWith('/auth/refresh');
  if (res.status === 401 && !isAuthCall) {
    const refreshed = await refreshSession();
    if (!refreshed) {
      onSessionExpired();
      throw new ApiError(401, 'Your session has expired. Please sign in again.');
    }
    res = await send(method, path, opts);
  }
  if (opts.raw) {
    if (!res.ok) throw new ApiError(res.status, await errorMessage(res));
    return res;
  }
  if (res.status === 204) return null;
  const type = res.headers.get('content-type') ?? '';
  const data = type.includes('application/json') ? await res.json() : await res.text();
  if (!res.ok) throw new ApiError(res.status, data?.message ?? res.statusText, data);
  return data;
}

async function errorMessage(res) {
  try {
    const j = await res.json();
    return Array.isArray(j.message) ? j.message.join('. ') : j.message;
  } catch {
    return res.statusText;
  }
}

export const api = {
  get: (path, query, headers) => request('GET', path, { query, headers }),
  post: (path, body) => request('POST', path, { body }),
  patch: (path, body) => request('PATCH', path, { body }),
  put: (path, body) => request('PUT', path, { body }),
  del: (path, headers) => request('DELETE', path, { headers }),
  upload: (path, form) => request('POST', path, { form }),
};

/** Downloads a protected file (PDF, CSV, ICS) using the current session. */
export async function download(path, fallbackName, query) {
  const res = await request('GET', path, { raw: true, query });
  const disposition = res.headers.get('content-disposition') ?? '';
  const match = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposition);
  const name = match ? decodeURIComponent(match[1]) : fallbackName;
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Opens a protected file (e.g. a payslip PDF) in a new tab. */
export async function openFile(path) {
  const win = window.open('', '_blank');
  const res = await request('GET', path, { raw: true });
  const url = URL.createObjectURL(await res.blob());
  if (win) win.location.href = url;
  else window.location.href = url;
}
