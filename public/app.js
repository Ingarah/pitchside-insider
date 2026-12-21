// Keeps "x min ago" labels fresh without reloading the page.
(function () {
  function ago(iso) {
    var m = Math.round((Date.now() - new Date(iso)) / 60000);
    if (!isFinite(m)) return null;
    if (m < 1) return 'just now';
    if (m < 60) return m + ' min ago';
    var h = Math.round(m / 60);
    if (h < 24) return h + ' hr' + (h > 1 ? 's' : '') + ' ago';
    var d = Math.round(h / 24);
    return d < 7 ? d + ' day' + (d > 1 ? 's' : '') + ' ago' : null;
  }
  function tick() {
    document.querySelectorAll('.meta time, .side-list small').forEach(function (el) {
      var t = el.getAttribute('datetime') || (el.closest('a') && el.closest('a').dataset.t);
      var s = t && ago(t);
      if (s) el.textContent = s;
    });
  }
  setInterval(tick, 60000);
})();

// Score bar arrows
document.querySelectorAll('.scorebar').forEach(function (bar) {
  var track = bar.querySelector('.scorebar-track');
  bar.querySelectorAll('.sb-btn').forEach(function (b) {
    b.addEventListener('click', function () {
      track.scrollBy({ left: Number(b.dataset.dir) * track.clientWidth * 0.8 });
    });
  });
});

// Phone menu
(function () {
  var btn = document.querySelector('.menu-btn'), head = document.querySelector('.site-header');
  if (!btn || !head) return;
  btn.addEventListener('click', function () {
    var open = head.classList.toggle('menu-open');
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    btn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && head.classList.contains('menu-open')) { head.classList.remove('menu-open'); btn.setAttribute('aria-expanded', 'false'); btn.focus(); }
  });
})();
