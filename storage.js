// Storage layer.
// - Project data (albums, tracks, lyrics, bank, settings) -> localStorage (JSON, autosave).
// - Heavy media (beats, voice demos) -> IndexedDB (localStorage is limited to ~5 MB).
// - Everything falls back to in-memory storage when the browser blocks persistence
//   (private mode, sandboxed iframes), so the app never crashes.

const STATE_KEY = 'a5000.studio.v1';
const DB_NAME = 'a5000-studio';
const DB_STORE = 'media';

function probeLocal() {
  try {
    const s = window.localStorage;
    const k = '__a5k_probe__';
    s.setItem(k, '1');
    s.removeItem(k);
    return s;
  } catch (e) {
    return null;
  }
}

const ls = probeLocal();
const memState = { value: null };
const memMedia = new Map();
let dbPromise = null;

export const persistence = {
  local: !!ls,
  media: false, // set after openDB
};

export function loadState() {
  try {
    const raw = ls ? ls.getItem(STATE_KEY) : memState.value;
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    console.warn('loadState failed', e);
    return null;
  }
}

export function saveState(state) {
  const raw = JSON.stringify(state);
  try {
    if (ls) ls.setItem(STATE_KEY, raw);
    else memState.value = raw;
    return { ok: true, bytes: raw.length };
  } catch (e) {
    // Quota exceeded — keep a memory copy so nothing is lost this session.
    memState.value = raw;
    return { ok: false, error: e, bytes: raw.length };
  }
}

export function clearState() {
  try { ls && ls.removeItem(STATE_KEY); } catch (e) {}
  memState.value = null;
}

function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    let idb = null;
    try { idb = window.indexedDB; } catch (e) { idb = null; }
    if (!idb) return resolve(null);
    try {
      const req = idb.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(DB_STORE);
      req.onsuccess = () => { persistence.media = true; resolve(req.result); };
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch (e) { resolve(null); }
  });
  return dbPromise;
}

function tx(db, mode, fn) {
  return new Promise((resolve, reject) => {
    const t = db.transaction(DB_STORE, mode);
    const store = t.objectStore(DB_STORE);
    const req = fn(store);
    t.oncomplete = () => resolve(req && req.result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

export async function initMedia() { await openDB(); return persistence.media; }

/** record: { blob, name, type } */
export async function putMedia(id, record) {
  memMedia.set(id, record);
  const db = await openDB();
  if (!db) return;
  try { await tx(db, 'readwrite', (s) => s.put(record, id)); } catch (e) { console.warn('putMedia', e); }
}

export async function getMedia(id) {
  if (!id) return null;
  if (memMedia.has(id)) return memMedia.get(id);
  const db = await openDB();
  if (!db) return null;
  try {
    const rec = await tx(db, 'readonly', (s) => s.get(id));
    if (rec) memMedia.set(id, rec);
    return rec || null;
  } catch (e) { return null; }
}

export async function deleteMedia(id) {
  memMedia.delete(id);
  const db = await openDB();
  if (!db) return;
  try { await tx(db, 'readwrite', (s) => s.delete(id)); } catch (e) {}
}

export async function listMediaKeys() {
  const db = await openDB();
  if (!db) return [...memMedia.keys()];
  try { return await tx(db, 'readonly', (s) => s.getAllKeys()); } catch (e) { return [...memMedia.keys()]; }
}

export async function estimateUsage() {
  try {
    if (navigator.storage && navigator.storage.estimate) return await navigator.storage.estimate();
  } catch (e) {}
  return null;
}

export async function requestPersist() {
  try { if (navigator.storage && navigator.storage.persist) return await navigator.storage.persist(); } catch (e) {}
  return false;
}

// ---- Blob <-> base64 for JSON backups ----
export function blobToDataURL(blob) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = () => rej(r.error);
    r.readAsDataURL(blob);
  });
}
export async function dataURLToBlob(dataURL) {
  const res = await fetch(dataURL);
  return await res.blob();
}
