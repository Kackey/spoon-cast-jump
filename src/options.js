const L = self.SCJ;
const store = chrome.storage.local;
const $ = (id) => document.getElementById(id);
let t = (k) => k;

async function getAll() {
  const got = await store.get(['own', 'sources', 'settings', 'playlists']);
  return { own: got.own || {}, sources: got.sources || [], playlists: L.normalizePlaylists(got.playlists), settings: Object.assign({ mode: 'stop', lang: 'auto', collapsed: false }, got.settings || {}) };
}

async function fetchSource(url) {
  try {
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    const { casts, errors } = L.normalizeData(json);
    return { url, name: json.name || '', casts, fetchedAt: Date.now(), error: null, warnings: errors.slice(0, 5) };
  } catch (e) {
    return { url, casts: {}, fetchedAt: Date.now(), error: String(e.message || e) };
  }
}

async function render() {
  const d = await getAll();
  t = self.SCJ_I18N.makeT(d.settings.lang);
  for (const id of ['srcHead', 'srcHelp', 'srcAdd', 'plHead', 'ioHead', 'ioImport', 'ioExport', 'ioClear', 'langHead', 'langAuto']) $(id).textContent = t(id);
  $('h1').textContent = t('optTitle');
  document.title = t('optTitle');
  $('lang').value = d.settings.lang;
  $('ownCount').textContent = `${t('ownCount')}: ${Object.keys(d.own).length}`;

  const pl = $('plList');
  pl.textContent = '';
  if (!d.playlists.length) {
    const li = document.createElement('li'); li.className = 'meta'; li.textContent = t('plNone'); pl.append(li);
  }
  d.playlists.forEach((p) => {
    const li = document.createElement('li');
    li.className = 'src';
    li.innerHTML = '<div class="row"><input type="text" class="plname"><button class="ren"></button><button class="del"></button></div><div class="meta"></div>';
    const input = li.querySelector('.plname');
    input.value = p.name;
    const casts = [...new Set(p.items.map((x) => '#' + x.castId))].join(' ');
    li.querySelector('.meta').textContent = `${p.items.length}${t('songsUnit')} · ${casts} · ${new Date(p.updated).toLocaleString()}`;
    const ren = li.querySelector('.ren'); ren.textContent = t('plRename');
    ren.onclick = async () => {
      const name = input.value.trim(); if (!name) return;
      const cur = await getAll(); const x = cur.playlists.find((y) => y.id === p.id); if (!x) return;
      x.name = name; x.updated = Date.now(); await store.set({ playlists: cur.playlists }); render();
    };
    const del = li.querySelector('.del'); del.textContent = t('srcRemove');
    del.onclick = async () => {
      if (!confirm(`${t('plConfirm')}\n${p.name}`)) return;
      const cur = await getAll(); await store.set({ playlists: cur.playlists.filter((y) => y.id !== p.id) }); render();
    };
    pl.append(li);
  });

  const ul = $('srcList');
  ul.textContent = '';
  d.sources.forEach((s, i) => {
    const li = document.createElement('li');
    li.className = 'src';
    const n = Object.keys(s.casts || {}).length;
    li.innerHTML = '<div class="url"></div><div class="meta"></div><div class="err"></div><div class="row"></div>';
    li.querySelector('.url').textContent = s.url;
    li.querySelector('.meta').textContent = `${s.name ? s.name + ' · ' : ''}${t('srcCasts')}: ${n} · ${new Date(s.fetchedAt).toLocaleString()}`;
    li.querySelector('.err').textContent = s.error ? `${t('errFetch')}: ${s.error}` : '';
    const row = li.querySelector('.row');
    const re = document.createElement('button'); re.textContent = t('srcRefresh');
    re.onclick = async () => { const cur = await getAll(); cur.sources[i] = await fetchSource(s.url); await store.set({ sources: cur.sources }); render(); };
    const rm = document.createElement('button'); rm.textContent = t('srcRemove');
    rm.onclick = async () => { const cur = await getAll(); cur.sources.splice(i, 1); await store.set({ sources: cur.sources }); render(); };
    row.append(re, rm);
    ul.append(li);
  });
}

$('srcAdd').onclick = async () => {
  const url = $('srcUrl').value.trim();
  if (!/^https:\/\//.test(url)) return;
  const d = await getAll();
  if (d.sources.some((s) => s.url === url)) return;
  d.sources.push(await fetchSource(url));
  await store.set({ sources: d.sources });
  $('srcUrl').value = '';
  render();
};

$('ioImport').onclick = () => $('file').click();
$('file').onchange = async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  const msg = $('ioMsg');
  try {
    const json = JSON.parse(await f.text());
    const { casts, errors } = L.normalizeData(json);
    const d = await getAll();
    Object.assign(d.own, casts);
    const known = new Set(d.playlists.map((p) => p.id));
    const added = L.normalizePlaylists(json.playlists).filter((p) => !known.has(p.id));
    await store.set({ own: d.own, playlists: d.playlists.concat(added) });
    msg.className = 'ok';
    msg.textContent = `${Object.keys(casts).length} ${t('ioImported')}${added.length ? ` / ${t('plHead')}: ${added.length}` : ''}${errors.length ? ` (${errors.slice(0, 3).join(' / ')})` : ''}`;
  } catch (err) {
    msg.className = 'err';
    msg.textContent = String(err.message || err);
  }
  e.target.value = '';
  render();
};

$('ioExport').onclick = async () => {
  const d = await getAll();
  const blob = new Blob([JSON.stringify(L.exportData(d.own, null, d.playlists), null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'spoon-cast-jump-setlists.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};

$('ioClear').onclick = async () => {
  if (!confirm(t('ioConfirm'))) return;
  await store.set({ own: {} });
  render();
};

$('lang').onchange = async (e) => {
  const d = await getAll();
  d.settings.lang = e.target.value;
  await store.set({ settings: d.settings });
  render();
};

render();
