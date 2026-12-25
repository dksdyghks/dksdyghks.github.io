/* 0128.kr/search: its settings, its own storage, and one more try when it does not start. In the page itself (sync-research.py),
   before any module: a file of its own that failed to come would leave the page on a room's storage. */
window.SHELF_CONFIG = { open: !!(window.HTMLScriptElement && HTMLScriptElement.supports && HTMLScriptElement.supports('importmap')), name: '0128 Search' };   // (a browser too old for import maps would draw a room's frame: a card instead)
__STORAGE__
/* and nothing in localStorage: what the search keeps there (the last tab) goes with the tab */
Object.defineProperty(window, 'localStorage', { configurable: true, get: function () { return window.sessionStorage; } });
/* Safari's colour for the top edge (app.css .top-tint) */
(function () { var t = document.createElement('div'); t.className = 'top-tint'; t.setAttribute('aria-hidden', 'true'); document.documentElement.appendChild(t); })();
/* GitHub Pages keeps an old page ten minutes: one that meets newer modules is fetched afresh and read once more, once.
   Nothing of a room's is deleted */
(function () {
  var up = false, going = false, KEY = 'again';
  var once = function (v) { try { if (v === undefined) return sessionStorage.getItem(KEY); if (v) sessionStorage.setItem(KEY, v); else sessionStorage.removeItem(KEY); } catch (e) { return '1'; } };
  var fresh = window.__shelfFresh = function () {   // (app.js bootCard: its button)
    if (going) return; going = true; once('1');
    var on = function () { location.reload(); }, get = function (u) { return fetch(u, { cache: 'reload' }).then(function (r) { return r.blob(); }).catch(function () {}); };
    // (WebKit keeps a part that failed past a reload, and refuses it again unasked: each is asked for once more, 4 s at most)
    var parts = Object.values(JSON.parse(document.querySelector('script[type=importmap]').textContent).imports);
    get(location.pathname).then(function () { setTimeout(on, 4000); return Promise.all(parts.filter(function (u, i) { return parts.indexOf(u) === i; }).map(get)); }).then(on);
    setTimeout(on, 10000);
  };
  var again = function () { document.documentElement.hidden = true; fresh(); };   // (by itself, the first time: nothing half made is shown meanwhile)
  var failed = function () {
    if (up || going) return;
    if (!once()) { again(); return; }
    document.body.innerHTML = '<div class="gate"><div class="gate-card"><h1 class="brand-big">0128 Search</h1><p class="gate-s" role="status">지금은 열지 못했습니다</p><button type="button" class="btn primary gate-retry">다시 불러오기</button></div></div>';
    document.querySelector('.gate-retry').onclick = fresh;
  };
  window.__shelfUp = function () { var late = document.querySelector('.gate'); if (document.querySelector('.app')) { up = true; once(''); if (late) late.remove(); } else failed(); };
  addEventListener('error', function (e) {
    var t = e.target || {};
    if (e instanceof ErrorEvent || t.tagName === 'SCRIPT') failed(); else if (t.rel === 'stylesheet' && !up && !once()) again();
  }, true);
  addEventListener('load', function () { setTimeout(failed, 12000); });
})();
