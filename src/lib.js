// Pure helpers shared by the content script, the settings page and the tests.
(function (root) {
  const SCHEMA = 'spoon-cast-jump/1';

  /** "1:02:03", "62:03", "3723", 3723 -> seconds (number) or null */
  function parseTime(v) {
    if (v === null || v === undefined || v === '') return null;
    if (typeof v === 'number') return Number.isFinite(v) && v >= 0 ? v : null;
    const s = String(v).trim();
    if (/^\d+(\.\d+)?$/.test(s)) return Number(s);
    const m = s.match(/^(?:(\d+):)?(\d{1,2}):(\d{1,2}(?:\.\d+)?)$/);
    if (!m) return null;
    const h = Number(m[1] || 0), mi = Number(m[2]), se = Number(m[3]);
    if (mi >= 60 || se >= 60) return null;
    return h * 3600 + mi * 60 + se;
  }

  /** seconds -> "m:ss" or "h:mm:ss" */
  function formatTime(sec) {
    if (sec === null || sec === undefined || !Number.isFinite(sec)) return '--:--';
    const t = Math.max(0, Math.floor(sec));
    const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
  }

  /** "/jp/cast/7059213" -> "7059213" */
  function castIdFromPath(path) {
    const m = String(path || '').match(/\/cast\/(\d+)/);
    return m ? m[1] : null;
  }

  /** URL hash "#t=10:02" or "#scj=602" -> seconds */
  function timeFromHash(hash) {
    const m = String(hash || '').match(/(?:^#|&)(?:t|scj)=([0-9:.]+)/);
    return m ? parseTime(m[1]) : null;
  }

  function normSong(x) {
    if (!x || typeof x !== 'object') return null;
    const title = String(x.title ?? x.t ?? '').trim();
    const start = parseTime(x.start ?? x.s);
    if (!title || start === null) return null;
    let end = parseTime(x.end ?? x.e);
    if (end !== null && end <= start) end = null;
    const artist = String(x.artist ?? x.a ?? '').trim();
    const song = { title, artist, start };
    if (end !== null) song.end = end;
    if (x.note) song.note = String(x.note);
    return song;
  }

  /**
   * Validate and normalise an imported setlist file.
   * Accepts { schema, casts: { "<castId>": { title?, songs: [...] } } }
   * or a bare { "<castId>": [...] } map. Returns { casts, errors }.
   */
  function normalizeData(input) {
    const errors = [];
    const out = {};
    if (!input || typeof input !== 'object') return { casts: out, errors: ['not an object'] };
    const casts = input.casts && typeof input.casts === 'object' ? input.casts : input;
    for (const [id, val] of Object.entries(casts)) {
      if (!/^\d+$/.test(id)) { if (!['schema', 'name', 'playlists'].includes(id)) errors.push(`skip key ${id}`); continue; }
      const rawSongs = Array.isArray(val) ? val : (val && Array.isArray(val.songs) ? val.songs : null);
      if (!rawSongs) { errors.push(`cast ${id}: no songs`); continue; }
      const songs = [];
      rawSongs.forEach((s, i) => {
        const n = normSong(s);
        if (n) songs.push(n); else errors.push(`cast ${id} #${i + 1}: needs title and start`);
      });
      songs.sort((a, b) => a.start - b.start);
      const cast = { songs };
      if (val && !Array.isArray(val) && val.title) cast.title = String(val.title);
      out[id] = cast;
    }
    return { casts: out, errors };
  }

  /** Your own edits win over subscribed sources; earlier sources win over later ones. */
  function resolveCast(id, own, sources) {
    if (own && own[id]) return { cast: own[id], from: 'own' };
    for (const src of sources || []) {
      if (src && src.casts && src.casts[id]) return { cast: src.casts[id], from: src.url };
    }
    return null;
  }

  /** Index of the song playing at time t (start <= t < end, or before the next start). */
  function songAt(songs, t) {
    let idx = -1;
    for (let i = 0; i < songs.length; i++) {
      if (songs[i].start <= t + 0.5) idx = i; else break;
    }
    if (idx < 0) return -1;
    const s = songs[idx];
    if (s.end !== undefined && t >= s.end) return -1;
    return idx;
  }

  /**
   * What to do at time t while `item` (a song) is the active target.
   * mode: "stop" | "continue" | "queue"
   * repeat: "off" | "all" (loop the playlist) | "one" (loop this song)
   * returns "none" | "pause" | "next" | "first" (back to the playlist's top) | "again" (replay this song)
   */
  function endAction(item, t, mode, hasNext, repeat = 'off') {
    if (!item || item.end === undefined) return 'none';
    if (t < item.end) return 'none';
    if (repeat === 'one') return 'again';
    if (mode === 'continue') return 'none';
    if (mode === 'queue') {
      if (hasNext) return 'next';
      if (repeat === 'all') return 'first';
    }
    return 'pause';
  }

  const REPEATS = ['off', 'all', 'one'];
  /** Click cycle of the repeat button: off -> all -> one -> off */
  function nextRepeat(r) { return REPEATS[(REPEATS.indexOf(r) + 1) % REPEATS.length]; }

  /**
   * Move items[i] by d (-1 up, +1 down) in place and return the new index of
   * the "current" position `pos` so it keeps pointing at the same song.
   */
  function moveItem(items, pos, i, d) {
    const j = i + d;
    if (i < 0 || j < 0 || i >= items.length || j >= items.length) return pos;
    [items[i], items[j]] = [items[j], items[i]];
    if (pos === i) return j;
    if (pos === j) return i;
    return pos;
  }

  /**
   * Move items[from] so it ends up at index `to` (drag and drop) in place,
   * and return where the current position `pos` went.
   */
  function reorder(items, pos, from, to) {
    const n = items.length;
    if (from < 0 || from >= n || to < 0 || to >= n || from === to) return pos;
    const [x] = items.splice(from, 1);
    items.splice(to, 0, x);
    if (pos === from) return to;
    if (from < pos && pos <= to) return pos - 1;
    if (to <= pos && pos < from) return pos + 1;
    return pos;
  }

  /**
   * Index of the playlist item that is playing now: the current item, if it
   * belongs to this CAST and the playhead is inside it. Otherwise -1.
   */
  function playlistNow(items, pos, castId, t) {
    const it = items[pos];
    if (!it || it.castId !== castId || !Number.isFinite(t)) return -1;
    if (t < it.start - 0.5) return -1;
    if (it.end !== undefined && t >= it.end) return -1;
    return pos;
  }

  /** "Previous" button: restart the song if more than 3 s in, else go back one. */
  function prevIndex(pos, t, start) {
    if (pos < 0) return 0;
    if (Number.isFinite(t) && Number.isFinite(start) && t - start > 3) return pos;
    return Math.max(0, pos - 1);
  }

  /** Remove items[i] and return the adjusted current position. */
  function removeItem(items, pos, i) {
    if (i < 0 || i >= items.length) return pos;
    items.splice(i, 1);
    if (pos > i) return pos - 1;
    if (pos === i) return i - 1; // continue with the song that moved into this slot
    return pos;
  }

  function normPlaylistItem(x) {
    if (!x || !/^\d+$/.test(String(x.castId || ''))) return null;
    const s = normSong(x);
    if (!s) return null;
    const it = { castId: String(x.castId), ...s };
    if (x.castTitle) it.castTitle = String(x.castTitle);
    return it;
  }

  /** Validate saved playlists: [{ id, name, items, updated }] */
  function normalizePlaylists(list) {
    if (!Array.isArray(list)) return [];
    const seen = new Set();
    const out = [];
    for (const p of list) {
      if (!p || typeof p !== 'object') continue;
      const name = String(p.name || '').trim();
      if (!name) continue;
      let id = String(p.id || '');
      if (!id || seen.has(id)) id = newId();
      seen.add(id);
      const items = (Array.isArray(p.items) ? p.items : []).map(normPlaylistItem).filter(Boolean);
      out.push({ id, name, items, updated: Number(p.updated) || Date.now() });
    }
    return out;
  }

  function newId() {
    return 'pl-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
  }

  /** Same songs in the same order? (used to show "unsaved changes") */
  function sameItems(a, b) {
    if (!a || !b || a.length !== b.length) return false;
    return a.every((x, i) => x.castId === b[i].castId && x.start === b[i].start && x.end === b[i].end && x.title === b[i].title);
  }

  // A ready-made subscription for trying the extension out (2 CASTs by 25-san).
  const SAMPLE = { url: 'https://kackey.github.io/spoon-setlists/25-san.json', castId: '7059213' };

  /** Load a subscription URL. Never throws: failures come back as { error }. */
  async function fetchSource(url, fetchImpl) {
    const f = fetchImpl || fetch;
    try {
      const res = await f(url, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      const { casts, errors } = normalizeData(json);
      return { url, name: json.name || '', casts, fetchedAt: Date.now(), error: null, warnings: errors.slice(0, 5) };
    } catch (e) {
      return { url, casts: {}, fetchedAt: Date.now(), error: String((e && e.message) || e) };
    }
  }

  /** Add (or refresh) a subscription in a sources list; returns the new list. */
  function upsertSource(sources, src) {
    const list = (sources || []).slice();
    const i = list.findIndex((s) => s.url === src.url);
    if (i >= 0) list[i] = src; else list.push(src);
    return list;
  }

  function exportData(own, name, playlists) {
    const out = { schema: SCHEMA, name: name || 'my setlists', casts: own || {} };
    if (playlists && playlists.length) out.playlists = playlists;
    return out;
  }

  const api = { SCHEMA, parseTime, formatTime, castIdFromPath, timeFromHash, normSong, normalizeData, resolveCast, songAt, endAction, exportData, nextRepeat, moveItem, reorder, removeItem, playlistNow, prevIndex, normalizePlaylists, newId, sameItems, SAMPLE, fetchSource, upsertSource };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SCJ = api;
})(typeof self !== 'undefined' ? self : this);
