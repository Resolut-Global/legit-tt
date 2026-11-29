/* LEGIT-TT  |  rate.js
   Two jobs on one page:
   1. rate.html?c=LTT-2026-00001  : the rating form for that seller.
   2. rate.html?confirm=..&token=.. : the link in the buyer's e-mail, which confirms the rating.
   A rating counts only after the buyer confirms their e-mail. */
(function () {
  var h = LT.h, root = document.getElementById('app');
  var tagEl = document.getElementById('tagline'); if (tagEl && LT.cfg.TAGLINE) tagEl.textContent = LT.cfg.TAGLINE;
  var qs = new URLSearchParams(location.search);
  var cert = (qs.get('c') || '').trim().slice(0, 20), confirmId = (qs.get('confirm') || '').trim().slice(0, 24), token = (qs.get('token') || '').trim().slice(0, 40);
  var title = document.getElementById('page-title'), hint = document.getElementById('page-hint');
  var st = { stars: 0, comment: '', name: '', email: '', item: '', purchaseDate: '', amount: '', platform: '', consent: false };
  var errors = {}, top = '', vendorName = '';

  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); }
  function card(heading, lines, kind) {
    clear(root);
    root.appendChild(h('div', { class: 'done-card' + (kind === 'bad' ? ' done-card--bad' : ''), role: kind === 'bad' ? 'alert' : 'status' },
      [h('h2', { text: heading })].concat(lines.map(function (t) { return h('p', { text: t }); }))));
    root.appendChild(h('a', { class: 'btn btn--navy', href: 'index.html', text: 'Back to home' }));
    window.scrollTo(0, 0);
  }
  function ymd(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }

  /* ---------- confirm ---------- */
  function confirm() {
    if (title) title.textContent = 'Confirming your rating';
    if (hint) hint.textContent = '';
    root.appendChild(h('div', { class: 'skeleton', role: 'presentation' }));
    LT_API.post('reviewConfirm', { confirm: confirmId, token: token }).then(function (r) {
      if (!r.ok) {
        card('We could not confirm that', [r.error.code === 'expired' ? 'This link has expired. Please rate the seller again and use the new link.' : (r.error.message || 'Please try again.')], 'bad');
        return;
      }
      var d = r.data;
      if (d.status === 'Held') card('Thank you. Your rating is confirmed.', ['It will appear once our team has looked at it. We check comments that contain links or contact details.']);
      else card('Thank you. Your rating is now showing.', ['Your rating for ' + d.businessName + ' is live.']);
      if (d.certNo) root.insertBefore(h('p', {}, [h('a', { href: 'verify.html?c=' + encodeURIComponent(d.certNo), text: 'See ' + d.businessName + ' on LEGIT-TT' })]), root.lastChild);
    });
  }

  /* ---------- form ---------- */
  function field(id, label, control, hint) {
    if (errors[id]) control.setAttribute('aria-invalid', 'true');
    return h('div', { class: 'field' }, [h('label', { for: id, text: label }), control, hint ? h('p', { class: 'hint', text: hint }) : null,
      h('p', { class: 'field-error', role: 'alert', text: errors[id] || '' })]);
  }
  function input(id, key, attrs) {
    var a = { class: 'input', id: id, name: id }; Object.keys(attrs || {}).forEach(function (k) { a[k] = attrs[k]; });
    var el = h('input', a); el.value = st[key]; el.addEventListener('input', function () { st[key] = el.value; }); return el;
  }

  function starPicker() {
    var labels = ['Poor', 'Fair', 'Good', 'Very good', 'Excellent'];
    var set = h('fieldset', { class: 'starpick', 'aria-describedby': 'stars-err' }, [h('legend', { text: 'Your rating' })]);
    var row = h('div', { class: 'starpick__row' });
    for (var i = 5; i >= 1; i--) (function (n) {          // built 5 to 1 and shown reversed, so a star lights up with all the stars below it
      var r = h('input', { type: 'radio', name: 'stars', id: 'star' + n, value: String(n) });
      r.checked = st.stars === n;
      r.addEventListener('change', function () { st.stars = n; errors.stars = ''; var e = document.getElementById('stars-err'); if (e) e.textContent = ''; shout.textContent = labels[n - 1]; });
      row.appendChild(h('span', { class: 'starpick__opt' }, [r, h('label', { for: 'star' + n, 'aria-label': n + (n === 1 ? ' star' : ' stars') + ', ' + labels[n - 1], text: '★' })]));
    })(i);
    var shout = h('span', { class: 'starpick__word', 'aria-hidden': 'true', text: st.stars ? labels[st.stars - 1] : '' });
    set.appendChild(h('div', { class: 'starpick__wrap' }, [row, shout]));
    set.appendChild(h('p', { class: 'field-error', id: 'stars-err', role: 'alert', text: errors.stars || '' }));
    return set;
  }

  function draw() {
    clear(root);
    var today = new Date(), oldest = new Date(Date.now() - 180 * 86400000);
    var comment = h('textarea', { class: 'input', id: 'comment', name: 'comment', maxlength: 600, rows: 5 }); comment.value = st.comment;
    comment.addEventListener('input', function () { st.comment = comment.value; });
    var platform = h('select', { class: 'input', id: 'platform', name: 'platform' });
    platform.appendChild(h('option', { value: '', text: 'Choose one' }));
    ['Facebook', 'Instagram', 'WhatsApp', 'Other'].forEach(function (o) { platform.appendChild(h('option', { value: o, text: o })); });
    platform.value = st.platform; platform.addEventListener('change', function () { st.platform = platform.value; });
    var consent = h('input', { type: 'checkbox', id: 'consent', name: 'consent' }); consent.checked = st.consent;
    consent.addEventListener('change', function () { st.consent = consent.checked; });
    var send = h('button', { type: 'submit', class: 'btn btn--gold btn--block', text: 'Send my rating' });
    var form = h('form', { novalidate: true, class: 'form-grid' }, [
      top ? h('p', { class: 'alert', role: 'alert', text: top }) : null,
      h('p', { class: 'note', text: 'You are rating ' + vendorName + ' (' + cert + '). You can rate a purchase made in the last 180 days, once per seller.' }),
      starPicker(),
      field('comment', 'What happened?', comment, 'Was it as described? Did it arrive on time? Please leave out phone numbers, links and other private details.'),
      field('item', 'What did you buy?', input('item', 'item', { type: 'text', maxlength: 100, autocomplete: 'off' }), 'We use this to check the purchase if there is a dispute. It is not shown to the public.'),
      field('purchaseDate', 'Date you bought it', input('purchaseDate', 'purchaseDate', { type: 'date', min: ymd(oldest), max: ymd(today) })),
      field('amount', 'Amount paid in TTD (optional)', input('amount', 'amount', { type: 'text', inputmode: 'decimal', maxlength: 12, autocomplete: 'off' }), 'Not shown to the public.'),
      field('platform', 'Where did you buy from?', platform),
      field('name', 'Your name', input('name', 'name', { type: 'text', maxlength: 60, autocomplete: 'name' }), 'Only your first name and the first letter of your last name are shown.'),
      field('email', 'Your e-mail', input('email', 'email', { type: 'email', maxlength: 254, autocomplete: 'email', inputmode: 'email' }), 'We send a link to confirm your rating. We never publish it or give it to the seller.'),
      h('div', { class: 'field' }, [
        h('div', { class: 'choice' }, [consent, h('label', { for: 'consent', text: 'I really bought this from the seller. I allow LEGIT-TT to show my rating and comment with my first name and last initial.' })]),
        h('p', { class: 'field-error', role: 'alert', text: errors.consent || '' })
      ]),
      h('div', { class: 'hp', 'aria-hidden': 'true' }, [h('label', { for: 'website', text: 'Leave this empty' }), h('input', { type: 'text', id: 'website', name: 'website', tabindex: '-1', autocomplete: 'off' })]),
      send
    ]);
    form.addEventListener('submit', function (e) {
      e.preventDefault(); errors = {}; top = '';
      send.disabled = true; send.textContent = 'Sending…';
      var hp = document.getElementById('website');
      LT_API.post('reviewSubmit', {
        cert: cert, stars: st.stars ? String(st.stars) : '', comment: st.comment.trim(), item: st.item.trim(), purchaseDate: st.purchaseDate, amount: st.amount.trim(),
        platform: st.platform, name: st.name.trim(), email: st.email.trim(), consent: st.consent, website: hp ? hp.value : ''
      }).then(function (r) {
        if (!r.ok) {
          if (r.error.fields) { errors = r.error.fields; top = 'Please fix the highlighted items.'; } else top = r.error.message;
          draw(); window.scrollTo(0, 0); return;
        }
        if (r.data.emailSent) card('Check your e-mail', ['We sent a link to ' + st.email.trim() + '. Open it to confirm your rating. Your rating will not show until you do.', 'The link works for 7 days. If you cannot find it, check your spam folder.']);
        else card('We could not send the confirmation e-mail', ['Please try again tomorrow. Your rating has not been shown.'], 'bad');
      });
    });
    root.appendChild(form);
  }

  function start() {
    if (!cert) { card('Which seller?', ['Open this page from a seller\'s result on LEGIT-TT, using the "Rate this seller" link.'], 'bad'); return; }
    root.appendChild(h('div', { class: 'skeleton', role: 'presentation' }));
    LT_API.get('ratings', { cert: cert }).then(function (r) {
      if (!r.ok) { card('We could not open this', [r.error.message || 'Please try again.'], 'bad'); return; }
      vendorName = r.data.businessName;
      if (!r.data.canRate) { card('Ratings are closed for this seller', ['You can rate a seller only while their LEGIT-TT certification is active.'], 'bad'); return; }
      draw();
    });
  }

  if (confirmId && token) confirm(); else start();
})();
