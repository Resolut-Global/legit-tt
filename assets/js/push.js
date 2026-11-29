/* LEGIT-TT  |  push.js  (admin page only)
   The "Phone alerts" panel on the Overview tab. Turns alerts on or off for THIS device.
   Needs window.LT_CONFIG.FIREBASE (public web settings plus vapidKey). Without it the panel explains what is missing. */
(function () {
  'use strict';
  var h = LT.h;
  var STORE = 'lt_push_token';

  function cfg() { var f = (window.LT_CONFIG || {}).FIREBASE; return f && f.apiKey && f.projectId && f.messagingSenderId && f.appId && f.vapidKey ? f : null; }
  function supported() { return 'serviceWorker' in navigator && 'Notification' in window && 'PushManager' in window && typeof window.firebase !== 'undefined'; }
  function getSaved() { try { return localStorage.getItem(STORE) || ''; } catch (e) { return ''; } }
  function setSaved(v) { try { if (v) localStorage.setItem(STORE, v); else localStorage.removeItem(STORE); } catch (e) { /* private mode */ } }

  function loadSdk() {
    function add(src) { return new Promise(function (res, rej) { var s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = function () { rej(new Error('load')); }; document.head.appendChild(s); }); }
    if (window.firebase && window.firebase.messaging) return Promise.resolve();
    return add('assets/js/vendor/firebase-app-compat.js').then(function () { return add('assets/js/vendor/firebase-messaging-compat.js'); });
  }

  function getDeviceToken() {
    var f = cfg();
    return loadSdk().then(function () {
      if (!window.firebase.apps.length) window.firebase.initializeApp({ apiKey: f.apiKey, authDomain: f.authDomain, projectId: f.projectId, messagingSenderId: f.messagingSenderId, appId: f.appId });
      return navigator.serviceWorker.register('firebase-messaging-sw.js', { scope: './firebase-push/' });
    }).then(function (reg) {
      return navigator.serviceWorker.ready.then(function () { return window.firebase.messaging().getToken({ vapidKey: f.vapidKey, serviceWorkerRegistration: reg }); });
    });
  }

  /** Builds the panel. `call(action, params)` is the admin page's own API caller. */
  function panel(call) {
    var box = h('div', { class: 'push-panel' });
    var msg = h('p', { class: 'hint', role: 'status', 'aria-live': 'polite' });
    function say(t) { msg.textContent = t; }
    function draw(server) {
      while (box.firstChild) box.removeChild(box.firstChild);
      box.appendChild(h('h3', { text: 'Phone alerts' }));
      if (!server.configured) { box.appendChild(h('p', { class: 'hint', text: 'Not set up on the server yet. E-mail alerts still work. Follow SETUP-STAGE4B to switch these on.' })); return; }
      if (!cfg()) { box.appendChild(h('p', { class: 'hint', text: 'The website settings for alerts (FIREBASE in config.js) are missing.' })); return; }
      if (!supported() && !window.firebase) { /* SDK loads on demand; only block when the browser lacks the features */ }
      if (!('serviceWorker' in navigator) || !('Notification' in window) || !('PushManager' in window)) {
        box.appendChild(h('p', { class: 'hint', text: 'This browser cannot receive alerts. On an iPhone, add the site to the Home Screen first, then open it from there.' })); return;
      }
      var on = !!getSaved() && Notification.permission === 'granted';
      box.appendChild(h('p', { class: 'hint', text: on ? 'Alerts are ON for this device. ' + server.devices + ' device(s) in total.' : 'Alerts are off on this device. Turn them on to get new applications and reports on your phone.' }));
      var row = h('div', { class: 'row' });
      if (!on) {
        row.appendChild(h('button', { type: 'button', class: 'btn', text: 'Turn on alerts here', 'on:click': function () {
          say('Asking your browser…');
          Notification.requestPermission().then(function (perm) {
            if (perm !== 'granted') { say('Permission was not given. Allow notifications for this site in the browser settings.'); return null; }
            return getDeviceToken().then(function (tok) {
              if (!tok) { say('Could not get a device code.'); return null; }
              return call('adminPushRegister', { deviceToken: tok }).then(function (r) {
                if (!r.ok) { say((r.error && r.error.message) || 'Could not turn alerts on.'); return; }
                setSaved(tok); refresh('Alerts are on for this device.');
              });
            });
          }).catch(function () { say('Could not turn alerts on. Check the Firebase settings in config.js.'); });
        } }));
      } else {
        row.appendChild(h('button', { type: 'button', class: 'btn', text: 'Send a test alert', 'on:click': function () {
          say('Sending…');
          call('adminPushTest', {}).then(function (r) { say(r.ok ? 'Sent to ' + r.data.sent + ' device(s). It should appear in a few seconds.' : ((r.error && r.error.message) || 'Test failed.')); });
        } }));
        row.appendChild(h('button', { type: 'button', class: 'btn btn--ghost', text: 'Turn off here', 'on:click': function () {
          call('adminPushUnregister', { deviceToken: getSaved() }).then(function () { setSaved(''); refresh('Alerts are off for this device.'); });
        } }));
      }
      box.appendChild(row);
    }
    function refresh(note) {
      call('adminPushStatus', {}).then(function (r) { if (r.ok) { draw(r.data); if (note) say(note); } });
    }
    box.appendChild(msg);
    refresh();
    return h('div', {}, [box, msg]);
  }

  window.LT_PUSH = { panel: panel, _cfg: cfg };
})();
