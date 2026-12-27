// A5000 Studio — own cloud backend (no registration).
// Same interface as supabase-sync.js, so the sync engine in app.js works with either.
// Enabled when index.html defines window.__API_BASE__ (published build).

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);
const raw = typeof window !== 'undefined' ? window.__API_BASE__ : undefined;
const unresolved = typeof raw === 'string' && raw.startsWith('__PORT_');
const API = raw === undefined ? null : unresolved ? (LOCAL_HOSTS.has(location.hostname) ? 'http://localhost:5000' : null) : raw.replace(/\/+$/, '');

let session = null; // token kept in memory (header) in addition to the HttpOnly cookie
let user = null;
const listeners = new Set();
const AUDIO_CACHE = 'a5000-audio-v1';

export const enabled = () => !!API;
export const isConfigured = () => !!API;

async function api(path, opts = {}) {
  const headers = { ...(opts.headers || {}) };
  if (session) headers['X-Studio-Session'] = session;
  let res;
  try { res = await fetch(`${API}${path}`, { credentials: 'same-origin', ...opts, headers }); }
  catch (e) { throw new Error('Нет связи с облаком — проверь интернет'); }
  if (res.status === 401 && path !== '/api/pair') { setUser(null); throw new Error('Устройство не подключено к студии — введи код'); }
  if (!res.ok) { let m = `Ошибка облака (${res.status})`; try { const j = await res.json(); if (j.error) m = j.error; } catch (e) {} throw new Error(m); }
  return res;
}
const json = async (path, opts) => (await api(path, opts)).json();
function setUser(u) { const changed = !!u !== !!user; user = u; if (changed) listeners.forEach((cb) => cb(u)); }

/** Pair with a studio code (from the personal link #k=… or typed by hand). */
export async function pair(code) {
  const r = await json('/api/pair', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: code }) });
  session = r.session || null;
  setUser({ email: 'Студия A5000' });
  return user;
}
export function codeFromUrl() {
  const m = (location.hash || '').match(/[#&]k=([A-Za-z0-9-]+)/);
  return m ? m[1] : null;
}
export function stripCodeFromUrl() {
  try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* opaque-origin preview */ }
}

export async function configure() { return enabled(); }
export async function testConnection() { await json('/api/health'); return true; }
export async function getUser() {
  if (!API) return null;
  if (user) return user;
  const code = codeFromUrl();
  if (code) { try { await pair(code); return user; } catch (e) { /* fall through to cookie */ } }
  try { await json('/api/me'); setUser({ email: 'Студия A5000' }); } catch (e) { return null; }
  return user;
}
export function onAuthChange(cb) { listeners.add(cb); return () => listeners.delete(cb); }
export async function signOut() { try { await api('/api/logout', { method: 'POST' }); } catch (e) {} session = null; setUser(null); }

export const getRemoteMeta = async () => (await json('/api/state/meta')).updated_at;
export const pushSnapshot = async (data, updatedAt) => {
  await json('/api/state', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data, updated_at: updatedAt }) });
  return updatedAt;
};
export const pullSnapshot = async () => { const r = await json('/api/state'); return r && r.data ? r : null; };

async function audioCache() { try { return await caches.open(AUDIO_CACHE); } catch (e) { return null; } }
const cacheKey = (id) => new Request(`${location.origin === 'null' ? 'https://a5000.local' : location.origin}/__a5000_audio__/${encodeURIComponent(id)}`);

export async function uploadMedia(id, blob, type) {
  await api(`/api/media/${encodeURIComponent(id)}`, { method: 'PUT', headers: { 'Content-Type': type || blob.type || 'application/octet-stream' }, body: blob });
  const c = await audioCache(); if (c) { try { await c.put(cacheKey(id), new Response(blob, { headers: { 'Content-Type': type || blob.type } })); } catch (e) {} }
}
export async function downloadMedia(id) {
  const c = await audioCache();
  if (c) { try { const hit = await c.match(cacheKey(id)); if (hit) return await hit.blob(); } catch (e) {} }
  let res;
  try { res = await api(`/api/media/${encodeURIComponent(id)}`); } catch (e) { return null; }
  const blob = await res.blob();
  if (c) { try { await c.put(cacheKey(id), new Response(blob, { headers: { 'Content-Type': blob.type } })); } catch (e) {} }
  return blob;
}
export const listMedia = () => json('/api/media');
export const removeMedia = async (ids) => {
  if (!ids.length) return;
  await json('/api/media/delete', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids }) });
  const c = await audioCache(); if (c) for (const id of ids) { try { await c.delete(cacheKey(id)); } catch (e) {} }
};
