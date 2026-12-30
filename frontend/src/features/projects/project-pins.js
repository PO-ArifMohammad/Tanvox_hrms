/**
 * Security PINs for projects the user isn't on. A PIN that unlocks a project is kept for this
 * browser tab only (sessionStorage) and sent as X-Project-Pin when loading that project's tasks.
 */
const KEY = 'hrm.projectPins';
const read = () => { try { return JSON.parse(sessionStorage.getItem(KEY) ?? '{}'); } catch { return {}; } };

export const projectPin = (projectId) => (projectId ? read()[projectId] : undefined);
export const pinHeader = (projectId) => { const pin = projectPin(projectId); return pin ? { 'X-Project-Pin': pin } : undefined; };
export function rememberPin(projectId, pin) { sessionStorage.setItem(KEY, JSON.stringify({ ...read(), [projectId]: pin })); }
export function forgetPin(projectId) { const all = read(); delete all[projectId]; sessionStorage.setItem(KEY, JSON.stringify(all)); }
