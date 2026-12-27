/* (12.24, the owner) the large 0128. at the foot
   holds two doors, three presses each: 01 the Log's own tools, 28 the page where the owner makes and changes 연구실. */
(function () {
  'use strict';
  // Every app owns its own access checks. Never put a PIN verifier on the landing page.
  var DOORS = {
    log: { path: '/log/', mark: 'log:tools' },
    lab: { path: '/lab/', mark: 'lab:tools' }
  };
  var ORIGIN = 'https://0128.kr';
  var onSite = /(^|\.)0128\.kr$|github\.io$|^localhost$|^127\.0\.0\.1$/.test(location.hostname);
  function openApp(name) {
    var d = DOORS[name];
    if (!onSite) { window.open(ORIGIN + d.path, '_blank', 'noopener'); return; }   // the claude.ai mirror links to the site
    // each app opens as its own page, so adding it to the home screen (or installing it) gives the app itself, not this page
    if (d.mark) { try { window.sessionStorage.setItem(d.mark, '1'); } catch (e) { /* ignore */ } }
    location.assign(d.path);
  }

  function door(el, name) {
    var times = [], which = null;
    el.addEventListener('mousedown', function (e) { if (e.detail > 1) e.preventDefault(); });   // no text selection on a triple press
    el.addEventListener('click', function (e) {
      var now = Date.now(), n = typeof name === 'function' ? name(e, el) : name;
      if (!n) { which = null; times = []; return; }   // (a press beside the doors starts the count again)
      if (n !== which) { which = n; times = []; }   // (three presses on the same door)
      times = times.filter(function (t) { return now - t < 1200; }); times.push(now);
      if (times.length >= 3) { times = []; openApp(n); }
    });
  }
  // the foot: the figures under the press
  function footDoor(e, el) {
    var m = el.querySelector('.ft-wm'), b = m.getBoundingClientRect(), x = e.clientX, name = null;
    if (e.clientY < b.top || e.clientY > b.bottom) return null;
    Array.prototype.forEach.call(m.children, function (c) {
      var r = c.getBoundingClientRect();
      if (x >= r.left && x < r.right) name = c.getAttribute('data-door');
    });
    return name;
  }
  function wire() {
    Array.prototype.forEach.call(document.querySelectorAll('.view .scene'), function (el) { door(el, footDoor); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire); else wire();
})();
