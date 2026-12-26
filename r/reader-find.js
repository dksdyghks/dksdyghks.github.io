// 찾기 in the reader (part of the Reader, reader.js): the paper's page texts read once, the words found in them, a hit
// gone to, and the hits drawn on each page.
import { AHEAD_ALL, FIND_MAX, el, esc, squeeze } from './reader.js';
import { pageItems } from './pdfkit.js';
import { HAS_HAN, IME_PAUSE, hangulize, imeWhole, searchForm, soft } from './naming.js';

// A word cut at the end of a line stands in the page's text with a space in it ('대표 성을'). In the list of hits it is closed
// again where the paper itself writes the word whole elsewhere and never writes the two parts side by side but here.
const TAIL = /[가-힣]$/, HEAD = /^[가-힣]/, JOSA = /(?:에서|으로|에게|까지|부터|은|는|이|가|을|를|의|에|로|과|와|도|만)$/;
export function mendSplit(parts, { words, pairs }) {
  const all = parts.join(''), cut = new Set();
  const ws = [...all.matchAll(/\S+/g)];
  for (let i = 1; i < ws.length - 2; i++) {   // (the first and the last may be parts of words themselves)
    const a = ws[i][0], b = ws[i + 1][0], end = ws[i].index + a.length;
    if (ws[i + 1].index !== end + 1 || !TAIL.test(a) || !HEAD.test(b) || pairs.get(a + ' ' + b) > 1) continue;
    const w = a + b, s = w.replace(JOSA, '');
    if (words.has(w) || (s.length > a.length && s.length > 2 && words.has(s))) cut.add(end);
  }
  let at = 0;
  return parts.map((s) => { const from = at; at += s.length; return cut.size ? Array.from({ length: s.length }, (_, i) => cut.has(from + i) ? '' : s[i]).join('') : s; });
}
// which of its page's hits (ph) is hits[i] (find()'s numbering): the words around it say, and its place among them only where
// they are the same: find() may have read the page in another order (a paper's index made by an older reading: the columns,
// the notes)
function nthOn(hits, i, ph) {
  const h = hits[i], nth = hits.slice(0, i).filter((x) => x.page === h.page).length;
  let want = nth, most = -1;
  if (ph?.length > 1) {
    const flat = (t) => squeeze(t || '').flat, alike = (a, b) => { let k = 0; while (k < a.length && a[k] === b[k]) k++; return k; };
    const back = (t) => [...flat(t)].reverse(), before = back(h.snip), after = flat(h.after);
    ph.forEach((x, n) => { const k = (alike(back(x.snip), before) + alike(flat(ph.T.slice(x.b + 1, x.b + 41)), after)) * 100 - Math.abs(n - nth); if (k > most) { most = k; want = n; } });
  }
  return want;
}
export class ReaderFind {
  /* ---------------- find in this document ---------------- */
  wireFind() {
    // (찾기 put away, by its ✕ or Escape: the focus it held, gone with it, goes back to the pages)
    const fin = this.$('.rd-find input');
    this.$('.rd-find').onclick = (e) => {
      const b = e.target.closest('[data-a]'), it = e.target.closest('[data-hit]');
      if (b) { this.action(b.dataset.a, b); if (b.dataset.a === 'closefind') this.focusPages(); }
      if (it) this.gotoHit(Number(it.dataset.hit));
      if ((it || /prev|next/.test(b?.dataset.a)) && matchMedia('(pointer: coarse)').matches) fin.blur();   // (gone to with a finger: the keyboard leaves the page)
    };
    fin.addEventListener('keydown', (e) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Escape') { e.stopPropagation(); this.action('closefind'); this.focusPages(); }
      if (e.key === 'PageDown' || e.key === 'PageUp') { e.preventDefault(); this.navKey(e); }   // (a line of words has no pages: the paper's)
      if (e.key !== 'Enter') return;
      e.preventDefault();
      clearTimeout(this.findT);
      if (this.findQ === fin.value.trim() && this.hits?.length) this.action(e.shiftKey ? 'prev' : 'next');
      else if (!this.findRequest || this.findQ !== fin.value.trim()) this.find(fin.value);
    });
    const queueFind = (e) => {
      const q = fin.value.trim(), open = e.isComposing;
      if (q && q === this.findQ && (open || e.type === 'compositionend')) return;   // (asked while its last syllable was open: its places stay)
      this.resetFind();
      if (this.$('.rd-find').hidden) { this.findPaused = !!q; return; }
      if (q && (!open || imeWhole(q))) this.findT = setTimeout(() => {
        if (!this.dead && !this.$('.rd-find').hidden) this.find(fin.value);
      }, open ? IME_PAUSE : 350);
    };
    fin.addEventListener('input', queueFind);
    fin.addEventListener('compositionend', queueFind);
  }
  async pageTexts(request) {
    if (this.texts) return this.texts;
    const out = [];
    const bar = this.$('.rd-find-n');
    for (let i = 0; i < this.N; i++) {
      const p = this.pages[i];
      let items = p.items;
      if (!items) {
        const r = await pageItems(this.doc, i, p.pdfPage);
        // A new search or a completed OCR index supersedes this page scan.
        if (this.dead || request !== this.findRequest) return [];
        if (this.texts) return this.texts;
        items = r.page;
        // The search index needs strings only. Do not pin PDF.js text
        // and a second copy of every glyph on hundreds of unseen pages.
        if (this.N <= AHEAD_ALL && !p.items) { p.items = items; p.tc = r.textContent; }
      }
      try { out.push(this.A.pageText(items, this.stats || undefined)); } catch (e) { out.push(items.items.map((x) => x.s).join(' ')); }
      if (i % 10 === 9) { bar.textContent = `읽는 중 ${Math.round(100 * (i + 1) / this.N)}%`; await new Promise((r) => setTimeout(r, 0)); }
      if (this.dead || request !== this.findRequest) return [];
      if (this.texts) return this.texts;
    }
    this.texts = out;
    return out;
  }
  resetFind() {
    this.findPaused = false;
    clearTimeout(this.findT); clearTimeout(this.hitTimer);
    this.findRequest = null;
    if (this.findQ) this.root.querySelectorAll('.hit').forEach((x) => x.remove());
    this.findQ = ''; this.hits = []; this.hitI = null;
    this.$('.rd-find-list').hidden = true; this.$('.rd-find-n').textContent = '';
    this.findN();
  }
  async find(q, preferPage, stay, nth = 0) {   // stay: only counted, the pages where they are; nth: which of preferPage's places
    if (this.dead) return;
    this.resetFind();
    q = (q || '').trim();
    if (!q) return;
    this.findQ = q;
    const list = this.$('.rd-find-list'), n = this.$('.rd-find-n');
    const request = this.findRequest = {};
    let texts;
    try { texts = await this.pageTexts(request); }
    catch {
      if (!this.dead && request === this.findRequest) { this.findRequest = null; n.textContent = '검색 실패'; }
      return;
    }
    if (this.dead || request !== this.findRequest) return;
    this.findRequest = null;
    if (this.$('.rd-find').hidden) { this.resetFind(); return; }
    const plain = hangulize(q.replace(/\s+/g, '')).toLowerCase(), sk = soft(plain);   // hanja read in Hangul (see naming.searchForm)
    const hits = []; let more = false;   // past FIND_MAX the count says so ('999곳 넘음') instead of stopping quietly
    texts.forEach((t, page) => {
      const { flat, map, han } = squeeze(t), key = han ? sk : plain;
      let i = flat.indexOf(key);
      while (i >= 0 && hits.length < FIND_MAX) {
        const a = map[i], b = map[i + key.length - 1] + 1;
        hits.push({ page, snip: t.slice(Math.max(0, a - 28), a), word: t.slice(a, b), after: t.slice(b, b + 40) });
        i = flat.indexOf(key, i + key.length);
      }
      if (i >= 0) more = true;
    });
    this.hits = hits; this.hitsMore = more;
    const seen = hits.length ? this.wordsOf(texts) : null;
    n.textContent = more ? `${FIND_MAX}곳 넘음` : hits.length ? `${hits.length}곳` : '없음';
    const lead = this.panelOver() ? 28 : 14;   // (two lines each in the column: the word stands in the first)
    list.innerHTML = hits.slice(0, 200).map((h, i) => `<button data-hit="${i}"><em>${this.pageName(h.page)}</em><span>…${mendSplit([h.snip.slice(-lead), h.word, h.after], seen).map((s, k) => k === 1 ? `<mark>${esc(s)}</mark>` : esc(s)).join('')}…</span></button>`).join('');
    if (hits.length > 200) list.insertAdjacentHTML('beforeend', `<p class="rd-find-more" style="padding:10px 14px;font-size:13px;color:var(--faint)">${more ? `${FIND_MAX}곳이 넘어` : `${hits.length}곳 가운데`} 앞 200곳만 보입니다</p>`);
    // An asynchronous scan can finish in the middle of a Pencil stroke.
    // Keep the hits available without moving or covering the active page.
    const editing = stay || this.drag || this.press || this.two;
    list.hidden = !hits.length || !!editing && this.panelOver();
    this.findN();
    for (const p of this.pages) { if (p.tl) this.paintHits(p); else if (this.o.comparison && p.canvas) this.textLayerSoon(p, this.scale); }
    if (hits.length && !editing) {
      const start = preferPage != null ? Math.max(0, hits.findIndex((h) => h.page >= preferPage)) : Math.max(0, hits.findIndex((h) => h.page >= this.current().page));
      this.gotoHit(hits[start + nth]?.page === preferPage ? start + nth : start, true, preferPage);
    }
  }
  // the paper's words, and how often each two stand side by side (for mendSplit; kept while the texts are the same)
  wordsOf(texts) {
    if (this.seen?.texts === texts) return this.seen;
    const words = new Set(), pairs = new Map();
    for (const t of texts) {
      const ws = t.split(/\s+/);
      ws.forEach((w, i) => { words.add(w); if (i) { const k = ws[i - 1] + ' ' + w; pairs.set(k, (pairs.get(k) || 0) + 1); } });
    }
    return (this.seen = { texts, words, pairs });
  }
  findN() {   // the count's name for a screen reader, and whether it can open the list (in its column the list always stands)
    const n = this.$('.rd-find-n'), list = this.$('.rd-find-list'), k = (this.hits || []).length;
    const scan = !k && n.textContent && !this.findRequest && this.o?.scan?.();   // (a scan not read yet has its words still to come: '없음' is not known)
    if (scan) n.textContent = scan.doing || '글자 읽기';
    n.disabled = k ? !this.panelOver() : !(scan && !scan.doing);
    if (k && this.panelOver()) { n.setAttribute('aria-label', `검색 결과 ${this.hitsMore ? k + '곳 넘게' : k + '곳'} ${list.hidden ? '보기' : '닫기'}`); n.setAttribute('aria-expanded', String(!list.hidden)); }
    else { n.removeAttribute('aria-label'); n.removeAttribute('aria-expanded'); }
    this.findLay();
  }
  // pressed long on such a scan: nothing to choose, so its reading is offered
  askScan() {
    const scan = this.o.scan?.(); if (!scan) return;
    if (scan.doing) this.o.toast(scan.doing); else this.o.toast('아직 글자를 읽지 않은 스캔본입니다', 6000, { label: '글자 읽기', fn: scan.read });
  }
  // what is looked for here and the hit stood at; and both again, the pages where they are (back from a paper this one cites)
  findState() { return this.findQ && !this.$('.rd-find').hidden ? { q: this.findQ, i: this.hitI } : null; }
  async findAgain({ q, i }) {
    this.$('.rd-find').hidden = false; this.$('.rd-find input').value = q; this.colFit();
    await this.find(q, null, true);
    if (this.dead || this.findQ !== q || this.hitI != null || !this.hits[i]) return;
    this.atHit(i); this.markCur(this.pages[this.hits[i].page], i);
  }
  atHit(i, keepList) {
    this.hitI = i;
    this.$('.rd-find-n').textContent = `${i + 1} / ${this.hits.length}${this.hitsMore ? '+' : ''}`;
    const over = this.panelOver(), list = this.$('.rd-find-list');
    // (between two papers side by side on a wide screen the list stands over the pages' top, not on them: it stays)
    if (over && !((keepList || this.o?.comparison || this.root.classList.contains('rd-paired')) && innerWidth >= 1000)) list.hidden = true;
    list.querySelectorAll('[data-hit]').forEach((x) => { if (Number(x.dataset.hit) !== i) { x.removeAttribute('aria-current'); return; } x.setAttribute('aria-current', 'true'); if (!list.hidden) this.inList(x); });
    this.findN();
  }
  // the reader made narrower than that (an iPad turned upright) with the list still open: it would lie over the pages, so it is put away
  listFit() {
    const wide = innerWidth >= 1000, list = this.$('.rd-find-list');
    if (this.listWide && !wide && this.panelOver()) { list.hidden = true; this.findN(); }
    this.listWide = wide;
  }
  // the list turned as far as the row stood at needs (its own scroll only: scrollIntoView would move the frames around it)
  inList(x) {
    const box = this.$('.rd-find-list'), r = x.getBoundingClientRect(), k = box.getBoundingClientRect();
    if (r.top < k.top || r.bottom > k.bottom) box.scrollTop += r.top - k.top - (box.clientHeight - r.height) / 2;
  }
  // from where to where, down the screen, nothing lies over the pages: under the list left open over them (it stays:
  // it closes when the reader goes on to a hit), above the tools at the foot and a keyboard on the screen
  clearPart() {
    const s = this.scroller.getBoundingClientRect(), v = globalThis.visualViewport, list = this.$('.rd-find-list'), l = this.panelOver() && !list.hidden && list.getBoundingClientRect();
    const from = Math.max(s.top, v ? v.offsetTop : 0, l ? l.bottom + 20 : 0);
    const foot = ['.rd-tools', '.rd-ind', '.rd-ret'].map((q) => this.$(q)?.getBoundingClientRect?.()).filter((b) => b?.height && b.top > from).map((b) => b.top);
    return [from, Math.min(s.top + s.height, v ? v.offsetTop + v.height : Infinity, ...foot)];
  }
  gotoHit(i, keepList, opened) {   // (opened: the page the paper was just opened at for this word. Its top was never read: no place to come back to)
    const h = this.hits[i]; if (!h) return;
    if (opened == null || this.current().page !== opened) this.leave();
    this.cancelFoot();
    this.atHit(i, keepList);
    this.root.querySelectorAll('.hit.cur').forEach((x) => x.classList.remove('cur'));
    const sc = this.scroller, p = this.pages[h.page], y = () => sc.scrollTop - p.top, scale = this.scale;
    let top = y(), left = sc.scrollLeft, items = p.items, went = false, looks = 0;
    // One move, to the word itself: by its box where the page's words are laid, else by its line as the page's text has it,
    // read meanwhile. The page comes first only where that cannot be told (a scan, a page not sized yet) or takes over 0.3 s.
    // The words then laid (waited for, 3 seconds more) move it again only if the word is not in sight. Never under a finger
    // or a Pencil, after a manual pan, or once another jump has taken precedence.
    const come = () => {
      if (this.dead || this.hits?.[i] !== h || this.hitI !== i || this.scale !== scale ||
          this.drag || this.press || this.two || Math.abs(y() - top) > 2 || Math.abs(sc.scrollLeft - left) > 2) return;
      const target = this.markCur(p, i), r = target ? target.getBoundingClientRect() : !went && p.sized && this.hitLine(p, items, i);
      if (r) {
        const s = sc.getBoundingClientRect(), x = this.columnForBox(sc.scrollLeft + r.left - s.left, r.width), [from, to] = this.clearPart();
        if (x != null) sc.scrollLeft = x;
        if (!went || r.top < from || r.bottom > to) sc.scrollTop += r.top - from - Math.max(0, to - from) * 0.35;
        if (target) return;
        went = true;
      } else if (!went && (items || !p.sized || looks === 10)) { this.scrollToPage(h.page, 0, false); went = true; }
      else if (!looks) pageItems(this.doc, h.page, p.pdfPage).then((d) => { items = d.page; }, () => { /* its page, then */ });
      top = y(); left = sc.scrollLeft;   // (a page laid anew has not been moved by hand)
      if (looks++ < 30) this.hitTimer = setTimeout(come, went ? 150 : 30);
    };
    come();
  }
  // where hit i will stand on the screen once its page p is drawn, by the page's text alone; nothing for a scan
  hitLine(p, items, i) {
    const found = items && this.hitsIn(items), h = found?.[nthOn(this.hits, i, found)];
    if (!h) return null;
    const { x, y, h: height, w, s } = items.items[h.at[2 * h.a]], k = p.ch / items.H, box = p.el.getBoundingClientRect();
    return { top: box.top + (y - height) * k, bottom: box.top + y * k, left: box.left + (x + w * h.at[2 * h.a + 1] / (s.length || 1)) * k, width: height * k };
  }
  // a page's hits, as find() counts them: in the letters of pageText (analyze.pageTextParts — no running head or foot, no
  // raised note marker), in its order; each hit's boxes carry its number on the page (data-h), and a box out of sight (cut
  // off by 여백 맞춤) is not drawn. A scanned page's words (OCR) are searched as laid.
  pageHits(p) { return p.tl && p.spans && p.items ? this.hitsIn(p.items) : null; }
  hitsIn(page) {
    const parts = this.A?.pageTextParts?.(page, this.stats || undefined);
    if (!parts) return null;
    let T = ''; const at = [];
    for (const [k, a, b] of parts) {
      const s = page.items[k].s;
      for (let j = a; j < b; j++) { T += s[j]; at.push(k, j); }
      T += ' '; at.push(-1, -1);
    }
    const { flat, map, han } = squeeze(T);
    const plain = hangulize(this.findQ.replace(/\s+/g, '')).toLowerCase(), key = han ? soft(plain) : plain;
    const out = [];
    if (!key) return out;
    for (let i = flat.indexOf(key); i >= 0; i = flat.indexOf(key, i + key.length)) {
      const a = map[i], b = map[i + key.length - 1];
      out.push({ a, b, snip: T.slice(Math.max(0, a - 28), a), at });
    }
    out.T = T;
    return out;
  }
  paintHits(p) {
    p.el.querySelectorAll('.hit').forEach((x) => x.remove());
    p.hitList = null;
    if (!this.findQ || !p.tl) return;
    const ph = this.pageHits(p);
    if (ph) {
      const layer = this.overlay(p,'pg-hits'), vb = this.visBox(p), pr = { w: p.cw || 1, h: p.ch || 1 };
      ph.forEach((h, n) => {
        // (the hit's letters, span by span: one range for each run in one span)
        const runs = [];
        for (let t = h.a; t <= h.b; t++) {
          const k = h.at[2 * t], j = h.at[2 * t + 1]; if (k < 0) continue;
          const last = runs[runs.length - 1];
          if (last && last.k === k && last.j1 === j) last.j1 = j + 1; else runs.push({ k, j0: j, j1: j + 1 });
        }
        const rects = [];
        for (const r of runs) {
          const sp = p.spans[r.k], tn = sp && sp.firstChild;
          if (!tn || tn.nodeType !== 3 || sp.cutOff || !sp.isConnected) continue;
          const rg = document.createRange(); rg.setStart(tn, Math.min(r.j0, tn.length)); rg.setEnd(tn, Math.min(r.j1, tn.length));
          rects.push(...rg.getClientRects());
        }
        for (const b of rects.length ? this.rectsFor(null, p, rects) : []) {
          const cx = (b[0] + b[2] / 2) * pr.w, cy = (b[1] + b[3] / 2) * pr.h;
          if (cx < vb.x0 || cx > vb.x1 || cy < vb.y0 || cy > vb.y1) continue;   // (never a box where the page is cut off)
          const x = el('i', 'hit');
          x.dataset.h = n;
          x.style.left = (b[0] * 100) + '%'; x.style.top = (b[1] * 100) + '%'; x.style.width = (b[2] * 100) + '%'; x.style.height = (b[3] * 100) + '%';
          layer.appendChild(x);
        }
      });
      p.hitList = ph;
      if (this.hits && this.hits[this.hitI] && this.hits[this.hitI].page === p.n) this.markCur(p, this.hitI);
      return;
    }
    const plain = hangulize(this.findQ.replace(/\s+/g, '')).toLowerCase();
    const nodes = []; let flat = ''; const map = []; let han = false;
    const w = document.createTreeWalker(p.tl, NodeFilter.SHOW_TEXT);
    let nth = 0;
    while (w.nextNode()) { const t = w.currentNode; nodes.push(t); const s = t.data, src = HAS_HAN.test(s) ? (han = true, searchForm(s)) : s; for (let i = 0; i < s.length; i++) { if (!/\s/.test(s[i])) { flat += src[i].toLowerCase(); map.push([t, i]); } } }
    if (han) flat = soft(flat);   // a page with hanja: compared as naming.searchForm does
    const key = han ? soft(plain) : plain;
    const layer = this.overlay(p,'pg-hits');
    let i = flat.indexOf(key);
    while (i >= 0) {
      const [n0, o0] = map[i], [n1, o1] = map[i + key.length - 1];
      const r = document.createRange(); r.setStart(n0, o0); r.setEnd(n1, o1 + 1);
      for (const b of this.rectsFor(r, p)) {
        const x = el('i', 'hit');
        x.dataset.h = nth;
        x.style.left = (b[0] * 100) + '%'; x.style.top = (b[1] * 100) + '%'; x.style.width = (b[2] * 100) + '%'; x.style.height = (b[3] * 100) + '%';
        layer.appendChild(x);
      }
      i = flat.indexOf(key, i + key.length); nth++;
    }
  }
  // the boxes of hit i on its page, marked as the current one; null when it has none on the page (out of sight)
  markCur(p, i) {
    if (!this.hits[i] || !p) return null;
    const want = nthOn(this.hits, i, p.hitList);
    let target = null;
    p.el.querySelectorAll('.hit').forEach((x) => { const on = Number(x.dataset.h) === want; x.classList.toggle('cur', on); if (on && !target) target = x; });
    return target;
  }
}
