// The reader's 메모 (part of the Reader, reader.js): the passage is kept at the press, and a slip says so — with the way back,
// the issues last used and a place for one's own words, which nothing asks for. A memo is opened again in the same slip. It covers
// none of the text where the pages have their 1000 px (.wide): in the margin or at the foot of the right column, else on a line
// of its own under them. On a narrower reader it stands where the foot's tools stand. What it keeps is app-memo-store.js's (o.passages).
import { ICON, clamp, esc } from './reader.js';

const REST = 7000, WIDTH = 264;   // the line at the foot goes when it is let be; the slip in the margin (app.css)

export class ReaderSlip {
  // at.id: a memo kept before
  async keepMemo(at) {
    if (!at) return;
    if (!at.quote.trim()) { this.editMemo(at); return; }   // (a mark on a scan: words are all there is to keep)
    const { sel } = this, box = sel?.range?.getBoundingClientRect(), p = this.pages[at.p];
    const last = !box && (this.memoLines(at)?.get(at.p)?.at(-1) || at.rect), low = box ? box.bottom : p.el.getBoundingClientRect().top + (last ? last[1] + last[3] : at.y) * p.ch;
    this.slipShut(); this.hidePop();
    const it = await this.o.passages.keep({ ...at, quote: at.quote.trim() });
    if (this.dead) { this.o.passages.close(); return; }
    if (sel === this.sel && sel) { if (it) this.clearSel(); else this.selPop(); }   // (not stored, and said so: what was chosen stays)
    if (!it) return;
    this.slip = { ...it, at, low: low + this.scroller.scrollTop, names: [] };
    this.$('.rd-slip').innerHTML = `<b role="status"></b><button type="button" data-sl="write">내 말 쓰기</button><button type="button" data-sl="drop"></button><button type="button" class="ib" data-sl="x" aria-label="닫기">${ICON.close}</button>
      <textarea aria-label="내 말" placeholder="내 말" rows="2" maxlength="${it.most}"></textarea>
      <div class="sl-is" role="group" aria-label="쟁점"></div>`;
    const words = this.$('.rd-slip textarea'); words.value = it.words;
    this.slipDraw(); if (it.fresh) this.remember({ memo: it.id });
    this.slipFit(); if (!it.fresh) this.slipClear();
    // (with a mouse, what is typed next goes in the box, whatever the keyboard writes; until then the pages keep their keys: key)
    if (matchMedia('(pointer: fine)').matches) { words.setSelectionRange(it.words.length, it.words.length); words.focus({ preventScroll: true }); } else this.focusPages();
    this.$('.rd-slip b').textContent = it.fresh ? '담았습니다' : '메모';   // (into a line already there: a screen reader says it)
  }
  openMemo(m) {   // one without a passage (a scan's, or a place's) in its window
    if (!m.quote.trim()) { this.editMemo(m); return; }
    if (this.panelOver() && !this.$('.rd-panel').hidden) { this.leave(); this.setPanel(false); this.scrollToPage(m.p, m.y, false, m.rect); }
    this.keepMemo({ id: m.id, p: m.p, end: m.end, y: m.y, rect: m.rect, quote: m.quote });
  }
  slipDraw() {
    const x = this.slip; x.names = [...new Set([...x.names, ...x.issues, ...x.recent])];   // (each stays where it was first shown)
    this.$('.rd-slip [data-sl="drop"]').textContent = x.fresh && !x.words.trim() ? '되돌리기' : '삭제';
    this.$('.sl-is').innerHTML = x.names.map((t) => `<button type="button" class="mm-chip" data-sl="issue" aria-pressed="${x.issues.includes(t)}">${esc(t)}</button>`).join('')
      + `<button type="button" class="mm-chip" data-sl="more" aria-label="쟁점 고르기">쟁점${ICON.down}</button>`;
  }
  async slipAgain() {   // the memos were read anew: it may have been changed or deleted elsewhere
    const x = this.slip, now = x && await this.o.passages.again();
    if (!x || x !== this.slip || now === false) return;
    if (!now) { this.slipShut(); return; }
    if (now.words === x.words && String(now.issues) === String(x.issues)) return;
    const words = this.$('.rd-slip textarea'); if (words.value !== now.words) words.value = now.words;
    Object.assign(x, { words: now.words, issues: now.issues }); this.slipDraw(); this.slipFit();
  }
  // where it stands, settled again as the columns, the width or the size of the pages change
  slipFit() {
    const x = this.slip; if (!x) return;
    const b = this.$('.rd-slip'); b.hidden = false;
    const R = this.root.getBoundingClientRect(), s = this.scroller, v = s.getBoundingClientRect();
    let end = 0;   // (where the text ends at the right, past a memo's dot)
    for (let i = this.pageAtY(s.scrollTop); i <= this.pageAtY(s.scrollTop + s.clientHeight); i++) { const p = this.pages[i]; end = Math.max(end, p.el.getBoundingClientRect().right - p.cw * p.edge + 20); }
    const right = v.left + s.clientWidth, side = !this.$('.rd-panel').hidden;
    const at = this.panelOver() ? 'foot' : side ? 'side' : right - end >= WIDTH + 20 ? 'margin' : 'under';
    b.className = 'rd-slip ' + at;
    b.classList.toggle('open', !!x.writing || !x.fresh || at === 'side' || at === 'margin');
    b.style.setProperty('--below', innerHeight - R.bottom + 'px');   // (one paper above the other: how far its foot is from the keyboard's)
    { const t = this.$('.rd-slip textarea'), to = t.scrollTop; t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; t.scrollTop = to; }   // (as tall as its words, within app.css's)
    b.style.right = at === 'margin' ? R.right - right + 10 + 'px' : ''; b.style.top = '';
    if (at === 'margin') {
      x.top ??= this.pages[x.at.p].el.getBoundingClientRect().top + x.at.y * this.pages[x.at.p].ch - 12;
      b.style.top = clamp(x.top, v.top + 10, Math.max(v.top + 10, v.bottom - b.offsetHeight - 14)) - R.top + 'px';
    }
    this.$('.rd-panel').style.setProperty('--slip', at === 'side' ? b.offsetHeight + 'px' : '0px');   // (set on these two alone: on the whole reader every word of its pages would be styled anew)
    this.slipRest(); this.slipBack();
  }
  slipOpen() { return !!this.slip && this.$('.rd-slip').classList.contains('open'); }
  slipHeld() { const a = document.activeElement; return this.$('.rd-slip').contains(a) && !this.slipBlank(a); }
  slipBlank(t) { return !!this.slip && !this.slip.writing && t?.localName === 'textarea' && this.$('.rd-slip').contains(t); }   // (the box waiting for a first letter)
  slipRest() {
    clearTimeout(this.slipT);
    if (!this.slip || this.slipOpen()) return;
    this.slipT = setTimeout(() => { if (this.slipHeld() || (matchMedia('(pointer: fine)').matches && this.$('.rd-slip').matches(':hover'))) this.slipRest(); else this.slipShut(); }, REST);
  }
  // (the phone's back closes the box that lies over the pages, not the paper)
  slipBack() {
    const over = this.slipOpen() && this.panelOver();
    if (over !== !!this.slipFree) { this.slipFree?.(); this.slipFree = over ? this.o.backCloses?.(() => this.slipShut()) : null; }
  }
  // the passage stays in sight over the box and the keyboard (which may have moved the view down), as much of it as there is room for
  slipClear() {
    const x = this.slip, b = this.$('.rd-slip'); if (!x || !b.matches('.foot, .under')) return;
    const p = this.pages[x.at.p], top = p.el.getBoundingClientRect().top + x.at.y * p.ch;
    const over = top - 14 - Math.max(this.scroller.getBoundingClientRect().top, window.visualViewport?.offsetTop || 0), under = x.low - this.scroller.scrollTop + 14 - b.getBoundingClientRect().top;
    const by = Math.min(over, Math.max(0, under));
    if (by) this.scroller.scrollBy({ top: by, behavior: 'auto' });
  }
  slipAway() {   // (the pages have stopped with the passage out of sight: its slip goes, unless it is being written in)
    const x = this.slip; if (!x || !this.slipOpen() || this.slipHeld()) return;
    const v = this.scroller.getBoundingClientRect(), low = x.low - this.scroller.scrollTop, p = this.pages[x.at.p];
    if (low < v.top || p.el.getBoundingClientRect().top + x.at.y * p.ch > v.bottom) this.slipShut();
  }
  slipShut() {
    if (!this.slip) return;
    const b = this.$('.rd-slip'), held = b.contains(document.activeElement);
    this.slip = null; clearTimeout(this.slipT); this.slipFree?.(); this.slipFree = null;
    b.hidden = true; b.textContent = ''; this.$('.rd-panel').style.setProperty('--slip', '0px');
    this.o.passages.close();
    if (held) this.focusPages();
  }
  slipWrite() { this.slip.writing = true; this.slipFit(); this.$('.rd-slip textarea').focus({ preventScroll: true }); this.slipClear(); }
  // the memo just kept (id: its slip gone since), or this one: taken away. Not stored, or no: all stays as it was
  slipDrop(id = this.slip.id, fresh = true, undoing = false) {
    const x = this.slip?.id === id ? this.slip : null;
    return this.o.passages.drop(fresh, (back) => {
      if (back && !undoing) this.remember({ memo: id, back });   // (↩ next brings it back, as the notice does; the one after it is for its keeping)
      else { this.undoStack = this.undoStack.filter((e) => !id || e.memo !== id); this.paintUndo(); }
      if (x && x === this.slip) this.slipShut();
    }, x ? '' : id).then(() => this.slipAgain());
  }
  slipWire() {
    const b = this.$('.rd-slip');
    b.addEventListener('mousedown', (e) => { if (e.target.localName !== 'textarea') e.preventDefault(); });   // (the keys and the keyboard stay where they are)
    b.addEventListener('click', async (e) => {
      const x = this.slip, t = e.target.closest('[data-sl]'), does = t?.dataset.sl; if (!x) return;
      if (e.target.localName === 'textarea') x.writing = true;
      if (!does) return;
      this.slipRest();
      if (does === 'x') this.slipShut();
      if (does === 'write') this.slipWrite();
      if (does === 'drop') this.slipDrop(x.id, x.fresh);
      if (does === 'issue' || does === 'more') {
        const now = await this.o.passages.issue(does === 'issue' ? t.textContent : '', t);
        if (now && this.slip === x) { x.issues = now.issues; this.slipDraw(); this.slipFit(); }
      }
    });
    b.addEventListener('input', (e) => {
      const x = this.slip, t = e.target, first = !x.writing; Object.assign(x, { words: t.value, writing: true }); this.o.passages.write(x.words);
      if (t.value.length >= t.maxLength) this.o.toast('글이 너무 깁니다');
      this.slipDraw(); this.slipFit(); if (first) this.slipClear();
    });
    b.addEventListener('keydown', (e) => {
      if (e.isComposing || !(e.key === 'Escape' || e.key === 'Enter' && (e.ctrlKey || e.metaKey))) return;
      e.preventDefault(); this.slipShut();
    });
    this.onRoom = () => { if (this.slip?.writing) this.slipClear(); };
    window.visualViewport?.addEventListener('resize', this.onRoom);
  }
}
