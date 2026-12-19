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
      if (!/^\d+$/.test(id)) { if (id !== 'schema' && id !== 'name') errors.push(`skip key ${id}`); continue; }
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
   * returns "none" | "pause" | "next"
   */
  function endAction(item, t, mode, hasNext) {
    if (!item || item.end === undefined || mode === 'continue') return 'none';
    if (t < item.end) return 'none';
    if (mode === 'queue' && hasNext) return 'next';
    return 'pause';
  }

  function exportData(own, name) {
    return { schema: SCHEMA, name: name || 'my setlists', casts: own || {} };
  }

  const api = { SCHEMA, parseTime, formatTime, castIdFromPath, timeFromHash, normSong, normalizeData, resolveCast, songAt, endAction, exportData };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SCJ = api;
})(typeof self !== 'undefined' ? self : this);
