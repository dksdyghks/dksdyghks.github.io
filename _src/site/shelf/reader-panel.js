// The reader's page number, jumps and side panel (part of the Reader, reader.js): the page shown and the way back, the tools'
// actions, the 목차·표시 panel and where the reading is in it, the reading notes kept beside a paper, and a place flashed
// when a jump lands on it.
import { brief } from './naming.js';
import { ICON, clamp, el, esc, readOrder, uid } from './reader.js';
import * as memoStore from './store.js';

export class ReaderPanel {
  /* ---------------- page indicator and jumps ---------------- */
  // (a page before the one printed 1 — a notice or a cover put before the paper — has no number of its own: 표지)
  label(n) { const o = this.labelOff(), v = n + 1 + (o == null ? 0 : o); return v >= 1 ? String(v) : '표지'; }
  unit() { return '쪽'; }   // printed or not, a page is 쪽, as in the shelf
  pageName(n) { const l = this.label(n); return l === '표지' ? l : l + this.unit(); }   // a page by itself, as a mark or a hit names it (표지, not 표지쪽)
  setPrinted(po) {   // 인쇄 쪽수 set or taken back, here or on another device: every page named again
    this.po = po;
    if (!this.pages.length) return;
    this.updateInd();
    if (!this.$('.rd-panel').hidden) this.showTab(this.tab);
    this.tocNew();
    this.$('.rd-find-list').querySelectorAll('[data-hit] em').forEach((x, i) => { x.textContent = this.pageName(this.hits[i].page); });
  }
  updateInd() {
    if (!this.pages.length) return;
    const c = this.current().page;
    // Reflow can move the reading line across a page boundary without a page turn.
    const {clientWidth, clientHeight} = this.scroller;
    const resized = this.indW !== clientWidth || this.indH !== clientHeight || this.indScale !== this.scale;
    this.indW = clientWidth; this.indH = clientHeight; this.indScale = this.scale;
    if (c !== this.lastPage) {
      if (!resized && this.ret && this.lastPage != null && performance.now() - (this.jumpT || 0) > 1200 && ++this.retWalk >= 3) this.dropRet();
      this.lastPage = c; this.markFoot();
    }
    if (this.o.comparison) this.refMarkPaint();
    const b = this.$('.rd-pg');
    const txt = `${this.label(c)} / ${this.label(this.N - 1)}${this.unit()}`;
    if (b && b.textContent !== txt) b.textContent = txt;
    // the same number in the tools' pill on phones (one floating thing there, not two): the page drawn in a box as wide as
    // the paper's longest, so the pill keeps its width from page to page
    const tp = this.$('.rd-tpg'), last = this.label(this.N - 1);
    const w = Math.max(last.length, this.label(0) === '표지' ? 4 : 0);
    const html = `<b style="min-width:${w}ch">${esc(this.label(c))}</b> / ${esc(last)}${this.unit()}`;
    if (tp && this.tpgHtml !== html) { this.tpgHtml = html; tp.innerHTML = html; }
    if (tp && this.tpgLast !== last) { this.tpgLast = last; this.cjFit(true); }   // (as the paper's own numbers come: room again)
  }
  jump() {   // a small sheet: type a page, or slide (in a wide reader under the number itself, with how the pages are shown)
    const off = this.labelOff() || 0;
    const unit = this.unit(), cur = this.current().page;
    const box = el('div', 'rd-jump'), up = this.root.classList.contains('tools-up'), from = this.$('.rd-tpg');
    box.innerHTML = `<div class="jump-card"><p>${esc(this.label(0))}–${esc(this.label(this.N - 1))}${unit} 중${(this.outline || []).length ? '<span class="jump-at"></span>' : ''}</p>
      <div class="jump-row"><input type="number" inputmode="numeric" value="${cur + 1 + off}" min="${1 + off}" max="${this.N + off}"><span>${unit}</span><button class="go">이동</button></div>
      <p class="jump-err" role="alert" hidden></p>
      <input type="range" min="0" max="${this.N - 1}" value="${cur}">
      ${this.o.onPrinted ? `<form class="jump-no"><b>논문에 찍힌 쪽 번호</b><label><em></em><input type="number" inputmode="numeric" min="1" max="99999" autocomplete="off" aria-label="논문에 찍힌 쪽 번호">쪽</label><button type="submit" disabled>저장</button></form>` : ''}
      ${up ? `<div class="jump-size"><span>크기</span><button type="button" class="ib" data-size="zout" aria-label="작게">${ICON.minus}</button><button type="button" class="jump-pct" title="처음 크기로"></button><button type="button" class="ib" data-size="zin" aria-label="크게">${ICON.plus}</button></div>` : ''}
      ${up ? `<div class="jump-fit">${this.viewOpts()}${this.o.comparison ? '' : '<button type="button" class="jump-peek" data-peek>이 쪽 전체 확인</button>'}</div>` : this.o.comparison ? '' : `<label class="opt jump-fit"><input type="checkbox"${this.fitOn() ? ' checked' : ''} data-view="fit"><span>여백 맞춤</span></label><button type="button" class="jump-peek" data-peek>이 쪽 전체 확인</button>`}</div>`;
    this.root.appendChild(box);
    if (up) {
      const r = from.getBoundingClientRect(), pct = box.querySelector('.jump-pct'), size = () => { pct.textContent = Math.round(this.zoom * 100) + '%'; };
      box.style.setProperty('--at', Math.max(12, this.root.getBoundingClientRect().right - r.right) + 'px'); from.setAttribute('aria-expanded', 'true'); size();
      box.querySelector('.jump-size').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; if (b === pct) this.setZoom(1); else this.action(b.dataset.size); size(); };
    }
    const num = box.querySelector('input[type=number]'), rng = box.querySelector('input[type=range]');
    const fit = box.querySelector('.jump-fit'); if (fit) fit.onchange = (e) => this.viewChange(e);   // (the paper beside follows the first one's)
    // where the slider is, by the 목차 (the entry the reading line will be in once there; on opening, the one it is in now)
    const at = box.querySelector('.jump-at');
    const sec = (idx, f) => {
      if (!at) return;
      const p = this.pages[idx], i = this.tocAt(idx, f != null ? f : p ? clamp(this.scroller.clientHeight * 0.3 / p.ch, 0, 1) : 0);
      at.textContent = i >= 0 ? this.outline[i].title : '';
    };
    if (at) sec(cur, this.readingAt().f);
    // the number printed on the page the slider is at, kept for the whole paper; emptied, as read from the paper again
    const no = box.querySelector('.jump-no'), print = no && no.querySelector('input');
    let of = cur, had = '';
    const printAt = (idx) => {
      if (!no) return;
      const o = this.labelOff(); of = idx;
      no.querySelector('em').textContent = `PDF ${idx + 1}쪽은`;
      print.value = had = o != null && idx + 1 + o > 0 ? String(idx + 1 + o) : '';
      no.querySelector('button').disabled = true;
    };
    printAt(cur);
    if (no) {
      print.oninput = () => { no.querySelector('button').disabled = print.value === had || !print.validity.valid; };
      no.onsubmit = async (e) => {
        e.preventDefault();
        const b = no.querySelector('button'); if (b.disabled) return;
        b.disabled = true;
        if (await this.o.onPrinted(print.value ? Number(print.value) - of - 1 : null)) close(); else b.disabled = false;
      };
    }
    const go = (idx) => { this.leave(); this.scrollToPage(clamp(idx, 0, this.N - 1), 0, false); };
    const err = box.querySelector('.jump-err');
    const lo = Math.max(1, 1 + off), hi = this.N + off;   // (the printed numbers there are)
    const wrong = () => {   // (a number out of range is said, and nothing moves: no quiet landing on the first or last page)
      err.textContent = `${lo}–${hi}쪽 사이로 적어 주세요`;
      err.hidden = false; num.focus(); num.select();
    };
    num.addEventListener('input', () => { err.hidden = true; });
    const close = this.jumpEnd = () => { const had = box.contains(document.activeElement); this.jumpEnd = null; this.lay('jump', false); box.remove(); from.removeAttribute('aria-expanded'); if (had) this.focusPages(); };
    this.lay('jump', true, close);
    const look = box.querySelector('[data-peek]');
    if (look) look.onclick = () => { close(); this.peekStart(); };   // (the whole page for a glance, then the very place read)
    box.onkeydown = (e) => { if (e.key === 'Escape' && !e.isComposing) { e.preventDefault(); close(); } };
    if (matchMedia('(pointer: coarse)').matches) { num.onfocus = () => num.select(); rng.focus(); } else { num.focus(); num.select(); }   // (a phone: its keyboard would cover the slider — it comes when the number is pressed)
    rng.oninput = () => { num.value = Number(rng.value) + 1 + off; printAt(Number(rng.value)); sec(Number(rng.value)); go(Number(rng.value)); };
    box.querySelector('.go').onclick = () => {
      const n = parseInt(num.value, 10);
      if (!Number.isFinite(n)) { wrong(); return; }
      let idx = n - 1 - off, byPdf = false;
      if (off && (idx < 0 || idx > this.N - 1) && n >= 1 && n <= this.N) { idx = n - 1; byPdf = true; }   // typed the PDF's own page number (e.g. 6 for "201–220쪽")
      if (idx < 0 || idx > this.N - 1) { wrong(); return; }
      go(idx);
      if (byPdf && this.o.toast) this.o.toast(`PDF ${n}번째 장, 인쇄 ${this.pageName(idx)}으로 이동했습니다`, 3600);   // (taken, and said)
      close();
    };
    num.onkeydown = (e) => { if (e.key === 'Enter') box.querySelector('.go').click(); };
    box.onclick = (e) => { if (e.target === box) close(); };
  }

  /* ---------------- 이 쪽 전체 확인: the whole page and where the reading is, for a glance, then back to the very place ---------------- */
  // (the preview lies over the paper or stands in the empty room beside it; it reads the page small without touching 여백 맞춤,
  // the zoom, this device's settings or the paper beside. 읽던 자리로 puts back the same scale and scroll position, or the
  // same lines where the screen was turned meanwhile)
  peekStart() {
    if (this.dead || this.peek || this.o.comparison || !this.pages.length) return false;
    if (this.drag || this.press || this.two) return false;
    const s = this.scroller, page = this.current().page, p = this.pages[page];
    if (!s || !p || !p.el || !p.el.getBoundingClientRect) return false;
    const pr = p.el.getBoundingClientRect(), sr = s.getBoundingClientRect(), c0 = p.c0 || 0, c1 = p.c1 || 0;
    if (!pr.width || !pr.height || !sr.width || !sr.height) return false;
    const box = [
      clamp((Math.max(sr.left, pr.left) - pr.left) / pr.width, 0, 1),
      clamp((Math.max(sr.top, pr.top + c0) - pr.top) / pr.height, 0, 1),
      clamp((Math.min(sr.right, pr.right) - pr.left) / pr.width, 0, 1),
      clamp((Math.min(sr.bottom, pr.bottom - c1) - pr.top) / pr.height, 0, 1),
    ];
    if (box[2] - box[0] < 0.01) { box[0] = 0; box[2] = 1; }
    if (box[3] - box[1] < 0.01) { box[1] = 0; box[3] = 1; }
    const full = s.scrollWidth > s.clientWidth + 1;
    const st = this.peek = { page, box, zoom: this.zoom, scale: this.scale, top: s.scrollTop, left: s.scrollLeft, w: s.clientWidth, at: this.readingAt(),
      ...(full && p.cw ? { x: clamp((s.scrollLeft + s.clientWidth / 2 - this.pageLeft(p, s.scrollWidth)) / p.cw, 0, 1) } : {}) };
    const ov = this.$('.rd-peek') || el('div', 'rd-peek');
    ov.innerHTML = `<div class="peek-card" role="group" aria-label="이 쪽 전체 확인">
      <div class="peek-h"><b>이 쪽 전체 확인</b><span>${esc(this.pageName(page))}</span></div>
      <div class="peek-page" style="aspect-ratio:${p.w}/${p.h}"><canvas aria-hidden="true"></canvas><i class="peek-view" aria-hidden="true" style="left:${(box[0] * 100).toFixed(2)}%;top:${(box[1] * 100).toFixed(2)}%;width:${((box[2] - box[0]) * 100).toFixed(2)}%;height:${((box[3] - box[1]) * 100).toFixed(2)}%"></i></div>
      <p class="peek-n">테두리 안이 지금 읽던 영역입니다</p>
      <button type="button" class="btn primary peek-back" data-peek="back">읽던 자리로</button></div>`;
    if (!ov.parentNode && this.root.appendChild) this.root.appendChild(ov);
    // (a wide reader with room beside the page column: the card stands there, the paper left undimmed)
    let side = '';
    const geo = this.root.getBoundingClientRect ? this.root.getBoundingClientRect() : null, pages = this.pagesEl?.getBoundingClientRect?.();
    if (geo && pages && geo.width >= 900 && pages.width) {
      const right = geo.right - pages.right, left = pages.left - geo.left;
      if (Math.max(left, right) >= 250) side = right >= left ? 'right' : 'left';
    }
    ov.classList.toggle('side', !!side); ov.classList.toggle('right', side === 'right'); ov.classList.toggle('left', side === 'left');
    ov.onclick = (e) => { if (e.target === ov || (e.target && e.target.closest && e.target.closest('[data-peek="back"]'))) this.peekEnd(); };
    this.lay('peek', true, () => this.peekEnd());
    const back = ov.querySelector && ov.querySelector('[data-peek="back"]'); if (back && back.focus) back.focus({ preventScroll: true });
    this.peekPaint(st);
    return true;
  }
  async peekPaint(st) {
    const ov = this.$('.rd-peek'), cv = ov && ov.querySelector && ov.querySelector('canvas'), p = this.pages[st.page];
    if (!cv || !p) return;
    try {
      const pg = p.pdfPage || await this.doc.getPage(st.page + 1);
      if (this.peek !== st || this.dead) return;
      const base = pg.getViewport({ scale: 1 });
      const ratio = Math.min(window.devicePixelRatio || 1, 2), k = Math.min(340 / base.width, 1);
      const vp = pg.getViewport({ scale: k * ratio });
      cv.width = Math.max(1, Math.round(vp.width)); cv.height = Math.max(1, Math.round(vp.height));
      const ctx = cv.getContext('2d', { alpha: false }); if (!ctx) return;
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
      const task = st.task = pg.render({ canvasContext: ctx, viewport: vp });
      await task.promise;
      if (this.peek !== st || this.dead) return;
      st.task = null;
      this.ink?.(ctx, cv.width, cv.height);
    } catch (e) { /* the card stays, with the reading area marked on it */ }
  }
  peekEnd() {
    const st = this.peek; if (!st) return false;
    this.peek = null;
    try { st.task?.cancel?.(); } catch (e) { /* already read */ }
    const ov = this.$('.rd-peek'); if (ov) { ov.onclick = null; if (ov.remove) ov.remove(); }
    this.lay('peek', false);
    if (this.dead || !this.pages.length) return true;
    const s = this.scroller, page = clamp(st.page, 0, this.N - 1);
    if (this.scale === st.scale && this.zoom === st.zoom && s.clientWidth === st.w) {   // (nothing moved it meanwhile: the very place, to the pixel)
      s.scrollTop = st.top; s.scrollLeft = st.left;
    } else {   // (turned or resized while looking: the same lines, not their old pixels)
      this.scrollToPage(page, st.at.f > 0 && st.at.f < 1 ? st.at.f : 0, false);
      if (st.x != null) this.restoreColumn(page, st.x);
    }
    this.still();
    this.focusPages();
    return true;
  }

  /* ---------------- actions ---------------- */
  action(a, b) {
    // (찾기 and the 목차·표시 panel are never open together: the one opened puts the other away — 찾기's words and hits are kept
    // and come back with it)
    if (a === 'search') {
      const f = this.$('.rd-find'), over = this.panelOver();
      if (!over && b && !f.hidden) { this.action('closefind'); return; }   // (the button of a column again: it goes)
      if (over) this.setPanel(false);
      f.hidden = false; this.colFit();
      const i = f.querySelector('input'); i.focus(); i.select();
      if (this.findPaused) { this.findPaused = false; if (i.value.trim()) this.find(i.value); }
      return;
    }
    if (a === 'closefind') { this.$('.rd-find').hidden = true; this.resetFind(); this.colFit(); return; }
    // the count of hits ('5 / 12') opens the list of them again — on a phone going to a hit puts the list away; open, it
    // shows the hit being looked at
    if (a === 'findlist') {
      const list = this.$('.rd-find-list');
      if (!this.hits || !this.hits.length) { this.o.scan?.()?.read(); return; }
      list.hidden = !list.hidden; this.findN();
      if (!list.hidden) { const cur = list.querySelector(`[data-hit="${this.hitI}"]`); if (cur) cur.scrollIntoView({ block: 'nearest' }); }
      return;
    }
    if (a === 'next' || a === 'prev') {
      const n = this.hits?.length, next = a === 'next';
      if (n) this.gotoHit(((this.hitI ?? (next ? -1 : 0)) + (next ? 1 : -1) + n) % n);
      return;
    }
    // (.rd.panel-open, 8차 계약: the 목차·표시 panel is open — the shell hides the page number under it)
    if (a === 'panel') { this.setPanel(this.$('.rd-panel').hidden); return; }
    if (a === 'toc' || a === 'marks' || a === 'memos') { this.colToggle(a); return; }
    if (a === 'share') { this.o.onShare && this.o.onShare(b); return; }
    if (a === 'pen') { this.penPalette(b); return; }   // (the pen's colours: the next stroke only, no mark laid)
    if (a === 'jump') { this.jump(); return; }
    if (a === 'top') { this.clearSel(); this.leave(); this.scrollToPage(0, 0, false); return; }
    if (a === 'zin') this.zoomBy(1.2);
    if (a === 'zout') this.zoomBy(1 / 1.2);
  }

  // the 목차·표시 panel opened or closed: .rd.panel-open while it is open — over the pages (.rd not .wide) the shell
  // hides the page number then, and the scrim beside it closes it; 찾기 is put away while it is open
  setPanel(open) {
    const pn = this.$('.rd-panel');
    if (!pn || this.dead) return;
    if (open) { this.clearSel(); this.hidePop(); }   // (the bar of what was chosen does not stay above the panel)
    if (open) this.findAway();
    pn.hidden = !open;
    this.root.classList.toggle('panel-open', open);
    this.scrimFit(); this.cjFit();
    if (!open) { this.lit(); return; }
    // the tab the reader chose; until one is, the first with something in it
    if (!this.tab) this.tabAuto = true;
    if (this.tabAuto) this.tab = this.outline?.length ? 'toc' : this.listMarks().length ? 'marks' : this.memos?.length ? 'memos' : 'toc';
    this.showTab(this.tab, true);
  }
  findAway() {
    const f = this.$('.rd-find'); if (f.hidden) return;
    f.hidden = true;
    clearTimeout(this.findT); clearTimeout(this.hitTimer);
    // A hidden search must not decode the rest of a long PDF or jump
    // under the user's newly opened contents panel.
    if (this.findRequest) {
      this.resetFind();
      this.findPaused = true;
    } else if (!this.findQ && f.querySelector('input')?.value.trim()) {
      this.findPaused = true;   // typing debounce had not started
    }
  }
  /* ---------------- the columns beside the pages (.rd.wide: 1000 px and more of the reader's own) ---------------- */
  // 목차 at the left; 표시, 메모 or, before them, 검색 at the right. Under 1500 px both would squeeze the text: the right one
  // stands in the 목차's place, which comes back when it goes. What was opened or closed is kept on this device — of half
  // a PC's screen (under 1180), where all are closed at first, apart
  keep(k, v) {
    const key = (k === 'card' ? this.root.clientWidth : this.room) < 1180 ? k + 'Half' : k;   // (a card beside the pages takes of their room, not of the screen's)
    if (v !== undefined) { this.kept[key] = v; this.o.onPrefs && this.o.onPrefs({ [key]: v }); }
    return this.kept[key] ?? key === 'toc';
  }
  colToggle(k) {   // its button in the head
    if (this.panelOver()) {   // (a law stands beside the pages, and leaves them too little: over them)
      const on = !this.$('.rd-panel').hidden && this.tab === k;
      this.tab = k; this.tabAuto = false; this.setPanel(!on); return;
    }
    const stood = !this.$(k === 'toc' ? '.rd-toc' : '.rd-panel').hidden && (k === 'toc' || this.$('.rd-find').hidden && this.tab === k);
    if (k !== 'toc') this.keep('side', stood ? '' : k); else { this.keep('toc', !stood); if (!stood && this.room < 1500 && this.keep('side')) this.keep('side', ''); }
    if (k !== 'toc' || !stood && this.room < 1500) this.findAway();
    this.colFit();
  }
  colFit() {
    const pn = this.$('.rd-panel'), toc = this.$('.rd-toc'); if (!pn || !toc) return;
    const wide = !this.panelOver(), f = this.$('.rd-find'), was = [toc.hidden, pn.hidden], finding = wide && !f.hidden, side = wide && this.keep('side');
    const door = this.$('.rd-side'), none = !this.outline?.length;   // (more than one paper open: its place is kept, so the tabs stay where they are from paper to paper)
    door.hidden = none && !(this.tabs?.length > 1); door.disabled = none;
    if (wide || this.wasWide) {   // (made narrow, an iPad turned upright: no column goes on over the pages)
      pn.hidden = !finding && !side; this.root.classList.toggle('panel-open', !pn.hidden);
      pn.classList.toggle('finding', finding);
      toc.hidden = !(wide && this.outline?.length && this.keep('toc') && (pn.hidden || this.room >= 1500));
      this.lean = this.room >= 1500 && !toc.hidden && pn.hidden ? parseFloat(getComputedStyle(this.root).getPropertyValue('--panel')) : 0;
      if (was[0] !== toc.hidden || was[1] !== pn.hidden) {   // (what is chosen stays so, its bar where the words now stand)
        this.hidePop();
        if (this.sel) setTimeout(() => { if (this.dead || !this.sel || this.drag || this.popKind) return; if (this.drawSel()) this.selPop(); else this.clearSel(); }, 60);
      }
      if (was[0] && !toc.hidden) this.tocDraw(toc, true);
      if (side && (was[1] || this.tab !== side)) this.showTab(side, true);
    }
    this.wasWide = wide;
    this.scrimFit(); this.lit(); this.slipFit();
  }
  lit() {   // the buttons in the head of what is open
    const pn = this.$('.rd-panel'), on = (k) => k === 'toc' && !this.$('.rd-toc').hidden || !pn.hidden && this.$('.rd-find').hidden && this.tab === k;
    for (const b of this.root.querySelectorAll('.rd-side')) b.setAttribute('aria-expanded', String(on(b.dataset.a)));
  }
  // the panel lies over the pages where the reader is not .wide (cjFit) — then a 목차 or 표시 chosen in it closes it, and
  // the scrim beside it does; beside the pages it stays
  panelOver() { return !this.root.classList.contains('wide'); }
  scrimFit() {
    const sc = this.$('.rd-scrim'), over = this.root.classList.contains('panel-open') && this.panelOver();
    if (sc) sc.hidden = !over;
    const pn = this.$('.rd-panel'), foot = this.$('.rd-tools');   // (over the pages it stands on the foot's tools, which stay in reach)
    pn.style.bottom = over && !this.root.classList.contains('tools-up') ? Math.max(0, pn.parentElement.getBoundingClientRect().bottom - foot.getBoundingClientRect().top + 8) + 'px' : '';
    foot.querySelector('[data-a="panel"]').setAttribute('aria-expanded', String(over));
    // (over the pages the phone's back closes the panel, not the paper)
    this.lay('panel', over, () => this.setPanel(false));
    this.findLay();
  }
  findLay() {   // (over the pages: its list goes first, then the search)
    const on = this.$('.rd-find')?.hidden === false && this.panelOver(), list = this.$('.rd-find-list');
    this.lay('find', on, () => this.action('closefind'));
    this.lay('hits', on && !list.hidden, () => { list.hidden = true; this.findN(); });
  }
  // what lies over the pages goes with the back, one thing at a time, before the paper does: by a CloseWatcher, else by the shell (onPop)
  lay(what, on, shut) {
    const laid = this.laid ||= new Map(), was = laid.get(what); if (!on === !was) return;
    if (on) laid.set(what, { shut, free: this.o?.backCloses?.(shut) }); else { laid.delete(what); was.free?.(); }
  }
  get endCompare() { return this.pairEnd; }   // two side by side (its end, while there is one): apart again before the paper is left
  set endCompare(end) { this.pairEnd = end; this.lay('pair', end, end); }
  shutLast() { const last = [...this.laid?.values() || []].pop(); last?.shut(); return !!last; }
  async loadOutline() {
    try {
      const ol = await this.doc.getOutline();
      if (ol && ol.length) {
        const flat = [];
        const walk = async (items, level) => {
          for (const it of items) {
            if (flat.length > 300) return;
            let page = null;
            try {
              let dest = it.dest;
              if (typeof dest === 'string') dest = await this.doc.getDestination(dest);
              if (Array.isArray(dest) && dest[0]) page = await this.doc.getPageIndex(dest[0]);
            } catch (e) { /* unresolved */ }
            flat.push({ title: it.title, level, page });
            if (it.items && it.items.length && level < 3) await walk(it.items, level + 1);
          }
        };
        await walk(ol, 1);
        // the PDF's own bookmarks, when they are a real contents list (three or more, on more than one page); a file with one
        // or two (its title, its journal) shows the list made from its headings instead
        const real = flat.filter((x) => x.page != null);
        if (real.length >= 3 && new Set(real.map((x) => x.page)).size >= 2) this.outline = real;
      }
    } catch (e) { /* none */ }
    if (!this.outline) this.outline = this.outlineData || [];
    this.tocNew(); this.tocParts();
  }
  // a judgment's own parts, 주문 and 이유, beside the headings found by their looks (o.contents): in a file without bookmarks
  async tocParts() {
    const had = this.outlineData, texts = this.texts;
    if (!this.o.contents || !texts || this.outline !== had) return;
    const all = await this.o.contents(texts, had).catch(() => null);
    if (!all || this.dead || this.outline !== had) return;
    this.outline = this.outlineData = all; this.tocNew();
  }
  tocNew() { if (this.dead) return; this.colFit(); const box = this.tocBox(); if (box) this.tocDraw(box); }   // (the contents came, or its pages have other numbers)
  tocBox() { const l = this.$('.rd-toc'), pn = this.$('.rd-panel'); return l && !l.hidden ? l : pn && !pn.hidden && this.tab === 'toc' ? this.$('.rd-panel-in') : null; }   // (a paper beside has neither)
  readingAt() {   // the reading line, as current() takes it (30 % down): its page, and how far down that page it is
    const s = this.scroller, c = this.current().page, p = this.pages[c];
    return { page: c, f: p ? clamp((s.scrollTop + s.clientHeight * 0.3 - p.top) / p.ch, 0, 1) : 0 };
  }
  // the 목차 entry a place is in: the last one at or before page n, a fraction f of the way down it (an entry with no place on
  // its page counts from the top); -1 before the first
  tocAt(n, f = 0) {
    const ol = this.outline || [];
    let at = -1, best = -1;
    for (let i = 0; i < ol.length; i++) {
      const x = ol[i];
      if (x.page == null) continue;
      const yf = x.yf != null ? x.yf : x.y && this.pages[x.page] ? x.y / this.pages[x.page].h : 0;
      const pos = x.page + clamp(yf, 0, 0.999);
      if (pos <= n + f + 0.002 && pos >= best) { at = i; best = pos; }   // (a heading gone to stands on the line itself, less what the scroller rounds off)
    }
    return at;
  }
  // (center: the panel was just opened, or the tab chosen — the 지금 여기 entry is brought to the middle of the list, once,
  // without a glide; a list redrawn under an open panel stays where it was)
  showTab(t, center) {
    this.tab = t;
    const draft = this.$('.rd-panel > .sd-open');
    if (draft) draft.hidden = t !== 'memos';
    for (const b of this.root.querySelectorAll('.rd-panel .seg button')) b.classList.toggle('on', b.dataset.tab === t);
    const box = this.$('.rd-panel-in');
    this.lit();
    if (t === 'memos') { this.renderMemos(); this.loadMemos(); this.o.onMemos?.(); return; }
    if (t === 'toc') this.tocDraw(box, center);
    else if (t === 'view') box.innerHTML = this.viewOpts(this.fitText && !this.col ? '이 문서는 본문 폭을 찾지 못해 쪽 전체로 봅니다' : '') + (this.o.comparison ? '' : '<button type="button" class="jump-peek" data-peek>이 쪽 전체 확인</button>');
    else {
      const all = this.marks(), ms = this.listMarks().sort(readOrder), light = all.length - ms.length;
      const apart = light ? `<p class="mk-n">주황 형광펜 ${light}개는 목록에 넣지 않았습니다</p>` : '';
      this.$('.rd-panel .seg [data-tab="marks"]').textContent = ms.length ? `표시 ${ms.length}` : '표시';
      box.innerHTML = ms.length ? '<ul class="mlist">' + ms.map((m) => `<li><button data-mark="${m.id}"><i class="${m.kind === 'ul' ? 'uw' : 'sw'}" style="--c:${m.color}"></i><span>${esc(m.text)}</span><em>${this.pageName(m.p)}</em></button></li>`).join('') + '</ul>' + apart : `<p class="empty">아직 표시가 없습니다</p>${apart}`;
      if (all.length) box.insertAdjacentHTML('beforeend', `<div class="mfoot">${ms.length ? '<button type="button" class="btn ghost" data-copyall>모두 복사</button>' : ''}<span><button type="button" data-er="page"></button><button type="button" data-er="all">모두 ${all.length}개 지우기</button></span></div>`);
      this.markFoot();
    }
  }
  markFoot() {   // how many there are to erase on the page in view: counted again as it changes (updateInd), the list standing beside it
    const b = this.$('.rd-panel-in [data-er="page"]'); if (!b) return;
    const page = this.current().page, n = this.marks().filter((m) => m.p === page).length;
    b.disabled = !n; b.textContent = n ? `이 쪽 표시 ${n}개 지우기` : '이 쪽 표시 지우기';
  }
  tocDraw(box, center) {
    const ol = this.outline || [];
    if (center) this.tocPin = null;
    // 지금 여기: the entry the reading line (as current() takes it, 30 % down) is in
    let here = -1;
    if (ol.length && this.pages.length) { const r = this.readingAt(); here = this.tocAt(r.page, r.f); }
    box.innerHTML = ol.length ? '<ol class="toc">' + ol.map((x, i) => `<li class="lv${Math.min(3, x.level || 1)}"><button data-toc="${i}"${i === here ? ' aria-current="true"' : ''}><span>${esc(x.title)}</span><em>${this.label(x.page)}</em></button></li>`).join('') + '</ol>'
      : `<p class="empty">${this.o.scan?.() ? '아직 글자를 읽지 않은 스캔본입니다' : '이 문서에는 목차가 없습니다'}</p>`;
    if (this.o.onCase) box.insertAdjacentHTML('beforeend', '<div class="mfoot"><button type="button" class="btn ghost" data-case-of>판례에서 보기</button></div>');
    this.tocTab(box);
    const hb = center && here >= 0 && box.querySelector(`[data-toc="${here}"]`);
    if (hb) {   // (the list's own scroll only: scrollIntoView would move the reader's frames around it too)
      const r = hb.getBoundingClientRect(), k = box.getBoundingClientRect();
      box.scrollTop += r.top - k.top - (box.clientHeight - r.height) / 2;
    }
  }
  // the column's one stop for the Tab key: the entry the reading is in (else the first), not each on the way to the tools
  tocTab(box) {
    if (box !== this.$('.rd-toc')) return;
    const all = box.querySelectorAll('[data-toc]'), at = box.querySelector('[aria-current]') || all[0];
    for (const b of all) b.tabIndex = b === at ? 0 : -1;
  }
  // 보기: how the pages are shown, kept on this device — a tab of the panel, or in the page's window (jump)
  viewOpts(note = '') {
    const opt = (k, on, name, small) => `<label class="opt vopt"><input type="checkbox" data-view="${k}"${on ? ' checked' : ''}><span><b>${name}</b>${small ? `<small>${small}</small>` : ''}</span></label>`;
    return `<div class="vset" role="group" aria-label="보기">${opt('fit', this.fitOn(), '여백 맞춤', note)}${opt('paper', this.paper, '종이색')}${opt('contrast', this.contrast, '글자 진하게')}</div>`;
  }
  // 지금 여기 kept true while the 목차 stays open (beside the pages): moved when the reading rests, the list not drawn again (nothing
  // in it moves; its own scroll only when the entry has left its view). An entry chosen is marked at once and held there until
  // the reader is moved away from where that jump came to rest (the end of a paper may stop it short of the entry).
  markHere(pin, top) {
    const box = this.tocBox();
    if (!box || !(this.outline || []).length) return;
    if (pin != null) this.tocPin = { i: pin, top: top == null ? this.scroller.scrollTop : top };
    else if (this.tocPin && Math.abs(this.scroller.scrollTop - this.tocPin.top) > 4) this.tocPin = null;
    let here = this.tocPin ? this.tocPin.i : -1;
    if (!this.tocPin && this.pages.length) { const r = this.readingAt(); here = this.tocAt(r.page, r.f); }
    const old = box.querySelector('.toc [aria-current]'), nb = here >= 0 ? box.querySelector(`.toc [data-toc="${here}"]`) : null;
    if (old === nb) return;
    if (old) old.removeAttribute('aria-current');
    if (!nb) return;
    nb.setAttribute('aria-current', 'true'); this.tocTab(box);
    const r = nb.getBoundingClientRect(), k = box.getBoundingClientRect();
    if (r.top < k.top) box.scrollTop += r.top - k.top - 8; else if (r.bottom > k.bottom) box.scrollTop += r.bottom - k.bottom + 8;
  }
  viewChange(e) {
    const b = e.target.closest && e.target.closest('[data-view]'); if (!b) return;
    const k = b.dataset.view;
    if (k === 'fit') this.setFitText(b.checked, b);
    else if (k === 'paper') this.setPaper(b.checked);
    else if (k === 'contrast') this.setContrast(b.checked);
  }
  // Personal research notes are separate from the synchronized PDF marks.
  // Their room and file ID form an isolated, local-only IndexedDB key.
  memoKey() {
    const room = globalThis.SHELF_CONFIG?.room;
    return !this.o.comparison && room && this.o.id != null ? memoStore.readingMemoKey(room,this.o.id) : null;
  }
  async loadMemos() {
    if (this.memoReady) return true;
    if (this.memoLoading) return this.memoLoading;
    const key = this.memoKey();
    if (!key) return false;
    this.memoLoading = (async () => {
      try {
        this.memos = (await memoStore.get('kv', key)) || [];
        this.memoReady = true;
        this.memoError = false;
      } catch (e) { this.memoError = true; }
      finally {
        this.memoLoading = null;
        if (!this.dead) this.refreshMemos();
      }
      return !!this.memoReady;
    })();
    return this.memoLoading;
  }
  refreshMemos() {
    const tab = this.$('.rd-panel [data-tab="memos"]');
    if (tab) tab.textContent = this.memos?.length ? '메모 ' + this.memos.length : '메모';
    if (this.tab === 'memos' && !this.$('.rd-panel').hidden) this.renderMemos();
    this.drawMemos(); this.slipAgain();
  }
  // a memo's trace on its page: a thin line under its passage and a dot at the column's edge (written on a place alone: the
  // dot). Only a page whose memos came, went or moved is drawn, in shares of the page, so a zoom needs nothing; the memos
  // themselves are taken anew each time, for a tap must open the words as they are now.
  drawMemos() {
    const by = new Map(), add = (n, x) => by.set(n, [...(by.get(n) || []), x]);
    for (const m of this.memos || []) if (this.pages[m.p] && m.y >= 0 && m.y <= 1) {
      const first = Array.isArray(m.rect) && m.rect.length === 4 ? [m.rect] : [], lines = this.memoLines(m) || new Map([[m.p, first]]);
      for (const [n, rects] of lines) add(n, { m, rects, y: n !== m.p ? null : first[0] ? m.y + first[0][3] / 2 : m.y });
    }
    const dotAt = (y) => { const dot = el('i', 'mm-dot'); dot.style.top = `max(${y * 100}%, 6px)`; return dot; };
    for (const p of this.pages) {
      p.memos = by.get(p.n) || [];
      const key = p.memos.map(({ m, rects }) => m.id + ':' + m.y + ':' + rects.length).join(' ');
      if (key === (p.memoKey || '')) continue;
      p.memoKey = key;
      this.overlay(p, 'pg-memos').replaceChildren(...p.memos.flatMap(({ rects, y }) => [...rects.map((r) => {
        const line = el('i', 'mm-line');
        line.style.left = r[0] * 100 + '%'; line.style.top = (r[1] + r[3]) * 100 + '%'; line.style.width = r[2] * 100 + '%';
        return line;
      }), ...(y == null ? [] : [dotAt(y)])]));
    }
  }
  // the lines of a memo's whole passage, { page: its boxes }: its words looked for from the line it begins on, once its pages
  // are laid, and taken only when what stands between their first and last letters is that passage. null: its first line alone
  memoLines(m) {
    const kept = this.memoAt ||= new Map(), key = m.id + m.y + m.quote, a = this.pages[m.p], z = this.pages[m.end];
    if (kept.has(key)) return kept.get(key);
    if (!m.quote || !a?.tl || !z?.tl || !Array.isArray(m.rect)) return null;
    const letters = (p) => {   // (kept with the words laid over the page)
      if (p.letters?.tl === p.tl) return p.letters;
      const at = []; let flat = '';
      for (const w = document.createTreeWalker(p.tl, NodeFilter.SHOW_TEXT); w.nextNode();) for (let i = 0; i < w.currentNode.length; i++) if (/\S/.test(w.currentNode.data[i])) { flat += w.currentNode.data[i]; at.push([w.currentNode, i]); }
      return (p.letters = { tl: p.tl, flat, at });
    };
    const bare = (s) => s.replace(/\s+/g, ''), all = (s, x) => { const out = []; for (let i = s.indexOf(x); i >= 0; i = s.indexOf(x, i + 1)) out.push(i); return out; };
    const q = bare(m.quote), A = letters(a), Z = letters(z), one = a === z, box = a.el.getBoundingClientRect(), range = document.createRange(), unnoted = (s) => s.replace(/\d{1,3}\)/g, '');
    const off = (i) => {   // (how far from the place kept with it; not on that line or by it: another one like it)
      range.setStart(...A.at[i]); range.setEnd(A.at[i][0], A.at[i][1] + 1); const r = range.getBoundingClientRect(), y = Math.abs((r.top + r.bottom) / 2 - box.top - (m.y + m.rect[3] / 2) * box.height);
      return y > box.height * .05 ? Infinity : y + Math.abs(r.left - box.left - m.rect[0] * box.width) / 100;
    };
    let found = null;
    for (const n of [8, 4]) {   // (fewer letters where a note's number, which is not copied, stands among the first or last)
      const from = found ? null : all(A.flat, q.slice(0, n)).map((i) => [off(i), i]).filter(([d]) => d < Infinity).sort((x, y) => x[0] - y[0])[0]?.[1]; if (from == null) continue;
      const want = (one ? from : from - A.flat.length) + q.length, tail = q.slice(-n), ends = all(Z.flat, tail).map((i) => i + tail.length)
        .filter((i) => !one || i > from && unnoted(A.flat.slice(from, i)) === unnoted(q)).sort((x, y) => Math.abs(x - want) - Math.abs(y - want));
      for (const end of ends.slice(0, 2)) for (const loose of [false, true]) {
        if (found) break;
        const r = document.createRange(), [t, i] = Z.at[end - 1]; r.setStart(...A.at[from]); r.setEnd(t, i + 1); r.loose = loose;
        if (one && A.flat.slice(from, end) === q || bare(this.rangeCopy(r)) === q) found = new Map(this.marksFromRange(r, 'hl', '', false).map((x) => [x.p, x.rects]));
      }
    }
    if (!found?.has(m.p)) found = null;
    kept.set(key, found);
    return found;
  }
  // the memos whose line or dot is under a tap (the dot: 40px about it), nearest first
  memosUnder(p, fx, fy) {
    const x = fx * p.cw, y = fy * p.ch, dotX = p.cw * (1 - p.edge) + 10;
    const off = ({ rects, y: dot }) => Math.min(dot != null && Math.abs(x - dotX) <= 20 && Math.abs(y - dot * p.ch) <= 20 ? Math.abs(y - dot * p.ch) : Infinity,
      ...rects.map((r) => { const d = Math.abs(y - (r[1] + r[3] / 2) * p.ch); return x >= r[0] * p.cw && x <= (r[0] + r[2]) * p.cw && d <= r[3] * p.ch / 2 + 4 ? d : Infinity; }));
    return (p.memos || []).map((t) => [off(t), t.m]).filter(([d]) => d < Infinity).sort((a, b) => a[0] - b[0]).map(([, m]) => m);
  }
  memoPop(ms, x, y) {
    this.hideNote(true);
    if (ms.length === 1 && ms[0].quote?.trim()) { this.openMemo(ms[0]); return; }
    this.noteFrom = { x, y }; this.noteSide = null; this.noteView = { kind: 'memo' };
    const n = this.$('.rd-note');
    n.classList.add('case', 'foot-view');
    n.innerHTML = `<div class="note-h"><b>메모</b><button class="ib" data-act="x" aria-label="닫기">${ICON.close}</button></div>
      <div class="note-t">${ms.map((m) => `<article data-mid="${esc(m.id)}"><div class="rm-body">${esc(m.body || m.quote)}</div>${m.topics?.length ? `<div class="rm-tags">${m.topics.map((t) => `<span>${esc(t)}</span>`).join('')}</div>` : ''}<div class="mm-acts"><button data-act="edit">고치기</button><button data-act="copy">복사</button></div></article>`).join('')}</div>`;
    n.onclick = (e) => {
      const act = e.target.closest('[data-act]')?.dataset.act; if (!act) return;
      const id = e.target.closest('[data-mid]')?.dataset.mid, m = [...(this.memos || []), ...ms].find((v) => v.id === id);   // (as it is now, should it have changed while the window was open)
      this.hideNote(true);
      if (act === 'edit') this.openMemo(m);
      else if (act === 'copy') this.copy(this.memoText(m));
    };
    this.notePlace();
  }
  memoAnchor(range) {
    if (!range) { const at = this.current(); return {p:at.page,end:at.page,y:at.y,quote:''}; }
    const ms = this.marksFromRange(range, 'hl', '', false);
    if (!ms.length) return null;
    const quote = this.rangeCopy(range).trim();
    if (!quote) return null;
    if (quote.length > 6000) { this.o.toast?.('한 번에 6,000자 이내의 문장을 선택해 주세요'); return null; }
    // (the line it begins on: of two columns, not the higher one)
    const [r] = [...range.getClientRects?.() || []].filter((x) => x.width >= .5), pr = r && this.pages[ms[0].p].el.getBoundingClientRect();
    const x = r && ((r.left + r.right) / 2 - pr.left) / pr.width, y = r && ((r.top + r.bottom) / 2 - pr.top) / pr.height;
    const rect = r && ms[0].rects.find((b) => x >= b[0] && x <= b[0] + b[2] && y >= b[1] && y <= b[1] + b[3]) || ms[0].rects[0];
    return {p:ms[0].p,end:ms[ms.length-1].p,y:rect[1],rect,quote};
  }
  memoText(m) {
    const source = this.passage(m.quote || '',m.p,m.end).source;
    return [...(m.topics?.length ? ['쟁점: '+m.topics.join(', ')] : []), ...(m.body ? ['내 말: '+m.body] : []), ...(m.quote ? ['대목: '+m.quote] : []), '출처: '+source].join('\n');
  }
  renderMemos() {
    const box = this.$('.rd-panel-in');
    if (!this.memoKey()) { box.innerHTML = '<p class="empty">이 문서에서는 메모를 쓸 수 없습니다</p>'; return; }
    const ms = (this.memos || []).slice().sort((a,b)=>a.p-b.p || a.y-b.y || a.created-b.created);
    box.innerHTML = `<div class="rm-head"><button type="button" class="btn primary" data-memo="new">이 쪽에 메모</button>
      <p data-notebook-status>${esc(this.o.notebookInfo?.()||'')}</p></div>
      ${!this.memoReady ? (this.memoError ? '<p class="empty">메모를 불러오지 못했습니다</p><button class="btn ghost" data-memo="retry">다시 시도</button>' : '<p class="empty">메모를 불러오는 중…</p>') : ms.length ? `<div class="rm-list">${ms.map(m=>`<article class="rm-card" data-mid="${esc(m.id)}">
        <button type="button" class="rm-loc" data-memo="go" aria-label="원문 위치로 이동">${esc(this.citationPage(m.p,m.end).where)}</button>
        ${m.conflict?'<span class="rm-tags">다른 기기에서 고친 사본</span>':''}${m.body?`<div class="rm-body">${esc(m.body)}</div>`:''}
        ${m.topics?.length ? '<div class="rm-tags">'+m.topics.map(x=>'<span>'+esc(x)+'</span>').join('')+'</div>' : ''}
        ${m.quote ? `<blockquote class="rm-quote">${esc(m.quote)}</blockquote>` : ''}
        <div class="rm-actions"><button data-memo="edit">고치기</button><button data-memo="copy">복사</button><button data-memo="delete">삭제</button></div></article>`).join('')}</div>
        <div class="rm-foot"><button class="btn ghost" data-memo="copyall">모두 복사</button></div>` : '<p class="empty">아직 메모가 없습니다</p>'}`;
  }
  async memoPanelClick(b) {
    const op = b.dataset.memo;
    if (op === 'retry') { this.memoError=false; this.renderMemos(); await this.loadMemos(); return; }
    if (op === 'new') { this.editMemo(this.memoAnchor()); return; }
    const m = this.memos?.find(x=>x.id===b.closest('[data-mid]')?.dataset.mid);
    if (op === 'copyall') {
      const text = (this.memos || []).slice().sort((a,b)=>a.p-b.p || a.y-b.y).map(x=>this.memoText(x)).join('\n\n────────\n\n');
      if (text) this.copy(text);
      return;
    }
    if (!m) return;
    if (op === 'go') { this.leave(); if (this.panelOver()) this.setPanel(false); this.scrollToPage(m.p,m.y,false,m.rect); return; }
    if (op === 'copy') { this.copy(this.memoText(m)); return; }
    if (op === 'edit') { this.openMemo(m); return; }
    if (op === 'delete') await this.slipDrop(m.id, false);
  }
  // the memos being written in this paper, by their place: kept on this device at each key until saved or thrown away, so a reload,
  // a way back or a tab the phone emptied loses no word (left at a sign-out, as the memos are). words: put there, none: taken away
  memoLeft(place, words) {
    const key = 'memo-draft:' + this.memoKey();
    let all = null;
    try { all = JSON.parse(localStorage.getItem(key)); } catch (e) { /* none */ }
    all = all || {};
    if (!place) return all;
    if (words) all[place] = words; else delete all[place];
    try { if (Object.keys(all).length) localStorage.setItem(key, JSON.stringify(all)); else localStorage.removeItem(key); } catch (e) { /* on the screen only */ }
    return all;
  }
  async memoBack() {   // the paper opened: its memos, and the window of one left unsaved, as it was
    await this.loadMemos();
    const [left] = Object.values(this.memoLeft());
    if (left && !this.dead) this.editMemo(left.at);
  }
  async editMemo(anchor) {
    if (!anchor || this.memoDialog || !this.memoKey()) return;
    let place = anchor.id || anchor.p + ':' + anchor.quote; const left = this.memoLeft()[place];
    if (left) anchor = left.at;   // (the place, or the version of the memo, its words were written on)
    let old = anchor.id ? anchor : null;
    this.clearSel(); this.hidePop(); this.slipShut();
    const d = this.memoDialog = el('dialog','rm-dialog');
    const name = old ? '메모 고치기' : '새 메모'; d.setAttribute('aria-label',name);
    d.innerHTML = `<form><div class="rm-dhead"><strong>${name}</strong><span>${esc(this.citationPage(anchor.p,anchor.end).where)}</span></div>
      ${anchor.quote ? `<div class="rm-excerpt"><span>대목</span><blockquote>${esc(anchor.quote)}</blockquote></div>` : ''}
      <label>내 말<textarea name="body" rows="6" maxlength="4000"${anchor.quote ? '' : ' required'}></textarea></label>
      <label>쟁점 (쉼표로 나눠 다섯까지)<input name="topics" maxlength="410" placeholder="예: 영장주의, 선거관리" autocomplete="off"></label>
      <p class="rm-local" data-notebook-status>${esc(this.o.notebookInfo?.()||'')}</p>
      <p class="rm-error" role="alert" hidden></p><div class="rm-dfoot"><button type="button" class="btn ghost" data-cancel>취소</button><button class="btn primary" type="submit">저장</button></div></form>`;
    this.root.appendChild(d);
    const form=d.querySelector('form'), body=form.elements.body, topics=form.elements.topics, error=d.querySelector('.rm-error'), save=form.querySelector('[type="submit"]');
    let asCopy=false;
    let was=[old?.body || '',(old?.topics || []).join(', ')]; const changed=()=>body.value!==was[0] || topics.value!==was[1];
    [body.value,topics.value]=left ? [left.body,left.topics] : was;
    form.oninput=()=>this.memoLeft(place,changed() && {at:anchor,body:body.value,topics:topics.value});
    const end = () => { d.close(); d.remove(); if (this.memoDialog === d) this.memoDialog = null; };
    const discard = async () => {
      if (save.disabled) return;
      if (changed() && !await this.o.confirm('메모 버리기',old ? '저장하지 않은 변경을 버립니다. 저장해 둔 메모는 그대로입니다.' : `${body.value.trim() ? `‘${brief(body.value)}’ ` : '이 '}메모를 저장하지 않고 버립니다. 되돌릴 수 없습니다.`,'버리기')) return;
      this.memoLeft(place);
      end();
    };
    d.querySelector('[data-cancel]').onclick=discard;
    d.addEventListener('cancel',e=>{e.preventDefault();discard();});
    // (closed otherwise it stays: by the lock, which shows it again, or by the browser over a 'no' — Esc or the phone's back once more — when it stands again at once)
    d.addEventListener('close',()=>{ if (d.isConnected && !d.open && !document.querySelector('.lock-wrap')) d.showModal(); });
    form.onsubmit=async e=>{
      e.preventDefault();
      if(save.disabled || !(body.value.trim() || anchor.quote)) return;
      error.hidden=true; save.disabled=true;
      const now=Date.now(), id=asCopy?uid():(old?.id || uid()), sent=[body.value,topics.value];
      // Version 1 backups and notebook sync require a category. Retain legacy values on edit.
      const item={...anchor,id,category:old?.category ?? memoStore.MEMO_CATEGORIES[0],body:body.value.trim(),topics:memoStore.memoTopics(topics.value),fileTitle:String(old?.fileTitle||this.o.title||'').slice(0,500),created:old?.created || now,updated:Math.max(now,old?.updated||0),rev:uid()};
      try {
        if(asCopy){item.originId=old.originId||old.id;item.conflict=true;item.created=now;}
        this.memos=await memoStore.changeReadingMemo(this.memoKey(),id,item,asCopy?null:(old?.rev || null));
        this.memoLeft(place);
        [old,anchor,place,was,asCopy]=[item,item,id,sent,false];
        form.oninput();   // (what was typed on meanwhile is kept, over the version just saved)
        this.o.onNotebookChange?.();
        this.memoReady=true;
        if(this.dead)return;
        if(changed()){save.disabled=false;save.textContent='저장';d.setAttribute('aria-label',d.querySelector('strong').textContent='메모 고치기');}
        else{end();this.o.toast?.('저장했습니다');}
        this.refreshMemos();
      } catch(e) {
        if(e?.message==='memo-conflict'){this.memoReady=false;this.loadMemos();if(old){asCopy=true;save.textContent='사본으로 저장';}}
        error.textContent=e?.message==='memo-conflict'?'원래 메모가 바뀌었거나 삭제되었습니다. 쓰던 내용은 사본으로 저장할 수 있습니다.':'저장하지 못했습니다. 쓰던 내용은 그대로입니다. 다시 해 주세요.';
        error.hidden=false; save.disabled=false;
      }
    };
    form.onkeydown=e=>{ if(e.key==='Enter' && (e.ctrlKey || e.metaKey) && !e.isComposing){e.preventDefault();form.requestSubmit(save);} };
    if (document.querySelector('.lock-wrap')) return;   // (a paper that opened behind the lock: shown after it)
    d.showModal();
    body.focus();
  }

  panelClick(e) {
    if (e.target.closest('[data-peek]')) { this.peekStart(); return; }
    const mb = e.target.closest('[data-memo]'); if (mb) { this.memoPanelClick(mb); return; }
    const er = e.target.closest('[data-er]'); if (er) { this.erase(er.dataset.er); return; }
    if (e.target.closest('[data-case-of]')) { this.o.onCase(); return; }
    if (e.target.closest('[data-copyall]')) {
      const ms = this.listMarks().sort(readOrder);
      const header = [this.o.citeTitle?.() || this.o.title, this.o.sourceLine?.()].filter(Boolean).join(' · ');
      this.copy([header, '', ...ms.map((m) => `${this.citationPage(m.p).where}  ${m.text}`)].join('\n'));
      return;
    }
    const t = e.target.closest('[data-toc]');
    if (t) { const i = Number(t.dataset.toc), x = this.outline[i]; this.leave(); const top = this.scrollToPage(x.page, x.yf != null ? x.yf : x.y && this.pages[x.page] ? x.y / this.pages[x.page].h : 0); this.markHere(i, top); if (this.panelOver()) this.setPanel(false); return; }
    const m = e.target.closest('[data-mark]');
    if (m) {
      const mk = this.allMarks.find((x) => x.id === m.dataset.mark);
      if (mk) { this.leave(); this.scrollToPage(mk.p, mk.rects[0][1], true, mk.rects[0]); this.flash(mk.id); if (this.panelOver()) this.setPanel(false); }
    }
  }
  clearFlash() {
    clearTimeout(this.flashTimer);
    this.flashTimer = null;
    for (const x of this.flashBoxes || []) x.classList.remove('flash');
    for (const [x, shadow] of this.flashCues || []) x.style.boxShadow = shadow;
    this.flashBoxes = this.flashCues = null;
  }
  flash(id) {
    this.clearFlash();
    if (this.dead) return;
    const ids = new Set(id instanceof Set ? Array.from(id, String) : [String(id)]);
    const quiet = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const show = () => {
      // Scope the cue to this PDF, even when the other pane contains the same mark IDs.
      const pages = new Set();
      for (const m of this.allMarks) if (!m.del && ids.has(String(m.id))) pages.add(m.p);
      this.flashBoxes = []; this.flashCues = [];
      for (const n of pages) {
        const page = this.pages[n]?.el;
        if (!page) continue;
        for (const x of page.querySelectorAll('.mk[data-id]')) {
          if (!ids.has(x.dataset.id)) continue;
          if (quiet) {
            // One still tick at the start of the passage. The highlight group already dims it.
            this.flashCues.push([x, x.style.boxShadow]);
            x.style.boxShadow = '-3px 0 0 #000';
            ids.delete(x.dataset.id);
          } else {
            x.classList.add('flash'); this.flashBoxes.push(x);
          }
        }
      }
      this.flashTimer = setTimeout(() => this.clearFlash(), 1300);
    };
    if (quiet) show();
    else this.flashTimer = setTimeout(show, 350);
  }
}
