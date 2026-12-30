import * as S from './storage.js';
import { countSyllables, BLOCKS, parseTag, escapeHTML as esc, markAdlibs, lyricStats, rhymeScheme, lastWordRange, rhymeKeys } from './lyrics.js';
import * as SBX from './supabase-sync.js';
import * as SRV from './cloud-server.js';
// Own cloud (published build, no registration) when window.__API_BASE__ is set; otherwise Supabase.
const OWN = SRV.enabled();
const SB = OWN ? SRV : SBX;

/* =========================================================
   Helpers
   ========================================================= */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const uid = (p = 'id') => `${p}_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-4)}`;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const isDesktop = () => window.matchMedia('(min-width:1024px)').matches;
const fmt = (t, dec = true) => {
  if (!isFinite(t) || t < 0) t = 0;
  const m = Math.floor(t / 60), s = t - m * 60;
  return dec ? `${m}:${s.toFixed(1).padStart(4, '0')}` : `${m}:${String(Math.floor(s)).padStart(2, '0')}`;
};
const plural = (n, [one, few, many]) => {
  const a = Math.abs(n) % 100, b = a % 10;
  if (a > 10 && a < 20) return many;
  if (b > 1 && b < 5) return few;
  if (b === 1) return one;
  return many;
};
/* Haptics (Android): short tick on presses; silent where unsupported */
const canVibrate = 'vibrate' in navigator && matchMedia('(pointer:coarse)').matches;
function haptic(ms = 8) { if (canVibrate) { try { navigator.vibrate(ms); } catch (e) {} } }
document.addEventListener('pointerdown', (e) => {
  if (e.pointerType !== 'touch') return;
  const b = e.target.closest('.btn,.ctl,.tag-btn,.tool-btn,.status,.tabbar button,.pl-nav,.icon-btn,.rate-btn,.track-row,.album-card,.chip,.bank-item');
  if (b) haptic(b.classList.contains('play') ? 14 : 6);
}, { passive: true });

const ICON = {
  trash: '<svg viewBox="0 0 24 24" class="ic"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
  play: '<svg viewBox="0 0 24 24" class="ic fill"><path d="M8 5v14l11-7z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" class="ic fill"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>',
  dl: '<svg viewBox="0 0 24 24" class="ic"><path d="M12 4v11"/><path d="m7 10 5 5 5-5"/><path d="M4 19h16"/></svg>',
  back: '<svg viewBox="0 0 24 24" class="ic"><path d="m15 6-6 6 6 6"/></svg>',
  plus: '<svg viewBox="0 0 24 24" class="ic"><path d="M12 5v14M5 12h14"/></svg>',
  edit: '<svg viewBox="0 0 24 24" class="ic"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>',
  star: '<svg viewBox="0 0 24 24" class="ic"><path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z"/></svg>',
  booth: '<svg viewBox="0 0 24 24" class="ic"><rect x="3" y="4" width="18" height="14" rx="2"/><path d="M8 21h8M7 9h10M7 13h6"/></svg>',
  beat: '<svg viewBox="0 0 24 24" class="ic" style="width:13px;height:13px"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
};

const STATUSES = [
  { key: 'idea', label: 'Идея' },
  { key: 'lyrics', label: 'Текст готов' },
  { key: 'demo', label: 'Демо' },
  { key: 'mixed', label: 'Сведено' },
];
const statusLabel = (k) => (STATUSES.find((s) => s.key === k) || STATUSES[0]).label;
const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const KEYS = ['', ...NOTES.map((n) => n + 'm'), ...NOTES];

/* =========================================================
   State
   ========================================================= */
function seed() {
  const albumId = uid('al');
  const t1 = uid('tr'), t2 = uid('tr'), t3 = uid('tr');
  const now = Date.now();
  return {
    version: 1,
    albums: [{ id: albumId, title: 'BAG', cover: null, releaseDate: '2027-03-13', createdAt: now }],
    tracks: [
      {
        id: t1, albumId, title: 'Ночной Майбах', status: 'lyrics', bpm: 142, key: 'F#m', updatedAt: now,
        lyrics: `[Интро]
Null Null Null Music (йа)
A5000, город спит, а мы нет

[Куплет 1]
Тонировка в ноль, я не вижу ваших лиц
Сумка на заднем, в ней нет места для границ
Ночь течёт как ртуть по хрому новых дисков
Я не ставлю на удачу, я играю без рисков (скрр)

[Припев]
Ночной Майбах, мы плывём по району
Ночной Майбах, бас качает по фону
Ночной Майбах, телефон на беззвучном
Ночной Майбах, этот холод мне нужен`,
        beatId: null, beatName: '', peaks: null, duration: 0, loop: { a: null, b: null, on: false }, memos: [],
      },
      {
        id: t2, albumId, title: 'Холодный глянец', status: 'demo', bpm: 128, key: 'Dm', updatedAt: now - 1000,
        lyrics: `[Куплет 1]
Холодный глянец на коже, будто бы с обложки
Я трачу время как кэш, но не трачу на подножки

[Припев]
Глянец, глянец (у-у)
Свет от фар, мы в танце`,
        beatId: null, beatName: '', peaks: null, duration: 0, loop: { a: null, b: null, on: false }, memos: [],
      },
      {
        id: t3, albumId, title: 'Кэш в тумане', status: 'idea', bpm: 150, key: 'Gm', updatedAt: now - 2000,
        lyrics: `[Куплет 1]
`,
        beatId: null, beatName: '', peaks: null, duration: 0, loop: { a: null, b: null, on: false }, memos: [],
      },
    ],
    bank: [
      { id: uid('bk'), kind: 'tag', text: 'Null Null Null Music' },
      { id: uid('bk'), kind: 'tag', text: 'A5000' },
      { id: uid('bk'), kind: 'adlib', text: '(йа)' },
      { id: uid('bk'), kind: 'adlib', text: '(скрр-скрр)' },
      { id: uid('bk'), kind: 'adlib', text: '(у-у)' },
      { id: uid('bk'), kind: 'adlib', text: '(е-е, е)' },
      { id: uid('bk'), kind: 'punch', text: 'Мой флоу дороже, чем твой первый альбом' },
      { id: uid('bk'), kind: 'punch', text: 'Холодный как стекло, но горю изнутри' },
    ],
    settings: {
      currentTrackId: t1, currentAlbumId: albumId, rate: 1,
      boothFont: 34, boothSpeed: 30, boothDelay: 0, recWithBeat: true,
      supabaseUrl: '', supabaseKey: '',
    },
  };
}

function normalize(st) {
  const base = seed();
  st = st && typeof st === 'object' ? st : base;
  st.albums = Array.isArray(st.albums) ? st.albums : [];
  st.tracks = Array.isArray(st.tracks) ? st.tracks : [];
  st.bank = Array.isArray(st.bank) ? st.bank : [];
  st.settings = { ...base.settings, ...(st.settings || {}) };
  for (const t of st.tracks) {
    t.loop = t.loop || { a: null, b: null, on: false };
    t.memos = Array.isArray(t.memos) ? t.memos : [];
    t.lyrics = t.lyrics || '';
    t.status = t.status || 'idea';
  }
  return st;
}

let state = normalize(S.loadState() || seed());
const ui = {
  tab: 'releases',
  openAlbumId: state.settings.currentAlbumId || null,
  filter: 'all',
  side: 'bank',
  bankFilter: 'all',
  sheetOpen: false,
  lastSel: null,
};

// Cloud sync runtime state (see "Cloud sync" section below)
const cloud = { user: null, busy: false, timer: null, poll: null, status: 'off', msg: '', editSeq: 0, skipped: new Set() };
const LOCAL_KEYS = ['currentTrackId', 'currentAlbumId', 'rate', 'boothFont', 'boothSpeed', 'boothDelay', 'recWithBeat', 'rhymes', 'countIn', 'playerMode', 'supabaseUrl', 'supabaseKey', 'sync', 'syncedMedia'];

let saveTimer = null;
/** local=true → device-only change (speed, booth prefs, current track): saved, but not synced. */
function save(immediate = false, { local = false } = {}) {
  if (!local) markDirty();
  clearTimeout(saveTimer);
  const run = () => {
    const r = S.saveState(state);
    if (!r.ok) toast('Хранилище браузера заполнено — сделай экспорт бэкапа', 'err');
  };
  immediate ? run() : (saveTimer = setTimeout(run, 350));
}
window.addEventListener('pagehide', () => save(true));
document.addEventListener('visibilitychange', () => { if (document.hidden) save(true); });

/** Local media first; in own-cloud mode fetch missing audio on demand. */
async function getMedia(id) {
  if (!id) return null;
  let r = await S.getMedia(id);
  if (r || !OWN || !cloud.user) return r;
  const b = await SB.downloadMedia(id);
  if (!b) return null;
  r = { blob: b, name: id, type: b.type };
  await S.putMedia(id, r);
  return r;
}
const curTrack = () => state.tracks.find((t) => t.id === state.settings.currentTrackId) || null;
const albumOf = (t) => (t ? state.albums.find((a) => a.id === t.albumId) : null);
const tracksOf = (albumId) => state.tracks.filter((t) => t.albumId === albumId);

/* =========================================================
   Toasts & modals
   ========================================================= */
function toast(msg, kind = '') {
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.textContent = msg;
  $('#toasts').appendChild(el);
  setTimeout(() => { el.style.transition = 'opacity .3s'; el.style.opacity = '0'; }, 2200);
  setTimeout(() => el.remove(), 2600);
}

const modalScrim = $('#modalScrim'), modal = $('#modal');
function openModal(html, mount) {
  modal.innerHTML = html;
  modalScrim.hidden = false;
  mount && mount(modal);
  const f = modal.querySelector('[autofocus]');
  f && setTimeout(() => f.focus(), 50);
}
function closeModal() { modalScrim.hidden = true; modal.innerHTML = ''; }
modalScrim.addEventListener('pointerdown', (e) => { if (e.target === modalScrim) closeModal(); });

function confirmDialog(title, text, okLabel = 'Удалить') {
  return new Promise((res) => {
    openModal(`<h3>${esc(title)}</h3><p>${esc(text)}</p>
      <div class="modal-acts"><button class="btn" data-x>Отмена</button><button class="btn danger" data-ok>${esc(okLabel)}</button></div>`, (m) => {
      m.querySelector('[data-x]').onclick = () => { closeModal(); res(false); };
      m.querySelector('[data-ok]').onclick = () => { closeModal(); res(true); };
    });
  });
}

/* =========================================================
   Covers
   ========================================================= */
function coverHTML(album, cls = '') {
  if (album && album.cover) return `<div class="cover ${cls}"><img src="${album.cover}" alt="Обложка ${esc(album.title)}"></div>`;
  return `<div class="cover ${cls}"><span class="cover-word">${esc(album ? album.title : '—')}</span></div>`;
}
async function fileToCover(file, size = 640) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d');
    const s = Math.min(img.naturalWidth, img.naturalHeight);
    ctx.drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, size, size);
    return c.toDataURL('image/jpeg', 0.84);
  } finally { URL.revokeObjectURL(url); }
}
function releaseInfo(album) {
  if (!album.releaseDate) return 'Дата релиза не указана';
  const d = new Date(album.releaseDate + 'T00:00:00');
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const diff = Math.round((d - today) / 86400000);
  const ds = d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
  if (diff > 0) return `Релиз ${ds} · до выхода <b>${diff} ${plural(diff, ['день', 'дня', 'дней'])}</b>`;
  if (diff === 0) return `<b>Релиз сегодня</b> · ${ds}`;
  return `Вышел ${ds}`;
}

/* =========================================================
   Panels / tabs
   ========================================================= */
function setTab(tab) {
  if (tab === 'bank') { if (isDesktop()) { setSide('bank'); } else openSheet(); return; }
  if (tab === 'booth') { openBooth(); return; }
  ui.tab = tab;
  if (tab === 'memos') ui.side = 'memos';
  $$('.tabbar button').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
  $$('.panel').forEach((p) => p.classList.remove('active'));
  const map = { releases: 'releases', editor: 'editor', memos: 'side' };
  const p = $(`.panel[data-panel="${map[tab]}"]`);
  p && p.classList.add('active');
  if (tab === 'memos') setSide('memos');
  if (!isDesktop()) window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
  if (tab === 'editor') requestAnimationFrame(autosize);
}
function setSide(side) {
  ui.side = side;
  $$('.side-tabs button').forEach((b) => b.classList.toggle('on', b.dataset.side === side));
  $('#sideBank').hidden = side !== 'bank';
  $('#sideMemos').hidden = side !== 'memos';
}
$$('.tabbar button').forEach((b) => b.addEventListener('click', () => setTab(b.dataset.tab)));
$$('.side-tabs button').forEach((b) => b.addEventListener('click', () => setSide(b.dataset.side)));
$('#brandBtn').addEventListener('click', () => { ui.openAlbumId = null; renderReleases(); setTab('releases'); });

/* =========================================================
   Releases panel
   ========================================================= */
function renderReleases() {
  const el = $('.p-releases');
  const album = ui.openAlbumId && state.albums.find((a) => a.id === ui.openAlbumId);
  // stagger-in only when the view actually changes (not on every edit re-render)
  const viewKey = (album ? album.id : '_grid') + '|' + ui.filter;
  el.classList.toggle('stagger', ui._relView !== viewKey);
  ui._relView = viewKey;
  if (!album) {
    el.innerHTML = `
      <div class="sec-head"><h1 class="h-display">Релизы</h1><span class="h-sec">${state.albums.length} ${plural(state.albums.length, ['папка', 'папки', 'папок'])}</span></div>
      <div class="album-grid">
        ${state.albums.map((a) => {
          const n = tracksOf(a.id).length;
          return `<button class="album-card card" data-album="${a.id}">${coverHTML(a)}
            <div class="a-title">${esc(a.title)}</div><div class="a-meta mono">${esc(a.type || 'Альбом')}</div>
            <div class="a-meta mono">${n} ${plural(n, ['трек', 'трека', 'треков'])}${a.releaseDate ? ' · ' + new Date(a.releaseDate + 'T00:00:00').toLocaleDateString('ru-RU') : ''}</div></button>`;
        }).join('')}
        <button class="album-new" id="newAlbum"><span class="plus">+</span>Новый релиз</button>
      </div>`;
    $$('[data-album]', el).forEach((b) => b.onclick = () => { ui.openAlbumId = b.dataset.album; ui.filter = 'all'; renderReleases(); });
    $('#newAlbum', el).onclick = () => albumModal(null);
    return;
  }
  const all = tracksOf(album.id);
  const list = ui.filter === 'all' ? all : all.filter((t) => t.status === ui.filter);
  const cur = state.settings.currentTrackId;
  el.innerHTML = `
    <button class="back-link" id="toAlbums">${ICON.back}Все релизы</button>
    <div class="album-hero glass rim">
      ${coverHTML(album)}
      <div class="info">
        <div class="kicker">${esc(album.type || 'Альбом')} · Null Null Null Music</div>
        <h2>${esc(album.title)}</h2>
        <div class="countdown">${releaseInfo(album)}</div>
        <div class="acts">
          <button class="btn sm primary" id="newTrack">${ICON.plus}Трек</button>
          <button class="btn sm" id="editAlbum">${ICON.edit}Изменить</button>
        </div>
      </div>
    </div>
    <div class="filters">
      <button class="chip ${ui.filter === 'all' ? 'on' : ''}" data-f="all">Все · ${all.length}</button>
      ${STATUSES.map((s) => `<button class="chip st-${s.key} ${ui.filter === s.key ? 'on' : ''}" data-f="${s.key}"><span class="dot"></span>${s.label} · ${all.filter((t) => t.status === s.key).length}</button>`).join('')}
    </div>
    <div class="track-list">
      ${list.length ? list.map((t) => `
        <button class="track-row card ${t.id === cur ? 'current' : ''}" data-track="${t.id}">
          <span class="num">${String(all.indexOf(t) + 1).padStart(2, '0')}</span>
          <span class="t-main">
            <span class="t-title" style="display:block">${esc(t.title || 'Без названия')}${t.feat ? `<small style="opacity:.65"> feat. ${esc(t.feat)}</small>` : ''}</span>
            <span class="t-sub"><span class="mono">${t.bpm ? t.bpm + ' BPM' : '— BPM'}</span><span class="mono">${t.key || '—'}</span>${t.beatId ? `<span class="has-beat">${ICON.beat}</span>` : ''}${t.memos.length ? `<span class="mono">● ${t.memos.length}</span>` : ''}</span>
          </span>
          <span class="status st-${t.status}">${statusLabel(t.status)}</span>
        </button>`).join('') : `<div class="empty"><b>Пусто</b>${all.length ? 'Нет треков с этим статусом' : 'Добавь первый трек в релиз'}</div>`}
    </div>`;
  $('#toAlbums', el).onclick = () => { ui.openAlbumId = null; renderReleases(); };
  $('#editAlbum', el).onclick = () => albumModal(album);
  $('#newTrack', el).onclick = () => newTrack(album.id);
  $$('[data-f]', el).forEach((b) => b.onclick = () => { ui.filter = b.dataset.f; renderReleases(); });
  $$('[data-track]', el).forEach((b) => b.onclick = () => { selectTrack(b.dataset.track); if (!isDesktop()) setTab('editor'); });
}

function albumModal(album) {
  const isNew = !album;
  let cover = album ? album.cover : null;
  openModal(`
    <h3>${isNew ? 'Новый релиз' : 'Релиз'}</h3>
    <div class="form-row"><label>Тип релиза</label><div style="display:grid;grid-template-columns:repeat(2,1fr);gap:8px">${[['Сингл','🔥','1–3 трека'],['EP','⚡','4–6 треков'],['Альбом','💿','от 7 треков'],['Микстейп','📼','свободный формат']].map(([v, i, d]) => `<button type="button" class="btn" data-type="${v}" style="flex-direction:column;height:auto;padding:12px;${(album?.type || 'Альбом') === v ? 'outline:2px solid var(--acid)' : ''}"><span style="font-size:24px">${i}</span><b>${v}</b><small style="opacity:.6">${d}</small></button>`).join('')}</div></div>
    <div class="form-row"><label for="alTitle">Название</label><input id="alTitle" value="${album ? esc(album.title) : ''}" placeholder="Например, BAG" autofocus></div>
    <div class="form-row"><label for="alDate">Дата релиза</label><input id="alDate" type="date" value="${album && album.releaseDate ? album.releaseDate : ''}"></div>
    <div class="form-row"><label>Обложка</label>
      <div class="cover-pick"><div id="alCoverPrev">${coverHTML(album || { title: '?' })}</div>
        <div style="display:flex;flex-direction:column;gap:8px">
          <label class="btn sm">Загрузить<input type="file" accept="image/*" id="alCover" hidden></label>
          <button class="btn sm" id="alCoverClear" type="button">Убрать</button>
        </div></div></div>
    <div class="modal-acts">
      ${!isNew ? '<button class="btn danger grow" id="alDel">Удалить</button>' : ''}
      <button class="btn" data-x>Отмена</button><button class="btn primary" id="alSave">${isNew ? 'Создать' : 'Сохранить'}</button>
    </div>`, (m) => {
    let type = album?.type || 'Альбом';
    $$('[data-type]', m).forEach((b) => b.onclick = () => { type = b.dataset.type; $$('[data-type]', m).forEach((x) => x.style.outline = x === b ? '2px solid var(--acid)' : ''); });
    const prev = () => { $('#alCoverPrev', m).innerHTML = coverHTML({ title: $('#alTitle', m).value || '?', cover }); };
    $('#alTitle', m).oninput = prev;
    $('#alCover', m).onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      try { cover = await fileToCover(f); prev(); } catch (err) { toast('Не удалось прочитать картинку', 'err'); }
    };
    $('#alCoverClear', m).onclick = () => { cover = null; prev(); };
    m.querySelector('[data-x]').onclick = closeModal;
    $('#alSave', m).onclick = () => {
      const title = $('#alTitle', m).value.trim() || 'Без названия';
      const releaseDate = $('#alDate', m).value || '';
      if (isNew) {
        const a = { id: uid('al'), title, type, releaseDate, cover, createdAt: Date.now() };
        state.albums.push(a);
        ui.openAlbumId = a.id;
      } else Object.assign(album, { title, type, releaseDate, cover });
      save(); closeModal(); renderReleases(); renderEditor(); updatePlayerMeta();
      toast(isNew ? 'Релиз создан' : 'Сохранено', 'ok');
    };
    const del = $('#alDel', m);
    del && (del.onclick = async () => {
      const ok = await confirmDialog('Удалить релиз?', `«${album.title}» и все его треки, биты и демки будут удалены с этого устройства.`);
      if (!ok) return;
      for (const t of tracksOf(album.id)) await purgeTrackMedia(t);
      state.tracks = state.tracks.filter((t) => t.albumId !== album.id);
      state.albums = state.albums.filter((a) => a.id !== album.id);
      if (!curTrack()) { state.settings.currentTrackId = null; loadBeat(); }
      ui.openAlbumId = null; save(); renderAll();
    });
  });
}

function newTrack(albumId) {
  openModal(`<h3>Новый трек</h3>
    <div class="form-row"><label for="ntTitle">Название</label><input id="ntTitle" placeholder="Название трека"></div>
    <div class="form-row"><label for="ntFeat">Фит (если есть)</label><input id="ntFeat" placeholder="Имена через запятую"></div>
    <div class="modal-acts"><button class="btn" data-x>Отмена</button><button class="btn primary" id="ntOk">Создать</button></div>`, (m) => {
    m.querySelector('[data-x]').onclick = closeModal;
    $('#ntOk', m).onclick = () => { const title = $('#ntTitle', m).value.trim(), feat = $('#ntFeat', m).value.trim(); closeModal(); createTrack(albumId, title, feat); };
  });
}
function createTrack(albumId, title, feat) {
  const t = { id: uid('tr'), albumId, title, feat, status: 'idea', bpm: null, key: '', lyrics: '[Куплет 1]\n', updatedAt: Date.now(), beatId: null, beatName: '', peaks: null, duration: 0, loop: { a: null, b: null, on: false }, memos: [] };
  state.tracks.push(t);
  save();
  selectTrack(t.id);
  if (!isDesktop()) setTab('editor');
  renderReleases();
}

async function purgeTrackMedia(t) {
  if (t.beatId) await S.deleteMedia(t.beatId);
  for (const m of t.memos) await S.deleteMedia(m.mediaId);
}

function selectTrack(id) {
  if (state.settings.currentTrackId === id) { renderReleases(); return; }
  stopRecording(true);
  stopMemo();
  state.settings.currentTrackId = id;
  const t = curTrack();
  if (t) { state.settings.currentAlbumId = t.albumId; ui.openAlbumId = t.albumId; }
  save(false, { local: true });
  loadBeat();
  renderAll();
}

/* Swipe left/right on the player title to switch tracks (one-hand use) */
(function playerSwipe() {
  const head = document.querySelector('.pl-head'); if (!head) return;
  let x0 = 0, y0 = 0, t0 = 0, active = false;
  head.addEventListener('touchstart', (e) => { const p = e.touches[0]; x0 = p.clientX; y0 = p.clientY; t0 = performance.now(); active = true; }, { passive: true });
  head.addEventListener('touchmove', (e) => {
    if (!active) return; const p = e.touches[0]; const dx = p.clientX - x0, dy = p.clientY - y0;
    if (Math.abs(dy) > Math.abs(dx)) { active = false; head.style.transform = ''; return; }
    const tl = head.querySelector('.pl-title'); if (tl) tl.style.transform = `translateX(${dx * 0.35}px)`;
  }, { passive: true });
  head.addEventListener('touchend', (e) => {
    const tl = head.querySelector('.pl-title'); if (tl) { tl.style.transition = 'transform .25s var(--ease)'; tl.style.transform = ''; setTimeout(() => (tl.style.transition = ''), 260); }
    if (!active) return; active = false;
    const dx = e.changedTouches[0].clientX - x0;
    if (Math.abs(dx) > 60 && performance.now() - t0 < 600) { haptic(10); stepTrack(dx < 0 ? 1 : -1); }
  }, { passive: true });
})();

/* Player mode: auto-collapse on scroll / pinned / mini (mobile only).
   Header is position:fixed → toggling only changes transforms (GPU), never page layout. */
const playerMode = (() => {
  const B = document.body, hdr = $('#hdr'), menu = $('#plModes'), btn = $('#plMode');
  const mq = matchMedia('(max-width:1023px)');
  const ICONS = {
    auto: '<path d="m7 11 5-5 5 5"/><path d="m7 18 5-5 5 5"/>',
    pin: '<path d="M9 3h6l-1 6 3 3v2H7v-2l3-3z"/><path d="M12 14v7"/>',
    mini: '<path d="M4 9h16"/><path d="M4 15h16"/>',
  };
  const NAMES = { auto: 'сворачивается при прокрутке', pin: 'закреплён', mini: 'мини-полоска' };
  let collapsed = false, up = false, lastY = scrollY, acc = 0, lockUntil = 0, peek = false, tbH = 52;
  const mode = () => (['auto', 'pin', 'mini'].includes(state.settings.playerMode) ? state.settings.playerMode : 'auto');
  const root = document.documentElement.style;
  function measure() {
    if (!mq.matches) return;
    tbH = $('.topbar').offsetHeight;
    root.setProperty('--tb-h', tbH + 'px');
    root.setProperty('--hdr-h', hdr.offsetHeight + 'px');
    root.setProperty('--player-h', $('#player').offsetHeight + 'px');
  }
  new ResizeObserver(measure).observe(hdr);
  // FLIP the sticky tools bar so it glides instead of jumping when its sticky offset changes
  function flip(fn) {
    const tools = document.getElementById('edTools');
    const vis = tools && tools.offsetParent;
    const a = vis ? tools.getBoundingClientRect().top : 0;
    fn();
    if (vis) {
      const d = a - tools.getBoundingClientRect().top;
      if (Math.abs(d) > 1 && tools.animate) tools.animate([{ transform: `translate3d(0,${d}px,0)` }, { transform: 'none' }], { duration: 340, easing: 'cubic-bezier(.2,.8,.2,1)' });
    }
  }
  function set(c) {
    if (!mq.matches) c = false;
    if (c === collapsed) return;
    collapsed = c; lockUntil = performance.now() + 360; acc = 0;
    flip(() => B.classList.toggle('pl-collapsed', c));
    if (c && !menu.hidden) { menu.hidden = true; btn.setAttribute('aria-expanded', false); }
  }
  function setUp(u) { if (u !== up) { up = u; B.classList.toggle('hdr-up', u); } }
  function apply() {
    const m = mode();
    $('#plModeIc').innerHTML = ICONS[m];
    btn.title = 'Плеер: ' + NAMES[m];
    menu.querySelectorAll('[data-pmode]').forEach((b) => { const on = b.dataset.pmode === m; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
    peek = false; measure();
    if (!mq.matches) { set(false); setUp(false); return; }
    setUp(scrollY > tbH);
    if (m === 'pin') set(false); else set(scrollY > (m === 'mini' ? tbH : 140));
  }
  function onScroll() {
    const y = scrollY, dy = y - lastY; lastY = y;
    if (!mq.matches) return;
    setUp(y > tbH);
    const m = mode();
    if (m === 'pin') return;
    if (performance.now() < lockUntil) return;
    acc = (Math.sign(dy) === Math.sign(acc) ? acc : 0) + dy;
    const typing = document.activeElement && document.activeElement.id === 'edText';
    if (m === 'mini') {
      if (y <= tbH && !typing) { peek = false; set(false); }
      else if (!collapsed && (!peek || acc > 30)) { peek = false; set(true); }
      return;
    }
    if (!collapsed && acc > 24 && y > 140) set(true);
    else if (collapsed && !typing && (acc < -60 || y < 40)) set(false);
  }
  let raf = 0;
  addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; onScroll(); }); }, { passive: true });
  // while typing lyrics the player gets out of the way
  document.addEventListener('focusin', (e) => { if (e.target.id === 'edText' && mode() !== 'pin' && mq.matches) { peek = false; set(true); } });
  const open = () => { haptic(8); peek = true; set(false); };
  $('#pmTitle').onclick = open; $('#pmOpen').onclick = open;
  btn.onclick = (e) => { e.stopPropagation(); const o = menu.hidden; menu.hidden = !o; btn.setAttribute('aria-expanded', o); };
  menu.addEventListener('click', (e) => {
    const b = e.target.closest('[data-pmode]'); if (!b) return;
    state.settings.playerMode = b.dataset.pmode; save(false, { local: true });
    menu.hidden = true; btn.setAttribute('aria-expanded', false); haptic(10); apply();
    toast('Плеер: ' + NAMES[mode()]);
  });
  document.addEventListener('click', (e) => { if (!menu.hidden && !menu.contains(e.target) && !btn.contains(e.target)) { menu.hidden = true; btn.setAttribute('aria-expanded', false); } });
  mq.addEventListener('change', apply);
  apply();
  return { apply, measure };
})();

function stepTrack(dir) {
  const t = curTrack();
  if (!t) return;
  const list = tracksOf(t.albumId);
  const i = list.indexOf(t);
  const n = list[(i + dir + list.length) % list.length];
  if (n && n !== t) {
    selectTrack(n.id); toast(n.title || 'Без названия');
    const tl = $('.pl-title'); if (tl) { tl.classList.remove('in-l', 'in-r'); void tl.offsetWidth; tl.classList.add(dir > 0 ? 'in-r' : 'in-l'); }
  }
}
$('#prevTrack').onclick = () => stepTrack(-1);
$('#nextTrack').onclick = () => stepTrack(1);

/* =========================================================
   Editor
   ========================================================= */
let ta = null, mirror = null;

function renderEditor() {
  const el = $('.p-editor');
  const t = curTrack();
  if (!t) {
    el.innerHTML = `<div class="empty" style="margin-top:8px"><b>Трек не выбран</b>Открой релиз и выбери трек — или создай новый.</div>`;
    ta = mirror = null;
    return;
  }
  const album = albumOf(t);
  const list = tracksOf(t.albumId);
  el.innerHTML = `
    <div class="ed-head glass rim">
      <div class="ed-crumb"><button id="edAlbum">${esc(album ? album.title : '—')}</button><span>·</span><span class="mono">ТРЕК ${list.indexOf(t) + 1}/${list.length}</span></div>
      <input class="ed-title" id="edTitle" value="${esc(t.title)}" placeholder="Название трека" aria-label="Название трека">
      <div class="status-pick" style="margin-bottom:10px">
        ${STATUSES.map((s) => `<button class="status st-${s.key} ${t.status === s.key ? 'on' : ''}" data-st="${s.key}">${s.label}</button>`).join('')}
      </div>
      <div class="ed-fields">
        <div class="field"><label for="edBpm">BPM</label><input id="edBpm" type="number" inputmode="numeric" min="40" max="260" value="${t.bpm || ''}" placeholder="—"></div>
        <button class="btn sm tap-btn" id="edTap" aria-label="Тап-темп: стучи в ритм бита">TAP</button>
        <div class="field"><label for="edKey">KEY</label><select id="edKey">${KEYS.map((k) => `<option value="${k}" ${t.key === k ? 'selected' : ''}>${k || '—'}</option>`).join('')}</select></div>
        <div class="field"><label for="edAlb">РЕЛИЗ</label><select id="edAlb" style="font-family:var(--f-body)">${state.albums.map((a) => `<option value="${a.id}" ${a.id === t.albumId ? 'selected' : ''}>${esc(a.title)}</option>`).join('')}</select></div>
        <button class="btn sm danger" id="edDel" style="margin-left:auto" aria-label="Удалить трек">${ICON.trash}</button>
      </div>
    </div>
    <div class="ed-tools rim" id="edTools">
      ${BLOCKS.map((b) => `<button class="tag-btn ${b.cls}" data-block="${esc(b.label)}">[${esc(b.label)}]</button>`).join('')}
      <span class="tool-sep"></span>
      <button class="tool-btn rh-toggle ${state.settings.rhymes !== false ? 'on' : ''}" id="edRhymes" aria-pressed="${state.settings.rhymes !== false}"><span class="rh-dots"><i></i><i></i></span>Рифмы</button>
      <button class="tool-btn" id="edBank">${ICON.star}Банк</button>
      <button class="tool-btn booth-go" id="edBooth">${ICON.booth}Будка</button>
    </div>
    <div class="ed-wrap card">
      <div class="ed-mirror" id="edMirror" aria-hidden="true"></div>
      <textarea class="ed-ta" id="edText" spellcheck="false" autocapitalize="sentences" placeholder="Пиши текст. Блоки — кнопками сверху, слоги считаются справа." aria-label="Текст трека">${esc(t.lyrics)}</textarea>
    </div>
    <div class="ed-stats" id="edStats"></div>`;

  ta = $('#edText', el);
  mirror = $('#edMirror', el);
  ui.lastSel = null;
  $('#edAlbum', el).onclick = () => { ui.openAlbumId = t.albumId; renderReleases(); setTab('releases'); };
  $('#edTitle', el).oninput = (e) => { t.title = e.target.value; touch(t); updatePlayerMeta(); debounceReleases(); };
  $$('[data-st]', el).forEach((b) => b.onclick = () => {
    t.status = b.dataset.st; touch(t);
    $$('[data-st]', el).forEach((x) => x.classList.toggle('on', x === b));
    renderReleases();
  });
  $('#edBpm', el).oninput = (e) => { const v = parseFloat(e.target.value); t.bpm = isFinite(v) && v > 0 ? v : null; touch(t); updatePlayerMeta(); debounceReleases(); };
  $('#edKey', el).onchange = (e) => { t.key = e.target.value; touch(t); updatePlayerMeta(); renderReleases(); };
  $('#edAlb', el).onchange = (e) => { t.albumId = e.target.value; state.settings.currentAlbumId = t.albumId; ui.openAlbumId = t.albumId; touch(t); renderAll(); };
  $('#edDel', el).onclick = async () => {
    if (!(await confirmDialog('Удалить трек?', `«${t.title || 'Без названия'}» вместе с битом и демками будет удалён.`))) return;
    await purgeTrackMedia(t);
    const sib = tracksOf(t.albumId).filter((x) => x !== t);
    state.tracks = state.tracks.filter((x) => x !== t);
    state.settings.currentTrackId = sib[0] ? sib[0].id : null;
    save(); loadBeat(); renderAll();
    if (!isDesktop()) setTab('releases');
  };
  $$('[data-block]', el).forEach((b) => b.onclick = () => insertText(`[${b.dataset.block}]`, 'block'));
  $('#edBank', el).onclick = () => setTab('bank');
  $('#edRhymes', el).onclick = (e) => {
    state.settings.rhymes = state.settings.rhymes === false; save(false, { local: true });
    e.currentTarget.classList.toggle('on', state.settings.rhymes); e.currentTarget.setAttribute('aria-pressed', state.settings.rhymes);
    updateMirror();
  };
  $('#edTap', el).onclick = () => tapTempo(t);
  $('#edBooth', el).onclick = () => openBooth();

  const remember = () => { ui.lastSel = { s: ta.selectionStart, e: ta.selectionEnd }; };
  ['select', 'keyup', 'click', 'blur', 'input'].forEach((ev) => ta.addEventListener(ev, remember));
  ta.addEventListener('input', () => { t.lyrics = ta.value; touch(t); scheduleMirror(); });
  ta.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') { e.preventDefault(); insertAtCursor('    '); }
  });
  updateMirror();
}

let relTimer = null;
function debounceReleases() { clearTimeout(relTimer); relTimer = setTimeout(renderReleases, 400); }
function touch(t) { t.updatedAt = Date.now(); save(); }

function autosize(full = true) {
  if (!ta) return;
  if (!full) { if (ta.scrollHeight > ta.clientHeight + 1) ta.style.height = ta.scrollHeight + 'px'; return; }
  const y = scrollY;
  ta.style.height = 'auto';
  ta.style.height = ta.scrollHeight + 'px';
  if (scrollY !== y) scrollTo(0, y);
}

function updateMirror() {
  if (!ta || !mirror) return;
  const lines = ta.value.split('\n');
  // per-block average for rhythm deviation hints
  const counts = lines.map((l) => (l.trim() && !parseTag(l) ? countSyllables(l) : null));
  const blockAvg = new Array(lines.length).fill(null);
  let start = 0;
  const flush = (end) => {
    const vals = counts.slice(start, end).filter((v) => v !== null && v > 0);
    if (vals.length >= 2) {
      const sorted = [...vals].sort((a, b) => a - b);
      const med = sorted[Math.floor(sorted.length / 2)];
      for (let i = start; i < end; i++) blockAvg[i] = med;
    }
  };
  lines.forEach((l, i) => { if (parseTag(l)) { flush(i); start = i + 1; } });
  flush(lines.length);

  const rh = state.settings.rhymes !== false ? rhymeScheme(lines) : [];
  const parts = [];
  lines.forEach((l, i) => {
    const tag = parseTag(l);
    if (tag) { parts.push(`<div class="ln tag ${tag.cls}">${esc(l)}</div>`); return; }
    const c = counts[i];
    let cls = '';
    if (c !== null && blockAvg[i] !== null && Math.abs(c - blockAvg[i]) >= 3) cls = 'lo';
    const r = rh[i];
    let body;
    const wr = r ? lastWordRange(l) : null;
    if (wr) body = `${markAdlibs(esc(l.slice(0, wr[0])))}<span class="rw r${r.group}">${esc(l.slice(wr[0], wr[1]))}</span>${markAdlibs(esc(l.slice(wr[1])))}`;
    else body = markAdlibs(esc(l));
    parts.push(`<div class="ln">${body}${c !== null ? `<span class="syl ${cls}">${r ? `<i class="rl r${r.group}">${r.letter}</i>` : ''}${c}</span>` : ''}</div>`);
  });
  // patch only the lines that changed — typing stays smooth even on long texts
  const prev = mirror._parts, kids = mirror.children;
  if (prev && prev.length === parts.length && kids.length === parts.length) {
    for (let i = 0; i < parts.length; i++) if (prev[i] !== parts[i]) kids[i].outerHTML = parts[i];
  } else mirror.innerHTML = parts.join('');
  mirror._parts = parts;
  const shrink = !prev || parts.length < prev.length;
  autosize(shrink);
  const st = lyricStats(ta.value);
  const tr = curTrack();
  let flow = '';
  if (tr && tr.bpm && st.bars) {
    const sec = (st.bars * 4 * 60) / tr.bpm; // 1 строка ≈ 1 такт (4 доли)
    const perBeat = st.avg / 4;
    const lbl = perBeat < 2 ? 'расслабленно' : perBeat < 3 ? 'ровно' : perBeat < 4 ? 'плотно' : 'скороговорка';
    flow = `<span>Длина ≈ <b>${fmtShort(sec)}</b></span><span>Подача <b>${perBeat.toFixed(1)}</b> сл/долю · <em class="flow f${Math.min(3, Math.floor(perBeat / 1.5))}">${lbl}</em></span>`;
  }
  $('#edStats').innerHTML = `${flow}<span>Строк <b>${st.bars}</b></span><span>Слогов <b>${st.syl}</b></span><span>Ср. на строку <b>${st.avg}</b></span><span>Слов <b>${st.words}</b></span><span class="legend"><i>●</i> цифра справа — слоги; оранжевая — выбивается из ритма блока; буква — схема рифм; (эдлибы) не считаются</span>`;
}

let mirrorRaf = 0;
function scheduleMirror() { if (!mirrorRaf) mirrorRaf = requestAnimationFrame(() => { mirrorRaf = 0; updateMirror(); }); }
const fmtShort = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

/* Tap tempo: tap 4+ times in time with the beat */
let taps = [];
function tapTempo(t) {
  const now = performance.now();
  if (taps.length && now - taps[taps.length - 1] > 2000) taps = [];
  taps.push(now); if (taps.length > 9) taps.shift();
  haptic(6);
  const btn = $('#edTap'); if (btn) { btn.classList.remove('beat'); void btn.offsetWidth; btn.classList.add('beat'); }
  if (taps.length < 4) { if (btn) btn.textContent = `TAP ${taps.length}/4`; return; }
  const iv = (taps[taps.length - 1] - taps[0]) / (taps.length - 1);
  let bpm = Math.round(60000 / iv);
  while (bpm < 60) bpm *= 2; while (bpm > 200) bpm /= 2;
  t.bpm = Math.round(bpm); touch(t);
  const inp = $('#edBpm'); if (inp) inp.value = t.bpm;
  if (btn) btn.textContent = `${t.bpm}`;
  updatePlayerMeta(); debounceReleases(); updateMirror();
}

function insertAtCursor(text) {
  const s = ta.selectionStart, e = ta.selectionEnd;
  ta.setRangeText(text, s, e, 'end');
  ta.dispatchEvent(new Event('input'));
}

/** mode: 'block' (own line, blank line before), 'line' (own line), 'inline' */
function insertText(text, mode = 'inline') {
  const t = curTrack();
  if (!t || !ta) { toast('Сначала открой трек', 'err'); return; }
  const v = ta.value;
  const sel = document.activeElement === ta ? { s: ta.selectionStart, e: ta.selectionEnd } : ui.lastSel || { s: v.length, e: v.length };
  let s = sel.s, e = sel.e;
  let before = v.slice(0, s), after = v.slice(e), ins = text;
  if (mode === 'block' || mode === 'line') {
    if (before && !before.endsWith('\n')) {
      // jump to end of current line
      const nl = after.indexOf('\n');
      const lineRest = nl === -1 ? after : after.slice(0, nl);
      before += lineRest; after = nl === -1 ? '' : after.slice(nl);
      s = e = before.length;
    }
    let pre = before && !before.endsWith('\n') ? '\n' : '';
    if (mode === 'block' && before.trim() && !before.endsWith('\n\n')) pre = before.endsWith('\n') ? '\n' : '\n\n';
    ins = pre + text + (after.startsWith('\n') ? '' : '\n');
  } else {
    const padL = before && !/\s$/.test(before) ? ' ' : '';
    const padR = after && !/^\s/.test(after) ? ' ' : '';
    ins = padL + text + padR;
  }
  ta.value = before + ins + after;
  const pos = before.length + ins.length;
  ui.lastSel = { s: pos, e: pos };
  t.lyrics = ta.value; touch(t); updateMirror();
  if (isDesktop() || !ui.sheetOpen) { ta.focus({ preventScroll: true }); ta.setSelectionRange(pos, pos); }
  if (ui.sheetOpen) toast('Вставлено', 'ok');
}

/* =========================================================
   Bank of punches & adlibs
   ========================================================= */
const KIND = { punch: 'Панч', adlib: 'Эдлиб', tag: 'Тег' };
function renderBankInto(el) {
  harvestBank();
  const items = ui.bankFilter === 'all' ? state.bank : state.bank.filter((b) => b.kind === ui.bankFilter);
  el.innerHTML = `
    <div class="sec-head" style="margin-top:0"><h2 class="h-display" style="font-size:20px">Банк панчей</h2><span class="h-sec">${state.bank.length}</span></div>
    <p class="bank-hint">Тап — вставить в текст в позицию курсора. Эдлибы и теги встают в строку, панчи — новой строкой.</p>
    <form class="bank-add" data-add>
      <select class="chip" data-kind aria-label="Тип" style="height:42px;border:0;appearance:none;-webkit-appearance:none;padding:0 12px">
        <option value="punch">Панч</option><option value="adlib">Эдлиб</option><option value="tag">Тег</option>
      </select>
      <input data-text placeholder="Новая строчка или (эдлиб)…" aria-label="Текст заготовки">
      <button class="btn sm primary" style="height:42px" aria-label="Добавить">${ICON.plus}</button>
    </form>
    <div class="filters">
      ${['all', 'punch', 'adlib', 'tag'].map((k) => `<button class="chip ${ui.bankFilter === k ? 'on' : ''}" data-bf="${k}">${k === 'all' ? 'Все' : KIND[k] + 'ы'}</button>`).join('')}
    </div>
    <div class="bank-list">
      ${items.length ? items.map((b) => `<div class="bank-item card">
        <span class="bi-kind k-${b.kind}">${KIND[b.kind]}</span>
        <button class="bi-text" data-ins="${b.id}">${esc(b.text)}</button>
        <button class="bi-del" data-del="${b.id}" aria-label="Удалить">${ICON.trash}</button></div>`).join('') : '<div class="empty"><b>Пусто</b>Добавь первую заготовку</div>'}
    </div>`;
  $('[data-add]', el).onsubmit = (e) => {
    e.preventDefault();
    const inp = $('[data-text]', el);
    const text = inp.value.trim(); if (!text) return;
    let kind = $('[data-kind]', el).value;
    if (/^\(.*\)$/.test(text)) kind = 'adlib';
    state.bank.unshift({ id: uid('bk'), kind, text });
    save(); renderBanks();
    setTimeout(() => { const i = $('[data-text]', el); i && i.focus(); }, 0);
  };
  $$('[data-bf]', el).forEach((b) => b.onclick = () => { ui.bankFilter = b.dataset.bf; renderBanks(); });
  $$('[data-ins]', el).forEach((b) => b.onclick = () => {
    const item = state.bank.find((x) => x.id === b.dataset.ins);
    if (item) insertText(item.text, item.kind === 'punch' ? 'line' : 'inline');
  });
  $$('[data-del]', el).forEach((b) => b.onclick = () => { const gone = state.bank.find((x) => x.id === b.dataset.del); if (gone) (state.settings.dismissed ||= []).push(gone.text.toLowerCase()); state.bank = state.bank.filter((x) => x.id !== b.dataset.del); save(); renderBanks(); });
}
function renderBanks() {
  renderBankInto($('#sideBank'));
  if (ui.sheetOpen) renderBankInto($('#sheetBody'));
}

function openSheet() {
  ui.sheetOpen = true;
  $('#sheet').hidden = false; $('#sheetScrim').hidden = false;
  renderBankInto($('#sheetBody'));
}
function closeSheet() { ui.sheetOpen = false; $('#sheet').hidden = true; $('#sheetScrim').hidden = true; }
$('#sheetScrim').addEventListener('click', closeSheet);
(() => { // swipe-down to close
  let y0 = null;
  const sh = $('#sheet');
  sh.addEventListener('touchstart', (e) => { if ($('#sheetBody').scrollTop <= 0) y0 = e.touches[0].clientY; }, { passive: true });
  sh.addEventListener('touchmove', (e) => { if (y0 !== null && e.touches[0].clientY - y0 > 90) { y0 = null; closeSheet(); } }, { passive: true });
  sh.addEventListener('touchend', () => { y0 = null; });
})();

/* =========================================================
   Player
   ========================================================= */
const audio = $('#audio');
audio.preservesPitch = true; audio.mozPreservesPitch = true; audio.webkitPreservesPitch = true;
let beatURL = null;
let peaks = null;
let loadToken = 0;

async function loadBeat() {
  const token = ++loadToken;
  audio.pause();
  if (beatURL) { URL.revokeObjectURL(beatURL); beatURL = null; }
  audio.removeAttribute('src'); audio.load();
  const t = curTrack();
  peaks = t && t.peaks ? t.peaks : null;
  updatePlayerMeta(); drawWave();
  if (!t || !t.beatId) { setPlayIcon(); return; }
  const rec = await getMedia(t.beatId);
  if (token !== loadToken) return;
  if (!rec) { toast('Бит не найден на этом устройстве — загрузи заново', 'err'); return; }
  beatURL = URL.createObjectURL(rec.blob);
  audio.src = beatURL;
  audio.playbackRate = state.settings.rate;
  if (!peaks) { try { await analyzeBeat(t, rec.blob); } catch (e) {} }
  drawWave();
}

function hasBeat() { return !!audio.getAttribute('src'); }

async function analyzeBeat(t, blob) {
  const AC = window.AudioContext || window.webkitAudioContext;
  const ac = new AC();
  try {
    const buf = await ac.decodeAudioData(await blob.arrayBuffer());
    const N = 900;
    const ch0 = buf.getChannelData(0), ch1 = buf.numberOfChannels > 1 ? buf.getChannelData(1) : null;
    const step = Math.max(1, Math.floor(ch0.length / N));
    const out = [];
    let max = 0;
    for (let i = 0; i < N; i++) {
      let m = 0;
      const s0 = i * step, s1 = Math.min(ch0.length, s0 + step);
      for (let j = s0; j < s1; j += 4) {
        const v = Math.abs(ch0[j]) + (ch1 ? Math.abs(ch1[j]) : 0);
        if (v > m) m = v;
      }
      out.push(m); if (m > max) max = m;
    }
    t.peaks = out.map((v) => Math.round((v / (max || 1)) * 100));
    t.duration = buf.duration;
    peaks = t.peaks;
    save();
  } finally { ac.close && ac.close(); }
}

$('#beatInput').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  await attachBeat(f, f.name);
});

async function attachBeat(blob, name) {
  const t = curTrack();
  if (!t) { toast('Сначала выбери трек', 'err'); return; }
  toast('Загружаю бит…');
  if (t.beatId) await S.deleteMedia(t.beatId);
  const id = uid('beat');
  await S.putMedia(id, { blob, name, type: blob.type });
  Object.assign(t, { beatId: id, beatName: name, peaks: null, loop: { a: null, b: null, on: false } });
  delete t.sync;
  try { const bpm = await detectBpm(blob); if (bpm) { t.bpm = bpm; const inp = $('#edBpm'); if (inp) inp.value = bpm; setTimeout(() => toast(`BPM определён: ${bpm}. Если вдвое мимо, поправь`, 'ok'), 2200); } } catch { /* оставляем прежний BPM */ }
  try { await analyzeBeat(t, blob); } catch (err) { toast('Не удалось построить волну, но бит играет', 'err'); }
  touch(t);
  await loadBeat();
  renderReleases(); renderLoopButtons();
  toast('Бит привязан к треку', 'ok');
}

function updatePlayerMeta() {
  const t = curTrack();
  $('#plName').textContent = t ? (t.title || 'Без названия') : 'Выбери трек';
  $('#pmName').textContent = $('#plName').textContent;
  if (!t) { $('#plMeta').textContent = '—'; $('#pmMeta').textContent = '—'; return; }
  const rate = state.settings.rate;
  const bpm = t.bpm ? (rate !== 1 ? `${t.bpm} → <b>${Math.round(t.bpm * rate * 10) / 10}</b> BPM` : `${t.bpm} BPM`) : '— BPM';
  $('#plMeta').innerHTML = `${bpm} · ${t.key || '—'} · ${t.beatName ? esc(t.beatName) : 'нет бита'}`;
  $('#pmMeta').innerHTML = $('#plMeta').innerHTML;
  $('#waveEmpty').hidden = !!t.beatId;
  if ('mediaSession' in navigator && window.MediaMetadata) {
    try { navigator.mediaSession.metadata = new MediaMetadata({ title: t.title || 'Без названия', artist: 'A5000', album: (albumOf(t) || {}).title || 'Null Null Null Music' }); } catch (e) {}
  }
}

function setPlayIcon() {
  const on = !audio.paused;
  $('#playIc').innerHTML = on ? '<path d="M7 5h4v14H7zM13 5h4v14h-4z"/>' : '<path d="M8 5v14l11-7z"/>';
  { const mi = $('#miniPlayIc'); if (mi) mi.innerHTML = $('#playIc').innerHTML; const mb = $('#miniPlay'); if (mb) mb.setAttribute('aria-label', on ? 'Пауза' : 'Играть'); }
  $('#playBtn').setAttribute('aria-label', on ? 'Пауза' : 'Играть');
  const bp = $('#bPlay');
  bp.textContent = (on || boothManual) ? '❚❚' : '▶';
  bp.classList.toggle('on', on || boothManual);
}

function togglePlay() {
  if (!hasBeat()) { toast('Загрузи бит для трека'); return; }
  if (audio.paused) {
    const L = curLoop();
    if (L && (audio.currentTime < L.a || audio.currentTime >= L.b)) audio.currentTime = L.a;
    audio.play().catch(() => toast('Браузер не дал включить звук — нажми ещё раз', 'err'));
  } else audio.pause();
}
function seekBy(d) {
  if (!hasBeat()) return;
  audio.currentTime = clamp(audio.currentTime + d, 0, audio.duration || 0);
  drawWave();
}
function setRate(r) {
  state.settings.rate = r; audio.playbackRate = r; save(false, { local: true });
  $$('.speed button').forEach((b) => b.classList.toggle('on', parseFloat(b.dataset.rate) === r));
  updatePlayerMeta();
}
audio.addEventListener('play', () => { setPlayIcon(); boothOnPlay(); startTick(); });
audio.addEventListener('pause', () => { setPlayIcon(); drawWave(); });
audio.addEventListener('ended', setPlayIcon);
audio.addEventListener('loadedmetadata', () => { audio.playbackRate = state.settings.rate; drawWave(); });
$('#playBtn').onclick = togglePlay;
$('#miniPlay').onclick = (e) => { e.stopPropagation(); haptic(8); togglePlay(); };
$('#back5').onclick = () => seekBy(-5);
$('#fwd5').onclick = () => seekBy(5);
$$('.speed button').forEach((b) => b.onclick = () => setRate(parseFloat(b.dataset.rate)));
if ('mediaSession' in navigator) {
  try {
    navigator.mediaSession.setActionHandler('play', togglePlay);
    navigator.mediaSession.setActionHandler('pause', togglePlay);
    navigator.mediaSession.setActionHandler('seekbackward', () => seekBy(-5));
    navigator.mediaSession.setActionHandler('seekforward', () => seekBy(5));
  } catch (e) {}
}

// ---- Loop A/B ----
function dur() { const t = curTrack(); return audio.duration || (t && t.duration) || 0; }
function curLoop() {
  const t = curTrack();
  if (!t || !t.loop.on || t.loop.a == null || t.loop.b == null || t.loop.b <= t.loop.a) return null;
  return t.loop;
}
function renderLoopButtons() {
  const t = curTrack();
  const L = t ? t.loop : {};
  $('#setA').classList.toggle('set', L.a != null);
  $('#setB').classList.toggle('set', L.b != null);
  $('#setA').title = L.a != null ? `A = ${fmt(L.a)} (нажми ещё раз — сброс)` : 'Поставить точку A';
  $('#setB').title = L.b != null ? `B = ${fmt(L.b)} (нажми ещё раз — сброс)` : 'Поставить точку B';
  $('#loopBtn').setAttribute('aria-pressed', String(!!(t && L.on)));
}
$('#setA').onclick = () => {
  const t = curTrack(); if (!t || !hasBeat()) return toast('Загрузи бит для трека');
  const now = audio.currentTime;
  if (t.loop.a != null && Math.abs(t.loop.a - now) < 0.05) { t.loop.a = null; t.loop.on = false; }
  else { t.loop.a = now; if (t.loop.b != null && t.loop.b <= now) t.loop.b = null; }
  touch(t); renderLoopButtons(); drawWave();
};
$('#setB').onclick = () => {
  const t = curTrack(); if (!t || !hasBeat()) return toast('Загрузи бит для трека');
  const now = audio.currentTime;
  if (t.loop.b != null && Math.abs(t.loop.b - now) < 0.05) { t.loop.b = null; t.loop.on = false; }
  else {
    if (t.loop.a == null) t.loop.a = 0;
    if (now <= t.loop.a) { t.loop.b = t.loop.a; t.loop.a = now; } else t.loop.b = now;
    t.loop.on = true; toast(`Луп ${fmt(t.loop.a)} – ${fmt(t.loop.b)}`, 'ok');
  }
  touch(t); renderLoopButtons(); drawWave();
};
$('#loopBtn').onclick = () => {
  const t = curTrack(); if (!t) return;
  if (t.loop.a == null || t.loop.b == null) { toast('Поставь точки A и B (или тяни маркеры на волне)'); return; }
  t.loop.on = !t.loop.on; touch(t); renderLoopButtons(); drawWave();
};
$('#barLoop').onclick = () => {
  const t = curTrack(); if (!t || !hasBeat()) return toast('Загрузи бит для трека');
  if (!t.bpm) { toast('Укажи BPM трека — тогда луп встанет ровно на 4 такта', 'err'); return; }
  const bar = 240 / t.bpm;
  const a = audio.currentTime, b = Math.min(dur(), a + bar * 4);
  t.loop = { a, b, on: true }; touch(t); renderLoopButtons(); drawWave();
  toast(`Луп 4 такта · ${(b - a).toFixed(1)} с`, 'ok');
};

// ---- Waveform canvas ----
const canvas = $('#wave');
const ctx = canvas.getContext('2d');
let cw = 0, ch = 0, dpr = 1;
function sizeCanvas() {
  const r = canvas.getBoundingClientRect();
  dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  cw = r.width; ch = r.height;
  canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
  drawWave();
}
new ResizeObserver(sizeCanvas).observe($('#waveWrap'));

function drawWave() {
  if (!cw) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cw, ch);
  const t = curTrack();
  const D = dur();
  const p = peaks;
  $('#tCur').textContent = fmt(audio.currentTime || 0);
  $('#tDur').textContent = fmt(D);
  if (!p || !t || !t.beatId) return;
  const x = (sec) => (D ? (sec / D) * cw : 0);
  const L = t.loop;
  // loop region
  if (L.a != null && L.b != null) {
    ctx.fillStyle = L.on ? 'rgba(182,255,59,.13)' : 'rgba(255,255,255,.05)';
    ctx.fillRect(x(L.a), 0, x(L.b) - x(L.a), ch);
  }
  const bw = 2, gap = 1.2, n = Math.floor(cw / (bw + gap));
  const mid = (ch - 12) / 2 + 1;
  const playX = x(audio.currentTime || 0);
  const grad = ctx.createLinearGradient(0, 0, cw, 0);
  grad.addColorStop(0, '#7B3BFF'); grad.addColorStop(.55, '#A66BFF'); grad.addColorStop(1, '#B6FF3B');
  for (let i = 0; i < n; i++) {
    const s0 = Math.floor((i / n) * p.length), s1 = Math.max(s0 + 1, Math.floor(((i + 1) / n) * p.length));
    let v = 0; for (let j = s0; j < s1; j++) v = Math.max(v, p[j] || 0);
    const h = Math.max(1.5, (v / 100) * (mid - 2));
    const xx = i * (bw + gap);
    ctx.fillStyle = xx < playX ? grad : 'rgba(255,255,255,.22)';
    ctx.fillRect(xx, mid - h, bw, h * 2);
  }
  // markers
  const marker = (sec, label, col) => {
    const xx = x(sec);
    ctx.fillStyle = col; ctx.fillRect(xx - 1, 0, 2, ch);
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(xx - 8, 2, 16, 15, 4) : ctx.rect(xx - 8, 2, 16, 15); ctx.fill();
    ctx.fillStyle = '#07070A'; ctx.font = '700 10px JetBrains Mono, monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, xx, 10);
  };
  if (L.a != null) marker(L.a, 'A', L.on ? '#B6FF3B' : '#D7D7E2');
  if (L.b != null) marker(L.b, 'B', L.on ? '#B6FF3B' : '#D7D7E2');
  // playhead
  ctx.fillStyle = '#fff'; ctx.shadowColor = '#A66BFF'; ctx.shadowBlur = 10;
  ctx.fillRect(playX - 1, 0, 2, ch); ctx.shadowBlur = 0;
}

(() => { // pointer: seek / drag A-B markers
  let drag = null;
  const tAt = (e) => { const r = canvas.getBoundingClientRect(); return clamp((e.clientX - r.left) / r.width, 0, 1) * dur(); };
  canvas.addEventListener('pointerdown', (e) => {
    const t = curTrack(); if (!t || !hasBeat() || !dur()) return;
    canvas.setPointerCapture(e.pointerId);
    const r = canvas.getBoundingClientRect(), px = e.clientX - r.left;
    const near = (sec) => sec != null && Math.abs((sec / dur()) * r.width - px) < 16;
    if (near(t.loop.b)) drag = 'b'; else if (near(t.loop.a)) drag = 'a'; else drag = 'seek';
    move(e);
  });
  const move = (e) => {
    if (!drag) return;
    const t = curTrack(), sec = tAt(e);
    if (drag === 'seek') audio.currentTime = sec;
    else if (drag === 'a') t.loop.a = Math.min(sec, (t.loop.b ?? dur()) - 0.1);
    else t.loop.b = Math.max(sec, (t.loop.a ?? 0) + 0.1);
    drawWave();
  };
  canvas.addEventListener('pointermove', move);
  const up = () => { if (drag && drag !== 'seek') { touch(curTrack()); renderLoopButtons(); } drag = null; };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
})();

// ---- Main animation tick (loop enforcement + waveform + booth scroll) ----
let ticking = false, lastTs = 0;
function startTick() { if (!ticking) { ticking = true; lastTs = performance.now(); requestAnimationFrame(tick); } }
function tick(ts) {
  const dt = Math.min(0.1, (ts - lastTs) / 1000); lastTs = ts;
  const L = curLoop();
  if (L && !audio.paused && audio.currentTime >= L.b) audio.currentTime = L.a;
  if (!audio.paused) drawWave();
  boothTick(dt);
  if (!audio.paused || boothManual || recState) requestAnimationFrame(tick); else ticking = false;
}

// player height -> CSS var for sticky editor tools
if (!matchMedia('(max-width:1023px)').matches) new ResizeObserver(() => document.documentElement.style.setProperty('--player-h', $('#player').offsetHeight + 'px')).observe($('#player'));

/* =========================================================
   Test beat generator (so the player can be tried instantly)
   ========================================================= */
$('#demoBeatBtn').onclick = async () => {
  const t = curTrack(); if (!t) return toast('Сначала выбери трек');
  toast('Генерирую бит…');
  try {
    const bpm = t.bpm || 140;
    const blob = await synthBeat(bpm);
    if (!t.bpm) t.bpm = bpm;
    await attachBeat(blob, `A5000 test beat ${bpm}bpm.wav`);
    renderEditor();
  } catch (e) { console.error(e); toast('Браузер не поддерживает генерацию звука', 'err'); }
};

async function synthBeat(bpm) {
  const sr = 44100, bars = 8, beat = 60 / bpm, len = bars * 4 * beat + 0.5;
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const ac = new OAC(2, Math.ceil(sr * len), sr);
  const master = ac.createGain(); master.gain.value = 0.8; master.connect(ac.destination);
  const noiseBuf = ac.createBuffer(1, sr, sr); const nd = noiseBuf.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  const kick = (t) => { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12); g.gain.setValueAtTime(1, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.35); o.connect(g).connect(master); o.start(t); o.stop(t + 0.4); };
  const b808 = (t, f, d) => { const o = ac.createOscillator(), g = ac.createGain(), sh = ac.createWaveShaper(); const c = new Float32Array(256); for (let i = 0; i < 256; i++) { const x = i / 128 - 1; c[i] = Math.tanh(x * 2.2); } sh.curve = c; o.type = 'sine'; o.frequency.setValueAtTime(f * 1.6, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.06); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.7, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + d); o.connect(sh).connect(g).connect(master); o.start(t); o.stop(t + d + 0.05); };
  const noise = (t, d, type, freq, vol) => { const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noiseBuf; f.type = type; f.frequency.value = freq; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + d); s.connect(f).connect(g).connect(master); s.start(t); s.stop(t + d + 0.02); };
  const pad = (t, freqs, d) => { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900; const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.06, t + 0.4); g.gain.linearRampToValueAtTime(0.0001, t + d); f.connect(g).connect(master); for (const fr of freqs) for (const det of [-7, 7]) { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = fr; o.detune.value = det; o.connect(f); o.start(t); o.stop(t + d + 0.05); } };
  const chords = [[185, 220, 277], [147, 185, 220], [165, 196, 247], [139, 165, 208]]; // F#m, D, Em-ish, C#m-ish
  const roots = [46.25, 36.7, 41.2, 34.65];
  for (let bar = 0; bar < bars; bar++) {
    const t0 = bar * 4 * beat, ci = Math.floor(bar / 2) % 4;
    if (bar % 2 === 0) pad(t0, chords[ci], 8 * beat);
    [0, 1.5, 2.75].forEach((p) => kick(t0 + p * beat));
    b808(t0, roots[ci], 1.4 * beat); b808(t0 + 1.5 * beat, roots[ci], beat); b808(t0 + 2.75 * beat, roots[ci] * (bar % 2 ? 1.5 : 1), 1.2 * beat);
    [1, 3].forEach((p) => { noise(t0 + p * beat, 0.18, 'bandpass', 1800, 0.9); noise(t0 + p * beat, 0.05, 'highpass', 5000, 0.4); });
    for (let h = 0; h < 8; h++) noise(t0 + h * beat / 2, 0.04, 'highpass', 8000, h % 2 ? 0.18 : 0.3);
    if (bar % 2 === 1) for (let r = 0; r < 6; r++) noise(t0 + 3.5 * beat + r * beat / 12, 0.03, 'highpass', 8000, 0.22);
  }
  const buf = await ac.startRendering();
  return encodeWAV(buf);
}
function encodeWAV(buf) {
  const ch = buf.numberOfChannels, sr = buf.sampleRate, n = buf.length;
  const ab = new ArrayBuffer(44 + n * ch * 2), v = new DataView(ab);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n * ch * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true);
  v.setUint16(22, ch, true); v.setUint32(24, sr, true); v.setUint32(28, sr * ch * 2, true); v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true);
  w(36, 'data'); v.setUint32(40, n * ch * 2, true);
  const chans = [...Array(ch)].map((_, i) => buf.getChannelData(i));
  let o = 44;
  for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) { const s = clamp(chans[c][i], -1, 1); v.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true); o += 2; }
  return new Blob([ab], { type: 'audio/wav' });
}

/* =========================================================
   Voice demo recorder
   ========================================================= */
let recState = null; // {rec, stream, chunks, start, beatOffset, analyser, ac}
const memoAudio = new Audio();
let memoPlaying = null; // {id, withBeat}

function renderMemos() {
  const el = $('#sideMemos');
  const t = curTrack();
  if (!t) { el.innerHTML = '<div class="empty"><b>Трек не выбран</b>Демки привязываются к треку.</div>'; return; }
  const recording = !!recState;
  el.innerHTML = `
    <div class="sec-head" style="margin-top:0"><h2 class="h-display" style="font-size:20px">Демки</h2><span class="h-sec">${esc(t.title || 'Без названия')}</span></div>
    <div class="rec-card glass rim">
      <button class="rec-btn ${recording ? 'on' : ''}" id="recBtn" aria-label="${recording ? 'Остановить запись' : 'Начать запись'}"><i></i></button>
      <div class="rec-time" id="recTime">${recording ? '' : '0:00.0'}</div>
      <div class="rec-meter"><i id="recMeter"></i></div>
      <div class="rec-opts">
        <label class="switch"><input type="checkbox" id="recBeat" ${state.settings.recWithBeat ? 'checked' : ''}>Играть бит при записи</label>
        <label class="switch"><input type="checkbox" id="recCount" ${state.settings.countIn !== false ? 'checked' : ''}>Отсчёт 3-2-1</label>
      </div>
      <p class="bank-hint" style="margin:10px 0 0">Надень наушники, чтобы бит не попал в микрофон. Если стоит луп A–B, запись начнётся с точки A.</p>
    </div>
    ${t.memos.length ? t.memos.map((m) => `
      <div class="memo card">
        <button class="m-play ${memoPlaying && memoPlaying.id === m.id ? 'on' : ''}" data-mplay="${m.id}" aria-label="Слушать">${memoPlaying && memoPlaying.id === m.id ? ICON.pause : ICON.play}</button>
        <div class="m-main">
          <input class="m-name" value="${esc(m.name)}" data-mname="${m.id}" aria-label="Название демки">
          <div class="m-meta mono">${fmt(m.duration || 0, false)} · ${new Date(m.createdAt).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}${m.beatOffset != null ? ' · с бита ' + fmt(m.beatOffset, false) : ''}</div>
        </div>
        <div class="m-act">
          ${m.beatOffset != null && t.beatId ? `<button class="withbeat ${memoPlaying && memoPlaying.id === m.id && memoPlaying.withBeat ? 'on' : ''}" data-mbeat="${m.id}" title="Слушать вместе с битом">+БИТ</button>` : ''}
          <button data-mdl="${m.id}" aria-label="Скачать">${ICON.dl}</button>
          <button data-mdel="${m.id}" aria-label="Удалить">${ICON.trash}</button>
        </div>
      </div>`).join('') : '<div class="empty"><b>Нет демок</b>Нажми красную кнопку и зачитай набросок прямо на бит.</div>'}`;
  $('#recBtn', el).onclick = () => (recState ? stopRecording() : startRecording());
  $('#recBeat', el).onchange = (e) => { state.settings.recWithBeat = e.target.checked; save(false, { local: true }); };
  $('#recCount', el).onchange = (e) => { state.settings.countIn = e.target.checked; save(false, { local: true }); };
  $$('[data-mplay]', el).forEach((b) => b.onclick = () => playMemo(b.dataset.mplay, false));
  $$('[data-mbeat]', el).forEach((b) => b.onclick = () => playMemo(b.dataset.mbeat, true));
  $$('[data-mname]', el).forEach((i) => i.oninput = () => { const m = t.memos.find((x) => x.id === i.dataset.mname); if (m) { m.name = i.value; save(); } });
  $$('[data-mdl]', el).forEach((b) => b.onclick = async () => {
    const m = t.memos.find((x) => x.id === b.dataset.mdl); const rec = m && (await getMedia(m.mediaId));
    if (!rec) return toast('Файл не найден', 'err');
    const ext = (rec.type || '').includes('mp4') ? 'm4a' : (rec.type || '').includes('ogg') ? 'ogg' : 'webm';
    download(rec.blob, `${(t.title || 'track').replace(/[^\p{L}\p{N} _-]/gu, '')} - ${m.name}.${ext}`);
  });
  $$('[data-mdel]', el).forEach((b) => b.onclick = async () => {
    const m = t.memos.find((x) => x.id === b.dataset.mdel); if (!m) return;
    if (!(await confirmDialog('Удалить демку?', `«${m.name}» будет удалена.`))) return;
    if (memoPlaying && memoPlaying.id === m.id) stopMemo();
    await S.deleteMedia(m.mediaId);
    t.memos = t.memos.filter((x) => x !== m); touch(t); renderMemos(); renderReleases();
  });
}

function pickMime() {
  const c = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg;codecs=opus'];
  if (!window.MediaRecorder) return null;
  for (const m of c) { try { if (MediaRecorder.isTypeSupported(m)) return m; } catch (e) {} }
  return '';
}

async function startRecording() {
  const t = curTrack(); if (!t) return;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) { toast('Запись не поддерживается этим браузером', 'err'); return; }
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  } catch (e) { toast('Нет доступа к микрофону — разреши его в настройках браузера', 'err'); return; }
  stopMemo();
  const mime = pickMime();
  const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
  const chunks = [];
  rec.ondataavailable = (e) => e.data && e.data.size && chunks.push(e.data);
  let ac = null, analyser = null;
  try {
    const AC = window.AudioContext || window.webkitAudioContext; ac = new AC();
    analyser = ac.createAnalyser(); analyser.fftSize = 512;
    ac.createMediaStreamSource(stream).connect(analyser);
  } catch (e) {}
  if (state.settings.countIn !== false) {
    const ok = await countIn(t);
    if (!ok) { stream.getTracks().forEach((x) => x.stop()); try { ac && ac.close(); } catch (e) {} return; }
  }
  let beatOffset = null;
  if (state.settings.recWithBeat && hasBeat()) {
    const L = curLoop();
    if (L) audio.currentTime = L.a;
    beatOffset = audio.currentTime;
    audio.play().catch(() => {});
  }
  recState = { rec, stream, chunks, start: performance.now(), beatOffset, ac, analyser, trackId: t.id, cancel: false };
  rec.onstop = () => finishRecording();
  rec.start(250);
  startTick(); recLoop();
  renderMemos();
  toast('Идёт запись', 'ok');
}

/** Visual + haptic 3-2-1 in the track tempo. Resolves false if cancelled by tap. */
function countIn(t) {
  return new Promise((resolve) => {
    const beat = Math.min(1000, Math.max(350, t.bpm ? 60000 / t.bpm : 700));
    const ov = document.createElement('div');
    ov.className = 'count-in'; ov.innerHTML = '<b></b><span>Тапни, чтобы отменить</span>';
    document.body.appendChild(ov);
    let n = 3, done = false;
    const end = (ok) => { if (done) return; done = true; clearInterval(iv); ov.classList.add('out'); setTimeout(() => ov.remove(), 220); resolve(ok); };
    const show = () => { const b = ov.querySelector('b'); b.textContent = n; b.style.animation = 'none'; void b.offsetWidth; b.style.animation = ''; haptic(n === 1 ? 30 : 12); };
    ov.onclick = () => end(false);
    show();
    const iv = setInterval(() => { n--; if (n <= 0) end(true); else show(); }, beat);
  });
}

function recLoop() {
  if (!recState) return;
  const el = $('#recTime'); if (el) el.textContent = fmt((performance.now() - recState.start) / 1000);
  if (recState.analyser) {
    const d = new Uint8Array(recState.analyser.fftSize); recState.analyser.getByteTimeDomainData(d);
    let m = 0; for (const v of d) m = Math.max(m, Math.abs(v - 128));
    const mt = $('#recMeter'); if (mt) mt.style.width = Math.min(100, (m / 128) * 160) + '%';
  }
  requestAnimationFrame(recLoop);
}

function stopRecording(cancel = false) {
  if (!recState) return;
  recState.cancel = cancel;
  try { recState.rec.state !== 'inactive' && recState.rec.stop(); } catch (e) { finishRecording(); }
}

async function finishRecording() {
  const r = recState; if (!r) return;
  recState = null;
  r.stream.getTracks().forEach((x) => x.stop());
  try { r.ac && r.ac.close(); } catch (e) {}
  if (r.beatOffset != null) audio.pause();
  const t = state.tracks.find((x) => x.id === r.trackId);
  if (!r.cancel && t && r.chunks.length) {
    const blob = new Blob(r.chunks, { type: r.rec.mimeType || 'audio/webm' });
    const id = uid('memo');
    await S.putMedia(id, { blob, name: 'demo', type: blob.type });
    const n = t.memos.length + 1;
    t.memos.unshift({ id: uid('m'), name: `Демка ${n}`, createdAt: Date.now(), duration: (performance.now() - r.start) / 1000, mediaId: id, beatOffset: r.beatOffset });
    if (t.status === 'idea' || t.status === 'lyrics') t.status = 'demo';
    touch(t);
    toast('Демка сохранена в трек', 'ok');
  }
  renderMemos(); renderReleases(); renderEditor();
}

async function playMemo(memoId, withBeat) {
  const t = curTrack(); const m = t && t.memos.find((x) => x.id === memoId);
  if (!m) return;
  if (memoPlaying && memoPlaying.id === memoId && memoPlaying.withBeat === withBeat) { stopMemo(); return; }
  stopMemo();
  const rec = await getMedia(m.mediaId);
  if (!rec) return toast('Файл демки не найден на этом устройстве', 'err');
  memoAudio.src = URL.createObjectURL(rec.blob);
  memoPlaying = { id: memoId, withBeat };
  if (withBeat && hasBeat() && m.beatOffset != null) {
    audio.currentTime = m.beatOffset;
    // keep original timing: play beat at normal speed while auditioning
    audio.playbackRate = 1;
    audio.play().catch(() => {});
  }
  memoAudio.play().catch(() => toast('Не удалось воспроизвести', 'err'));
  memoAudio.onended = stopMemo;
  renderMemos();
}
function stopMemo() {
  if (!memoPlaying) return;
  const wasBeat = memoPlaying.withBeat;
  memoPlaying = null;
  memoAudio.pause();
  if (memoAudio.src) { URL.revokeObjectURL(memoAudio.src); memoAudio.removeAttribute('src'); }
  if (wasBeat) { audio.pause(); audio.playbackRate = state.settings.rate; }
  renderMemos();
}

/* =========================================================
   Booth mode (teleprompter)
   ========================================================= */
const booth = $('#booth'), bScroll = $('#boothScroll');
let boothOpen = false, boothManual = false, boothPos = 0, boothPlayAt = 0, wakeLock = null, idleTimer = null, ownScroll = false;

function renderBoothText() {
  const t = curTrack();
  const lines = (t ? t.lyrics : '').split('\n');
  $('#boothTitle').textContent = t ? `${(albumOf(t) || {}).title || ''} · ${t.title || 'Без названия'}${t.bpm ? ' · ' + t.bpm + ' BPM' : ''}` : '';
  $('#boothText').innerHTML = lines.map((l) => {
    const tag = parseTag(l);
    if (tag) return `<div class="bt ${tag.cls}">${esc(tag.name)}</div>`;
    if (!l.trim()) return '<div class="bl empty-l"></div>';
    return `<div class="bl">${markAdlibs(esc(l))}</div>`;
  }).join('') || '<div class="bl">Текст пуст</div>';
  booth.style.setProperty('--bf', state.settings.boothFont + 'px');
}

async function openBooth() {
  if (!curTrack()) { toast('Сначала выбери трек'); return; }
  closeSheet();
  boothOpen = true; booth.hidden = false; document.body.style.overflow = 'hidden';
  renderBoothText();
  $('#bSpeed').value = state.settings.boothSpeed; $('#bSpeedOut').textContent = state.settings.boothSpeed;
  $('#bDelay').value = state.settings.boothDelay; $('#bDelayOut').textContent = state.settings.boothDelay;
  boothPos = 0; bScroll.scrollTop = 0;
  try { if (booth.requestFullscreen && !document.fullscreenElement) await booth.requestFullscreen({ navigationUI: 'hide' }); } catch (e) {}
  try { if ('wakeLock' in navigator) wakeLock = await navigator.wakeLock.request('screen'); } catch (e) {}
  bumpIdle(); setPlayIcon();
}
function closeBooth() {
  boothOpen = false; boothManual = false; booth.hidden = true; document.body.style.overflow = '';
  try { if (document.fullscreenElement) document.exitFullscreen(); } catch (e) {}
  try { wakeLock && wakeLock.release(); } catch (e) {} wakeLock = null;
  setPlayIcon();
}
function boothOnPlay() { if (boothOpen) { boothPlayAt = performance.now(); boothPos = bScroll.scrollTop; } }
function boothTick(dt) {
  if (!boothOpen) return;
  $('#boothTime').textContent = hasBeat() ? fmt(audio.currentTime, false) : '—:—';
  const running = hasBeat() ? !audio.paused : boothManual;
  if (!running) return;
  if ((performance.now() - boothPlayAt) / 1000 < state.settings.boothDelay) return;
  boothPos += state.settings.boothSpeed * dt;
  ownScroll = true; bScroll.scrollTop = boothPos;
}
bScroll.addEventListener('scroll', () => { if (ownScroll) { ownScroll = false; return; } boothPos = bScroll.scrollTop; }, { passive: true });
function bumpIdle() {
  booth.classList.remove('idle'); clearTimeout(idleTimer);
  idleTimer = setTimeout(() => { if (boothOpen && (!audio.paused || boothManual)) booth.classList.add('idle'); }, 3500);
}
booth.addEventListener('pointerdown', bumpIdle);
$('#boothExit').onclick = closeBooth;
$('#bPlay').onclick = () => {
  if (hasBeat()) togglePlay();
  else { boothManual = !boothManual; if (boothManual) { boothOnPlay(); startTick(); } setPlayIcon(); }
  bumpIdle();
};
$('#bBack').onclick = () => { seekBy(-5); boothPos = Math.max(0, boothPos - state.settings.boothSpeed * 5); bScroll.scrollTop = boothPos; };
$('#bFwd').onclick = () => { seekBy(5); boothPos += state.settings.boothSpeed * 5; bScroll.scrollTop = boothPos; };
$('#bTop').onclick = () => { boothPos = 0; bScroll.scrollTop = 0; const L = curLoop(); if (hasBeat()) audio.currentTime = L ? L.a : 0; };
$('#bSpeed').oninput = (e) => { state.settings.boothSpeed = +e.target.value; $('#bSpeedOut').textContent = e.target.value; save(false, { local: true }); };
$('#bDelay').oninput = (e) => { state.settings.boothDelay = +e.target.value; $('#bDelayOut').textContent = e.target.value; save(false, { local: true }); };
const setBoothFont = (d) => { state.settings.boothFont = clamp(state.settings.boothFont + d, 20, 72); booth.style.setProperty('--bf', state.settings.boothFont + 'px'); save(false, { local: true }); };
$('#bFontUp').onclick = () => setBoothFont(4);
$('#bFontDown').onclick = () => setBoothFont(-4);
$('#bBpm').onclick = () => {
  const t = curTrack();
  if (!t || !t.bpm) return toast('Укажи BPM трека', 'err');
  const line = $('#boothText .bl:not(.empty-l)');
  const lh = line ? line.getBoundingClientRect().height + parseFloat(getComputedStyle(line).marginBottom) : state.settings.boothFont * 1.54;
  const barSec = 240 / (t.bpm * state.settings.rate);
  const sp = Math.round(clamp(lh / barSec, 0, 160));
  state.settings.boothSpeed = sp; $('#bSpeed').value = sp; $('#bSpeedOut').textContent = sp; save(false, { local: true });
  toast(`Скролл: 1 строка = 1 такт (${sp} px/с)`, 'ok');
};

/* =========================================================
   Search palette
   ========================================================= */
const palScrim = $('#paletteScrim'), palInput = $('#palInput'), palList = $('#palList');
let palSel = 0, palItems = [];
function openPalette() { palScrim.hidden = false; palInput.value = ''; renderPalette(); setTimeout(() => palInput.focus(), 30); }
function closePalette() { palScrim.hidden = true; }
function renderPalette() {
  const q = palInput.value.trim().toLowerCase();
  const res = [];
  for (const t of state.tracks) {
    const a = albumOf(t);
    const title = (t.title || 'Без названия');
    let score = 0, snippet = '';
    if (!q) score = 1;
    else {
      if (title.toLowerCase().includes(q)) score += 10;
      if (a && a.title.toLowerCase().includes(q)) score += 4;
      if ((t.key || '').toLowerCase() === q || String(t.bpm || '') === q) score += 6;
      const line = t.lyrics.split('\n').find((l) => l.toLowerCase().includes(q));
      if (line) { score += 2; const i = line.toLowerCase().indexOf(q); snippet = esc(line.slice(0, i)) + '<mark>' + esc(line.slice(i, i + q.length)) + '</mark>' + esc(line.slice(i + q.length)); }
    }
    if (score) res.push({ t, a, score, snippet });
  }
  res.sort((x, y) => y.score - x.score || (y.t.updatedAt || 0) - (x.t.updatedAt || 0));
  palItems = res.slice(0, 40);
  palSel = 0;
  palList.innerHTML = palItems.length ? palItems.map((r, i) => `
    <button class="pal-item ${i === 0 ? 'sel' : ''}" data-pi="${i}">
      ${coverHTML(r.a, 'mini')}
      <span class="pi-main"><span class="pi-title" style="display:block">${esc(r.t.title || 'Без названия')}</span>
      <span class="pi-sub" style="display:block">${r.snippet || `${esc(r.a ? r.a.title : '—')} · <span class="mono">${r.t.bpm || '—'} BPM · ${r.t.key || '—'}</span>`}</span></span>
      <span class="status st-${r.t.status}">${statusLabel(r.t.status)}</span>
    </button>`).join('') : '<div class="pal-empty">Ничего не нашлось</div>';
  $$('[data-pi]', palList).forEach((b) => b.onclick = () => choosePal(+b.dataset.pi));
}
function choosePal(i) {
  const r = palItems[i]; if (!r) return;
  closePalette(); selectTrack(r.t.id);
  if (!isDesktop()) setTab('editor');
}
palInput.addEventListener('input', renderPalette);
palInput.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    palSel = clamp(palSel + (e.key === 'ArrowDown' ? 1 : -1), 0, palItems.length - 1);
    $$('.pal-item', palList).forEach((b, i) => b.classList.toggle('sel', i === palSel));
    const s = $('.pal-item.sel', palList); s && s.scrollIntoView({ block: 'nearest' });
  } else if (e.key === 'Enter') { e.preventDefault(); choosePal(palSel); }
  else if (e.key === 'Escape') closePalette();
});
palScrim.addEventListener('pointerdown', (e) => { if (e.target === palScrim) closePalette(); });
$('#searchBtn').onclick = openPalette;

/* =========================================================
   Backup / import / Supabase / install
   ========================================================= */
let installEvt = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; });

function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 1500);
}

async function collectMedia() {
  const ids = new Set();
  for (const t of state.tracks) { if (t.beatId) ids.add(t.beatId); for (const m of t.memos) ids.add(m.mediaId); }
  const out = [];
  for (const id of ids) { const r = await getMedia(id); if (r) out.push({ id, ...r }); }
  return out;
}

async function exportBackup(withMedia) {
  toast('Готовлю бэкап…');
  const payload = { app: 'A5000 Studio', label: 'Null Null Null Music', format: 1, exportedAt: new Date().toISOString(), state, media: {} };
  if (withMedia) {
    for (const m of await collectMedia()) payload.media[m.id] = { name: m.name, type: m.type, data: await S.blobToDataURL(m.blob) };
  }
  const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
  const d = new Date().toISOString().slice(0, 10);
  download(blob, `a5000-studio-backup-${d}${withMedia ? '-full' : ''}.json`);
  toast(`Бэкап готов · ${(blob.size / 1048576).toFixed(2)} МБ`, 'ok');
}

async function importBackup(file) {
  let data;
  try { data = JSON.parse(await file.text()); } catch (e) { return toast('Это не JSON-бэкап', 'err'); }
  const st = data && (data.state || data);
  if (!st || !Array.isArray(st.albums) || !Array.isArray(st.tracks)) return toast('В файле нет данных A5000 Studio', 'err');
  const ok = await confirmDialog('Импортировать бэкап?', `Текущие данные на этом устройстве будут заменены: ${st.albums.length} релизов, ${st.tracks.length} треков.`, 'Заменить');
  if (!ok) return;
  if (data.media) for (const [id, m] of Object.entries(data.media)) {
    try { await S.putMedia(id, { name: m.name, type: m.type, blob: await S.dataURLToBlob(m.data) }); } catch (e) {}
  }
  const keepCloud = { supabaseUrl: state.settings.supabaseUrl, supabaseKey: state.settings.supabaseKey, sync: state.settings.sync, syncedMedia: state.settings.syncedMedia };
  state = normalize(st); Object.assign(state.settings, keepCloud); ui.openAlbumId = state.settings.currentAlbumId;
  save(true); await loadBeat(); renderAll(); setRate(state.settings.rate);
  toast('Бэкап загружен', 'ok');
}

async function backupModal() {
  const est = await S.estimateUsage();
  const mediaCount = (await collectMediaIds()).length;
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  openModal(`
    <h3>Бэкап и синхронизация</h3>
    <div class="kv">
      <span>Релизов / треков</span><b>${state.albums.length} / ${state.tracks.length}</b>
      <span>Аудиофайлов (биты + демки)</span><b>${mediaCount}</b>
      <span>Автосохранение проекта</span><b>${S.persistence.local ? 'localStorage ✓' : 'только в памяти'}</b>
      <span>Хранилище аудио</span><b>${S.persistence.media ? 'IndexedDB ✓' : 'только в памяти'}</b>
      ${est ? `<span>Занято на устройстве</span><b>${(est.usage / 1048576).toFixed(1)} МБ</b>` : ''}
    </div>
    ${!S.persistence.local && !OWN ? '<p style="color:#FFB547;margin-top:10px">Этот браузер блокирует сохранение (приватный режим или встроенное окно). Открой приложение отдельно или делай экспорт.</p>' : ''}
    <h4>Перенос между телефоном и ПК</h4>
    <p>Экспортируй JSON на одном устройстве и импортируй на другом. Полный бэкап включает биты и демки (файл больше).</p>
    <div class="modal-acts" style="justify-content:flex-start;margin-top:0">
      <button class="btn primary" id="bkExp">${ICON.dl}Экспорт JSON</button>
      <button class="btn" id="bkExpFull">Полный (с аудио)</button>
      <label class="btn">Импорт<input type="file" accept="application/json,.json" id="bkImp" hidden></label>
    </div>
    <h4>${OWN ? 'Облако A5000' : 'Облако Supabase'}</h4>
    <p>Автосинхронизация текстов, битов и демок между телефоном и ПК.</p>
    <div class="modal-acts" style="justify-content:flex-start;margin-top:0"><button class="btn violet" id="bkCloud">${cloudLabel()}</button></div>
    <h4>Приложение</h4>
    ${standalone ? '<p>Установлено на главный экран ✓</p>' : isIOS ? '<p>iPhone: нажми «Поделиться» в Safari → «На экран „Домой“».</p>' : installEvt ? '<div class="modal-acts" style="justify-content:flex-start;margin-top:0"><button class="btn violet" id="installBtn">Установить на устройство</button></div>' : '<p>Android/Chrome: меню ⋮ → «Установить приложение». На ПК — значок установки в адресной строке.</p>'}
    <div class="modal-acts">
      <button class="btn danger grow" id="bkReset">Сбросить всё</button>
      <button class="btn" data-x>Готово</button>
    </div>`, (m) => {
    m.querySelector('[data-x]').onclick = closeModal;
    $('#bkExp', m).onclick = () => exportBackup(false);
    $('#bkExpFull', m).onclick = () => exportBackup(true);
    $('#bkImp', m).onchange = (e) => { const f = e.target.files[0]; if (f) { closeModal(); importBackup(f); } };
    $('#bkCloud', m).onclick = () => { closeModal(); cloudModal(); };
    const ib = $('#installBtn', m);
    ib && (ib.onclick = async () => { installEvt.prompt(); await installEvt.userChoice; installEvt = null; closeModal(); });
    $('#bkReset', m).onclick = async () => {
      if (!(await confirmDialog('Сбросить всё?', 'Все релизы, тексты, биты и демки на этом устройстве будут удалены. Сначала сделай экспорт.', 'Сбросить'))) return;
      for (const id of await collectMediaIds()) await S.deleteMedia(id);
      S.clearState(); state = normalize(seed()); ui.openAlbumId = state.settings.currentAlbumId;
      save(true); await loadBeat(); renderAll();
    };
  });
}
async function collectMediaIds() {
  const ids = [];
  for (const t of state.tracks) { if (t.beatId) ids.push(t.beatId); for (const m of t.memos) ids.push(m.mediaId); }
  return ids;
}
$('#backupBtn').onclick = backupModal;

/* =========================================================
   Cloud sync (Supabase) — automatic, last-write-wins with conflict prompt
   ========================================================= */
function syncMeta() {
  if (!state.settings.sync) state.settings.sync = { auto: true, lastRemoteAt: null, dirty: false };
  return state.settings.sync;
}
function markDirty() {
  cloud.editSeq++;
  const m = syncMeta();
  m.dirty = true;
  scheduleSync();
}
function scheduleSync(delay = 4000) {
  if (!cloud.user || !syncMeta().auto) { setCloud(cloud.user ? 'pending' : cloud.status); return; }
  setCloud('pending');
  clearTimeout(cloud.timer);
  cloud.timer = setTimeout(() => syncNow(), delay);
}
function setCloud(status, msg = '') {
  cloud.status = status; cloud.msg = msg;
  const b = $('#cloudBtn'); if (!b) return;
  b.dataset.state = status;
  const t = { off: 'Облако не подключено', ok: 'Синхронизировано', pending: 'Есть несохранённые в облако изменения', syncing: 'Синхронизация…', error: 'Ошибка синхронизации: ' + msg, offline: 'Нет сети' }[status] || '';
  b.title = t; b.setAttribute('aria-label', t);
  const el = $('#cloudStatus'); if (el) { el.textContent = cloudStatusText(); el.style.color = status === 'error' ? '#FF5468' : ''; }
}
function cloudStatusText() {
  const m = syncMeta();
  const when = m.lastRemoteAt ? new Date(m.lastRemoteAt).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '—';
  switch (cloud.status) {
    case 'syncing': return cloud.msg || 'Синхронизация…';
    case 'error': return 'Ошибка: ' + cloud.msg;
    case 'pending': return m.auto ? 'Изменения отправятся через пару секунд…' : 'Есть изменения — нажми «Синхронизировать»';
    case 'ok': return `Синхронизировано · ${when}`;
    case 'offline': return 'Нет сети — синхронизирую, когда появится';
    default: return cloud.user ? `Последняя синхронизация: ${when}` : 'Не подключено';
  }
}
function cloudLabel() { return cloud.user ? `Облако · ${esc(cloud.user.email || '')}` : 'Подключить облако'; }

function mediaIdsOf(st) {
  const ids = new Set();
  for (const t of st.tracks) { if (t.beatId) ids.add(t.beatId); for (const m of t.memos || []) if (m.mediaId) ids.add(m.mediaId); }
  return ids;
}
function cloudSnapshot() {
  const c = JSON.parse(JSON.stringify(state));
  for (const k of LOCAL_KEYS) delete c.settings[k];
  return c;
}

async function pushAll() {
  const seq = cloud.editSeq;
  const ids = mediaIdsOf(state);
  const synced = new Set(state.settings.syncedMedia || []);
  const todo = [...ids].filter((id) => !synced.has(id) && !cloud.skipped.has(id));
  let i = 0;
  for (const id of todo) {
    i++;
    const rec = await S.getMedia(id);
    if (!rec) continue;
    if (rec.blob.size > 50 * 1024 * 1024) { cloud.skipped.add(id); toast(`«${rec.name}» больше 50 МБ — не влезает в бесплатный Supabase, сожми в MP3`, 'err'); continue; }
    setCloud('syncing', `Загружаю аудио ${i}/${todo.length}…`);
    await SB.uploadMedia(id, rec.blob, rec.type);
    synced.add(id);
    state.settings.syncedMedia = [...synced]; S.saveState(state);
  }
  // remove files that are no longer used by any track (keeps the 1 GB quota clean)
  const orphans = [...synced].filter((id) => !ids.has(id));
  if (orphans.length) { try { await SB.removeMedia(orphans); orphans.forEach((id) => synced.delete(id)); } catch (e) { console.warn(e); } }
  state.settings.syncedMedia = [...synced];
  setCloud('syncing', 'Сохраняю тексты…');
  const ts = new Date().toISOString();
  await SB.pushSnapshot(cloudSnapshot(), ts);
  const m = syncMeta();
  m.lastRemoteAt = ts;
  m.dirty = cloud.editSeq !== seq; // edits made during upload stay pending
  S.saveState(state);
}

let fetching = false;
async function fetchAudio(ids) {
  if (fetching) return;
  fetching = true;
  const todo = [];
  for (const id of ids) if (!(await S.getMedia(id))) todo.push(id);
  const current = curTrack()?.beatId;
  todo.sort((a, b) => (b === current) - (a === current));
  let done = 0;
  const worker = async () => {
    for (let id; (id = todo.shift());) {
      try { const b = await SB.downloadMedia(id); if (b) { await S.putMedia(id, { blob: b, name: id, type: b.type }); done++; if (id === curTrack()?.beatId) await loadBeat(); } }
      catch (e) { console.warn('audio', e); }
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  fetching = false;
  if (done) toast(`Аудио скачано: ${done}`, 'ok');
}
async function applyRemote() {
  setCloud('syncing', 'Скачиваю из облака…');
  const row = await SB.pullSnapshot();
  if (!row) return false;
  const st = normalize(row.data);
  const ids = [...mediaIdsOf(st)];
  for (const k of LOCAL_KEYS) if (state.settings[k] !== undefined) st.settings[k] = state.settings[k];
  if (!st.tracks.some((t) => t.id === st.settings.currentTrackId)) st.settings.currentTrackId = st.tracks[0] ? st.tracks[0].id : null;
  const tr = st.tracks.find((t) => t.id === st.settings.currentTrackId);
  if (tr) st.settings.currentAlbumId = tr.albumId;
  st.settings.sync = { ...syncMeta(), lastRemoteAt: row.updated_at, dirty: false };
  st.settings.syncedMedia = ids;
  const before = curTrack();
  const beatBefore = before ? before.beatId : null;
  const focusedEditor = document.activeElement === ta;
  const selBefore = focusedEditor ? { s: ta.selectionStart, e: ta.selectionEnd } : null;
  state.tracks.forEach((t) => keepVersion(t)); // перед заменой из облака
  state = st;
  if (!state.albums.some((a) => a.id === ui.openAlbumId)) ui.openAlbumId = state.settings.currentAlbumId;
  S.saveState(state);
  const after = curTrack();
  if (!after || after.beatId !== beatBefore) await loadBeat();
  renderAll();
  if (!OWN) fetchAudio(ids);
  if (selBefore && ta) { ta.focus({ preventScroll: true }); ta.setSelectionRange(selBefore.s, selBefore.e); }
  return true;
}

function conflictDialog(remoteAt) {
  return new Promise((res) => {
    openModal(`<h3>Конфликт версий</h3>
      <p>В облаке есть изменения с другого устройства (${new Date(remoteAt).toLocaleString('ru-RU')}), а здесь тоже есть несинхронизированные правки.</p>
      <p>Совет: если не уверен — сначала сделай «Экспорт JSON» в меню бэкапа.</p>
      <div class="modal-acts">
        <button class="btn grow" data-later>Решить позже</button>
        <button class="btn" data-pull>Взять из облака</button>
        <button class="btn primary" data-push>Оставить моё</button>
      </div>`, (m) => {
      m.querySelector('[data-later]').onclick = () => { closeModal(); res('later'); };
      m.querySelector('[data-pull]').onclick = () => { closeModal(); res('pull'); };
      m.querySelector('[data-push]').onclick = () => { closeModal(); res('push'); };
    });
  });
}

/** mode: undefined (smart), 'push' (force upload), 'pull' (force download) */
async function syncNow(mode) {
  if (!cloud.user || cloud.busy || (OWN && !ownReady)) return;
  if (!navigator.onLine) { setCloud('offline'); return; }
  clearTimeout(cloud.timer);
  cloud.busy = true;
  setCloud('syncing');
  let next = null;
  try {
    const m = syncMeta();
    const remoteAt = await SB.getRemoteMeta();
    const remoteNewer = !!remoteAt && (!m.lastRemoteAt || new Date(remoteAt) > new Date(m.lastRemoteAt));
    if (mode === 'pull') { if (!(await applyRemote())) toast('В облаке пока пусто'); }
    else if (mode === 'push') await pushAll();
    else if (remoteNewer && !m.dirty) { await applyRemote(); toast('Обновлено с другого устройства', 'ok'); }
    else if (remoteNewer && m.dirty) { cloud.busy = false; next = await conflictDialog(remoteAt); }
    else if (m.dirty || !remoteAt) await pushAll();
    if (!next) setCloud(syncMeta().dirty ? 'pending' : 'ok');
  } catch (e) {
    console.warn('sync', e);
    setCloud('error', e.message || String(e));
  } finally { cloud.busy = false; }
  if (next === 'pull' || next === 'push') await syncNow(next);
  else if (next === 'later') setCloud('pending');
  else if (syncMeta().dirty && cloud.status !== 'error') scheduleSync();
}

async function initCloud({ quiet = false } = {}) {
  if (OWN) return initOwnCloud();
  const { supabaseUrl: url, supabaseKey: key } = state.settings;
  if (!url || !key) { cloud.user = null; setCloud('off'); return false; }
  try {
    await SB.configure(url, key, { persist: S.persistence.local });
    cloud.user = await SB.getUser();
    SB.onAuthChange((u) => { const had = !!cloud.user; cloud.user = u; if (u && !had) syncNow(); setCloud(u ? cloud.status : 'off'); });
    setCloud(cloud.user ? 'ok' : 'off');
    if (cloud.user) syncNow();
    clearInterval(cloud.poll);
    cloud.poll = setInterval(() => { if (!document.hidden && cloud.user && !cloud.busy) syncNow(); }, 45000);
    return true;
  } catch (e) {
    if (!quiet) toast(e.message, 'err');
    setCloud('error', e.message);
    return false;
  }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && cloud.user) syncNow(); else if (document.hidden && cloud.user && syncMeta().dirty) syncNow(); });
window.addEventListener('online', () => cloud.user && syncNow());
window.addEventListener('offline', () => cloud.user && setCloud('offline'));

/* ---------- Own cloud (no registration): personal link / studio code ---------- */
let ownReady = false;
function gate(html) {
  let g = $('#gate');
  if (!g) { g = document.createElement('div'); g.id = 'gate'; g.className = 'gate'; document.body.appendChild(g); }
  if (html === null) { g.remove(); return null; }
  g.innerHTML = `<div class="gate-card glass"><div class="brand-mark">A5000</div><div class="brand-sub">NULL NULL NULL MUSIC · STUDIO</div>${html}</div>`;
  return g;
}
function showLoading(msg = 'Открываю студию…') {
  gate(`<div class="gate-spin"></div><p class="gate-msg mono">${esc(msg)}</p>`);
}
function showLock(err = '') {
  const g = gate(`<p class="gate-msg">Это личная студия. Открой свою персональную ссылку или введи код студии — один раз на каждом устройстве.</p>
    <form id="gateForm" class="gate-form">
      <input id="gateCode" class="mono" autocomplete="one-time-code" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX-XXXX" aria-label="Код студии" maxlength="20">
      <button class="btn primary" type="submit">Войти</button>
    </form>
    <p class="gate-err" id="gateErr">${esc(err)}</p>`);
  const inp = $('#gateCode', g); setTimeout(() => inp.focus(), 50);
  $('#gateForm', g).onsubmit = async (e) => {
    e.preventDefault();
    const code = inp.value.trim(); if (!code) return;
    try { showLoading('Проверяю код…'); await SB.pair(code); await initOwnCloud(); }
    catch (er) { showLock(er.message); }
  };
}
function showRetry(msg) {
  const g = gate(`<p class="gate-msg">${esc(msg)}</p><button class="btn primary" id="gateRetry">Повторить</button>`);
  $('#gateRetry', g).onclick = () => initOwnCloud();
}
async function initOwnCloud() {
  if (!ownReady) showLoading();
  cloud.user = await SB.getUser();
  SB.stripCodeFromUrl();
  if (!cloud.user) { setCloud('off'); showLock(); return false; }
  if (!ownReady) {
    // fresh device memory holds only demo seed → cloud is the source of truth on start
    const m = syncMeta(); m.dirty = false; m.lastRemoteAt = null; cloud.editSeq = 0;
    try {
      showLoading('Загружаю тексты и биты…');
      const remoteAt = await SB.getRemoteMeta();
      if (remoteAt) { await applyRemote(); }
      else { await pushAll(); }
      setCloud('ok');
    } catch (e) { setCloud('error', e.message); showRetry(e.message); return false; }
    ownReady = true;
    SB.onAuthChange((u) => { cloud.user = u; if (!u) { ownReady = false; setCloud('off'); showLock('Устройство отключено'); } });
    clearInterval(cloud.poll);
    cloud.poll = setInterval(() => { if (!document.hidden && cloud.user && !cloud.busy) syncNow(); }, 30000);
  }
  gate(null);
  return true;
}
window.addEventListener('hashchange', () => { if (OWN && SRV.codeFromUrl() && !cloud.user) initOwnCloud(); });
function ownCloudModal() {
  const m = syncMeta();
  openModal(`
    <h3>Облако A5000</h3>
    <p>Тексты, биты и демки хранятся в твоей личной облачной студии и синхронизируются между всеми устройствами сами. Ничего настраивать не нужно.</p>
    <div class="sb-status" id="cloudStatus">${esc(cloudStatusText())}</div>
    <div class="kv" id="sbUsage" style="margin-top:10px"></div>
    <h4>Новое устройство</h4>
    <p>Открой на нём свою персональную ссылку или введи код студии на экране входа.</p>
    <h4>Синхронизация</h4>
    <label class="switch" style="margin-bottom:10px"><input type="checkbox" id="sbAuto" ${m.auto ? 'checked' : ''}>Автоматически (каждое изменение через 4 сек, проверка раз в 30 сек)</label>
    <div class="modal-acts" style="justify-content:flex-start;margin-top:0">
      <button class="btn violet" id="sbNow">Синхронизировать сейчас</button>
      <button class="btn sm" id="sbOut">Отключить это устройство</button>
    </div>
    <div class="modal-acts"><button class="btn" data-x>Готово</button></div>`, (el) => {
    el.querySelector('[data-x]').onclick = closeModal;
    $('#sbAuto', el).onchange = (e) => { syncMeta().auto = e.target.checked; if (e.target.checked && syncMeta().dirty) scheduleSync(500); };
    $('#sbNow', el).onclick = () => syncNow();
    $('#sbOut', el).onclick = async () => {
      if (!(await confirmDialog('Отключить устройство?', 'Данные останутся в облаке. Чтобы вернуться, снова открой персональную ссылку или введи код.', 'Отключить'))) return;
      closeModal(); await SB.signOut();
    };
    SB.listMedia().then((files) => {
      const mb = files.reduce((a, f) => a + f.size, 0) / 1048576;
      const u = $('#sbUsage', el); if (u) u.innerHTML = `<span>Аудио в облаке</span><b>${files.length} файлов · ${mb.toFixed(1)} МБ</b>`;
    }).catch(() => {});
  });
}

async function cloudModal() {
  if (OWN) return ownCloudModal();
  const s = state.settings;
  const m = syncMeta();
  const signed = !!cloud.user;
  openModal(`
    <h3>Облако Supabase</h3>
    <p>Тексты, биты и демки синхронизируются между телефоном и ПК автоматически. Пошаговая инструкция — в файле <span class="mono">SUPABASE.md</span>.</p>

    <h4>Шаг 1 · Ключи проекта</h4>
    <div class="form-row"><label for="sbUrl">Project URL</label><input id="sbUrl" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://abcdxyz.supabase.co" value="${esc(s.supabaseUrl || '')}"></div>
    <div class="form-row"><label for="sbKey">Publishable key (или legacy anon)</label><input id="sbKey" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="sb_publishable_…" value="${esc(s.supabaseKey || '')}"></div>
    <div class="modal-acts" style="justify-content:flex-start;margin-top:0"><button class="btn" id="sbTest">Проверить и сохранить</button></div>

    <h4>Шаг 2 · Аккаунт (один и тот же на всех устройствах)</h4>
    ${signed ? `<div class="kv"><span>Вошёл как</span><b>${esc(cloud.user.email || '')}</b></div>
      <div class="modal-acts" style="justify-content:flex-start;margin-top:10px"><button class="btn sm" id="sbOut">Выйти</button></div>` : `
    <div class="form-row"><label for="sbEmail">E-mail</label><input id="sbEmail" type="email" autocomplete="email" autocapitalize="off" placeholder="you@example.com"></div>
    <div class="form-row"><label for="sbPass">Пароль (мин. 6 символов)</label><input id="sbPass" type="password" autocomplete="current-password" placeholder="••••••••"></div>
    <div class="modal-acts" style="justify-content:flex-start;margin-top:0">
      <button class="btn primary" id="sbIn">Войти</button><button class="btn" id="sbUp">Создать аккаунт</button>
    </div>`}

    <h4>Шаг 3 · Синхронизация</h4>
    <label class="switch" style="margin-bottom:10px"><input type="checkbox" id="sbAuto" ${m.auto ? 'checked' : ''}>Автоматически (при каждом изменении, при открытии приложения и раз в 45 сек)</label>
    <div class="modal-acts" style="justify-content:flex-start;margin-top:0">
      <button class="btn violet" id="sbNow" ${signed ? '' : 'disabled'}>Синхронизировать сейчас</button>
      <button class="btn sm" id="sbPull" ${signed ? '' : 'disabled'}>Заменить локальное облачным</button>
      <button class="btn sm" id="sbPush" ${signed ? '' : 'disabled'}>Заменить облако моим</button>
    </div>
    <div class="sb-status" id="cloudStatus">${esc(cloudStatusText())}</div>
    <div class="kv" id="sbUsage" style="margin-top:10px"></div>
    ${!S.persistence.local ? '<p style="color:#FFB547;margin-top:10px">Это демо-превью: ключи и вход живут до перезагрузки страницы. В установленной версии всё запоминается.</p>' : ''}
    <div class="modal-acts"><button class="btn" data-x>Готово</button></div>`, (el) => {
    el.querySelector('[data-x]').onclick = closeModal;
    const status = (t, err) => { const x = $('#cloudStatus', el); if (x) { x.textContent = t; x.style.color = err ? '#FF5468' : ''; } };
    const saveKeys = async () => {
      const url = $('#sbUrl', el).value.trim().replace(/\/+$/, '');
      const key = $('#sbKey', el).value.trim();
      if (!url || !key) throw new Error('Вставь Project URL и ключ');
      if (/^sb_secret_/.test(key) || /service_role/.test(atobSafe(key))) throw new Error('Это СЕКРЕТНЫЙ ключ — его нельзя вставлять в приложение. Нужен publishable (sb_publishable_…) или anon');
      await SB.configure(url, key, { persist: S.persistence.local });
      await SB.testConnection();
      const changed = url !== s.supabaseUrl || key !== s.supabaseKey;
      s.supabaseUrl = url; s.supabaseKey = key;
      if (changed) { s.syncedMedia = []; syncMeta().lastRemoteAt = null; }
      save(true, { local: true });
    };
    $('#sbTest', el).onclick = async () => {
      try { status('Проверяю…'); await saveKeys(); await initCloud({ quiet: true }); status('Ключи верные, база готова ✓ Теперь войди или создай аккаунт'); }
      catch (e) { status(e.message, true); }
    };
    const inBtn = $('#sbIn', el), upBtn = $('#sbUp', el), outBtn = $('#sbOut', el);
    const creds = () => {
      const email = $('#sbEmail', el).value.trim(), pass = $('#sbPass', el).value;
      if (!email || !pass) throw new Error('Введи e-mail и пароль');
      return [email, pass];
    };
    inBtn && (inBtn.onclick = async () => {
      try {
        const [e, p] = creds(); status('Вхожу…'); await saveKeys(); await initCloud({ quiet: true });
        cloud.user = await SB.signIn(e, p); setCloud('ok'); toast('Вход выполнен', 'ok');
        closeModal(); await syncNow(); cloudModal();
      } catch (er) { status(er.message, true); }
    });
    upBtn && (upBtn.onclick = async () => {
      try {
        const [e, p] = creds(); status('Создаю аккаунт…'); await saveKeys(); await initCloud({ quiet: true });
        const r = await SB.signUp(e, p);
        if (r.needsConfirm) status('Аккаунт создан. Открой письмо от Supabase, нажми ссылку подтверждения, затем вернись и нажми «Войти»');
        else { cloud.user = r.user; toast('Аккаунт создан', 'ok'); closeModal(); await syncNow(); cloudModal(); }
      } catch (er) { status(er.message, true); }
    });
    outBtn && (outBtn.onclick = async () => { await SB.signOut(); cloud.user = null; setCloud('off'); closeModal(); cloudModal(); });
    $('#sbAuto', el).onchange = (e) => { syncMeta().auto = e.target.checked; save(false, { local: true }); if (e.target.checked && syncMeta().dirty) scheduleSync(500); };
    $('#sbNow', el).onclick = () => syncNow();
    $('#sbPull', el).onclick = async () => { if (await confirmDialog('Заменить данные на этом устройстве?', 'Локальные альбомы и тексты будут заменены версией из облака.', 'Заменить')) { await syncNow('pull'); } };
    $('#sbPush', el).onclick = async () => { if (await confirmDialog('Перезаписать облако?', 'Версия в облаке будет заменена данными с этого устройства.', 'Перезаписать')) { await syncNow('push'); } };
    if (signed) SB.listMedia().then((files) => {
      const mb = files.reduce((a, f) => a + f.size, 0) / 1048576;
      const u = $('#sbUsage', el);
      if (u) u.innerHTML = `<span>Аудио в облаке</span><b>${files.length} файлов · ${mb.toFixed(1)} МБ из 1024</b>`;
    }).catch(() => {});
  });
}
function atobSafe(k) { try { const p = k.split('.')[1]; return p ? atob(p.replace(/-/g, '+').replace(/_/g, '/')) : ''; } catch (e) { return ''; } }
$('#cloudBtn').onclick = cloudModal;

/* =========================================================
   Keyboard
   ========================================================= */
document.addEventListener('keydown', (e) => {
  const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement && document.activeElement.tagName);
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openPalette(); return; }
  if (e.key === 'Escape') {
    if (!palScrim.hidden) return closePalette();
    if (!modalScrim.hidden) return closeModal();
    if (ui.sheetOpen) return closeSheet();
    if (boothOpen) return closeBooth();
  }
  if (typing) return;
  if (e.code === 'Space') { e.preventDefault(); boothOpen ? $('#bPlay').click() : togglePlay(); }
  else if (e.key === 'ArrowLeft') boothOpen ? $('#bBack').click() : seekBy(-5);
  else if (e.key === 'ArrowRight') boothOpen ? $('#bFwd').click() : seekBy(5);
  else if (e.key.toLowerCase() === 'a' && !boothOpen) $('#setA').click();
  else if (e.key.toLowerCase() === 'b' && !boothOpen) $('#setB').click();
  else if (e.key.toLowerCase() === 'l' && !boothOpen) $('#loopBtn').click();
});
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && boothOpen) { /* stay in booth overlay */ } });

/* =========================================================
   Boot
   ========================================================= */
function renderAll() {
  renderReleases(); renderEditor(); renderBanks(); renderMemos();
  updatePlayerMeta(); renderLoopButtons(); drawWave();
}

window.addEventListener('resize', () => { autosize(); });
let wasDesktop = isDesktop();
window.matchMedia('(min-width:1024px)').addEventListener('change', (e) => {
  if (e.matches && ui.sheetOpen) closeSheet();
  if (wasDesktop !== e.matches) { wasDesktop = e.matches; setTab(ui.tab === 'memos' && e.matches ? 'editor' : ui.tab); }
});

(async function boot() {
  if (OWN) showLoading();
  await S.initMedia();
  renderAll();
  setRate(state.settings.rate);
  setTab(isDesktop() ? 'editor' : 'releases');
  setSide('bank');
  await loadBeat();
  renderLoopButtons();
  initCloud({ quiet: true });
  if (!S.persistence.local && !OWN) setTimeout(() => toast('Сохранение заблокировано браузером — используй экспорт JSON', 'err'), 900);
  else S.requestPersist();
  if ('serviceWorker' in navigator && window.isSecureContext) {
    try {
      const hadCtl = !!navigator.serviceWorker.controller;
      const reg = await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' });
      // new version installed -> reload once so fresh code applies right away
      let reloaded = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadCtl && !reloaded) { reloaded = true; location.reload(); } });
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
    } catch (e) { /* e.g. inside sandboxed iframe */ }
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { autosize(); drawWave(); });
})();

/* ===== Автобанк из своих текстов ===== */
function lastWord(line) { const r = lastWordRange(line); return r ? line.slice(r[0], r[1]) : ''; }
function harvestBank() {
  const have = new Set([...state.bank.map((b) => b.text.toLowerCase()), ...(state.settings.dismissed || [])]);
  let room = 30 - state.bank.filter((b) => b.auto).length;
  const found = new Map();
  for (const t of state.tracks) {
    for (const raw of (t.lyrics || '').split('\n')) {
      const line = raw.trim(), words = line.match(/[\p{L}\p{N}']+/gu) || [];
      if (line.startsWith('[') || words.length < 4) continue;
      const k = line.toLowerCase(), item = found.get(k) || { text: line, n: 0, inner: 0 };
      const keys = words.filter((w) => w.length > 2).map((w) => [w.toLowerCase(), rhymeKeys(w)]).filter((x) => x[1]);
      item.inner = new Set(keys.filter(([w, a]) => keys.some(([v, b]) => v !== w && a.strict === b.strict)).map((x) => x[0])).size;
      item.n++; found.set(k, item);
    }
  }
  let added = 0;
  [...found].map(([k, i]) => [k, i, (i.n - 1) * 3 + i.inner]).filter((x) => x[2] >= 2 && !have.has(x[0]))
    .sort((a, b) => b[2] - a[2]).forEach(([, i]) => {
      if (room-- > 0) { state.bank.push({ id: uid('bk'), kind: 'punch', text: i.text, auto: true }); added++; }
    });
  if (added) save();
}

/* ===== Мини-помощник по рифмам ===== */
const rhymeBar = document.createElement('div');
rhymeBar.style.cssText = 'display:flex;gap:6px;overflow-x:auto;padding:6px 0;z-index:5';
let rhymeTimer;
function updateRhymes() {
  if (!ta || !ta.isConnected) return;
  if (rhymeBar.previousElementSibling !== ta.parentElement) ta.parentElement.after(rhymeBar);
  const off = localStorage.getItem('a5-rhymes-off') === '1';
  const above = ta.value.slice(0, ta.selectionStart).split('\n').slice(0, -1).reverse().find((l) => l.trim() && !l.trim().startsWith('['));
  const target = above ? lastWord(above).toLowerCase() : '';
  const key = target && rhymeKeys(target);
  const strict = [], loose = [];
  if (key && !off) {
    const all = [...state.tracks.map((t) => t.lyrics || ''), ...state.bank.map((b) => b.text)].join(' ').toLowerCase().match(/\p{L}{3,}/gu) || [];
    for (const w of new Set(all)) {
      const k = w !== target && rhymeKeys(w);
      if (k && k.strict === key.strict) strict.push(w); else if (k && k.loose === key.loose) loose.push(w);
    }
  }
  const words = [...strict, ...loose].slice(0, 8);
  const chip = (label, attr) => `<button type="button" class="chip" ${attr} style="flex:none">${esc(label)}</button>`;
  rhymeBar.innerHTML = off ? chip('Рифмы', 'data-t') : words.length ? words.map((w) => chip(w, `data-w="${esc(w)}"`)).join('') + chip('✕', 'data-t') : '';
}
rhymeBar.addEventListener('pointerdown', (e) => e.preventDefault());
rhymeBar.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.w) insertText(b.dataset.w, 'inline');
  else localStorage.setItem('a5-rhymes-off', localStorage.getItem('a5-rhymes-off') === '1' ? '0' : '1');
  updateRhymes();
});
['input', 'keyup', 'click', 'focusin'].forEach((ev) => document.addEventListener(ev, (e) => {
  if (e.target === ta) { clearTimeout(rhymeTimer); rhymeTimer = setTimeout(updateRhymes, 250); }
}));

/* ===== Помощник A5 ===== */
function skull(k, size) {
  return `<svg viewBox="0 0 100 110" width="${size}" height="${size * 1.1}" style="filter:drop-shadow(0 0 6px #ff2d6f88)">
<defs><linearGradient id="${k}f" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#8f0a12"/><stop offset=".45" stop-color="#ff3d1f"/><stop offset=".75" stop-color="#d61f7a"/><stop offset="1" stop-color="#7c3aed"/></linearGradient>
<linearGradient id="${k}i" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#fff0a0"/><stop offset=".6" stop-color="#ff8a1f"/><stop offset="1" stop-color="#ff2d6f" stop-opacity="0"/></linearGradient>
<radialGradient id="${k}b" cx=".4" cy=".3" r=".8"><stop offset="0" stop-color="#fffaf0"/><stop offset=".6" stop-color="#d9c6ab"/><stop offset="1" stop-color="#7d5a50"/></radialGradient></defs>
<path fill="url(#${k}f)" d="M50 108C22 108 5 92 6 70C6 56 16 50 12 34C11 30 7 28 3 29C12 19 24 26 26 40C30 30 26 22 31 14C33 24 38 26 40 30C39 18 52 14 47 0C66 8 68 24 64 32C70 30 72 20 70 14C82 22 82 34 79 42C84 40 85 32 96 28C88 40 96 52 95 70C94 94 76 108 50 108Z"/>
<path fill="url(#${k}i)" d="M50 102C28 102 16 88 17 72C18 60 26 56 24 46C32 50 32 56 35 58C34 40 50 36 49 22C62 34 58 44 61 50C66 48 66 42 72 40C70 52 84 58 83 74C82 92 70 102 50 102Z"/>
<path fill="url(#${k}b)" stroke="#2a0a10" stroke-width="1.6" d="M50 42C33 42 23 53 23 66C23 72 25 75 29 78L27 84L34 86L36 99Q50 106 64 99L66 86L73 84L71 78C75 75 77 72 77 66C77 53 67 42 50 42Z"/>
<path fill="#8a6253" opacity=".55" d="M27 79l10-3-3 10-7-2zM73 79l-10-3 3 10 7-2z"/>
<path fill="#1a0509" d="M27 60L47 70C47 79 38 81 33 78S26 68 27 60ZM73 60L53 70C53 79 62 81 67 78S74 68 73 60Z"/>
<path fill="#b6ff3c" d="M32 68l11 5q-5 4-9 2zM68 68l-11 5q5 4 9 2z"/>
<path stroke="#2a0a10" stroke-width="2.4" fill="none" d="M24 57L47 68M76 57L53 68"/>
<path fill="#1a0509" d="M50 76L45 85L49 84L50 86L51 84L55 85Z"/>
<path fill="#1a0509" d="M36 88Q50 93 64 88L62 98Q50 102 38 98Z"/>
<path fill="#f7ecd8" d="M37 88l3 8 3-6 2 4 3-4 2 4 2-4 3 4 2-4 3 6 3-8-6 2H43zM40 98l3-6 2 6 5-4 5 4 2-6 3 6-10 3z"/>
<path stroke="#3a1118" stroke-width="1.1" fill="none" d="M57 43l-4 8 6 4-5 8M59 55l6 1M34 48l5 5-2 4"/></svg>`;
}
const pal = document.createElement('div');
pal.style.cssText = 'position:fixed;right:0;bottom:calc(150px + env(safe-area-inset-bottom,0px));z-index:20;display:none;flex-direction:column;align-items:flex-end;gap:8px';
pal.innerHTML = `<div data-box hidden style="width:min(270px,78vw);max-height:42vh;overflow:auto;margin-right:8px;padding:10px;border-radius:18px;background:#14141a;border:1px solid #b6ff3c55;color:#fff;font-size:14px"></div>
<button type="button" data-face aria-label="Помощник" style="border:0;background:none;padding:0;width:58px;height:58px;transform:translateX(18px) rotate(-12deg);transition:transform .25s">
${skull("p",64)}</button>`;
document.body.append(pal);
const palBox = $('[data-box]', pal), palFace = $('[data-face]', pal);
let palIdle;
const sameRhyme = (a, b) => { const x = rhymeKeys(a), y = rhymeKeys(b); return x && y && a.toLowerCase() !== b.toLowerCase() ? (x.strict === y.strict ? 2 : x.loose === y.loose ? 1 : 0) : 0; };
const pick = (arr, n) => [...arr].sort(() => Math.random() - 0.5).slice(0, n);
function palRender(stuck) {
  const before = ta.value.slice(0, ta.selectionStart).split('\n');
  const lines = before.filter((l) => l.trim() && !l.trim().startsWith('['));
  const cur = before[before.length - 1].trim();
  const prev = (cur ? lines.slice(0, -1) : lines).slice(-1)[0] || '';
  const target = lastWord(prev);
  const own = state.tracks.flatMap((t) => (t.lyrics || '').split('\n')).map((l) => l.trim()).filter((l) => l && !l.startsWith('['));
  const pool = [...new Set([...state.bank.filter((b) => b.kind === 'punch').map((b) => b.text), ...own])].filter((l) => !ta.value.includes(l));
  const rhymed = target ? pool.filter((l) => sameRhyme(lastWord(l), target)).sort((a, b) => sameRhyme(lastWord(b), target) - sameRhyme(lastWord(a), target)).slice(0, 4) : [];
  const notes = [];
  if (stuck) notes.push('Застрял? Вот с чего можно продолжить.');
  if (cur.split(/\s+/).length >= 3 && prev) { const d = countSyllables(cur) - countSyllables(prev); if (Math.abs(d) >= 4) notes.push(`Строка ${d > 0 ? 'длиннее' : 'короче'} прошлой на ${Math.abs(d)} слог.`); }
  const freq = {};
  (lines.slice(-8).join(' ').toLowerCase().match(/\p{L}{4,}/gu) || []).forEach((w) => { freq[w] = (freq[w] || 0) + 1; });
  const rep = Object.keys(freq).filter((w) => freq[w] >= 3);
  if (rep.length) notes.push(`Часто повторяется: ${rep.slice(0, 3).join(', ')}.`);
  const list = rhymed.length ? rhymed : pick(pool, 3);
  const title = rhymed.length ? `В рифму к «${target}»` : 'Из твоих строк и банка';
  palBox.innerHTML = notes.map((n) => `<p style="margin:0 0 8px;color:#b6ff3c">${esc(n)}</p>`).join('')
    + `<b>${esc(list.length ? title : 'Напиши пару строк, и я подхвачу')}</b>`
    + list.map((l) => `<button type="button" class="chip" data-line="${esc(l)}" style="display:block;width:100%;height:auto;text-align:left;white-space:normal;margin-top:6px;padding:8px 10px">${esc(l)}</button>`).join('')
    + `<button type="button" class="chip" data-more style="margin-top:8px">🎲 Ещё идеи</button>`;
}
function palOpen(open, stuck) {
  if (open) palRender(stuck);
  palBox.hidden = !open;
  palFace.style.transform = open ? 'translateX(-8px)' : 'translateX(18px) rotate(-12deg)';
}
pal.addEventListener('pointerdown', (e) => e.preventDefault());
pal.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b === palFace) palOpen(palBox.hidden);
  else if (b.dataset.line) { insertText(b.dataset.line, 'line'); palOpen(false); }
  else { palRender(false); const all = state.bank.filter((x) => x.kind === 'punch').map((x) => x.text); pick(all, 3).forEach((l) => palBox.insertAdjacentHTML('beforeend', `<button type="button" class="chip" data-line="${esc(l)}" style="display:block;width:100%;height:auto;text-align:left;white-space:normal;margin-top:6px;padding:8px 10px">${esc(l)}</button>`)); }
});
document.addEventListener('input', (e) => {
  if (e.target !== ta) return;
  palOpen(false); clearTimeout(palIdle);
  palIdle = setTimeout(() => { if (ta.isConnected && document.activeElement === ta) palOpen(true, true); }, 20000);
  
});
setInterval(() => {
  const show = ta && ta.isConnected && ta.offsetParent && !ui.sheetOpen && $('#booth')?.hidden !== false;
  pal.style.display = show ? 'flex' : 'none';
}, 400);

let scrollT;
pal.style.transition = 'opacity .2s, transform .2s';
document.addEventListener('scroll', (e) => {
  if (pal.contains(e.target)) return;
  palOpen(false); pal.style.opacity = '0'; pal.style.transform = 'translateX(70px)'; pal.style.pointerEvents = 'none';
  clearTimeout(scrollT); scrollT = setTimeout(() => { pal.style.opacity = ''; pal.style.transform = ''; pal.style.pointerEvents = ''; }, 700);
}, { capture: true, passive: true });

/* ===== Обложки треков и режим проигрывателя ===== */
const artOf = (t) => (t && (t.cover || state.albums.find((a) => a.id === t.albumId)?.cover)) || '';
document.head.insertAdjacentHTML('beforeend', `<style>
.art{flex:none;width:38px;height:38px;border-radius:10px;border:1px solid #ffffff2e;background:#1b1b24 center/cover;color:#fff;font-size:20px;padding:0;margin-right:6px}
.art.sm{width:34px;height:34px}
#np{position:fixed;inset:0;z-index:200;background:#07070a;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;padding:24px;color:#fff;text-align:center}
#np[hidden]{display:none}
#np .big{width:min(78vw,340px);aspect-ratio:1;border-radius:24px;background:#1b1b24 center/cover;display:grid;place-items:center;font-size:72px;box-shadow:0 20px 60px #7c4dff55}
#np .row{display:flex;gap:14px;align-items:center;flex-wrap:wrap;justify-content:center}
#np button,#np label{border:1px solid #ffffff2e;background:#17171f;color:#fff;border-radius:999px;padding:12px 18px;font-size:16px}
</style>`);
const np = document.createElement('div');
np.id = 'np'; np.hidden = true;
np.innerHTML = `<div class="big"></div><div><b data-name style="font-size:22px"></b><div data-time class="mono" style="opacity:.6"></div></div>
<div class="row"><button data-go="-1">⏮</button><button data-play style="padding:16px 30px">▶</button><button data-go="1">⏭</button></div>
<div class="row"><label>Сменить обложку<input type="file" accept="image/*" hidden></label><button data-close>Закрыть</button></div>`;
document.body.append(np);
const artButton = (cls) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'art ' + cls; b.setAttribute('aria-label', 'Открыть проигрыватель'); b.onclick = (e) => { e.stopPropagation(); np.hidden = false; paintArt(); }; return b; };
const mainName = [...document.querySelectorAll('.pl-name')].find((n) => !n.closest('#plMini'));
const arts = [];
if (mainName) { const b = artButton(''); const holder = mainName.closest('.pl-row') || mainName.parentElement; holder.prepend(b); arts.push(b); }
if ($('#pmTitle')) { const b = artButton('sm'); $('#pmTitle').before(b); arts.push(b); }
const boothArt = artButton('sm'); boothArt.onclick = null; boothArt.style.margin = '0 8px 0 0';
$('#boothTitle')?.before(boothArt); arts.push(boothArt);
function paintArt() {
  const t = curTrack(), src = artOf(t), bg = src ? `url("${src}")` : '';
  for (const el of [...arts, $('.big', np)]) {
    if (el.dataset.src === src && el.dataset.id === (t?.id || '')) continue;
    el.dataset.src = src; el.dataset.id = t?.id || ''; el.style.backgroundImage = bg; el.textContent = src ? '' : '♪';
  }
  if (np.hidden) return;
  $('[data-name]', np).textContent = t ? t.title : 'Выбери трек';
  $('[data-time]', np).textContent = `${$('#tCur').textContent} / ${$('#tDur').textContent}`;
  $('[data-play]', np).textContent = audio.paused ? '▶' : '❚❚';
}
np.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.go) stepTrack(Number(b.dataset.go));
  else if ('play' in b.dataset) togglePlay();
  else np.hidden = true;
  setTimeout(paintArt, 150);
});
$('input', np).addEventListener('change', async (e) => {
  const file = e.target.files[0], t = curTrack(); e.target.value = '';
  if (!file || !t) return;
  t.cover = await fileToCover(file, 480); save(true); paintArt();
});
setInterval(paintArt, 500);
paintArt();

/* ===== Суфлёр под бит: разметка пальцем + умный расчёт ===== */
const syncBar = document.createElement('div');
syncBar.style.cssText = 'display:flex;gap:8px;justify-content:center;flex-wrap:wrap;padding:6px 10px;position:relative;z-index:6';
bScroll.before(syncBar);
let marking = null, lastAt = -1;
const bLines = () => [...document.querySelectorAll('#boothText .bl:not(.empty-l)')].filter((n) => !n.textContent.trim().startsWith('['));
const keysOf = (els) => { const seen = {}; return els.map((n) => { const s = n.textContent.trim().toLowerCase(); seen[s] = (seen[s] || 0) + 1; return s + '#' + seen[s]; }); };
const syl = (n) => Math.max(1, Number(countSyllables(n.textContent)) || 1);
function timesFor(els, t) {
  const map = t.sync || {}, out = keysOf(els).map((k) => map[k] ?? null), known = out.map((v, i) => (v == null ? -1 : i)).filter((i) => i >= 0);
  if (!known.length) return null;
  const between = (a, b) => els.slice(a, b).reduce((s, n) => s + syl(n), 0);
  let per = 60 / (t.bpm || 140) / 2.5;
  const f = known[0], l = known[known.length - 1];
  if (l > f && out[l] > out[f]) per = (out[l] - out[f]) / between(f, l);
  for (let i = 0; i < els.length; i++) {
    if (out[i] != null) continue;
    const a = known.filter((k) => k < i).pop(), b = known.find((k) => k > i);
    if (a == null) out[i] = Math.max(0, out[b] - between(i, b) * per);
    else if (b == null) out[i] = out[a] + between(a, i) * per;
    else out[i] = out[a] + (out[b] - out[a]) * between(a, i) / between(a, b);
  }
  return out;
}
const sbtn = (act, label, big) => `<button type="button" class="b-ctl b-small" data-s="${act}" style="width:auto;padding:0 16px${big ? ';min-height:64px;flex:1;background:#b6ff3c;color:#000;font-weight:800' : ''}">${label}</button>`;
function paintSync() {
  const t = curTrack();
  syncBar.innerHTML = marking ? sbtn('tap', `ТАП: строка ${marking.i + 1} из ${marking.els.length}`, true) + sbtn('done', 'Готово')
    : sbtn('mark', '✋ Разметить') + (t?.bpm ? sbtn('auto', 'Авто по BPM') : '') + (t?.sync ? sbtn('reset', 'Сбросить') : '');
}
function light(els, i) { els.forEach((n, j) => { n.style.opacity = i < 0 || j === i ? '' : '.35'; n.style.color = j === i ? '#b6ff3c' : ''; }); }
function follow(n) { if (!n) return; const a = n.getBoundingClientRect(), b = bScroll.getBoundingClientRect(); ownScroll = true; bScroll.scrollTo({ top: bScroll.scrollTop + a.top - b.top - b.height * 0.3, behavior: 'smooth' }); }
function finishMark() {
  const t = curTrack();
  if (t && Object.keys(marking.map).length) { t.sync = marking.map; save(true); toast('Разметка сохранена'); }
  marking = null; audio.pause(); lastAt = -1; paintSync();
}
// ТАП ловим по касанию (точнее по времени), остальное по клику: телефон не даёт запускать звук по pointerdown
function onSync(e) {
  const b = e.target.closest('button'); if (!b) return;
  if ((b.dataset.s === 'tap') !== (e.type === 'pointerdown')) return;
  e.preventDefault(); e.stopPropagation();
  const t = curTrack(), els = bLines(), act = b.dataset.s;
  if (!t) return;
  if (act !== 'reset' && act !== 'done' && (!hasBeat() || !els.length)) { syncBar.insertAdjacentHTML('beforeend', `<div style="width:100%;text-align:center;color:#ff8a8a">${hasBeat() ? 'Добавь текст трека' : 'Сначала загрузи бит для этого трека'}</div>`); setTimeout(paintSync, 2500); return; }
  if (act === 'mark') { marking = { els, keys: keysOf(els), i: 0, map: {} }; audio.currentTime = 0; if (audio.paused) togglePlay(); follow(els[0]); light(els, 0); }
  else if (act === 'tap' && marking) {
    marking.map[marking.keys[marking.i]] = Math.max(0, audio.currentTime - 0.15);
    light(marking.els, marking.i); follow(marking.els[marking.i]); marking.i++;
    if (marking.i >= marking.els.length) return finishMark();
  } else if (act === 'done') return finishMark();
  else if (act === 'auto') {
    let at = state.settings.boothDelay; const bar = 240 / t.bpm; t.sync = {};
    keysOf(els).forEach((k, i) => { t.sync[k] = at; at += bar * Math.max(1, Math.round(syl(els[i]) / 12)); });
    save(true); toast('Черновой тайминг готов, жми ▶');
  } else if (act === 'reset') { delete t.sync; light(els, -1); save(true); }
  lastAt = -1; paintSync();
}
syncBar.addEventListener('pointerdown', onSync);
syncBar.addEventListener('click', onSync);
const plainTick = boothTick;
boothTick = function (dt) {
  const t = curTrack();
  if (!boothOpen || marking || !t?.sync || !hasBeat()) { if (!marking) plainTick(dt); else $('#boothTime').textContent = fmt(audio.currentTime, false); return; }
  $('#boothTime').textContent = fmt(audio.currentTime, false);
  const els = bLines(), times = timesFor(els, t);
  if (!times) return plainTick(dt);
  if (audio.paused) return;
  let i = -1;
  for (let j = 0; j < times.length; j++) if (times[j] <= audio.currentTime + 0.1) i = j;
  if (i !== lastAt) { lastAt = i; light(els, i); follow(els[Math.max(0, i)]); }
};
new MutationObserver(() => { if (booth.hidden) { marking = null; } else { lastAt = -1; paintSync(); } }).observe(booth, { attributes: true, attributeFilter: ['hidden'] });

/* ===== Умный разбор, тренер читки, словарь рифм ===== */
const lab = document.createElement('div');
lab.style.cssText = 'position:fixed;inset:0;z-index:210;background:#07070a;color:#fff;overflow:auto;padding:calc(14px + env(safe-area-inset-top,0px)) 14px 40px;display:none;font-size:15px;line-height:1.45';
document.body.append(lab);
let drill;
const stopDrill = () => { if (!drill) return; clearInterval(drill.id); drill = null; audio.playbackRate = 1; audio.pause(); };
const blocksOf = (text) => { const out = [{ tag: '', lines: [] }]; for (const raw of (text || '').split('\n')) { const l = raw.trim(); if (l.startsWith('[')) out.push({ tag: l, lines: [] }); else if (l) out[out.length - 1].lines.push(l); } return out.filter((b) => b.lines.length); };
const h = (t) => `<h3 style="margin:18px 0 6px;color:#b6ff3c">${t}</h3>`;
const p = (t) => `<p style="margin:4px 0">${esc(t)}</p>`;
function analysis(t) {
  const blocks = blocksOf(t.lyrics), lines = blocks.flatMap((b) => b.lines);
  if (lines.length < 2) return p('Нужно хотя бы две строки текста.');
  const weak = [], rhythm = [], freq = {};
  for (const b of blocks) {
    const avg = b.lines.reduce((s, l) => s + Number(countSyllables(l)), 0) / b.lines.length;
    b.lines.forEach((l, i) => {
      if (b.lines.length > 1 && ![-2, -1, 1, 2].some((d) => b.lines[i + d] && (sameRhyme(lastWord(l), lastWord(b.lines[i + d])) || lastWord(l).toLowerCase() === lastWord(b.lines[i + d]).toLowerCase()))) weak.push(l);
      if (Math.abs(countSyllables(l) - avg) >= 4) rhythm.push(`${l} (${countSyllables(l)} при среднем ${Math.round(avg)})`);
    });
  }
  (lines.join(' ').toLowerCase().match(/\p{L}{4,}/gu) || []).forEach((w) => { freq[w] = (freq[w] || 0) + 1; });
  const worn = Object.entries(freq).filter((x) => x[1] >= 4).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([w, n]) => `${w} ×${n}`);
  const hooks = blocks.filter((b) => /припев/i.test(b.tag)).map((b) => ({ b, score: Math.round(100 * (1 - new Set(b.lines.map((l) => l.toLowerCase())).size / b.lines.length + b.lines.filter((l, i) => b.lines[i + 1] && sameRhyme(lastWord(l), lastWord(b.lines[i + 1]))).length / b.lines.length)) })).sort((a, b) => b.score - a.score);
  return h('Строки без рифмы рядом') + (weak.length ? weak.map(p).join('') : p('Не нашёл.'))
    + h('Сбивается ритм') + (rhythm.length ? rhythm.map(p).join('') : p('Ровно.'))
    + h('Заезженные слова') + p(worn.join(', ') || 'Нет.')
    + h('Припев') + p(hooks.length ? `Больше всего повторов и рифм: ${hooks[0].b.tag} «${hooks[0].b.lines[0]}»` : 'Отметь блок тегом [Припев].');
}
function trainer(t) {
  const lines = blocksOf(t.lyrics).flatMap((b) => b.lines);
  if (!t.bpm || !lines.length) return p('Укажи BPM и напиши текст.');
  const times = t.sync ? timesFor(lines.map((l) => ({ textContent: l })), t) : null;
  return p(`Считаю, что строка занимает такт (${t.bpm} BPM). Нажми на строку: кусок из двух строк пойдёт по кругу от 0.75× до 1×.${t.sync ? '' : ' Для точности сначала разметь трек в Будке.'}`)
    + lines.map((l, i) => {
      const per = countSyllables(l) / 4, mark = per > 3.5 ? '🔥 тараторить' : per < 1.5 ? '🐢 тянуть' : '✅';
      const from = times ? times[i] : state.settings.boothDelay + i * 240 / t.bpm;
      const to = times && times[i + 2] != null ? times[i + 2] : from + 480 / t.bpm;
      return `<button type="button" class="chip" data-from="${from}" data-to="${to}" style="display:block;width:100%;height:auto;white-space:normal;text-align:left;margin-top:6px;padding:8px 10px">${mark} · ${esc(l)}</button>`;
    }).join('');
}
function dictionary() {
  const pairs = {}, words = new Set();
  for (const t of state.tracks) for (const b of blocksOf(t.lyrics)) b.lines.forEach((l, i) => {
    const a = lastWord(l).toLowerCase(), c = b.lines[i + 1] ? lastWord(b.lines[i + 1]).toLowerCase() : '';
    if (a) words.add(a);
    if (a && c && sameRhyme(a, c)) { const k = [a, c].sort().join(' / '); pairs[k] = (pairs[k] || 0) + 1; }
  });
  [...state.tracks.map((t) => t.lyrics || ''), ...state.bank.map((b) => b.text)].join(' ').toLowerCase().match(/\p{L}{3,}/gu)?.forEach((w) => words.add(w));
  const top = Object.entries(pairs).sort((a, b) => b[1] - a[1]).slice(0, 12);
  const fresh = top.map(([k]) => { const [a, c] = k.split(' / '); const f = [...words].filter((w) => w !== a && w !== c && sameRhyme(a, w) && !pairs[[a, w].sort().join(' / ')]).slice(0, 4); return f.length ? `к «${a}»: ${f.join(', ')}` : ''; }).filter(Boolean);
  return h('Твои рифмы') + (top.length ? top.map(([k, n]) => p(n > 1 ? `${k} ×${n}, уже затёрта` : k)).join('') : p('Пока пар не нашлось.'))
    + h('Свежие варианты') + (fresh.length ? fresh.map(p).join('') : p('Мало слов, напиши ещё.'));
}
function labShow(tab) {
  const t = curTrack(); if (!t) return;
  stopDrill(); lab.style.display = 'block';
  const btn = (id, name) => `<button type="button" class="chip" data-lt="${id}" style="${id === tab ? 'background:#b6ff3c;color:#000' : ''}">${name}</button>`;
  lab.innerHTML = `<div style="display:flex;gap:6px;flex-wrap:wrap">${btn('a', 'Разбор')}${btn('t', 'Тренер')}${btn('d', 'Словарь')}<button type="button" class="chip" data-x>✕</button></div><b style="display:block;margin-top:12px">${esc(t.title)}</b><div data-status style="color:#b6ff3c"></div>`
    + (tab === 't' ? `<div style="display:flex;gap:10px;align-items:center;margin-top:8px">${skull('t', 72)}<b>Я твой тренер. Жми на строку и читай вместе с битом.</b></div>` + trainer(t) : tab === 'd' ? dictionary() : analysis(t));
}
lab.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.lt) labShow(b.dataset.lt);
  else if ('x' in b.dataset) { stopDrill(); lab.style.display = 'none'; }
  else if (b.dataset.from) {
    if (!hasBeat()) { $('[data-status]', lab).textContent = 'Сначала загрузи бит.'; return; }
    stopDrill();
    const from = Number(b.dataset.from), to = Math.min(Number(b.dataset.to), audio.duration || 1e9);
    if (from >= to) { $('[data-status]', lab).textContent = 'Бит короче этого места.'; return; }
    drill = { rate: 0.75 }; audio.currentTime = from; if (audio.paused) togglePlay(); audio.playbackRate = drill.rate;
    const say = () => { $('[data-status]', lab).textContent = `Круг на ${drill.rate.toFixed(2)}×. Стоп: ✕`; };
    say();
    drill.id = setInterval(() => { if (audio.currentTime >= to || audio.ended) { drill.rate = Math.min(1, drill.rate + 0.05); audio.currentTime = from; audio.playbackRate = drill.rate; if (audio.paused) togglePlay(); say(); } }, 100);
  }
});
new MutationObserver(() => {
  if (!palBox.hidden && !$('[data-lab]', palBox)) palBox.insertAdjacentHTML('afterbegin', '<button type="button" class="chip" data-lab style="margin-bottom:8px">🧠 Разбор трека</button>');
}).observe(palBox, { childList: true, attributes: true });
palBox.addEventListener('click', (e) => { if (e.target.closest('[data-lab]')) { e.stopPropagation(); palOpen(false); labShow('a'); } });

/* ===== Определение BPM ===== */
async function detectBpm(blob) {
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  try {
    const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
    const d = buf.getChannelData(0), hop = 512, fps = buf.sampleRate / hop, n = Math.min(Math.floor(d.length / hop), Math.floor(fps * 90));
    if (n < fps * 5) return 0;
    const env = new Float32Array(n); let last = 0;
    for (let i = 0; i < n; i++) { let e = 0; for (let j = i * hop; j < (i + 1) * hop; j++) e += d[j] * d[j]; const v = Math.log1p(1000 * e / hop); env[i] = Math.max(0, v - last); last = v; }
    const mean = env.reduce((a, b) => a + b, 0) / n;
    const at = (lag) => { const a = Math.floor(lag), f = lag - a; let s = 0; for (let i = 0; i + a + 1 < n; i++) s += (env[i] - mean) * (env[i + a] * (1 - f) + env[i + a + 1] * f - mean); return s / (n - a); };
    let best = 0, score = 0;
    for (let bpm = 70; bpm <= 180; bpm += 0.5) {
      const lag = fps * 60 / bpm, w = Math.exp(-0.5 * (Math.log2(bpm / 135) / 0.6) ** 2);
      const v = (0.5 * at(lag) + 0.7 * at(lag * 2) + at(lag * 4) + at(lag * 8)) * w;
      if (v > score) { score = v; best = bpm; }
    }
    return Math.round(best);
  } finally { ctx.close(); }
}

/* ===== Долгое нажатие на трек: перетащить или открыть меню ===== */
let hold = null, blockClick = 0;
function moveTrack(id, targetId, after) {
  const from = state.tracks.findIndex((t) => t.id === id);
  if (from < 0 || id === targetId) return;
  const [t] = state.tracks.splice(from, 1);
  const to = state.tracks.findIndex((x) => x.id === targetId);
  state.tracks.splice(to + (after ? 1 : 0), 0, t);
}
function trackMenu(id) {
  const t = state.tracks.find((x) => x.id === id); if (!t) return;
  openModal(`<h3>${esc(t.title || 'Без названия')}</h3>
    <div class="form-row"><label for="tmFeat">Фит</label><input id="tmFeat" value="${esc(t.feat || '')}" placeholder="Имена через запятую"></div>
    <div class="form-row"><label for="tmAl">Релиз</label><select id="tmAl">${state.albums.map((a) => `<option value="${a.id}" ${a.id === t.albumId ? 'selected' : ''}>${esc(a.title)} · ${esc(a.type || 'Альбом')}</option>`).join('')}</select></div>
    <div class="modal-acts"><button class="btn" data-move="-1">↑ Выше</button><button class="btn" data-move="1">↓ Ниже</button></div>
    <div class="modal-acts"><button class="btn" data-x>Отмена</button><button class="btn primary" id="tmOk">Сохранить</button></div>`, (m) => {
    m.querySelector('[data-x]').onclick = closeModal;
    const done = (msg) => { t.updatedAt = Date.now(); save(true); closeModal(); renderAll(); toast(msg, 'ok'); };
    $$('[data-move]', m).forEach((b) => b.onclick = () => {
      const d = Number(b.dataset.move), list = tracksOf(t.albumId), next = list[list.indexOf(t) + d];
      if (next) { moveTrack(t.id, next.id, d > 0); done('Порядок изменён'); }
    });
    $('#tmOk', m).onclick = () => {
      t.feat = $('#tmFeat', m).value.trim();
      const al = $('#tmAl', m).value, moved = al !== t.albumId;
      if (moved) { t.albumId = al; state.tracks.splice(state.tracks.indexOf(t), 1); state.tracks.push(t); if (t.id === state.settings.currentTrackId) state.settings.currentAlbumId = al; }
      done(moved ? 'Трек перенесён' : 'Сохранено');
    };
  });
}
function holdEnd(cancel) {
  if (!hold) return;
  const h = hold; hold = null; clearTimeout(h.timer);
  if (!h.on) return;
  blockClick = Date.now() + 400;
  h.row.style.cssText = '';
  if (cancel) renderReleases();
  else if (h.moved) { if (h.target) { moveTrack(h.id, h.target, h.after); save(true); } renderAll(); }
  else trackMenu(h.id);
}
document.addEventListener('pointerdown', (e) => {
  const row = e.target.closest('.track-row[data-track]'); if (!row || e.button > 0) return;
  holdEnd(true);
  hold = { row, id: row.dataset.track, x: e.clientX, y: e.clientY };
  hold.timer = setTimeout(() => { hold.on = true; row.style.cssText = 'outline:2px solid var(--acid);transform:scale(1.03);opacity:.85;user-select:none'; navigator.vibrate?.(30); }, 450);
});
document.addEventListener('pointermove', (e) => {
  if (!hold) return;
  if (Math.hypot(e.clientX - hold.x, e.clientY - hold.y) < 10) return;
  if (!hold.on) return holdEnd(true);
  hold.moved = true;
  const over = document.elementFromPoint(e.clientX, e.clientY)?.closest('.track-row[data-track]');
  if (over && over !== hold.row) {
    const r = over.getBoundingClientRect(); hold.after = e.clientY > r.top + r.height / 2; hold.target = over.dataset.track;
    over.parentElement.insertBefore(hold.row, hold.after ? over.nextSibling : over);
  }
});
document.addEventListener('pointerup', () => holdEnd(false));
document.addEventListener('pointercancel', () => holdEnd(true));
document.addEventListener('touchmove', (e) => { if (hold?.on) e.preventDefault(); }, { passive: false });
document.addEventListener('contextmenu', (e) => { if (e.target.closest('.track-row')) e.preventDefault(); });
document.addEventListener('click', (e) => { if (Date.now() < blockClick && e.target.closest('.track-row')) { e.stopPropagation(); e.preventDefault(); } }, true);
document.head.insertAdjacentHTML('beforeend', '<style>.track-row{user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}</style>');

/* ===== Режим чтения, карандаш и история версий ===== */
let editingId = null;
const readHist = () => { try { return JSON.parse(localStorage.getItem('a5-hist')) || {}; } catch { return {}; } };
function keepVersion(t, text = t?.lyrics) {
  if (!t || !text || !text.trim()) return;
  const all = readHist(), list = (all[t.id] ||= []);
  if (list[0]?.text === text) return;
  list.unshift({ at: Date.now(), text }); list.length = Math.min(list.length, 30);
  try { localStorage.setItem('a5-hist', JSON.stringify(all)); } catch { /* место кончилось */ }
}
const editBar = document.createElement('div');
editBar.style.cssText = 'display:flex;gap:8px;justify-content:flex-end;padding:4px 0 8px';
function paintMode() {
  const t = curTrack();
  if (!ta || !ta.isConnected || !t) return;
  if (editingId && editingId !== t.id) editingId = null;
  const on = editingId === t.id;
  if (ta.readOnly === on) ta.readOnly = !on;
  ta.style.caretColor = on ? '' : 'transparent';
  if (editBar.nextElementSibling !== ta.parentElement) { ta.parentElement.before(editBar); editBar.dataset.on = ''; }
  if (editBar.dataset.on !== String(on)) {
    editBar.dataset.on = String(on);
    editBar.innerHTML = `<button type="button" class="chip" data-m="hist">↶ История</button><button type="button" class="chip" data-m="edit" style="${on ? 'background:var(--acid);color:#000' : ''}">${on ? '✓ Готово' : '✏️ Редактировать'}</button>`;
  }
}
function histModal(t) {
  const list = readHist()[t.id] || [];
  openModal(`<h3>История текста</h3><div style="max-height:55vh;overflow:auto">${list.length ? list.map((v, i) => `<button type="button" class="btn" data-v="${i}" style="display:block;width:100%;height:auto;text-align:left;white-space:pre-wrap;margin-bottom:8px;padding:10px"><b>${new Date(v.at).toLocaleString('ru-RU')}</b> · строк: ${v.text.split('\n').filter((l) => l.trim()).length}<br><small style="opacity:.7">${esc(v.text.slice(0, 160))}…</small></button>`).join('') : 'Пока пусто: версии сохраняются, когда редактируешь.'}</div><div class="modal-acts"><button class="btn" data-x>Закрыть</button></div>`, (m) => {
    m.querySelector('[data-x]').onclick = closeModal;
    $$('[data-v]', m).forEach((b) => b.onclick = () => { keepVersion(t); t.lyrics = list[Number(b.dataset.v)].text; touch(t); closeModal(); renderEditor(); toast('Версия возвращена', 'ok'); });
  });
}
editBar.addEventListener('click', (e) => {
  const m = e.target.closest('[data-m]')?.dataset.m, t = curTrack(); if (!m || !t) return;
  if (m === 'hist') return histModal(t);
  keepVersion(t);
  editingId = editingId === t.id ? null : t.id;
  paintMode();
  if (!editingId) ta.blur();
});
// снимок до удаления или замены выделенного
document.addEventListener('beforeinput', (e) => {
  if (e.target === ta && (e.inputType.startsWith('delete') || ta.selectionStart !== ta.selectionEnd)) {
    const t = curTrack(), last = readHist()[t?.id]?.[0];
    if (!last || Date.now() - last.at > 15000 || ta.selectionStart !== ta.selectionEnd) keepVersion(t, ta.value);
  }
}, true);
// вставка из банка и помощника тоже только в режиме правки
const plainInsert = insertText;
insertText = function (text, mode) {
  const t = curTrack();
  if (t && editingId !== t.id) return toast('Сначала нажми ✏️ Редактировать', 'err');
  keepVersion(t); plainInsert(text, mode);
};
// после перерисовки курсор остаётся там, где был
const plainEditor = renderEditor;
renderEditor = function () {
  const keep = ta && document.activeElement === ta ? { id: editingId, s: ta.selectionStart, e: ta.selectionEnd } : null;
  const sel = ui.lastSel, before = ta?.value;
  plainEditor();
  paintMode();
  if (ta && ta.value === before) ui.lastSel = sel;
  if (keep && ta && keep.id === curTrack()?.id) { ta.focus({ preventScroll: true }); ta.setSelectionRange(keep.s, keep.e); }
};
setInterval(paintMode, 300);
paintMode();
