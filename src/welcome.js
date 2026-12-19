// Welcome page opened once after install: a 3-step guide with a one-click sample subscription.
const L = self.SCJ;
const store = chrome.storage.local;
const $ = (id) => document.getElementById(id);
let t = (k) => k;

async function getState() {
  const got = await store.get(['sources', 'settings']);
  return { sources: got.sources || [], settings: Object.assign({ lang: 'auto' }, got.settings || {}) };
}

function subscribedText(src) {
  return t('w1done').replace('{n}', Object.keys(src.casts || {}).length);
}

async function render() {
  const st = await getState();
  t = self.SCJ_I18N.makeT(st.settings.lang);
  document.documentElement.lang = self.SCJ_I18N.pickLang(st.settings.lang);
  for (const id of ['wTitle', 'wLead', 'w1h', 'w1p', 'w1b', 'w2h', 'w2p', 'w2b', 'w3h', 'w3p', 'wTipsH', 'wTip1', 'wTip2', 'wTip3', 'wTip4', 'wNote', 'langAuto']) $(id).textContent = t(id);
  document.title = t('wTitle');
  $('lang').value = st.settings.lang;
  $('w2b').href = `https://www.spooncast.net/jp/cast/${L.SAMPLE.castId}`;
  const have = st.sources.find((s) => s.url === L.SAMPLE.url && !s.error);
  const msg = $('w1msg');
  if (have) { $('w1b').disabled = true; msg.className = 'ok'; msg.textContent = `✓ ${subscribedText(have)}`; }
}

$('w1b').onclick = async () => {
  const btn = $('w1b');
  btn.disabled = true;
  const src = await L.fetchSource(L.SAMPLE.url);
  const msg = $('w1msg');
  if (src.error) {
    btn.disabled = false; msg.className = 'err'; msg.textContent = `${t('errFetch')}: ${src.error}`;
    return;
  }
  const st = await getState();
  await store.set({ sources: L.upsertSource(st.sources, src) });
  render();
};

$('lang').onchange = async (e) => {
  const st = await getState();
  st.settings.lang = e.target.value;
  await store.set({ settings: st.settings });
  render();
};

render();
