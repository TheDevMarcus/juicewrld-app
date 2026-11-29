'use strict';

// The site's own Web Push can't work inside Electron: pushManager.subscribe()
// fails with "push service not available" because Electron ships without
// Chromium's push messaging backend. The site publishes an RSS feed of new
// leaks and snippets, so we poll that and raise native notifications instead.

const { app, Notification, shell } = require('electron');
const fs = require('fs');
const path = require('path');
const https = require('https');

const FEED_URL = 'https://juicewrld.io/feed/leaks.xml';
const MIN_MINUTES = 5;          // the feed itself is cached for 300s
const MAX_REMEMBERED = 400;
const MAX_TOASTS = 3;

let timer = null;
let seen = null;
let etag = null;
let lastModified = null;
let seenPath = null;
let openLink = () => {};

function log(...args) {
  if (process.env.JW_DEBUG === '1') console.log('[drops]', ...args);
}

/* ---------- persistence ---------- */

function load() {
  if (seenPath) return;   // already loaded
  seenPath = path.join(path.dirname(app.getPath('userData')), 'juicewrld-app', 'seen-drops.json');
  try {
    const raw = JSON.parse(fs.readFileSync(seenPath, 'utf8'));
    seen = new Set(Array.isArray(raw.ids) ? raw.ids : []);
  } catch (e) {
    seen = null;   // null means "never polled": seed silently, don't notify.
  }
}

function save() {
  try {
    fs.mkdirSync(path.dirname(seenPath), { recursive: true });
    const ids = Array.from(seen).slice(-MAX_REMEMBERED);
    fs.writeFileSync(seenPath, JSON.stringify({ ids }));
  } catch (e) {
    console.error('[drops] could not save seen list:', e.message);
  }
}

/* ---------- feed ---------- */

function fetchFeed() {
  return new Promise((resolve, reject) => {
    const headers = { 'user-agent': 'juicewrld-app (+https://github.com/TheDevMarcus/juicewrld-app)' };
    if (etag) headers['if-none-match'] = etag;
    if (lastModified) headers['if-modified-since'] = lastModified;

    const req = https.get(FEED_URL, { headers, timeout: 20000 }, (res) => {
      if (res.statusCode === 304) { res.resume(); return resolve(null); }
      if (res.statusCode !== 200) {
        res.resume();
        return reject(new Error('HTTP ' + res.statusCode));
      }
      if (res.headers.etag) etag = res.headers.etag;
      if (res.headers['last-modified']) lastModified = res.headers['last-modified'];

      let body = '';
      res.setEncoding('utf8');
      res.on('data', (c) => {
        body += c;
        if (body.length > 2 * 1024 * 1024) { req.destroy(); reject(new Error('feed too large')); }
      });
      res.on('end', () => resolve(body));
    });

    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', reject);
  });
}

function decode(s) {
  return String(s || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .trim();
}

function tag(block, name) {
  const m = block.match(new RegExp('<' + name + '[^>]*>([\\s\\S]*?)<\\/' + name + '>'));
  return m ? decode(m[1]) : '';
}

function parseFeed(xml) {
  const items = [];
  const blocks = String(xml).match(/<item>[\s\S]*?<\/item>/g) || [];
  for (const block of blocks) {
    const link = tag(block, 'link');
    const id = tag(block, 'guid') || link;
    const title = tag(block, 'title');
    if (!id || !title) continue;
    items.push({ id, title, link, category: tag(block, 'category') });
  }
  return items;
}

/* ---------- notifying ---------- */

function notify(items) {
  if (!Notification.isSupported()) { log('notifications unsupported'); return; }

  const show = (title, body, link) => {
    const n = new Notification({ title, body, silent: false });
    if (link) n.on('click', () => openLink(link));
    n.show();
  };

  if (items.length <= MAX_TOASTS) {
    for (const item of items) {
      show(item.title, item.category || 'New on juicewrld.io', item.link);
    }
  } else {
    // Don't carpet the screen when a batch lands at once.
    const names = items.slice(0, 3).map((i) => i.title).join(', ');
    show(items.length + ' new drops', names + ', and more', 'https://juicewrld.io/tracker');
  }
}

async function check(config) {
  if (!config || !config.dropNotifications) return;
  load();   // check() is exported and callable without start(), so don't assume it ran
  try {
    const xml = await fetchFeed();
    if (xml === null) { log('feed unchanged (304)'); return; }

    const items = parseFeed(xml);
    if (!items.length) { log('no items parsed'); return; }

    if (seen === null) {
      // First ever poll: remember what's already there without announcing it.
      seen = new Set(items.map((i) => i.id));
      save();
      log('seeded with', seen.size, 'existing items');
      return;
    }

    const fresh = items.filter((i) => !seen.has(i.id));
    for (const i of items) seen.add(i.id);
    if (fresh.length) {
      log('new items:', fresh.length);
      notify(fresh);
      save();
    } else {
      log('nothing new');
    }
  } catch (e) {
    log('check failed:', e.message);   // offline, rate limited, feed moved
  }
}

/* ---------- lifecycle ---------- */

function start(getConfig, onOpenLink) {
  if (typeof onOpenLink === 'function') openLink = onOpenLink;
  load();

  const run = () => check(getConfig());
  const minutes = Math.max(MIN_MINUTES, Number(getConfig().dropCheckMinutes) || MIN_MINUTES);

  run();
  timer = setInterval(run, minutes * 60 * 1000);
  log('polling every', minutes, 'minutes');
}

function stop() {
  if (timer) clearInterval(timer);
  timer = null;
}

module.exports = { start, stop, check, parseFeed, FEED_URL, MIN_MINUTES };
