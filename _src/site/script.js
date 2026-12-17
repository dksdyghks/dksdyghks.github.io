/* 0128.kr — the homepage's script. The page is whole without it: this adds the language switch, the menu's marker,
   the stacking sheets, the line fitting and a few small motions. Nothing here is needed to read the page. */
(function () {
  'use strict';
  var root = document.documentElement;
  var views = { ko: document.getElementById('view-ko'), en: document.getElementById('view-en') };
  if (!views.ko || !views.en) return;
  var calmQ = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  function calm() { return !!calmQ.matches; }
  var onSite = /(^|\.)0128\.kr$|github\.io$/.test(location.hostname);
  function all(sel, box) { return Array.prototype.slice.call((box || document).querySelectorAll(sel)); }
  function view() { return views.ko.hidden ? views.en : views.ko; }
  function seen(el) { return !!(el && el.getClientRects().length); }
  var raf = window.requestAnimationFrame ? function (f) { return window.requestAnimationFrame(f); } : function (f) { return setTimeout(f, 16); };

  // ---------- language ----------
  // ?lang= in the link, then the address (/ko/), then a section link (#en-…; an old Korean section link, #papers, opens
  // in Korean); else English: 0128.kr is the English homepage, the Korean page is 0128.kr/ko/
  var KO_PATH = /^\/ko\/?$/.test(location.pathname);
  function initialLang() {
    try {
      var q = new URLSearchParams(location.search).get('lang');
      if (q === 'ko' || q === 'en') return q;
    } catch (e) { /* ignore */ }
    if (KO_PATH) return 'ko';
    if (/^#en-/.test(location.hash)) return 'en';
    if (location.hash && location.hash.length > 1 && document.getElementById(location.hash.slice(1))) return 'ko';
    return 'en';
  }
  // a section's id in the other language (papers ↔ en-papers)
  function twinId(id, lang) { var base = String(id).replace(/^(en-)+/, ''); return lang === 'en' ? 'en-' + base : base; }
  function setLang(lang, save, hash) {
    Object.keys(views).forEach(function (k) { views[k].hidden = k !== lang; });
    // the head's tags (title, description, share card, canonical address) follow the language shown
    if (root.lang !== lang) {
      all('head [data-other-lang]').forEach(function (tag) {
        var field = tag.tagName === 'LINK' ? 'href' : 'content', old = tag.getAttribute(field);
        tag.setAttribute(field, tag.getAttribute('data-other-lang'));
        tag.setAttribute('data-other-lang', old);
      });
    }
    root.lang = lang;
    if (views[lang].getAttribute('data-title')) document.title = views[lang].getAttribute('data-title');
    if (save) {
      try { localStorage.setItem('lang', lang); } catch (e) { /* ignore */ }
      if (onSite && window.history && history.replaceState) {
        try {
          var url = new URL(location.href);
          url.searchParams.delete('lang'); url.pathname = lang === 'ko' ? '/ko/' : '/';
          url.hash = hash ? '#' + hash : '';
          history.replaceState(null, '', url.toString());
        } catch (e) { /* ignore */ }
      }
    }
  }
  // Switching language keeps the reader on the same entry: both views share one structure, so the n-th block in one
  // view is the same entry in the other.
  var BLOCKS = '.hero, .card, .card li';
  function anchorOf(v) {
    var line = 84, els = v.querySelectorAll(BLOCKS), at = { i: 0, top: els.length ? els[0].getBoundingClientRect().top : 0 };
    for (var i = 0; i < els.length; i++) {
      var r = els[i].getBoundingClientRect();
      if (!r.width && !r.height) continue;
      if (r.top <= line) at = { i: i, top: r.top };
    }
    return at;
  }
  function switchTo(lang) {
    var from = view();
    if (views[lang] === from) return;
    var at = anchorOf(from), act = document.activeElement, kb = act && from.contains(act) && act.classList.contains('lang-btn');
    var blk = from.querySelectorAll(BLOCKS)[at.i], card = blk && blk.closest ? blk.closest('.card') : null, top0 = window.pageYOffset < 8;
    var tid = blk && /^(en-)?paper-/.test(blk.id) ? twinId(blk.id, lang) : card && card.getAttribute('data-id') ? twinId(card.getAttribute('data-id'), lang) : '';
    setLang(lang, true, !top0 && tid && document.getElementById(tid) ? tid : '');
    var v = view(), blocks = v.querySelectorAll(BLOCKS), twin = blocks[at.i] || blocks[blocks.length - 1];
    layout(true);
    var prev = root.style.scrollBehavior; root.style.scrollBehavior = 'auto';
    if (top0) window.scrollTo(0, 0);
    else if (twin) window.scrollTo(0, twin.getBoundingClientRect().top + window.pageYOffset - at.top);
    root.style.scrollBehavior = prev;
    resync();
    if (kb) { var lb = v.querySelector('.lang-btn'); if (lb) { try { lb.focus({ preventScroll: true }); } catch (e) { lb.focus(); } } }
  }
  all('.lang-btn').forEach(function (b) { b.addEventListener('click', function () { switchTo(b.getAttribute('data-lang')); }); });
  (function () {
    var want = initialLang();
    if (views[want].hidden) setLang(want, false);
    else root.lang = want;
  })();

  // ---------- the menu: it draws in once the page has moved; a marker slides to the section in view ----------
  // (while the page moves nothing is measured: where each section begins is read once the page is laid, in stack(), and the
  // menu is touched only when the section in view changes)
  var marks = [], spied = null;
  function spy(v) {
    var y = window.pageYOffset + window.innerHeight * 0.35, cur = '';
    for (var i = 0; i < marks.length; i++) if (marks[i].y < y) cur = marks[i].id;
    if (cur === spied) return false;
    spied = cur;
    var links = v.querySelector('.links'); if (!links) return false;
    all('a', links).forEach(function (a) {
      var on = cur !== '' && a.getAttribute('href') === '#' + cur;
      if (on !== a.classList.contains('on')) {
        a.classList.toggle('on', on);
        if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
      }
    });
    return true;
  }
  function mark(v) {
    var links = v.querySelector('.links'), ind = links && links.querySelector('.ind'); if (!ind) return;
    var a = links.querySelector('a.on');
    if (!a || !seen(a)) { ind.style.opacity = 0; return; }
    ind.style.opacity = 1; ind.style.width = a.offsetWidth + 'px'; ind.style.transform = 'translateX(' + a.offsetLeft + 'px)';
    // the section's link is kept in sight in a row that scrolls (a phone)
    var L = a.offsetLeft - 28, R = a.offsetLeft + a.offsetWidth + 28 - links.clientWidth;
    if (links.scrollLeft > L) links.scrollLeft = Math.max(0, L); else if (links.scrollLeft < R) links.scrollLeft = R;
  }
  var ticking = false;
  function sync(all_) {
    ticking = false;
    var v = view(), nav = v.querySelector('.nav'), sm = window.pageYOffset > 56;
    if (nav && sm !== nav.classList.contains('sm')) nav.classList.toggle('sm', sm);
    if (spy(v) || all_ === true) mark(v);
    drift();
  }
  window.addEventListener('scroll', function () { if (!ticking) { ticking = true; raf(sync); } }, { passive: true });
  function resync() { spied = null; sync(true); }
  all('.nav').forEach(function (n) { n.addEventListener('transitionend', function (e) { if (e.target === n.firstElementChild) mark(view()); }); });

  // ---------- the cover's planes drift a little apart as the page moves (transforms only, while the cover is in sight) ----------
  var drifting = all('[data-p]');
  function drift() {
    if (calm() || !drifting.length) return;
    var y = window.pageYOffset; if (y > 1000) return;
    for (var i = 0; i < drifting.length; i++) {
      var el = drifting[i], k = parseFloat(el.getAttribute('data-p')), rot = el.getAttribute('data-r') || '';
      el.style.transform = 'translate3d(0,' + (y * k).toFixed(1) + 'px,0)' + (rot ? ' rotate(' + rot + 'deg)' : '');
    }
  }

  // ---------- the sheets stack: a short one rests under the menu; a long one is read to its end, comes to rest with its
  // foot a little above the middle of the screen, and the next sheet slides over it from below (so every row passes
  // through the clear lower half of the screen before anything covers it) ----------
  var sticky = window.CSS && CSS.supports && (CSS.supports('position', 'sticky') || CSS.supports('position', '-webkit-sticky'));
  function stack() {
    if (!sticky) { where(); return; }
    var vh = window.innerHeight, cards = all('.card', view()).filter(seen);
    cards.forEach(function (c, i) {
      var h = c.offsetHeight, rest = 72 + i * 8, top = Math.round(h <= vh - rest - 24 ? rest : vh * 0.56 - h) + 'px';
      c.style.zIndex = i + 1;
      if (c.style.top !== top) c.style.top = top;
    });
    root.classList.add('stk');
    where();
  }
  // where each section begins on the page (its mark stands in the flow before the sheet, so a sheet at rest does not move it)
  function where() {
    var y0 = window.pageYOffset;
    marks = all('.anchor', view()).map(function (a) { return { id: a.id, y: a.getBoundingClientRect().top + y0 }; });
  }

  // ---------- line fitting ----------
  // No title, heading or line of details ends on one word alone or on a short stub: where it would, the block is set a
  // little narrower (by a right margin, never to more lines), so the line before gives up a word or two and the last
  // line holds a phrase. The number of lines never changes, so nothing on the page moves.
  var FIT = '.h, .ttl, .edu-ttl, .edu-school, .sub-line, .by .jv, .courses-when, .edu-label';
  var rng = document.createRange ? document.createRange() : null;
  // the words of a block as they are set: each with the line it stands on (a .vh part, read aloud only, is left out)
  function measure(el) {
    var tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null, false), n, words = [], lines = [];
    while ((n = tw.nextNode())) {
      var pe = n.parentNode; if (pe.closest && pe.closest('.vh')) continue;
      var re = /\S+/g, m;
      while ((m = re.exec(n.data))) {
        rng.setStart(n, m.index); rng.setEnd(n, m.index + m[0].length);
        var rs = rng.getClientRects(); if (!rs.length) continue;
        var r = rs[rs.length - 1]; if (r.width < 0.5) continue;
        words.push({ t: m[0], mid: (r.top + r.bottom) / 2, h: r.height, l: rs[0].left, r: r.right });
      }
    }
    for (var i = 0; i < words.length; i++) {
      var w = words[i], last = lines[lines.length - 1];
      if (last && Math.abs(last.mid - w.mid) < Math.max(6, last.h * 0.45)) { last.n++; last.end = w.t; last.l = Math.min(last.l, w.l); last.r = Math.max(last.r, w.r); }
      else lines.push({ mid: w.mid, h: w.h, n: 1, end: w.t, l: w.l, r: w.r });
    }
    return lines;
  }
  // a line above the last that ends on a little word, the words it belongs to gone down to the next line
  var LITTLE = /^(of|for|on|in|at|to|by|with|from|under|into|and|or|the|a|an)$/i;
  // how badly a block is set: more lines than need be, then a last line of one word or a short stub, then a little
  // word alone on a line, then (an English title) a line that ends on a little word
  function score(lines, w, base, title) {
    var last = lines[lines.length - 1], s = (lines.length - base) * 1000, i;
    if (last.n < 2 || last.r - last.l < w * 0.35) s += 100;
    for (i = 0; i < lines.length - 1; i++) {
      if (lines[i].n < 2) s += 30;
      if (title && LITTLE.test(lines[i].end)) s += 4;
    }
    return s;
  }
  function fitOne(el) {
    if (el.style.paddingRight) el.style.paddingRight = '';
    el.classList.remove('nm-free');
    if (!seen(el)) return;
    var lines = measure(el); if (lines.length < 2) return;
    var cs = getComputedStyle(el), w = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    if (!(w > 40)) return;
    var title = root.lang === 'en' && el.matches('.ttl, .edu-ttl, .edu-school'), names = !!el.querySelector('.nm');
    var base = lines.length, best = { s: score(lines, w, base, title), pad: '', free: false };
    if (names) {
      // a proper name ("National Election Commission") is broken only where keeping it whole costs a line
      el.classList.add('nm-free');
      var lf = measure(el);
      if (lf.length < base) { base = lf.length; best = { s: score(lf, w, base, title), pad: '', free: true }; }
      else el.classList.remove('nm-free');
    }
    if (!best.s) return;
    var modes = names && !best.free ? [false, true] : [best.free];
    for (var m = 0; m < modes.length && best.s; m++) {
      el.classList.toggle('nm-free', modes[m]);
      for (var cut = m ? 0 : 0.04; cut <= 0.45; cut += 0.04) {
        el.style.paddingRight = cut ? Math.round(w * cut) + 'px' : '';
        var l2 = measure(el);
        if (l2.length > base) break;
        var sc = score(l2, w, base, title) + cut;   // (of two settings as good, the wider)
        if (sc < best.s) best = { s: sc, pad: el.style.paddingRight, free: modes[m] };
        if (sc < 1) break;
      }
    }
    el.style.paddingRight = best.pad; el.classList.toggle('nm-free', best.free);
  }
  // a separator dot never ends a line: where the item after it has gone down to the next line, the dot is made clear
  // (it keeps its width, so nothing moves)
  function dots(v) {
    all('.dot', v).forEach(function (d) {
      var a = d.parentNode, b = a.classList.contains('nw') ? a.nextElementSibling : d.nextSibling && d.nextSibling.nodeType === 1 ? d.nextSibling : null, off = false;
      if (b && seen(a) && b.getClientRects().length) off = b.getClientRects()[0].top > d.getBoundingClientRect().top + 6;
      else if (!b && d.nextSibling && d.nextSibling.nodeType === 3 && seen(d)) {
        rng.setStart(d.nextSibling, 0); rng.setEnd(d.nextSibling, d.nextSibling.data.length);
        var rs = rng.getClientRects(); off = rs.length > 0 && rs[0].top > d.getBoundingClientRect().top + 6;
      }
      if (off !== d.classList.contains('eol')) d.classList.toggle('eol', off);
    });
  }
  var fitW = { ko: -1, en: -1 }, fitQueue = [], fitBusy = false;
  function fitPump() {
    var t0 = Date.now();
    while (fitQueue.length && Date.now() - t0 < 8) fitOne(fitQueue.shift());
    if (fitQueue.length) setTimeout(fitPump, 0);
    else { fitBusy = false; dots(view()); stack(); mark(view()); }
  }
  function fit(force) {
    if (!rng) return;
    var v = view(), lang = v === views.ko ? 'ko' : 'en', w = v.clientWidth;
    if (!force && fitW[lang] === w) return;
    fitW[lang] = w;
    // what is on the screen first, then the rest in order, a few milliseconds at a time (the page answers in between)
    var els = all(FIT, v), vh = window.innerHeight, near = [], far = [];
    els.forEach(function (el) { var r = el.getBoundingClientRect(); (r.bottom > -200 && r.top < vh + 200 ? near : far).push(el); });
    near.forEach(fitOne);
    fitQueue = far;
    dots(v);
    if (!fitBusy && fitQueue.length) { fitBusy = true; setTimeout(fitPump, 0); }
  }

  function layout(force) { fit(force); stack(); }
  var lastW = window.innerWidth, lastH = window.innerHeight;
  window.addEventListener('resize', function () {
    // (a phone's address bar sliding away changes the height a little: the sheets are not set again for that)
    var w = window.innerWidth, h = window.innerHeight;
    if (w === lastW && Math.abs(h - lastH) < 120) return;
    lastW = w; lastH = h; layout(false); resync();
  });
  window.addEventListener('orientationchange', function () { setTimeout(function () { lastW = window.innerWidth; lastH = window.innerHeight; layout(true); resync(); }, 250); });
  // a link to a section or to one paper (#papers, #en-paper-…): the page is set there again once the fonts are in and
  // the sheets are laid, unless the reader has already moved it
  var moved = false;
  ['wheel', 'touchstart', 'keydown', 'mousedown'].forEach(function (t) { window.addEventListener(t, function () { moved = true; }, { passive: true, once: true }); });
  function toHash() {
    if (moved || !location.hash || location.hash.length < 2) return;
    var t = null; try { t = document.getElementById(decodeURIComponent(location.hash.slice(1))); } catch (e) { /* ignore */ }
    if (!t || !seen(t) && !t.classList.contains('anchor')) return;
    var prev = root.style.scrollBehavior; root.style.scrollBehavior = 'auto';
    t.scrollIntoView(); root.style.scrollBehavior = prev;
  }
  function settle() { layout(true); toHash(); resync(); }
  // (a link followed within the page to a part of the other language's view: that language is shown first)
  window.addEventListener('hashchange', function () {
    var t = null; try { t = document.getElementById(decodeURIComponent(location.hash.slice(1))); } catch (e) { /* ignore */ }
    if (!t) return;
    var lang = views.ko.contains(t) ? 'ko' : views.en.contains(t) ? 'en' : '';
    if (lang && views[lang].hidden) { setLang(lang, false); layout(true); moved = false; toHash(); resync(); }
  });
  if (document.fonts && document.fonts.ready && document.fonts.ready.then) {
    document.fonts.ready.then(settle);
    if (document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', settle);
  }
  window.addEventListener('load', settle);
  window.addEventListener('pageshow', function (e) { if (e.persisted) { layout(true); resync(); } });

  // ---------- small motions ----------
  // each sheet's under-sheet fans out as the sheet arrives
  if (calm() || !('IntersectionObserver' in window)) all('.card').forEach(function (c) { c.classList.add('in'); });
  else {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (x) { if (x.isIntersecting) { x.target.classList.add('in'); io.unobserve(x.target); } });
    }, { rootMargin: '0px 0px -14% 0px' });
    all('.card').forEach(function (c) { io.observe(c); });
  }
  // a marker slides beside the dated row under the pointer (a mouse or a pen; not a finger)
  (function () {
    if (!window.PointerEvent) return;
    function host(el) { return el && el.closest ? el.closest('.c-b') : null; }
    document.addEventListener('pointerover', function (e) {
      if (e.pointerType === 'touch') return;
      var row = e.target.closest ? e.target.closest('.rows:not(.car) > li') : null, h = host(row); if (!h) return;
      var m = h.querySelector('.mkr');
      if (!m) { m = document.createElement('i'); m.className = 'mkr'; m.setAttribute('aria-hidden', 'true'); h.appendChild(m); }
      var a = row.getBoundingClientRect(), b = h.getBoundingClientRect();
      m.style.transform = 'translateY(' + (a.top - b.top + 16) + 'px)'; m.style.height = Math.max(0, a.height - 32) + 'px';
      h.classList.add('mk-on');
    });
    document.addEventListener('pointerout', function (e) {
      var h = host(e.target);
      if (h && !h.contains(e.relatedTarget)) h.classList.remove('mk-on');
    });
  })();

  // ---------- the portrait: a tap shows the winter picture, another the suit again (both pages together) ----------
  (function () {
    var btns = all('button.arch'), winter = false, ready = false;
    if (!btns.length) return;
    function label(b, on) {
      var ko = views.ko.contains(b);
      b.setAttribute('aria-pressed', String(on));
      b.setAttribute('aria-label', ko ? (on ? '정장 사진 보기' : '설경 사진 보기') : (on ? 'Show formal portrait' : 'Show winter portrait'));
    }
    function show(on) { winter = on; btns.forEach(function (b) { label(b, on); }); }
    var img = null, waiting = [];
    function load(then) {
      if (ready) { if (then) then(); return; }
      if (then) waiting.push(then);
      if (img) return;
      var b0 = btns[0];
      img = new Image();
      img.alt = ''; img.className = 'alt-ph'; img.draggable = false;
      img.onload = function () {
        if (ready) return; ready = true;
        btns.forEach(function (b, i) { b.appendChild(i ? img.cloneNode() : img); });
        void b0.offsetWidth;   // (the picture is in place, clear, before it is faded in)
        waiting.forEach(function (f) { f(); }); waiting = [];
      };
      img.onerror = function () { img = null; waiting = []; };
      img.sizes = b0.querySelector('img').sizes;
      img.srcset = b0.getAttribute('data-alt-srcset');
      img.src = b0.getAttribute('data-alt-src');
    }
    btns.forEach(function (b) {
      b.addEventListener('click', function () {
        if (winter) { show(false); return; }
        load(function () { raf(function () { show(true); }); });   // (the suit stays until the winter picture has come)
      });
      // asked for as a finger or the pointer reaches the portrait, so the tap that follows shows it at once
      b.addEventListener('pointerdown', function () { load(); }, { passive: true });
      b.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') load(); });
    });
    window.addEventListener('pageshow', function (e) { if (e.persisted) show(false); });
  })();

  // ---------- the foot's Contact: a first tap shows the address in its place; a tap on the address then writes to it
  // (the link's own address, so nothing is lost without the script) ----------
  all('.mail-foot').forEach(function (a) {
    var t = a.querySelector('.mf-t'); if (!t) return;
    a.addEventListener('click', function (ev) {
      if (a.classList.contains('shown')) return;
      ev.preventDefault();
      var w0 = a.getBoundingClientRect().width;
      t.textContent = decodeURIComponent(a.getAttribute('href').replace(/^mailto:/, ''));
      a.classList.add('shown');
      if (calm()) return;
      var w1 = a.getBoundingClientRect().width;
      a.style.width = w0 + 'px'; void a.offsetWidth;
      a.style.transition = 'width .32s cubic-bezier(.2, .7, .2, 1)'; a.style.width = w1 + 'px';
      setTimeout(function () { a.style.width = ''; a.style.transition = ''; }, 380);
    });
  });

  // ---------- the second cat at the foot: it walks in only while a note in the Log waits unread (no count is ever
  // shown). The question is asked once, quietly; no answer, a slow answer or an error all mean: no second cat. ----------
  (function () {
    var cats = all('.xcat'); if (!cats.length || !window.fetch) return;
    var URL_ = 'https://bookshelf.yhahn0128.workers.dev/api/log/unread', ctl = window.AbortController ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctl) ctl.abort(); }, 4000);
    function arrive() {
      var go = function () { cats.forEach(function (c) { c.classList.add('in'); }); all('.scene').forEach(function (s) { s.classList.add('visit'); }); };
      if (!('IntersectionObserver' in window)) { go(); return; }
      // it walks in when the shelf is in sight
      var io2 = new IntersectionObserver(function (es) {
        es.forEach(function (x) { if (x.isIntersecting) { x.target.classList.add('visit'); x.target.querySelector('.xcat').classList.add('in'); io2.unobserve(x.target); } });
      }, { threshold: 0.35 });
      all('.scene').forEach(function (s) { io2.observe(s); });
    }
    function ask() {
      try {
        fetch(URL_, { cache: 'no-store', credentials: 'omit', mode: 'cors', signal: ctl ? ctl.signal : undefined })
          .then(function (r) { return r.ok ? r.json() : null; })
          .then(function (d) { clearTimeout(timer); if (d && d.unread === true) arrive(); })
          .catch(function () { clearTimeout(timer); });
      } catch (e) { clearTimeout(timer); }
    }
    if (document.readyState === 'complete') ask(); else window.addEventListener('load', ask, { once: true });
  })();

  // ---------- the cat in the tab icon: from 11 pm to 5 am it wears a night cap; while the visitor is on another tab it
  // falls asleep, and it wakes when they come back ----------
  (function () {
    var icons = all('link[rel="icon"][data-sleep]'), ready = false, warmed = {};
    if (!icons.length) return;
    function isNight() { var h = new Date().getHours(); return h >= 23 || h < 5; }
    function set(each) {  // a fresh <link> makes every browser repaint the tab icon
      icons = icons.map(function (l) {
        var want = each(l);
        if (!want || l.getAttribute('href') === want) return l;
        var n = l.cloneNode(false); n.setAttribute('href', want); l.parentNode.replaceChild(n, l); return n;
      });
    }
    function warm() {
      if (!ready) return;
      ['data-sleep'].concat(isNight() ? ['data-night', 'data-night-sleep'] : []).forEach(function (a) {
        if (warmed[a]) return; warmed[a] = true;
        icons.forEach(function (l) { if (l.getAttribute(a)) (new Image()).src = l.getAttribute(a); });
      });
    }
    function apply() {
      warm();
      var away = document.hidden, key = isNight() ? (away ? 'data-night-sleep' : 'data-night') : (away ? 'data-sleep' : 'data-day');
      set(function (l) { return l.getAttribute(key) || l.getAttribute('data-day'); });
    }
    icons.forEach(function (l) { l.setAttribute('data-day', l.getAttribute('href')); });
    var idle = function () { setTimeout(function () { var go = function () { ready = true; warm(); }; if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 3000 }); else go(); }, 1500); };
    if (document.readyState === 'complete') idle(); else window.addEventListener('load', idle, { once: true });
    document.addEventListener('visibilitychange', apply);
    setInterval(apply, 60000);
    apply();
  })();

  layout(true); resync();
})();
