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
    var line = 86, els = v.querySelectorAll(BLOCKS), at = { i: 0, top: els.length ? els[0].getBoundingClientRect().top : 0 };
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
    // (12.19, the owner: the switch flashed) the other language comes in as it already stands, not as on a first visit:
    // no fades for that frame, its opening motions finished at once, the sheets above the fold already laid
    root.classList.add('sw');
    // (the gold rule after each number is filled by the page's scroll, which the other view reads a frame late: it is
    // handed the fill it stands at, so it does not go dark for a frame and light up again)
    var was = all('.ix', from).map(function (x) { try { return getComputedStyle(x, '::after').getPropertyValue('--sp').trim(); } catch (e) { return ''; } });
    setLang(lang, true, !top0 && tid && document.getElementById(tid) ? tid : '');
    var held = all('.ix', views[lang]);
    held.forEach(function (x, i) { if (was[i]) x.style.setProperty('--sp0', was[i]); });
    var v = view(), blocks = v.querySelectorAll(BLOCKS), twin = blocks[at.i] || blocks[blocks.length - 1];
    layout(true);
    var prev = root.style.scrollBehavior; root.style.scrollBehavior = 'auto';
    if (top0) window.scrollTo(0, 0);
    else if (twin) window.scrollTo(0, twin.getBoundingClientRect().top + window.pageYOffset - at.top);
    root.style.scrollBehavior = prev;
    resync();
    all('.card', v).forEach(function (c) { if (c.getBoundingClientRect().top < window.innerHeight) c.classList.add('in'); });
    if (v.getAnimations) v.getAnimations({ subtree: true }).forEach(function (a) {
      try { if (a.timeline === document.timeline && isFinite(a.effect.getComputedTiming().endTime)) a.finish(); } catch (e) { /* ignore */ }
    });
    raf(function () { raf(function () { root.classList.remove('sw'); held.forEach(function (x) { x.style.removeProperty('--sp0'); }); }); });
    if (kb) { var lb = v.querySelector('.lang-btn'); if (lb) { try { lb.focus({ preventScroll: true }); } catch (e) { lb.focus(); } } }
  }
  all('.lang-btn').forEach(function (b) { b.addEventListener('click', function () { switchTo(b.getAttribute('data-lang')); }); });
  // (12.19) the other language's type is fetched once the page is quiet, so a switch never redraws its words in a late face
  function warm() {
    if (!document.fonts || !document.fonts.forEach) return;
    try { if (navigator.connection && navigator.connection.saveData) return; } catch (e) { /* ignore */ }
    // only what the other language actually sets: each font it uses, for the characters it shows (so a few subsets, not all of them)
    var other = views[root.lang === 'ko' ? 'en' : 'ko'], want = {}, w = document.createTreeWalker(other, NodeFilter.SHOW_TEXT), t;
    while ((t = w.nextNode())) {
      var s = t.nodeValue.trim(); if (!s || !t.parentElement) continue;
      var cs = getComputedStyle(t.parentElement), k = cs.fontStyle + ' ' + cs.fontWeight + ' 16px ' + cs.fontFamily;
      want[k] = (want[k] || '') + s;
    }
    Object.keys(want).forEach(function (k) { document.fonts.load(k, want[k]).catch(function () { /* ignore */ }); });
  }
  function later() { if (window.requestIdleCallback) requestIdleCallback(warm, { timeout: 3000 }); else setTimeout(warm, 1200); }
  if (document.readyState === 'complete') later(); else window.addEventListener('load', later);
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
    // (12.19, the owner) in a row that scrolls (a phone), the section's link comes to the row's middle when the section
    // changes (as scrollIntoView's inline: "center", without moving the page itself); with the last section's the row goes to
    // its end, so that the words after it (연구실, LOG) stand whole
    if (links.scrollWidth > links.clientWidth + 1 && links._on !== a) {
      links._on = a;
      var n = a.nextElementSibling, x = n && n.classList.contains('nav-ext') ? links.scrollWidth : a.offsetLeft + a.offsetWidth / 2 - links.clientWidth / 2;
      x = Math.max(0, Math.min(links.scrollWidth - links.clientWidth, x));
      if (Math.abs(links.scrollLeft - x) > 1) {
        if (links.scrollTo && !matchMedia('(prefers-reduced-motion: reduce)').matches) links.scrollTo({ left: x, behavior: 'smooth' }); else links.scrollLeft = x;
      }
    }

    ends(links);
  }
  function ends(links) {
    var l = links.scrollLeft > 2, e = links.scrollLeft + links.clientWidth >= links.scrollWidth - 2;
    if (l !== links.classList.contains('l')) links.classList.toggle('l', l);
    if (e !== links.classList.contains('e')) links.classList.toggle('e', e);
  }
  all('.links').forEach(function (n) { n.addEventListener('scroll', function () { ends(n); }, { passive: true }); });
  var ticking = false;
  function sync(all_) {
    ticking = false;
    var v = view(), nav = v.querySelector('.nav'), sm = window.pageYOffset > 56;
    if (nav && sm !== nav.classList.contains('sm')) nav.classList.toggle('sm', sm);
    if (spy(v) || all_ === true) mark(v);
    drift();
    depth();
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
  // (12.19) the sheets lie one after another, none sliding over the last; the cover still marks the page for the menu's
  // smoked glass
  function stack() {
    root.classList.add('stk');
    where();
  }
  function depth() {}
  // where each section begins on the page (its mark stands in the flow before the sheet, so a sheet at rest does not move it)
  function where() {
    var y0 = window.pageYOffset;
    marks = all('.anchor', view()).map(function (a) { return { id: a.id, y: a.getBoundingClientRect().top + y0 }; });
  }

  // ---------- line fitting ----------
  // Every title, heading and line of details is set as it falls: each line as full as it will go before the next begins
  // (12.17, the owner: a full first line, never a "balanced" short one). Three things only are mended:
  //  - a name in the lines under a title (class "u": a journal, its volume, a body, a meeting) is held whole, unless it is
  //    wider than the line or holding it whole would cost the block a line;
  //  - a subtitle is a line of its own (a block, set on its own); a title or subtitle a little over its line is set a hair
  //    tighter (never smaller) where that saves the line;
  //  - a last line of one word alone: the block is set a hair tighter or a hair looser (letters by at most .012em, then the
  //    spaces between words, closed by at most .04em or opened by at most .14em), whichever is the least change that takes the word up or brings a second word
  //    down to it — every line is still filled as far as it will go; only where none does, the word before it goes down with
  //    it (the space between the two becomes a no-break space).
  //  - (12.18, the owner) a name in the lines under a title of a meeting or a sponsor (.sub-line) is held whole even where
  //    that costs a line; it breaks only where it is wider than the line.
  // Whatever was mended is undone before the block is set again (a new width, the fonts in).
  var FIT = '.h, .ttl, .ttl .tm, .edu-ttl, .edu-school, .sub-line, .by .jv, .courses-when, .edu-label';
  var rng = document.createRange ? document.createRange() : null;
  if (rng) root.classList.add('fx');
  // the words of a block as they are set, gathered into lines (a .vh part, read aloud only, is left out)
  function measure(el) {
    var tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null, false), n, words = [], lines = [];
    while ((n = tw.nextNode())) {
      var pe = n.parentNode; if (pe.closest && pe.closest('.vh')) continue;
      var bd = pe.closest && pe.closest('.badge.aside'); if (bd && getComputedStyle(bd).position === 'absolute') continue;   // (a role set beside the date)
      var re = /\S+/g, m;
      while ((m = re.exec(n.data))) {
        rng.setStart(n, m.index); rng.setEnd(n, m.index + m[0].length);
        var rs = rng.getClientRects(); if (!rs.length) continue;
        var r = rs[rs.length - 1]; if (r.width < 0.5) continue;
        words.push({ node: n, at: m.index, mid: (r.top + r.bottom) / 2, h: r.height, r: r.right });
      }
    }
    for (var i = 0; i < words.length; i++) {
      var w = words[i], last = lines[lines.length - 1];
      if (last && Math.abs(last.mid - w.mid) < Math.max(6, last.h * 0.45)) { last.n++; last.r = Math.max(last.r, w.r); }
      else lines.push({ mid: w.mid, h: w.h, n: 1, first: w, r: w.r });
    }
    return lines;
  }
  function lone(lines) { return lines.length > 1 && lines[lines.length - 1].n < 2; }
  // a last line under a third of the measure reads as a stray tail ("with Japan", "관한 연구"): it is mended like a lone word
  function poor(lines, left, w) { return lone(lines) || (lines.length > 1 && lines[lines.length - 1].r - left < w / 3); }
  function within(lines, right) { for (var i = 0; i < lines.length; i++) if (lines[i].r > right + 1) return false; return true; }
  // the breaking space just before a word (in its own text or at the end of the text before it), or null
  function spaceBefore(el, word) {
    if (word.at > 0) return word.node.data.charAt(word.at - 1) === ' ' ? { node: word.node, at: word.at - 1 } : null;
    var tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null, false), n;
    tw.currentNode = word.node;
    while ((n = tw.previousNode())) {
      if (n.parentNode.closest && n.parentNode.closest('.vh')) continue;
      if (!n.data.length) continue;
      return n.data.charAt(n.data.length - 1) === ' ' ? { node: n, at: n.data.length - 1 } : null;
    }
    return null;
  }
  function undo(el) {
    var f = el._fx; if (!f) return;
    if (f.ls) el.style.letterSpacing = '';
    if (f.ws) el.style.wordSpacing = '';
    if (f.fs) el.style.fontSize = '';
    for (var i = f.glue.length - 1; i >= 0; i--) f.glue[i].node.replaceData(f.glue[i].at, 1, ' ');
    for (i = 0; i < f.free.length; i++) f.free[i].classList.remove('u-free');
    el._fx = null;
  }
  function fitOne(el) {
    undo(el);
    if (!seen(el)) return;
    if (el.querySelector('.tm')) return;   // (a title with a subtitle: the title and the subtitle are each set on their own)
    var cs = getComputedStyle(el), padL = parseFloat(cs.paddingLeft), w = el.clientWidth - padL - parseFloat(cs.paddingRight);
    if (!(w > 40)) return;
    var f = { ls: false, ws: false, fs: false, glue: [], free: [] }, units = el.querySelectorAll('.u'), held = [], i;
    el._fx = f;
    for (i = 0; i < units.length; i++) {
      if (units[i].getBoundingClientRect().width > w + 0.5) { units[i].classList.add('u-free'); f.free.push(units[i]); }
      else held.push(units[i]);
    }
    var lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.3;
    if (el.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) < lh * 1.5) return;   // (one line)
    var right = el.getBoundingClientRect().left + el.clientLeft + padL + w;
    var left = right - w, lines = measure(el); if (lines.length < 2) return;
    if (held.length && !el.classList.contains('sub-line')) {   // a name held whole may not cost a line (but a meeting's may)
      for (i = 0; i < held.length; i++) held[i].classList.add('u-free');
      var lf = measure(el);
      if (lf.length < lines.length) { lines = lf; f.free = f.free.concat(held); }
      else for (i = 0; i < held.length; i++) held[i].classList.remove('u-free');
    }
    // (12.18, the owner) a title, or a subtitle, that runs a little over its line is set a hair tighter (letters by at most
    // .025em, the size never changed: every title keeps one size), so it takes one line less (a subtitle: one line)
    if (lines.length > 1 && el.matches('.ttl, .ttl .tm, .ttl .sub')) {
      var fs1 = parseFloat(cs.fontSize), ls1 = parseFloat(cs.letterSpacing) || 0, want = el.classList.contains('sub') ? 1 : lines.length - 1, lsh;
      for (var dd = 0.005; dd < 0.0251; dd += 0.005) {
        el.style.letterSpacing = (ls1 - dd * fs1).toFixed(3) + 'px';
        lsh = measure(el);
        if (lsh.length <= want && within(lsh, right) && !poor(lsh, left, w)) { f.ls = true; lines = lsh; break; }
      }
      if (!f.ls) el.style.letterSpacing = '';
    }
    if (!poor(lines, left, w)) return;
    if (/[가-힣]\u00a0[가-힣]/.test(el.textContent)) return;   // (12.18, the owner) a title with words held on one line is left as it falls
    if (el.classList.contains('tc')) return;   // (12.18, the owner) and this one, set by hand (style.css)
    var base = lines.length, fs = parseFloat(cs.fontSize), ls0 = parseFloat(cs.letterSpacing) || 0, ws0 = parseFloat(cs.wordSpacing) || 0, d, lt;
    // a hair tighter or looser, the least change first: the letters, then the spaces between words
    for (d = 0.002; d < 0.0121; d += 0.002) {
      el.style.letterSpacing = (ls0 - d * fs).toFixed(3) + 'px';
      lt = measure(el);
      if (lt.length <= base && !poor(lt, left, w) && within(lt, right)) { f.ls = true; return; }
      el.style.letterSpacing = (ls0 + d * fs).toFixed(3) + 'px';
      lt = measure(el);
      if (lt.length === base && !poor(lt, left, w) && within(lt, right)) { f.ls = true; return; }
    }
    el.style.letterSpacing = '';
    for (d = 0.02; d < 0.141; d += 0.02) {
      if (d < 0.041) {   // (the spaces close by at most .04em: a Korean line keeps its spaces open)
        el.style.wordSpacing = (ws0 - d * fs).toFixed(3) + 'px';
        lt = measure(el);
        if (lt.length <= base && !poor(lt, left, w) && within(lt, right)) { f.ws = true; return; }
      }
      el.style.wordSpacing = (ws0 + d * fs).toFixed(3) + 'px';
      lt = measure(el);
      if (lt.length === base && !poor(lt, left, w) && within(lt, right)) { f.ws = true; return; }
    }
    el.style.wordSpacing = '';
    // then the block a hair smaller or larger (larger by at most 5%; smaller by at most 7%, 17px to 15.8px, and only where
    // that takes the word up), each size first as set, then a hair tighter
    var fs0 = el.style.fontSize;
    for (d = 0.01; d < 0.071 && !el.matches('.ttl, .ttl .tm'); d += 0.01) {   // (never a title: every title keeps one size)
      for (var sg = -1; sg <= (d < 0.051 ? 1 : -1); sg += 2) {
        el.style.fontSize = (fs * (1 + sg * d)).toFixed(2) + 'px';
        for (var t = 0; t <= 0.0061; t += 0.006) {
          el.style.letterSpacing = t ? (ls0 - t * fs).toFixed(3) + 'px' : '';
          lt = measure(el);
          if ((sg < 0 ? (d < 0.051 ? lt.length <= base : lt.length < base) : lt.length === base) && !poor(lt, left, w) && within(lt, right)) { f.fs = true; f.ls = !!t; return; }
        }
      }
    }
    el.style.fontSize = fs0; el.style.letterSpacing = '';
    for (var k = 0; k < 4; k++) {   // the word before goes down with it (up to four, while no line is added)
      var g = spaceBefore(el, lines[lines.length - 1].first); if (!g) break;
      g.node.replaceData(g.at, 1, '\u00a0'); f.glue.push(g);
      lines = measure(el);
      if (lines.length > base || !within(lines, right)) break;
      if (!poor(lines, left, w)) return;
    }
    for (i = f.glue.length - 1; i >= 0; i--) f.glue[i].node.replaceData(f.glue[i].at, 1, ' ');
    f.glue = [];
  }
  // a separator dot never ends a line: where the item after it has gone down to the next line, the dot is made clear
  // (it keeps its width, so nothing moves)
  function dots(v) {
    all('.dot', v).forEach(function (d) {
      var off = false, n = d, t = null;
      if (seen(d)) {
        // what follows the dot (out of the pieces it rides in), its first word or element
        while (n && !n.nextSibling && n.parentNode && !n.parentNode.matches(FIT + ', .by')) n = n.parentNode;
        for (t = n && n.nextSibling; t && (t.nodeType === 3 ? !/\S/.test(t.data) : t.nodeName === 'WBR'); t = t.nextSibling) { /* (a space) */ }
        var rs = null;
        if (t && t.nodeType === 1) rs = t.getClientRects();
        else if (t && t.nodeType === 3) { rng.setStart(t, 0); rng.setEnd(t, t.data.length); rs = rng.getClientRects(); }
        off = !!(rs && rs.length) && rs[0].top > d.getBoundingClientRect().top + 6;
      }
      if (off !== d.classList.contains('eol')) d.classList.toggle('eol', off);
    });
  }
  var fitW = { ko: -1, en: -1 }, fitQueue = [], fitBusy = false;
  function fitPump() {
    var t0 = Date.now();
    while (fitQueue.length && Date.now() - t0 < 8) fitOne(fitQueue.shift());
    if (fitQueue.length) setTimeout(fitPump, 0);
    else { fitBusy = false; justify(view()); dots(view()); stack(); mark(view()); }
  }
  // (12.18, the owner) every subtitle is one line, and all of a page's subtitles are one size: the largest at which the
  // longest of them still fits its line (a step under the titles at most)
  function subSize(v) {
    v.style.removeProperty('--subk');
    var subs = all('.ttl .sub', v).filter(function (s) { return s.clientWidth > 0; }), k = 1, r = document.createRange();
    subs.forEach(function (s) { s.style.whiteSpace = 'nowrap'; });
    subs.forEach(function (s) {
      r.selectNodeContents(s);
      // (a sheet may be mid-way through its rise, drawn scaled and tipped: read the text's width in the box's own units)
      var box = s.getBoundingClientRect().width, nat = r.getBoundingClientRect().width * (box > 0 ? s.clientWidth / box : 1), cs = getComputedStyle(s);
      var room = s.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      if (nat > 0 && room > 40) k = Math.min(k, (room - 1) / nat);
    });
    subs.forEach(function (s) { s.style.whiteSpace = ''; });
    if (k < 1) v.style.setProperty('--subk', Math.max(k, 0.6).toFixed(4));
  }
  // (12.18, the owner) titles are set flush at both sides, unless that would open wide gaps between the words of a line:
  // such a title stays flush left
  function justify(v) {
    all('.ttl', v).forEach(function (t) {
      var el = t.querySelector('.tm') || t;
      el.classList.remove('rag');
      if (!el.clientWidth || t.classList.contains('jf')) return;
      el.style.textAlign = 'left';
      var lines = measure(el), cs = getComputedStyle(el), fs = parseFloat(cs.fontSize);
      var right = el.getBoundingClientRect().left + el.clientLeft + el.clientWidth - parseFloat(cs.paddingRight);
      el.style.textAlign = '';
      for (var i = 0; i < lines.length - 1; i++) {
        var g = lines[i].n - 1;
        if (g < 1 || (right - lines[i].r) / g > 0.45 * fs) { el.classList.add('rag'); return; }
      }
    });
  }
  function fit(force) {
    if (!rng) return;
    var v = view(), lang = v === views.ko ? 'ko' : 'en', w = v.clientWidth;
    if (!force && fitW[lang] === w) return;
    fitW[lang] = w;
    subSize(v);
    // what is on the screen first, then the rest in order, a few milliseconds at a time (the page answers in between)
    var els = all(FIT, v), vh = window.innerHeight, near = [], far = [];
    els.forEach(function (el) { var r = el.getBoundingClientRect(); (r.bottom > -200 && r.top < vh + 200 ? near : far).push(el); });
    near.forEach(fitOne);
    justify(v);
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

  // back to the top (the footer's round button), smoothly unless the reader asked for less motion
  all('.top-foot').forEach(function (b) {
    b.addEventListener('click', function () {
      try { window.scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' }); } catch (e) { window.scrollTo(0, 0); }
      // (12.19) and the page is at its top for good: the address drops the section it held (a reload stays at the top),
      // and the keyboard starts again from the name
      if (location.hash && window.history && history.replaceState) try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* ignore */ }
      var h = view().querySelector('h1.name');
      if (h) { h.setAttribute('tabindex', '-1'); try { h.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
    });
  });
  // ---------- small motions ----------
  // each sheet's under-sheet fans out as the sheet arrives
  if (calm() || !('IntersectionObserver' in window)) all('.card').forEach(function (c) { c.classList.add('in'); });
  else {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (x) { if (x.isIntersecting) { x.target.classList.add('in'); io.unobserve(x.target); } });
    }, { rootMargin: '0px 0px -14% 0px' });
    all('.card').forEach(function (c) { io.observe(c); });
  }
  // (12.19) the light on the portrait's glass follows the pointer (a mouse or a pen only)
  (function () {
    var hero = document.querySelectorAll('.hero');
    if (calm() || !window.PointerEvent || !(window.matchMedia && matchMedia('(hover: hover)').matches)) return;
    Array.prototype.forEach.call(hero, function (h) {
      var a = h.querySelector('.arch'); if (!a) return;
      var f = 0, ev = null;
      function go() { f = 0; var r = a.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width, y = (ev.clientY - r.top) / r.height;
        a.style.setProperty('--mx', Math.round(Math.max(0, Math.min(1, x)) * 100) + '%'); a.style.setProperty('--my', Math.round(Math.max(0, Math.min(1, y)) * 100) + '%'); }
      h.addEventListener('pointermove', function (e) { if (e.pointerType === 'touch') return; ev = e; if (!f) f = raf(go); }, { passive: true });
      h.addEventListener('pointerleave', function () { ['--mx', '--my'].forEach(function (k) { a.style.removeProperty(k); }); });
    });
  })();
  // (12.19) kinetic type: on a computer the name's letters answer the pointer: those under it take the gold, by distance, and
  // settle back when it leaves (the letters are wrapped only when the pointer first comes; the name stays one text)
  (function () {
    if (calm() || !(window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches)) return;
    all('.hero').forEach(function (h) {
      var name = h.querySelector('.name'); if (!name) return;
      var chs = null, f = 0, ev = null;
      function wrap() {
        chs = [];
        all('b', name).forEach(function (b) {
          var t = b.textContent; b.textContent = '';
          Array.prototype.forEach.call(t, function (c) { var s = document.createElement('span'); s.className = 'ch'; s.textContent = c; s.setAttribute('aria-hidden', 'true'); b.appendChild(s); chs.push(s); });
          var vh = document.createElement('span'); vh.className = 'vh'; vh.textContent = t; b.appendChild(vh);
        });
      }
      function go() { f = 0;
        var sz = parseFloat(getComputedStyle(name).fontSize) || 100;
        chs.forEach(function (s) { var r = s.getBoundingClientRect(), dx = ev.clientX - (r.left + r.width / 2), dy = ev.clientY - (r.top + r.height / 2);
          s.style.setProperty('--k', Math.exp(-(dx * dx + dy * dy) / (2 * sz * sz * .5)).toFixed(3)); });
      }
      name.addEventListener('pointerenter', function () { if (!chs) wrap(); });
      name.addEventListener('pointermove', function (e) { if (!chs) wrap(); ev = e; if (!f) f = raf(go); }, { passive: true });
      name.addEventListener('pointerleave', function () { if (chs) chs.forEach(function (s) { s.style.removeProperty('--k'); }); });
    });
  })();
  // (12.19) the ripple: one short-lived circle under the press on a round button
  if (!calm()) document.addEventListener('pointerdown', function (e) {
    var b = e.target.closest && e.target.closest('.lang-btn, .mail-foot, .top-foot, .links a'); if (!b) return;
    var r = b.getBoundingClientRect(), d = Math.max(r.width, r.height) * 2.2, s = document.createElement('span');
    s.className = 'rpl'; s.setAttribute('aria-hidden', 'true');
    s.style.width = s.style.height = d + 'px'; s.style.left = (e.clientX - r.left - d / 2) + 'px'; s.style.top = (e.clientY - r.top - d / 2) + 'px';
    b.appendChild(s); setTimeout(function () { if (s.parentNode) s.parentNode.removeChild(s); }, 800);
  }, { passive: true });
  // (12.19 late: no marker beside the row under the pointer; the title's own gold is the one sign)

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

  layout(true); resync();
})();
