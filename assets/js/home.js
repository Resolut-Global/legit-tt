/* LEGIT-TT  |  home.js */
(function () {
  var form = document.getElementById('search-form');
  var input = document.getElementById('q');
  var err = document.getElementById('search-error');
  if (!form) return;

  // The "Apply" call-to-action only links to a page that exists.
  var applyBtn = document.getElementById('cta-apply');
  if (applyBtn) {
    if (LT.cfg.FEATURES && LT.cfg.FEATURES.apply) applyBtn.setAttribute('href', 'apply.html');
    else {
      applyBtn.setAttribute('href', 'mailto:' + LT.cfg.CONTACT_EMAIL + '?subject=' + encodeURIComponent('LEGIT-TT certification enquiry'));
      applyBtn.textContent = 'Ask about certification';
    }
  }

  // Logos of Premium sellers (approved, and active right now). Nothing is shown if there are none or the service is unreachable.
  var strip = document.getElementById('logo-strip'), wrap = document.getElementById('trusted');
  if (strip && wrap && window.LT_API) {
    LT_API.get('homeLogos', {}).then(function (r) {
      if (!r.ok || !r.data || !r.data.logos || !r.data.logos.length) return;
      r.data.logos.forEach(function (l) {
        if (typeof l.src !== 'string' || !/^data:image\/(png|jpeg);base64,[A-Za-z0-9+\/=]+$/.test(l.src)) return;
        var img = LT.h('img', { src: l.src, alt: l.name + ' logo', loading: 'lazy' });
        strip.appendChild(LT.h('li', {}, [LT.h('a', { href: 'verify.html?c=' + encodeURIComponent(l.certNo), 'aria-label': 'Check ' + l.name }, [img])]));
      });
      if (strip.children.length) wrap.hidden = false;
    });
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var t = LT.searchTarget(input.value);
    if (t.error) {
      err.textContent = t.error;
      input.setAttribute('aria-invalid', 'true');
      input.focus();
      return;
    }
    location.href = t.href;
  });
  input.addEventListener('input', function () { err.textContent = ''; input.removeAttribute('aria-invalid'); });
})();
