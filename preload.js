const { ipcRenderer, webFrame } = require('electron');

// juicewrld.io plays audio through the Web Audio API — there is no <audio>
// element to read. What it does keep current is navigator.mediaSession:
// metadata (title/artist/artwork), playbackState, and setPositionState for
// the scrub bar. setPositionState is write-only, so we wrap it to capture
// position and duration as the site reports them.
//
// This runs in the page's main world, injected before the site's own scripts,
// and publishes what it finds onto a dataset attribute that the isolated
// preload world below reads.
const REPORTER = `(() => {
  if (window.__jwrpcInstalled) return;
  window.__jwrpcInstalled = true;

  const pos = { duration: 0, position: 0, rate: 1, at: Date.now(), seen: false };

  const ms = navigator.mediaSession;
  if (ms && typeof ms.setPositionState === 'function') {
    const original = ms.setPositionState.bind(ms);
    ms.setPositionState = (state) => {
      try {
        if (state) {
          pos.duration = Number(state.duration) || 0;
          pos.position = Number(state.position) || 0;
          pos.rate = Number(state.playbackRate) || 1;
          pos.at = Date.now();
          pos.seen = true;
        } else {
          pos.seen = false;
        }
      } catch (e) { /* ignore */ }
      return original(state);
    };
  }

  // Fallback for any page that does use a media element (e.g. the games).
  const pickMedia = () => {
    const els = Array.from(document.querySelectorAll('audio, video'));
    return els.find(e => !e.paused && !e.ended && e.readyState > 0) || null;
  };

  const tick = () => {
    const meta = (navigator.mediaSession && navigator.mediaSession.metadata) || null;
    const state = (navigator.mediaSession && navigator.mediaSession.playbackState) || 'none';
    const media = pickMedia();

    const playing = state === 'playing' || (!!media && !media.paused);

    let position = 0;
    let duration = 0;
    if (pos.seen) {
      duration = pos.duration;
      const drift = playing ? ((Date.now() - pos.at) / 1000) * pos.rate : 0;
      position = Math.min(pos.position + drift, duration || Infinity);
    } else if (media) {
      position = isFinite(media.currentTime) ? media.currentTime : 0;
      duration = isFinite(media.duration) ? media.duration : 0;
    }

    const payload = {
      ts: Date.now(),
      hasTrack: !!(meta && meta.title) || !!media,
      playing,
      playbackState: state,
      position,
      duration,
      title: (meta && meta.title) || '',
      artist: (meta && meta.artist) || '',
      album: (meta && meta.album) || '',
      artwork: (meta && meta.artwork && meta.artwork.length)
        ? meta.artwork[meta.artwork.length - 1].src : '',
      docTitle: document.title || '',
      href: location.href
    };

    try {
      if (document.documentElement) {
        document.documentElement.dataset.jwrpc = JSON.stringify(payload);
      }
    } catch (e) { /* ignore */ }
  };

  setInterval(tick, 1000);
  tick();
})();`;

// Injected at preload time so the setPositionState wrapper is in place before
// the site's player code runs.
webFrame.executeJavaScript(REPORTER).catch(() => {});

function readPayload() {
  const el = document.documentElement;
  const raw = el && el.dataset ? el.dataset.jwrpc : null;
  if (!raw) return null;
  try { return JSON.parse(raw); } catch (e) { return null; }
}

setInterval(() => {
  const payload = readPayload();
  if (payload) ipcRenderer.send('jwrpc:nowplaying', payload);
}, 500);
