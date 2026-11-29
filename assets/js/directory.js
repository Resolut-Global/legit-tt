/* LEGIT-TT  |  directory.js
   Lists certified sellers who chose to be listed. The server sends only public fields.
   Premium sellers are featured and shown first. Everything is placed with textContent. */
(function () {
  var h = LT.h, icon = LT.icon;
  var root = document.getElementById('app');
  var tagEl = document.getElementById('tagline'); if (tagEl && LT.cfg.TAGLINE) tagEl.textContent = LT.cfg.TAGLINE;
  var state = { q: '', category: new URLSearchParams(location.search).get('category') || '' };
  var PAGE = 20, shown = PAGE;

  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); }

  var q = h('input', { class: 'input', id: 'dq', type: 'search', placeholder: 'Search by business name', 'aria-label': 'Search by business name', maxlength: 60, autocomplete: 'off' });
  var cat = h('select', { class: 'input', id: 'dc', 'aria-label': 'Category' });
  var list = h('div', { class: 'list', 'aria-live': 'polite' });
  var more = h('button', { type: 'button', class: 'btn btn--ghost btn--block', text: 'Show more' }); more.hidden = true;
  var count = h('p', { class: 'hint', role: 'status' });
  var last = [];

  function card(v) {
    var chips = h('ul', { class: 'chips' }, [
      h('li', { class: 'chip', text: v.category }),
      v.featured ? h('li', { class: 'chip chip--gold', text: 'Featured' }) : null,
      v.registeredBusiness ? h('li', { class: 'chip chip--green', text: 'Registered Business' }) : null
    ].concat(v.platforms.map(function (p) { return h('li', { class: 'chip', text: p }); })));
    return h('article', { class: 'card dir-card' + (v.featured ? ' dir-card--featured' : '') }, [
      h('h2', { class: 'dir-card__name', text: v.businessName }),
      chips,
      h('a', { class: 'btn btn--gold btn--sm', href: 'verify.html?c=' + encodeURIComponent(v.certNo) }, [icon('check'), 'Verify this seller'])
    ]);
  }

  function draw() {
    clear(list);
    last.slice(0, shown).forEach(function (v) { list.appendChild(card(v)); });
    more.hidden = last.length <= shown;
    count.textContent = last.length ? last.length + (last.length === 1 ? ' certified seller' : ' certified sellers') : '';
    if (!last.length) list.appendChild(h('p', { class: 'note', text: 'No sellers match that search. Not every certified seller chooses to be listed, so you can also search by certificate number on the Verify page.' }));
  }

  var token = 0;
  function load() {
    var mine = ++token;
    list.setAttribute('aria-busy', 'true');
    LT_API.get('directory', { q: state.q, category: state.category }).then(function (r) {
      if (mine !== token) return;
      list.removeAttribute('aria-busy');
      if (!r.ok) { clear(list); list.appendChild(h('p', { class: 'alert', role: 'alert', text: (r.error && r.error.message) || 'The directory could not be loaded.' })); return; }
      if (!cat.options.length) {
        cat.appendChild(h('option', { value: '', text: 'All categories' }));
        Object.keys(r.data.categories).sort().forEach(function (c) { cat.appendChild(h('option', { value: c, text: c + ' (' + r.data.categories[c] + ')' })); });
        cat.value = state.category;
      }
      last = r.data.vendors; shown = PAGE; draw();
    });
  }

  var t; q.addEventListener('input', function () { clearTimeout(t); t = setTimeout(function () { state.q = q.value.trim(); load(); }, 350); });
  cat.addEventListener('change', function () { state.category = cat.value; load(); });
  more.addEventListener('click', function () { shown += PAGE; draw(); });

  root.appendChild(h('div', { class: 'filters' }, [q, cat]));
  root.appendChild(count); root.appendChild(list); root.appendChild(more);
  root.appendChild(h('p', { class: 'note' }, ['A listing is not a guarantee. LEGIT-TT confirms who a seller is, not the quality of what they sell. Spotted a problem? ', h('a', { href: LT.reportHref(''), text: 'Report it' }), '.']));
  list.appendChild(h('div', { class: 'skeleton', role: 'presentation' }));
  load();
})();
