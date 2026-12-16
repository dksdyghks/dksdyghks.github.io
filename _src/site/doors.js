/* Hidden doors on the homepage. Three quick presses on the Taegukgi open 송공; three on the drawing at the foot of the page
   (the snowman and the cat; 12.11, the owner: no longer the name) open 연구실 책장.
   송공 asks a PIN here (stored only as an iterated, salted SHA-256 digest), then opens as its own page.
   연구실 책장 opens at once: its PIN guards real files, so no trace of it is kept in this public page; the app asks for
   it and only the 책장 server checks it (and locks after 8 wrong tries).
   One or two presses do nothing at all, so a stray click never shows a password box. */
(function () {
  'use strict';
  // Every app owns its own access checks. Never put a PIN verifier on the landing page.
  var DOORS = {
    songgong: { path: '/psat/' },
    shelf: { path: '/1502/' },
    log: { path: '/log/', mark: 'log:tools' }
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
      if (n !== which) { which = n; times = []; }   // (three presses on the same door)
      times = times.filter(function (t) { return now - t < 1200; }); times.push(now);
      if (times.length >= 3) { times = []; openApp(n); }
    });
  }
  // the drawing at the foot: the trees left of the cat (the left third of its 210-wide picture) are the Log's door, the rest 책장's
  function footDoor(e, el) {
    var r = el.getBoundingClientRect();
    return r.width && (e.clientX - r.left) / r.width < 72 / 210 ? 'log' : 'shelf';
  }
  function wire() {
    Array.prototype.forEach.call(document.querySelectorAll('svg.flag'), function (el) { door(el, 'songgong'); });
    Array.prototype.forEach.call(document.querySelectorAll('.view .foot-art'), function (el) { door(el, footDoor); });
    var h = location.hash.slice(1);
    // an older bookmark or home-screen icon that points at the app on this page (#songgong) still leads into the app
    if (Object.prototype.hasOwnProperty.call(DOORS, h) && !DOORS[h].mark) { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* ignore */ } openApp(h); }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire); else wire();
})();
