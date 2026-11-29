/* LEGIT-TT phone alerts worker. It only shows the short alert the server sends and opens the admin page when tapped.
   It holds no secrets and does not read the site's files. */
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });

self.addEventListener('push', function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = {}; }
  var n = d.notification || d.data || {};
  var title = String(n.title || 'LEGIT-TT').slice(0, 80);
  e.waitUntil(self.registration.showNotification(title, {
    body: String(n.body || '').slice(0, 160),
    icon: 'assets/img/icon-192.png', badge: 'assets/img/favicon.png', tag: 'legit-tt'
  }));
});

self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var target = new URL('admin.html', self.registration.scope.replace(/firebase-push\/$/, '')).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) { if (list[i].url.indexOf('admin.html') !== -1 && 'focus' in list[i]) return list[i].focus(); }
    return self.clients.openWindow(target);
  }));
});
