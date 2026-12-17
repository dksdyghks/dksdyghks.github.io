/* Three taps on the 0128. mark in the menu retain the existing shortcut. The foot's two doors keep their gestures (three
   presses): the left part of the shelf opens the Log, the right part 책장. */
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
  // the shelf at the foot (drawn 1440 wide, cut to the screen about its middle): the cats and what stands to their left
  // are the Log's door; the arched window and the books to the cats' right are 책장's
  function footDoor(e, el) {
    var sc = el.querySelector('.sc') || el, r = sc.getBoundingClientRect(), k = Math.max(r.width / 1440, r.height / 262) || 1;
    return (e.clientX - r.left - r.width / 2) / k + 730 < 815 ? 'log' : 'shelf';
  }
  function wire() {
    Array.prototype.forEach.call(document.querySelectorAll('.profile-logo'), function (el) { door(el, 'songgong'); });
    Array.prototype.forEach.call(document.querySelectorAll('.view .scene'), function (el) { door(el, footDoor); });
    var h = location.hash.slice(1);
    // an older bookmark or home-screen icon that points at the app on this page (#songgong) still leads into the app
    if (Object.prototype.hasOwnProperty.call(DOORS, h) && !DOORS[h].mark) { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* ignore */ } openApp(h); }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire); else wire();
})();
