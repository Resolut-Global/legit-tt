/* LEGIT-TT  |  report.js
   Anyone can report a fake badge or a certified seller. No account needed. An e-mail address is optional:
   without one we cannot reply, but we still read the report. */
(function () {
  var h = LT.h, root = document.getElementById('app');
  var tagEl = document.getElementById('tagline'); if (tagEl && LT.cfg.TAGLINE) tagEl.textContent = LT.cfg.TAGLINE;
  var pre = (new URLSearchParams(location.search).get('c') || '').trim().slice(0, 100);
  var st = { type: pre ? 'Fake badge' : '', subject: pre, details: '', name: '', email: '' };
  var errors = {}, top = '';

  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); }
  function field(id, label, control, hint) {
    if (errors[id]) control.setAttribute('aria-invalid', 'true');
    return h('div', { class: 'field' }, [h('label', { for: id, text: label }), control, hint ? h('p', { class: 'hint', text: hint }) : null,
      h('p', { class: 'field-error', role: 'alert', text: errors[id] || '' })]);
  }
  function input(id, key, attrs) {
    var a = { class: 'input', id: id, name: id }; Object.keys(attrs || {}).forEach(function (k) { a[k] = attrs[k]; });
    var el = h('input', a); el.value = st[key]; el.addEventListener('input', function () { st[key] = el.value; }); return el;
  }

  function draw() {
    clear(root);
    var type = h('select', { class: 'input', id: 'type', name: 'type' });
    type.appendChild(h('option', { value: '', text: 'Choose one' }));
    ['Fake badge', 'Seller complaint', 'Other'].forEach(function (o) { type.appendChild(h('option', { value: o, text: o === 'Fake badge' ? 'A fake or copied badge' : (o === 'Seller complaint' ? 'A certified seller treated me badly' : 'Something else') })); });
    type.value = st.type; type.addEventListener('change', function () { st.type = type.value; });
    var details = h('textarea', { class: 'input', id: 'details', name: 'details', maxlength: 1500, rows: 6 }); details.value = st.details;
    details.addEventListener('input', function () { st.details = details.value; });
    var send = h('button', { type: 'submit', class: 'btn btn--gold btn--block', text: 'Send report' });
    var form = h('form', { novalidate: true, class: 'form-grid' }, [
      top ? h('p', { class: 'alert', role: 'alert', text: top }) : null,
      field('type', 'What are you reporting?', type),
      field('subject', 'Certificate number or seller name', input('subject', 'subject', { type: 'text', maxlength: 100, autocomplete: 'off' }), 'The number is printed under the shield, for example LTT-2026-00001. Not needed for "something else".'),
      field('details', 'What happened?', details, 'Dates, amounts and page names help. Please do not include card or bank numbers.'),
      field('name', 'Your name (optional)', input('name', 'name', { type: 'text', maxlength: 80, autocomplete: 'name' })),
      field('email', 'Your e-mail (optional)', input('email', 'email', { type: 'email', maxlength: 254, autocomplete: 'email', inputmode: 'email' }), 'Only so we can reply. We never publish it or share it with the seller.'),
      h('div', { class: 'hp', 'aria-hidden': 'true' }, [h('label', { for: 'website', text: 'Leave this empty' }), h('input', { type: 'text', id: 'website', name: 'website', tabindex: '-1', autocomplete: 'off' })]),
      send
    ]);
    form.addEventListener('submit', function (e) {
      e.preventDefault(); errors = {}; top = '';
      send.disabled = true; send.textContent = 'Sending…';
      var hp = document.getElementById('website');
      LT_API.post('reportSubmit', { type: st.type, subject: st.subject.trim(), details: st.details.trim(), name: st.name.trim(), email: st.email.trim(), website: hp ? hp.value : '' }).then(function (r) {
        if (!r.ok) {
          if (r.error.fields) { errors = r.error.fields; top = 'Please fix the highlighted items.'; } else top = r.error.message;
          draw(); return;
        }
        done(r.data);
      });
    });
    root.appendChild(form);
  }

  function done(d) {
    clear(root);
    root.appendChild(h('div', { class: 'done-card', role: 'status' }, [
      h('h2', { text: 'Thank you. We have your report.' }),
      h('p', {}, [h('strong', { text: 'Report number: ' + d.reportId })]),
      h('p', { text: 'We aim to look at it by ' + LT.fmtDate(d.dueBy) + '.' }),
      d.receiptSent === true ? h('p', { text: 'A copy is on its way to your e-mail.' }) : null
    ]));
    root.appendChild(h('a', { class: 'btn btn--navy', href: 'index.html', text: 'Back to home' }));
    window.scrollTo(0, 0);
  }
  draw();
})();
