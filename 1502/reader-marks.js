// The reader's marks (part of the Reader, reader.js): the closed paper at the end and its pen marks, 넘겨 보기 through the
// marked passages, the marks drawn on the pages, the highlighter dots, 되돌리기 and 지우기, and marks added or changed.
import { brief } from './naming.js';
import { HL, HL_NAMES, ICON, LIGHT_HL, LIGHT_NOTE, UL, UL_NAMES, clamp, covers, el, esc, gradeSVG, isMark, penDraw, readOrder } from './reader.js';

export class ReaderMarks {
  // the end comes into view: the closed paper settles in, once; its small cover is made from the first page a little before
  watchEnd() {
    const show = () => { if (this.endEl) this.endEl.classList.add('shown'); };
    if (!('IntersectionObserver' in window)) { show(); this.endCover(); return; }
    this.endNear = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { this.endNear.disconnect(); this.endCover(); } }, { root: this.scroller, rootMargin: '0px 0px 150% 0px' });
    // (its marks are in the Tab order only while they are in view: from the first page Tab would leap over the whole paper)
    this.endSeen = new IntersectionObserver((es) => {
      const on = es[es.length - 1].isIntersecting;
      if (on) show();
      this.endEl.querySelectorAll('[data-star]').forEach((b) => { b.tabIndex = on ? 0 : -1; });
    }, { root: this.scroller, rootMargin: '0px 0px -9% 0px' });
    this.endNear.observe(this.endEl); this.endSeen.observe(this.endEl);
  }
  async endCover() {
    const p = this.pages[0], img = this.endEl && this.endEl.querySelector('.ec-pg img');
    if (!p || !img) return;
    for (let i = 0; i < 40 && !p.snap && !this.dead; i++) {   // the first page's small picture: kept already, or made now
      if (!p.busy && !p.snapping) await this.picture(p);
      if (!p.snap) await new Promise((r) => setTimeout(r, 200));
    }
    if (this.dead || !p.snap) return;
    let src = p.snap;
    const bx = p.snapBox;
    if (bx && (bx.x0 > 0 || bx.y0 > 0 || bx.x1 < 1 || bx.y1 < 1)) {   // (a picture of the part seen only: the whole page made for the cover)
      let c;
      try {
        const pg = p.pdfPage || await this.doc.getPage(1);
        if (this.dead) return;
        const vp = pg.getViewport({ scale: this.previewScale(pg.getViewport({ scale: 1 })) });
        c = document.createElement('canvas');
        c.width = Math.max(1, Math.floor(vp.width));
        c.height = Math.max(1, Math.floor(vp.height));
        const ctx = c.getContext('2d', { alpha: false });
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, c.width, c.height);
        const task = pg.render({ canvasContext: ctx, viewport: vp });
        if (!await this.waitForRaster(this, 'coverTask', c, task) || this.dead) return;
        const encoded = new Promise(resolve => c.toBlob(resolve, 'image/jpeg', 0.75));
        c.width = c.height = 0;
        const blob = await encoded;
        if (blob && !this.dead) src = this.endUrl = URL.createObjectURL(blob);
      } catch { /* Keep the existing cropped preview. */ }
      finally { if (c) c.width = c.height = 0; }
    }
    if (this.dead) return;
    img.onload = () => { img.hidden = false; requestAnimationFrame(() => img.classList.add('in')); };
    img.src = src;
  }
  // the mark on the small cover: drawn stroke by stroke when chosen at the end, put in place otherwise; a star added is drawn
  // beside those there, one taken away lifts off, another kind of mark replaces them once they have gone
  paintEnd(v, draw) {
    const m = this.endEl && this.endEl.querySelector('.end-mark');
    const was = this.endV || 0;
    if (!m || was === v) return;
    this.endV = v;
    m.dataset.g = v;
    const tok = (this.endTok = (this.endTok || 0) + 1);
    const gone = (x) => { x.classList.add('out'); setTimeout(() => x.remove(), 200); };
    const put = (n) => m.insertAdjacentHTML('beforeend', draw ? penDraw(n) : gradeSVG(n));
    const live = [...m.querySelectorAll('svg:not(.out)')];
    if (was > 0 && v > 0) { if (v < was) live.slice(v).forEach(gone); else put(v - was); return; }
    live.forEach(gone);
    if (!v) return;
    if (!live.length || !draw) { put(v); return; }
    setTimeout(() => { if (this.endTok === tok && !this.dead) put(v); }, 190);
  }
  setStars(v, draw = false) {
    this.stars = v;
    if (!this.endEl) return;
    this.endEl.querySelectorAll('[data-star]').forEach((b) => { const n = Number(b.dataset.star); const on = n < 0 ? v === n : v > 0 && n <= v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    this.paintEnd(v, draw);
    // the same mark on the first page, top right, as on the printed cover
    const p0 = this.pages[0];
    if (p0) { let c = p0.el.querySelector('.pg-cover'); if (!c) { c = el('div', 'pg-cover'); p0.el.appendChild(c); } c.innerHTML = gradeSVG(v); c.dataset.g = v; }
  }
  /* ---------------- only the marked passages, one after another ---------------- */
  walkStart() {
    if (!this.listMarks().length) { this.o.toast && this.o.toast('아직 표시한 곳이 없습니다'); return; }
    this.clearSel(); this.hidePop();
    this.walking = true; this.walkColor = null;
    this.root.classList.add('walking'); this.$('.rd-walk').hidden = false;
    this.walkBuild(); this.cjFit(); this.lay('walk', true, () => this.walkStop());
    const c = this.current(true);
    const i = this.walkList.findIndex((m) => m.p > c.page || (m.p === c.page && m.rects[0][1] >= c.y - 0.02));
    this.walkGo(i < 0 ? 0 : i);
  }
  walkBuild() {
    const all = this.listMarks().sort(readOrder);
    const kinds = [...new Set(all.map((m) => m.kind + m.color))];
    if (this.walkColor && !kinds.includes(this.walkColor)) this.walkColor = null;
    this.walkList = this.walkColor ? all.filter((m) => m.kind + m.color === this.walkColor) : all;
    // (each filter says its colour and how many: '노랑 형광펜 3개' — two of them alike, '이 색 형광펜만', said nothing apart)
    const cname = (k) => { const ul = k.startsWith('ul'), c = k.slice(2), i = (ul ? UL : HL).indexOf(c); return `${i >= 0 ? (ul ? UL_NAMES : HL_NAMES)[i] + ' ' : ''}${ul ? '밑줄' : '형광펜'}`; };
    const count = (k) => all.filter((m) => m.kind + m.color === k).length;
    this.$('.rd-walk .wcolors').innerHTML = kinds.length > 1 ? kinds.map((k) => { const ul = k.startsWith('ul'), c = k.slice(2), nm = `${cname(k)} ${count(k)}개`; return `<button type="button" data-wc="${k}" class="${this.walkColor === k ? 'on' : ''}" style="--c:${c}" aria-label="${esc(nm)}만 넘겨 보기" title="${esc(nm)}" aria-pressed="${this.walkColor === k}"><i class="${ul ? 'uw' : 'sw'}"></i></button>`; }).join('') : '';
  }
  walkNear(cur) {   // keep the passage, or the next one in reading order (including on the same line)
    if (!cur) return 0;
    const same = cur.id == null ? -1 : this.walkList.findIndex((m) => m.id === cur.id);
    if (same >= 0) return same;
    const i = this.walkList.findIndex((m) => readOrder(m, cur) >= 0);
    return i < 0 ? this.walkList.length - 1 : i;
  }
  walkRefresh() {   // update the controls after local or incoming changes without moving the paper
    if (!this.walking) return;
    const cur = this.walkList[this.walkI];
    this.walkBuild();
    const i = this.walkList.findIndex((m) => cur && m.id === cur.id);
    if (i < 0) this.walkStop();   // don't count an unseen neighbour as already read
    else this.walkShow(i, false);
  }
  walkGo(i) { this.walkShow(i, true); }
  walkShow(i, move) {
    const n = this.walkList.length; if (!n) return;
    this.walkI = clamp(i, 0, n - 1);
    const m = this.walkList[this.walkI];
    if (move) { this.leave(); this.scrollToPage(m.p, m.rects[0][1], true, m.rects[0]); this.flash(m.id); }
    this.$('.rd-walk .wn').innerHTML = `<b>${this.walkI + 1} / ${n}</b><small>${esc(this.pageName(m.p))}</small>`;
    this.$('.rd-walk [data-w="prev"]').disabled = this.walkI === 0;
    this.$('.rd-walk [data-w="next"]').disabled = this.walkI === n - 1;
  }
  walkStop() { this.walking = false; this.lay('walk', false); this.root.classList.remove('walking'); this.$('.rd-walk').hidden = true; this.cjFit(); this.cjPaint(); }

  marks() { return this.allMarks.filter((m) => !m.del); }
  // the 표시: every mark but the light orange highlighter (isMark) — what the 표시 list counts and shows, 모두 복사 copies and
  // 넘겨 보기 walks through; the orange is drawn, kept, synced, exported and erased like the others
  listMarks() { return this.allMarks.filter(isMark); }
  // (12.13) each page's marks are drawn anew only when they changed (a stroke redrew every page's: ~600 marks, every mark's
  // boxes made again at each lift); what was drawn is noted on the layer itself (a page laid anew has a new one)
  drawAllMarks(local = false) {
    // Local edits replace mark objects. A fresh layout or remote list still
    // checks every layer, including layers rebuilt while a document was open.
    const previous = local && (this.byPage || new Map());
    const by = this.byPage = new Map();
    for (const m of this.allMarks) { if (m.del) continue; const a = by.get(m.p); if (a) a.push(m); else by.set(m.p, [m]); }
    const paint = (p, list) => {
      const layer = list.length ? this.overlay(p,'pg-marks') : p.el.querySelector('.pg-marks');
      if (!layer) return;
      const key = list.map((m) => `${m.id}:${m.t}:${m.kind}:${m.color}:${m.rects.length}`).join(' ');
      if (!previous && layer._mk === key) return;
      this.drawMarks(p, list, layer); layer._mk = key;
    };
    if (!previous) {
      for (const p of this.pages) paint(p, by.get(p.n) || []);
      return;
    }
    for (const [n, list] of by) {
      const old = previous.get(n);
      if (old && list.length === old.length && list.every((m,i) => m === old[i])) {
        by.set(n, old); // Keep the magnifier's index for an untouched page.
        continue;
      }
      if (Number.isInteger(n) && this.pages[n]?.n === n) paint(this.pages[n], list);
    }
    // A page that lost its last mark is absent from the new map.
    for (const n of previous.keys()) {
      if (Number.isInteger(n) && !by.has(n) && this.pages[n]?.n === n) paint(this.pages[n], []);
    }
  }
  // The page box reserves all layout space. Add absolute overlays only
  // when there are marks, citations, a selection or search results.
  overlay(p, name) {
    return p.el.querySelector('.' + name) || p.el.appendChild(el('div', name));
  }
  drawMarks(p, list, layer = this.overlay(p,'pg-marks')) {
    layer.querySelectorAll('.mk:not(.sel):not(.pre), .mk-g').forEach((x) => x.remove());   // (what is chosen stays)
    layer._mk = null;
    const groups = new Map();   // highlighter boxes of one colour share one translucent layer: strokes over strokes stay one coat
    for (const m of list || this.marks()) {
      if (m.p !== p.n) continue;
      let host = layer;
      if (m.kind === 'hl') { host = groups.get(m.color); if (!host) { host = el('div', 'mk-g'); groups.set(m.color, host); layer.appendChild(host); } }
      for (const r of m.rects) {
        const d = el('i', 'mk ' + m.kind);
        d.dataset.id = m.id;
        d.style.left = (r[0] * 100) + '%'; d.style.top = (r[1] * 100) + '%'; d.style.width = (r[2] * 100) + '%'; d.style.height = (r[3] * 100) + '%';
        d.style.setProperty('--c', m.color);
        host.appendChild(d);
      }
    }
  }
  changed() {
    this.walkRefresh();
    this.drawAllMarks(true);
    this.markCount();
    if (!this.$('.rd-panel').hidden && this.tab === 'marks') this.showTab('marks');
    this.o.onMarks && this.o.onMarks(this.allMarks.slice());
  }
  markCount() { const n = this.listMarks().length, b = this.$('.rd-panel .seg [data-tab="marks"]'); if (b) b.textContent = n ? `표시 ${n}` : '표시'; const w = this.$('.rd-tools [data-walk]'); if (w) w.hidden = !n; this.cjBuild(); }
  /* ---------------- the next pen mark: what the Pencil will draw, shown before its first stroke ---------------- */
  // (a finger's underline, then the Pencil: the stroke goes on underlining. The chip says so, and in what colour — pressed,
  // the same colours the selection bar offers; choosing one sets the next stroke alone and marks no text)
  penName() {
    const ul = this.lastMark === 'ul';
    const list = ul ? UL : HL, i = list.indexOf(ul ? this.ulColor : this.hlColor);
    const c = i < 0 ? '' : ul ? UL_NAMES[i] : i === HL.length - 1 ? '주황' : HL_NAMES[i];
    return `${c ? c + ' ' : ''}${ul ? '밑줄' : '형광펜'}`;
  }
  penPaint() {
    const b = this.$ && this.$('.rd-pen'); if (!b) return;
    const ul = this.lastMark === 'ul', name = this.penName(), c = ul ? this.ulColor : this.hlColor;
    b.innerHTML = `<i class="pen-sw ${ul ? 'ul' : 'hl'}" style="--c:${esc(c)}"></i><span class="pen-tx">펜 · ${esc(name)}</span>`;
    if (b.setAttribute) {
      b.setAttribute('aria-label', `펜 · ${name} · 색 고르기`);
      b.title = `다음 펜 표시: ${name} · 누르면 색을 고릅니다`;
    }
  }
  penPalette(btn) {
    const b = btn && btn.getBoundingClientRect ? btn : this.$('.rd-pen'); if (!b) return;
    const pop = this.$('.rd-pop'); if (!pop) return;
    const ul = this.lastMark === 'ul';
    pop.classList.add('slim');
    pop.innerHTML = `<div class="pop-row pal">${HL.map((c, i) => `<button type="button" data-mk="hl" data-c="${c}" class="pd ${!ul && c === this.hlColor ? 'on' : ''}" style="--c:${c}" aria-label="형광펜 ${HL_NAMES[i]}" title="형광펜 ${HL_NAMES[i]}"${!ul && c === this.hlColor ? ' aria-pressed="true"' : ''}><i></i></button>`).join('')}<span class="sep"></span>${UL.map((c, i) => `<button type="button" data-mk="ul" data-c="${c}" class="pl ${ul && c === this.ulColor ? 'on' : ''}" style="--c:${c}" aria-label="밑줄 ${UL_NAMES[i]}" title="밑줄 ${UL_NAMES[i]}"${ul && c === this.ulColor ? ' aria-pressed="true"' : ''}><i></i></button>`).join('')}</div>${LIGHT_NOTE}`;
    pop.onclick = (e) => {
      const x = e.target && e.target.closest && e.target.closest('button[data-mk]'); if (!x) return;
      const kind = x.dataset.mk, c = x.dataset.c;
      if (kind === 'ul' ? !UL.includes(c) : kind === 'hl' ? !HL.includes(c) : true) return;
      if (kind === 'ul') this.ulColor = c; else this.hlColor = c;
      this.lastMark = kind;
      this.o.onPrefs && this.o.onPrefs({ hl: this.hlColor, ul: this.ulColor, last: this.lastMark });
      this.penPaint(); this.hidePop();
    };
    this.showPop('pen', b.getBoundingClientRect(), true);
    if (b.setAttribute) b.setAttribute('aria-expanded', 'true');
  }
  /* ---------------- a dot for each highlighter colour beside 넘겨 보기: pulled up or down, to its nearest highlight ---------------- */
  // One dot for each highlighter colour this paper has (in the palette's order; the light orange is no 표시 and has none,
  // underlines neither): pulled up, to the nearest of that colour above where the reading is; pulled down — or tapped — to
  // the nearest below; brought to the reading line as 넘겨 보기 brings them. (While pulled the dot stretches that way — never
  // toward a side with no more of its colour.) With a dot focused, ↑ and ↓ do the same, Enter and Space go to the next. Where the reading is: the last mark gone to, while the pages still stand where that
  // left them (so marks on one line, or one near the end the pages cannot bring up to the line, are each reached in turn);
  // else the reading line (30 % down, as current() takes it).
  cjBuild() {
    const box = this.$('.rd-cj'); if (!box) return;
    const ms = this.listMarks().filter((m) => m.kind === 'hl' && m.rects && m.rects[0]).sort(readOrder);
    const by = new Map();
    for (const m of ms) { const c = String(m.color || '').toUpperCase(); if (HL.includes(c) && c !== LIGHT_HL) by.set(c, (by.get(c) || 0) + 1); }
    this.cjAll = ms; this.cjIdx = new Map(ms.map((m, i) => [m.id, i]));
    const cols = HL.filter((c) => by.has(c));
    const key = cols.map((c) => c + by.get(c)).join(), first = this.cjKey === undefined;
    if (key !== this.cjKey) {
      this.cancelColorDrag?.();   // the former button is about to be removed
      this.cjKey = key;
      box.innerHTML = cols.map((c) => { const nm = `${HL_NAMES[HL.indexOf(c)]} 형광펜 ${by.get(c)}개`; return `<button type="button" class="cj-dot" data-c="${c}" style="--c:${c}" aria-label="${nm}: 위로 끌면 이전, 아래로 끌면 다음" aria-keyshortcuts="ArrowUp ArrowDown" title="${nm} · 위로 끌면 이전, 아래로 끌면 다음"><i></i></button>`; }).join('')
        + (cols.length ? `<button type="button" class="cj-fold" aria-label="접기" title="접기">${ICON.down}</button>` : '');
      // folded: one small button in the tools — the colours as up to three overlapping dots — that opens the row again
      const pal = this.$('.rd-tools [data-cjpal]');
      pal.querySelector('.pal').innerHTML = cols.slice(0, 3).map((c) => `<i style="--c:${c}"></i>`).join('');
      pal.title = `색 ${cols.length}개 펼치기`; pal.setAttribute('aria-label', pal.title);
      box.hidden = !cols.length; this.$('.rd-tools').classList.toggle('cj-on', !!cols.length);
      this.cjFit(first || !this.undoStack?.length);   // (or its marks have come, read or from another device: nothing is being marked)
    }
    this.cjPaint();
  }
  // where the columns and the tools stand (app.css) — place: settled anew, as the paper opens and when its width or the tabs
  // change, never while it is being marked. .tools-up (1000 px): the tools in the head, where nothing floats over the pages;
  // .wide: the pages have those 1000 px themselves, and the columns beside them; .named (1280): the head's buttons by name, while
  // the open papers' names keep 102 px each (a case number whole); .crowd: 읽기 | 나란히 one small button, for their sake, and
  // .packed: − + in the page's window only (snugFit). With the tools the dots, as long as they fit there; then the tools' names are let
  // go, or (a phone) the dots take a row of their own above the tools; only past that do they scroll sideways
  cjFit(place) {
    const t = this.$('.rd-tools'), box = this.$('.rd-cj'); if (!t || !box) return;
    const w = this.root.clientWidth, root = this.root.classList;
    root.remove('cj-row'); t.classList.remove('cj-row', 'cj-folded');
    if (place) {
      this.room = this.$('.rd-body')?.clientWidth ?? w;
      root.toggle('tools-up', w >= 1000); root.toggle('wide', this.room >= 1000); root.toggle('named', w >= 1280); root.remove('crowd', 'packed');
      this.headFit();
      root.remove('snug');
      if (this.namesCut()) root.remove('named');
      if (this.namesCut()) root.add('crowd');
    }
    t.classList.toggle('cj-tight', w >= 1000 && !root.contains('named'));
    this.snugFit();
    // (a pill: kept clear of the page card at the right, on both sides so it stays centred)
    const ind = this.$('.rd-ind'); this.root.style.setProperty('--cj-room', 2 * ((ind && ind.offsetWidth) || 0) + 2 * 24 + 'px');
    if (box.hidden || !box.clientWidth) { box.classList.remove('more'); return; }
    if (box.scrollWidth > box.clientWidth + 1) {
      // (a phone: their own row — or, folded away there, the one small button that opens it; beside the tools the fold is not used)
      if (w <= 640) { t.classList.add('cj-row'); if (this.cjFold) t.classList.add('cj-folded'); else root.add('cj-row'); } else t.classList.add('cj-tight');
    }
  }
  namesCut() {
    const strip = this.$('.rd-tabs');
    return this.root.classList.contains('tools-up') && (!!strip && strip.scrollWidth > strip.clientWidth + 8 || [...this.root.querySelectorAll('.rd-tabs span')].some((s) => s.clientWidth < Math.min(s.scrollWidth, 102)));
  }
  // what comes into the head while one reads (읽던 쪽으로, a colour's dot) takes its room from the names: short of it, .snug has it
  // small — ↩ 3쪽, the dots close together, ✕ on the open paper's tab only. If that is not enough .crowd stays until the head is
  // settled anew, and − + come back as soon as there is room
  snugFit() {
    const r = this.root.classList; r.remove('snug', 'packed');
    for (const c of ['snug', ...(r.contains('named') ? [] : ['crowd', 'packed'])]) if (this.namesCut()) r.add(c);
  }
  // what floats over the pages of a narrow reader stands in the head of a wide one, its search in the column beside them
  headFit() {
    const head = this.$('.rd-top'), pn = this.$('.rd-panel'), f = this.$('.rd-find'); if (!head || !pn) return;
    const up = this.root.classList.contains('tools-up'), wide = !this.panelOver();
    for (const [x, by] of [['.rd-ret', '.rd-tools'], ['.rd-walk', '.rd-acts']]) {
      const e = this.$(x); if ((e.parentNode === head) !== up) (up ? head : this.root).insertBefore(e, this.$(up ? by : '.rd-pop'));
    }
    const at = document.activeElement, moved = (f.parentNode === pn) !== wide, had = moved && f.contains(at);
    if (moved) {
      if (wide) pn.append(f); else this.root.insertBefore(f, this.$('.rd-body'));
      const l = f.querySelector('.rd-find-list'); l.hidden = !wide || !l.childElementCount; this.findN();   // (never left over the pages of an iPad turned upright)
    }
    this.colFit();
    if (had) at.focus({ preventScroll: true });   // (once its column is there to be seen)
  }
  // the dots' own row folded away or opened again (only while they need that row); the choice is kept on this device
  cjSetFold(v) {
    const t = this.$('.rd-tools'); if (!t) return;
    const had = document.activeElement && document.activeElement.closest && document.activeElement.closest('.cj-fold, [data-cjpal]');
    this.cjFold = !!v;
    this.o.onPrefs && this.o.onPrefs({ cjFold: this.cjFold });
    if (!t.classList.contains('cj-row')) return;
    // (the change of height eased, as the dots go and come — the classes alone, no layout read: it starts from where it is)
    t.classList.add('cj-anim'); this.root.classList.add('cj-anim');
    clearTimeout(this.cjAnimT); this.cjAnimT = setTimeout(() => { t.classList.remove('cj-anim'); this.root.classList.remove('cj-anim'); }, 320);
    t.classList.toggle('cj-folded', this.cjFold); this.root.classList.toggle('cj-row', !this.cjFold);
    if (had) { const f = this.cjFold ? t.querySelector('[data-cjpal]') : t.querySelector('.rd-cj .cj-dot'); if (f) f.focus({ preventScroll: true }); }
  }
  // a dot pulled: about 10 px up or down decides the way (less is a tap); sideways, a strip too full for its dots scrolls
  cjWire() {
    const box = this.$('.rd-cj');
    let g = null;
    const STEP = 10;
    const reset = (d) => { d.el.classList.remove('pull'); d.el.style.removeProperty('--st'); d.el.style.removeProperty('--sy'); };
    this.cancelColorDrag = () => {
      if (!g) return null;
      const d = g; g = null; reset(d);
      try { if (d.el.hasPointerCapture?.(d.pid)) d.el.releasePointerCapture(d.pid); } catch {}
      return d;
    };
    box.addEventListener('pointerdown', (e) => {
      const el = e.target.closest('.cj-dot');
      if (g && e.isPrimary && e.pointerType === g.type) this.cancelColorDrag();
      if (!el || g || (e.pointerType === 'mouse' && e.button !== 0)) return;
      e.preventDefault();   // (no text chosen, no focus ring from a finger; the page does not move: touch-action none)
      // (as far as it stretches: to the edge of its own row, at most 10 px each way)
      const most = Math.max(4, Math.min(10, (el.clientHeight - el.firstElementChild.offsetHeight) / 2));
      g = { el, c: el.dataset.c, pid: e.pointerId, type: e.pointerType, x: e.clientX, y: e.clientY, sl: box.scrollLeft, dir: 0, side: false, most };
      try { el.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    });
    box.addEventListener('pointermove', (e) => {
      if (!g || e.pointerId !== g.pid) return;
      e.preventDefault();
      const dx = e.clientX - g.x, dy = e.clientY - g.y;
      if (!g.dir && !g.side && Math.abs(dx) > STEP && Math.abs(dx) > Math.abs(dy)) g.side = box.scrollWidth > box.clientWidth + 1 || 'no';
      if (g.side) { if (g.side === true) box.scrollLeft = g.sl - dx; return; }
      g.dir = Math.abs(dy) >= STEP ? Math.sign(dy) : 0;
      const ok = g.dir && !g.el.classList.contains(g.dir < 0 ? 'no-up' : 'no-dn');
      const st = ok ? Math.min(g.most, Math.abs(dy) - STEP / 2) : 0;
      g.el.classList.toggle('pull', !!st);
      g.el.style.setProperty('--st', st + 'px'); g.el.style.setProperty('--sy', (g.dir * st / 2) + 'px');
    });
    const up = (e, cancel) => {
      if (!g || e.pointerId !== g.pid) return;
      const d = this.cancelColorDrag();
      if (cancel || d.side) return;
      this.cjGo(d.c, d.dir || 1);   // (a tap: the next)
    };
    box.addEventListener('pointerup', (e) => up(e, false));
    box.addEventListener('pointercancel', (e) => up(e, true));
    // A transfer from a child to the button is normal; only the actual
    // control's lost capture ends the interrupted gesture.
    box.addEventListener('lostpointercapture', (e) => {
      if (g && e.pointerId === g.pid && e.target === g.el && !g.el.hasPointerCapture?.(g.pid)) up(e, true);
    });
    box.addEventListener('keydown', (e) => {
      const el = e.target.closest && e.target.closest('.cj-dot'); if (!el || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') || e.altKey || e.metaKey || e.ctrlKey) return;
      e.preventDefault(); e.stopPropagation();
      this.cjGo(el.dataset.c, e.key === 'ArrowUp' ? -1 : 1);
    });
  }
  cjFrom() {   // where the reading is: { i } the index (in cjAll) of the mark last gone to, or { page, f } the reading line
    const a = this.cjAnchor;
    if (a && this.cjIdx && this.cjIdx.has(a.id) && a.ph === this.pagesEl.style.height && Math.abs(this.scroller.scrollTop - a.rest) <= 6 || a && a.going && this.cjIdx && this.cjIdx.has(a.id)) return { i: this.cjIdx.get(a.id) };
    this.cjAnchor = null;
    if (this.scroller.scrollTop <= 1) return { page: 0, f: -1 };   // (at the very top: every mark is below, the first one too)
    return this.readingAt();
  }
  cjFind(c, dir, from) {
    const ms = this.cjAll || [], E = 0.003;
    const at = (m) => from.i != null ? this.cjIdx.get(m.id) - from.i : m.p !== from.page ? m.p - from.page : Math.abs(m.rects[0][1] - from.f) <= E ? 0 : m.rects[0][1] - from.f;
    const same = (m) => String(m.color || '').toUpperCase() === c;
    if (dir > 0) { for (const m of ms) if (same(m) && at(m) > 0) return m; return null; }
    for (let k = ms.length - 1; k >= 0; k--) if (same(ms[k]) && at(ms[k]) < 0) return ms[k];
    return null;
  }
  cjGo(c, dir) {
    if (!this.pages.length) return;
    const m = this.cjFind(c, dir, this.cjFrom()); if (!m) return;
    this.clearSel();
    const rest = this.scrollToPage(m.p, m.rects[0][1], true, m.rects[0]); this.flash(m.id);
    // (going: still on the way there; the first scroll end that settles it checks it against where it came to rest)
    this.cjAnchor = { id: m.id, rest, ph: this.pagesEl.style.height, going: true };
    this.cjPaint();
  }
  cjSettle() {   // the pages have stopped: a mark gone to stays the place only if they rest where it left them
    this.slipAway();
    const a = this.cjAnchor;
    if (a && a.going) { a.going = false; if (Math.abs(this.scroller.scrollTop - a.rest) > 6) this.cjAnchor = null; }   // (taken elsewhere on the way)
    this.cjPaint();
  }
  cjPaint() {
    const box = this.$('.rd-cj'); if (!box || box.hidden) return;
    const from = this.cjFrom();
    for (const b of box.querySelectorAll('.cj-dot')) {
      const u = !this.cjFind(b.dataset.c, -1, from), d = !this.cjFind(b.dataset.c, 1, from);
      if (b.classList.contains('no-up') !== u) b.classList.toggle('no-up', u);
      if (b.classList.contains('no-dn') !== d) b.classList.toggle('no-dn', d);
    }
  }
  remember(entries) {   // [id, the mark as it was (null: it did not exist)] for one change, or { memo: its id } for a memo kept (back: deleted)
    if (!entries.memo && !entries.length) return;
    this.undoStack.push(entries);
    if (this.undoStack.length > 80) this.undoStack.shift();
    this.paintUndo();
  }
  paintUndo() { const b = this.$('.rd-tools [data-undo]'); if (b && b.hidden !== !this.undoStack.length) { b.hidden = !this.undoStack.length; this.cjFit(); } }   // (its coming and going changes the room for the colour dots)
  undo() {
    if (this.coming) return;   // (a memo is on its way back)
    let e;   // (a memo deleted since, or back since, is nothing to take back)
    while ((e = this.undoStack.at(-1))?.memo && e.memo !== this.slip?.id && this.memos && !e.back !== this.memos.some((m) => m.id === e.memo)) this.undoStack.pop();
    if (e?.back) this.coming = Promise.resolve(this.undoStack.pop().back()).then(() => this.loadMemos()).finally(() => { this.coming = null; });
    else if (e?.memo) this.slipDrop(e.memo, true, true);
    else if (this.undoStack.pop()) this.unchange(e);
    this.paintUndo();
  }
  // one change taken back by name (the 되돌리기 of the notice that said it: '표시 3개를 지웠습니다') — not whatever was done
  // last, so a mark drawn since stays; and a mark changed again since is left as it is now
  undoThis(e) {
    const i = this.undoStack.indexOf(e); if (i < 0) return;   // (taken back already)
    this.undoStack.splice(i, 1);
    this.unchange(e, true);
  }
  unchange(e, careful) {
    const now = Date.now(), at = new Map(this.allMarks.map((m,i) => [m.id,i]));
    for (const [id, prev] of e) {
      const i = at.get(id) ?? -1;
      if (careful && i >= 0 && !this.allMarks[i].del && prev) continue;   // (back since, or drawn anew: kept)
      const t = Math.max(now, (this.allMarks[i]?.t || 0) + 1);
      const v = prev ? { ...prev, t } : { id, del: true, t };
      if (i >= 0) this.allMarks[i] = v; else if (prev) this.allMarks.push(v);
    }
    this.paintUndo();
    this.changed();
  }
  sure(title, text, ok) { return this.o.confirm(title, text + ' 이 문서를 보는 동안 되돌릴 수 있습니다.', ok); }
  async erase(scope) {   // 'page': the page in view, 'all': the whole paper (the PDF itself stays as it is)
    const page = this.current().page;
    const list = this.marks().filter((m) => scope === 'all' || m.p === page);
    if (!list.length) { this.o.toast && this.o.toast(scope === 'all' ? '지울 표시가 없습니다' : '이 쪽에는 표시가 없습니다'); return; }
    const all = scope === 'all', what = `표시(밑줄·형광펜) ${list.length}개를`;
    if (!(await this.sure(all ? '표시 모두 지우기' : '이 쪽 표시 지우기', all ? `이 문서의 ${what} 모두 지웁니다. PDF 원본은 그대로입니다.` : `이 쪽의 ${what} 지웁니다.`, all ? '모두 지우기' : '지우기'))) return;
    const now = Date.now();
    const entry = list.map((m) => [m.id, { ...m }]);
    this.remember(entry);
    const ids = new Set(list.map(m => m.id));
    this.allMarks = this.allMarks.map(m => ids.has(m.id) ? { id:m.id, del:true, t:Math.max(now, (m.t || 0) + 1) } : m);
    this.changed();
    this.o.toast && this.o.toast(`${scope === 'all' ? '' : '이 쪽의 '}표시 ${list.length}개를 지웠습니다`, 7000, { label: '되돌리기', fn: () => this.undoThis(entry) });
  }
  addMarks(list) {
    if (!list.length) return;
    const rec = [], keep = [], duplicates = new Set(), now = Date.now();
    for (const n of list) {
      const same = this.marks().filter((m) => m.p === n.p && m.kind === n.kind && m.color === n.color);
      const over = same.find((m) => covers(m.rects, n.rects));
      if (over) { duplicates.add(over.id); continue; }   // already marked just so: nothing new
      for (const m of same) if (covers(n.rects, m.rects)) {   // the new stroke takes in an old one: one mark, not two
        const i = this.allMarks.findIndex((x) => x.id === m.id);
        rec.push([m.id, { ...m }]); this.allMarks[i] = { id: m.id, del: true, t: Math.max(now, (m.t || 0) + 1) };
      }
      keep.push(n); rec.push([n.id, null]);
    }
    this.remember(rec);
    if (!keep.length) {
      if (rec.length) this.changed();
      if (duplicates.size) this.flash(duplicates);
      return;
    }
    list = keep;
    this.allMarks.push(...list);
    this.lastMark = list[0].kind;
    this.o.onPrefs && this.o.onPrefs({ hl: this.hlColor, ul: this.ulColor, last: this.lastMark });
    this.penPaint();
    this.changed();
    if (duplicates.size) this.flash(duplicates);
  }
  setMark(id, patch) {
    const m = this.allMarks.find((x) => x.id === id); if (!m) return;
    this.remember([[id, { ...m }]]);
    this.allMarks[this.allMarks.indexOf(m)] = { ...m, ...patch, t: Math.max(Date.now(), (m.t || 0) + 1) };
    this.changed();
  }
  async deleteMark(id) {
    const m = this.marks().find((x) => x.id === id), kind = m && (m.kind === 'ul' ? '밑줄' : '형광펜');
    if (!m || !(await this.sure('표시 지우기', (m.text ? `‘${brief(m.text)}’ ` : '이 ') + kind + '을 지웁니다.', '지우기'))) return;
    const i = this.allMarks.findIndex((x) => x.id === id); if (i < 0) return;
    if (!this.allMarks[i].del) this.remember([[id, { ...this.allMarks[i] }]]);
    this.allMarks[i] = { id, del: true, t: Math.max(Date.now(), (this.allMarks[i].t || 0) + 1) };
    this.changed();
  }
  setRemoteMarks(list) {   // a newer copy arrived from the server
    this.allMarks = list.slice();
    this.walkRefresh();
    this.drawAllMarks();
    this.markCount();
    if (!this.$('.rd-panel').hidden && this.tab === 'marks') this.showTab('marks');
  }
}
