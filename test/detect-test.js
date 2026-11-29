const { app, BrowserWindow } = require('electron');
const path = require('path');

const PROBE = `(() => {
  const pickMedia = () => {
    const els = Array.from(document.querySelectorAll('audio, video'));
    return els.find(e => !e.paused && !e.ended && e.readyState > 0) || els[0] || null;
  };
  const m = pickMedia();
  const meta = (navigator.mediaSession && navigator.mediaSession.metadata) || null;
  return JSON.stringify({
    mediaCount: document.querySelectorAll('audio, video').length,
    paused: m ? m.paused : null,
    currentTime: m ? m.currentTime : null,
    duration: m ? m.duration : null,
    src: m ? (m.currentSrc || '').slice(0, 120) : null,
    playbackState: navigator.mediaSession ? navigator.mediaSession.playbackState : null,
    metaTitle: meta ? meta.title : null,
    metaArtist: meta ? meta.artist : null,
    metaAlbum: meta ? meta.album : null,
    metaArt: meta && meta.artwork && meta.artwork.length ? meta.artwork[meta.artwork.length-1].src : null,
    docTitle: document.title
  });
})()`;

const CLICK_PLAY = `(() => {
  const cands = Array.from(document.querySelectorAll('button, [role="button"], a'));
  const hit = cands.find(el => {
    const t = ((el.getAttribute('aria-label') || '') + ' ' + (el.title || '') + ' ' + el.textContent).toLowerCase();
    return /shuffle|play/.test(t);
  });
  if (hit) { hit.click(); return 'clicked: ' + (hit.getAttribute('aria-label') || hit.textContent || '').trim().slice(0,60); }
  return 'no play control found';
})()`;

app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1200, height: 800, show: true });
  await win.loadURL('https://juicewrld.io/');
  await new Promise(r => setTimeout(r, 8000));

  console.log('BEFORE: ' + await win.webContents.executeJavaScript(PROBE));
  console.log('CLICK: ' + await win.webContents.executeJavaScript(CLICK_PLAY, true));

  for (const wait of [4000, 6000, 8000]) {
    await new Promise(r => setTimeout(r, wait));
    console.log('AFTER+' + wait + ': ' + await win.webContents.executeJavaScript(PROBE));
  }
  app.quit();
});
