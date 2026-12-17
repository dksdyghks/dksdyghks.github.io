(function () {
  var root = document.documentElement;
  var views = { ko: document.getElementById('view-ko'), en: document.getElementById('view-en') };
  var buttons = document.querySelectorAll('.lang-btn');
  // Share the choice across languages, without loading the winter photo on first paint.
  (function () {
    var portraits = document.querySelectorAll('button.photo'), winter = false;
    var flip = null, swapTimer, requested = false;
    var still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)');
    function show(value) {
      winter = value;
      portraits.forEach(function (button) {
        var ko = views.ko.contains(button);
        var label = ko ? (value ? '정장 사진 보기' : '설경 사진 보기') : (value ? 'Show formal portrait' : 'Show winter portrait');
        button.setAttribute('aria-pressed', String(value));
        button.setAttribute('aria-label', label);
      });
    }
    function finish() {
      clearTimeout(swapTimer);
      if (flip) { flip.cancel(); flip = null; }
      show(requested);
    }
    function turn(button) {
      if (winter === requested || !button.animate || (still && still.matches) || !button.offsetWidth) {
        finish(); return;
      }
      var angle = requested ? 89 : -89;
      flip = button.parentNode.animate([
        {transform:'perspective(1000px) rotateY(0) translateY(0)'},
        {transform:'perspective(1000px) rotateY(' + angle + 'deg) translateY(-6px)', offset:.5},
        {transform:'perspective(1000px) rotateY(' + (-angle) + 'deg) translateY(-6px)', offset:.501},
        {transform:'perspective(1000px) rotateY(0) translateY(0)'}
      ], {duration:440, easing:'cubic-bezier(.35,0,.65,1)'});
      swapTimer = setTimeout(function () { show(requested); }, 220);
      flip.onfinish = finish;
    }
    function togglePortrait(button) {
      if (flip) finish();
      requested = !requested;
      if (!requested || button.querySelector('img.ready')) { turn(button); return; }
      // Keep the original portrait visible until the replacement is decoded.
      var img = new Image();
      img.alt = ''; img.draggable = false;
      img.onload = function () {
        if (!requested || button.children.length > 1) return;
        img.classList.add('ready');
        portraits.forEach(function (other) {
          other.appendChild(other === button ? img : img.cloneNode());
        });
        turn(button);
      };
      img.onerror = function () { requested = false; finish(); };
      img.sizes = button.firstElementChild.sizes;
      img.srcset = '/img/photo-f24935c9-s.jpg 400w, /img/photo-4308e6a7-l.jpg 946w';
      img.src = '/img/photo-f24935c9-s.jpg';
    }
    window.addEventListener('pageshow', function (event) {
      if (event.persisted) { requested = false; finish(); }
    });
    portraits.forEach(function (button) {
      button.addEventListener('click', function () { togglePortrait(button); });
      // (12.13: the winter photo was first asked for on the tap, so the first tap showed nothing until it came: it is asked for
      // when a finger or the pointer reaches the portrait, and a few seconds after the page settles unless data is to be saved)
      button.addEventListener('pointerdown', warm, { passive: true });
      button.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') warm(); });
    });
    var warmed = false;
    function warm() {
      if (warmed || !portraits.length) return;
      warmed = true;
      var img = new Image();
      img.sizes = portraits[0].firstElementChild.sizes;
      img.srcset = '/img/photo-f24935c9-s.jpg 400w, /img/photo-4308e6a7-l.jpg 946w';
    }
    window.addEventListener('load', function () {
      var c = navigator.connection;
      if (c && (c.saveData || /2g/.test(c.effectiveType || ''))) return;
      setTimeout(function () {
        (window.requestIdleCallback || setTimeout)(function () {
          if (!document.hidden && window.scrollY < window.innerHeight) warm();
        });
      }, 4000);
    });
  })();
  var onSite = /(^|\.)0128\.kr$|github\.io$/.test(location.hostname);
  var calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  // The line fitting further down (the titles and meta lines, the Welcome's spacing) measures the page as it sets it, which
  // takes a phone a second or more. It is done once the fonts are in (or after 3 s without them, and again when they come),
  // a part at a time (a section's heading, one row of a list, one paragraph of the Welcome), the parts on the screen at once
  // and the rest nearest the screen first, and between two turns the page answers a touch. What is about to be shown (a
  // section jumped to, the other language) is fitted first, before it is seen. A font that comes later has the page shown
  // fitted again. Each part comes out the same however and whenever it is fitted.
  var fitq = (function () {
    var groups = [], q = [], open = false, busy = false, lastScroll = 0, aim = null, aimUntil = 0, hashTarget = null, watchers = [], fonts = document.fonts;
    // (between two turns the page draws a frame and answers a touch: the next turn is asked for from a frame, and runs just
    // after it; a tab not shown draws no frame, and a timer stands in)
    var post = window.scheduler && typeof window.scheduler.yield === 'function' ? function (f) { window.scheduler.yield().then(f); }
      : window.MessageChannel ? (function () {
          var ch = new MessageChannel(), fs = []; ch.port1.onmessage = function () { var f = fs.shift(); if (f) f(); };
          return function (f) { fs.push(f); ch.port2.postMessage(0); };
        })()
      : function (f) { setTimeout(f, 0); };
    function next(f) {
      var done = false, go = function () { if (!done) { done = true; f(); } };
      if (window.requestAnimationFrame) requestAnimationFrame(function () { post(go); });
      setTimeout(go, 100);
    }
    var never = function () { return false; };
    function rect(el) { var r = el.getBoundingClientRect(); return r.width || r.height ? r : null; }
    function drop(e) { var i = q.indexOf(e); if (i >= 0) q.splice(i, 1); }
    function add(el, g) {
      for (var i = 0; i < q.length; i++) if (q[i].el === el) { q[i].task = g.make(el); return; }  // (begun again from the start)
      q.push({ el: el, g: g, task: g.make(el) });
    }
    function hide(e) { drop(e); unlock(e); if (!e.g.width(e.g.box)) e.g.w = 0; }  // (in the language not shown: fitted when it is)
    function one(e, over) { if (e.task(over)) { drop(e); unlock(e); } for (var i = 0; i < watchers.length; i++) watchers[i](); }
    // (a part above the screen, fitted over several turns: it keeps the height it had until it is done, so the page above what
    // is read changes once, not at every turn)
    function lock(e) { if (e.lk) return; var s = e.el.style; e.lk = [s.height, s.overflow]; s.height = getComputedStyle(e.el).height; s.overflow = 'clip'; }
    function unlock(e) { if (!e.lk) return; var s = e.el.style; s.height = e.lk[0]; s.overflow = e.lk[1]; e.lk = null; }
    // (a part above the screen: the page is moved by as much as the part grew or shrank, so what is read stays in its place;
    // where the browser has kept the place itself, the part's foot has not moved on the screen and nothing more is done)
    function above(e, over) {
      var b0 = e.el.getBoundingClientRect().bottom; lock(e); one(e, over);
      var d = e.el.getBoundingClientRect().bottom - b0 + carry;
      if (Math.abs(d) >= 0.05) {
        var sb = root.style.scrollBehavior; root.style.scrollBehavior = 'auto'; window.scrollBy(0, d); root.style.scrollBehavior = sb;
        carry = e.el.getBoundingClientRect().bottom - b0;  // (the scroll goes by whole device pixels: what is left over is made up next time)
      } else carry = d;
    }
    var carry = 0;
    // (a jump on its way: until the page has come to rest, only what lies below where it lands, out of sight there, is fitted,
    // so nothing moves the place it is going to)
    function aiming() {
      if (aim && Date.now() > aimUntil && Date.now() - lastScroll > 300) aim = null;
      return aim ? aim.getBoundingClientRect().top + window.innerHeight * 1.25 : null;
    }
    // the parts in [from, to) (on the screen's scale) fitted now, whole, from the top down (a part fitted moves those below it)
    function band(from, to) {
      q.slice().sort(function (a, b) { return a.el.compareDocumentPosition(b.el) & 4 ? -1 : 1; }).forEach(function (e) {
        if (q.indexOf(e) < 0) return;
        var r = rect(e.el); if (!r) { hide(e); return; }
        if (r.bottom > from() && r.top < to()) one(e, never);
      });
    }
    function onScreen() { var lim = aiming(); if (lim === null) band(function () { return 0; }, function () { return window.innerHeight; }); }
    function pump() {
      busy = false;
      if (!open || !q.length) return;
      onScreen();
      // (a turn: what fits in 12 ms, one step at the least, the parts nearest the screen first; a part above the screen waits
      // until the page is at rest)
      var t0 = performance.now(), ms = document.hidden ? 50 : 12, over = function () { return performance.now() - t0 > ms; };
      var lim = aiming(), rest = lim === null && Date.now() - lastScroll > 300;
      while (q.length && !over()) {
        var vh = window.innerHeight, best = null, bd = Infinity, up = false;
        for (var i = 0; i < q.length; i++) {
          var r = rect(q[i].el); if (!r) { hide(q[i]); i--; continue; }
          if (lim !== null && r.top < lim) continue;
          var isUp = r.bottom <= 0, d = r.top >= vh ? r.top - vh : isUp ? 2 * -r.bottom : 0;
          if (isUp && !rest) continue;
          if (d < bd) { bd = d; best = q[i]; up = isUp; }
        }
        if (!best) break;
        if (up) above(best, over); else one(best, bd ? over : never);
      }
      if (q.length) { busy = true; next(pump); }
    }
    function kick() { if (open && !busy && q.length) { busy = true; next(pump); } }
    function refresh(g, force) {
      var w = g.width(g.box);
      if (!w) { if (force) g.w = 0; return; }
      if (!force && w === g.w) return;
      g.w = w; g.parts(g.box).forEach(function (el) { add(el, g); });
    }
    function all(force) { groups.forEach(function (g) { refresh(g, force); }); }
    // what will stand on the screen with `el` at `at` px from its top: fitted now
    function landing(el, at) {
      band(function () { return el.getBoundingClientRect().top - at - window.innerHeight / 4; }, function () { return el.getBoundingClientRect().top - at + window.innerHeight * 1.1; });
    }
    function start() {
      if (open) return;
      open = true; mark(); all(true);
      if (hashTarget) { landing(hashTarget, 0); aim = hashTarget; aimUntil = Date.now() + 1500; }
      onScreen(); kick();
    }
    function again() { if (open) { mark(); all(true); onScreen(); kick(); } }
    // (the fonts in when the page was last fitted: a round of loading that brings no new one, as a browser may run when the
    // page is drawn at another size, changes nothing)
    var had = {};
    function key(f) { return [f.family, f.weight, f.style, f.stretch, f.unicodeRange].join('|'); }
    function mark() { if (fonts && fonts.forEach) fonts.forEach(function (f) { if (f.status === 'loaded') had[key(f)] = 1; }); }
    if (fonts && fonts.ready) {
      fonts.ready.then(function () { if (open) again(); else start(); });
      setTimeout(start, 3000);  // (fonts slow to come: fitted with what there is, and again when they are in)
    } else setTimeout(start, 0);
    // (a font come later, the other language's: the page shown fitted again)
    if (fonts && fonts.addEventListener) fonts.addEventListener('loadingdone', function (e) {
      var fs = e.fontfaces;
      if (!fs) { again(); return; }
      for (var i = 0; i < fs.length; i++) if (!had[key(fs[i])]) { again(); return; }
    });
    window.addEventListener('scroll', function () { lastScroll = Math.max(lastScroll, Date.now()); }, { passive: true });
    return {
      // a set of parts: box, its width now (0 while hidden), its parts, and for each part a task: task(over) does its next
      // steps until over() says the turn is up, and returns true once the part is done
      group: function (box, width, parts, make) { groups.push({ box: box, width: width, parts: parts, make: make, w: 0 }); },
      // a box whose width may have changed (a ResizeObserver)
      resized: function () { if (!open) return; all(false); onScreen(); kick(); },
      // the other language just shown, to be set with `el` at `at` px from the screen's top: what will be on the screen is
      // fitted now, the rest after (what lies above it keeps the place, see above())
      shown: function (el, at) { if (!open) return; all(false); if (el) landing(el, at); kick(); },
      // a jump to a section: the screen it lands on fitted now, and nothing above it until the page is at rest there
      jump: function (el) { if (!open || !el) return; landing(el, 0); aim = el; aimUntil = Date.now() + 700; kick(); },
      hash: function (el) { hashTarget = el; },
      // f() after each step of fitting (the page's layout may have changed)
      after: function (f) { watchers.push(f); }
    };
  })();

  // Language: ?lang= in the link, then a section link (#en-…; an old Korean section link, #papers, opens in Korean); else English
  // (12.11, the owner: 0128.kr is the English homepage, for everyone; the Korean page is 0128.kr/ko/, and the older
  // 0128.kr/?lang=ko still opens it)
  var KO_PATH = /^\/ko\/?$/.test(location.pathname);
  function initialLang() {
    try {
      var q = new URLSearchParams(location.search).get('lang');
      if (q === 'ko' || q === 'en') return q;
    } catch (e) {}
    if (KO_PATH) return 'ko';
    if (/^#en-/.test(location.hash)) return 'en';
    if (location.hash && location.hash.length > 1) return 'ko';
    return 'en';
  }

  // a section's id in the other language (papers ↔ en-papers; a doubled prefix, en-en-papers, read as one)
  function twinId(id, lang) { var base = String(id).replace(/^(en-)+/, ''); return lang === 'en' ? 'en-' + base : base; }

  function setLang(lang, save, hash) {
    Object.keys(views).forEach(function (k) { views[k].hidden = k !== lang; });
    // The language switch changes the URL without loading a new document.
    if (root.lang !== lang) {
      document.querySelectorAll('head [data-other-lang]').forEach(function (tag) {
        var field = tag.tagName === 'LINK' ? 'href' : 'content';
        var old = tag.getAttribute(field);
        tag.setAttribute(field, tag.getAttribute('data-other-lang'));
        tag.setAttribute('data-other-lang', old);
      });
    }
    root.lang = lang;
    if (views[lang].dataset.title) document.title = views[lang].dataset.title;
    if (save) {
      try { localStorage.setItem('lang', lang); } catch (e) {}
      if (onSite && window.history && history.replaceState) {
        try {
          var url = new URL(location.href);
          // (each language at its own address: the Korean page at /ko/, the English at /)
          url.searchParams.delete('lang'); url.pathname = lang === 'ko' ? '/ko/' : '/';
          url.hash = hash ? '#' + hash : '';  // the section being read goes with the address (none from the top of the page)
          history.replaceState(null, '', url.toString());
        } catch (e) {}
      }
    }
  }

  // Scroll interactions, one for each kind of content, each played once as it reaches the screen and then still (12.11, the
  // owner, with a reference page; the first try moved every row and made the owner seasick): a section title rises into
  // place and its gold rule draws out; the Welcome's paragraphs fade in, one then the other, and the snowman and the cat pop
  // up; in 학력·경력 the gold line draws down and each logo appears as it reaches it; the teaching figures count up;
  // in the lists only the first few rows come in, one after another, the rest simply there.
  // (the cards themselves never move: a moving card could leave its edge behind as a line on an iPad)
  var io = null;
  function show(el, now) {
    if (!io || el.classList.contains('in')) return;
    if (now) el.classList.add('now');
    el.classList.add('in'); io.unobserve(el);
  }
  if (!calm && 'IntersectionObserver' in window) {
    root.classList.add('reveal');
    io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) show(en.target, false); });
    }, { rootMargin: '0px 0px 110px 0px', threshold: 0.01 });
    var rv = function (sel, cls) { document.querySelectorAll(sel).forEach(function (el) { el.classList.add('rv'); if (cls) el.classList.add(cls); io.observe(el); }); };
    rv('.card:not([id$="education"]) > .h-wrap');

    rv('[id$="affiliation"] .rows', 'rv-tl');
    rv('.edu', 'rv-tl');
    rv('#en-welcome .epigraph', 'rv-epi');
    rv('#en-welcome .welcome', 'rv-wel');
    rv('section:not([id$="affiliation"]) > ol.rows', 'rv-cas');
    rv('.courses', 'rv-crs');
    // (a link reached by the keyboard while its part has not yet come in: the part is shown at once, never focus on the unseen)
    document.addEventListener('focusin', function (e) { var r = e.target.closest && e.target.closest('.rv:not(.in)'); if (r) show(r, true); });
    document.querySelectorAll('.rv-tl').forEach(function (l) { Array.prototype.forEach.call(l.children, function (li, i) { li.style.setProperty('--d', (Math.min(0.5, 0.12 + i * 0.12)).toFixed(2) + 's'); }); });
  }
  function showNow(el) {
    // (a jump from the menu: the section lands with what is on the screen already in place)
    var card = el && el.closest && el.closest('.card');
    if (!io || !card) return;
    card.querySelectorAll('.rv:not(.in)').forEach(function (r) {
      var top = r.getBoundingClientRect().top - card.getBoundingClientRect().top;
      if (top < window.innerHeight) show(r, true);
    });
  }
  function revealInView(view) {
    if (!io) return;
    view.querySelectorAll('.rv:not(.in)').forEach(function (r) { if (r.getBoundingClientRect().top < window.innerHeight) show(r, false); });
  }

  // (a link to a part of the page: the screen it lands on is fitted first, so it lands where it stays)
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest && e.target.closest('a[href^="#"]'), id = a && a.getAttribute('href').slice(1);
    if (id) { var t = null; try { t = document.getElementById(decodeURIComponent(id)); } catch (er) { t = document.getElementById(id); } if (t) fitq.jump(t); }
  }, true);

  // Contents: highlight the section in view. A clicked link stays highlighted until the scroll settles.
  var spies = Object.keys(views).map(function (k) {
    var view = views[k];
    var bar = view.querySelector('.nav-links');
    var toc = view.querySelector('.toc');
    var links = Array.prototype.slice.call(view.querySelectorAll('.nav-links a:not(.nav-ext), .toc a:not(.nav-ext)'));  // (로그 is a page of its own: a plain link)
    var ids = [];
    links.forEach(function (a) { var id = a.getAttribute('href').slice(1); if (ids.indexOf(id) === -1) ids.push(id); });
    var spy = { view: view, bar: bar, toc: toc, marker: view.querySelector('.toc-mark'), links: links, ids: ids, current: undefined, lockUntil: 0 };
    links.forEach(function (a) {
      a.addEventListener('click', function () {
        var id = a.getAttribute('href').slice(1);
        showNow(document.getElementById(id));  // land exactly on the section, not where it sat before rising in
        spy.lockUntil = Date.now() + 900; mark(spy, id);
        // A short scroll or an interrupted jump may leave no more scroll events.
        clearTimeout(spy.unlock);
        spy.unlock = setTimeout(function () { spy.lockUntil = 0; update(); }, 920);
      });
    });
    if (bar) {
      bar.addEventListener('scroll', function () { edges(bar); }, { passive: true });
      // the bar under the section in view: one bar that slides from tab to tab (CSS draws a still one per tab without it)
      spy.ink = document.createElement('span'); spy.ink.className = 'nav-ink'; spy.ink.setAttribute('aria-hidden', 'true');
      bar.appendChild(spy.ink); bar.classList.add('ink-on');
      var again = function () { placeInk(spy, true); edges(bar); };
      if (window.ResizeObserver) { var ro = new ResizeObserver(again); ro.observe(bar); bar.querySelectorAll('a').forEach(function (a) { ro.observe(a); }); }
      else window.addEventListener('resize', again);
    }
    return spy;
  });

  // The tabs: fade an edge only while more tabs are hidden beyond it.
  function edges(bar) {
    var max = bar.scrollWidth - bar.clientWidth;
    var box = bar.parentNode;
    box.classList.toggle('fade-l', max > 1 && bar.scrollLeft > 2);
    box.classList.toggle('fade-r', max > 1 && bar.scrollLeft < max - 2);
  }

  // Contents rail: the gold marker slides to the current section.
  function placeMarker(spy, instant) {
    if (!spy.marker || spy.view.hidden) return;
    var a = spy.links.filter(function (l) { return spy.toc.contains(l) && l.classList.contains('on'); })[0];
    if (!a || !a.offsetHeight) { spy.marker.style.opacity = '0'; return; }
    if (instant) spy.marker.classList.add('still');
    spy.marker.style.transform = 'translateY(' + a.offsetTop + 'px)';
    spy.marker.style.height = a.offsetHeight + 'px';
    spy.marker.style.opacity = '1';
    if (instant) { void spy.marker.offsetHeight; spy.marker.classList.remove('still'); }
  }

  // under the section in view, a bar the width of its word (Material's primary tabs: 24px at the least), sliding there
  function placeInk(spy, instant) {
    var bar = spy.bar, ink = spy.ink;
    if (!ink || spy.view.hidden) return;
    var a = bar.querySelector('a.on');
    if (!a || !a.offsetWidth) { ink.style.opacity = '0'; return; }
    var r = document.createRange(); r.selectNodeContents(a);
    var t = r.getBoundingClientRect(), b = bar.getBoundingClientRect();
    var w = Math.max(24, t.width), x = t.left + (t.width - w) / 2 - b.left + bar.scrollLeft;
    var still = instant || ink.style.opacity !== '1';
    if (still) ink.classList.add('still');
    ink.style.width = w.toFixed(2) + 'px'; ink.style.transform = 'translateX(' + x.toFixed(2) + 'px)'; ink.style.opacity = '1';
    if (still) { void ink.offsetWidth; ink.classList.remove('still'); }
  }

  function mark(spy, id) {
    if (spy.current === id) return;
    var first = spy.current === undefined;
    spy.current = id;
    spy.links.forEach(function (l) {
      var on = l.getAttribute('href').slice(1) === id;
      l.classList.toggle('on', on);
      if (on) l.setAttribute('aria-current', 'true'); else l.removeAttribute('aria-current');
    });
    placeMarker(spy, first);
    placeInk(spy, first);
    var a = spy.bar && spy.links.filter(function (l) { return spy.bar.contains(l) && l.classList.contains('on'); })[0];
    if (spy.bar && spy.bar.scrollWidth > spy.bar.clientWidth && (a || first)) {
      spy.bar.scrollTo({ left: !a ? 0 : Math.max(0, a.offsetLeft - spy.bar.clientWidth / 2 + a.offsetWidth / 2), behavior: first ? 'auto' : 'smooth' });
    }
  }

  var lastY = window.scrollY, scrollUp = false;
  function update() {
    var y = window.scrollY;
    if (Math.abs(y - lastY) > 8) { scrollUp = y < lastY; lastY = y; }
    spies.forEach(function (spy) { if (spy.bar && !spy.view.hidden) edges(spy.bar); });
    Object.keys(views).forEach(function (k) {
      var v = views[k];
      if (v.hidden) return;
      var hero = v.querySelector('.hero'), fab = v.querySelector('.fabs');
      if (!hero || !fab) return;
      // Where the launcher floats over the text column (phones, tablets, smaller screens) it keeps out of the way while
      // the reader goes down the page: it shows when they scroll back up, at the foot, or while it has the focus.
      // On a wide screen it sits in the margin and stays, as before.
      var main = v.querySelector('.main'), foot = v.querySelector('.foot'), fr = fab.getBoundingClientRect();
      var col = main ? main.getBoundingClientRect().right - parseFloat(getComputedStyle(main).paddingRight) : 0;
      var ft = foot ? foot.getBoundingClientRect().top : Infinity;
      var over = fr.left < col, atFoot = ft <= fr.top;
      var pastHero = hero.getBoundingClientRect().bottom <= 0;
      v.classList.toggle('nav-stuck', pastHero);
      fab.classList.toggle('show', pastHero && (!over || scrollUp || atFoot || fab.contains(document.activeElement)));
      fab.classList.toggle('on-foot', ft < fr.top + fr.height / 2);
    });
    spies.forEach(function (spy) {
      if (spy.view.hidden || Date.now() < spy.lockUntil) return;
      var nav = spy.view.querySelector('.nav');
      var offset = (nav && nav.offsetHeight) || 0;
      var threshold = offset + window.innerHeight * 0.3;
      var best = null, bestTop = -Infinity;
      spy.ids.forEach(function (id) {
        var el = document.getElementById(id);
        if (!el) return;
        var top = el.getBoundingClientRect().top;
        if (top <= threshold && top > bestTop + 1) { best = id; bestTop = top; }
      });
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) best = spy.ids[spy.ids.length - 1];
      mark(spy, best);
    });
  }

  // Switching language keeps the reader on the same entry: both views share one structure,
  // so the n-th block in one view is the same entry in the other.
  // (the English page's welcome has no Korean twin: it is left out of the count, so the blocks still pair one to one)
  var BLOCKS = '.hero, .card:not([id$="welcome"]), .card:not([id$="welcome"]) li';
  function visibleView() { return views.ko.hidden ? views.en : views.ko; }
  function anchor(view) {
    var nav = view.querySelector('.nav'), line = ((nav && nav.offsetHeight) || 0) + 8;
    if (nav && view.classList && view.classList.contains('nav-stuck') && nav.getBoundingClientRect) line = Math.max(line, nav.getBoundingClientRect().bottom + 8);
    var els = view.querySelectorAll(BLOCKS), at = { i: 0, top: els.length ? els[0].getBoundingClientRect().top : 0 };
    for (var i = 0; i < els.length; i++) {
      var t = els[i].getBoundingClientRect().top;
      if (t <= line) at = { i: i, top: t };
    }
    return at;
  }

  function switchTo(lang) {
    var from = visibleView(), at = anchor(from), kb = document.activeElement && from.contains(document.activeElement) && document.activeElement.classList.contains('lang-btn');
    var blk = from.querySelectorAll(BLOCKS)[at.i], card = blk && blk.closest && blk.closest('.card');
    var tid = blk && /^(en-)?paper-/.test(blk.id) ? twinId(blk.id, lang) : card && card.id ? twinId(card.id, lang) : '';
    setLang(lang, true, tid && document.getElementById(tid) ? tid : '');  // (the bucket list has no English twin)
    spies.forEach(function (s) { s.current = undefined; });
    var view = visibleView();
    // the other language's parts are shown at once (no rise), so the switch never lands on blank space
    if (io) view.querySelectorAll('.rv:not(.in)').forEach(function (r) { show(r, true); });
    var blocks = view.querySelectorAll(BLOCKS), twin = (/^(en-)?paper-/.test(tid) && document.getElementById(tid)) || blocks[at.i] || blocks[blocks.length - 1];  // (read past the English page's end: its last item)
    // (the lines of what will stand on the screen with the entry fitted now, before it is seen; the rest of the page
    // follows, a part at a time, what lies above keeping the entry in its place)
    if (twin) fitq.shown(twin, at.top);
    var prev = root.style.scrollBehavior;
    root.style.scrollBehavior = 'auto';
    if (twin) window.scrollTo(0, twin.getBoundingClientRect().top + window.scrollY - at.top);
    root.style.scrollBehavior = prev;
    update();
    // (the button pressed is in the page now hidden: the keyboard's place goes to the same button in the page shown)
    if (kb) { var lb = view.querySelector('.lang-btn'); if (lb) lb.focus({ preventScroll: true }); }
  }

  buttons.forEach(function (b) {
    b.addEventListener('click', function () {
      switchTo(b.dataset.lang);
    });
  });

  // Back to top: the launcher lifts off, then lands back in its circle
  function launch(b) {
    b.classList.remove('back'); b.classList.add('launch');
    setTimeout(function () { b.classList.remove('launch'); b.classList.add('back'); }, 900);
    setTimeout(function () { b.classList.remove('back'); }, 1400);
  }
  document.querySelectorAll('.top-fab').forEach(function (b) {
    b.addEventListener('click', function () {
      fitq.jump(visibleView());  // (the top of the page fitted before it is reached)
      if (!calm) launch(b);
      window.scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' });
      var h = visibleView().querySelector('.name');  // keyboard and screen-reader users land at the top too
      if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
    });
  });

  // The cat in the tab icon: from 11 pm to 5 am it wears a night cap; while the visitor is on another tab it falls
  // asleep, and it wakes when they come back
  var tab = { icons: Array.prototype.slice.call(document.querySelectorAll('link[rel="icon"][data-sleep]')), waving: false };
  function isNight() { var h = new Date().getHours(); return h >= 23 || h < 5; }
  function tabSet(each) {  // a fresh <link> makes every browser repaint the tab icon
    tab.icons = tab.icons.map(function (l) {
      var want = each(l);
      if (!want || l.getAttribute('href') === want) return l;
      var n = l.cloneNode(false); n.setAttribute('href', want); l.parentNode.replaceChild(n, l); return n;
    });
  }
  function tabApply() {
    if (tab.warm) tab.warm();
    if (tab.waving) return;
    var away = document.hidden, key = isNight() ? (away ? 'data-night-sleep' : 'data-night') : (away ? 'data-sleep' : 'data-day');
    tabSet(function (l) { return l.getAttribute(key) || l.getAttribute('data-day'); });
  }
  if (tab.icons.length) {
    tab.icons.forEach(function (l) { l.setAttribute('data-day', l.getAttribute('href')); });
    // (the icon's other faces are fetched once the page has loaded and is idle, not while it is loading, so each is at hand
    // before it is shown: the sleeping one, and the night's two once it is night; the waving cat's, only when it waves)
    var ready = false, warmed = {};
    tab.warm = function () {
      if (!ready) return;
      ['data-sleep'].concat(isNight() ? ['data-night', 'data-night-sleep'] : []).forEach(function (a) {
        if (warmed[a]) return; warmed[a] = true;
        tab.icons.forEach(function (l) { if (l.getAttribute(a)) (new Image()).src = l.getAttribute(a); });
      });
    };
    var idle = function () { setTimeout(function () { var go = function () { ready = true; tab.warm(); }; if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 3000 }); else go(); }, 1500); };
    if (document.readyState === 'complete') idle(); else window.addEventListener('load', idle, { once: true });
    document.addEventListener('visibilitychange', tabApply);
    setInterval(tabApply, 60000);
    tabApply();
  }
  // ... and after the walking cat leaves the page by the right edge, it pops up in the tab icon and sways, waving, for a moment
  function tabWave(ms) {
    var first = tab.icons[0], src = first && first.getAttribute(isNight() ? 'data-art-night' : 'data-art');
    if (!src || calm) return;
    var art = new Image();
    art.onload = function () {
      var cv = document.createElement('canvas'); cv.width = cv.height = 64;
      var ctx = cv.getContext('2d'), t0 = Date.now();
      tab.waving = true;
      (function frame() {
        var t = (Date.now() - t0) / 1000;
        if (t * 1000 > ms) { tab.waving = false; tabApply(); return; }
        var rise = Math.max(0, 1 - t / 0.45), sway = Math.sin(t * Math.PI * 2 * 1.4) * 0.22 * (1 - rise);
        ctx.clearRect(0, 0, 64, 64);
        ctx.save();
        ctx.beginPath(); ctx.moveTo(13, 0); ctx.lineTo(51, 0); ctx.quadraticCurveTo(64, 0, 64, 13); ctx.lineTo(64, 51); ctx.quadraticCurveTo(64, 64, 51, 64);
        ctx.lineTo(13, 64); ctx.quadraticCurveTo(0, 64, 0, 51); ctx.lineTo(0, 13); ctx.quadraticCurveTo(0, 0, 13, 0); ctx.closePath();
        ctx.fillStyle = '#0A1426'; ctx.fill(); ctx.clip();
        ctx.translate(32, 64 + rise * 44); ctx.rotate(sway); ctx.drawImage(art, -32, -64, 64, 64);
        ctx.restore();
        var url = cv.toDataURL('image/png');
        tabSet(function () { return url; });
        setTimeout(frame, 110);
      })();
    };
    art.src = src;
  }

  // Courses: no rule under the bottom row, however many columns the list has

  // Snow on the page (12.11, the owner: "seen, never in the way"; the Korean page too, the same day): a light fall over the whole page, in three depths,
  // the far flakes small, slow and faint, the near ones larger and rarer; a slow wind that comes and goes; a scroll moves the
  // near flakes more than the far, as depth does. White over the night of the hero and the foot; on a light page, a pale
  // blue-grey over the paper. It falls behind the page's words (over the hero's forest, under its name), so no flake ever sits
  // on a line as a stray point. Not drawn for a visitor who asks for less motion, nor while the tab is hidden
  (function snow() {
    if (!views.en || !views.ko || !window.requestAnimationFrame) return;
    var motion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)');
    var cv = document.createElement('canvas'); cv.className = 'page-snow'; cv.setAttribute('aria-hidden', 'true');
    var ctx = cv.getContext('2d'), W = 0, H = 0, dpr = 1, flakes = [], run = false, last = 0, t = 0, sy = window.scrollY;
    if (!ctx) return;
    document.body.appendChild(cv);
    // Use one animation clock for the page and the finer, slower snow behind the portrait.
    var paused = !!(motion && motion.matches);
    var toggles = document.querySelectorAll('.snow-toggle');
    var sky, skyCtx, sw, sh, snowflakes = [];
    function fitScene() {
      var next = visibleView().querySelector('.flurry');
      if (!next || !next.clientWidth || !next.clientHeight) return;
      var w = next.clientWidth, h = next.clientHeight;
      if (sky === next && sw === w && sh === h) return;
      sky = next; sw = w; sh = h;
      var scale = Math.min(2, window.devicePixelRatio || 1, 3000 / w);
      sky.width = Math.round(w * scale); sky.height = Math.round(h * scale);
      skyCtx = sky.getContext('2d');
      if (!skyCtx) return;
      skyCtx.setTransform(scale, 0, 0, scale, 0, 0);
      var seed = 128;
      function random() { seed = (Math.imul(seed,1664525) + 1013904223) >>> 0; return seed / 4294967296; }
      snowflakes = [];
      var count = Math.min(210, Math.max(52, Math.round(w <= 600 ? w / 6.1 : w / 7.76)));
      for (var i = 0; i < count; i++) {
        var near = i % 12 === 0, z = near ? 1 : .13 + .66 * random();
        snowflakes.push({
          x: w * random(), y: h * random(), v: 7 + z * 19 + 4 * random(),
          r: near ? 1.5 + random() * 1.3 : .28 + z * 1.08,
          a: near ? .25 + random() * .19 : .28 + random() * .56,
          phase: 6.28 * random(), drift: .32 + random() * .72, near: near
        });
      }
      paintScene();
    }
    function paintScene() {
      if (!skyCtx) return;
      skyCtx.clearRect(0, 0, sw, sh); skyCtx.fillStyle = '#fffefa';
      for (var i = 0; i < snowflakes.length; i++) {
        var f = snowflakes[i], tick = t * f.v + f.y, y = tick % (sh + 36) - 18;
        var x = ((f.x - tick * .22 + Math.sin(f.phase + t * f.drift) * f.v * .32) % sw + sw) % sw;
        var edge = Math.min(1, (y + 1) / 24, (sh - y) / 28);
        if (edge <= 0) continue;
        var behind = x / sw < (sw <= 600 ? .33 : .272) && y / sh > .18;
        skyCtx.globalAlpha = f.a * edge * (behind ? .29 : 1) * (.88 + .12 * Math.sin(t * 1.2 + f.phase));
        skyCtx.beginPath(); skyCtx.arc(x, y, f.r, 0, 6.284); skyCtx.fill();
        if (!f.near) continue;
        skyCtx.globalAlpha *= .29;
        for (var j = 1; j <= 3; j++) {
          skyCtx.beginPath(); skyCtx.arc(x, y, f.r * (1 + .27 * j), 0, 6.284);
          skyCtx.fill(); skyCtx.globalAlpha *= .55;
        }
      }
    }
    function setPaused(value) {
      paused = value;
      toggles.forEach(function (button) {
        var ko = views.ko.contains(button);
        var label = ko ? (paused ? '눈 내리기' : '눈 멈춤') : (paused ? 'Resume snowfall' : 'Pause snowfall');
        button.setAttribute('aria-pressed', String(paused));
        button.setAttribute('aria-label', label); button.title = label;
      });
      toggle();
    }
    toggles.forEach(function (button) {
      button.addEventListener('click', function () { setPaused(!paused); });
    });

    // (a flake is a soft round of light, bright at its heart and gone at its edge: one drawn once, in white and in the pale
    // blue-grey of a light page, and set at each flake's size)
    function sprite(rgb) {
      var c = document.createElement('canvas'); c.width = c.height = 32; var g = c.getContext('2d'), r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
      r.addColorStop(0, 'rgba(' + rgb + ',1)'); r.addColorStop(0.35, 'rgba(' + rgb + ',0.85)'); r.addColorStop(1, 'rgba(' + rgb + ',0)');
      g.fillStyle = r; g.fillRect(0, 0, 32, 32); return c;
    }
    var WHITE, PALE;
    var dk = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : { matches: true };
    var nights = [document.getElementById('intro'), document.getElementById('en-intro'), views.ko.querySelector('.foot'), views.en.querySelector('.foot')].filter(Boolean);
    function isDark() { var th = root.getAttribute('data-theme'); return th ? th === 'dark' : dk.matches; }
    function mk(anywhere) {
      var z = Math.random(); z = z * z;  // (most flakes far)
      return { x: Math.random() * W, y: anywhere ? Math.random() * H : -8, z: z, r: 1.05 + z * 2.15, v: 19 + z * 32,
               a: 0.55 + z * 0.4, p: Math.random() * 6.283, s: 0.5 + Math.random() * 0.9 };
    }
    function size() {
      var scale = Math.min(1.25, window.devicePixelRatio || 1);
      if (!run || (W === window.innerWidth && H === window.innerHeight && dpr === scale)) return;
      // Keep the same distribution across a rotation or a split-screen resize.
      if (W && H) flakes.forEach(function (f) {
        f.x *= window.innerWidth / W; f.y *= window.innerHeight / H;
      });
      W = window.innerWidth; H = window.innerHeight; dpr = scale;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      var n = Math.round(Math.max(52, Math.min(180, W * H / 7600)));
      while (flakes.length < n) flakes.push(mk(true));
      flakes.length = n;
    }
    // Store document coordinates. Scrolling the page needs only its new offset.
    var bands = null, stale = function () { bands = null; };
    var frameId;
    function frame(now) {
      if (!run) return;
      if (last && now - last < 41) { frameId = requestAnimationFrame(frame); return; }
      var dt = last ? Math.min(0.05, (now - last) / 1000) : 0; last = now; t += dt;
      var darkPaper = isDark();
      var wind = Math.sin(t * 0.07) * 9 + Math.sin(t * 0.023 + 1) * 6;
      var y = window.scrollY, dy = y - sy; sy = y; if (Math.abs(dy) > 400) dy = 0;
      if (!bands) {
        bands = nights.map(function (n) { var r = n.getBoundingClientRect(); return [r.top + y, r.bottom + y]; });
      }
      if (y < sh) paintScene();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
      for (var i = 0; i < flakes.length; i++) {
        var f = flakes[i];
        f.y += f.v * dt - dy * (0.12 + f.z * 0.4);
        f.x += (wind * (0.5 + f.z) + Math.sin(t * f.s + f.p) * 10 * (0.4 + f.z)) * dt;
        if (f.y > H + 8) { f.y = -8; f.x = Math.random() * W; } else if (f.y < -12) { f.y = H + 6; f.x = Math.random() * W; }
        if (f.x > W + 8) f.x = -8; else if (f.x < -8) f.x = W + 8;
        var py = f.y + y, night = false;
        for (var k = 0; k < bands.length; k++) {
          if (py > bands[k][0] && py < bands[k][1]) { night = true; break; }
        }
        if (!night && f.z > 0.58) continue;
        if (py < Math.max(bands[0][1], bands[1][1])) continue;
        var d = f.r * 2.6;
        ctx.globalAlpha = night ? f.a : f.a * 0.42;
        ctx.drawImage(night || darkPaper ? WHITE : PALE, f.x - d / 2, f.y - d / 2, d, d);
      }
      ctx.globalAlpha = 1;
      frameId = requestAnimationFrame(frame);
    }
    function toggle() {
      fitScene();
      var on = (!views.en.hidden || !views.ko.hidden) && document.visibilityState !== 'hidden' && !paused;
      cv.style.display = on ? '' : 'none';
      if (on && !run) {
        if (!WHITE) { WHITE = sprite('255,255,255'); PALE = sprite('140,160,190'); }
        run = true; size(); last = 0; sy = window.scrollY; bands = null; frameId = requestAnimationFrame(frame);
      } else if (!on) { run = false; cancelAnimationFrame(frameId); }
    }
    window.addEventListener('resize', function () { size(); fitScene(); stale(); });
    if (motion && motion.addEventListener) motion.addEventListener('change', function () { setPaused(motion.matches); });
    document.addEventListener('visibilitychange', toggle);
    if (window.MutationObserver) {
      [views.en, views.ko].forEach(function (v) { new MutationObserver(function () { stale(); toggle(); }).observe(v, { attributes: true, attributeFilter: ['hidden'] }); });
    }
    fitq.after(stale);  // (lines fitted)
    if (window.ResizeObserver) { var bro = new ResizeObserver(stale); [document.body].concat(nights).forEach(function (n) { bro.observe(n); }); }
    if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', stale);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', stale);
    setPaused(paused);
  })();

  // Shooting stars in the night at the foot of the page (12.11, the owner: "many", only there, in the dark band at the bottom):
  // thin streaks of light, all from one quarter of the sky as in a shower, the near ones longer and brighter, a new one every
  // quarter second to four fifths of a second; they fade before the snow of the drawing, over the link never. Drawn only while the foot is on
  // the screen and the tab is shown; none for a visitor who asks for less motion
  (function () {
    if (calm || !window.requestAnimationFrame || !window.IntersectionObserver) return;
    [views.en, views.ko].forEach(function (v) {
      var foot = v && v.querySelector('.foot'); if (!foot) return;
      var cv = document.createElement('canvas'); cv.className = 'foot-sky'; cv.setAttribute('aria-hidden', 'true');
      foot.insertBefore(cv, foot.firstChild);
      var art = foot.querySelector('.foot-art'), ctx = cv.getContext('2d'), W = 0, H = 0, B = 0, dpr = 1, stars = [], sky = [], t = 0, seen = false, run = false, last = 0, next = 0.3;
      function size() {
        var r = cv.getBoundingClientRect(); W = r.width; H = r.height; dpr = Math.min(2, window.devicePixelRatio || 1);
        cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
        // (the sky ends at the drawing's snow; under it, the link: no star crosses either)
        B = art ? art.getBoundingClientRect().bottom - r.top - art.getBoundingClientRect().height * 0.22 : H * 0.5;
        // (the still stars of the band, each twinkling at its own pace; none over the drawing, which has its own)
        var ar = art ? art.getBoundingClientRect() : null, n = Math.round(Math.max(32, Math.min(190, W * B / 950)));  // (a few more, and more again, 12.11, the owner)
        sky = [];
        for (var i = 0, tries = 0; sky.length < n && tries < n * 6; tries++) {
          var x = Math.random() * W, y = 6 + Math.random() * (B - 12), z = Math.random();
          if (ar && x > ar.left - r.left - 8 && x < ar.right - r.left + 8 && y > ar.top - r.top - 8) continue;
          sky.push({ x: x, y: y, r: 0.5 + z * z * 1.1, a: 0.25 + z * 0.55, sp: 0.6 + Math.random() * 1.6, ph: Math.random() * 6.283, g: z > 0.86 });
        }
      }
      function spawn() {
        var z = Math.random(), ang = (148 + Math.random() * 14) * Math.PI / 180;
        stars.push({ x: W * (0.1 + Math.random() * 1.0), y: B * (0.03 + Math.random() * 0.4), c: Math.cos(ang), s: Math.sin(ang),
                     v: 260 + z * 280, L: 34 + z * 86, d: Math.min(W * 0.6, 90 + z * 170), w: 0.8 + z * 0.8, a: 0.5 + z * 0.5, k: 0 });
      }
      function frame(now) {
        if (!run) return;
        var dt = last ? Math.min(0.05, (now - last) / 1000) : 0; last = now; t += dt;
        next -= dt; if (next <= 0) { spawn(); next = 0.25 + Math.random() * 0.55; }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H); ctx.lineCap = 'round';
        for (var j = 0; j < sky.length; j++) {
          var q = sky[j], tw = 0.5 + 0.5 * Math.sin(t * q.sp + q.ph), al = q.a * (0.25 + 0.75 * tw * tw);
          ctx.fillStyle = 'rgba(236,242,252,' + al + ')'; ctx.beginPath(); ctx.arc(q.x, q.y, q.r, 0, 6.283); ctx.fill();
          if (q.g && tw > 0.6) {  // (the brightest few glint, a small cross of light at their peak)
            var gl = (tw - 0.6) / 0.4 * 4.5; ctx.strokeStyle = 'rgba(236,242,252,' + al * 0.7 + ')'; ctx.lineWidth = 0.7;
            ctx.beginPath(); ctx.moveTo(q.x - gl, q.y); ctx.lineTo(q.x + gl, q.y); ctx.moveTo(q.x, q.y - gl); ctx.lineTo(q.x, q.y + gl); ctx.stroke();
          }
        }
        for (var i = stars.length - 1; i >= 0; i--) {
          var m = stars[i]; m.k += m.v * dt / m.d;
          if (m.k >= 1) { stars.splice(i, 1); continue; }
          var hx = m.x + m.c * m.d * m.k, hy = m.y + m.s * m.d * m.k, tl = m.L * Math.min(1, m.k * 3),
              tx = hx - m.c * tl, ty = hy - m.s * tl, f = (m.k < 0.15 ? m.k / 0.15 : m.k > 0.7 ? (1 - m.k) / 0.3 : 1) * m.a,
              g = ctx.createLinearGradient(tx, ty, hx, hy);
          f *= Math.max(0, Math.min(1, (B - hy) / 28));  // (gone before the snow of the drawing)
          g.addColorStop(0, 'rgba(220,232,255,0)'); g.addColorStop(0.75, 'rgba(225,236,255,' + 0.4 * f + ')'); g.addColorStop(1, 'rgba(255,255,255,' + f + ')');
          ctx.strokeStyle = g; ctx.lineWidth = m.w; ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(hx, hy); ctx.stroke();
        }
        requestAnimationFrame(frame);
      }
      function toggle() {
        var on = seen && !v.hidden && document.visibilityState !== 'hidden';
        if (on && !run) { run = true; last = 0; size(); requestAnimationFrame(frame); }
        else if (!on && run) { run = false; stars.length = 0; ctx.clearRect(0, 0, cv.width, cv.height); }
      }
      new IntersectionObserver(function (es) { seen = es[es.length - 1].isIntersecting; toggle(); }).observe(foot);
      document.addEventListener('visibilitychange', toggle);
      if (window.MutationObserver) new MutationObserver(toggle).observe(v, { attributes: true, attributeFilter: ['hidden'] });
      window.addEventListener('resize', function () { if (run) size(); });
    });
  })();

  // The walking cat: type 윤서 (keys D B S T J, whatever the keyboard language), or press the cat and snowman by the Welcome three times.
  // It hops in, stops to make a heart with its arms, walks on to the launcher, curls up and sleeps, then fades away;
  // a tap on it meanwhile wakes it for another heart.
  var cat = { busy: false, x: -160, timer: 0 };
  var HEART = '<svg viewBox="-1.1 -1 2.2 1.9"><path fill="currentColor" d="M0 0.78 C-0.22 0.58 -1 0.18 -1 -0.28 C-1 -0.64 -0.76 -0.86 -0.5 -0.86 C-0.25 -0.86 -0.06 -0.7 0 -0.52 C0.06 -0.7 0.25 -0.86 0.5 -0.86 C0.76 -0.86 1 -0.64 1 -0.28 C1 0.18 0.22 0.58 0 0.78 Z"/></svg>';
  function catEl() { return document.querySelector('.catwalk'); }
  function catMove(el, to, done) {
    var from = cat.x, d = Math.abs(to - from);
    if (calm || d < 2) { el.style.transform = 'translateX(' + to + 'px)'; cat.x = to; done(); return; }
    el.classList.add('walking');
    var a = el.animate([{ transform: 'translateX(' + from + 'px)' }, { transform: 'translateX(' + to + 'px)' }],
                       { duration: Math.max(600, d / 0.25), easing: 'linear' });
    a.onfinish = function () { el.style.transform = 'translateX(' + to + 'px)'; cat.x = to; el.classList.remove('walking'); done(); };
  }
  function catHearts(el) {
    if (calm) return;
    for (var i = 0; i < 7; i++) (function (i) {
      setTimeout(function () {
        var h = document.createElement('span');
        h.className = 'cw-heart'; h.innerHTML = HEART;
        h.style.left = (22 + Math.random() * 56) + '%'; h.style.color = i % 3 === 2 ? '#F2C766' : '#E5323B';
        h.style.setProperty('--dx', (Math.random() * 70 - 35) + 'px'); h.style.setProperty('--rot', (Math.random() * 50 - 25) + 'deg');
        el.appendChild(h); setTimeout(function () { if (h.parentNode) h.parentNode.removeChild(h); }, 1600);
      }, i * 110);
    })(i);
  }
  function catPose(el, ms, next) {
    el.querySelector('.cw-bubble').textContent = root.lang === 'en' ? 'Meow!' : '냥!';
    el.classList.remove('asleep'); el.classList.add('pose'); catHearts(el);
    setTimeout(function () { el.classList.remove('pose'); next(); }, ms);
  }
  function catSleep(el) {
    if (!el.querySelector('.cw-z')) for (var i = 0; i < 3; i++) { var z = document.createElement('span'); z.className = 'cw-z'; z.textContent = 'z'; el.appendChild(z); }
    el.classList.add('asleep');
    clearTimeout(cat.timer);
    cat.timer = setTimeout(function () {  // wakes, walks off the right edge … and turns up in the tab icon
      el.classList.remove('asleep');
      catMove(el, window.innerWidth + 24, function () {
        el.className = 'catwalk'; el.style.opacity = '0'; el.style.transform = ''; cat.x = -160; cat.busy = false;
        tabWave(4600);
      });
    }, 5500);
  }
  function catWalk() {
    var el = catEl(); if (!el || !el.animate) return;
    if (cat.busy) { if (el.classList.contains('asleep')) catPose(el, 1500, function () { catSleep(el); }); return; }
    cat.busy = true;
    var W = el.offsetWidth || 116, f = visibleView().querySelector('.fabs');
    var r = f && f.classList.contains('show') ? f.getBoundingClientRect() : null;
    var end = r ? r.left - W - 4 : window.innerWidth - W - 14;
    var mid = Math.max(12, Math.min(end - 80, window.innerWidth * 0.3));
    cat.x = -W - 30; el.style.transform = 'translateX(' + cat.x + 'px)'; el.className = 'catwalk on'; el.style.opacity = '1';
    catMove(el, calm ? end : mid, function () {
      catPose(el, 1900, function () { catMove(el, end, function () { catSleep(el); }); });
    });
  }
  (function () {
    var el = catEl(); if (!el) return;
    el.addEventListener('click', function () {  // a tap wakes it for another heart
      if (!cat.busy || el.classList.contains('walking') || el.classList.contains('pose')) return;
      catPose(el, 1500, function () { catSleep(el); });
    });
  })();
  // Zooming in (browser zoom on a computer, a pinch on a phone): the cat with a magnifier peeks up from the bottom edge
  var peekTimer = 0;
  function peekPlace(el) {  // stays at the bottom left of what the visitor sees, at its normal size, however far they zoom
    var vv = window.visualViewport, s = vv ? vv.scale : 1, h = vv ? vv.height : window.innerHeight;
    var x = vv && vv.pageLeft != null ? vv.pageLeft : window.scrollX, y = vv && vv.pageTop != null ? vv.pageTop : window.scrollY;
    el.style.transform = 'translate(' + (x + 14 / s) + 'px, ' + (y + h - el.offsetHeight / s) + 'px) scale(' + (1 / s) + ')';
  }
  function peekZoom() {
    var el = document.querySelector('.peek'); if (!el || cat.busy) return;
    peekPlace(el); void el.offsetWidth; el.classList.add('show');
    clearTimeout(peekTimer); peekTimer = setTimeout(function () { el.classList.remove('show'); }, 3400);
  }
  (function () {
    var dpr = window.devicePixelRatio || 1, wait = 0, pinched = false;
    var mouse = window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches;
    window.addEventListener('resize', function () {
      var d = window.devicePixelRatio || 1;
      if (mouse && d > dpr * 1.1) { clearTimeout(wait); wait = setTimeout(peekZoom, 300); }  // browser zoom changes the pixel ratio
      dpr = d;
    });
    var vv = window.visualViewport; if (!vv) return;
    function follow() { var el = document.querySelector('.peek'); if (el && el.classList.contains('show')) peekPlace(el); }
    function check() { if (vv.scale > 1.35 && !pinched) { pinched = true; peekZoom(); } else if (vv.scale < 1.08) pinched = false; follow(); }
    vv.addEventListener('resize', check);
    vv.addEventListener('scroll', follow);
    window.addEventListener('scroll', follow, { passive: true });
    document.addEventListener('gestureend', function () { setTimeout(check, 60); });            // iOS: the pinch has ended
    window.addEventListener('touchend', function () { setTimeout(check, 150); }, { passive: true });
  })();

  (function () {
    var seq = [], keys = [], word = ['KeyD', 'KeyB', 'KeyS', 'KeyT', 'KeyJ'], jamo = 'ㅇㅠㄴㅅㅓ';  // 윤서 on the Korean (두벌식) layout
    document.addEventListener('keydown', function (e) {
      var t = e.target;
      if (e.ctrlKey || e.metaKey || e.altKey || (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))) return;
      seq.push(e.code); if (seq.length > word.length) seq.shift();
      if (e.key && e.key.length === 1) { keys.push(e.key); if (keys.length > 5) keys.shift(); }
      var typed = keys.join('');
      if (seq.join() === word.join() || typed.slice(-5) === jamo || typed.slice(-2) === '윤서') { seq = []; keys = []; catWalk(); }
    });
  })();

  // ...or three presses on the cat and snowman by the Welcome
  document.querySelectorAll('.wel-art').forEach(function (el) {
    var times = [];
    el.addEventListener('mousedown', function (e) { if (e.detail > 1) e.preventDefault(); });   // no text selection on a triple press
    el.addEventListener('click', function () {
      var now = Date.now();
      times = times.filter(function (t) { return now - t < 1200; }); times.push(now);
      if (times.length >= 3) { times = []; catWalk(); if (navigator.vibrate) navigator.vibrate(12); }
    });
  });

  setLang(initialLang(), false);
  // (an older address, /?lang=ko, or a language asked for on the other's page: the address is set to the language's own)
  if (onSite && window.history && history.replaceState) try {
    var u0 = new URL(location.href), p0 = root.lang === 'ko' ? '/ko/' : '/';
    if (u0.searchParams.has('lang') || (u0.pathname !== p0 && (KO_PATH || root.lang === 'ko'))) {
      u0.searchParams.delete('lang'); u0.pathname = p0; history.replaceState(null, '', u0.toString());
    }
  } catch (e) {}
  if (location.hash.length > 1) {
    var want = '', target = null;
    try { want = decodeURIComponent(location.hash.slice(1)); } catch (e) { want = location.hash.slice(1); }
    target = document.getElementById(want);
    var shown = views[root.lang];
    // a section of the other language (?lang=ko#en-papers), or an old address: the same section in the language shown
    if (shown && (!target || !shown.contains(target))) {
      var twin = document.getElementById(twinId(want, root.lang));
      if (twin && shown.contains(twin)) {
        target = twin;
        try { var u = new URL(location.href); u.hash = '#' + twin.id; history.replaceState(null, '', u.toString()); } catch (e) {}
      } else if (target && !shown.contains(target)) target = null;
    }
    if (target) {
      fitq.hash(target);  // (the screen it opens on is fitted first)
      showNow(target); requestAnimationFrame(function () { target.scrollIntoView(); revealInView(visibleView()); });
      // (the page still settles after the first frame: the fonts come in and the lines above are set again, and the section
      // drifts away from the top. It is brought back each time, until the reader scrolls on their own)
      var moved = false, own = function () { moved = true; };
      ['wheel', 'touchstart', 'keydown', 'mousedown'].forEach(function (e) { window.addEventListener(e, own, { once: true, passive: true }); });
      var again = function () { if (!moved) { var b = root.style.scrollBehavior; root.style.scrollBehavior = 'auto'; target.scrollIntoView(); root.style.scrollBehavior = b; } };
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { requestAnimationFrame(again); });
      window.addEventListener('load', function () { requestAnimationFrame(again); setTimeout(again, 400); setTimeout(again, 1200); });
    }
  }

  var ticking = false, still = 0;
  window.addEventListener('scroll', function () {
    document.querySelectorAll('.fabs').forEach(function (f) { f.classList.add('moving'); });
    clearTimeout(still);
    still = setTimeout(function () { document.querySelectorAll('.fabs').forEach(function (f) { f.classList.remove('moving'); }); }, 600);
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () { ticking = false; update(); });
  }, { passive: true });
  window.addEventListener('resize', function () { update(); spies.forEach(function (s) { placeMarker(s, true); }); });
  // (the menu's faded edges again once the fonts are in: set in them its row may fit, or no longer fit)
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { spies.forEach(function (s) { placeMarker(s, true); if (s.bar && !s.view.hidden) edges(s.bar); }); });
  update();

  // 학력, 소속: the line joining a card's logo tiles runs from the first tile's middle to the last one's (style.css: --l-*)
  (function () {
    var lists = [].slice.call(document.querySelectorAll('.edu, [id$="affiliation"] .rows'));
    function lay() {
      lists.forEach(function (l) {
        var t = l.querySelectorAll('.inst-logo');   // (from the first tile to the last)
        if (t.length < 2 || !l.offsetParent) return;
        var b = l.getBoundingClientRect(), f = t[0].getBoundingClientRect(), z = t[t.length - 1].getBoundingClientRect();
        l.style.setProperty('--l-x', (f.left + f.width / 2 - b.left) + 'px');
        l.style.setProperty('--l-top', (f.top + f.height / 2 - b.top) + 'px');
        l.style.setProperty('--l-h', (z.top + z.height / 2 - f.top - f.height / 2) + 'px');
      });
    }
    lay();
    if (window.ResizeObserver) { var ro = new ResizeObserver(lay); lists.forEach(function (l) { ro.observe(l); }); } else window.addEventListener('resize', lay);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(lay);
  })();
  // A title that a hair tighter setting would bring up a line (or whose last line would hold one lone word, "연구", "Bodies") gets it:
  // first it is set a hair tighter so the word rejoins the line above (letter spacing up to 0.04em tighter); a title that still
  // cannot take it sends the word before it down too, so the last line holds two words. On a phone, besides: a title of two lines
  // that a size a little smaller (down to 92%) sets on one line is set so, rather than leave a few words on a line of their own
  // ("…개선 필요성에 | 관한 연구"); and a "―부제―" (on a line of its own there) that runs over is set tighter, then smaller (to 80%
  // of the title). Nothing else on the page changes.
  (function () {
    var SEL = '.ttl, .edu-ttl', STEPS = [[-0.01, 1], [-0.02, 1], [-0.03, 1], [-0.04, 1]];
    var STEPS_EN = [[-0.01, 1]];  // (a Latin title squeezed reads cramped beside its neighbours: barely a hair)
    var PHONE = window.matchMedia ? window.matchMedia('(max-width: 760.98px)') : { matches: false }, MIN = 0.86, SUB_STEPS = [0.9, 0.8];
    // (a title is made at most 8% smaller to keep one line (12.10): any more and the list's titles read as different sizes;
    // a title that needs more takes two full lines instead)
    var CAP = 0.92;
    var LIST = '.pubs .ttl, [id$="projects"] .ttl, [id$="talks"] .ttl, [id$="awards"] .ttl';  // (the works' titles: not a school's or a post's name)
    var rng = document.createRange(), glued = [];
    function lines(el, skip) {  // the text of each rendered line, and the space just before the last line (skip: a part left out)
      var out = [], cur = '', last = null, sp = null, cut = null, tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), n;
      // Read a whole text run at once. Only a range spanning more than one
      // rendered fragment needs subdivision. Keep the browser's real breaks,
      // including a wrap inside a Korean word and a subtitle in a smaller face.
      function scan(from, to) {
        rng.setStart(n, from); rng.setEnd(n, to);
        var rects = rng.getClientRects();
        if (rects.length > 1 && to - from > 1) {
          var split = (from + to) >>> 1;
          scan(from, split); scan(split, to); return;
        }
        var rc = rects[0], mid = rc && rc.top + rc.height / 2;
        for (var i = from; i < to; i++) {
          var ch = n.data[i];
          if (/\s/.test(ch) && ch !== ' ') sp = { n: n, i: i };
          if (!rc) continue;
          if (ch.trim() && last !== null && mid > last + rc.height * 0.6) { out.push(cur); cur = ''; cut = sp; }
          if (ch.trim()) last = mid;
          cur += ch;
        }
      }
      while ((n = tw.nextNode())) {
        if (n.data.length && !(skip && skip.contains(n))) scan(0, n.data.length);
      }
      out.push(cur);
      var ls = out.map(function (t) { return t.replace(/\s+/g, ' ').trim(); }).filter(Boolean); ls.cut = cut; return ls;
    }
    function lonely(ls) { return ls.length > 1 && !/\s/.test(ls[ls.length - 1]); }
    function room(el) { var cs = getComputedStyle(el); return el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight); }
    // the smallest a line is set (as a share of its size now): 86% of the size it had before the type scale (12.10), in px,
    // so the scale moved what a title or a journal is set at, not where it gives up a line ("was": that size, in rem)
    function floor(el, fs, was) { return MIN * was * (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16) / fs; }
    function natural(x) {  // the width x's text takes set on one line
      var ws = x.style.whiteSpace; x.style.whiteSpace = 'nowrap';
      var r = document.createRange(); r.selectNodeContents(x); var w = r.getBoundingClientRect().width;
      x.style.whiteSpace = ws; return w;
    }
    // a line above the last that ends on a little word ("for", "of", "the") with the words it belongs to on the next line
    var LITTLE = /(^|\s)(of|for|on|in|at|to|by|with|from|under|into|the|a|an)$/i;
    function dangles(ls) { for (var i = 0; i < ls.length - 1; i++) if (LITTLE.test(ls[i])) return true; return false; }
    function fit(el) {
      var sd = el.querySelector('.sub');
      el.style.letterSpacing = ''; el.style.fontSize = ''; if (sd) { sd.style.letterSpacing = ''; sd.style.fontSize = ''; }
      if (!el.offsetParent) return;
      var ls = lines(el); if (ls.length < 2) return;
      var cs = getComputedStyle(el), fs = parseFloat(cs.fontSize), base = (parseFloat(cs.letterSpacing) || 0) / fs, n = ls.length;
      var en = !!el.closest('#view-en'), st = en ? STEPS_EN : STEPS, k, a, s, lo = Math.max(floor(el, fs, en ? 1 : 1.0625), CAP);
      for (k = 0; k < st.length; k++) {
        el.style.letterSpacing = (base + st[k][0]).toFixed(3) + 'em';
        if (lines(el).length < n) return;
      }
      el.style.letterSpacing = '';
      sd = sd && getComputedStyle(sd).display === 'block' ? sd : null;  // (a subtitle on a line of its own: a phone)
      if (PHONE.matches && n === 2 && !sd && el.matches(LIST)) {
        // a title of two lines that a size a little smaller sets on one line is set so (a hair tighter too, no more: a title
        // made smaller and squeezed hard reads cramped)
        // (12.11, the owner: as one as can be: a title smaller than the rest is set at one size only, 92%, never anything
        // between, so a list's titles come in two sizes; the letters a little closer where that size alone falls short, up to
        // 0.035em in English, 0.04em in Korean, before it is given two lines)
        if (lo <= CAP + 1e-9) {
          el.style.fontSize = (fs * CAP).toFixed(2) + 'px';
          for (var t2 = 0.01; t2 <= (en ? 0.035 : 0.04) + 1e-9; t2 += 0.005) {
            el.style.letterSpacing = (base - t2).toFixed(3) + 'em';
            if (lines(el).length === 1) return;
          }
        }
        el.style.letterSpacing = ''; el.style.fontSize = '';
        // where it cannot, a word that only just misses the first line is brought up to it, a hair smaller (down to 96%):
        // the first line runs full rather than stop short ("…헌법재판소의 해석과 | 일본 사례", not "…헌법재판소의 | 해석과 일본 사례")
        if (!en) {
          var w0 = ls[0].split(' ').length;
          // (at its own size, the letters closer, as the steps above: 12.11, one size for every title that keeps its two lines)
          for (s = 0.02; s <= 0.04 + 1e-9; s += 0.005) {
            el.style.letterSpacing = (base - s).toFixed(3) + 'em';
            var l2 = lines(el); if (l2.length === 2 && l2[0].split(' ').length > w0) { if (lonely(l2)) s = 1; break; }
          }
          if (s > 0.04 + 1e-9) el.style.letterSpacing = ''; else ls = lines(el);
        }
      }
      if (PHONE.matches && sd && el.matches(LIST) && lines(el).length - lines(sd).length === 2) {
        // a title over a subtitle's line, in two lines that a size a little smaller sets in one, is set so (its subtitle with it)
        el.style.letterSpacing = (base - 0.01).toFixed(3) + 'em';
        if (lo <= CAP + 1e-9) el.style.fontSize = (fs * CAP).toFixed(2) + 'px';
        if (lines(el).length - lines(sd).length > 1) { el.style.letterSpacing = ''; el.style.fontSize = ''; }
      }
      if (sd && lines(sd).length > 1) {
        // the subtitle, at the title's size, runs over its line: tighter, then a step smaller, 90 % or 80 % of the title, the
        // first that keeps it on one (every smaller subtitle is one of those two sizes, so a list's subtitles match), or else
        // in two even lines at the title's size
        var sfs = parseFloat(getComputedStyle(sd).fontSize), sb = (parseFloat(getComputedStyle(sd).letterSpacing) || 0) / sfs;
        for (k = 0; k < 2; k++) { sd.style.letterSpacing = (sb + STEPS[k][0]).toFixed(3) + 'em'; if (lines(sd).length === 1) break; }
        for (a = 0; a < SUB_STEPS.length && lines(sd).length > 1; a++)
          if (SUB_STEPS[a] * fs < sfs) sd.style.fontSize = (SUB_STEPS[a] * fs).toFixed(2) + 'px';
        if (lines(sd).length > 1) { sd.style.letterSpacing = ''; sd.style.fontSize = ''; }
        ls = lines(el);
      }
      if (sd) ls = lines(el, sd);  // (over a subtitle's line: the title's own last line)
      if (!lonely(ls) || en) return;  // (an English title's lone word is the planner's: it knows "for" from a noun)
      // the word before goes down with it: the space between them becomes a no-break space (undone on the next fit)
      var c = ls.cut; if (!c) return;
      var before = c.n.data; c.n.data = before.slice(0, c.i) + ' ' + before.slice(c.i + 1); glued.push([c.n, before]);
      if (lonely(lines(el, sd))) { c.n.data = before; glued.pop(); }
    }
    function unglue(box) { glued = glued.filter(function (g) { if (box.contains(g[0])) { g[0].data = g[1]; return false; } return true; }); }
    // a separator dot never ends a line: where the item after it has gone down to the next line, the dot is made clear
    // (it keeps its width, so nothing moves)
    function seps(by) {
      if (!by.offsetParent) return;
      // the items in the order they are seen, each with its dot cleared at a line's end
      var kids = [].filter.call(by.children, function (c) { return c.getClientRects().length; })
        .map(function (c, i) { return [c, +getComputedStyle(c).order || 0, i]; })
        .sort(function (a, b) { return a[1] - b[1] || a[2] - b[2]; }).map(function (x) { return x[0]; });
      kids.forEach(function (c, i) {
        var nx = kids[i + 1], a = c.getClientRects(), b = nx && nx.getClientRects()[0];
        c.classList.toggle('eol', !!(b && b.top > a[a.length - 1].top + 4));
      });
      by.querySelectorAll('.dot').forEach(function (d) {
        var nx = d.parentElement.nextElementSibling; while (nx && nx.tagName === 'BR') nx = nx.nextElementSibling;  // (a break made before the pages: the item after it)
        var a = d.getBoundingClientRect(), b = nx && nx.getClientRects()[0];
        d.classList.toggle('eol', !!(b && b.top > a.top + 4));
      });
    }
    // Meta lines (a venue or institution, a journal with its volume and pages, the authors, the course summary, a section title
    // in the left column of a wide screen): where each line breaks is chosen, not left to chance. Every place the line may break
    // is measured once, and of all the ways to set the text in the fewest lines, the one that breaks at the most natural places
    // is taken: after a comma or before a parenthesis, after the journal's name, before a role label ("· Speaker", which then
    // starts its line without the dot); never after "of" or "Vol.", seldom inside a name ("Air Force | Academy"), and never
    // leaving one word, or a page range alone, on the last line.
    var META = '.sub-line, .by > .jv, .by > .au, .courses-when, .edu-label, .h-wrap > .h';
    var FN = /^(of|and|the|for|on|in|at|to|a|an|by|with|under|from|et|&|~|–|—)$/i, NUM = /^(Vol|No|pp|p)\.$/;
    var made = [];
    function charRect(n, i) { rng.setStart(n, i); rng.setEnd(n, i + 1); return rng.getClientRects()[0]; }
    function texts(el) {
      var out = [], tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), n;
      while ((n = tw.nextNode())) if (!n.parentElement.closest('.vh')) out.push(n);
      return out;
    }
    function undo(m) {
      if (m[2] === 'row') { m[0].classList.remove('fb-row'); return; }
      if (m[2] === 'mv') { m[3].appendChild(m[0]); m[0].classList.remove('mv'); return; }
      var br = m[0], par = br.parentNode; if (m[1]) m[1].classList.remove('bol');
      if (par) { par.removeChild(br); par.normalize(); }
    }
    function unbreak(box) {
      made = made.filter(function (m) { if (!box.contains(m[0])) return true; undo(m); return false; });
      box.querySelectorAll('.dot.eol').forEach(function (d) { d.classList.remove('eol'); });
    }
    // (brk measures a line many times over; as a generator it can stop between two of its measurings, so a phone answers a
    // touch meanwhile: brkSteps yields after each plan and each length measured, and brk() is it run to its end)
    function brk(el, maxK, keep) { var g = brkSteps(el, maxK, keep); while (!g.next().done); }
    function* brkSteps(el, maxK, keep) {
      var ls0 = keep ? el.style.letterSpacing : ''; el.style.letterSpacing = ls0;  // (a title keeps what the fitter set)
      if (!el.offsetParent || !/^(block|list-item|flow-root)$/.test(getComputedStyle(el).display)) return;
      var n0 = lines(el).length; if (n0 < 2) return;
      var cs = getComputedStyle(el), fs = parseFloat(cs.fontSize), base = (parseFloat(cs.letterSpacing) || 0) / fs, k, r, plans = [];
      // a title's lines run full: a line ends short of the edge only to spare a lone last word, a line ending on "the",
      // or a term torn in two (a meta line, more often broken, is freer to stop short at its natural places)
      var sw = 12;
      var ls = function (k) { el.style.letterSpacing = k ? (base - 0.01 * k).toFixed(3) + 'em' : ls0; };
      // a plan is made at the normal spacing and a hair or two tighter; the fewest lines win, then the most natural breaks.
      // Each is checked once set; one that does not come out as measured (a fraction of a pixel) gives way to the next.
      // (a title's empty space is priced by its square, as a typesetter does: a little is nothing, a short line is dear; but a
      // word that fits stays up, and "A Study" is never left alone above the rest)
      var quad = el.matches(SEL + ', .edu-school, .bk-paper') && !!el.closest('#view-en');
      // an English title may also be set a hair smaller (97%) where that lets it break by its sense, or saves a line
      var fs0 = el.style.fontSize, sz = function (f) { el.style.fontSize = f === 1 ? fs0 : (fs * f) + 'px'; };
      var vars = quad ? (PHONE.matches && el.matches(LIST) ? [[0, 1, 0], [1, 1, 0.4], [2, 1, 1.2], [3, 1, 2.4]] : [[0, 1, 0], [1, 1, 0.3], [0, 0.97, 1.2], [1, 0.97, 1.6]]) : [];
      // (and on a phone a list title of three lines or more down to 93%, only where that saves a line: three lines of a few words
      // each read as broken where two full ones fit. Priced high, so a size as above wins wherever it takes as few lines)
      // (12.11: at the one smaller size a list title has, 92%, never a size between; a phone's list titles come in two sizes.
      // At its own size, a phone's list title may be set up to 0.03em tighter, where that brings a word up to fill the line:
      // "…Independence and Authority | Control of…", the owner's)
      if (quad && PHONE.matches && n0 >= 3 && el.matches(LIST) && !el.style.fontSize) vars.push([1, CAP, 40, 1], [2, CAP, 41, 1]);
      if (!quad) for (k = 0; k <= (maxK === undefined ? 2 : maxK); k++) vars.push([k, 1, 0.4 * k]);
      // (a title with a proper name in it, "National Election Commission", is also planned keeping the name whole, which may
      // take one line more; that plan is taken where the other would part the name)
      // (a venue line with a society's name may take a line more to keep it whole; a title only where every way in as many lines
      // ends one on a little word, "…Orders under the | Act…")
      // (on a phone a talk's venue line runs full instead, "11th Seminar, Korean Society of Public Contract Law | Speaker")
      var named = quad ? !el.matches('.edu-ttl') : !!el.closest('#view-en') && /Society of/.test(el.textContent) && !fillTalk(el);
      // (on a phone a venue line may be set a hair smaller, only where that keeps the society's name whole in no more lines)
      // (and a talk's venue line, only where that sets it in fewer lines: "…Contract Law · Speaker" on one line at 412)
      if (!quad && (named || fillTalk(el)) && PHONE.matches) vars.push([2, 0.97, 1.5, 1], [2, 0.94, 3, 1]);
      // (each setting's one-line length, so a plan knows how much tighter the tightest one sets it)
      var one = function () { var k0 = el.getAttribute('style') || '', rg = document.createRange(); el.style.width = 'max-content'; el.style.maxWidth = 'none'; el.style.flex = 'none';
        rg.selectNodeContents(el); var w = rg.getBoundingClientRect().width; el.setAttribute('style', k0); return w; };
      // (not the settings that only stand where they save a line)
      var wl = [], vi, v;
      for (vi = 0; vi < vars.length; vi++) { v = vars[vi]; ls(v[0]); sz(v[1]); wl.push(quad ? one() : 1); if (quad) yield; }
      var wmin = Math.min.apply(null, wl.filter(function (x, i) { return !vars[i][3]; }));
      for (vi = 0; vi < vars.length; vi++) {
        v = vars[vi];
        ls(v[0]); sz(v[1]);
        for (var kn = 0; kn < 2; kn++) {
          var keepNames = kn === 1;
          if (keepNames && !named) continue;
          r = plan(el, cs, sw, quad, keepNames, wl[vi] / wmin); if (r && r.l <= n0 + (keepNames ? 1 : 0) - (v[3] || 0)) { r.k = v[0]; r.f = v[1]; r.p += v[2]; r.keep = keepNames; r.v = vi; plans.push(r); }
          yield;
          ls(v[0]); sz(v[1]);  // (set again: the page may have been fitted elsewhere meanwhile, never this line)
        }
      }
      // (the name kept whole is worth a line more and a little less even setting, not a line left nearly empty)
      var norm = plans.filter(function (x) { return !x.keep; }).sort(function (a, b) { return a.l - b.l || a.p - b.p; });
      var kept = plans.filter(function (x) { return x.keep && norm[0] && x.bad < norm[0].bad; }).sort(function (a, b) { return a.l - b.l || a.p - b.p; });
      plans = kept.filter(function (x) { return quad ? x.p + 10 < norm[0].p : x.p - norm[0].p + 6 * (x.l - norm[0].l) < 14 * (norm[0].bad - x.bad); }).concat(norm);
      for (var q = 0; q < plans.length; q++) {
        ls(plans[q].k); sz(plans[q].f); if (apply(el, plans[q])) return;
        // (a plan that does not come out as measured, a line a fraction of a pixel too long, is made again at its setting
        // without the breaks that failed, once or twice, and takes its place among the rest)
        var x = plans[q]; v = vars[x.v]; if (!quad || x.keep || x.v === undefined || (x.tries || 0) >= 2) continue;
        var ban = (x.ban || []).concat(x.cuts.map(function (c) { return c.g; }));
        r = plan(el, cs, sw, quad, false, wl[x.v] / wmin, ban);
        if (r && r.l <= n0 - (v[3] || 0)) { r.k = v[0]; r.f = v[1]; r.p += v[2]; r.v = x.v; r.ban = ban; r.tries = (x.tries || 0) + 1;
          for (var q2 = q + 1; q2 < plans.length && (plans[q2].l < r.l || plans[q2].l === r.l && plans[q2].p <= r.p); q2++);
          plans.splice(q2, 0, r); }
      }
      ls(0); sz(1);
    }
    function apply(el, best) {
      var par = best.par, box = best.box, cuts = best.cuts, fin = best;
      var mine = [], moved = 0, inRow = box === par;
      cuts.forEach(function (c) {
        if (c.b && inRow && !c.b.nextSibling && !c.b.parentNode.nextSibling) {
          // in a row of items (authors · role · KCI …), a role label that would start a line of its own leaves the authors
          // and joins the row as an item, so what follows it (KCI Accredited) can share its line
          mine.push([c.b, null, 'mv', c.b.parentNode]); par.insertBefore(c.b, el.nextSibling); c.b.classList.add('mv'); moved++;
          return;
        }
        var br = document.createElement('br'); br.className = 'fb';
        if (c.b) { c.b.parentNode.insertBefore(br, c.b); c.b.classList.add('bol'); mine.push([br, c.b]); }
        else { var rest = c.n.splitText(c.i + 1); rest.parentNode.insertBefore(br, rest); mine.push([br, null]); }
      });
      if (inRow && cuts.length > moved) { el.classList.add('fb-row'); mine.push([el, null, 'row']); }  // (a broken item in a row takes the row's width)
      if (lines(el).length !== fin.l - moved) { mine.reverse().forEach(undo); return false; }
      made = made.concat(mine); dots(el); return true;
    }
    // An English title's lines run full, as text does: a word that fits on a line stays up on it ("…Interpretation on |",
    // "…Korea’s National |", "…Election Law for |"), never sent down to start the next one. A line ends short of the edge only
    // where it must: not on "the" or "a" ("…under the | Act"), nor inside "due to" or a quoted term (‘Supervision and Order’);
    // after a colon (the title's own two halves); or to spare one word alone on the last line.
    // (so on a phone, where a line holds a few words and one sent down leaves a gap; on a wider page a title keeps its
    // phrases whole and breaks before "for", "of", "on": "…Election Commission | for…")
    // (12.11, the owner: "…Liability Regimes in |", "…the Duties of Korea’s |": a preposition goes up with its line too, the lines
    // run full; only an article, "the", "a", still never ends a line on a wider page)
    var ART = /^(the|a|an)$/i, LW = ART;
    var little = function (w) { return !PHONE.matches && LW.test(w); };  // (12.10, the owner: on a phone "the" goes up with the line too, "…Conducted by the | National Election Commission")
    function tpen(c) {
      var pw = c.pw || '', nw = c.nw || '';
      if (c.b) return c.pen;
      if (little(pw) || /^(due|according)$/i.test(pw) && /^to$/i.test(nw)) return 30;  // (never "…under the |")
      if (c.q) return 0;  // (inside a quoted term, ‘Performance for | Illegal Cause’: free too, the lines run full; 12.11, the owner)
      if (c.nm) return 8;  // (inside "National Election Commission")
      if (/:$/.test(pw)) return -1;  // (after a colon: the title's own two halves)
      // (a line that would start on a preposition, "| of Korea’s…", where a hair tighter setting takes it up: up it goes; 12.11, the owner)
      if (!PHONE.matches && /^(of|for|to|on|in|at|by|with|from|under|into|within|between|regarding)$/i.test(nw)) return 0.35;
      if (/[’']s?$/.test(pw)) return PHONE.matches ? 2 : 0.3;  // ("Korea’s | National…"; on a wider page the line runs full, "…the Duties of Korea’s |", 12.11)
      return 0;
    }
    // a talk's venue line on an English phone page: its words run full, the meeting and the society on one line where they
    // fit, rather than the meeting alone above the society ("11th Seminar, |")
    function fillTalk(el) { return PHONE.matches && !!el.closest('#view-en [id$="talks"]'); }
    function plan(el, cs, sw, quad, keepNames, tol, ban) {
      var fill = !quad && fillTalk(el);
      // the room a line has: the element's own, or, for an item in a wrapping row, the row's
      var par = el.parentElement, pcs = getComputedStyle(par), box = /flex/.test(pcs.display) && !/column/.test(pcs.flexDirection) ? par : el, bcs = getComputedStyle(box);  // (a column of lines is no row)
      var W = box.clientWidth - parseFloat(bcs.paddingLeft) - parseFloat(bcs.paddingRight);
      var nodes = texts(el), full = '', cands = [], at = new Map();
      nodes.forEach(function (n) {
        var wrap = !/nowrap|pre/.test(getComputedStyle(n.parentElement).whiteSpace);
        for (var i = 0; i < n.data.length; i++) if (wrap && n.data[i] === ' ') cands.push({ n: n, i: i, g: full.length + i });
        at.set(n, full.length); full += n.data;
      });
      el.querySelectorAll('.badge').forEach(function (b) {
        if (!/·/.test(getComputedStyle(b, '::before').content)) return;
        var t = texts(b)[0]; if (t) cands.push({ b: b, n: t, i: 0, g: at.get(t) });
      });
      if (!cands.length) return;
      // (a learned society's name on an English venue line, "Korean Society of Air & Space Law and Policy", is one name)
      var soc = [], sre = /Korean Society of (?:(?:[A-Z][\w]*|of|and|&)(?: |$))+/g, sm; if (el.closest('#view-en')) while ((sm = sre.exec(full))) soc.push([sm.index, sm.index + sm[0].trimEnd().length]);
      if (quad) { var qs = [], qre = /‘[^‘’]+’/g, qm; while ((qm = qre.exec(full))) qs.push([qm.index, qm.index + qm[0].length]);
        cands.forEach(function (c) { c.q = !c.b && qs.some(function (s) { return c.g > s[0] && c.g < s[1]; }); }); }  // (inside a quoted term)
      cands.sort(function (a, b) { return a.g - b.g || (a.b ? 1 : -1); });
      // one long line, to measure where each place falls
      var keep = el.getAttribute('style') || '';
      el.style.width = 'max-content'; el.style.maxWidth = 'none'; el.style.flex = 'none';
      var X0 = Infinity, X1 = -Infinity;
      // (measured a word at a time: a word's box on one line runs from its first letter's left to its last letter's right)
      nodes.forEach(function (n) { for (var re = /\S+/g, m, rs, i; (m = re.exec(n.data));) {
        rng.setStart(n, m.index); rng.setEnd(n, m.index + m[0].length); rs = rng.getClientRects();
        for (i = 0; i < rs.length; i++) { X0 = Math.min(X0, rs[i].left); X1 = Math.max(X1, rs[i].right); } } });
      el.querySelectorAll('.badge, .h-n').forEach(function (x) { X1 = Math.max(X1, x.getBoundingClientRect().right); });
      X1 = Math.max(X1, el.getBoundingClientRect().right - parseFloat(cs.paddingRight));  // (with any separator drawn after it)
      cands.forEach(function (c) {
        if (c.b) { c.xs = c.b.getBoundingClientRect().left; var r = charRect(c.n, 0); c.xe = r ? r.left : c.xs; }
        else { var q = charRect(c.n, c.i); c.xs = q ? q.left : 0; c.xe = q ? q.right : 0; }
        var pw = (full.slice(0, c.g).match(/(\S+)\s*$/) || ['', ''])[1], nw = (full.slice(c.b ? c.g : c.g + 1).match(/^\s*(\S+)/) || ['', ''])[1];
        var prevEl = c.i === 0 && !c.b ? c.n.previousSibling : null; c.pw = pw; c.nw = nw;
        c.nm = !c.b && (!!c.n.parentElement.closest('.nm') || soc.some(function (s) { return c.g > s[0] && c.g < s[1]; }));  // (a break inside a proper name)
        // lines run full (the slack term, weighted by sw, prices a short line); a line stops short only at a structural place
        // (before a role label, after the journal's name, before a parenthesis: these earn a bonus) or to spare a split that
        // reads wrong ("Vol. | 41", "…of |", "정치적 | 중립성", one word alone on the last line)
        c.pen = c.b ? -1.5
          : NUM.test(pw) || /^\d/.test(nw) && /^(Vol|No|pp)\.?$/.test(pw) ? 9
          : prevEl && prevEl.nodeType === 1 && prevEl.classList.contains('jr') ? -4
          : /^(No|pp)\.$|^제\d/.test(nw) && /\d[권호집]?,?$/.test(pw) ? 3
          : /^\(/.test(nw) ? -5
          : /,$/.test(pw) && !fill && soc.some(function (s) { return s[0] === c.g + 1; }) ? -14  // ("70th Conference, | Korean Society of …": the meeting, then the society with the role after it, each a line of its own)
          : /,$/.test(pw) && !fill && /^([A-Z]|\d+(st|nd|rd|th)$)/.test(nw) && el.closest('#view-en') ? -6  // (a body's name starts its line whole after a comma)
          : /[,;:)]$/.test(pw) ? 0.3
          : /·$/.test(pw) || prevEl && prevEl.nodeType === 1 && prevEl.querySelector && prevEl.querySelector('.dot') ? 0
          : /^(of|the|a|an|for|to|on|in|at|by|with|from|under|into)$/i.test(pw) && (!fill || /^(the|a|an)$/i.test(nw)) ? 6  // (a talk's venue line runs full, "…Counsel Office of the | National Assembly", but never parts "of | the")
          : FN.test(pw) ? 0.8
          : /(에|을|를|로)$/.test(pw) && /^(관한|대한|따른|관하여|대하여|의한|위한|통한|중심으로)/.test(nw) ? 3  // ("…에 | 관한" splits one phrase)
          : /[가-힣]적$/.test(pw) && /^[가-힣]/.test(nw) ? 3  // ("정치적 | 중립성": a modifier stays with its noun)
          : /[가-힣](의|와|과|및|에서|으로|로|를|을|는|은|에|이|가)$/.test(pw) ? 0.2
          : /^\d/.test(pw) && /^[a-z가-힣]/.test(nw) ? 6
          : 0.5;
      });
      el.setAttribute('style', keep);
      // the fewest lines first, then the least awkward breaks
      var m = cands.length, best = [{ l: 0, p: 0, j: -1, bad: 0 }];
      // (a title on a phone is planned with a pixel to spare above its last line, so a line that only just fits as measured,
      // and then does not as set, is not chosen over one that surely fits)
      var edge = quad && PHONE.matches ? -1 : 0.5;
      var start = function (j) { return j === 0 ? X0 : cands[j - 1].xe; }, end = function (k) { return k === m + 1 ? X1 : cands[k - 1].xs; };
      for (var kk = 1; kk <= m + 1; kk++) {
        var b = null; if (ban && kk <= m && ban.indexOf(cands[kk - 1].g) >= 0) { best[kk] = null; continue; }
        for (var j = 0; j < kk; j++) {
          if (!best[j]) continue;
          var wdt = end(kk) - start(j); if (wdt > W + (kk <= m ? edge : 0.5)) continue;
          var p = best[j].p;
          if (kk <= m) {
            var sl = (W - wdt) / W;
            p += (quad ? tpen(cands[kk - 1]) + 40 * sl * sl : cands[kk - 1].pen + sl * sw);
            // (a title's line that leaves room for the word after it, with what must go along with it ("the Act", a quoted
            // term), sends that word down: dear, save after a colon or to spare a lone last word. Room set a hair smaller (97%)
            // counts: the title is then set so, "…Error in Korea’s Military |")
            if (quad && PHONE.matches && !cands[kk - 1].b && !/:$/.test(cands[kk - 1].pw)) {
              var u = kk; while (u < m && tpen(cands[u]) >= 14) u++;
              if (end(u + 1) - start(j) <= W * tol + edge) p += 20;
            }
            var inner = 0; for (var q0 = j; q0 < kk - 1; q0++) if (!cands[q0].b) inner++;
            if (!inner && (j === 0 || !cands[j - 1].b) && !/\S\u00a0+\S/.test(full.slice(j ? cands[j - 1].g + 1 : 0, cands[kk - 1].g).trim())) p += 2;  // a line above the last holding one word alone ("Planning | and Legal…") reads as a stumble
          }
          else if (j > 0 && !cands[j - 1].b) {  // the last line: one word (or one unbreakable piece) alone is the worst
            var words = 1; for (var q = j; q < m; q++) if (!cands[q].b) words++;
            // (a date held together by a no-break space, "Aug 2026", is two words, not one alone)
            // (nor is a "―부제―" subtitle, which starts its own line by right)
            // (never, while any other way fits: in a title, dearer than a name parted and a word sent down together)
            if (words === 1) {
              var tail = full.slice(cands[j - 1].g + 1).trim();
              // A non-wrapping multiword ending is one candidate, but not a lone word.
              var group = el.lastElementChild;
              if (!/\S\u00a0+\S|^―/.test(tail) && !(group && group.classList.contains('title-tail') && group.textContent === tail)) p += quad ? 60 : 30;
            }
            // (a title set over one line more to keep a name whole does not leave two words hanging below it: "| with Japan")
            var lw = (X1 - start(j)) / W; if (keepNames && lw < 0.3) p += 16 * (0.3 - lw) / 0.3;
          }
          // (a flaw: in a title, a line ending on a little word, "…under the |"; on a venue line, a society's name parted)
          var l = best[j].l + 1, bad = best[j].bad + (kk <= m && (quad ? !cands[kk - 1].b && little(cands[kk - 1].pw) : cands[kk - 1].nm) ? 1 : 0);
          // (fewest lines first, then the least awkward breaks; where names are kept whole, the fewest names parted comes first)
          if (!b || (keepNames && bad !== b.bad ? bad < b.bad : l < b.l || l === b.l && p < b.p - 1e-6)) b = { l: l, p: p, j: j, bad: bad };
        }
        best[kk] = b;
      }
      var fin = best[m + 1]; if (!fin) return null;
      var cuts = []; for (var c2 = fin.j; c2 > 0; c2 = best[c2].j) cuts.push(cands[c2 - 1]);
      return { l: fin.l, p: fin.p, cuts: cuts, par: par, box: box, bad: fin.bad };
    }
    // a separator dot never ends a line: where what follows it has gone down, the dot is made clear (it keeps its width)
    function dots(el) {
      el.querySelectorAll('.dot').forEach(function (d) {
        var a = d.getBoundingClientRect(), tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), n, nx = null, i;
        tw.currentNode = d.lastChild || d;
        while (!nx && (n = tw.nextNode())) for (i = 0; i < n.data.length; i++) if (n.data[i].trim()) { nx = charRect(n, i); break; }
        d.classList.toggle('eol', !!(nx && nx.top > a.top + 4));
      });
    }
    // On a phone, a journal's line (its name, volume and pages) that a size a little smaller sets on one line is set so, as a
    // list title is: a hair tighter, down to 86% ("Korean Lawyers Association Journal No. 773 · pp. 272–293" on one line at
    // 384). One that will not fit even so is broken at its natural places, at its own size.
    function fitJv(el) {
      el.style.letterSpacing = ''; el.style.fontSize = '';
      if (!PHONE.matches || !el.offsetParent || lines(el).length < 2) return;
      var cs = getComputedStyle(el), fs = parseFloat(cs.fontSize), base = (parseFloat(cs.letterSpacing) || 0) / fs, s, a;
      var lo = floor(el, fs, el.closest('#view-en') ? 0.8125 : 0.875);
      el.style.letterSpacing = (base - 0.01).toFixed(3) + 'em';
      // (its one-line length measured as an item of its own, out of the row: a row item set nowrap measures short)
      var k0 = el.getAttribute('style') || '', rg = document.createRange();
      el.style.width = 'max-content'; el.style.maxWidth = 'none'; el.style.flex = 'none';
      rg.selectNodeContents(el); var w = rg.getBoundingClientRect().width; el.setAttribute('style', k0);
      for (s = Math.floor(room(el.parentElement) / w * 1000) / 1000, a = 0; a < 5 && s >= lo; a++, s -= 0.005) {
        el.style.fontSize = (fs * Math.min(s, 1)).toFixed(2) + 'px';
        if (lines(el).length === 1) return;
      }
      el.style.letterSpacing = ''; el.style.fontSize = '';
    }
    // A byline on as few lines as its parts take. Where a journal's line has had to break (on a phone, a name too long to
    // share its line with the volume and pages), the owner's part and KCI's grade follow the volume and pages on its second
    // line; and where the two parts sit a hair too long to share one line (a wide screen), they share it. Each a hair tighter
    // where it must (0.01em), and smaller only as far as a journal's line is set to keep its own (on a wide screen, 3% at
    // most): "The Korean Journal of Air & Space Law and Policy | Vol. 41, No. 1 · pp. 129–149 · Corresponding author · KCI
    // Accredited", two lines, not three
    var joined = [];
    function unjoin(box) {
      joined = joined.filter(function (j) { if (!box.contains(j)) return true;
        j.classList.remove('run'); j.style.letterSpacing = ''; j.style.fontSize = ''; return false; });
    }
    function joinBy(by) {
      var jv = by.querySelector(':scope > .jv'), ab = by.querySelector(':scope > .ab');
      if (!jv || !ab || !by.offsetParent) return;
      function on() {  // (the owner's part on the journal's last line)
        var r = jv.getClientRects(), a = ab.getClientRects()[0], z = r[r.length - 1];
        return !!(a && z && a.top + a.height / 2 < z.bottom);
      }
      if (PHONE.matches ? !jv.classList.contains('fb-row') : on() || lines(jv).length !== 1) return;
      var parts = [by, jv].concat([].slice.call(by.querySelectorAll('.badge'))), fs = parseFloat(getComputedStyle(by).fontSize);
      var base = parts.map(function (p) { var c = getComputedStyle(p); return [parseFloat(c.fontSize), (parseFloat(c.letterSpacing) || 0) / parseFloat(c.fontSize)]; });
      var lo = PHONE.matches ? floor(by, fs, by.closest('#view-en') ? 0.8125 : 0.875) : 0.97, s, a, z, w;
      function set(k, t) { parts.forEach(function (p, i) { p.style.letterSpacing = (base[i][1] + t).toFixed(3) + 'em'; p.style.fontSize = (base[i][0] * k).toFixed(2) + 'px'; }); }
      if (PHONE.matches) by.classList.add('run');
      joined.push(by); [].push.apply(joined, parts.slice(1));
      set(1, 0); if (on()) return;
      set(1, -0.01); if (on()) return;
      // (on a phone, where the second line would have to be set smaller, the journal's line breaks before its pages instead,
      // its size kept: "… Law and Policy Vol. 41, No. 1 | pp. 129–149 · Corresponding author · KCI Accredited")
      var b = PHONE.matches && jv.querySelector('br.fb'), pgs = jv.querySelector(':scope > .pg');
      if (b && pgs && b.nextSibling !== pgs) {
        var bp = b.parentNode, at = b.nextSibling, mm = made.filter(function (m) { return m[0] === b; })[0], ob = mm && mm[1];
        if (ob) ob.classList.remove('bol'); jv.insertBefore(b, pgs);
        set(1, 0); if (lines(jv).length === 2 && on()) return;
        set(1, -0.01); if (lines(jv).length === 2 && on()) return;
        bp.insertBefore(b, at); if (ob) ob.classList.add('bol'); set(1, -0.01);
      }
      z = jv.getClientRects(); z = z[z.length - 1];
      w = (PHONE.matches ? z.width : jv.getBoundingClientRect().width) + ab.getBoundingClientRect().width;
      for (s = Math.floor(room(by) / w * 1000) / 1000, a = 0; a < 5 && s >= lo; a++, s -= 0.005) {
        set(Math.min(s, 1), -0.01); if (on()) return;
      }
      unjoin(by);
    }
    // (12.11, the owner: a title, a school's name, a venue line of two lines or more is set justified, its last line flush left:
    // once every break is made, each line above the last has its word spaces opened just enough to reach the right edge. A
    // line that would open them wide, more than 0.2em a space, a gap the eye sees, keeps its ragged edge instead)
    var JUST = SEL + ', .sub-line, #view-en .edu-school', JW = 0.2;
    function unjust(box) {
      box.querySelectorAll('span.jw').forEach(function (s) { var par = s.parentNode; par.replaceChild(document.createTextNode(s.textContent), s); par.normalize(); });
    }
    // Distribute small amounts over both letters and spaces. A very short
    // line (e.g. a separate subtitle follows) shouldn't have holes punched in it.
    function justifyTitle(el, rows, edge, fs) {
      var old, runs = [], en = !!el.closest('#view-en');
      var scale = el.getBoundingClientRect().width / (parseFloat(getComputedStyle(el).width) || 1);
      for (var i = 0; i < rows.length - 1; i++) {
        var row = rows[i], slack = (edge - row[row.length - 1].z.right - 0.65) / scale;
        if (slack < 0.5) continue;
        var gaps = 0, chars = 0;
        row.forEach(function (w, j) { chars += w.len; if (j && w.sp) gaps++; });
        var trackMax = fs * (en ? 0.044 : 0.07), gapMax = fs * 0.34;
        if (slack > chars * trackMax + gaps * gapMax) continue;
        var track = Math.min(trackMax, Math.max(slack / (chars + gaps * 6), (slack - gaps * gapMax) / chars));
        var gap = gaps ? (slack - chars * track) / gaps : 0;
        row.forEach(function (w, j) {
          var start = w.i - (j && w.sp ? 1 : 0), run = runs[runs.length - 1];
          if (!run || run.node !== w.n || run.line !== i) {
            var cs = getComputedStyle(w.n.parentElement);
            run = { node: w.n, line: i, start: start, tracking: (parseFloat(cs.letterSpacing) || 0) + track, spacing: (parseFloat(cs.wordSpacing) || 0) + gap - track };
            runs.push(run);
          }
          run.end = w.i + w.len;
        });
      }
      if (!runs.length) return;
      old = lines(el).join('\n');
      runs.reverse().forEach(function (r) {
        var node = r.node;
        if (r.end < node.length) node.splitText(r.end);
        if (r.start) node = node.splitText(r.start);
        var span = document.createElement('span'); span.className = 'jw';
        span.style.letterSpacing = r.tracking.toFixed(3) + 'px';
        span.style.wordSpacing = r.spacing.toFixed(3) + 'px';
        node.parentNode.insertBefore(span, node); span.appendChild(node);
      });
      if (lines(el).join('\n') !== old || el.scrollWidth > el.clientWidth + 1) unjust(el);
    }
    function just(el) {
      if (!el.offsetParent || !/^(block|list-item|flow-root)$/.test(getComputedStyle(el).display)) return;
      var cs = getComputedStyle(el); if (cs.textAlign !== 'start' && cs.textAlign !== 'left') return;
      var er = el.getBoundingClientRect(), edge = er.right - parseFloat(cs.paddingRight) - parseFloat(cs.borderRightWidth), fs = parseFloat(cs.fontSize);
      // every word with its place, and the space before it (where it is a space of the same text: a word just after a tag has none)
      var ws = [], tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), n, m, re = /\S+/g, rg = document.createRange();
      while ((n = tw.nextNode())) { if (n.parentElement.closest('.vh')) continue;
        for (re.lastIndex = 0; (m = re.exec(n.data));) {
          rg.setStart(n, m.index); rg.setEnd(n, m.index + m[0].length);
          var rs = [].filter.call(rg.getClientRects(), function (q) { return q.width; }); if (!rs.length) continue;
          ws.push({ n: n, i: m.index, len: m[0].length, sp: m.index > 0 && /[ \u00a0]/.test(n.data[m.index - 1]), a: rs[0], z: rs[rs.length - 1] });
        } }
      var ls = [];
      ws.forEach(function (w) { var l = ls[ls.length - 1], p = l && l[l.length - 1];
        if (l && w.a.top < p.z.top + p.z.height / 2 && Math.abs(w.a.top - p.z.top) < p.z.height / 2) l.push(w); else ls.push([w]); });
      if (ls.length < 2) return;
      if (el.matches('.pubs .ttl')) { justifyTitle(el, ls, edge, fs); return; }
      var todo = [];
      for (var i = 0; i < ls.length - 1; i++) {
        var l = ls[i], gaps = l.slice(1).filter(function (w) { return w.sp; }); if (!gaps.length) continue;
        var slack = edge - l[l.length - 1].z.right - 0.5; if (slack <= 0.5) continue;
        var per = slack / gaps.length; if (per > JW * fs) continue;
        gaps.forEach(function (w) { todo.push([w, per]); });
      }
      if (!todo.length) return;
      // (each space wrapped where it stands, from the last back, so the places of those before it do not move)
      todo.sort(function (a, b) { return a[0].n === b[0].n ? b[0].i - a[0].i : (a[0].n.compareDocumentPosition(b[0].n) & 4 ? 1 : -1); });
      var n0 = ls.length;
      todo.forEach(function (t) {
        var w = t[0], sp = w.n.splitText(w.i - 1); sp.splitText(1);
        var s = document.createElement('span'); s.className = 'jw'; s.style.wordSpacing = t[1].toFixed(2) + 'px';
        sp.parentNode.insertBefore(s, sp); s.appendChild(sp);
      });
      if (lines(el).length !== n0) unjust(el);  // (a line that would not keep its words, a fraction of a pixel over: left as it was)
    }
    // Keep the line planner's exact words, including its deliberate breaks.
    // Restore the list's type size first. Use modest tracking and only as much
    // horizontal compression as needed for a previously reduced title.
    function matchType(t) {
      var sub = t.querySelector('.sub');
      if (!t.offsetParent || (!t.style.fontSize && !(sub && PHONE.matches))) return;
      var old = lines(t).join('\n'), saved = t.style.cssText, ss = sub && sub.style.cssText;
      var fs = parseFloat(getComputedStyle(t).fontSize);
      t.style.fontSize = '';
      var normal = parseFloat(getComputedStyle(t).fontSize);
      var ratio = fs / normal;
      if (sub && PHONE.matches) {
        var subRatio = parseFloat(sub.style.fontSize) / normal;
        sub.style.fontSize = '0.9em';
        if (subRatio < 0.89) {
          sub.style.letterSpacing = '-0.06em';
          sub.style.width = '109%'; sub.style.transform = 'scaleX(0.91743)';
        }
      }
      function ok() { return lines(t).join('\n') === old && t.scrollWidth <= t.clientWidth + 1; }
      if (ratio < 0.999) {
        var en = !!t.closest('#view-en');
        var base = parseFloat(getComputedStyle(t).letterSpacing) / normal || 0;
        t.style.letterSpacing = Math.max(en ? -0.042 : -0.055, base - 0.015) + 'em';
        if (!ok()) {
          t.style.width = (100 / ratio).toFixed(3) + '%';
          t.style.transform = 'scaleX(' + ratio.toFixed(5) + ')';
        }
      }
      if (lines(t).join('\n') !== old) { t.style.cssText = saved; if (sub) sub.style.cssText = ss; }
    }
    // (what is fitted in a part: in it, or the part itself)
    function all(box, sel) { var r = [].slice.call(box.querySelectorAll(sel)); if (box.matches(sel)) r.unshift(box); return r; }
    // one part of the page (a section's heading, a row of a list) fitted, as a list of steps taken a few at a time (see
    // `fitq` at the top): each kind of fitting in its turn, over the part's lines of that kind, in the page's order
    function run(box) {
      var phases = [
        function () {
          all(box, '.pubs .ttl, .pubs .ttl .sub').forEach(function (t) { t.style.width = ''; t.style.transform = ''; });
          unjust(box);  // (first of all: the spaces back in their own text, so every place the breaks below remember is whole again)
          unbreak(box); unglue(box); unjoin(box);  // (breaks first: a text node split for a break is whole again before its glued space is undone)
          // (and a venue line, a school's name start from their own size and spacing, as a title does: what an earlier fitting
          // set them at is not what this one builds on, so a part fitted again comes out as the first time)
          all(box, META + ', #view-en .edu-school').forEach(function (m) { m.style.letterSpacing = ''; m.style.fontSize = ''; });
        },
        function () { return all(box, SEL).map(function (el) { return function () { fit(el); }; }); },
        function () { return all(box, '.by > .jv').map(function (el) { return function () { fitJv(el); }; }); },
        // a title's lines run full, as text does; only where its last line would hold one word alone are its breaks chosen
        // (the fewest words moved down, at the most natural place)
        function () { return all(box, SEL + ', #view-en .edu-school').map(function (t) { return function () {
          if (!t.offsetParent) return; var en = !!t.closest('#view-en'), ls = lines(t);
          if (lonely(ls) || en && ls.length > 1) return brkSteps(t, en ? 1 : 2); }; }); },
        function () { return all(box, META).map(function (m) { return function () { return brkSteps(m, undefined, !!m.style.fontSize); }; }); },  // (not forEach(brk): its index would land in maxK)
        function () { return all(box, '.by').map(function (b) { return function () { joinBy(b); }; }); },
        function () { return all(box, '.by, .by > .ab').map(function (b) { return function () { seps(b); }; }); },
        function () { return all(box, JUST).map(function (el) { return function () { if (el.matches('.pubs .ttl')) matchType(el); just(el); }; }); }
      ];
      var pi = 0, steps = [], cur = null;  // (cur: a line's breaks being chosen, brkSteps, between two of its measurings)
      return function (over) {
        for (;;) {
          if (cur) { if (cur.next().done) cur = null; else if (over()) return false; else continue; }
          while (!steps.length) { if (pi >= phases.length) return true; steps = phases[pi++]() || []; }
          var r = steps.shift()();
          if (r && typeof r.next === 'function') { cur = r; continue; }
          if (over() && (steps.length || pi < phases.length)) return false;
        }
      };
    }
    var boxes = [].slice.call(document.querySelectorAll('.stack'));
    if (!boxes.length) return;
    // (each section's heading and each row of its list a part of its own)
    function parts(box) {
      var out = [];
      [].forEach.call(box.children, function (card) {
        [].forEach.call(card.children, function (k) { if (/^(UL|OL)$/.test(k.tagName)) [].push.apply(out, k.children); else out.push(k); });
      });
      return out;
    }
    // (the width a box has for its lines, as a ResizeObserver reports it; none while its language is hidden)
    function room0(box) {
      if (!box.offsetParent) return 0;
      var cs = getComputedStyle(box), w = parseFloat(cs.width) || 0;
      if (cs.boxSizing === 'border-box') w -= (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0) + (parseFloat(cs.borderLeftWidth) || 0) + (parseFloat(cs.borderRightWidth) || 0);
      return Math.round(w);
    }
    boxes.forEach(function (b) { fitq.group(b, room0, parts, run); });
    if (window.ResizeObserver) { var ro = new ResizeObserver(function () { fitq.resized(); }); boxes.forEach(function (b) { ro.observe(b); }); }
    else window.addEventListener('resize', function () { fitq.resized(); });
  })();
  // the foot's Contact: a first tap shows the address in its place, the capsule widening to it; a tap on the address then
  // writes to it (the link's own address, so nothing is lost without the script)
  (function () {
    var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
    [].forEach.call(document.querySelectorAll('.mail-foot'), function (a) {
      var t = a.querySelector('.mf-t'); if (!t) return;
      a.addEventListener('click', function (ev) {
        if (a.classList.contains('shown')) return;
        ev.preventDefault();
        var w0 = a.getBoundingClientRect().width;
        t.textContent = decodeURIComponent(a.getAttribute('href').replace(/^mailto:/, ''));
        a.classList.add('shown');
        if (still && still.matches) return;
        var w1 = a.getBoundingClientRect().width;
        a.style.width = w0 + 'px'; void a.offsetWidth;
        a.style.transition = 'width .32s cubic-bezier(.2, .7, .2, 1)'; a.style.width = w1 + 'px';
        setTimeout(function () { a.style.width = ''; a.style.transition = ''; }, 380);
      });
    });
  })();

  // The sharp hero (12.11): on a sharp wide screen the 2000 px cut paints first, and the 3200 px one is fetched behind it,
  // after the page has loaded, then swapped in (the same photo, so the swap only sharpens it). The AVIF where the browser
  // reads it, the JPEG otherwise.
  (function sharpenHero() {
    var observer, started = false, near = false, net = navigator.connection;
    function limited() { return net && (net.saveData || /2g/.test(net.effectiveType || '')); }
    if (limited()) return;
    var wide = window.matchMedia && matchMedia('(min-width: 761px) and (min-resolution: 1.5dppx), (min-width: 761px) and (-webkit-min-device-pixel-ratio: 1.5)');
    function get(src, cls, next) {
      var im = new Image();
      im.fetchPriority = 'low'; im.decoding = 'async';
      im.onload = function () { (im.decode ? im.decode() : Promise.resolve()).catch(function () {}).then(function () { root.classList.add(cls); }); };
      im.onerror = next || null;
      im.src = src;
    }
    function go() {
      if (started || !near || document.hidden || limited() || (wide && !wide.matches)) return;
      // The 2000 x 1334 background already covers most portrait tablets.
      var w = window.innerWidth, h = w < 1024 ? 400 : 520;
      if (w && window.devicePixelRatio) {
        document.querySelectorAll('.hero-bg').forEach(function (el) { h = Math.max(h, el.offsetHeight); });
        if (Math.max(w, h * 1.5) * window.devicePixelRatio <= 2000) return;
      }
      var cs = getComputedStyle(root), j = cs.getPropertyValue('--hero-x').trim().replace(/^["']|["']$/g, ''),
        a = cs.getPropertyValue('--hero-xa').trim().replace(/^["']|["']$/g, '');
      if (!j) return;
      started = true;
      if (observer) observer.disconnect();
      document.removeEventListener('visibilitychange', go);
      if (window.removeEventListener) window.removeEventListener('resize', go);
      if (wide && wide.removeEventListener) wide.removeEventListener('change', go);
      if (a && window.CSS && CSS.supports && CSS.supports('background-image', 'image-set(url("a.avif") type("image/avif"))')) {
        get(a, 'hero-xa', function () { if (!limited()) get(j, 'hero-x'); });
      } else get(j, 'hero-x');
    }
    function watch() {
      document.addEventListener('visibilitychange', go);
      if (window.addEventListener) window.addEventListener('resize', go, { passive: true });
      if (wide && wide.addEventListener) wide.addEventListener('change', go);
      if (!window.IntersectionObserver) { near = true; go(); return; }
      var visible = new Set();
      observer = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting && entry.boundingClientRect.width) visible.add(entry.target);
          else visible.delete(entry.target);
        });
        near = visible.size > 0; go();
      }, { rootMargin: '120px 0px' });
      document.querySelectorAll('.hero').forEach(function (el) { observer.observe(el); });
    }
    if (document.readyState === 'complete') setTimeout(watch, 0); else addEventListener('load', watch, { once: true });
  })();
})();


// The English letter, set like a book page: each paragraph's breaks chosen over the whole paragraph (least total
// unevenness, fewest lines, never one word alone at the end), not line by line as the browser does. Each line is then
// filled exactly to the measure by its own word spacing (on a phone, whose short lines would otherwise open holes, a
// little of each line's slack is taken up by its letters as well). Run again when the column's width changes or the fonts land.
(function () {
  var box = document.querySelector('#en-welcome .welcome'); if (!box || !window.getComputedStyle) return;
  var ps = [].slice.call(box.querySelectorAll('p')); if (!ps.length) return;
  ps.forEach(function (p) { p.setAttribute('data-src', p.textContent); });
  var lastW = -1, PH = matchMedia('(max-width: 520.98px)');
  function plain(p) { var s = p.getAttribute('data-src'); if (p.textContent !== s || p.children.length) p.textContent = s; return s; }
  function set(p) {
    var src = plain(p), cs = getComputedStyle(p), W = p.clientWidth, fs = parseFloat(cs.fontSize), rag = PH.matches;
    if (!W || !fs) return;
    // (widths measured in the page's own type: a span per word, laid out as the paragraph lays them out)
    var words = src.split(' '), n = words.length;
    p.textContent = ''; p.style.textAlign = 'left'; p.style.whiteSpace = 'nowrap';
    var ms = words.map(function (w, i) { var s = document.createElement('span'); s.textContent = w.replace(/­/g, ''); if (i) p.appendChild(document.createTextNode(' ')); p.appendChild(s); return s; });
    var ww = ms.map(function (s) { return s.getBoundingClientRect().width; });
    var sp = n > 1 ? ms[1].getBoundingClientRect().left - ms[0].getBoundingClientRect().right : fs * 0.25;
    p.style.textAlign = ''; p.style.whiteSpace = '';
    var cc = [0]; words.forEach(function (w, k) { cc.push(cc[k] + w.replace(/\u00ad/g, '').length + 1); });
    var LS = rag ? 0.022 : 0;                     // phone: a little of the slack taken up by the letters, not the spaces
    function ch(j, i) { return cc[i] - cc[j] - 1; }
    var maxShrink = 0.05 * fs, best = [0], from = [0];
    for (var i = 1; i <= n; i++) {
      best[i] = Infinity;
      for (var j = i - 1, len = -sp; j >= 0; j--) {
        len += ww[j] + sp;
        var gaps = i - j - 1, slack = W - 1 - len;
        if (slack < -gaps * maxShrink) break;
        var c;
        if (i === n) c = gaps === 0 ? 1e4 : (slack > W * 0.75 ? 50 : 0);   // last line: ragged, but not one word alone
        else if (gaps === 0) c = 1e4;
        else if (slack < 0) c = Math.pow(slack / gaps / fs * 40, 2);
        else { var e = (slack - Math.min(slack, ch(j, i) * LS * fs)) / gaps / fs; c = Math.pow(e * 10, 3) / 5; }
        c += 30;                                                            // each line costs something: fewer lines win
        if (best[j] + c < best[i]) { best[i] = best[j] + c; from[i] = j; }
      }
    }
    if (!isFinite(best[n])) return;
    var cuts = []; for (var k = n; k > 0; k = from[k]) cuts.unshift([from[k], k]);
    p.textContent = '';
    cuts.forEach(function (c, idx) {
      var s = document.createElement('span'); s.className = 'wl';
      s.textContent = words.slice(c[0], c[1]).join(' ');
      if (idx) p.appendChild(document.createTextNode(' '));
      p.appendChild(s);
    });
    var spans = p.querySelectorAll('.wl'), rg = document.createRange();
    for (var m = 0; m < spans.length; m++) {
      var t = spans[m], g = (t.textContent.match(/[ \u00a0]/g) || []).length; if (!g) continue;  // (word spacing widens the tie in "Jibong Lim" too)
      rg.selectNodeContents(t);
      var nat = rg.getBoundingClientRect().width;
      if (m === spans.length - 1) { if (nat > W) t.style.wordSpacing = ((W - nat) / g).toFixed(3) + 'px'; continue; }
      if (LS && nat < W) {
        var chars = t.textContent.length, ls = Math.min((W - nat) / chars, LS * fs);
        t.style.letterSpacing = ls.toFixed(3) + 'px'; nat = rg.getBoundingClientRect().width;
      }
      t.style.wordSpacing = ((W - nat) / g).toFixed(3) + 'px';
    }
    box.classList.add('set');
  }
  function run() {
    var W = box.clientWidth; if (W === lastW) return; lastW = W;
    if (matchMedia('print').matches) return;
    ps.forEach(set);
  }
  run();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { lastW = -1; run(); });
  var tm; addEventListener('resize', function () { clearTimeout(tm); tm = setTimeout(run, 120); });
  addEventListener('beforeprint', function () { ps.forEach(plain); box.classList.remove('set'); lastW = -1; });
  addEventListener('afterprint', run);
})();
