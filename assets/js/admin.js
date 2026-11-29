/* LEGIT-TT  |  admin.js
   The admin console: sign in, review applications, confirm payment, approve or decline, manage vendors, read the log.
   The server re-checks who you are on every request; hiding a button here is only for tidiness.
   Everything from the server is placed with textContent. The session token lives in this tab only (sessionStorage). */
(function () {
  var h = LT.h, root = document.getElementById('admin');
  var st = { token: '', user: null, tab: 'overview', appFilter: 'open', appQ: '', vendorFilter: 'all', vendorQ: '', openApp: null, flash: '', flashBad: false };

  try { st.token = sessionStorage.getItem('ltt_admin') || ''; } catch (e) { /* storage blocked: sign in each time */ }
  function saveToken(t) { st.token = t || ''; try { if (t) sessionStorage.setItem('ltt_admin', t); else sessionStorage.removeItem('ltt_admin'); } catch (e) { /* ignore */ } }

  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); }
  function isOwner() { return st.user && st.user.role === 'SUPER_ADMIN'; }

  /** Signed-in call. A rejected session sends you back to the sign-in screen. */
  function call(action, params) {
    return LT_API.post(action, params || {}, st.token).then(function (r) {
      if (!r.ok && r.error && r.error.code === 'auth') { saveToken(''); st.user = null; st.flash = 'Your session ended. Please sign in again.'; st.flashBad = true; drawLogin(); }
      return r;
    });
  }

  function flash() {
    if (!st.flash) return null;
    var el = h('p', { class: st.flashBad ? 'alert' : 'note admin__ok', role: st.flashBad ? 'alert' : 'status', text: st.flash });
    st.flash = ''; st.flashBad = false; return el;
  }
  function say(msg, bad) { st.flash = msg; st.flashBad = !!bad; }

  /** Password box with a Show/Hide button. The text is only revealed on request, and hidden again when you leave the field's form. */
  function passwordField(id, label, autocomplete) {
    var input = h('input', { class: 'input', id: id, type: 'password', autocomplete: autocomplete, maxlength: 100, autocapitalize: 'off', spellcheck: 'false' });
    var btn = h('button', { type: 'button', class: 'btn btn--ghost btn--sm pw__toggle', text: 'Show', 'aria-pressed': 'false', 'aria-label': 'Show ' + label.toLowerCase() });
    btn.addEventListener('click', function () {
      var show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      btn.textContent = show ? 'Hide' : 'Show';
      btn.setAttribute('aria-pressed', show ? 'true' : 'false');
      btn.setAttribute('aria-label', (show ? 'Hide ' : 'Show ') + label.toLowerCase());
      input.focus();
    });
    return { input: input, row: h('div', { class: 'field' }, [h('label', { for: id, text: label }), h('div', { class: 'pw' }, [input, btn])]) };
  }

  function labelled(id, label, control) { return h('div', { class: 'field' }, [h('label', { for: id, text: label }), control]); }

  /* ---------- sign in ---------- */
  function drawLogin() {
    clear(root);
    var email = h('input', { class: 'input', id: 'em', type: 'email', autocomplete: 'username', maxlength: 254 });
    var pwf = passwordField('pw', 'Password', 'current-password'), pw = pwf.input;
    var msg = h('p', { class: 'field-error', role: 'alert' });
    var btn = h('button', { type: 'submit', class: 'btn btn--gold btn--block', text: 'Sign in' });
    var form = h('form', { class: 'card admin__login', novalidate: true }, [h('h1', { text: 'Admin sign in' }), flash(), labelled('em', 'E-mail', email), pwf.row, msg, btn]);
    form.addEventListener('submit', function (e) {
      e.preventDefault(); msg.textContent = ''; btn.disabled = true; btn.textContent = 'Signing in…';
      LT_API.post('login', { email: email.value.trim(), password: pw.value }).then(function (r) {
        btn.disabled = false; btn.textContent = 'Sign in';
        if (!r.ok) { msg.textContent = r.error.message; return; }
        saveToken(r.data.token); st.user = r.data.user; pw.value = '';
        if (r.data.mustChange) drawChange(true); else drawApp();
      });
    });
    root.appendChild(form);
    email.focus();
  }

  function drawChange(forced) {
    clear(root);
    var curf = passwordField('cur', 'Current password', 'current-password'), cur = curf.input;
    var nwf = passwordField('nw', 'New password', 'new-password'), nw = nwf.input;
    var nw2f = passwordField('nw2', 'New password again', 'new-password'), nw2 = nw2f.input;
    var msg = h('p', { class: 'field-error', role: 'alert' });
    var form = h('form', { class: 'card admin__login', novalidate: true }, [
      h('h1', { text: forced ? 'Choose a new password' : 'Change password' }),
      forced ? h('p', { text: 'Your temporary password must be replaced before you continue. Use at least 10 characters with a letter and a number.' }) : null,
      curf.row, nwf.row, nw2f.row, msg,
      h('button', { type: 'submit', class: 'btn btn--gold btn--block', text: 'Save password' })
    ]);
    if (!forced) form.appendChild(h('button', { type: 'button', class: 'btn btn--ghost btn--block', text: 'Cancel', 'on:click': drawApp }));
    form.addEventListener('submit', function (e) {
      e.preventDefault(); msg.textContent = '';
      if (nw.value !== nw2.value) { msg.textContent = 'The two new passwords do not match.'; return; }
      call('changePassword', { currentPassword: cur.value, newPassword: nw.value }).then(function (r) {
        if (!r.ok) { msg.textContent = r.error.message; return; }
        saveToken(r.data.token); say('Password changed.'); drawApp();
      });
    });
    root.appendChild(form);
    cur.focus();
  }

  function signOut() { saveToken(''); st.user = null; st.openApp = null; drawLogin(); }

  /* ---------- shell ---------- */
  var TABS = [['overview', 'Overview'], ['applications', 'Applications'], ['vendors', 'Vendors'], ['reports', 'Reports'], ['feedback', 'Feedback'], ['log', 'Log']];

  function drawApp() {
    clear(root);
    if (!st.token) { drawLogin(); return; }
    var tabs = h('div', { class: 'tabs', role: 'tablist' });
    TABS.forEach(function (t) {
      if (t[0] === 'log' && !isOwner()) return;
      var b = h('button', { type: 'button', class: 'tab' + (st.tab === t[0] ? ' is-on' : ''), role: 'tab', 'aria-selected': st.tab === t[0] ? 'true' : 'false', text: t[1],
        'on:click': function () { st.tab = t[0]; st.openApp = null; drawApp(); } });
      tabs.appendChild(b);
    });
    var who = h('div', { class: 'admin__who' }, [
      h('span', { text: st.user ? st.user.name + ' (' + (isOwner() ? 'Super Admin' : 'Reviewer') + ')' : '' }),
      h('button', { type: 'button', class: 'btn btn--ghost btn--sm', text: 'Password', 'on:click': function () { drawChange(false); } }),
      h('button', { type: 'button', class: 'btn btn--ghost btn--sm', text: 'Sign out', 'on:click': signOut })
    ]);
    var body = h('div', { id: 'tab-body', role: 'tabpanel' });
    root.appendChild(h('div', { class: 'admin__bar' }, [h('h1', { text: 'Admin' }), who]));
    root.appendChild(tabs);
    var f = flash(); if (f) root.appendChild(f);
    root.appendChild(body);
    if (!st.user) {
      call('me').then(function (r) { if (r.ok) { st.user = r.data; if (r.data.mustChange) drawChange(true); else drawApp(); } });
      return;
    }
    ({ overview: drawOverview, applications: drawApplications, vendors: drawVendors, reports: drawReports, feedback: drawFeedback, log: drawLog })[st.tab](body);
  }

  function loading(body) { clear(body); body.appendChild(h('div', { class: 'skeleton', role: 'presentation' })); }
  function failed(body, r) { clear(body); body.appendChild(h('p', { class: 'alert', role: 'alert', text: (r.error && r.error.message) || 'Something went wrong.' })); }

  /* ---------- overview ---------- */
  function stat(label, n, tab, filter) {
    var el = h('button', { type: 'button', class: 'stat', 'on:click': function () { st.tab = tab; if (tab === 'applications') st.appFilter = filter; if (tab === 'vendors') st.vendorFilter = filter; drawApp(); } },
      [h('span', { class: 'stat__n', text: String(n) }), h('span', { class: 'stat__l', text: label })]);
    return el;
  }
  function drawOverview(body) {
    loading(body);
    call('adminDashboard').then(function (r) {
      if (!r.ok) { failed(body, r); return; }
      var c = r.data.counts; clear(body);
      if (!r.data.baseUrlReady) body.appendChild(h('p', { class: 'alert', role: 'alert', text: 'BaseURL in the Settings tab is not set to your real website address. Badges cannot be issued until it is.' }));
      body.appendChild(h('div', { class: 'stats' }, [
        stat('New applications', c.newApps, 'applications', 'New'), stat('In review', c.inReview, 'applications', 'In review'),
        stat('Awaiting payment', c.awaitingPayment, 'applications', 'open'), stat('Past review date', c.overdue, 'applications', 'open'),
        stat('Active vendors', c.activeVendors, 'vendors', 'active'), stat('Expiring in 30 days', c.expiringSoon, 'vendors', 'expiring'), stat('Expired', c.expired, 'vendors', 'expired'),
        stat('New reports', c.newReports, 'reports', 'open'), stat('Reports overdue', c.overdueReports, 'reports', 'open')
      ]));
      if (st.user && st.user.role === 'SUPER_ADMIN' && window.LT_PUSH) body.appendChild(LT_PUSH.panel(call));
      body.appendChild(h('p', { class: 'hint', text: 'E-mails sent today: ' + r.data.mailToday + ' of ' + r.data.mailLimit + ' (free Gmail allows about 100 a day). Today is ' + LT.fmtDate(r.data.today) + '.' }));
    });
  }

  /* ---------- applications ---------- */
  function chip(text, kind) { return h('span', { class: 'chip' + (kind ? ' chip--' + kind : ''), text: text }); }

  function drawApplications(body) {
    if (st.openApp) { drawApplicationDetail(body, st.openApp); return; }
    var sel = h('select', { class: 'input', 'aria-label': 'Show' });
    [['open', 'Needs action'], ['New', 'New'], ['In review', 'In review'], ['Approved', 'Approved'], ['Declined', 'Declined'], ['Incomplete', 'Unfinished'], ['all', 'All finished']].forEach(function (o) { sel.appendChild(h('option', { value: o[0], text: o[1] })); });
    sel.value = st.appFilter;
    var q = h('input', { class: 'input', type: 'search', placeholder: 'Search name, number or e-mail', 'aria-label': 'Search', maxlength: 60 }); q.value = st.appQ;
    var list = h('div', { class: 'list' });
    function load() {
      loading(list);
      call('adminApplications', { filter: st.appFilter, q: st.appQ }).then(function (r) {
        if (!r.ok) { failed(list, r); return; }
        clear(list);
        if (!r.data.applications.length) list.appendChild(h('p', { class: 'note', text: 'Nothing here.' }));
        r.data.applications.forEach(function (a) {
          var chips = h('div', { class: 'chips' }, [chip(a.tier), chip(a.status, a.status === 'Approved' ? 'green' : (a.status === 'Declined' ? 'amber' : 'gold')),
            chip('Payment: ' + a.paymentStatus, a.paymentStatus === 'Confirmed' ? 'green' : ''), a.reviewDue ? chip('Due ' + LT.fmtDate(a.reviewDue)) : null]);
          var card = h('button', { type: 'button', class: 'list-card', 'on:click': function () { st.openApp = a.appId; drawApp(); } }, [
            h('strong', { text: a.businessName }), h('span', { text: a.fullName + ' · ' + a.appId }), chips]);
          list.appendChild(card);
        });
      });
    }
    sel.addEventListener('change', function () { st.appFilter = sel.value; load(); });
    var t; q.addEventListener('input', function () { clearTimeout(t); t = setTimeout(function () { st.appQ = q.value.trim(); load(); }, 350); });
    clear(body);
    body.appendChild(h('div', { class: 'filters' }, [sel, q]));
    body.appendChild(list);
    load();
  }

  function kv(k, v) { return h('div', {}, [h('dt', { text: k }), h('dd', { text: v === '' || v === undefined || v === null ? '-' : String(v) })]); }

  function drawApplicationDetail(body, appId) {
    loading(body);
    call('adminApplication', { appId: appId }).then(function (r) {
      if (!r.ok) { failed(body, r); body.appendChild(h('button', { type: 'button', class: 'btn btn--ghost', text: 'Back', 'on:click': function () { st.openApp = null; drawApp(); } })); return; }
      renderDetail(body, r.data);
    });
  }

  function renderDetail(body, d) {
    clear(body);
    var closed = d.status === 'Approved' || d.status === 'Declined' || d.status === 'Incomplete';
    function refresh(r, okMsg) {
      if (!r.ok) { say(r.error.message, true); drawApp(); return; }
      if (okMsg) say(okMsg);
      drawApp();
    }
    body.appendChild(h('button', { type: 'button', class: 'btn btn--ghost btn--sm', text: '‹ All applications', 'on:click': function () { st.openApp = null; drawApp(); } }));
    body.appendChild(h('h2', { class: 'admin__name', text: d.businessName }));
    body.appendChild(h('div', { class: 'chips' }, [chip(d.tier), chip(d.status, d.status === 'Approved' ? 'green' : 'gold'), chip(d.appId)]));
    body.appendChild(h('dl', { class: 'facts facts--wide' }, [
      kv('Applicant', d.fullName + ' (' + d.type + ')'), kv('E-mail', d.email), kv('Phone', d.phone), kv('WhatsApp', d.whatsapp), kv('Sells', d.category),
      kv('Staff', d.staffCount), kv('Fee', 'TTD ' + d.fee + ' · ref ' + d.paymentRef), kv('Directory', d.directoryOptIn ? 'Wants a listing' : 'No listing'),
      kv('Ever accused of cheating?', d.fraudHistory), kv('Review due', d.reviewDue ? LT.fmtDate(d.reviewDue) : ''), kv('Signed', d.signatureName + ' · terms ' + d.termsVersion)
    ]));

    body.appendChild(h('h3', { text: 'Pages to certify' }));
    var ul = h('ul', { class: 'plain' });
    d.links.forEach(function (l) { ul.appendChild(h('li', {}, [h('a', { href: /^https?:\/\//i.test(l) ? l : '#', target: '_blank', rel: 'noopener noreferrer', text: l })])); });
    body.appendChild(ul);

    body.appendChild(h('h3', { text: 'Documents (private)' }));
    var docs = h('ul', { class: 'plain' });
    d.docs.forEach(function (x) {
      if (x.kind === 'reg' && !d.needsRegDoc && !x.url) return;
      if (x.kind === 'logo' && !d.homeLogo) return;
      docs.appendChild(h('li', {}, [x.url ? h('a', { href: x.url, target: '_blank', rel: 'noopener noreferrer', text: x.label + ' (opens in Drive)' }) : h('span', { text: x.label + ': not provided' })]));
    });
    body.appendChild(docs);

    body.appendChild(h('h3', { text: 'Checks' }));
    body.appendChild(h('div', { class: 'note' }, [h('p', {}, [h('strong', { text: 'Ownership code: ' + d.ownershipCode }), ' Find this code on each page listed above (in the bio, a post, or a message sent from that account).'])]));
    var boxes = {};
    function box(key, label, checked) {
      var cb = h('input', { type: 'checkbox', id: 'ck-' + key }); cb.checked = !!checked; cb.disabled = closed; boxes[key] = cb;
      return h('div', { class: 'choice' }, [cb, h('label', { for: 'ck-' + key, text: label })]);
    }
    body.appendChild(box('ownershipVerified', 'Account ownership verified: the code is on every listed page', d.ownershipVerified));
    body.appendChild(box('idVerified', 'ID checked and the selfie matches the ID', d.idVerified));
    if (d.needsRegDoc) body.appendChild(box('regVerified', 'Business registration checked and matches the business', d.regVerified));
    var hasLogo = d.docs.some(function (x) { return x.kind === 'logo' && x.url; });
    if (d.homeLogo && hasLogo) {
      body.appendChild(h('p', { class: 'hint', text: d.logoConsent ? 'The applicant allowed this logo to be shown on the home page.' : 'The applicant did NOT tick the permission box. Do not approve the logo.' }));
      if (d.logoConsent) body.appendChild(box('logoApproved', 'Logo looked at and approved for the home page (it is theirs, clear, and appropriate)', d.logoApproved));
    }
    var notes = h('textarea', { class: 'input', id: 'notes', maxlength: 1000, 'aria-label': 'Reviewer notes' }); notes.value = d.notes; notes.disabled = closed;
    body.appendChild(labelled('notes', 'Reviewer notes (private)', notes));
    if (!closed) body.appendChild(h('button', { type: 'button', class: 'btn btn--navy', text: 'Save checks and notes', 'on:click': function () {
      var p = { appId: d.appId, notes: notes.value }; Object.keys(boxes).forEach(function (k) { p[k] = boxes[k].checked; });
      call('adminReview', p).then(function (r) { refresh(r, 'Saved.'); });
    } }));

    if (isOwner()) {
      body.appendChild(h('h3', { text: 'Payment' }));
      var pay = h('div', { class: 'nav-row' });
      ['Pending', 'Confirmed', 'Rejected'].forEach(function (s) {
        var b = h('button', { type: 'button', class: 'btn ' + (d.paymentStatus === s ? 'btn--navy' : 'btn--ghost'), text: s, 'aria-pressed': d.paymentStatus === s ? 'true' : 'false', 'on:click': function () {
          call('adminPayment', { appId: d.appId, status: s }).then(function (r) { refresh(r, 'Payment marked ' + s + '.'); });
        } });
        b.disabled = closed; pay.appendChild(b);
      });
      body.appendChild(pay);
      body.appendChild(h('p', { class: 'hint', text: 'Confirm only after the money is in your account with reference ' + d.paymentRef + '.' }));
    }

    if (d.status === 'Approved') body.appendChild(h('p', { class: 'note', text: 'Approved' + (d.decidedAt ? ' on ' + d.decidedAt : '') + (d.decidedBy ? ' by ' + d.decidedBy : '') + '. Manage the vendor in the Vendors tab.' }));
    if (d.status === 'Declined') body.appendChild(h('p', { class: 'note', text: 'Declined: ' + d.decisionReason }));

    if (isOwner() && !closed) {
      body.appendChild(h('h3', { text: 'Decision' }));
      if (d.blockers.length) {
        body.appendChild(h('p', { class: 'hint', text: 'Before you can approve:' }));
        body.appendChild(h('ul', { class: 'plain' }, d.blockers.map(function (b) { return h('li', { text: b }); })));
      }
      var approve = h('button', { type: 'button', class: 'btn btn--gold', text: 'Approve and issue badge', 'on:click': function () {
        approve.disabled = true; approve.textContent = 'Issuing…';
        call('adminApprove', { appId: d.appId }).then(function (r) {
          if (!r.ok) { say(r.error.message, true); drawApp(); return; }
          say('Approved. Certificate ' + r.data.certNo + (r.data.emailSent ? ' issued and the vendor has been e-mailed.' : ' issued, but the e-mail could not be sent. Open Vendors and use Resend link.')); st.openApp = null; st.tab = 'vendors'; st.vendorQ = r.data.certNo; drawApp();
        });
      } });
      approve.disabled = d.blockers.length > 0;
      var reason = h('textarea', { class: 'input', id: 'decline-reason', maxlength: 600, 'aria-label': 'Reason for declining (sent to the applicant)' });
      var decline = h('button', { type: 'button', class: 'btn btn--ghost', text: 'Decline and e-mail reason', 'on:click': function () {
        if (reason.value.trim().length < 5) { reason.setAttribute('aria-invalid', 'true'); reason.focus(); return; }
        decline.disabled = true;
        call('adminDecline', { appId: d.appId, reason: reason.value }).then(function (r) { st.openApp = null; refresh(r, 'Declined.' + (r.ok && !r.data.emailSent ? ' The e-mail could not be sent.' : '')); });
      } });
      body.appendChild(approve);
      body.appendChild(labelled('decline-reason', 'Reason for declining (the applicant will read this)', reason));
      body.appendChild(decline);
    }
  }

  /* ---------- vendors ---------- */
  var STATE_KIND = { ACTIVE: 'green', EXPIRED: 'amber', SUSPENDED: 'amber', REVOKED: '', INVALID: '' };

  function drawVendors(body) {
    var sel = h('select', { class: 'input', 'aria-label': 'Show' });
    [['all', 'All'], ['active', 'Active'], ['expiring', 'Expiring in 30 days'], ['expired', 'Expired'], ['stopped', 'Suspended or revoked']].forEach(function (o) { sel.appendChild(h('option', { value: o[0], text: o[1] })); });
    sel.value = st.vendorFilter;
    var q = h('input', { class: 'input', type: 'search', placeholder: 'Search name, number or e-mail', 'aria-label': 'Search', maxlength: 60 }); q.value = st.vendorQ;
    var list = h('div', { class: 'list' });
    function load() {
      loading(list);
      call('adminVendors', { filter: st.vendorFilter, q: st.vendorQ }).then(function (r) {
        if (!r.ok) { failed(list, r); return; }
        clear(list);
        if (!r.data.vendors.length) list.appendChild(h('p', { class: 'note', text: 'No vendors found.' }));
        r.data.vendors.forEach(function (v) { list.appendChild(vendorCard(v, load)); });
      });
    }
    sel.addEventListener('change', function () { st.vendorFilter = sel.value; load(); });
    var t; q.addEventListener('input', function () { clearTimeout(t); t = setTimeout(function () { st.vendorQ = q.value.trim(); load(); }, 350); });
    clear(body);
    body.appendChild(h('div', { class: 'filters' }, [sel, q]));
    body.appendChild(list);
    load();
  }

  function vendorCard(v, reload) {
    var status = h('p', { class: 'field-error', role: 'status' });
    var card = h('article', { class: 'card vendor-card' }, [
      h('strong', { text: v.businessName }),
      h('p', { class: 'vendor-card__sub', text: v.certNo + ' · ' + v.email }),
      h('div', { class: 'chips' }, [chip(v.tier), chip(v.state, STATE_KIND[v.state]), chip('Expires ' + LT.fmtDate(v.expires)), chip(v.scans + ' scans'), v.logoShow ? chip('Logo on home page', 'green') : null, v.renewals ? chip(v.renewals + ' renewals') : null]),
      v.notes ? h('p', { class: 'hint', text: 'Note: ' + v.notes }) : null
    ]);
    if (isOwner()) {
      var reasonBox = h('textarea', { class: 'input', maxlength: 300, 'aria-label': 'Reason or note for ' + v.certNo }); reasonBox.hidden = true;
      var pending = '';
      var go = h('button', { type: 'button', class: 'btn btn--navy btn--sm', text: 'Confirm' }); go.hidden = true;
      function run(action, reason) {
        status.textContent = 'Working…';
        call('adminVendorAction', { cert: v.certNo, vendorAction: action, reason: reason || '' }).then(function (r) {
          if (!r.ok) { status.textContent = r.error.message; return; }
          say(action + ' done for ' + v.certNo + (r.data.emailSent === false ? ' (the e-mail could not be sent)' : '') + '.'); drawApp();
        });
      }
      function ask(action, label) { pending = action; reasonBox.hidden = false; go.hidden = false; reasonBox.setAttribute('aria-label', label); reasonBox.placeholder = label; reasonBox.focus(); }
      go.addEventListener('click', function () { if (pending) run(pending, reasonBox.value); });
      function act(label, action, needsText) {
        return h('button', { type: 'button', class: 'btn btn--ghost btn--sm', text: label, 'on:click': function () { if (needsText) ask(action, needsText); else run(action); } });
      }
      var row = h('div', { class: 'nav-row nav-row--tight' }, [
        h('button', { type: 'button', class: 'btn btn--ghost btn--sm', text: 'Copy badge link', 'on:click': function () {
          if (navigator.clipboard && navigator.clipboard.writeText && v.manageUrl) navigator.clipboard.writeText(v.manageUrl).then(function () { status.textContent = 'Link copied. It belongs to this vendor only.'; });
        } }),
        act('Resend link', 'resendLink'), act('Renew a year', 'renew'),
        v.storedStatus === 'Suspended' ? act('Reinstate', 'reinstate') : (v.storedStatus === 'Revoked' ? null : act('Suspend', 'suspend', 'Reason for suspending (sent to the vendor)')),
        v.storedStatus === 'Revoked' ? null : act('Revoke', 'revoke', 'Reason for revoking (sent to the vendor)'),
        v.canLogo ? (v.logoShow ? act('Hide logo on home page', 'logoOff') : act('Show logo on home page', 'logoOn')) : null,
        act('Note', 'note', 'Private note')
      ]);
      card.appendChild(row); card.appendChild(reasonBox); card.appendChild(go);
    }
    card.appendChild(status);
    return card;
  }

  /* ---------- reports ---------- */
  function drawReports(body) {
    var sel = h('select', { class: 'input', 'aria-label': 'Show' });
    [['open', 'Open'], ['New', 'New'], ['Acknowledged', 'Acknowledged'], ['Investigating', 'Investigating'], ['Closed', 'Closed'], ['all', 'All']].forEach(function (o) { sel.appendChild(h('option', { value: o[0], text: o[1] })); });
    sel.value = st.reportFilter || 'open';
    var list = h('div', { class: 'list' });
    function load() {
      loading(list);
      call('adminComplaints', { filter: st.reportFilter || 'open' }).then(function (r) {
        if (!r.ok) { failed(list, r); return; }
        clear(list);
        if (!r.data.complaints.length) list.appendChild(h('p', { class: 'note', text: 'No reports here.' }));
        r.data.complaints.forEach(function (c) { list.appendChild(reportCard(c)); });
      });
    }
    sel.addEventListener('change', function () { st.reportFilter = sel.value; load(); });
    clear(body); body.appendChild(h('div', { class: 'filters' }, [sel])); body.appendChild(list); load();
  }

  /* ---------- feedback (ratings) ---------- */
  function drawFeedback(body) {
    var sel = h('select', { class: 'input', 'aria-label': 'Show' });
    [['attention', 'Needs a decision'], ['all', 'All ratings'], ['hidden', 'Hidden']].forEach(function (o) { sel.appendChild(h('option', { value: o[0], text: o[1] })); });
    sel.value = st.fbFilter || 'attention';
    var list = h('div', { class: 'list' });
    function load() {
      loading(list);
      call('adminReviews', { filter: st.fbFilter || 'attention' }).then(function (r) {
        if (!r.ok) { failed(list, r); return; }
        clear(list);
        list.appendChild(h('p', { class: 'hint', text: r.data.openDisputes + ' open dispute(s) · ' + r.data.held + ' waiting for a check' }));
        if (!r.data.reviews.length) list.appendChild(h('p', { class: 'note', text: 'Nothing here.' }));
        r.data.reviews.forEach(function (x) { list.appendChild(feedbackCard(x)); });
      });
    }
    sel.addEventListener('change', function () { st.fbFilter = sel.value; load(); });
    clear(body); body.appendChild(h('div', { class: 'filters' }, [sel])); body.appendChild(list); load();
  }

  function feedbackCard(x) {
    var status = h('p', { class: 'field-error', role: 'status' });
    var card = h('article', { class: 'card vendor-card' }, [
      h('strong', { text: x.id + ' · ' + x.business + ' (' + x.cert + ')' }),
      h('div', { class: 'chips' }, [chip(x.stars + ' stars'), chip(x.status, x.status === 'Published' ? 'green' : 'amber'),
        x.dispute === 'Open' ? chip('Dispute open', 'amber') : (x.dispute ? chip('Dispute ' + x.dispute.toLowerCase()) : null),
        x.replyHidden ? chip('Reply hidden') : null]),
      h('p', { text: x.fullComment }),
      h('p', { class: 'hint', text: 'By ' + x.fullName + ' · ' + x.email + ' · bought ' + x.item + (x.amount ? ' (TTD ' + x.amount + ')' : '') + ' on ' + LT.fmtDate(x.purchaseDate) + ' via ' + x.platform }),
      x.heldReason ? h('p', { class: 'note', text: 'Waiting because: ' + x.heldReason }) : null,
      x.reply ? h('p', { class: 'note', text: 'Seller reply: ' + x.reply }) : null,
      x.dispute === 'Open' ? h('p', { class: 'note', text: 'Seller says (' + x.disputeReason + '): ' + x.disputeNote }) : null,
      x.decisionNote ? h('p', { class: 'hint', text: 'Decision note: ' + x.decisionNote }) : null
    ]);
    if (isOwner()) {
      var note = h('textarea', { class: 'input', maxlength: 300, rows: 2, 'aria-label': 'Note (required for hiding and for dispute decisions)', placeholder: 'Note (required for hiding and for dispute decisions; the seller is told)' });
      function act(label, action, kind) {
        return h('button', { type: 'button', class: 'btn btn--' + (kind || 'ghost') + ' btn--sm', text: label, 'on:click': function () {
          status.textContent = 'Working…';
          call('adminReviewAction', { id: x.id, reviewAction: action, note: note.value }).then(function (r) {
            if (!r.ok) { status.textContent = r.error.message; return; }
            say(x.id + ': done.'); drawApp();
          });
        } });
      }
      var btns = [];
      if (x.status === 'Held') btns.push(act('Publish', 'publish', 'navy'));
      if (x.dispute === 'Open') { btns.push(act('Uphold dispute (hide review)', 'upholdDispute', 'navy')); btns.push(act('Dismiss dispute (keep review)', 'dismissDispute')); }
      if (x.status === 'Hidden') btns.push(act('Restore', 'restore')); else btns.push(act('Hide', 'hide'));
      if (x.reply) btns.push(x.replyHidden ? act('Show reply', 'showReply') : act('Hide reply', 'hideReply'));
      card.appendChild(note); card.appendChild(h('div', { class: 'nav-row nav-row--tight' }, btns));
    }
    card.appendChild(status);
    return card;
  }

  function reportCard(c) {
    var status = h('p', { class: 'field-error', role: 'status' });
    var card = h('article', { class: 'card vendor-card' }, [
      h('strong', { text: c.type + ' · ' + c.id }),
      h('p', { class: 'vendor-card__sub', text: 'About: ' + (c.subject || '-') + (c.matchedCert ? ' (matched ' + c.matchedCert + ')' : '') }),
      h('div', { class: 'chips' }, [chip(c.status, c.status === 'Closed' ? 'green' : 'gold'), c.priority === 'Priority' ? chip('Priority', 'amber') : null,
        c.dueBy ? chip((c.overdue ? 'OVERDUE ' : 'Reply by ') + LT.fmtDate(c.dueBy), c.overdue ? 'amber' : '') : null]),
      h('p', { text: c.details }),
      h('p', { class: 'hint', text: 'From: ' + (c.name || 'anonymous') + (c.email ? ' · ' + c.email : ' (no e-mail given)') + ' · received ' + c.received }),
      c.outcome ? h('p', { class: 'note', text: 'Outcome: ' + c.outcome }) : null
    ]);
    if (isOwner() && c.status !== 'Closed') {
      var outcome = h('textarea', { class: 'input', maxlength: 600, 'aria-label': 'Outcome (sent to the reporter when you close)', placeholder: 'Outcome (sent to the reporter when you close)' });
      function set(s) {
        status.textContent = 'Working…';
        call('adminComplaintUpdate', { id: c.id, status: s, outcome: outcome.value }).then(function (r) {
          if (!r.ok) { status.textContent = r.error.message; return; }
          say(c.id + ' is now ' + s + (r.data.emailed === false ? ' (the e-mail could not be sent)' : '') + '.'); drawApp();
        });
      }
      var row = h('div', { class: 'nav-row nav-row--tight' }, [
        c.status === 'New' ? h('button', { type: 'button', class: 'btn btn--ghost btn--sm', text: 'Acknowledge', 'on:click': function () { set('Acknowledged'); } }) : null,
        c.status !== 'Investigating' ? h('button', { type: 'button', class: 'btn btn--ghost btn--sm', text: 'Investigating', 'on:click': function () { set('Investigating'); } }) : null,
        h('button', { type: 'button', class: 'btn btn--navy btn--sm', text: 'Close with outcome', 'on:click': function () { set('Closed'); } })
      ]);
      card.appendChild(outcome); card.appendChild(row);
    }
    card.appendChild(status);
    return card;
  }

  /* ---------- log ---------- */
  function drawLog(body) {
    loading(body);
    call('adminLog').then(function (r) {
      if (!r.ok) { failed(body, r); return; }
      clear(body);
      var rows = r.data.entries.map(function (e) {
        return h('tr', {}, [h('td', { text: e.at }), h('td', { text: e.actor }), h('td', { text: e.action }), h('td', { text: e.target }), h('td', { text: e.note })]);
      });
      body.appendChild(h('div', { class: 'table-wrap' }, [h('table', { class: 'log' }, [
        h('thead', {}, [h('tr', {}, ['When', 'Who', 'What', 'About', 'Note'].map(function (x) { return h('th', { scope: 'col', text: x }); }))]), h('tbody', {}, rows)])]));
    });
  }

  if (st.token) drawApp(); else drawLogin();
})();
