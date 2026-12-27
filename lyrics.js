// Lyrics helpers: syllable counting (RU + EN), block tags, adlibs.

const RU_VOWELS = /[аеёиоуыэюяАЕЁИОУЫЭЮЯ]/g;

function enWordSyllables(word) {
  let w = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!w) return 0;
  if (w.length <= 3) return 1;
  w = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '');
  w = w.replace(/^y/, '');
  const m = w.match(/[aeiouy]{1,2}/g);
  return Math.max(1, m ? m.length : 1);
}

/** Strip adlibs in parentheses — they are not part of the main flow. */
export function stripAdlibs(line) {
  return line.replace(/\([^)]*\)/g, ' ');
}

export function countSyllables(line) {
  if (!line) return 0;
  if (parseTag(line)) return 0;
  const text = stripAdlibs(line);
  const ru = (text.match(RU_VOWELS) || []).length;
  let en = 0;
  const latin = text.match(/[A-Za-z']+/g);
  if (latin) for (const w of latin) en += enWordSyllables(w);
  return ru + en;
}

export const BLOCKS = [
  { key: 'intro', label: 'Интро', cls: 'c-intro', color: '#7FD8FF' },
  { key: 'verse1', label: 'Куплет 1', cls: 'c-verse', color: '#A66BFF' },
  { key: 'pre', label: 'Пре-припев', cls: 'c-pre', color: '#FFB547' },
  { key: 'hook', label: 'Припев', cls: 'c-hook', color: '#B6FF3B' },
  { key: 'verse2', label: 'Куплет 2', cls: 'c-verse', color: '#A66BFF' },
  { key: 'bridge', label: 'Бридж', cls: 'c-bridge', color: '#FF5FD2' },
  { key: 'outro', label: 'Аутро', cls: 'c-outro', color: '#D7D7E2' },
];

const TAG_RE = /^\s*\[([^\]]{1,40})\]\s*$/;

export function parseTag(line) {
  const m = TAG_RE.exec(line || '');
  if (!m) return null;
  const name = m[1].trim();
  const n = name.toLowerCase();
  let cls = 'c-other';
  if (/интро|intro/.test(n)) cls = 'c-intro';
  else if (/пре|pre/.test(n)) cls = 'c-pre';
  else if (/припев|хук|hook|chorus|рефрен/.test(n)) cls = 'c-hook';
  else if (/куплет|verse|верс/.test(n)) cls = 'c-verse';
  else if (/бридж|bridge|переход/.test(n)) cls = 'c-bridge';
  else if (/аутро|outro|конец/.test(n)) cls = 'c-outro';
  return { name, cls };
}

export function escapeHTML(s) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** Highlight adlibs (…) inside an already-escaped line. */
export function markAdlibs(escaped) {
  return escaped.replace(/\([^)]*\)/g, (m) => `<span class="adl">${m}</span>`);
}

export function lyricStats(text) {
  const lines = (text || '').split('\n');
  let bars = 0, syl = 0, words = 0;
  for (const l of lines) {
    if (!l.trim() || parseTag(l)) continue;
    bars++;
    syl += countSyllables(l);
    words += (stripAdlibs(l).match(/[\p{L}\p{N}']+/gu) || []).length;
  }
  return { bars, syl, words, avg: bars ? Math.round((syl / bars) * 10) / 10 : 0 };
}

/* ---------- Rhymes (approximate, RU + EN) ---------- */
const VOW = 'аеёиоуыэюяaeiouy';
const VNORM = { я: 'а', ю: 'у', е: 'э', ё: 'о', ы: 'и', y: 'i' };
const CNORM = { б: 'п', в: 'ф', г: 'к', д: 'т', ж: 'ш', з: 'с' };
const isV = (c) => VOW.includes(c);

/** [start, end] of the last word outside (adlibs), or null */
export function lastWordRange(line) {
  const inP = []; let d = 0;
  for (let i = 0; i < line.length; i++) { if (line[i] === '(') d++; inP[i] = d > 0; if (line[i] === ')' && d > 0) d--; }
  const re = /[\p{L}\p{N}']+/gu; let m, best = null;
  while ((m = re.exec(line))) if (!inP[m.index] && /\p{L}/u.test(m[0])) best = [m.index, m.index + m[0].length];
  return best;
}

/** Two rhyme keys: strict (previous vowel + ending) and loose (ending only). */
export function rhymeKeys(word) {
  const w = (word || '').toLowerCase().replace(/ё/g, 'е').replace(/[ьъ']/g, '');
  const idx = []; for (let i = 0; i < w.length; i++) if (isV(w[i])) idx.push(i);
  if (!idx.length) return null;
  const last = idx[idx.length - 1];
  let tail = w.slice(last);
  if (tail.length === 1 && last > 0) tail = w.slice(last - 1); // open ending: include consonant
  const norm = (s, finalDevoice) => [...s].map((c, i) => VNORM[c] || (finalDevoice && i === s.length - 1 && CNORM[c]) || c).join('');
  const loose = norm(tail, true);
  const prev = idx.length > 1 ? (VNORM[w[idx[idx.length - 2]]] || w[idx[idx.length - 2]]) : '';
  return { strict: prev + '|' + loose, loose };
}

/** For each line index → { group, letter } within blocks (split by [tags]). */
export function rhymeScheme(lines) {
  const out = new Array(lines.length).fill(null);
  let block = [];
  const flush = () => {
    const keys = block.map((i) => { const r = lastWordRange(lines[i]); return r ? rhymeKeys(lines[i].slice(r[0], r[1])) : null; });
    const used = new Array(block.length).fill(-1);
    let g = 0;
    for (const kind of ['strict', 'loose']) {
      const map = new Map();
      keys.forEach((k, j) => { if (!k || (kind === 'loose' && k.loose.length < 2)) return; const key = k[kind]; if (!map.has(key)) map.set(key, []); map.get(key).push(j); });
      for (const js of map.values()) {
        if (js.length < 2) continue;
        const free = js.filter((j) => used[j] < 0); if (!free.length) continue;
        const owner = js.find((j) => used[j] >= 0);
        if (owner !== undefined) free.forEach((j) => (used[j] = used[owner]));
        else if (free.length >= 2) { free.forEach((j) => (used[j] = g)); g++; }
      }
    }
    // letters in order of first appearance
    const order = new Map(); let n = 0;
    block.forEach((i, j) => { if (used[j] < 0) return; if (!order.has(used[j])) order.set(used[j], n++); const o = order.get(used[j]); out[i] = { group: o % 6, letter: String.fromCharCode(65 + (o % 26)) }; });
    block = [];
  };
  lines.forEach((l, i) => { if (parseTag(l)) { flush(); return; } if (l.trim()) block.push(i); });
  flush();
  return out;
}
