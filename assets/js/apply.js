/* LEGIT-TT  |  apply.js
   The application form: choose a plan, tell us about the business, add your pages, add your documents, review and send.
   Photos are shrunk on the phone before sending. Everything from the server is placed with textContent.
   Nothing is kept in the browser after you leave the page. */
(function () {
  var h = LT.h, icon = LT.icon;
  var root = document.getElementById('app');
  var tagEl = document.getElementById('tagline');
  if (tagEl && LT.cfg.TAGLINE) tagEl.textContent = LT.cfg.TAGLINE;

  var MAX_EDGE = 1600, JPEG_Q = 0.85;
  var STEP_NAMES = ['Plan', 'About you', 'Your pages', 'Documents', 'Review'];
  var cfg = null;
  var st = {
    step: 0, tier: '', type: '', fullName: '', businessName: '', category: '', email: '', phone: '', whatsapp: '', staffCount: '',
    links: [''], directoryOptIn: true, logoConsent: false, fraudAnswer: '', fraudDetails: '', consent: false, signatureName: '',
    docs: {},                // kind -> { name, data, thumb, uploaded }
    appId: '', uploadToken: '', busy: false
  };
  var errors = {};          // field -> message
  var topError = '';

  /* ---------- helpers ---------- */
  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); }
  function money(n) { return 'TTD ' + Number(n).toLocaleString('en-GB'); }
  function tierInfo() { return cfg && st.tier ? cfg.tiers[st.tier] : null; }
  function required() {
    var t = tierInfo();
    return ['id', 'selfie'].concat(t && t.needsRegDoc ? ['reg'] : []);
  }
  function stepOf(field) {
    var map = { tier: 0, type: 1, fullName: 1, businessName: 1, category: 1, email: 1, phone: 1, whatsapp: 1, staffCount: 1, links: 2, fraudAnswer: 2, fraudDetails: 2, consent: 4, signatureName: 4 };
    return map.hasOwnProperty(field) ? map[field] : 0;
  }

  function fieldBlock(id, label, control, hint) {
    var err = h('p', { class: 'field-error', id: id + '-err', role: 'alert', text: errors[id] || '' });
    if (errors[id]) { control.setAttribute('aria-invalid', 'true'); }
    var desc = [hint ? id + '-hint' : '', id + '-err'].filter(Boolean).join(' ');
    control.setAttribute('aria-describedby', desc);
    return h('div', { class: 'field' }, [
      h('label', { for: id, text: label }),
      control,
      hint ? h('p', { class: 'hint', id: id + '-hint', text: hint }) : null,
      err
    ]);
  }

  function textInput(id, key, attrs) {
    var a = { class: 'input', id: id, name: id, value: st[key] };
    Object.keys(attrs || {}).forEach(function (k) { a[k] = attrs[k]; });
    var el = h('input', a);
    el.value = st[key];
    el.addEventListener('input', function () { st[key] = el.value; });
    return el;
  }

  function selectInput(id, key, options, placeholder) {
    var el = h('select', { class: 'input', id: id, name: id });
    el.appendChild(h('option', { value: '', text: placeholder }));
    options.forEach(function (o) { el.appendChild(h('option', { value: o, text: o })); });
    el.value = st[key];
    el.addEventListener('change', function () { st[key] = el.value; });
    return el;
  }

  function progress() {
    var list = h('ol', { class: 'steps', 'aria-hidden': 'true' });
    STEP_NAMES.forEach(function (n, i) { list.appendChild(h('li', { class: i < st.step ? 'is-done' : (i === st.step ? 'is-now' : '') })); });
    return h('div', {}, [list, h('p', { class: 'step-label', text: 'Step ' + (st.step + 1) + ' of ' + STEP_NAMES.length + ': ' + STEP_NAMES[st.step] })]);
  }

  function alertBox() { return topError ? h('p', { class: 'alert', role: 'alert', text: topError }) : null; }

  function navRow(back, nextLabel, onNext) {
    var row = h('div', { class: 'nav-row' });
    if (back) row.appendChild(h('button', { type: 'button', class: 'btn btn--ghost', text: 'Back', 'on:click': function () { go(st.step - 1); } }));
    var next = h('button', { type: 'button', class: 'btn btn--gold', text: nextLabel, 'on:click': onNext });
    row.appendChild(next);
    return row;
  }

  function go(n) {
    st.step = Math.max(0, Math.min(STEP_NAMES.length - 1, n));
    errors = {}; topError = '';
    draw();
    window.scrollTo(0, 0);
    var hd = root.querySelector('.step-label'); if (hd) { hd.setAttribute('tabindex', '-1'); hd.focus({ preventScroll: true }); }
  }

  /* ---------- step 0: plan ---------- */
  function tierCard(name) {
    var t = cfg.tiers[name];
    var radio = h('input', { type: 'radio', name: 'tier', value: name });
    radio.checked = st.tier === name;
    radio.addEventListener('change', function () { st.tier = name; errors = {}; if (!cfg.tiers[name].homeLogo) { delete st.docs.logo; st.logoConsent = false; } var lim = cfg.tiers[name].linkLimit; if (st.links.length > lim) st.links = st.links.slice(0, lim); });
    var bullets = [
      'Up to ' + t.linkLimit + (t.linkLimit === 1 ? ' page or profile' : ' pages or profiles') + ' on your badge',
      t.registeredMarker ? '"Registered Business" shown on your result' : null,
      'Reviewed within ' + t.reviewDays + ' working days',
      t.pdfCert ? (name === 'Premium' ? 'Co-branded PDF certificate' : 'PDF certificate') : null,
      name === 'Premium' ? 'Featured in the directory, first in your category' : 'Listed in the directory (optional)',
      t.homeLogo ? 'Your logo on the LEGIT-TT home page' : null,
      t.featurePosts ? t.featurePosts + (t.featurePosts === 1 ? ' feature post' : ' feature posts') + ' per year' : null,
      'Complaints answered within ' + t.complaintDays + ' working days'
    ].filter(Boolean);
    return h('label', { class: 'tier' }, [
      radio,
      h('div', { class: 'tier__top' }, [h('span', { class: 'tier__name' }, [name, name === 'Standard' ? h('span', { class: 'tier__flag', text: 'Popular' }) : null]), h('span', { class: 'tier__fee', text: money(t.fee) + ' / year' })]),
      h('p', { class: 'tier__who', text: t.who }),
      h('ul', {}, bullets.map(function (b) { return h('li', { text: b }); }))
    ]);
  }

  function drawTier() {
    var box = h('div', {}, [h('h2', { text: 'Choose your plan' }), h('div', { class: 'tiers' }, cfg.tierOrder.map(tierCard))]);
    if (errors.tier) box.appendChild(h('p', { class: 'field-error', role: 'alert', text: errors.tier }));
    box.appendChild(h('p', { class: 'hint', text: 'Pay once a year. You pay after we have checked your documents, never before. ' + (cfg.paymentInstructions ? '' : 'Payment details will be sent to you.') }));
    box.appendChild(navRow(false, 'Continue', function () {
      if (!st.tier) { errors.tier = 'Choose a plan to continue.'; draw(); return; }
      go(1);
    }));
    return box;
  }

  /* ---------- step 1: about ---------- */
  function drawAbout() {
    var staff = textInput('staffCount', 'staffCount', { type: 'text', inputmode: 'numeric', maxlength: 4, autocomplete: 'off' });
    var grid = h('div', { class: 'form-grid form-grid--2' }, [
      fieldBlock('type', 'I am applying as', selectInput('type', 'type', cfg.types, 'Choose one')),
      fieldBlock('category', 'What you mainly sell', selectInput('category', 'category', cfg.categories, 'Choose one')),
      fieldBlock('fullName', 'Your full name', textInput('fullName', 'fullName', { type: 'text', autocomplete: 'name', maxlength: 80 }), 'As it appears on your photo ID.'),
      fieldBlock('businessName', 'Name you sell under', textInput('businessName', 'businessName', { type: 'text', autocomplete: 'organization', maxlength: 80 }), 'This is the name buyers will see.'),
      fieldBlock('email', 'E-mail address', textInput('email', 'email', { type: 'email', autocomplete: 'email', inputmode: 'email', maxlength: 254 }), 'We send your receipt and updates here. We never publish it.'),
      fieldBlock('phone', 'Phone number', textInput('phone', 'phone', { type: 'tel', autocomplete: 'tel', inputmode: 'tel', maxlength: 25 }), 'Kept private.'),
      fieldBlock('whatsapp', 'WhatsApp number (optional)', textInput('whatsapp', 'whatsapp', { type: 'tel', inputmode: 'tel', maxlength: 25 })),
      fieldBlock('staffCount', 'How many people work in the business, including you?', staff)
    ]);
    return h('div', {}, [h('h2', { text: 'About you and your business' }), grid,
      navRow(true, 'Continue', function () { if (checkAbout()) go(2); else draw(); })]);
  }

  function checkAbout() {
    errors = {};
    if (!st.type) errors.type = 'Choose Individual, Business or Partnership.';
    if (!st.category) errors.category = 'Choose what you mainly sell.';
    if (st.fullName.trim().length < 2) errors.fullName = 'Please enter your full name.';
    if (st.businessName.trim().length < 2) errors.businessName = 'Please enter the name you sell under.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(st.email.trim())) errors.email = 'Enter a valid e-mail address.';
    if (st.phone.replace(/\D/g, '').length < 7) errors.phone = 'Enter a phone number, for example 868 555 0123.';
    if (st.whatsapp.trim() && st.whatsapp.replace(/\D/g, '').length < 7) errors.whatsapp = 'That number does not look right. Leave it blank if you have none.';
    if (!/^\d{1,4}$/.test(st.staffCount.trim())) errors.staffCount = 'Enter a number, for example 1.';
    if (/[<>]/.test(st.fullName + st.businessName)) errors.businessName = 'Please use letters, numbers and ordinary punctuation only.';
    return !Object.keys(errors).length;
  }

  /* ---------- step 2: pages ---------- */
  function drawPages() {
    var t = tierInfo();
    var box = h('div', {}, [h('h2', { text: 'Where do you sell?' }),
      h('p', { text: 'Paste the address of each Facebook, Instagram or WhatsApp page you sell from. ' + st.tier + ' covers up to ' + t.linkLimit + (t.linkLimit === 1 ? '.' : '.') })]);
    var rows = h('div', {});
    st.links.forEach(function (val, i) {
      var inp = h('input', { class: 'input', type: 'url', inputmode: 'url', autocapitalize: 'off', placeholder: 'https://facebook.com/yourpage', 'aria-label': 'Page address ' + (i + 1), maxlength: 300 });
      inp.value = val;
      inp.addEventListener('input', function () { st.links[i] = inp.value; });
      var row = h('div', { class: 'link-row' }, [inp]);
      if (st.links.length > 1) row.appendChild(h('button', { type: 'button', class: 'btn btn--ghost btn--sm', 'aria-label': 'Remove page ' + (i + 1), text: 'Remove', 'on:click': function () { st.links.splice(i, 1); draw(); } }));
      rows.appendChild(row);
    });
    box.appendChild(rows);
    if (errors.links) box.appendChild(h('p', { class: 'field-error', role: 'alert', text: errors.links }));
    if (st.links.length < t.linkLimit) box.appendChild(h('button', { type: 'button', class: 'btn btn--ghost btn--sm', text: 'Add another page', 'on:click': function () { st.links.push(''); draw(); } }));
    box.appendChild(h('p', { class: 'hint hint--spaced', text: 'After you apply we will give you a short code to post on each page, to prove the account is yours.' }));

    var dir = h('input', { type: 'checkbox', id: 'dir' }); dir.checked = st.directoryOptIn;
    dir.addEventListener('change', function () { st.directoryOptIn = dir.checked; });
    box.appendChild(h('div', { class: 'choice' }, [dir, h('label', { for: 'dir', text: 'List my business in the public LEGIT-TT directory so buyers can find me.' })]));

    var yes = h('input', { type: 'radio', name: 'fraud', id: 'fraud-yes', value: 'Yes' }), no = h('input', { type: 'radio', name: 'fraud', id: 'fraud-no', value: 'No' });
    yes.checked = st.fraudAnswer === 'Yes'; no.checked = st.fraudAnswer === 'No';
    var detail = h('textarea', { class: 'input', id: 'fraudDetails', name: 'fraudDetails', maxlength: 600 });
    detail.value = st.fraudDetails;
    detail.addEventListener('input', function () { st.fraudDetails = detail.value; });
    var detailWrap = h('div', { class: 'field' }, [
      h('label', { for: 'fraudDetails', text: 'Please explain briefly' }), detail,
      h('p', { class: 'field-error', id: 'fraudDetails-err', role: 'alert', text: errors.fraudDetails || '' })]);
    detailWrap.hidden = st.fraudAnswer !== 'Yes';
    function setFraud(v) { st.fraudAnswer = v; detailWrap.hidden = v !== 'Yes'; }
    yes.addEventListener('change', function () { setFraud('Yes'); });
    no.addEventListener('change', function () { setFraud('No'); });
    box.appendChild(h('fieldset', { class: 'field hint--spaced' }, [
      h('legend', { text: 'Have you ever been reported or accused of cheating a customer?' }),
      h('div', { class: 'radio-row' }, [
        h('div', { class: 'choice' }, [yes, h('label', { for: 'fraud-yes', text: 'Yes' })]),
        h('div', { class: 'choice' }, [no, h('label', { for: 'fraud-no', text: 'No' })])
      ]),
      errors.fraudAnswer ? h('p', { class: 'field-error', role: 'alert', text: errors.fraudAnswer }) : null,
      detailWrap
    ]));
    box.appendChild(navRow(true, 'Continue', function () {
      errors = {};
      var clean = st.links.map(function (x) { return x.trim(); }).filter(Boolean);
      if (!clean.length) errors.links = 'Add the link to at least one page or profile you sell from.';
      else if (clean.some(function (x) { return !/^(https?:\/\/)?[^\s\/]+\.[^\s\/]{2,}(\/\S*)?$/i.test(x) || /^javascript:/i.test(x); })) errors.links = 'One of your links does not look right. Paste the full address of the page.';
      if (!st.fraudAnswer) errors.fraudAnswer = 'Please answer Yes or No.';
      else if (st.fraudAnswer === 'Yes' && st.fraudDetails.trim().length < 5) errors.fraudDetails = 'Please explain briefly.';
      if (Object.keys(errors).length) { draw(); return; }
      st.links = clean; go(3);
    }));
    return box;
  }

  function uploadKinds() {
    var t = tierInfo();
    return required().concat(['address']).concat(t && t.homeLogo && st.docs.logo && st.logoConsent ? ['logo'] : []);
  }

  /* ---------- step 3: documents ---------- */
  var DOC_TEXT = {
    id: { title: 'Photo ID', help: 'A clear photo of your national ID, driver’s permit or passport photo page. All four corners visible.', pdf: false },
    selfie: { title: 'Selfie holding your ID', help: 'A photo of your face while holding the same ID next to it.', pdf: false },
    reg: { title: 'Business registration', help: 'Your Companies Registry or Business Registration certificate. A photo or PDF.', pdf: true },
    logo: { title: 'Your logo (optional)', help: '', pdf: false },
    address: { title: 'Proof of address (optional)', help: 'A recent bill or letter showing your name and address. A photo or PDF.', pdf: true }
  };

  function readAsDataURL(file) {
    return new Promise(function (resolve, reject) {
      var fr = new FileReader();
      fr.onload = function () { resolve(String(fr.result)); };
      fr.onerror = function () { reject(new Error('read')); };
      fr.readAsDataURL(file);
    });
  }

  function shrinkImage(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        var w = img.naturalWidth, hgt = img.naturalHeight, s = Math.min(1, MAX_EDGE / Math.max(w, hgt));
        var c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(w * s)); c.height = Math.max(1, Math.round(hgt * s));
        var ctx = c.getContext('2d');
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL('image/jpeg', JPEG_Q));
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('image')); };
      img.src = url;
    });
  }

  function docBlock(kind) {
    var info = DOC_TEXT[kind], d = st.docs[kind];
    var input = h('input', { type: 'file', id: 'file-' + kind, accept: info.pdf ? 'image/*,application/pdf' : 'image/*', 'aria-describedby': 'file-' + kind + '-st' });
    if (!info.pdf) input.setAttribute('capture', kind === 'selfie' ? 'user' : 'environment');
    var status = h('p', { class: 'doc__status', id: 'file-' + kind + '-st', role: 'status', text: d ? (d.uploaded ? 'Sent: ' : 'Ready: ') + d.name : (errors['doc_' + kind] || '') });
    var box = h('div', { class: 'doc' + (d ? ' doc--ok' : (errors['doc_' + kind] ? ' doc--bad' : '')) }, [
      h('h3', { text: info.title }), h('p', { text: info.help }), input, status
    ]);
    if (d && d.thumb) box.appendChild(h('img', { class: 'doc__thumb', src: d.thumb, alt: 'Preview of ' + info.title }));
    input.addEventListener('change', function () {
      var f = input.files && input.files[0]; if (!f) return;
      var isPdf = f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
      status.textContent = 'Preparing…';
      var job;
      if (isPdf) {
        if (!info.pdf) { fail('A PDF cannot be used here. Please take a photo.'); return; }
        if (f.size > cfg.maxFileBytes) { fail('That PDF is too large (limit 5 MB).'); return; }
        job = readAsDataURL(f).then(function (u) { return { data: u, thumb: '' }; });
      } else {
        job = shrinkImage(f).then(function (u) { return { data: u, thumb: u }; });
      }
      job.then(function (r) {
        var b64 = r.data.replace(/^data:[^,]*,/, '');
        if (b64.length > 7000000) { fail('That file is too large. Try a smaller photo.'); return; }
        st.docs[kind] = { name: f.name.slice(0, 60), data: b64, thumb: r.thumb, uploaded: false };
        delete errors['doc_' + kind]; draw();
      }).catch(function () { fail('We could not read that file. Please try a different photo.'); });
      function fail(msg) { delete st.docs[kind]; errors['doc_' + kind] = msg; draw(); }
    });
    return box;
  }

  /* A logo is shrunk until it fits the server's small limit. Transparent PNG first; a white-background JPEG as the last resort. */
  function shrinkLogo(file, maxBytes) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        URL.revokeObjectURL(url);
        function render(edge, type, q) {
          var s = Math.min(1, edge / Math.max(img.naturalWidth, img.naturalHeight));
          var c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(img.naturalWidth * s)); c.height = Math.max(1, Math.round(img.naturalHeight * s));
          var ctx = c.getContext('2d');
          if (type === 'image/jpeg') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); }
          ctx.drawImage(img, 0, 0, c.width, c.height);
          return c.toDataURL(type, q);
        }
        function bytesOf(u) { return Math.floor((u.length - u.indexOf(',') - 1) * 3 / 4); }
        var tries = [[400, 'image/png'], [300, 'image/png'], [220, 'image/png'], [400, 'image/jpeg', 0.85], [300, 'image/jpeg', 0.8], [220, 'image/jpeg', 0.75], [160, 'image/jpeg', 0.7]];
        for (var i = 0; i < tries.length; i++) {
          var u = render(tries[i][0], tries[i][1], tries[i][2]);
          if (bytesOf(u) <= maxBytes) { resolve(u); return; }
        }
        reject(new Error('big'));
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('image')); };
      img.src = url;
    });
  }

  function logoBlock() {
    var d = st.docs.logo;
    var input = h('input', { type: 'file', id: 'file-logo', accept: 'image/png,image/jpeg,image/*', 'aria-describedby': 'file-logo-st' });
    var consent = h('input', { type: 'checkbox', id: 'logo-ok' }); consent.checked = st.logoConsent;
    consent.addEventListener('change', function () { st.logoConsent = consent.checked; if (consent.checked) delete errors.doc_logo; });
    var status = h('p', { class: 'doc__status', id: 'file-logo-st', role: 'status', text: d ? 'Ready: ' + d.name : (errors.doc_logo || '') });
    var box = h('div', { class: 'doc' + (d ? ' doc--ok' : (errors.doc_logo ? ' doc--bad' : '')) }, [
      h('h3', { text: 'Your logo for the home page (optional)' }),
      h('p', { text: 'Premium sellers can have their logo shown on the LEGIT-TT home page. It appears only while your badge is active, and only after we have looked at it. A clear picture of your logo on a plain or transparent background works best.' }),
      input,
      h('div', { class: 'choice' }, [consent, h('label', { for: 'logo-ok', text: 'I own this logo and I allow LEGIT-TT to show it on the home page for as long as my badge is active.' })]),
      status
    ]);
    if (d && d.thumb) box.appendChild(h('img', { class: 'doc__thumb doc__thumb--logo', src: d.thumb, alt: 'Preview of your logo' }));
    input.addEventListener('change', function () {
      var f = input.files && input.files[0]; if (!f) return;
      if (!consent.checked) { delete st.docs.logo; errors.doc_logo = 'Please tick the box first, then choose your logo.'; draw(); return; }
      status.textContent = 'Preparing…';
      shrinkLogo(f, cfg.logoMaxBytes || 60000).then(function (u) {
        st.docs.logo = { name: f.name.slice(0, 60), data: u.replace(/^data:[^,]*,/, ''), thumb: u, uploaded: false };
        delete errors.doc_logo; draw();
      }).catch(function () { delete st.docs.logo; errors.doc_logo = 'We could not use that picture. Try a different file, or skip this for now.'; draw(); });
    });
    if (d) box.appendChild(h('button', { type: 'button', class: 'btn btn--ghost btn--sm', text: 'Remove logo', 'on:click': function () { delete st.docs.logo; draw(); } }));
    return box;
  }

  function drawDocs() {
    var box = h('div', {}, [h('h2', { text: 'Your documents' }),
      h('p', { text: 'These are kept private and used only to check who you are. Buyers never see them.' })]);
    required().concat(['address']).forEach(function (k) { box.appendChild(docBlock(k)); });
    if (tierInfo() && tierInfo().homeLogo) box.appendChild(logoBlock());
    if (topError) box.insertBefore(alertBox(), box.firstChild.nextSibling);
    box.appendChild(navRow(true, 'Continue', function () {
      var missing = required().filter(function (k) { return !st.docs[k]; });
      if (missing.length) { missing.forEach(function (k) { errors['doc_' + k] = 'Please add this document.'; }); topError = 'Please add the missing documents.'; draw(); return; }
      go(4);
    }));
    return box;
  }

  /* ---------- step 4: review and send ---------- */
  function row(k, v) { return h('div', {}, [h('dt', { text: k }), h('dd', { text: v })]); }

  function drawReview() {
    var t = tierInfo();
    var box = h('div', {}, [h('h2', { text: 'Check and send' })]);
    if (topError) box.appendChild(alertBox());
    box.appendChild(h('dl', { class: 'review' }, [
      row('Plan', st.tier + ' (' + money(t.fee) + ' / year)'), row('Name', st.fullName), row('Selling as', st.businessName),
      row('E-mail', st.email), row('Phone', st.phone), row('Pages', st.links.length + (st.links.length === 1 ? ' link' : ' links')),
      row('Directory', st.directoryOptIn ? 'Listed' : 'Not listed'), row('Documents', required().length + ' added'),
      tierInfo() && tierInfo().homeLogo ? row('Home-page logo', st.docs.logo && st.logoConsent ? 'Added, subject to our approval' : 'None') : null
    ]));
    var locked = !!st.appId;
    if (locked) box.appendChild(h('p', { class: 'note', text: 'Your details are saved. Only the last step is left: tap Send to finish.' }));

    var consent = h('input', { type: 'checkbox', id: 'consent' }); consent.checked = st.consent;
    consent.addEventListener('change', function () { st.consent = consent.checked; });
    box.appendChild(h('div', { class: 'choice' }, [consent,
      h('label', { for: 'consent' }, ['I have read and accept the ', h('a', { href: 'terms.html', target: '_blank', rel: 'noopener', text: 'Terms and Conditions' }), ' and ', h('a', { href: 'privacy.html', target: '_blank', rel: 'noopener', text: 'Privacy Policy' }), ', and what I have told you is true.'])]));
    if (errors.consent) box.appendChild(h('p', { class: 'field-error', role: 'alert', text: errors.consent }));
    box.appendChild(fieldBlock('signatureName', 'Type your full name as your signature', textInput('signatureName', 'signatureName', { type: 'text', maxlength: 80, autocomplete: 'off' })));
    box.appendChild(h('div', { class: 'hp', 'aria-hidden': 'true' }, [h('label', { for: 'website', text: 'Leave this empty' }), h('input', { type: 'text', id: 'website', name: 'website', tabindex: '-1', autocomplete: 'off' })]));

    var sendBtn = h('button', { type: 'button', class: 'btn btn--gold', text: st.busy ? 'Sending…' : 'Send my application', 'on:click': submit });
    if (st.busy) sendBtn.disabled = true;
    var rowEl = h('div', { class: 'nav-row' });
    if (!locked && !st.busy) rowEl.appendChild(h('button', { type: 'button', class: 'btn btn--ghost', text: 'Back', 'on:click': function () { go(3); } }));
    rowEl.appendChild(sendBtn);
    box.appendChild(rowEl);
    box.appendChild(h('p', { class: 'progress', id: 'progress', role: 'status' }));
    return box;
  }

  function say(msg) { var p = document.getElementById('progress'); if (p) p.textContent = msg; }

  function payload() {
    var hp = document.getElementById('website');
    return {
      tier: st.tier, type: st.type, fullName: st.fullName.trim(), businessName: st.businessName.trim(), category: st.category,
      email: st.email.trim(), phone: st.phone.trim(), whatsapp: st.whatsapp.trim(), staffCount: st.staffCount.trim(),
      links: st.links, fraudAnswer: st.fraudAnswer, fraudDetails: st.fraudAnswer === 'Yes' ? st.fraudDetails.trim() : '',
      directoryOptIn: st.directoryOptIn, logoConsent: !!(st.logoConsent && st.docs.logo), consent: st.consent, signatureName: st.signatureName.trim(), website: hp ? hp.value : ''
    };
  }

  function problem(res) {
    if (res.error && res.error.fields) {
      errors = res.error.fields; var first = Object.keys(errors)[0];
      st.step = stepOf(first); topError = 'Please fix the highlighted items.';
    } else {
      topError = (res.error && res.error.message) || 'Something went wrong. Please try again.';
      if (res.error && res.error.code === 'missing_docs') st.step = 3;
    }
    st.busy = false; draw();
  }

  function submit() {
    errors = {}; topError = '';
    if (!st.consent) errors.consent = 'You must accept the Terms to apply.';
    if (st.signatureName.trim().length < 2) errors.signatureName = 'Please type your full name.';
    if (Object.keys(errors).length) { draw(); return; }
    st.busy = true; draw(); say('Saving your details…');
    var begin = st.appId ? Promise.resolve({ ok: true }) : LT_API.post('applyStart', payload()).then(function (r) {
      if (r.ok) { st.appId = r.data.appId; st.uploadToken = r.data.uploadToken; }
      return r;
    });
    begin.then(function (r) {
      if (!r.ok) { problem(r); return null; }
      return uploadKinds().filter(function (k) { return st.docs[k] && !st.docs[k].uploaded; }).reduce(function (chain, k, i, all) {
        return chain.then(function (okSoFar) {
          if (!okSoFar) return false;
          say('Sending ' + DOC_TEXT[k].title.toLowerCase().replace(' (optional)', '') + ' (' + (i + 1) + ' of ' + all.length + ')…');
          return LT_API.post('applyUpload', { appId: st.appId, uploadToken: st.uploadToken, kind: k, data: st.docs[k].data }, '', { slow: true }).then(function (u) {
            if (u.ok) { st.docs[k].uploaded = true; return true; }
            if (u.error && (u.error.code === 'bad_file' || u.error.code === 'too_large')) {
              // Put the person back on the documents step with the problem file named, so they can replace just that one.
              delete st.docs[k]; errors = {}; errors['doc_' + k] = u.error.message;
              topError = DOC_TEXT[k].title + ': ' + u.error.message; st.step = 3; st.busy = false; draw();
              return false;
            }
            problem(u); return false;
          });
        });
      }, Promise.resolve(true));
    }).then(function (allOk) {
      if (allOk === null || allOk === false) return;
      say('Finishing…');
      return LT_API.post('applyFinish', { appId: st.appId, uploadToken: st.uploadToken }).then(function (f) {
        if (!f.ok) { problem(f); return; }
        st.busy = false; st.docs = {}; drawDone(f.data);
      });
    });
  }

  /* ---------- done ---------- */
  function drawDone(d) {
    clear(root);
    var code = h('div', { class: 'code-box' }, [h('span', { text: d.ownershipCode })]);
    var btn = h('button', { type: 'button', class: 'btn btn--ghost btn--sm', 'aria-label': 'Copy your ownership code' }, [icon('copy'), 'Copy']);
    btn.addEventListener('click', function () {
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(d.ownershipCode).then(function () { btn.lastChild.textContent = 'Copied'; });
    });
    code.appendChild(btn);
    var steps = [
      'Post your code. ' + (d.ownershipInstructions || 'Put the code above in a post or in your bio on each page you listed, and leave it up until we confirm.'),
      d.paymentInstructions ? 'Pay ' + money(d.fee) + ' using reference ' + d.paymentRef + '. ' + d.paymentInstructions : 'Payment details for ' + money(d.fee) + ' will be sent to you after we have checked your documents. Your payment reference is ' + d.paymentRef + '.',
      'We will review your application by ' + LT.fmtDate(d.reviewDue) + ' and e-mail you the result.'
    ];
    root.appendChild(h('div', { class: 'done-card', role: 'status' }, [
      h('h2', { text: 'Application received' }),
      h('p', {}, [h('strong', { text: 'Application number: ' + d.appId })]),
      d.receiptSent === false ? h('p', { class: 'alert', text: 'We could not e-mail your receipt just now. Please save this page or take a screenshot. Your details are safe.' }) : h('p', { text: 'A receipt is on its way to your e-mail.' })
    ]));
    root.appendChild(h('h3', { text: 'Your ownership code' }));
    root.appendChild(code);
    root.appendChild(h('h3', { text: 'What happens next' }));
    root.appendChild(h('ol', { class: 'todo-list' }, steps.map(function (s) { return h('li', { text: s }); })));
    root.appendChild(h('p', { class: 'note', text: 'Questions? E-mail ' + (cfg.contactEmail || LT.cfg.CONTACT_EMAIL) + ' and quote your application number.' }));
    window.scrollTo(0, 0);
  }

  /* ---------- draw ---------- */
  function draw() {
    clear(root);
    if (!cfg) return;
    if (!cfg.open) { root.appendChild(h('div', { class: 'note', text: 'We are not taking new applications right now. Please check back soon.' })); return; }
    root.appendChild(progress());
    if (topError && st.step !== 3 && st.step !== 4) root.appendChild(alertBox());
    root.appendChild([drawTier, drawAbout, drawPages, drawDocs, drawReview][st.step]());
  }

  function load() {
    root.appendChild(h('div', { class: 'skeleton', role: 'presentation' }));
    LT_API.get('applyConfig', {}).then(function (r) {
      clear(root);
      if (!r.ok) {
        root.appendChild(h('p', { class: 'alert', role: 'alert', text: (r.error && r.error.message) || 'The application form could not be loaded.' }));
        root.appendChild(h('button', { type: 'button', class: 'btn btn--navy', text: 'Try again', 'on:click': function () { clear(root); load(); } }));
        return;
      }
      cfg = r.data;
      var want = new URLSearchParams(location.search).get('tier');
      if (want && cfg.tiers[want]) st.tier = want;
      draw();
    });
  }
  load();
})();
