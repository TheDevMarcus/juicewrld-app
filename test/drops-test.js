// Exercises the drop-notification path: seeds a seen-list that is missing some
// feed items, then checks that exactly those are reported as new.
const { app, Notification } = require('electron');
const path = require('path');
const fs = require('fs');

const notifier = require(path.join(__dirname, '..', 'notifier.js'));

app.whenReady().then(async () => {
  const dir = path.join(path.dirname(app.getPath('userData')), 'juicewrld-app');
  const seenPath = path.join(dir, 'seen-drops.json');
  fs.mkdirSync(dir, { recursive: true });

  console.log('SUPPORTED: ' + Notification.isSupported());

  // Pass 1: no seen-list at all. Should seed silently, notifying nothing.
  if (fs.existsSync(seenPath)) fs.unlinkSync(seenPath);
  const shown = [];
  const RealNotification = Notification;
  // Count notifications without putting 50 toasts on screen.
  const origShow = RealNotification.prototype.show;
  RealNotification.prototype.show = function () { shown.push(this.title); };

  await notifier.check({ dropNotifications: true });
  if (!fs.existsSync(seenPath)) {
    console.log('PASS1_FAILED: nothing written to ' + seenPath);
    return app.quit();
  }
  const seeded = JSON.parse(fs.readFileSync(seenPath, 'utf8')).ids;
  console.log('PASS1_seeded: ' + seeded.length + '  notifications: ' + shown.length);

  // Pass 2: drop three ids from the seen-list so they look brand new.
  const trimmed = seeded.slice(0, seeded.length - 3);
  fs.writeFileSync(seenPath, JSON.stringify({ ids: trimmed }));
  notifier.stop();
  delete require.cache[require.resolve(path.join(__dirname, '..', 'notifier.js'))];
  const fresh = require(path.join(__dirname, '..', 'notifier.js'));

  shown.length = 0;
  fresh.start(() => ({ dropNotifications: true, dropCheckMinutes: 5 }), () => {});
  await new Promise(r => setTimeout(r, 6000));
  console.log('PASS2_notifications: ' + shown.length);
  console.log('PASS2_titles_nonempty: ' + shown.every(t => t && t.length > 0));

  // Pass 3: nothing new now that everything is seen.
  shown.length = 0;
  await fresh.check({ dropNotifications: true });
  console.log('PASS3_notifications: ' + shown.length);

  // Pass 4: respects the toggle.
  fs.writeFileSync(seenPath, JSON.stringify({ ids: trimmed }));
  shown.length = 0;
  await fresh.check({ dropNotifications: false });
  console.log('PASS4_disabled_notifications: ' + shown.length);

  RealNotification.prototype.show = origShow;
  fresh.stop();
  app.quit();
});
