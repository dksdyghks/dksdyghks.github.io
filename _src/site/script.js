(function () {
  var root = document.documentElement;
  var views = { ko: document.getElementById('view-ko'), en: document.getElementById('view-en') };
  var buttons = document.querySelectorAll('.lang-btn');
  var onSite = /(^|\.)0128\.kr$|github\.io$/.test(location.hostname);
  var calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Language: ?lang= in the link, then a section link (#en-…), then the visitor's last choice, then the browser language.
  function initialLang() {
    try {
      var q = new URLSearchParams(location.search).get('lang');
      if (q === 'ko' || q === 'en') return q;
    } catch (e) {}
    if (/^#en-/.test(location.hash)) return 'en';
    if (location.hash && location.hash.length > 1) return 'ko';
    try {
      var saved = localStorage.getItem('lang');
      if (saved === 'ko' || saved === 'en') return saved;
    } catch (e) {}
    var langs = (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || 'ko']).join(',').toLowerCase();
    return /(^|,)ko/.test(langs) ? 'ko' : 'en';
  }

  function setLang(lang, save) {
    Object.keys(views).forEach(function (k) { views[k].hidden = k !== lang; });
    root.lang = lang;
    if (views[lang].dataset.title) document.title = views[lang].dataset.title;
    if (save) {
      try { localStorage.setItem('lang', lang); } catch (e) {}
      if (onSite && window.history && history.replaceState) {
        try {
          var url = new URL(location.href);
          if (lang === 'en') url.searchParams.set('lang', 'en'); else url.searchParams.delete('lang');
          url.hash = '';
          history.replaceState(null, '', url.toString());
        } catch (e) {}
      }
    }
  }

  // Cards rise in gently the first time they come into view.
  var io = null;
  // (desktop only: on phones content should simply be there as you swipe)
  // (and only with a mouse or trackpad: on iPads, Safari can leave a card's edge behind as a line after the rise)
  if (!calm && 'IntersectionObserver' in window && window.matchMedia && matchMedia('(min-width: 1024px) and (hover: hover) and (pointer: fine)').matches) {
    root.classList.add('reveal');
    io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } });
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0.04 });
    document.querySelectorAll('.card').forEach(function (c) { io.observe(c); });
  }
  function showNow(el) {
    var card = el && el.closest && el.closest('.card');
    if (io && card && !card.classList.contains('in')) { card.classList.add('in', 'now'); io.unobserve(card); }
  }
  function revealInView(view) {
    if (!io) return;
    view.querySelectorAll('.card:not(.in)').forEach(function (c) {
      if (c.getBoundingClientRect().top < window.innerHeight) { c.classList.add('in'); io.unobserve(c); }
    });
  }

  // Contents: highlight the section in view. A clicked link stays highlighted until the scroll settles.
  var spies = Object.keys(views).map(function (k) {
    var view = views[k];
    var bar = view.querySelector('.nav-links');
    var toc = view.querySelector('.toc');
    var links = Array.prototype.slice.call(view.querySelectorAll('.nav-links a, .toc a'));
    var ids = [];
    links.forEach(function (a) { var id = a.getAttribute('href').slice(1); if (ids.indexOf(id) === -1) ids.push(id); });
    var spy = { view: view, bar: bar, toc: toc, marker: view.querySelector('.toc-mark'), links: links, ids: ids, current: undefined, lockUntil: 0 };
    links.forEach(function (a) {
      a.addEventListener('click', function () {
        var id = a.getAttribute('href').slice(1);
        showNow(document.getElementById(id));  // land exactly on the section, not where it sat before rising in
        spy.lockUntil = Date.now() + 900; mark(spy, id);
      });
    });
    if (bar) bar.addEventListener('scroll', function () { edges(bar); }, { passive: true });
    return spy;
  });

  // Pill bar: fade an edge only while more pills are hidden beyond it.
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
    var a = spy.bar && spy.links.filter(function (l) { return spy.bar.contains(l) && l.classList.contains('on'); })[0];
    if (spy.bar && spy.bar.scrollWidth > spy.bar.clientWidth && (a || first)) {
      spy.bar.scrollTo({ left: !a ? 0 : Math.max(0, a.offsetLeft - spy.bar.clientWidth / 2 + a.offsetWidth / 2), behavior: first ? 'auto' : 'smooth' });
    }
  }

  function update() {
    spies.forEach(function (spy) { if (spy.bar && !spy.view.hidden) edges(spy.bar); });
    Object.keys(views).forEach(function (k) {
      var v = views[k];
      if (v.hidden) return;
      var hero = v.querySelector('.hero'), fab = v.querySelector('.fabs');
      if (hero && fab) fab.classList.toggle('show', hero.getBoundingClientRect().bottom < 0);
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
  var BLOCKS = '.hero, .card, .card li';
  function visibleView() { return views.ko.hidden ? views.en : views.ko; }
  function anchor(view) {
    var nav = view.querySelector('.nav'), line = ((nav && nav.offsetHeight) || 0) + 8;
    var els = view.querySelectorAll(BLOCKS), at = { i: 0, top: els.length ? els[0].getBoundingClientRect().top : 0 };
    for (var i = 0; i < els.length; i++) {
      var t = els[i].getBoundingClientRect().top;
      if (t <= line) at = { i: i, top: t };
    }
    return at;
  }

  function switchTo(lang) {
    var at = anchor(visibleView());
    setLang(lang, true);
    spies.forEach(function (s) { s.current = undefined; });
    var view = visibleView();
    // the other language's cards are shown at once (no rise), so the switch never lands on blank space
    if (io) view.querySelectorAll('.card:not(.in)').forEach(function (c) { c.classList.add('in', 'now'); io.unobserve(c); });
    var twin = view.querySelectorAll(BLOCKS)[at.i];
    var prev = root.style.scrollBehavior;
    root.style.scrollBehavior = 'auto';
    if (twin) window.scrollTo(0, twin.getBoundingClientRect().top + window.scrollY - at.top);
    root.style.scrollBehavior = prev;
    update();
  }

  buttons.forEach(function (b) {
    b.addEventListener('click', function () {
      if (document.startViewTransition && !calm) document.startViewTransition(function () { switchTo(b.dataset.lang); });
      else switchTo(b.dataset.lang);
    });
  });

  // Back to top: the launcher lifts off, then lands back in its circle
  function launch(b) {
    b.classList.remove('back'); b.classList.add('launch');
    setTimeout(function () { b.classList.remove('launch'); b.classList.add('back'); }, 900);
    setTimeout(function () { b.classList.remove('back'); }, 1400);
  }
  document.querySelectorAll('.top-fab').forEach(function (b) {
    var timer = 0, sx = 0, sy = 0;
    function hold() { b._held = true; catWalk(); if (navigator.vibrate) navigator.vibrate(12); }
    b.addEventListener('pointerdown', function (e) {  // a mouse or a pen held down
      if (e.pointerType === 'touch') return;
      b._held = false; clearTimeout(timer); timer = setTimeout(hold, 650);
    });
    ['pointerup', 'pointerleave'].forEach(function (n) { b.addEventListener(n, function (e) { if (e.pointerType !== 'touch') clearTimeout(timer); }); });
    b.addEventListener('touchstart', function (e) {  // a finger held still on the launcher
      var t = e.touches[0]; sx = t.clientX; sy = t.clientY; b._held = false;
      clearTimeout(timer); timer = setTimeout(hold, 550);
    }, { passive: true });
    b.addEventListener('touchmove', function (e) {
      var t = e.touches[0]; if (Math.abs(t.clientX - sx) > 10 || Math.abs(t.clientY - sy) > 10) clearTimeout(timer);
    }, { passive: true });
    b.addEventListener('touchend', function (e) { clearTimeout(timer); if (b._held) e.preventDefault(); }, { passive: false });  // no launch after a hold
    b.addEventListener('touchcancel', function () { clearTimeout(timer); });
    b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    b.addEventListener('click', function () {
      if (b._held) { b._held = false; return; }  // that press called the cat
      if (!calm) launch(b);
      window.scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' });
      var h = visibleView().querySelector('.name');  // keyboard and screen-reader users land at the top too
      if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
    });
  });

  // With a mouse: a soft light follows the pointer over the hero and brightens the preamble around it
  if (!calm && window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches) {
    root.classList.add('glow');
    document.querySelectorAll('.hero').forEach(function (h) {
      var near = h.querySelector('.preamble.near'), frame = 0, last = null;
      function paint() {
        frame = 0; if (!last) return;
        var r = h.getBoundingClientRect();
        h.style.setProperty('--mx', (last.x - r.left) + 'px'); h.style.setProperty('--my', (last.y - r.top) + 'px');
        if (near) { var q = near.getBoundingClientRect(); near.style.setProperty('--px', (last.x - q.left) + 'px'); near.style.setProperty('--py', (last.y - q.top) + 'px'); }
      }
      h.addEventListener('pointermove', function (e) {
        last = { x: e.clientX, y: e.clientY }; h.classList.add('lit');
        if (!frame) frame = requestAnimationFrame(paint);
      }, { passive: true });
      h.addEventListener('pointerleave', function () { h.classList.remove('lit'); });
    });
  }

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
    if (tab.waving) return;
    var away = document.hidden, key = isNight() ? (away ? 'data-night-sleep' : 'data-night') : (away ? 'data-sleep' : 'data-day');
    tabSet(function (l) { return l.getAttribute(key) || l.getAttribute('data-day'); });
  }
  if (tab.icons.length) {
    tab.icons.forEach(function (l) {
      l.setAttribute('data-day', l.getAttribute('href'));
      ['data-sleep', 'data-night', 'data-night-sleep', 'data-art', 'data-art-night'].forEach(function (a) { if (l.getAttribute(a)) (new Image()).src = l.getAttribute(a); });
    });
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

  // Gold-foil signature: the light on the name follows the mouse over the hero; on a phone, a finger on the hero,
  // the tilt of the phone (where the browser reports it without asking) or the scroll
  (function () {
    var names = document.querySelectorAll('.view .name');
    if (!names.length || calm) return;
    var frame = 0, want = 30;
    function paint() { frame = 0; names.forEach(function (n) { n.style.setProperty('--sheen', want + '%'); }); }
    function set(p) { want = Math.max(0, Math.min(100, p)); if (!frame) frame = requestAnimationFrame(paint); }
    var fine = window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches;
    document.querySelectorAll('.hero').forEach(function (h) {
      if (fine) h.addEventListener('pointermove', function (e) { var r = h.getBoundingClientRect(); set(100 - (e.clientX - r.left) / r.width * 100); }, { passive: true });
      else h.addEventListener('touchmove', function (e) { var r = h.getBoundingClientRect(), t = e.touches[0]; set(100 - (t.clientX - r.left) / r.width * 100); }, { passive: true });
    });
    if (!fine) {
      window.addEventListener('scroll', function () { set(30 + Math.min(1, window.scrollY / 400) * 60); }, { passive: true });
      window.addEventListener('deviceorientation', function (e) { if (e.gamma != null) set(50 - e.gamma * 1.4); }, { passive: true });
    }
  })();

  // Snow on the photo of the frozen lake: while a mouse rests on it, or for a few seconds after a tap;
  // now and then a glint runs across the ice
  (function () {
    if (calm || !window.requestAnimationFrame) return;
    var fine = window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches;
    document.querySelectorAll('.view .id').forEach(function (box) {
      var img = box.querySelector('.photo'); if (!img) return;
      var cv = document.createElement('canvas'); cv.className = 'photo-snow'; cv.setAttribute('aria-hidden', 'true');
      box.appendChild(cv);
      var ctx = cv.getContext('2d'), flakes = [], running = false, until = 0, last = 0, clock = 0, fade = 1, w = 0, h = 0, dpr = 1;
      function place() {
        if (!img.offsetWidth) return false;
        w = img.offsetWidth; h = img.offsetHeight; dpr = Math.min(2, window.devicePixelRatio || 1);
        cv.style.left = img.offsetLeft + 'px'; cv.style.top = img.offsetTop + 'px';
        cv.style.width = w + 'px'; cv.style.height = h + 'px'; cv.style.borderRadius = getComputedStyle(img).borderRadius;
        cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
        return true;
      }
      function flake(fresh) {
        return { x: Math.random() * w, y: fresh ? -Math.random() * h * 0.35 : Math.random() * h, r: 0.6 + Math.random() * 1.4,
                 v: 13 + Math.random() * 19, a: 0.5 + Math.random() * 0.45, p: Math.random() * 6.3 };
      }
      function frame(t) {
        if (!running) return;
        var dt = last ? Math.min(0.05, (t - last) / 1000) : 0, falling = t < until;
        last = t; clock += dt;
        fade = falling ? Math.min(1, fade + dt * 3) : fade - dt * 1.3;  // after the pointer leaves, the snow fades out within a second
        if (fade <= 0) { running = false; flakes = []; fade = 1; ctx.clearRect(0, 0, w, h); return; }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
        var g = (clock % 3.4) / 1.2;  // the glint on the ice (lower part of the photo)
        if (falling && g < 1) {
          var gx = -50 + g * (w + 100), grd = ctx.createLinearGradient(gx - 26, h, gx + 26, h * 0.56);
          grd.addColorStop(0, 'rgba(255,255,255,0)'); grd.addColorStop(0.5, 'rgba(255,255,255,0.2)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = grd; ctx.fillRect(0, h * 0.56, w, h * 0.44);
        }
        flakes = flakes.filter(function (f) {
          f.y += f.v * dt; f.x += Math.sin(clock * 1.3 + f.p) * 7 * dt;
          if (f.y > h + 4) { if (!falling) return false; f.y = -4; f.x = Math.random() * w; }
          ctx.globalAlpha = f.a * fade; ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 6.283); ctx.fill();
          return true;
        });
        ctx.globalAlpha = 1;
        if (!falling && !flakes.length) { running = false; ctx.clearRect(0, 0, w, h); return; }
        requestAnimationFrame(frame);
      }
      function start(ms) {
        if (!place()) return;
        until = performance.now() + ms;
        if (flakes.length < 30) for (var i = flakes.length; i < 34; i++) flakes.push(flake(i % 2 === 1));  // half already in the air
        if (!running) { running = true; last = 0; requestAnimationFrame(frame); }
      }
      if (fine) {
        cv.addEventListener('pointerenter', function () { start(1e9); });
        cv.addEventListener('pointerleave', function () { until = 0; });
      } else cv.addEventListener('click', function () { start(4500); });
      if (window.ResizeObserver) new ResizeObserver(function () { place(); }).observe(img); else window.addEventListener('resize', place);
      place();
    });
  })();

  // The walking cat: type 윤서 (keys D B S T J, whatever the keyboard language), or press and hold the launcher on a phone.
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

  setLang(initialLang(), false);
  if (location.hash.length > 1) {
    var target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (target) { showNow(target); requestAnimationFrame(function () { target.scrollIntoView(); revealInView(visibleView()); }); }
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
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { spies.forEach(function (s) { placeMarker(s, true); }); });
  update();

  // 학력, 소속: the line joining a card's logo tiles runs from the first tile's middle to the last one's (style.css: --l-*)
  (function () {
    var lists = [].slice.call(document.querySelectorAll('.edu, [id$="affiliation"] .rows'));
    function lay() {
      lists.forEach(function (l) {
        var t = l.querySelectorAll('.inst-logo');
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

  // Korean titles: each line is filled nearly to its end, and of the places near the end a line can break, the one the
  // sense allows is taken (after 와·과·에서·로서·및·':' freely; after 의 less so; never inside a noun group — 선거범죄 조사 —
  // nor between 관한·대한 and what they modify, unless nothing else fits). A line left more than about a quarter empty costs
  // more than a bad break, so no line ends early. The browser's own wrapping (text-wrap: pretty) is the fallback.
  (function () {
    var view = document.getElementById('view-ko');
    if (!view || !document.createRange) return;
    var GOOD = /(?:와|과|에서|로서|으로서|으로|및|하여|하고|:|-|―|·|」)$/;
    var THEN = /(?:에|를|을|는|은|도|로)$/;
    var MOD = /^(?:관한|대한|위한|관련|본|따른|통한|관하여|대하여|관련된)$/;
    function cost(prev, next) {
      if (MOD.test(next) || MOD.test(prev)) return 45;
      if (GOOD.test(prev)) return 0;
      if (THEN.test(prev)) return 4;
      if (/의$/.test(prev)) return 10;
      return 25;
    }
    var range = document.createRange();
    function wordsOf(root, stopAt) {
      var words = [], pendingSpace = false, stop = false;
      (function walk(n) {
        for (var c = n.firstChild; c && !stop; c = c.nextSibling) {
          if (c.nodeType === 3) {
            var t = c.data, re = /[^ \n\t]+/g, m;
            while ((m = re.exec(t))) {
              var sp = m.index > 0 ? / |\n|\t/.test(t[m.index - 1]) : pendingSpace;
              var part = { node: c, start: m.index, end: m.index + m[0].length };
              if (!words.length || sp) words.push({ parts: [part], text: m[0], space: words.length > 0 });
              else { var w = words[words.length - 1]; w.parts.push(part); w.text += m[0]; }
            }
            if (t.length) pendingSpace = /[ \n\t]$/.test(t);
          } else if (c.nodeType === 1) {
            if (stopAt && c.matches(stopAt)) { stop = true; return; }
            if (c.classList.contains('sp')) { pendingSpace = true; continue; }
            if (c.classList.contains('nw') || c.classList.contains('ext') || c.tagName.toLowerCase() === 'svg') {
              var tx = c.textContent.replace(/\s+/g, ' ').trim();
              if (!words.length || pendingSpace) words.push({ parts: [{ el: c }], text: tx, space: words.length > 0 });
              else { var v = words[words.length - 1]; v.parts.push({ el: c }); v.text += tx; }
              pendingSpace = false;
            } else walk(c);
          }
        }
      })(root);
      return words;
    }
    function width(w) {
      var x = 0;
      w.parts.forEach(function (p) {
        if (p.el) { x += p.el.getBoundingClientRect().width; return; }
        range.setStart(p.node, p.start); range.setEnd(p.node, p.end);
        x += range.getBoundingClientRect().width;
      });
      return x;
    }
    function lay(root, stopAt, avail) {
      var words = wordsOf(root, stopAt), n = words.length;
      if (n < 2) return;
      var ws = words.map(width), space = 0;
      for (var i = 1; i < n && !space; i++) {
        var a = words[i - 1].parts[words[i - 1].parts.length - 1], b = words[i].parts[0];
        if (!a.el && !b.el && a.node === b.node && b.start > a.end) { range.setStart(a.node, a.end); range.setEnd(b.node, b.start); space = range.getBoundingClientRect().width; }
      }
      if (!space) space = 4;
      var W = avail - 2;
      var total = ws.reduce(function (x, y) { return x + y; }, 0) + space * (n - 1);
      if (total <= W) return;
      // best[k]: the least cost of setting words k.. (k a line's first word); a line ends after word j
      var best = new Array(n + 1), next = new Array(n + 1);
      best[n] = 0;
      for (var k = n - 1; k >= 0; k--) {
        best[k] = Infinity;
        var lw = 0;
        for (var j = k; j < n; j++) {
          lw += ws[j] + (j > k ? space : 0);
          if (lw > W && j > k) break;
          if (j < n - 1 && !words[j + 1].space) continue;          // (a no-break space: no line ends here)
          var c;
          if (j === n - 1) c = (j === k && n > 1 && lw < W * 0.22) ? 70 : 0;   // (the last line: free, unless one short word)
          else { var slack = (W - lw) / W; c = slack * slack * 300 + cost(words[j].text, words[j + 1].text) + 2; }
          if (c + best[j + 1] < best[k]) { best[k] = c + best[j + 1]; next[k] = j; }
        }
      }
      if (!isFinite(best[0])) return;
      var ends = [];
      for (var at = 0; at < n;) { var e2 = next[at]; if (e2 < n - 1) ends.push(e2); at = e2 + 1; }
      for (var z = ends.length - 1; z >= 0; z--) {
        var first = words[ends[z] + 1].parts[0], br = document.createElement('br');
        br.className = 'jb';
        if (first.el) first.el.parentNode.insertBefore(br, first.el);
        else { var rest = first.node.splitText(first.start); rest.parentNode.insertBefore(br, rest); }
      }
    }
    function run() {
      [].forEach.call(view.querySelectorAll('br.jb'), function (b) { var p = b.parentNode; p.removeChild(b); p.normalize(); });
      if (!view.offsetParent) return;
      [].forEach.call(view.querySelectorAll('.ttl, .edu-ttl'), function (t) {
        var cs = getComputedStyle(t), avail = t.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
        lay(t, '.sub', avail);
        var sub = t.querySelector('.sub');
        if (sub) lay(sub, null, avail);
      });
    }
    var lastW = 0, timer = 0;
    function maybe() { var w = view.clientWidth; if (w && w !== lastW) { lastW = w; run(); } }
    maybe();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { lastW = 0; maybe(); });
    window.addEventListener('resize', function () { clearTimeout(timer); timer = setTimeout(maybe, 120); });
    if (window.ResizeObserver) new ResizeObserver(function () { clearTimeout(timer); timer = setTimeout(maybe, 120); }).observe(view);
  })();
})();
