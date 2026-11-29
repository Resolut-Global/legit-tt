/* LEGIT-TT  |  my-badge.js
   The page a certified seller opens from their private e-mailed link. They download their badge here.
   There is no password: the link itself (certificate number + secret key) is the key.
   The QR on a badge carries the certificate number and the badge code, so a scan is counted and checked. */
(function () {
  var h = LT.h, icon = LT.icon;
  var out = document.getElementById('out');
  var params = new URLSearchParams(location.search);
  var cert = (params.get('cert') || '').trim(), key = (params.get('key') || '').trim();
  var tagEl = document.getElementById('tagline'); if (tagEl && LT.cfg.TAGLINE) tagEl.textContent = LT.cfg.TAGLINE;

  function clear() { while (out.firstChild) out.removeChild(out.firstChild); }
  function show(nodes) { clear(); nodes.forEach(function (n) { if (n) out.appendChild(n); }); }

  /* ---------- lost link ---------- */
  function lostLink(msg) {
    var c = h('input', { class: 'input', id: 'lc', type: 'text', autocapitalize: 'characters', placeholder: 'LTT-2026-00001', maxlength: 20 }); c.value = cert;
    var e = h('input', { class: 'input', id: 'le', type: 'email', autocomplete: 'email', maxlength: 254 });
    var note = h('p', { class: 'field-error', role: 'alert' });
    var btn = h('button', { type: 'submit', class: 'btn btn--gold btn--block', text: 'E-mail me a new link' });
    var form = h('form', { class: 'card admin__login', novalidate: true }, [
      h('h2', { text: 'Lost your link?' }),
      h('p', { text: 'Enter your certificate number and the e-mail address you applied with. We will send a new private link to that address.' }),
      h('div', { class: 'field' }, [h('label', { for: 'lc', text: 'Certificate number' }), c]),
      h('div', { class: 'field' }, [h('label', { for: 'le', text: 'E-mail address' }), e]), note, btn]);
    form.addEventListener('submit', function (ev) {
      ev.preventDefault(); note.textContent = ''; btn.disabled = true;
      LT_API.post('vendorLink', { cert: c.value.trim(), email: e.value.trim() }).then(function (r) {
        btn.disabled = false;
        if (!r.ok) { note.textContent = r.error.message; return; }
        form.replaceWith(h('div', { class: 'done-card', role: 'status' }, [h('h2', { text: 'Check your e-mail' }), h('p', { text: r.data.message }), h('p', { class: 'hint', text: 'It can take a few minutes. Look in spam too.' })]));
      });
    });
    show([msg ? h('p', { class: 'alert', role: 'alert', text: msg }) : null, form]);
  }

  /* ---------- badges ---------- */
  function loadShield() {
    return new Promise(function (resolve) { var img = new Image(); img.onload = function () { resolve(img); }; img.onerror = function () { resolve(null); }; img.src = 'assets/img/shield.png'; });
  }
  function loadFonts() {
    if (!(document.fonts && document.fonts.load)) return Promise.resolve();
    return Promise.all([document.fonts.load('800 40px Inter'), document.fonts.load('700 40px Inter'), document.fonts.load('600 28px Inter')]).catch(function () {});
  }

  function download(canvas, name) {
    canvas.toBlob(function (blob) {
      if (!blob) return;
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    }, 'image/png');
  }

  var VARIANTS = [
    { id: 'large', title: 'Standard badge', use: 'For posts, flyers and print. Has a white card, so it looks right on any background.', width: 1200 },
    { id: 'small', title: 'WhatsApp badge', use: 'For WhatsApp profile pictures and chats. A larger QR code survives WhatsApp compression.', width: 1200 },
    { id: 'shield', title: 'Photo shield', use: 'See-through background. Place it on product photos, about half the width of the picture so the QR code stays scannable.', width: 1000 }
  ];

  function badgeCard(v, vr, shield) {
    var canvas = document.createElement('canvas');
    LegitBadge.render(canvas, { shieldImg: shield, qrcode: qrcode, certNo: v.certNo, year: v.badgeYear, tier: v.tier, registered: v.registeredBusiness, url: v.verifyUrl, variant: vr.id, width: vr.width });
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', vr.title + ' for ' + v.businessName);
    var btn = h('button', { type: 'button', class: 'btn btn--gold btn--block', text: 'Download PNG', 'on:click': function () { download(canvas, 'LEGIT-TT-' + v.certNo + '-' + vr.id + '.png'); } });
    return h('figure', { class: 'badge-pick' + (vr.id === 'shield' ? ' badge-pick--checker' : '') }, [
      h('div', { class: 'badge-pick__art' }, [canvas]),
      h('figcaption', {}, [h('strong', { text: vr.title }), h('p', { text: vr.use }), btn])
    ]);
  }

  /* ---------- printable certificate (Standard and Premium) ---------- */
  function certificate(v, shield) {
    var qr = document.createElement('canvas');
    LegitBadge.render(qr, { shieldImg: shield, qrcode: qrcode, certNo: v.certNo, year: v.badgeYear, tier: v.tier, registered: v.registeredBusiness, url: v.verifyUrl, variant: 'large', width: 600 });
    var sheet = h('section', { class: 'certificate', 'aria-label': 'Certificate' }, [
      v.coBranded ? h('img', { class: 'certificate__co', src: 'assets/img/resolut-white.png', alt: 'Resolut Global', width: 150, height: 66 }) : null,
      h('p', { class: 'certificate__kicker', text: 'LEGIT-TT · ' + (LT.cfg.TAGLINE || 'Buy Secure') }),
      h('h2', { text: 'Certificate of Verification' }),
      h('p', { text: 'This certifies that' }),
      h('p', { class: 'certificate__name', text: v.businessName }),
      h('p', { text: 'has been checked by LEGIT-TT, a Resolut Global service, and is certified at the ' + v.tier + ' level' + (v.registeredBusiness ? ' as a Registered Business' : '') + '.' }),
      h('dl', { class: 'certificate__facts' }, [
        h('div', {}, [h('dt', { text: 'Certificate number' }), h('dd', { text: v.certNo })]),
        h('div', {}, [h('dt', { text: 'Issued' }), h('dd', { text: LT.fmtDate(v.issued) })]),
        h('div', {}, [h('dt', { text: 'Valid until' }), h('dd', { text: LT.fmtDate(v.expires) })])
      ]),
      h('div', { class: 'certificate__qr' }, [qr]),
      h('p', { class: 'certificate__fine', text: 'Anyone can confirm this certificate live by scanning the QR code. LEGIT-TT confirms who a seller is; it does not guarantee any product or service.' })
    ]);
    var btn = h('button', { type: 'button', class: 'btn btn--navy no-print', text: 'Print or save as PDF', 'on:click': function () {
      document.body.classList.add('print-cert');
      var done = function () { document.body.classList.remove('print-cert'); window.removeEventListener('afterprint', done); };
      window.addEventListener('afterprint', done); window.print();
    } });
    return h('div', {}, [h('h2', { class: 'no-print', text: 'Your certificate' }), h('p', { class: 'hint no-print', text: 'Choose "Save as PDF" in the print window to keep a PDF copy.' }), sheet, btn]);
  }

  function showBadge(v) {
    document.title = v.businessName + ' | My badge | LEGIT-TT';
    var state = v.state, live = state === 'ACTIVE';
    var banner = h('section', { class: 'banner banner--' + (live ? 'active' : (state === 'EXPIRED' ? 'expired' : 'notcert')) }, [
      icon(live ? 'check' : (state === 'EXPIRED' ? 'clock' : 'x')),
      h('div', {}, [h('div', { class: 'banner__label', text: live ? 'ACTIVE' : (state === 'EXPIRED' ? 'EXPIRED' : 'NOT CERTIFIED') }),
        h('div', { class: 'banner__sub', text: live ? 'Valid until ' + LT.fmtDate(v.expires) : (state === 'EXPIRED' ? 'Expired on ' + LT.fmtDate(v.expires) + '. Contact us to renew.' : 'Your certification is paused or withdrawn. Do not show the badge.') })])
    ]);
    var head = h('article', { class: 'card' }, [
      h('h2', { class: 'vendor__name', text: v.businessName }),
      h('dl', { class: 'facts' }, [
        h('div', {}, [h('dt', { text: 'Certificate number' }), h('dd', { text: v.certNo })]),
        h('div', {}, [h('dt', { text: 'Level' }), h('dd', { text: v.tier + (v.registeredBusiness ? ' · Registered Business' : '') })]),
        h('div', {}, [h('dt', { text: 'Year on badge' }), h('dd', { text: v.badgeYear })])
      ]),
      h('p', { class: 'note', text: 'This page is private to you. Do not share the link: anyone who has it can download your badge. Your certificate number never changes, even when you renew.' })
    ]);
    if (!live) {
      show([banner, head, h('p', { class: 'note', text: 'Write to ' + LT.cfg.CONTACT_EMAIL + ' and quote ' + v.certNo + '.' })]);
      return;
    }
    show([banner, head, h('div', { class: 'skeleton', role: 'presentation' })]);
    Promise.all([loadShield(), loadFonts()]).then(function (r) {
      var shield = r[0];
      if (!shield || typeof LegitBadge === 'undefined' || typeof qrcode === 'undefined') {
        show([banner, head, h('p', { class: 'alert', role: 'alert', text: 'We could not draw your badge on this device. Please try again, or use another browser.' })]);
        return;
      }
      var picks = h('div', { class: 'badge-picks' }, VARIANTS.map(function (vr) { return badgeCard(v, vr, shield); }));
      show([banner, head, h('h2', { text: 'Download your badge' }),
        h('p', { text: 'Use it on your product photos and profile. Keep the QR code clear and unstretched.' }), picks,
        v.pdfCert ? certificate(v, shield) : null,
        h('p', { class: 'hint hint--spaced no-print', text: 'Questions? E-mail ' + LT.cfg.CONTACT_EMAIL + ' and quote ' + v.certNo + '.' })]);
    });
  }

  if (!cert || !key) { lostLink(''); return; }
  show([h('div', { class: 'skeleton', role: 'presentation' })]);
  LT_API.get('vendorBadge', { cert: cert, key: key }).then(function (r) {
    if (r.ok) { showBadge(r.data); return; }
    lostLink(r.error && r.error.code === 'network' ? r.error.message : 'That link is not valid or has been changed. You can get a new one below.');
  });
})();
