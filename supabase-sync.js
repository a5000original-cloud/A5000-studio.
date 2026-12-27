// Supabase cloud sync for A5000 Studio (free tier).
// Setup: run schema.sql in the SQL Editor, then paste Project URL + anon key
// into the app (Cloud button in the top bar). See SUPABASE.md for the step-by-step guide.
//
// Data model:
//   public.workspaces        — one JSON snapshot per user (albums, tracks, lyrics, bank, settings)
//   storage bucket "media"   — beats & voice demos, path = <user_id>/<media_id>

let client = null;
let cfg = { url: '', key: '' };

function memoryStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) };
}

export function isConfigured() { return !!(cfg.url && cfg.key && client); }

/** persist=false → session kept in memory only (sandboxed previews / private mode). */
export async function configure(url, key, { persist = true } = {}) {
  url = (url || '').trim().replace(/\/+$/, '');
  key = (key || '').trim();
  if (!url || !key) { client = null; cfg = { url: '', key: '' }; return null; }
  if (client && cfg.url === url && cfg.key === key) return client;
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.(co|in)$/i.test(url) && !/^https?:\/\/(localhost|127\.0\.0\.1)/.test(url)) {
    throw new Error('URL должен выглядеть как https://xxxx.supabase.co');
  }
  const { createClient } = await import('https://esm.sh/@supabase/supabase-js@2.45.4');
  const auth = { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'a5000-sb-auth' };
  if (!persist) auth.storage = memoryStorage();
  client = createClient(url, key, { auth });
  cfg = { url, key };
  return client;
}

function c() {
  if (!client) throw new Error('Сначала вставь Project URL и anon key');
  return client;
}

function humanize(error) {
  let msg = (error && (error.message || error.error_description || error.msg)) || '';
  if (typeof msg !== 'string' || !msg || msg === '{}' || msg === '[object Object]') {
    const d = { name: error && error.name, status: error && error.status, code: error && error.code, message: error && error.message };
    msg = 'Ошибка Supabase: ' + JSON.stringify(d);
  }
  if (/Invalid login credentials/i.test(msg)) return 'Неверный e-mail или пароль';
  if (/Email not confirmed/i.test(msg)) return 'E-mail не подтверждён — открой письмо от Supabase и нажми ссылку, затем войди снова';
  if (/User already registered/i.test(msg)) return 'Такой аккаунт уже есть — нажми «Войти»';
  if (/Password should be at least/i.test(msg)) return 'Пароль минимум 6 символов';
  if (/relation .*workspaces.* does not exist|Could not find the table|PGRST205|42P01/i.test(msg)) return 'В базе нет таблицы workspaces — выполни schema.sql в SQL Editor';
  if (/Bucket not found/i.test(msg)) return 'Нет бакета media — выполни schema.sql целиком';
  if (/Invalid API key|JWT|apikey/i.test(msg)) return 'Неверный ключ — скопируй Publishable key (или legacy anon) заново: Settings → API Keys';
  if (/Failed to fetch|NetworkError|Load failed/i.test(msg)) return 'Нет связи с Supabase — проверь интернет и Project URL';
  if (/exceeded the maximum allowed size|Payload too large|413/i.test(msg)) return 'Файл больше лимита бесплатного тарифа (50 МБ) — сожми бит в MP3';
  return msg;
}
const wrap = async (fn) => { try { return await fn(); } catch (e) { throw new Error(humanize(e)); } };

/** Checks URL/key and that schema.sql was applied. */
export const testConnection = () => wrap(async () => {
  const { error } = await c().from('workspaces').select('user_id', { head: true, count: 'exact' }).limit(1);
  if (error) throw error;
  return true;
});

export async function getUser() {
  if (!client) return null;
  try { const { data } = await client.auth.getSession(); return data && data.session ? data.session.user : null; } catch (e) { return null; }
}

export function onAuthChange(cb) {
  if (!client) return () => {};
  const { data } = client.auth.onAuthStateChange((_e, session) => cb(session ? session.user : null));
  return () => data.subscription.unsubscribe();
}

export const signUp = (email, password) => wrap(async () => {
  const { data, error } = await c().auth.signUp({ email, password, options: { emailRedirectTo: location.href.split('#')[0] } });
  if (error) throw error;
  return { user: data.user, needsConfirm: !data.session };
});

export const signIn = (email, password) => wrap(async () => {
  const { data, error } = await c().auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data.user;
});

export async function signOut() { if (client) await client.auth.signOut(); }

async function uidOrThrow() {
  const u = await getUser();
  if (!u) throw new Error('Сначала войди в аккаунт');
  return u.id;
}

/** Remote snapshot timestamp only (cheap check). */
export const getRemoteMeta = () => wrap(async () => {
  const id = await uidOrThrow();
  const { data, error } = await c().from('workspaces').select('updated_at').eq('user_id', id).maybeSingle();
  if (error) throw error;
  return data ? data.updated_at : null;
});

export const pushSnapshot = (data, updatedAt) => wrap(async () => {
  const id = await uidOrThrow();
  const { error } = await c().from('workspaces').upsert({ user_id: id, data, updated_at: updatedAt }, { onConflict: 'user_id' });
  if (error) throw error;
  return updatedAt;
});

export const pullSnapshot = () => wrap(async () => {
  const id = await uidOrThrow();
  const { data, error } = await c().from('workspaces').select('data, updated_at').eq('user_id', id).maybeSingle();
  if (error) throw error;
  return data;
});

export const uploadMedia = (mediaId, blob, type) => wrap(async () => {
  const id = await uidOrThrow();
  const { error } = await c().storage.from('media').upload(`${id}/${mediaId}`, blob, { upsert: true, contentType: type || blob.type || 'application/octet-stream' });
  if (error) throw error;
});

export async function downloadMedia(mediaId) {
  const id = await getUser().then((u) => u && u.id);
  if (!id) return null;
  const { data, error } = await c().storage.from('media').download(`${id}/${mediaId}`);
  return error ? null : data;
}

export const listMedia = () => wrap(async () => {
  const id = await uidOrThrow();
  const { data, error } = await c().storage.from('media').list(id, { limit: 1000 });
  if (error) throw error;
  return (data || []).map((f) => ({ name: f.name, size: (f.metadata && f.metadata.size) || 0 }));
});

export const removeMedia = (mediaIds) => wrap(async () => {
  if (!mediaIds.length) return;
  const id = await uidOrThrow();
  const { error } = await c().storage.from('media').remove(mediaIds.map((m) => `${id}/${m}`));
  if (error) throw error;
});
