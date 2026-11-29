const { app, BrowserWindow } = require('electron');

const LINKS = `JSON.stringify(Array.from(document.querySelectorAll('a[href]')).map(a=>a.getAttribute('href')).filter(h=>/^\\/(song|track|snippet)/.test(h)).slice(0,8))`;

const PROBE = `(() => {
  const els = Array.from(document.querySelectorAll('audio, video'));
  const m = els.find(e => !e.paused && !e.ended) || els[0] || null;
  const meta = (navigator.mediaSession && navigator.mediaSession.metadata) || null;
  return JSON.stringify({
    url: location.pathname,
    mediaCount: els.length,
    paused: m ? m.paused : null,
    currentTime: m ? +(m.currentTime||0).toFixed(1) : null,
    duration: m ? +(m.duration||0).toFixed(1) : null,
    src: m ? (m.currentSrc||'').slice(0,100) : null,
    playbackState: navigator.mediaSession ? navigator.mediaSession.playbackState : null,
    metaTitle: meta ? meta.title : null,
    metaArtist: meta ? meta.artist : null,
    metaArt: meta && meta.artwork && meta.artwork[0] ? meta.artwork[meta.artwork.length-1].src.slice(0,90) : null,
    iframes: document.querySelectorAll('iframe').length,
    hasAudioCtx: !!(window.AudioContext && window.__anyCtx),
    docTitle: document.title
  });
})()`;

const CLICK_FIRST_PLAY = `(() => {
  const btns = Array.from(document.querySelectorAll('button, [role="button"]'));
  const scored = btns.map(el => {
    const t = ((el.getAttribute('aria-label')||'') + ' ' + (el.title||'')).toLowerCase();
    return { el, t };
  }).filter(x => /\\bplay\\b/.test(x.t));
  if (scored.length) { scored[0].el.click(); return 'aria play: ' + scored[0].t.trim().slice(0,50); }
  const svgBtn = btns.find(b => b.querySelector('svg') && b.offsetParent);
  if (svgBtn) { svgBtn.click(); return 'first icon button'; }
  return 'nothing clickable';
})()`;

app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1200, height: 800, show: true });
  await win.loadURL('https://juicewrld.io/');
  await new Promise(r => setTimeout(r, 7000));

  const links = JSON.parse(await win.webContents.executeJavaScript(LINKS));
  console.log('LINKS: ' + JSON.stringify(links));

  if (links.length) {
    await win.loadURL('https://juicewrld.io' + links[0]);
    await new Promise(r => setTimeout(r, 7000));
    console.log('SONGPAGE: ' + await win.webContents.executeJavaScript(PROBE));
    console.log('CLICK: ' + await win.webContents.executeJavaScript(CLICK_FIRST_PLAY, true));
    for (const w of [5000, 7000]) {
      await new Promise(r => setTimeout(r, w));
      console.log('AFTER: ' + await win.webContents.executeJavaScript(PROBE));
    }
  }
  app.quit();
});
