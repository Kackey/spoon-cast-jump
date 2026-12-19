// Runs in the page's own JS world at document_start.
// Spoon's CAST player plays through an <audio> element that is never added
// to the DOM, so we catch it when the player first touches it.
(() => {
  if (window.__scjHook) return;
  window.__scjHook = true;

  const TAG = '__scj';
  let audio = null;
  let pendingSeek = null; // { t, play } waiting for the audio element / metadata

  const post = (msg) => window.postMessage({ [TAG]: 'state', ...msg }, '*');

  const sendState = () => {
    if (!audio) return post({ ready: false });
    post({
      ready: true,
      t: audio.currentTime,
      dur: audio.duration,
      paused: audio.paused,
      src: audio.currentSrc || audio.src || ''
    });
  };

  const applySeek = () => {
    if (!audio || !pendingSeek) return;
    if (audio.readyState < 1) return; // wait for loadedmetadata
    const { t, play } = pendingSeek;
    pendingSeek = null;
    ctDesc.set.call(audio, Math.max(0, t));
    if (play) origPlay.call(audio).catch(() => post({ blocked: true }));
    sendState();
  };

  const attach = (el) => {
    if (el === audio || !(el instanceof HTMLAudioElement)) return;
    audio = el;
    for (const ev of ['timeupdate', 'play', 'pause', 'seeked', 'loadedmetadata', 'ended', 'emptied']) {
      el.addEventListener(ev, () => { if (ev === 'loadedmetadata') applySeek(); sendState(); });
    }
    applySeek();
    sendState();
  };

  const proto = HTMLMediaElement.prototype;
  const ctDesc = Object.getOwnPropertyDescriptor(proto, 'currentTime');
  const origPlay = proto.play;

  Object.defineProperty(proto, 'currentTime', {
    configurable: true,
    enumerable: ctDesc.enumerable,
    get() { attach(this); return ctDesc.get.call(this); },
    set(v) { attach(this); ctDesc.set.call(this, v); }
  });
  proto.play = function (...args) { attach(this); return origPlay.apply(this, args); };

  window.addEventListener('message', (e) => {
    if (e.source !== window || !e.data || e.data[TAG] !== 'cmd') return;
    const { op } = e.data;
    if (op === 'seek') {
      pendingSeek = { t: Number(e.data.t) || 0, play: !!e.data.play };
      applySeek();
    } else if (op === 'play' && audio) {
      origPlay.call(audio).catch(() => post({ blocked: true }));
    } else if (op === 'pause' && audio) {
      audio.pause();
    } else if (op === 'cancel') {
      pendingSeek = null;
    } else if (op === 'state') {
      sendState();
    }
  });

  // The page is a single-page app: forget the element when its source changes cast.
  setInterval(() => { if (audio && !audio.currentSrc && !audio.src) { audio = null; sendState(); } }, 2000);
})();
