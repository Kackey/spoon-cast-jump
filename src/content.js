// Panel shown on spooncast.net. Talks to src/hook.js (page world) via postMessage.
(() => {
  if (window.__scjContent) return;
  window.__scjContent = true;

  const L = self.SCJ;
  const TAG = '__scj';
  // After the extension is reloaded or updated, this copy of the script keeps
  // running in tabs that were already open, but chrome.* calls then throw
  // "Extension context invalidated". Detect that and shut this copy down quietly.
  let dead = false;
  const timers = [];
  const alive = () => { try { return !dead && !!(chrome.runtime && chrome.runtime.id); } catch (e) { return false; } };
  function shutdown() {
    if (dead) return;
    dead = true;
    timers.forEach(clearInterval);
    window.removeEventListener('message', onMessage);
    window.removeEventListener('hashchange', onHash);
    try { host.remove(); } catch (e) { /* already gone */ }
  }
  // Safe wrappers around chrome.storage.local: never throw, resolve to {} when the context is gone.
  const store = {
    async get(keys) { if (!alive()) { shutdown(); return {}; } try { return await chrome.storage.local.get(keys); } catch (e) { shutdown(); return {}; } },
    async set(obj) { if (!alive()) { shutdown(); return; } try { await chrome.storage.local.set(obj); } catch (e) { shutdown(); } },
    async remove(keys) { if (!alive()) { shutdown(); return; } try { await chrome.storage.local.remove(keys); } catch (e) { shutdown(); } }
  };

  // ---------- state ----------
  let data = { own: {}, sources: [], queue: { items: [], pos: -1 }, playlists: [], settings: { lang: 'auto', collapsed: false, repeat: 'off', tipsDone: false } };
  let t = (k) => k;
  let castId = null;
  let resolved = null;        // { cast, from }
  let player = { ready: false, t: 0, dur: NaN, paused: true };
  let target = null;          // { start, end?, queuePos? } the song we jumped to
  let editing = false;
  let form = null;            // { idx|null, title, artist, start, end }
  let blocked = false;
  let plForm = null;          // { mode: 'new'|'rename', name } while naming a playlist
  let confirmDel = null;      // playlist id waiting for a second click
  
  const send = (op, extra = {}) => window.postMessage({ [TAG]: 'cmd', op, ...extra }, '*');

  async function load() {
    const got = await store.get(['own', 'sources', 'queue', 'playlists', 'settings']);
    data.own = got.own || {};
    data.sources = got.sources || [];
    data.queue = got.queue || { items: [], pos: -1 };
    data.playlists = L.normalizePlaylists(got.playlists);
    data.settings = Object.assign({ lang: 'auto', collapsed: false, repeat: 'off', tipsDone: false }, got.settings || {});
    t = self.SCJ_I18N.makeT(data.settings.lang);
  }
  const save = (key) => store.set({ [key]: data[key] });

  chrome.storage.onChanged.addListener(async (changes, area) => {
    if (area !== 'local' || !alive()) return;
    await load();
    resolve();
    render();
  });

  function resolve() {
    resolved = castId ? L.resolveCast(castId, data.own, data.sources) : null;
  }
  const songs = () => (resolved ? resolved.cast.songs : []);

  // ---------- playback ----------
  function jumpTo(song, queuePos) {
    // "armed" turns true once playback actually reaches the start; until then
    // states from before the seek (e.g. t=0 on a fresh page) are ignored.
    target = { start: song.start, end: song.end, queuePos, armed: false, since: Date.now() };
    blocked = false;
    send('seek', { t: Math.max(0, song.start), play: true });
    if (queuePos !== undefined) { data.queue.pos = queuePos; save('queue'); }
    else if (data.queue.pos !== -1) { data.queue.pos = -1; save('queue'); } // played from the song list: leave the playlist
    render();
  }

  function playQueueItem(pos) {
    const item = data.queue.items[pos];
    if (!item) return;
    if (item.castId === castId) return jumpTo(item, pos);
    data.queue.pos = pos;
    store.set({ queue: data.queue, pending: { castId: item.castId, start: item.start, end: item.end, queuePos: pos } })
      .then(() => location.assign(location.pathname.replace(/\/cast\/\d+.*/, `/cast/${item.castId}`)));
  }

  function onState(s) {
    if (s.blocked) { blocked = true; renderStatus(); return; }
    player = s;
    if (s.ready && !s.paused) blocked = false;
    if (target && s.ready && !target.armed) {
      if (Math.abs(s.t - target.start) < 3) target.armed = true;
      else if (Date.now() - target.since > 60000) target = null;
    }
    if (target && s.ready && target.armed) {
      const away = s.t < target.start - 3 || (target.end !== undefined && s.t > target.end + 3);
      if (away) {
        target = null;
      } else {
        const hasNext = target.queuePos !== undefined && target.queuePos + 1 < data.queue.items.length;
        // Fixed rule: a song picked from the song list keeps playing past its end;
        // a song played from the playlist moves on to the next one (and stops after the last).
        const mode = target.queuePos !== undefined ? 'queue' : 'continue';
        const act = L.endAction(target, s.t, mode, hasNext, data.settings.repeat);
        if (act === 'pause') { send('pause'); target = null; }
        else if (act === 'next') { const p = target.queuePos + 1; target = null; playQueueItem(p); }
        else if (act === 'first') { target = null; playQueueItem(0); }
        else if (act === 'again') { const tg = target; target = null; if (tg.queuePos !== undefined) playQueueItem(tg.queuePos); else jumpTo(tg); }
      }
    }
    renderProgress();
  }

  function onMessage(e) {
    if (e.source !== window || !e.data || e.data[TAG] !== 'state') return;
    if (!alive()) { shutdown(); return; }
    onState(e.data);
  }
  window.addEventListener('message', onMessage);

  // ---------- data edits ----------
  function ensureOwn() {
    if (!castId) return null;
    if (!data.own[castId]) {
      const base = resolved ? JSON.parse(JSON.stringify(resolved.cast)) : { songs: [] };
      data.own[castId] = base;
    }
    return data.own[castId];
  }

  function saveForm() {
    const start = L.parseTime(form.start);
    const end = form.end === '' ? null : L.parseTime(form.end);
    if (!form.title.trim()) return alertMsg(t('needTitle'));
    if (start === null || (form.end !== '' && end === null)) return alertMsg(t('badTime'));
    const song = L.normSong({ title: form.title, artist: form.artist, start, end });
    const own = ensureOwn();
    if (form.idx === null) own.songs.push(song); else own.songs[form.idx] = song;
    own.songs.sort((a, b) => a.start - b.start);
    if (!own.title) own.title = pageTitle();
    form = null;
    save('own');
  }

  function deleteSong(i) {
    const own = ensureOwn();
    own.songs.splice(i, 1);
    save('own');
  }

  const pageTitle = () => (document.title || '').replace(/\s*-\s*Spoon Radio\s*$/, '').trim();

  // ---------- UI ----------
  const host = document.createElement('div');
  host.id = 'scj-host';
  const root = host.attachShadow({ mode: 'open' });
  // Keep typing in the panel from reaching Spoon's own keyboard shortcuts.
  for (const ev of ['keydown', 'keyup', 'keypress']) host.addEventListener(ev, (e) => e.stopPropagation());
  let msgTimer = null;

  function h(tag, attrs = {}, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'class') el.className = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (v !== false && v !== null && v !== undefined) el.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat()) if (kid !== null && kid !== undefined && kid !== false) el.append(kid);
    return el;
  }

  // The message survives re-renders until it expires.
  let msg = { text: '', until: 0 };
  // Inline SVG icons (fixed strings, so innerHTML is safe here).
  const ICONS = {
    prev: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="5" width="2.6" height="14" rx="1"/><path d="M19 5.6v12.8a1 1 0 0 1-1.5.86L8.6 13.1a1.3 1.3 0 0 1 0-2.2l8.9-6.16A1 1 0 0 1 19 5.6z"/></svg>',
    next: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="16.4" y="5" width="2.6" height="14" rx="1"/><path d="M5 5.6v12.8a1 1 0 0 0 1.5.86l8.9-6.16a1.3 1.3 0 0 0 0-2.2L6.5 4.74A1 1 0 0 0 5 5.6z"/></svg>',
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4.8v14.4a1 1 0 0 0 1.5.86l11-7.2a1 1 0 0 0 0-1.72l-11-7.2A1 1 0 0 0 8 4.8z"/></svg>',
    pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1.2"/><rect x="14" y="5" width="4" height="14" rx="1.2"/></svg>',
    add: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 7.6v8.8M7.6 12h8.8" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>',
    // repeat / repeat_one: Material Icons by Google, Apache License 2.0
    repeat: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4z"/></svg>',
    repeatOne: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4zm-4-2V9h-1l-2 1v1h1.5v4H13z"/></svg>',
    eq: '<svg class="eq" viewBox="0 0 16 16" aria-hidden="true"><rect class="b1" x="1.5" y="4" width="3" height="10" rx="1"/><rect class="b2" x="6.5" y="2" width="3" height="12" rx="1"/><rect class="b3" x="11.5" y="6" width="3" height="8" rx="1"/></svg>'
  };
  const icon = (name, cls = 'ic') => { const sp = document.createElement('span'); sp.className = cls; sp.innerHTML = ICONS[name]; return sp; };
  const npBadge = () => h('span', { class: 'np', title: t('nowPlaying') }, icon('eq', 'npi'), h('span', { class: 'npt' }, t('nowPlaying')));

  function alertMsg(text) {
    msg = { text, until: Date.now() + 3000 };
    const box = root.querySelector('.msg');
    if (box) box.textContent = text;
    clearTimeout(msgTimer);
    msgTimer = setTimeout(() => { msg.text = ''; const b = root.querySelector('.msg'); if (b) b.textContent = ''; }, 3000);
  }

  function jumpLink(start) {
    const prefix = location.pathname.replace(/\/cast\/.*/, '');
    return `${location.origin}${prefix}/cast/${castId}#t=${L.formatTime(start)}`;
  }

  function songRow(s, i) {
    const row = h('li', { class: 'song', 'data-i': i },
      h('button', { class: 'link', title: t('copyLink'), 'aria-label': t('copyLink'), onclick: () => navigator.clipboard.writeText(jumpLink(s.start)).then(() => alertMsg(t('copied'))) }, '🔗'),
      h('button', { class: 'time', title: t('jump'), onclick: () => jumpTo(s) }, L.formatTime(s.start)),
      h('div', { class: 'name', onclick: () => jumpTo(s) },
        h('div', { class: 'title' }, s.title),
        h('div', { class: 'sub3' }, npBadge(), s.artist ? h('span', { class: 'artist' }, s.artist) : null)),
      editing
        ? h('span', { class: 'acts' },
            h('button', { title: t('edit'), onclick: () => { form = { idx: i, title: s.title, artist: s.artist, start: L.formatTime(s.start), end: s.end !== undefined ? L.formatTime(s.end) : '' }; render(); } }, '✎'),
            h('button', { title: t('remove'), onclick: () => deleteSong(i) }, '🗑'))
        : h('span', { class: 'acts' },
            h('button', { class: 'addpl', title: t('add'), 'aria-label': t('add'), onclick: () => { data.queue.items.push({ castId, castTitle: resolved.cast.title || pageTitle(), ...s }); save('queue'); } }, icon('add')))
    );
    return row;
  }

  function formView() {
    const nowBtn = (key) => h('button', { class: 'now', onclick: () => { form[key] = L.formatTime(player.t); render(); } }, t('now'));
    const input = (key, ph) => h('input', { value: form[key], placeholder: ph, oninput: (e) => { form[key] = e.target.value; } });
    return h('div', { class: 'form' },
      input('title', t('title')),
      input('artist', t('artist')),
      h('div', { class: 'timerow' }, h('label', {}, t('start')), input('start', '0:00'), nowBtn('start')),
      h('div', { class: 'timerow' }, h('label', {}, t('end')), input('end', '—'), nowBtn('end')),
      h('div', { class: 'btns' },
        h('button', { class: 'primary', onclick: saveForm }, t('save')),
        h('button', { onclick: () => { form = null; render(); } }, t('cancel'))));
  }

  // ---------- playlist (the list being played) and saved playlists ----------
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const loadedFrom = () => (data.queue.playlistId ? data.playlists.find((p) => p.id === data.queue.playlistId) : null);

  function savePlaylist(asNew) {
    const q = data.queue;
    const cur = loadedFrom();
    if (!asNew && cur) {
      cur.items = clone(q.items); cur.updated = Date.now();
    } else {
      const name = (plForm && plForm.name || '').trim();
      if (!name) return alertMsg(t('needName'));
      const p = { id: L.newId(), name, items: clone(q.items), updated: Date.now() };
      data.playlists.unshift(p);
      q.playlistId = p.id;
    }
    plForm = null;
    store.set({ playlists: data.playlists, queue: q }).then(() => alertMsg(t('plSaved')));
  }

  function loadPlaylist(p, play) {
    data.queue = { items: clone(p.items), pos: -1, playlistId: p.id };
    if (play && p.items.length) { playQueueItem(0); return; }
    save('queue');
    alertMsg(t('plLoaded'));
  }

  function deletePlaylist(p) {
    if (confirmDel !== p.id) { confirmDel = p.id; render(); setTimeout(() => { if (confirmDel === p.id) { confirmDel = null; render(); } }, 4000); return; }
    confirmDel = null;
    data.playlists = data.playlists.filter((x) => x.id !== p.id);
    if (data.queue.playlistId === p.id) delete data.queue.playlistId;
    store.set({ playlists: data.playlists, queue: data.queue }).then(() => alertMsg(t('plDeleted')));
  }

  // Drag a song by its "≡" grip to a new place. Pointer events work with mouse, pen and touch.
  function startDrag(e, from) {
    e.preventDefault();
    const grip = e.currentTarget;
    const ol = grip.closest('ol');
    const lis = [...ol.children];
    const li = lis[from];
    let to = from;
    li.classList.add('dragging');
    grip.setPointerCapture(e.pointerId);
    const mark = () => {
      lis.forEach((x) => x.classList.remove('drop-before', 'drop-after'));
      if (to === from) return;
      if (to > from) lis[to].classList.add('drop-after'); else lis[to].classList.add('drop-before');
    };
    const move = (ev) => {
      const y = ev.clientY;
      const r = ol.getBoundingClientRect();
      if (y < r.top + 24) ol.scrollTop -= 10; else if (y > r.bottom - 24) ol.scrollTop += 10;
      let ins = lis.length; // insertion slot among the original rows
      for (let k = 0; k < lis.length; k++) {
        const b = lis[k].getBoundingClientRect();
        if (y < b.top + b.height / 2) { ins = k; break; }
      }
      to = Math.max(0, Math.min(lis.length - 1, ins > from ? ins - 1 : ins));
      mark();
    };
    const done = (ev) => {
      grip.removeEventListener('pointermove', move);
      grip.removeEventListener('pointerup', done);
      grip.removeEventListener('pointercancel', done);
      li.classList.remove('dragging');
      lis.forEach((x) => x.classList.remove('drop-before', 'drop-after'));
      if (ev.type === 'pointerup' && to !== from) {
        data.queue.pos = L.reorder(data.queue.items, data.queue.pos, from, to);
        save('queue');
      }
    };
    grip.addEventListener('pointermove', move);
    grip.addEventListener('pointerup', done);
    grip.addEventListener('pointercancel', done);
  }

  function queueView() {
    const q = data.queue;
    const cur = loadedFrom();
    const dirty = cur && !L.sameItems(cur.items, q.items);
    const box = h('section', { class: 'queue' },
      h('h3', {}, `${t('queue')} (${q.items.length})`,
        cur ? h('span', { class: 'sub2' }, ` · ${cur.name}${dirty ? ` (${t('unsaved')})` : ''}`) : null));
    if (!q.items.length) {
      box.append(h('p', { class: 'hint' }, t('upNextEmpty')));
      return box;
    }
    const setPos = (p) => { q.pos = p; save('queue'); };
    box.append(h('ol', {}, q.items.map((it, i) =>
      h('li', { class: i === q.pos ? 'cur' : '' },
        h('button', { class: 'mini del', title: t('remove'), onclick: () => setPos(L.removeItem(q.items, q.pos, i)) }, '×'),
        h('span', { class: 'num' }, String(i + 1)),
        h('span', { class: 'npq', title: t('nowPlaying') }, icon('eq', 'npi')),
        h('button', { class: 'name', onclick: () => playQueueItem(i) },
          h('span', { class: 'title' }, it.title),
          h('span', { class: 'artist' }, `${it.artist ? ' / ' + it.artist : ''}${it.castId !== castId ? ' · #' + it.castId : ''}`)),
        h('button', { class: 'grip', title: t('drag'), 'aria-label': t('drag'),
          onpointerdown: (e) => startDrag(e, i),
          onkeydown: (e) => {
            const d = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
            if (!d) return;
            e.preventDefault();
            const j = i + d;
            if (j < 0 || j >= q.items.length) return;
            setPos(L.reorder(q.items, q.pos, i, j));
            setTimeout(() => { const g = root.querySelectorAll('.queue .grip')[j]; if (g) g.focus(); }, 50);
          } }, '≡')))));
    box.append(transportView());
    const clearBtn = h('button', { onclick: () => { data.queue = { items: [], pos: -1 }; plForm = null; save('queue'); } }, t('clear'));
    if (plForm) {
      box.append(h('div', { class: 'btns' },
        h('input', { class: 'plname', value: plForm.name, placeholder: t('plName'), oninput: (e) => { plForm.name = e.target.value; }, onkeydown: (e) => { if (e.key === 'Enter') savePlaylist(true); } }),
        h('button', { class: 'primary', onclick: () => savePlaylist(true) }, t('save')),
        h('button', { onclick: () => { plForm = null; render(); } }, t('cancel'))));
    } else {
      box.append(h('div', { class: 'btns' },
        clearBtn,
        h('span', { class: 'grow' }),
        cur ? h('button', { disabled: !dirty, onclick: () => savePlaylist(false) }, t('overwritePl')) : null,
        h('button', { onclick: () => { plForm = { name: cur ? `${cur.name} 2` : '' }; render(); const el = root.querySelector('.plname'); if (el) el.focus(); } }, cur ? t('saveAsPl') : t('savePl'))));
    }
    return box;
  }

  // ---------- player controls under the playlist ----------
  const isPlaying = () => player.ready && !player.paused;

  function doPrev() {
    const q = data.queue;
    if (!q.items.length) return;
    const cur = q.items[q.pos];
    const inSong = cur && L.playlistNow(q.items, q.pos, castId, player.t) === q.pos;
    playQueueItem(L.prevIndex(q.pos, inSong ? player.t : NaN, cur ? cur.start : NaN));
  }

  function doNext() {
    const q = data.queue;
    if (q.pos + 1 < q.items.length) playQueueItem(q.pos + 1);
    else if (data.settings.repeat === 'all' && q.items.length) playQueueItem(0);
  }

  function doPlayPause() {
    const q = data.queue;
    if (isPlaying()) { send('pause'); return; }
    if (q.pos < 0 || !q.items[q.pos]) { if (q.items.length) playQueueItem(0); else send('play'); return; }
    // Resume where we are if we are still inside the current song; otherwise start it.
    if (L.playlistNow(q.items, q.pos, castId, player.t) === q.pos) {
      const it = q.items[q.pos];
      target = { start: it.start, end: it.end, queuePos: q.pos, armed: true, since: Date.now() };
      send('play');
    } else {
      playQueueItem(q.pos);
    }
  }

  function transportView() {
    const q = data.queue;
    const b = (cls, title, onclick, ...kids) => h('button', { class: `tp ${cls}`, title, 'aria-label': title, onclick }, ...kids);
    return h('div', { class: 'transport' },
      h('span', { class: 'tp-spacer' }),
      b('prev', t('prev'), doPrev, icon('prev')),
      b('pp', isPlaying() ? t('pause') : t('play'), doPlayPause, icon('play', 'ic i-play'), icon('pause', 'ic i-pause')),
      b('next', t('next'), doNext, icon('next')),
      repeatButton());
  }

  function repeatButton() {
    const r = data.settings.repeat || 'off';
    const title = t(r === 'one' ? 'repeatOne' : r === 'all' ? 'repeatAll' : 'repeatOff');
    return h('button', { class: `tp repeat r-${r}`, title, 'aria-label': title, 'aria-pressed': r !== 'off' ? 'true' : 'false',
      onclick: () => { data.settings.repeat = L.nextRepeat(r); save('settings'); } },
      icon(r === 'one' ? 'repeatOne' : 'repeat'));
  }

  function playlistsView() {
    const box = h('section', { class: 'saved' }, h('h3', {}, `${t('playlists')} (${data.playlists.length})`));
    if (!data.playlists.length) { box.append(h('p', { class: 'hint' }, t('plNone'))); return box; }
    box.append(h('ul', {}, data.playlists.map((p) =>
      h('li', { class: data.queue.playlistId === p.id ? 'cur' : '' },
        h('button', { class: 'name', title: t('plPlay'), onclick: () => loadPlaylist(p, true) },
          h('span', { class: 'title' }, p.name),
          h('span', { class: 'artist' }, ` ${p.items.length}${t('songsUnit')}`)),
        h('button', { class: 'mini', title: t('plPlay'), onclick: () => loadPlaylist(p, true) }, '▶'),
        h('button', { class: 'mini', title: t('plEdit'), onclick: () => loadPlaylist(p, false) }, '✎'),
        confirmDel === p.id
          ? h('button', { class: 'mini danger', onclick: () => deletePlaylist(p) }, t('plDeleteQ'))
          : h('button', { class: 'mini', title: t('remove'), onclick: () => deletePlaylist(p) }, '🗑')))));
    return box;
  }

  // ---------- first-run help ----------
  const openGuide = () => { if (!alive()) { shutdown(); return; } chrome.runtime.sendMessage({ op: 'welcome' }).catch(() => {}); };

  function tipsView() {
    if (data.settings.tipsDone || editing) return null;
    return h('div', { class: 'tips' },
      h('strong', {}, `👋 ${t('tipHead')}`),
      h('ol', {}, h('li', {}, t('tip1')), h('li', {}, t('tip2')), h('li', {}, t('tip3'))),
      h('div', { class: 'tipbtns' },
        h('button', { class: 'linkish', onclick: openGuide }, t('tipMore')),
        h('button', { class: 'primary', onclick: () => { data.settings.tipsDone = true; save('settings'); } }, t('tipOk'))));
  }

  async function trySample() {
    const src = await L.fetchSource(L.SAMPLE.url);
    if (src.error) { alertMsg(`${t('sampleFail')}: ${src.error}`); return; }
    data.sources = L.upsertSource(data.sources, src);
    await store.set({ sources: data.sources });
    if (castId !== L.SAMPLE.castId && !src.casts[castId]) {
      alertMsg(t('sampleAdded'));
      setTimeout(() => location.assign(location.pathname.replace(/\/cast\/\d+.*/, `/cast/${L.SAMPLE.castId}`)), 1200);
    }
  }

  function emptyView() {
    const hasSample = data.sources.some((s) => s.url === L.SAMPLE.url);
    return h('div', { class: 'empty' },
      h('p', {}, t('noSongs')),
      h('p', { class: 'hint0' }, t('noSongsHow')),
      h('div', { class: 'emptybtns' },
        h('button', { class: 'addbtn0', onclick: () => { editing = true; form = { idx: null, title: '', artist: '', start: L.formatTime(player.t), end: '' }; render(); } }, `✎ ${t('addMine')}`),
        hasSample ? null : h('button', { class: 'primary', onclick: trySample }, `♪ ${t('trySample')}`)));
  }

  // Lists that scroll on their own; their positions survive re-renders.
  const SCROLLERS = ['.songs', '.queue ol', '.saved ul'];

  function render() {
    if (dead) return;
    const keep = SCROLLERS.map((sel) => { const el = root.querySelector(sel); return el ? el.scrollTop : 0; });
    root.textContent = '';
    root.append(h('style', {}, CSS));
    if (!castId) { host.remove(); return; }
    if (!host.isConnected) document.documentElement.append(host);

    if (data.settings.collapsed) {
      const n = songs().length;
      root.append(h('button', { class: 'pill', onclick: () => { data.settings.collapsed = false; save('settings'); } }, `♪ ${t('open')}${n ? ` (${n})` : ''}`));
      return;
    }

    const list = songs();
    const fromLabel = resolved ? (resolved.from === 'own' ? t('own') : t('fromSource')) : '';
    const panel = h('div', { class: 'panel' },
      h('header', {},
        h('strong', {}, `♪ ${t('songs')}`),
        h('span', { class: 'sub' }, fromLabel),
        h('span', { class: 'grow' }),
        h('button', { title: editing ? t('done') : (resolved && resolved.from !== 'own' ? t('editCopy') : t('edit')), onclick: () => { editing = !editing; form = null; render(); } }, editing ? t('done') : '✎'),
        h('button', { title: t('help'), 'aria-label': t('help'), onclick: () => { data.settings.tipsDone = false; save('settings'); } }, '?'),
        h('button', { title: t('settings'), onclick: () => { if (!alive()) { shutdown(); return; } chrome.runtime.sendMessage({ op: 'options' }).catch(() => {}); } }, '⚙'),
        h('button', { title: t('collapse'), onclick: () => { data.settings.collapsed = true; save('settings'); } }, '–')),
      h('div', { class: 'status' }),
      tipsView(),
      h('div', { class: 'body' },
        h('div', { class: 'col left' },
          list.length ? h('ul', { class: 'songs' }, list.map(songRow)) : (editing ? h('p', { class: 'empty' }, t('noSongs')) : emptyView()),
          editing ? (form ? formView() : h('button', { class: 'addbtn', onclick: () => { form = { idx: null, title: '', artist: '', start: L.formatTime(player.t), end: '' }; render(); } }, `＋ ${t('addSong')}`)) : null),
        h('div', { class: 'col right' },
          queueView(),
          playlistsView())),
      h('div', { class: 'msg' }, Date.now() < msg.until ? msg.text : ''));
    root.append(panel);
    SCROLLERS.forEach((sel, k) => { const el = root.querySelector(sel); if (el && keep[k]) el.scrollTop = keep[k]; });
    renderStatus();
    renderProgress();
  }

  function renderStatus() {
    const box = root.querySelector('.status');
    if (!box) return;
    box.textContent = blocked ? t('blocked') : (!player.ready && songs().length ? t('noAudio') : '');
  }

  function renderProgress() {
    renderStatus();
    const list = songs();
    const cur = player.ready ? L.songAt(list, player.t) : -1;
    root.querySelectorAll('li.song').forEach((li) => li.classList.toggle('playing', Number(li.dataset.i) === cur));
    const q = data.queue;
    const qNow = player.ready ? L.playlistNow(q.items, q.pos, castId, player.t) : -1;
    root.querySelectorAll('.queue ol > li').forEach((li, i) => li.classList.toggle('nowp', i === qNow));
    const panel = root.querySelector('.panel');
    if (panel) panel.classList.toggle('is-playing', isPlaying());
    const pp = root.querySelector('.tp.pp');
    if (pp) { const lbl = isPlaying() ? t('pause') : t('play'); pp.title = lbl; pp.setAttribute('aria-label', lbl); }
    const nx = root.querySelector('.tp.next');
    if (nx) nx.disabled = !(q.pos + 1 < q.items.length || (data.settings.repeat === 'all' && q.items.length > 0));
  }

  const CSS = `
    :host { all: initial; }
    * { box-sizing: border-box; font-family: system-ui, -apple-system, "Hiragino Sans", sans-serif; }
    .pill, .panel { position: fixed; right: 16px; bottom: 16px; z-index: 2147483646; }
    .pill { background: #ff5b2e; color: #fff; border: 0; border-radius: 999px; padding: 8px 14px; font-size: 13px; cursor: pointer; box-shadow: 0 2px 8px rgba(0,0,0,.25); }
    .panel { width: min(720px, calc(100vw - 32px)); height: min(78vh, 640px); display: flex; flex-direction: column; background: #fff; color: #222; border-radius: 12px; box-shadow: 0 4px 20px rgba(0,0,0,.25); font-size: 13px; overflow: hidden; }
    header { display: flex; align-items: center; gap: 6px; padding: 8px 10px; background: #ff5b2e; color: #fff; flex: none; }
    header button { background: transparent; color: #fff; border: 0; cursor: pointer; font-size: 14px; padding: 2px 4px; }
    .sub { font-size: 11px; opacity: .85; } .grow { flex: 1; }
    .status { color: #b45309; font-size: 12px; padding: 0 10px; flex: none; }
    .status:not(:empty) { padding: 6px 10px; background: #fff7ed; }
    .body { flex: 1; min-height: 0; display: flex; }
    .col { min-width: 0; min-height: 0; display: flex; flex-direction: column; }
    .left { flex: 1.15; border-right: 1px solid #eee; }
    .right { flex: 1; }
    .songs { list-style: none; margin: 0; padding: 4px 0; overflow-y: auto; flex: 1; min-height: 0; }
    .song { display: flex; align-items: center; gap: 6px; padding: 5px 10px 5px 6px; }
    .song:hover { background: #fff3ee; }
    .song.playing { background: #ffe4d9; }
    .acts .addpl { color: #c2410c; display: inline-flex; padding: 2px; border-radius: 50%; }
    .acts .addpl:hover { background: #ffe4d9; }
    .acts .addpl svg { width: 20px; height: 20px; }
    .song .link { border: 0; background: transparent; cursor: pointer; padding: 2px; font-size: 13px; opacity: .6; flex: none; }
    .song .link:hover { opacity: 1; }
    .song .time { font-variant-numeric: tabular-nums; border: 1px solid #ffb39c; background: #fff; color: #c2410c; border-radius: 6px; padding: 2px 6px; cursor: pointer; min-width: 58px; }
    .song .name { flex: 1; cursor: pointer; min-width: 0; }
    .title { font-weight: 600; } .artist { color: #777; font-size: 11px; }
    .song .title, .song .artist { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .acts { white-space: nowrap; }
    .acts button { border: 0; background: transparent; cursor: pointer; padding: 2px 3px; font-size: 13px; }
    .empty { padding: 10px; color: #666; margin: 0; }
    .form { padding: 8px 10px; display: grid; gap: 6px; border-top: 1px solid #eee; flex: none; }
    .form input { width: 100%; padding: 4px 6px; border: 1px solid #ccc; border-radius: 6px; font-size: 13px; }
    .timerow { display: flex; gap: 6px; align-items: center; } .timerow label { width: 36px; }
    .btns { display: flex; gap: 6px; padding: 6px 10px; flex: none; }
    button.primary { background: #ff5b2e; color: #fff; border: 0; border-radius: 6px; padding: 4px 10px; cursor: pointer; }
    .btns button:not(.primary), .now, .addbtn { background: #f3f4f6; border: 0; border-radius: 6px; padding: 4px 10px; cursor: pointer; }
    .btns button:disabled { opacity: .4; cursor: default; }
    .addbtn { margin: 6px 10px; flex: none; }
    h3 { margin: 0; padding: 8px 10px 4px; font-size: 13px; flex: none; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .sub2 { font-weight: normal; color: #777; font-size: 12px; }
    .queue { flex: 1; min-height: 0; display: flex; flex-direction: column; }
    .saved { flex: 0 1 auto; max-height: 42%; min-height: 0; display: flex; flex-direction: column; border-top: 1px solid #eee; }
    .queue ol, .saved ul { list-style: none; margin: 0; padding: 0 6px; overflow-y: auto; min-height: 0; }
    .queue ol { flex: 1; }
    .queue li, .saved li { display: flex; align-items: center; gap: 2px; border-radius: 6px; position: relative; }
    .queue li.cur, .saved li.cur { background: #ffe4d9; }
    .queue li.dragging { opacity: .45; }
    .queue li.drop-before { box-shadow: inset 0 2px 0 #ff5b2e; }
    .queue li.drop-after { box-shadow: inset 0 -2px 0 #ff5b2e; }
    .grip { border: 0; background: transparent; cursor: grab; touch-action: none; padding: 4px 6px; font-size: 15px; color: #999; line-height: 1; }
    .grip:active { cursor: grabbing; }
    .grip:focus-visible { outline: 2px solid #ff5b2e; border-radius: 4px; }
    .mini.del { color: #999; padding: 4px 6px; }
    .mini.del:hover { color: #dc2626; }
    .num { width: 18px; color: #999; font-size: 11px; text-align: right; margin-right: 4px; font-variant-numeric: tabular-nums; flex: none; }
    li .name { flex: 1; min-width: 0; text-align: left; border: 0; background: transparent; cursor: pointer; padding: 4px 0; font-size: 12px; color: inherit; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .mini { border: 0; background: transparent; cursor: pointer; padding: 2px 4px; font-size: 12px; color: inherit; flex: none; }
    .mini.danger { background: #dc2626; color: #fff; border-radius: 4px; }
    .transport { display: grid; grid-template-columns: 1fr auto auto auto 1fr; justify-items: center; align-items: center; gap: 14px; padding: 8px 10px 4px; flex: none; border-top: 1px solid #eee; }
    .tp { border: 0; background: transparent; color: #333; cursor: pointer; width: 34px; height: 34px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; padding: 0; }
    .tp:hover { background: #fff3ee; } .tp:disabled { opacity: .3; cursor: default; background: transparent; }
    .tp.pp { width: 44px; height: 44px; background: #ff5b2e; color: #fff; box-shadow: 0 2px 6px rgba(255,91,46,.4); }
    .tp.pp:hover { background: #f04a1c; }
    .ic { display: inline-flex; } .ic svg { width: 20px; height: 20px; fill: currentColor; } .tp.pp .ic svg { width: 22px; height: 22px; }
    .tp.repeat { justify-self: start; margin-left: 6px; position: relative; color: #9ca3af; }
    .tp.repeat.r-all, .tp.repeat.r-one { color: #ff5b2e; }
    .tp.repeat .ic svg { width: 24px; height: 24px; }
    .tp.repeat.r-all::after, .tp.repeat.r-one::after { content: ''; position: absolute; bottom: 2px; left: 50%; width: 4px; height: 4px; margin-left: -2px; border-radius: 50%; background: #ff5b2e; }
    .tp.pp .i-pause { display: none; }
    .is-playing .tp.pp .i-pause { display: inline-flex; } .is-playing .tp.pp .i-play { display: none; }
    .sub3 { display: flex; align-items: center; gap: 6px; min-width: 0; }
    .np { display: none; align-items: center; gap: 3px; background: #ff5b2e; color: #fff; font-size: 10px; font-weight: 700; padding: 1px 6px 1px 4px; border-radius: 999px; flex: none; letter-spacing: .02em; }
    .song.playing .np { display: inline-flex; }
    .npi { display: inline-flex; } .npi svg { width: 11px; height: 11px; fill: currentColor; }
    .npq { display: none; width: 18px; margin-right: 4px; justify-content: flex-end; color: #ff5b2e; flex: none; }
    .npq .npi svg { width: 13px; height: 13px; }
    .queue li.nowp .num { display: none; } .queue li.nowp .npq { display: inline-flex; }
    .queue li.nowp { background: #ffe4d9; } .queue li.nowp .title { color: #c2410c; }
    .is-playing .eq rect { animation: scj-eq .9s ease-in-out infinite; transform-origin: 50% 100%; transform-box: fill-box; }
    .is-playing .eq .b2 { animation-delay: -.3s; } .is-playing .eq .b3 { animation-delay: -.6s; }
    @keyframes scj-eq { 0%, 100% { transform: scaleY(.35); } 50% { transform: scaleY(1); } }
    @media (prefers-reduced-motion: reduce) { .is-playing .eq rect { animation: none; } }
    .tips { flex: none; margin: 8px 10px 0; padding: 8px 12px; background: #fff7ed; border: 1px solid #ffd2c2; border-radius: 10px; font-size: 12px; }
    .tips ol { margin: 4px 0 6px; padding-left: 20px; } .tips li { margin: 2px 0; }
    .tipbtns { display: flex; justify-content: flex-end; gap: 8px; align-items: center; }
    .linkish { border: 0; background: transparent; color: #c2410c; cursor: pointer; text-decoration: underline; font-size: 12px; padding: 0; }
    .empty p { margin: 0 0 6px; } .hint0 { color: #777; font-size: 12px; }
    .emptybtns { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
    .addbtn0 { background: #f3f4f6; border: 0; border-radius: 6px; padding: 4px 10px; cursor: pointer; }
    .hint { margin: 0; padding: 0 10px 8px; color: #777; font-size: 12px; }
    .plname { flex: 1; min-width: 0; padding: 4px 6px; border: 1px solid #ccc; border-radius: 6px; font-size: 12px; }
    .msg { font-size: 12px; color: #15803d; padding: 0 10px; flex: none; }
    .msg:not(:empty) { padding: 4px 10px 8px; }
    @media (max-width: 640px) {
      .panel { height: 80vh; }
      .body { flex-direction: column; }
      .left { border-right: 0; border-bottom: 1px solid #eee; flex: 0 0 34%; }
      .right { flex: 1 1 0; }
    }
    @media (prefers-color-scheme: dark) {
      .panel { background: #1f1f1f; color: #eee; } .song:hover { background: #2a2220; }
      .song.playing, .queue li.cur, .saved li.cur { background: #4a2a1f; }
      .song .time { background: #1f1f1f; } .artist, .sub2, .hint { color: #aaa; }
      .btns button:not(.primary), .now, .addbtn { background: #333; color: #eee; } .form input, .plname { background: #2a2a2a; color: #eee; border-color: #444; }
      .acts .addpl { color: #ffb39c; } .acts .addpl:hover { background: #4a2a1f; }
      .tp { color: #eee; } .tp:hover { background: #2a2220; } .transport { border-color: #333; } .queue li.nowp { background: #4a2a1f; } .queue li.nowp .title { color: #ffb39c; }
      .status:not(:empty) { background: #3a2a10; } .tips { background: #2e2118; border-color: #5a3a2a; } .linkish { color: #ffb39c; } .hint0 { color: #aaa; } .addbtn0 { background: #333; color: #eee; } .left, .saved, .form { border-color: #333; }
    }`;

  // ---------- page tracking ----------
  async function onRoute() {
    const id = L.castIdFromPath(location.pathname);
    if (id === castId) return;
    castId = id;
    target = null; editing = false; form = null; blocked = false;
    resolve();
    render();
    if (!castId) return;
    send('state');
    const { pending } = await store.get('pending');
    if (pending && pending.castId === castId) {
      await store.remove('pending');
      jumpTo(pending, pending.queuePos);
      return;
    }
    const ht = L.timeFromHash(location.hash);
    if (ht !== null) jumpTo({ start: ht });
  }

  (async () => {
    await load();
    await onRoute();
    let last = location.href;
    timers.push(setInterval(() => {
      if (!alive()) { shutdown(); return; }
      if (location.href !== last) { last = location.href; onRoute(); }
    }, 500));
    window.addEventListener('hashchange', onHash);
  })();

  function onHash() {
    const ht = L.timeFromHash(location.hash);
    if (castId && ht !== null) jumpTo({ start: ht });
  }
})();
