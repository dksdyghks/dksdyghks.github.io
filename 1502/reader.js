// The reader: pages in one continuous column, pinch or buttons to zoom; text is chosen first, then marked.
//   A finger scrolls; a long press chooses the word under it, and moving on (without lifting) takes in more, letter by letter;
//   while it does (and while it moves a handle) a loupe above it shows the letters it covers, magnified.
//   The mouse drags over the text to choose it. Either way, two handles then set its ends exactly, and a small bar offers
//   형광펜 and 밑줄 colours and 복사. An Apple Pencil marks at once, in the way the last mark was made.
//   Marks follow the letters (a drag is turned into text ranges, never a free stroke) and are kept as page-relative boxes.
import { paintLoupe } from './reader-loupe.js?v=617055b587';
import { lib, pageItems } from './pdfkit.js?v=617055b587';
import { HAS_HAN, searchForm, hangulize, soft } from './naming.js?v=617055b587';
import * as casesMod from './cases.js?v=617055b587';
import { scanCases, linkCases, caseView, judgmentView, wireCase, cite, oldBand, caseLawNote, citeCopy, missingView, missingCites, COPY_NO } from './cases.js?v=617055b587';
import * as bills from './bills.js?v=617055b587';
import * as lawsMod from './laws.js?v=617055b587';
import { scanArticles, articleScope, scanCourtCases, articleQuery, courtQuery, artLabel, paras, lawGoKr, courtCite, pendingArt, pendingParas, dateText, corners } from './laws.js?v=617055b587';

import * as memoStore from './store.js?v=617055b587';

// Highlights are drawn at 45% with Multiply (on screen and in the exported PDF), so on white paper these come out as
// soft tints: butter, mint, sky, pink, lilac, apricot.
// the order marks are read in, the same wherever they are listed (표시 목록, 모두 복사, 넘겨 보기): page, then line, then
// left to right on a line — two marks are on one line when their first boxes overlap by half the lower one's height (their
// tops differ by a hair as the words' boxes do, which alone would put the right one first)
export function readOrder(a, b) {
  if (a.p !== b.p) return a.p - b.p;
  const ra = (a.rects && a.rects[0]) || [0, 0, 0, 0], rb = (b.rects && b.rects[0]) || [0, 0, 0, 0], h = Math.min(ra[3] || 0, rb[3] || 0) || 0.004;
  if (Math.abs(ra[1] - rb[1]) < h * 0.5) return ra[0] - rb[0] || ra[1] - rb[1];
  return ra[1] - rb[1];
}
export const HL = ['#FFE461', '#A8E9B8', '#ABD3FF', '#FFB3CC', '#CCBAFF', '#FFC78E'];
// (the rightmost, 주황, is the light one: a passage only lit up to read by — kept, synced and exported like any other, but
// no 표시: not in the 표시 list or its count, not walked through, not gathered — see isMark)
const HL_NAMES = ['노랑', '초록', '하늘', '분홍', '보라', '주황 · 가볍게'];
export const LIGHT_HL = '#FFC78E';
// a mark that counts as a 표시 (listed, counted, walked through, copied all together, found in the shelf's search): every
// one but the light orange highlighter
export function isMark(m) { return !!m && !m.del && !(m.kind === 'hl' && String(m.color || '').toUpperCase() === LIGHT_HL); }
// the reader's choices kept on this device, brought up to date once: 여백 맞춤 became the default (rdV 2) — an off kept from
// when it was a choice to turn on is let go, so it reaches this device too; an off chosen after that stays. (The column
// edges kept under the old key, shelf:col2:*, are cleared then too.) Returns the prefs to keep, or null when nothing changed.
export const PREFS_V = 2;
export function migratePrefs(prefs) {
  const p = { ...(prefs || {}) };
  if (p.rdV >= PREFS_V) return null;
  if (p.fitText === false) delete p.fitText;
  p.rdV = PREFS_V;
  try { for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i); if (k && k.startsWith('shelf:col2:')) localStorage.removeItem(k); } } catch (e) { /* not kept here */ }
  return p;
}
export const UL = ['#E5484D', '#2F6FEB', '#1E9E5A', '#3A4150'];

// ★ △ ✕ drawn the way one marks a printed cover with a pen (a five-line star, an open triangle, a cross)
export function gradeSVG(v) {
  if (v > 0) return '<svg viewBox="0 0 24 24" class="pen"><path d="M12.1 2.9L17.4 19.4L3.3 9.3L20.7 9.1L6.6 19.5L12.6 3.6"/></svg>'.repeat(v);
  if (v === -2) return '<svg viewBox="0 0 24 24" class="pen"><path d="M12.3 3.8L20.6 19.2L3.6 19.4L12.8 4.6"/></svg>';
  if (v === -1) return '<svg viewBox="0 0 24 24" class="pen"><path d="M5 5.2L19.2 19M18.8 4.8L5.3 19.3"/></svg>';
  if (v === -3) return '<svg viewBox="0 0 24 24" class="pen"><path d="M4.6 12.9L9.7 17.8L19.6 6.2"/></svg>';
  return '';
}
const UL_NAMES = ['빨강', '파랑', '초록', '먹색'];
const GAP = 14;
// after the last page: the paper itself, closed (its first page, small, on two more sheets), and the five pen marks under
// it; a mark chosen there is drawn onto that small cover by the red pen, as on a printed copy and as the shelf shows it
const END_TOP = 46, END_GAP = 24, END_ROW = 48, END_FOOT = 132;   // (the room at the foot is the floating tools')
// the marks as the pen draws them: stroke after stroke, each over its own length (pathLength 1)
const STROKES = { star: ['M12.1 2.9L17.4 19.4L3.3 9.3L20.7 9.1L6.6 19.5L12.6 3.6'], tri: ['M12.3 3.8L20.6 19.2L3.6 19.4L12.8 4.6'], x: ['M5 5.2L19.2 19', 'M18.8 4.8L5.3 19.3'], chk: ['M4.6 12.9L9.7 17.8L19.6 6.2'] };
export function penDraw(v) {
  let t = 0;
  const svg = (paths, dur) => `<svg viewBox="0 0 24 24" class="pen">${paths.map((d) => { const h = `<path class="ink" pathLength="1" d="${d}" style="--d:${t.toFixed(2)}s;--t:${dur}s"/>`; t += dur + 0.05; return h; }).join('')}</svg>`;
  if (v > 0) { let h = ''; for (let i = 0; i < v; i++) h += svg(STROKES.star, 0.44); return h; }
  if (v === -2) return svg(STROKES.tri, 0.48);
  if (v === -1) return svg(STROKES.x, 0.2);
  if (v === -3) return svg(STROKES.chk, 0.32);
  return '';
}
// a line's end inside the letters of a range, until it is known whether the two lines meet across a space (rangeText)
const LINE_END = '\uE000';
const SYLLABLE = '\u3131-\u318E\uAC00-\uD7A3\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF';   // Hangul and Hanja
const JOIN_WORD = new RegExp(`([${SYLLABLE}])${LINE_END}(?=[${SYLLABLE}])`, 'g');
// a long press chooses a word only this near the finger, in heights of its line (caretAt's distance, in which a step up or
// down counts four times one across: a finger between two lines, or a little before a line's first letter, still chooses)
const NEAR = 4;
function joinLines(s) {
  return s.replace(/\uE000[\s\uE000]*/g, LINE_END)   // (lines passed over in between, and their spaces, as one line end)
    .replace(JOIN_WORD, '$1').replace(/^\uE000|\uE000$/g, '').replace(/\uE000/g, '\n');
}
const MAX_PIXELS = 12e6;   // per canvas (Safari's hard limit is 16.7M)
const KEEP = 1;            // pages kept rendered beyond the visible ones (the one drawn ahead each way; any page further off has
                           // its small picture — AHEAD_ALL — at once when it comes back: 2 kept six canvases alive on an iPad,
                           // 19 MP, past what its Safari lets a page hold for long)
const BUDGET = 40e6;       // … and all the canvases together, about: zoomed in, each page fills one canvas (12 MP) and the part on screen a
                           // second, sharper one — with a page kept each way that came to 66 MP on an iPad at 2.5×, near what its
                           // Safari gives a page. Past the budget the page behind the reading, then the one ahead, keeps only its
                           // small picture until it is turned to (at the fitted size all are kept as before: 4 MP a page)
const SNAP_W = 520;        // a drawn page is also kept as a small picture this wide: shown at once when the page comes back
const AHEAD = 4;           // while the reader rests, pages this far ahead and behind get that picture ready
const SNAP_RADIUS = 24;   // long documents retain a small moving window, plus the first-page cover
const AHEAD_ALL = 80;      // … and a paper of up to this many pages has them all made (then 20 each way): a quick fling
                           // never shows a blank page (each is small: a JPEG 520 px wide, some tens of KB)
const FIT_GUTTER = 12;     // 여백 맞춤 on a phone: the room left beside the text column (8 put the letters against the glass)
const FIT_PX = 19;         // 여백 맞춤 on a wide screen: the body text no larger than this (CSS px; the column at 980 px was
                           // 23–30 px type on an iPad or a PC, a third of a page on the screen)
// 종이색: the page's white multiplied by a warm off-white (black stays black: body text 18.5:1 on it, about 15:1 under the
// dark mode's dimming); the same colour under every picture of a page (its small picture, the shelf's cover), the loupe
// and the end cover. 대비: the page drawn over itself in Multiply at this strength — each tone v becomes v·(1 − k + k·v):
// white and black stay, a grey #777 comes out #515151 (4.5 → 7.9:1 on white, 4.3 → 7.5:1 on the paper), a light grey line a little darker, a photo a little
// deeper; nothing is sharpened, so letters keep their shapes
export const PAPER = '#F6F0E3';
const CONTRAST_K = 0.6;
const FIT_WAIT = 1200;     // 여백 맞춤: how long a first open waits for the column's edges (else the whole page, this time)
const COLS = new Map();    // the text column of each paper read this session (analyze.textColumn; null: none sure)

const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const uid = () => 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

const ICON = {
  walk: '<svg viewBox="0 0 24 24"><path d="M4 7h9M4 12h6M4 17h9"/><path d="M15 8.5l4.5 3.5-4.5 3.5"/></svg>',
  prev: '<svg viewBox="0 0 24 24"><path d="M14.5 6l-6 6 6 6"/></svg>',
  next: '<svg viewBox="0 0 24 24"><path d="M9.5 6l6 6-6 6"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
  search: '<svg viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L20 20"/></svg>',
  list: '<svg viewBox="0 0 24 24"><path d="M8 6h12M8 12h12M8 18h12"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/></svg>',
  share: '<svg viewBox="0 0 24 24"><path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>',
  read: '<svg viewBox="0 0 24 24"><path d="M9 11V5.5a1.5 1.5 0 0 1 3 0V11m0-1.5V4.5a1.5 1.5 0 0 1 3 0V11m0-4.5a1.5 1.5 0 0 1 3 0V14a6 6 0 0 1-6 6h-1a6 6 0 0 1-5-2.7L3.6 13.8a1.6 1.6 0 0 1 2.6-1.9L9 15"/></svg>',
  hl: '<svg viewBox="0 0 24 24"><path d="M14.5 4.5l5 5-8 8H6.5v-5z"/><path d="M4 20h16"/></svg>',
  ul: '<svg viewBox="0 0 24 24"><path d="M7 4v7a5 5 0 0 0 10 0V4"/><path d="M5 20h14"/></svg>',
  copy: '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
  up: '<svg viewBox="0 0 24 24"><path d="M6 15l6-6 6 6"/></svg>',
  top: '<svg viewBox="0 0 24 24"><path d="M6 4.5h12"/><path d="M12 20V9M7.5 13.5L12 9l4.5 4.5"/></svg>',
  down: '<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>',
  close: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  side: '<svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M12 5v14"/></svg>',
  undo: '<svg viewBox="0 0 24 24"><path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>',
  erase: '<svg viewBox="0 0 24 24"><path d="M15.6 4.4l4 4a1.5 1.5 0 0 1 0 2.1L11 19H6.5l-3-3a1.5 1.5 0 0 1 0-2.1l10-9.5a1.5 1.5 0 0 1 2.1 0z"/><path d="M10 8.5l5.5 5.5M11 19h9"/></svg>',
  minus: '<svg viewBox="0 0 24 24"><path d="M6 12h12"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 6v12M6 12h12"/></svg>',
  book: '<svg viewBox="0 0 24 24"><path d="M12 6.6C10.4 5.3 7.9 4.7 4 4.9v13.3c3.9-.2 6.4.4 8 1.7 1.6-1.3 4.1-1.9 8-1.7V4.9c-3.9-.2-6.4.4-8 1.7z"/><path d="M12 6.6v13.3"/></svg>',
};

export class Reader {
  constructor(host, o) {
    this.host = host; this.o = o;
    this.doc = o.doc; this.N = o.doc.numPages;
    this.A = o.analyze;
    this.labels = (o.index && o.index.labels) || { offset: null, confident: false };
    this.texts = (o.index && o.index.pages) || null;
    // (the page texts go with it: a scan's chapters are mended by its printed 목차 box — analyze.tidyOutline)
    this.outlineData = o.analyze && o.analyze.tidyOutline ? o.analyze.tidyOutline((o.index && o.index.outline) || [], { pages: o.index && o.index.pages, ocr: !!(o.index && o.index.ocr) }) : (o.index && o.index.outline) || [];
    this.allMarks = (o.marks || []).slice();   // includes deletions (kept for syncing)
    this.undoStack = [];   // this reading's changes to marks, newest last (되돌리기)
    this.ocr = o.ocr || null;   // a scan's words, page by page (read by ocr.js)
    this.zoom = o.zoom > 0 ? o.zoom : 1;
    this.sel = null;   // the text chosen: { a, b } (two carets), its range and text
    const pref = o.prefs || {};
    this.hlColor = HL.includes(pref.hl) ? pref.hl : HL[0];
    this.ulColor = UL.includes(pref.ul) ? pref.ul : UL[0];
    this.lastMark = pref.last === 'ul' ? 'ul' : 'hl';
    // 여백 맞춤: the text column, not the page, fills the width, and the empty top and bottom of each page are cut (on unless
    // turned off on this device: the page whole on a phone was 6–7 px type)
    this.fitText = pref.fitText !== false;
    this.paper = pref.paper !== false;        // 종이색 (on unless turned off on this device)
    this.contrast = pref.contrast === true;   // 대비 (off unless chosen)
    this.cjFold = pref.cjFold === true;       // the colour dots' own row on a phone, folded away (kept on this device)
    this.col = null;                         // that column's edges, once known (analyze.textColumn)
    this.pages = [];
    this.walkList = []; this.walkI = 0; this.walking = false;
    this.stats = null;
    this.dead = false;
    // The comparison uses the same pages, layout, ink and zoom, with its own
    // viewport. Only the main reader owns the document editing handlers.
    if (o.comparison) {
      this.root = host;
      this.$ = s => host.querySelector(s);
      this.scroller = this.$('.rd-scroll'); this.pagesEl = this.$('.rd-pages');
      this.root.classList.toggle('paper', this.paper);
      this.root.classList.toggle('contrast', this.contrast);
      this.wire();
    } else this.build();
  }

  /* ---------------- frame ---------------- */
  build() {
    const r = this.root = el('div', 'rd');
    r.innerHTML = `
      <header class="rd-top">
        <button class="ib rd-back" aria-label="책장으로">${ICON.back}<span>책장</span></button>
        <div class="rd-title"><b></b></div>
        <div class="rd-acts">
          <!-- (읽기 화면's book button is taken away (12.12, the owner: the page numbers and such go missing there); readview.js stays, unreached) -->
          <button class="ib" data-a="search" aria-label="찾기">${ICON.search}</button>
          <button class="ib" data-a="panel" aria-label="목차·표시·메모·보기">${ICON.list}</button>
          <button class="ib" data-a="share" aria-label="내려받기와 인쇄">${ICON.share}</button>
        </div>
      </header>
      <div class="rd-find" hidden>
        <input type="search" placeholder="이 문서에서 찾기" enterkeyhint="search" autocomplete="off">
        <button type="button" class="rd-find-n" data-a="findlist" disabled></button>
        <button class="ib" data-a="prev" aria-label="이전">${ICON.up}</button>
        <button class="ib" data-a="next" aria-label="다음">${ICON.down}</button>
        <button class="ib" data-a="closefind" aria-label="닫기">${ICON.close}</button>
        <div class="rd-find-list" hidden></div>
      </div>
      <div class="rd-body">
        <div class="rd-scroll" tabindex="0"><div class="rd-pages"></div></div>
        <div class="rd-scrim" hidden></div>
        <aside class="rd-panel" hidden>
          <div class="seg"><button data-tab="toc" class="on">목차</button><button data-tab="marks">표시</button><button data-tab="memos">메모</button><button data-tab="view">보기</button></div>
          <div class="rd-panel-in"></div>
        </aside>
      </div>
      <div class="rd-tools" role="toolbar" aria-label="도구">
        <button data-walk aria-label="표시한 곳만 넘겨 보기">${ICON.walk}<span>넘겨 보기</span></button>
        <div class="rd-cj" role="group" aria-label="형광펜 색별로 건너가기" hidden></div>
        <button type="button" class="cj-pal" data-cjpal aria-label="색 점 펼치기" title="색 점 펼치기"><i class="pal"></i></button>
        <button data-undo aria-label="되돌리기" title="되돌리기 (⌘Z)" hidden>${ICON.undo}<span>되돌리기</span></button>
        <button data-erase aria-label="표시 지우기" title="표시 지우기">${ICON.erase}<span>지우기</span></button>
        <button data-top aria-label="맨 위로" title="맨 위로">${ICON.top}<span>맨 위로</span></button>
        <button type="button" class="rd-tpg"></button>
        <div class="rd-erase" hidden></div>
      </div>
      <div class="rd-walk" role="toolbar" aria-label="표시한 곳만 넘겨 보기" hidden>
        <button type="button" class="wb" data-w="prev" aria-label="이전">${ICON.prev}</button>
        <span class="wn" aria-live="polite"></span>
        <button type="button" class="wb" data-w="next" aria-label="다음">${ICON.next}</button>
        <div class="wcolors"></div>
        <span class="wsep"></span>
        <button type="button" class="wb" data-w="stop" aria-label="끝내기">${ICON.close}</button>
      </div>
      <div class="rd-ind">
        <button class="ib rd-zoom" data-a="zout" aria-label="작게">${ICON.minus}</button>
        <button class="rd-pg" data-a="jump"></button>
        <button class="ib rd-zoom" data-a="zin" aria-label="크게">${ICON.plus}</button>
      </div>
      <div class="rd-ret" hidden><button type="button" class="rt-go" data-ret="go"></button><button type="button" class="rt-x" data-ret="x" aria-label="돌아가기 닫기">${ICON.close}</button></div>
      <div class="rd-pop" hidden></div>
      <div class="rd-note" hidden></div>`;
    this.host.appendChild(r);
    this.$ = (s) => r.querySelector(s);
    this.scroller = this.$('.rd-scroll'); this.pagesEl = this.$('.rd-pages');
    this.$('.rd-title b').textContent = this.o.title || '';
    this.tabs = this.o.tabs || [];
    this.renderTabs();
    this.wireTabDrag();
    this.$('.rd-title').addEventListener('click', (e) => {
      if (this.tabDragged) { this.tabDragged = false; e.stopPropagation(); return; }   // (the click that ends a drag: no switch)
      const x = e.target.closest('[data-doc-x]');
      if (x) { e.stopPropagation(); this.o.onTabClose && this.o.onTabClose(x.dataset.docX); return; }
      const t = e.target.closest('[data-doc]');
      if (t && t.dataset.doc !== this.o.id) { this.o.onTab && this.o.onTab(t.dataset.doc); return; }
      if (e.target.closest('.rd-tabcount')) this.o.onTabList && this.o.onTabList();
      const more = e.target.closest('.rd-tabmore'); if (more) this.o.onTabList && this.o.onTabList(more);   // (a menu under it)
      if (e.target.closest('.rd-mode [data-mode="read"]') && this.endCompare) this.endCompare();
    });
    // (the pair opened or closed: 읽기 | 나란히 says which, to a screen reader too)
    new MutationObserver(() => { const on = r.classList.contains('rd-paired'); if (this.tabsNarrow && on !== this.pairedShown) { this.pairedShown = on; this.renderTabs(); return; } this.pairedShown = on; for (const m of r.querySelectorAll('.rd-mode button')) { const v = String(m.dataset.mode === 'read' ? !on : on); if (m.getAttribute('aria-pressed') !== v) m.setAttribute('aria-pressed', v); } }).observe(r, { attributes: true, attributeFilter: ['class'] });
    this.$('.rd-back').onclick = () => this.o.onClose && this.o.onClose();
    r.querySelector('.rd-acts').onclick = (e) => { const b = e.target.closest('[data-a]'); if (b) this.action(b.dataset.a, b); };
    r.querySelector('.rd-ind').onclick = (e) => { const b = e.target.closest('[data-a]'); if (b) this.action(b.dataset.a, b); };
    r.querySelector('.rd-find').onclick = (e) => { const b = e.target.closest('[data-a]'); if (b) this.action(b.dataset.a, b); const it = e.target.closest('[data-hit]'); if (it) this.gotoHit(Number(it.dataset.hit)); };
    const fin = this.$('.rd-find input');
    fin.addEventListener('keydown', (e) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Escape') { e.stopPropagation(); this.action('closefind'); }
      if (e.key !== 'Enter') return;
      e.preventDefault();
      clearTimeout(this.findT);
      if (this.findQ === fin.value.trim() && this.hits?.length) this.action(e.shiftKey ? 'prev' : 'next');
      else if (!this.findRequest || this.findQ !== fin.value.trim()) this.find(fin.value);
    });
    const queueFind = (e) => {
      this.resetFind();
      if (this.$('.rd-find').hidden) { this.findPaused = !!fin.value.trim(); return; }
      if (!e.isComposing && fin.value.trim()) this.findT = setTimeout(() => {
        if (!this.dead && !this.$('.rd-find').hidden) this.find(fin.value);
      }, 350);
    };
    fin.addEventListener('input', queueFind);
    fin.addEventListener('compositionend', queueFind);
    this.$('.rd-tools').onclick = (e) => {
      if (e.target.closest('.cj-fold')) { this.cjSetFold(true); return; }
      if (e.target.closest('[data-cjpal]')) { this.cjSetFold(false); return; }
      const cj = e.target.closest('.cj-dot'); if (cj) { if (!e.detail) this.cjGo(cj.dataset.c, 1); return; }   // (Enter / Space: the next; a finger or the mouse is read by cjWire)
      if (e.target.closest('[data-walk]')) { this.walkStart(); return; }
      if (e.target.closest('[data-undo]')) { this.undo(); return; }
      const er = e.target.closest('[data-er]'); if (er) { this.$('.rd-erase').hidden = true; this.erase(er.dataset.er); return; }
      if (e.target.closest('[data-erase]')) { this.toggleErase(); return; }
      if (e.target.closest('[data-top]')) { this.$('.rd-erase').hidden = true; this.clearSel(); this.scrollToPage(0, 0, false); }
      if (e.target.closest('.rd-tpg')) { this.$('.rd-erase').hidden = true; this.jump(); }   // (the page number, in the pill on phones)
    };
    this.$('.rd-cj').addEventListener('scroll', () => this.cjMore(), { passive: true });
    this.cjWire();
    this.$('.rd-panel .seg').onclick = (e) => { const b = e.target.closest('[data-tab]'); if (b) this.showTab(b.dataset.tab, true); };
    this.$('.rd-walk').onclick = (e) => {
      const c = e.target.closest('[data-wc]');
      if (c) { const cur = this.walkList[this.walkI]; this.walkColor = this.walkColor === c.dataset.wc ? null : c.dataset.wc; this.walkBuild(); this.walkGo(this.walkNear(cur)); return; }
      const b = e.target.closest('[data-w]'); if (!b) return;
      if (b.dataset.w === 'next') this.walkGo(this.walkI + 1);
      else if (b.dataset.w === 'prev') this.walkGo(this.walkI - 1);
      else this.walkStop();
    };
    this.$('.rd-panel-in').onclick = (e) => this.panelClick(e);
    this.$('.rd-panel-in').addEventListener('change', (e) => this.viewChange(e));
    r.classList.toggle('paper', this.paper); r.classList.toggle('contrast', this.contrast);
    this.$('.rd-scrim').onclick = () => this.setPanel(false);   // (a tap beside the panel, over the page, closes it)
    this.$('.rd-ret').onclick = (e) => { const b = e.target.closest('[data-ret]'); if (!b) return; if (b.dataset.ret === 'go') this.goBack(); else this.dropRet(); };
    this.wire();
  }

  buildEnd() {
    this.endEl = el('div', 'rd-end');
    // (each mark with the name the owner gave it — 인용 후보, 중요, 핵심, 끝남, 보류, 안 씀 — as in the file menu: a closing card says
    // what a mark means, not a bare 3-star rating)
    const nm = (n) => { try { const v = this.o.markName && this.o.markName(n); return v ? String(v) : ''; } catch (e) { return ''; } };
    const gb = (n, label, g) => { const t = nm(n); return `<button type="button" data-star="${n}" aria-label="${label}${t ? ' · ' + esc(t) : ''}" aria-pressed="false">${gradeSVG(g)}${t ? `<span class="mark-lbl">${esc(t)}</span>` : ''}</button>`; };
    this.endEl.innerHTML = `<div class="end-cover" aria-hidden="true"><i class="es s3"></i><i class="es s2"></i><span class="ec-pg"><img alt="" decoding="async" hidden></span><span class="end-mark"></span></div>
      <div class="rd-grade" role="group" aria-label="평가">${gb(1, '별 1개', 1)}${gb(2, '별 2개', 1)}${gb(3, '별 3개', 1)}<span class="sep"></span>${gb(-3, '체크', -3)}${gb(-2, '세모', -2)}${gb(-1, '엑스', -1)}</div>`;
    this.endEl.onclick = (e) => { const b = e.target.closest('[data-star]'); if (!b) return; const n = Number(b.dataset.star); const v = n === this.stars ? 0 : n; this.setStars(v, true); this.o.onRate && this.o.onRate(v); };   // the same choice again clears it
    // a mouse over a mark shows, faintly, what a click would draw (the stars before it too)
    const row = this.endEl.querySelector('.rd-grade');
    row.addEventListener('pointerover', (e) => {
      if (e.pointerType !== 'mouse') return;
      const b = e.target.closest('[data-star]'), n = b ? Number(b.dataset.star) : 0;
      row.querySelectorAll('[data-star]').forEach((x) => { const k = Number(x.dataset.star); x.classList.toggle('pre', !!n && (n > 0 ? k > 0 && k <= n : k === n)); });
    });
    row.addEventListener('pointerleave', () => row.querySelectorAll('.pre').forEach((x) => x.classList.remove('pre')));
    this.pagesEl.appendChild(this.endEl);
    this.watchEnd();
    this.setStars(this.o.stars || 0);
  }

  async start() {
    const first = await this.doc.getPage(1);
    if (this.dead) return;
    const vp = first.getViewport({ scale: 1 });
    const fragment = document.createDocumentFragment();
    for (let i = 0; i < this.N; i++) {
      const p = { n: i, w: vp.width, h: vp.height, sized: i === 0, el: el('div', 'pg'), canvas: null, cScale: 0, task: null, tl: null, tlScale: 0, items: null, fn: null, pdfPage: i === 0 ? first : null };
      p.el.dataset.n = i;
      fragment.appendChild(p.el);
      this.pages.push(p);
    }
    this.pagesEl.appendChild(fragment);
    // the paper's saved cover (the shelf's thumbnail: o.cover, a Blob or an address) is the first page's picture until it is
    // drawn — a first open shows the paper at once, never a white page
    if (this.o.cover) {
      try {
        const url = typeof this.o.cover === 'string' ? this.o.cover : URL.createObjectURL(this.o.cover);
        if (typeof this.o.cover !== 'string') this.coverUrl = url;
        this.pages[0].cover = url; this.pages[0].el.style.backgroundImage = `url("${url}")`;
      } catch (e) { /* none */ }
    }
    if (!this.o.comparison) this.buildEnd();
    // 여백 맞춤: the column's edges are known before the pages are first laid out, so they are laid out once (a slow read is
    // not waited on: comparison can finish fitting once measurements arrive)
    if (this.fitText) {
      let timer;
      const c = await Promise.race([this.column(), new Promise(r => { timer = setTimeout(r, FIT_WAIT); })]);
      clearTimeout(timer);
      if (c) this.useColumn(c);
    }
    if (this.dead) return;
    if (this.o.comparison) {
      this.peer = this.o.comparison;
      this.peer.peer = this;
      this.zoom = this.peer.zoom;
      this.paper = this.peer.paper; this.contrast = this.peer.contrast;
      this.root.classList.toggle('paper', this.paper);
      this.root.classList.toggle('contrast', this.contrast);
      this.fitText = this.peer.fitText;
      this.peer.refreshFit();
    }
    this.layout();
    this.drawAllMarks(true);
    if (!this.o.comparison) this.markCount();
    const to = this.o.at || {};
    this.scrollToPage(clamp(to.page || 0, 0, this.N - 1), to.y || 0, false, to.memoRect);
    this.restoreColumn(to.page, to.x);
    this.lastW = this.scroller.clientWidth;
    this.update();
    if (this.o.comparison) {
      // Size distant pages as they come into view. No outline, OCR, grading
      // or focus transfer is needed to consult a second document.
      for (const side of [this,this.peer]) if (side.fitText && !side.col) side.column().then(c => {
        if (!c?.col || this.dead || side.dead || !side.fitText || side.col) return;
        side.useColumn(c); this.refreshPair();
      });
      await this.firstPaint();
      return;
    }
    // The fit calculation only samples the first pages. A long document
    // should not trigger a PDF.js request for every page at opening.
    this.sizeAll(this.N > AHEAD_ALL ? this.widthSample() : this.N);
    if (!matchMedia('(pointer: coarse)').matches) this.scroller.focus({ preventScroll: true });
    this.stats = null;
    this.sampleStats();
    if (to.query) { this.action('search'); this.$('.rd-find input').value = to.query; this.find(to.query, to.page); }
    if (to.mark) { const mk = this.allMarks.find((m) => m.id === to.mark && !m.del && m.rects); if (mk) { this.scrollToPage(mk.p, mk.rects[0][1], false, mk.rects[0]); this.flash(mk.id); } }
    this.loadOutline();
    // start() is done when the pages in view are drawn (each its canvas, or its picture): whoever shows the reader then —
    // a tab switch keeps the paper on screen until this — never shows an undrawn page (a slow one is not waited on long)
    await this.firstPaint(this.o.paintWait > 0 ? this.o.paintWait : 2500);
  }
  // the pages on screen all have their drawing or their picture; resolves at once if so, else when they do (or after ms)
  inViewPainted() {
    const [a, b] = this.inView(), s = this.scroller, top = s.scrollTop, bot = top + s.clientHeight;
    for (let i = a; i <= b; i++) { const p = this.pages[i]; if (p && p.top < bot && p.top + p.ch > top && !p.canvas && !p.snap && !p.cover && p.failed !== this.scale) return false; }   // (a page that failed to draw is not waited on: it is tried again later)
    return true;
  }
  firstPaint(ms = 2500) {
    if (this.dead || !this.pages.length || this.inViewPainted()) return Promise.resolve(true);
    return new Promise((resolve) => {
      const done = (v) => { clearTimeout(t); this.paintWaiters = (this.paintWaiters || []).filter((f) => f !== check); resolve(v); };
      const check = () => { if (this.dead || this.inViewPainted()) done(!this.dead); };
      const t = setTimeout(() => done(false), ms);
      (this.paintWaiters = this.paintWaiters || []).push(check);
    });
  }
  painted() { for (const f of (this.paintWaiters || []).slice()) f(); }

  setIndex(index) {
    if (!index || this.dead) return;
    const had = this.texts;
    this.texts = index.pages || this.texts;
    if (this.texts !== had) {   // the pages before each page are known now: its citations are read again in their sections
      this.scopes = null;
      for (const p of this.pages) if (p.tl && p.casesSrc) this.casesFor(p, p.casesSrc);
    }
    if (index.labels && index.labels.confident) { this.labels = index.labels; this.updateInd(); }
    if (index.outline && index.outline.length && (!this.outline || !this.outline.length || this.outline === this.outlineData)) { this.outlineData = this.A && this.A.tidyOutline ? this.A.tidyOutline(index.outline, { pages: index.pages, ocr: !!index.ocr }) : index.outline; this.outline = this.outlineData; if (!this.$('.rd-panel').hidden && this.tab === 'toc') this.showTab('toc'); }
    if (!this.$('.rd-panel').hidden && this.tab === 'marks') this.showTab('marks');
  }

  async sampleStats() {
    if (!this.A?.docStats) return;
    try {
      const sample = [];
      for (let i = 0; i < Math.min(this.N, 6); i++) {
        sample.push((await pageItems(this.doc, i)).page);
        if (this.dead) return;
      }
      this.stats = this.A.docStats(sample);
      if (!this.labels.confident && !this.o.index) {   // no stored numbering (older upload): read it from the first pages
        const more = sample.slice();
        for (let i = more.length; i < Math.min(this.N, 14); i++) {
          more.push((await pageItems(this.doc, i)).page);
          if (this.dead) return;
        }
        const l = this.A.pageLabels(more);
        if (l && l.confident) { this.labels = l; this.updateInd(); }
      }
    } catch (e) { /* the reader works without it */ }
  }

  /* ---------------- 여백 맞춤 ---------------- */
  // The text column's edges (analyze.textColumn), read once per paper from its first pages and kept on this device; with
  // them, the sizes of the pages read (so the first layout already has them). Resolves { col, sizes } (col null: none sure),
  // or null when the pages could not be read.
  column() {
    if (this.colP) return this.colP;
    // (by the shelf's own id first: a PDF's fingerprint, its /ID, may be shared by another edition with other margins)
    const fp = this.doc.fingerprints && this.doc.fingerprints[0];
    const key = 'shelf:col3:' + (this.o.id || fp || '');   // (col3: with the body size and the text's top and bottom)
    const ok = (c) => c === null || (c && c.W > 0 && c.H > 0 && ['odd', 'even'].every((k) => c[k] && Number.isFinite(c[k].l) && Number.isFinite(c[k].r) && c[k].r > c[k].l)
      && (c.t == null || (Number.isFinite(c.t) && Number.isFinite(c.b) && c.b > c.t && c.t >= 0 && c.b <= c.H + 1)));
    if (fp || this.o.id) {
      if (COLS.has(key)) return (this.colP = Promise.resolve({ col: COLS.get(key), sizes: [] }));
      try { const v = localStorage.getItem(key); if (v != null) { const c = JSON.parse(v); if (ok(c)) { COLS.set(key, c); return (this.colP = Promise.resolve({ col: c, sizes: [] })); } } } catch (e) { /* not kept here */ }
    }
    this.colP = (async () => {
      const pdfjs = await lib(), sample = [], sizes = [];
      for (let i = 0; i < Math.min(this.N, 8); i++) {
        if (this.dead) return null;
        const r = await pageItems(this.doc, i, this.pages[i] && this.pages[i].pdfPage);
        // (text set across or up the page — a download stamp along the margin — is no edge of the column)
        sample.push(upright(pdfjs, r));
        sizes.push([i, r.pdfPage, r.page.W, r.page.H]);
      }
      const col = this.A && this.A.textColumn ? this.A.textColumn(sample) : null;
      if (ok(col)) { COLS.set(key, col); try { localStorage.setItem(key, JSON.stringify(col)); } catch (e) { /* not kept */ } }
      return { col: ok(col) ? col : null, sizes };
    })().catch(() => { this.colP = null; return null; });
    return this.colP;
  }
  // the column's edges taken (before a layout): the pages read have their own sizes, the pages not yet sized the column's
  useColumn(c) {
    if (!c || this.dead) return;
    for (const [i, pg, w, h] of c.sizes || []) { const p = this.pages[i]; if (p && !p.sized) { p.pdfPage = p.pdfPage || pg; p.w = w; p.h = h; p.sized = true; } }
    this.col = c.col;
    if (this.col) for (const p of this.pages) if (!p.sized) { p.w = this.col.W; p.h = this.col.H; }
  }
  // the column's edges on this page (its side of a spread), or null for a page of another size (a cover: centred whole)
  colOf(p) {
    const c = this.col;
    return c && Math.abs(p.w - c.W) < 1 && Math.abs(p.h - c.H) < 1 ? c[p.n % 2 === 0 ? 'odd' : 'even'] : null;
  }
  fitOn() { return !!(this.fitText && this.col); }
  // what of a page is seen, in CSS px from its top left: 여백 맞춤 cuts its top and bottom (c0, c1) and the column of pages
  // its sides (a page wider than the column: its margin-left below 0) — only this is drawn (draw), so a page's canvas holds
  // only what is on the screen
  // (on a wide screen, where the whole width of a page is on the screen, only its text column and a little room either side
  // are drawn — the rest of the margin is the page's own colour beneath, blank paper as it is, and what a margin holds
  // besides — a download stamp up its side — is left out as on a phone)
  visBox(p) {
    let x0 = p.ml < 0 ? Math.min(p.cw, -p.ml) : 0;
    let x1 = this.fitOn() && this.inner ? clamp(this.inner - (p.ml || 0), x0, p.cw) : p.cw;
    const e = this.fitOn() && p.c0 + p.c1 > 0 ? this.colOf(p) : null;
    if (e) {
      const sc = this.scale * (p.k || 1), room = this.pad() + 6;
      x0 = clamp(Math.max(x0, e.l * sc - room), 0, p.cw); x1 = clamp(Math.min(x1, e.r * sc + room), x0, p.cw);
    }
    return { x0, y0: Math.min(p.ch, p.c0 || 0), x1, y1: Math.max(0, p.ch - (p.c1 || 0)) };
  }
  // the words of a page out of sight (a running head or foot cut off by 여백 맞춤, a stamp in a margin beside the column) are
  // taken out of its text layer — none can be chosen, copied, marked, found or read aloud; put back when they are seen again
  hideCut(p) {
    if (!p.tl || !p.spans || !p.items) return false;
    const b = this.visBox(p), sc = this.scale * (p.k || 1), it = p.items.items;
    const whole = b.x0 <= 0.5 && b.y0 <= 0.5 && b.x1 >= p.cw - 0.5 && b.y1 >= p.ch - 0.5;
    let moved = false;
    for (let k = 0; k < p.spans.length; k++) {
      const sp = p.spans[k], i = it[k];
      if (!sp || !i) continue;
      let out = false;
      if (!whole) {   // (a space too: alone in the margin it would still give a mark a box there)
        const cx = (i.x + (i.w || 0) / 2) * sc, cy = (i.y - 0.35 * i.h) * sc;
        out = cx < b.x0 - 0.5 || cx > b.x1 + 0.5 || cy < b.y0 - 0.5 || cy > b.y1 + 0.5;
      }
      if (out === !!sp.cutOff) continue;
      moved = true; sp.cutOff = out;
      if (out) { const ph = sp.ph || (sp.ph = document.createComment('')); if (sp.parentNode) sp.replaceWith(ph); }
      else if (sp.ph && sp.ph.parentNode) sp.ph.replaceWith(sp);
    }
    if (moved) { p.bodySz = null; if (p.casesSrc) this.casesFor(p, p.casesSrc); if (this.findQ) this.paintHits(p); }
    return moved;
  }
  // what of a page is shown under 여백 맞춤, top to bottom (points): the paper's text from top to bottom, or more on a page
  // whose own text reaches past it (checked once its words are read: textLayer); null: the page is shown whole
  cutOf(p) {
    const c = this.col;
    // (the first page is shown whole: its title, journal and DOI are often drawn, not set in text, and no reading of its
    // words can say where they are)
    if (!c || c.t == null || p.n === 0) return null;
    return { t: Math.min(c.t, p.bt != null ? p.bt : Infinity), b: Math.max(c.b, p.bb != null ? p.bb : -Infinity) };
  }
  // a page's own text past the paper's top or bottom: that page is cut less (once; laid out again where the reader is)
  checkCut(p, pdfjs) {
    const c = this.col;
    if (p.cutChecked || !c || c.t == null || p.n === 0 || !p.items || !p.tc || !p.pdfPage || !this.A || !this.A.textBounds) return;
    p.cutChecked = true;
    let v = null;
    try { v = this.A.textBounds(upright(pdfjs, { page: p.items, textContent: p.tc, pdfPage: p.pdfPage }), this.stats || { bodySize: c.body }); } catch (e) { return; }
    // A largely graphical page may have only a caption or a couple of
    // footnotes. Do not apply the surrounding pages' vertical crop to it.
    if (!v) v = {t:0,b:p.h};
    const room = Math.max(4, (c.body || 10) * 0.6), cut = this.cutOf({ n: p.n });
    const bt = v.t - room < cut.t - 1 ? Math.max(0, v.t - room) : null, bb = v.b + room > cut.b + 1 ? Math.min(p.h, v.b + room) : null;   // (a point over: the paper's own rounding)
    if (bt == null && bb == null) return;
    p.bt = bt; p.bb = bb;
    if (!this.fitOn()) return;
    if (this.press || this.drag || this.two) this.fitPending = true;
    else this.keepPlace(() => this.layout());
  }
  // 여백 맞춤 turned on or off: kept for the next paper too, and the pages fitted again, once, where the reader is. A paper
  // with no sure column (a scan, an odd layout) says so and stays whole; the choice kept as it was, the box left unticked.
  async setFitText(on, box) {
    const ask = (this.fitAsk = (this.fitAsk || 0) + 1);
    if (on && !this.col) {
      const c = await this.column();
      if (this.dead || ask !== this.fitAsk) return;
      if (!c || !c.col) {
        if (box) box.checked = false;
        this.o.toast && this.o.toast('이 문서는 본문 폭을 찾지 못해 쪽 전체로 봅니다', 3600);
        return;
      }
      this.fitText = true;
      this.o.onPrefs && this.o.onPrefs({ fitText: true });
      this.keepPlace(() => { this.useColumn(c); this.zoom = 1; this.relayout(); });
    } else {
      this.fitText = !!on;
      this.o.onPrefs && this.o.onPrefs({ fitText: this.fitText });
      this.keepPlace(() => { this.zoom = 1; this.relayout(); });
    }
    if (this.peer && !this.o.comparison) {
      // Mirror the choice without writing a second preference. A scan with
      // no reliable column retains the whole page.
      const other = this.peer;
      other.fitText = this.fitText; other.zoom = 1;
      if (this.fitText && !other.col) {
        const c = await other.column();
        if (this.dead || this.peer !== other || ask !== this.fitAsk) return;
        other.useColumn(c);
      }
      this.refreshPair();
    }
    // (a zoom taken before is let go: the fitted size is the point — zoomed 1.5x, the column would be half again the screen)
    this.update();
    this.updateInd();
    if (!this.$('.rd-panel').hidden && this.tab === 'view') this.showTab('view');
  }

  /* ---------------- geometry ---------------- */
  pad() { return this.scroller.clientWidth > 700 ? 28 : this.fitOn() ? FIT_GUTTER : 10; }
  refreshFit() {
    clearTimeout(this.pairTimer);
    if (this.dead || !this.scale) return;
    if (this.press || this.drag || this.two || !this.scroller.clientWidth) { this.fitPending = true; return; }
    this.fitPending = false;
    this.lastW = this.scroller.clientWidth;
    this.keepPlace(() => {
      if (this.pendingSizes) {
        for (const [p, size] of this.pendingSizes) if (!p.sized) Object.assign(p, size);
        this.pendingSizes = null;
      }
      this.relayout();
    }, !!this.pendingSizes);
    this.update();
  }
  // A missed lift can leave a gesture open indefinitely. Wait for its actual
  // end instead of polling. Finish the old stroke before replacing its text layer.
  resumeFit() {
    if (!this.fitPending || this.dead || this.press || this.drag || this.two) return;
    this.fitPending = false;
    this.pairTimer = setTimeout(() => this.refreshFit(), 0);
  }
  refreshPair() { this.refreshFit(); this.peer?.refreshFit(); }
  fitScale() {
    const own = this.ownFitScale(), other = this.peer;
    // Same apparent type size despite different PDF point sizes and margins.
    // Never crop an unmeasured paper or enlarge text beyond either pane.
    if (!other || !this.fitOn() || !other.fitOn() || !(this.col.body > 0 && other.col.body > 0)
        || !other.scroller.clientWidth) return own;
    return Math.min(own, other.ownFitScale() * other.col.body / this.col.body);
  }
  widthSample() { return Math.min(20, this.pages.length); }
  ownFitScale() {
    const cw = this.scroller.clientWidth - 2 * this.pad();
    if (this.fitOn()) {   // the wider side's column across the width (and no wider than a page is ever drawn)
      const c = this.col, w = Math.max(c.odd.r - c.odd.l, c.even.r - c.even.l);
      // (the body text no larger than FIT_PX: on a phone the width is what limits, on an iPad or a PC this)
      const cap = c.body > 0 ? FIT_PX / c.body : Infinity;
      return Math.max(0.2, Math.min(Math.min(cw, 980) / w, cap));
    }
    const maxW = Math.max(...this.pages.slice(0, this.widthSample()).map((p) => p.w));
    return Math.max(0.2, Math.min(cw, 980) / maxW);
  }
  layout() {
    const {clientWidth:w, clientHeight:h} = this.scroller;
    this.base = this.fitScale();
    this.scale = this.base * this.zoom;
    for (const q of this.pages) if (q.detail && q.detail.scale !== this.scale) this.dropDetail(q);   // (laid at the old size)
    const fit = this.fitOn(), pad = this.pad();
    // 여백 맞춤: the pages are as wide as their scale makes them, the column across the screen and the margins cut off
    // beside it (.rd.fit-text: the column of pages clips them — no sideways scroll at the fitted size). Everything on a
    // page is placed in its own share of the page, so the marks, the words and the citations' marks stay on their letters.
    let inner = 0;
    if (fit) {
      const c = this.col, cw = Math.max(c.odd.r - c.odd.l, c.even.r - c.even.l) * this.scale;
      const full = Math.max(0, ...this.pages.filter((p) => this.colOf(p)).map((p) => Math.round(p.w * this.scale)));
      inner = Math.round(Math.max(cw + 2 * pad, Math.min(this.scroller.clientWidth, full + 2 * pad)));
    }
    // the pages cut at the top and bottom too (여백 맞춤): each page keeps its whole size, so everything on it stays in its own
    // share of the page; it is drawn up over the gap above (its top margin less) and clipped (clip-path) to its text, top to
    // bottom — p.top stays the top of the whole page, p.c0 and p.c1 are what is cut off above and below
    let y = GAP, prevBot = 0, lastC1 = 0;
    for (const p of this.pages) {
      // (a page of another size — a cover — has no column to fit: it is drawn small enough to be seen whole)
      const k = fit && !this.colOf(p) ? Math.min(1, (inner - 2 * pad) / (p.w * this.scale)) : 1;
      if (k !== (p.k || 1)) { if (p.cScale) p.cScale = -1; p.tlScale = 0; }
      p.k = k;
      const sc = this.scale * k;
      p.cw = Math.round(p.w * sc); p.ch = Math.round(p.h * sc);
      const v = fit && this.colOf(p) ? this.cutOf(p) : null;
      const c0 = v ? Math.max(0, Math.floor(v.t * sc)) : 0, c1 = v ? Math.max(0, Math.floor((p.h - v.b) * sc)) : 0;
      p.c0 = c0; p.c1 = c1;
      p.top = y - c0; y = p.top + p.ch - c1 + GAP;
      p.el.style.marginTop = (p.top - prevBot) + 'px';   // (in the flow: from the bottom of the page before, whole)
      prevBot = p.top + p.ch; lastC1 = c1;
      p.el.style.clipPath = c0 || c1 ? `inset(${c0}px -40px ${c1}px -40px)` : '';
      p.el.classList.toggle('cut', !!(c0 || c1));
      p.el.style.width = p.cw + 'px'; p.el.style.height = p.ch + 'px';
      p.el.style.setProperty('--scale-factor', sc);
      if (fit) {
        const e = this.colOf(p);
        let ml = (inner - p.cw) / 2;   // (a page that fits: centred)
        if (p.cw > inner && e) ml = clamp((inner - (e.r - e.l) * sc) / 2 - e.l * sc, inner - p.cw, 0);
        p.ml = Math.round(ml);
        p.el.style.marginLeft = p.ml + 'px';
      } else { p.ml = 0; p.el.style.marginLeft = ''; }
    }
    this.inner = fit ? inner : 0;
    // (what is seen of a page changed — its top or bottom cut less, the column of pages wider — while its drawing, of what
    // was seen before, stays: drawn again, the old drawing kept until then; its words out of sight put away again)
    let again = false;
    for (const p of this.pages) {
      if (p.canvas && p.cbox && p.cScale > 0) {
        const b = this.visBox(p), f = p.cbox, e = 1.5;
        if (b.x0 < f.x0 * p.cw - e || b.y0 < f.y0 * p.ch - e || b.x1 > f.x1 * p.cw + e || b.y1 > f.y1 * p.ch + e) { p.cScale = -1; again = true; }
      }
      if (p.tl) this.hideCut(p);
    }
    if (again && !this.dead) Promise.resolve().then(() => { if (!this.dead) this.update(); });
    this.root.classList.toggle('fit-text', fit);
    if (this.endEl) {
      // the small cover keeps the first page's shape (a tall page is made narrower, not taller)
      const p0 = this.pages[0];
      let cw = w > 700 ? 150 : 128, coverH = Math.round(cw * p0.h / p0.w);
      if (coverH > 230) { cw = Math.round(cw * 230 / coverH); coverH = 230; }
      this.endEl.style.setProperty('--cw', cw + 'px'); this.endEl.style.setProperty('--ch', coverH + 'px');
      this.endEl.style.marginTop = (END_TOP - lastC1) + 'px';   // (from the last page's text, as from a whole page)
      this.endEl.style.width = Math.min(520, fit ? inner - 2 * pad : Math.max(...this.pages.map((p) => p.cw))) + 'px';
      y += END_TOP - GAP + coverH + 8 + END_GAP + END_ROW + END_FOOT;
    } else if (this.o.comparison) y += 76 - lastC1;
    this.pagesEl.style.height = y + 'px';
    const full = fit ? inner : Math.max(...this.pages.map((p) => p.cw)) + 2 * pad;
    this.pagesEl.style.width = full + 'px';
    // ResizeObserver runs after the viewport changes and may already see a clamped scrollLeft.
    this.paneSize = { w, h, full: Math.max(w,full) };
  }
  pageAtY(y) {
    let lo = 0, hi = this.N - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; const q = this.pages[mid]; if (q.top + (q.c0 || 0) <= y) lo = mid; else hi = mid - 1; }   // (by the top of what is shown)
    return lo;
  }
  current(topEdge = false) {
    if (!this.pages.length) return { page: 0, y: 0 };
    const s = this.scroller, mid = s.scrollTop + s.clientHeight * 0.3;
    const line = topEdge ? s.scrollTop : mid;
    const i = this.pageAtY(line); const p = this.pages[i];
    // scrollToPage places a saved point 30% down the viewport. Use that same
    // line for resume and tab switches. Mark review starts at the visible top.
    const f = (line - p.top) / p.ch;
    // Zero is reserved for opening a page at its top, including a fresh document.
    const y = !topEdge && s.scrollTop <= 0 ? 0 : clamp(f, topEdge ? 0 : 0.000001, 1);
    return { page: i, y, o: this.labelOff() };
  }
  labelOff() { return this.labels && this.labels.confident && this.labels.offset != null ? this.labels.offset : null; }
  // Reveal the first line of a saved mark or search hit in this pane.
  // Keep an already visible column, even for a passage wider than the pane.
  columnForBox(x, width) {
    const { clientWidth:w, scrollLeft:left, scrollWidth:full } = this.scroller;
    if (!(full > w && w > 0 && Number.isFinite(x) && Number.isFinite(width) && width > 0)) return;
    const pad = Math.min(16, w / 10);
    if (x >= left && x + Math.min(width, w) <= left + w) return;
    const start = width > w - 2 * pad ? x - pad : x + (width - w) / 2;
    return clamp(start, 0, full - w);
  }
  scrollToPage(n, y = 0, smooth = true, rect) {
    const p = this.pages[n]; if (!p) return;
    const top = p.top + y * p.ch - (y ? this.scroller.clientHeight * 0.3 : GAP - (p.c0 || 0));   // (a page cut at the top: from its text)
    const left = rect && this.columnForBox(this.pageLeft(p, this.scroller.scrollWidth) + rect[0] * p.cw, rect[2] * p.cw);
    this.scroller.scrollTo({ top: Math.max(0, top), ...(left == null ? {} : {left}), behavior: left == null && smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto' });
    return clamp(top, 0, Math.max(0, this.scroller.scrollHeight - this.scroller.clientHeight));   // (where it comes to rest)
  }

  // A suspended neighbour may be selected for paint again before its
  // range request resolves. Share that request, not the interrupted draw.
  paintPage(p) {
    if (!p.paintLoad) {
      const load = p.paintLoad = Promise.resolve(this.doc.getPage(p.n + 1));
      const clear = () => { if (p.paintLoad === load) p.paintLoad = null; };
      load.then(clear, clear);
    }
    return p.paintLoad;
  }
  async ensureSize(p) {
    if (p.sized) return;
    const generation = p.paintGeneration;
    const pdfPage = p.pdfPage || await this.paintPage(p);
    if (this.dead || p.sized || p.paintGeneration !== generation) return;
    p.pdfPage = pdfPage;
    const vp = p.pdfPage.getViewport({ scale: 1 });
    this.applySizes([[p, vp.width, vp.height]]);
  }
  // Measure short articles in one batch. Beyond the sample, ensureSize
  // corrects the estimate at the destination before its first paint.
  async sizeAll(limit = this.N) {
    const sizes = [];
    for (let i = 1; i < limit; i++) {
      if (this.dead) return;
      const p = this.pages[i];
      if (p.sized) continue;
      try {
        const page = p.pdfPage || await this.paintPage(p);
        if (this.dead) return;
        if (p.sized) continue;
        p.pdfPage = page;
        const vp = page.getViewport({ scale: 1 });
        sizes.push([p, vp.width, vp.height]);
      } catch { /* Retry this page on demand. */ }
    }
    if (!this.dead && sizes.length && this.applySizes(sizes)) this.update();
  }
  // A wider page found by either PDF.js path can shrink the page under the pen.
  // Park only changed sizes; ordinary pages stay paintable during the gesture.
  applySizes(sizes) {
    const moved = [];
    for (const [p, w, h] of sizes) {
      if (p.sized || this.pendingSizes?.has(p)) continue;
      if (Math.abs(w - p.w) <= 0.5 && Math.abs(h - p.h) <= 0.5) {
        p.w = w; p.h = h; p.sized = true;
      } else if (this.press || this.drag || this.two) {
        (this.pendingSizes ??= new Map()).set(p, { w, h, sized:true });
        this.fitPending = true;
      } else moved.push([p, w, h]);
    }
    if (!moved.length) return false;
    this.keepPlace(() => {
      for (const [p, w, h] of moved) { p.w = w; p.h = h; p.sized = true; }
      this.relayout();
    }, true);
    return true;
  }
  // PDF coordinates are relative to the page, not the gutters or a cropped text column.
  pageLeft(p, full) { return this.inner ? p.ml : (full - p.cw) / 2; }
  restoreColumn(page, x) {
    const p = this.pages[page], s = this.scroller;
    if (!p || !Number.isFinite(x) || x < 0 || x > 1) return;
    const full = s.scrollWidth, w = s.clientWidth;
    if (full > w && w > 0) {
      s.scrollLeft = clamp(this.pageLeft(p, full) + x * p.cw - w / 2, 0, full - w);
      if (this.paneSize) this.paneSize.left = s.scrollLeft;
    }
  }
  // Only tabs and local comparison snapshots need the horizontal coordinate.
  localPlace() {
    const {page, y} = this.place(), p = this.pages[page], s = this.scroller;
    const full = s.scrollWidth, w = s.clientWidth;
    if (!p?.cw || this.rv?.on || !(full > w && w > 0)) return {page,y};
    const left = this.ret ? this.retLeft() : s.scrollLeft;
    const x = (clamp(left ?? 0, 0, full - w) + w / 2 - this.pageLeft(p,full)) / p.cw;
    return Number.isFinite(x) ? {page,y,x:clamp(x,0,1)} : {page,y};
  }
  keepPlace(fn, sized = false) {
    const s = this.scroller;
    if (!this.pages.length) { fn(); return; }
    // A landscape appendix can change height just as a saved passage is
    // reached. Preserve the reading line, including moves after a footnote.
    const fixLine = sized && s.scrollTop > 0 &&
      (this.ret?.foot || !this.pages[this.current().page]?.sized);
    let visit = fixLine ? this.readingAt() : null;
    const a = this.o?.comparison && this.refMarkAnchor;
    const old = this.paneSize, resize = old?.w > 0 && old.w !== s.clientWidth;
    const start = resize && s.scrollTop <= 0;
    // A taller viewport may already have clamped the old last-page position.
    const end = resize && !start && Math.abs(s.scrollHeight - Math.max(old.h,s.clientHeight) - s.scrollTop) <= 2;
    const held = a && (Math.abs(s.scrollTop-a.top)<=2 || (end && a.top >= s.scrollTop && old.h < s.clientHeight));
    const markAnchor = held && a.scale === this.scale ? a : null;
    let column;
    if (resize && old.h > 0) {
      const line = s.scrollTop + old.h * .3, page = this.pageAtY(line), q = this.pages[page];
      const mark = markAnchor && this.refMarkList?.[markAnchor.i];
      if (mark) visit = { page:mark.p, f:mark.rects[0][1] };
      else if (!start && !this.ret?.foot) visit = { page, f:(line - q.top) / q.ch };
      if (old.full > old.w && q.cw > 0) {
        const left = old.left ?? s.scrollLeft;
        column = {page, x:clamp((clamp(left,0,old.full-old.w) + old.w/2 - this.pageLeft(q,old.full)) / q.cw,0,1)};
      }
    }
    // (the page at the top of the screen, past the gap above it: at a page's top, that page — not the cut-off foot of the one before)
    const i = this.pageAtY(s.scrollTop + GAP + 1), p = this.pages[i], rel = (s.scrollTop - p.top) / (p.ch || 1);
    const relX = s.scrollWidth > s.clientWidth ? (s.scrollLeft + s.clientWidth / 2) / (s.scrollWidth || 1) : null;
    // (in the gap above that page's text — at its top: kept that far above its text, wherever its top is cut to now)
    const vt = p.top + (p.c0 || 0), above = s.scrollTop < vt ? (vt - s.scrollTop) / (p.ch || 1) : null;
    fn();
    const target = visit && visit.f > 0 && visit.f < 1 && this.pages[visit.page];
    if (end && !markAnchor) s.scrollTop = Math.max(0, s.scrollHeight - s.clientHeight);
    else if (target) s.scrollTop = Math.max(0, target.top + visit.f * target.ch - s.clientHeight * 0.3);
    else if (start) s.scrollTop = 0;
    else s.scrollTop = Math.max(0, above != null ? p.top + (p.c0 || 0) - above * p.ch : p.top + rel * p.ch);
    if (column) this.restoreColumn(column.page, column.x);
    else if (relX != null) s.scrollLeft = Math.max(0, relX * s.scrollWidth - s.clientWidth / 2);
    if (markAnchor) this.refMarkAnchor = { ...markAnchor, top:s.scrollTop, scale:this.scale };
  }
  // laid out again; pages already drawn are drawn again only when their size on screen changed (until then the old drawing
  // stays, stretched, so nothing goes blank)
  relayout() {
    const before = this.scale;
    this.layout();
    if (Math.abs(this.scale - before) > 1e-6) for (const q of this.pages) if (q.cScale) q.cScale = -1;
  }

  /* ---------------- rendering ---------------- */
  // the place being read when a jump first leaves it (찾기, 목차, 표시, 쪽 이동) — kept through more jumps (the next hit,
  // another 목차 entry), so the way back is to where the reading was, not to the last place looked at; gone once taken back,
  // or put away with its ✕
  // (reading on where a jump landed — three pages turned by hand, not by a jump — makes that the place: the way back goes)
  // (kept by the top of the view, a fraction of its page — a bar opening above the pages, the 찾기 bar, moves the reading line
  // but not that — and by the reading line too, to name it and to keep it as the place)
  leave() {
    clearTimeout(this.hitTimer);
    this.jumpT = performance.now(); this.retWalk = 0;
    if (this.ret || !this.pages.length) return;
    const s = this.scroller, i = this.pageAtY(s.scrollTop), p = this.pages[i], r = this.readingAt();
    this.ret = { page: i, t: (s.scrollTop - p.top) / p.ch, rp: r.page, rf: r.f };
    // A note may be read at a different scale. Keep the line in sight on
    // return, except at the very start or when the line falls in a page gap.
    if (s.scrollTop <= 0) this.ret.start = true;
    else if (r.f > 0 && r.f < 1) this.ret.line = true;
    // Match keepPlace: remember the centre of the column in this pane.
    // Clamp elastic overscroll before converting it to a fraction.
    const w = s.clientWidth, full = s.scrollWidth;
    if (w > 0 && full > w && Number.isFinite(s.scrollLeft)) {
      this.ret.x = (clamp(s.scrollLeft, 0, full - w) + w / 2) / full;
    }
  }
  retLeft() {
    const x = this.ret?.x ?? (this.ret?.foot ? 0.5 : undefined);
    if (!Number.isFinite(x)) return;
    const {clientWidth:w, scrollWidth:full} = this.scroller;
    if (w > 0 && full > 0) return clamp(x * full - w / 2, 0, Math.max(0, full - w));
  }
  retTop() {
    const r = this.ret, p = r && this.pages[r.page];
    if (!p || (r.foot && r.start)) return 0;
    if (r.foot && r.line && this.pages[r.rp]) {
      const q = this.pages[r.rp];
      return Math.max(0, q.top + r.rf * q.ch - this.scroller.clientHeight * 0.3);
    }
    return p.top + r.t * p.ch;
  }
  // where the reading is, to keep (8차 계약's onPosition): while only looking elsewhere (a 목차 entry, a hit, the 참고문헌 on the
  // last page) the place left, so a glance at the end does not count as the paper read to its end
  // (in 읽기 화면 the reading goes on there — the pages behind it stand where they were left: its place is the place, so a
  // paper closed, a tab left or a phone put away from it comes back to what was read last)
  place() {
    if (this.rv && this.rv.on && this.rv.blocks && this.rv.blocks.length) { const p = this.rv.place(); return { page: p.page, y: p.f, o: this.labelOff() }; }
    const c = this.current(); return this.ret ? { page: this.ret.rp, y: this.ret.rf, o: c.o } : c;
  }
  goBack() {
    if (!this.ret) return;
    clearTimeout(this.hitTimer); this.cancelFoot();
    this.clearFlash(); this.refMarkAnchor = null;
    if (this.noteView) this.hideNote();   // keep a deliberately docked law
    const top = this.retTop(), left = this.retLeft();
    this.ret = null; this.retFit();
    this.scroller.scrollTo({ top: Math.max(0, top), ...(left == null ? {} : { left }), behavior: 'auto' });
    if (this.o?.comparison && this.refMarkList?.length) this.refMarkPaint();
  }
  dropRet() { this.ret = null; this.retFit(); }
  retFit() {   // shown while away from it (another page, or more than a screen off on the same one)
    const box = this.$('.rd-ret'); if (!box) return;
    const r = this.ret;
    let away = false;
    if (r && this.pages.length) {
      const s = this.scroller;
      away = Math.abs(s.scrollTop - this.retTop()) > (r.foot ? 3 : s.clientHeight * 0.6);
      if (!away && (r.x != null || r.foot)) {
        const left = this.retLeft();
        away = left != null && Math.abs(s.scrollLeft - left) > (r.foot ? 3 : s.clientWidth * 0.6);
      }
    }
    if (away) { const nm = this.pageName(r.rp), t = `읽던 ${nm}${/쪽$/.test(nm) ? '으로' : '로'}`; const g = box.querySelector('.rt-go'); if (g.textContent !== t) g.textContent = t; }
    if (box.hidden === away) box.hidden = !away;
  }
  update(scrolling = false) {
    if (this.dead || !this.pages.length || !this.scale) return;
    this.retFit();
    // A pan within the same painted pages never needs a walk through a long
    // judgment. Still track page numbers, return position and sharp crops.
    const visible = this.paintWindow(), [a,b] = visible, last = this.visibleRange;
    if (scrolling && !this.drag && !this.sel && last && last[0] === a && last[1] === b &&
        last[2] === this.scrollDir && this.pages.slice(a,b+1).every(p => p.canvas && p.cScale === this.scale)) {
      this.updateInd();
      if (!this.pumping) this.restSoon();
      return;
    }
    this.visibleRange = this.drag || this.sel ? null : [a,b,this.scrollDir];
    const [lo, hi] = this.keepRange(visible), held = this.held();
    // Most pages in a long article never had a canvas. Avoid repeated PDF
    // cleanup and class mutations for every such page on each scroll event.
    const current = this.current().page;
    const [first, lastVisible] = this.peer ? this.inView() : visible;
    for (const p of this.pages) {
      // A neighbouring base canvas may fit the budget, but its sharp crop
      // is only budgeted for visible pages. Preserve the text and marks.
      if ((p.detail || p.dtask) && (p.n < first || p.n > lastVisible)) this.dropDetail(p);
      if (p.snap && !this.keepSnapshot(p, visible) && !held.has(p.n)) this.dropSnapshot(p);
      if ((p.n >= lo && p.n <= hi) || held.has(p.n)) continue;
      if (p.canvas || p.tl || p.task || p.tlT || p.detail || p.dtask || p.cScale || this.drawing === p) this.release(p, current);
      else if (p.pdfPage && !p.cleaned && !p.busy && Math.abs(p.n - current) > 6) p.cleaned = p.pdfPage.cleanup();
    }
    this.pump();
    this.updateInd();
  }
  // the pages what is being chosen or marked begins and ends on, kept while it lasts: let go (the drag carrying the screen
  // two pages on), their words would leave the page — what was chosen gone, and the finger's own letter with them
  held() {
    const out = new Set(), s = this.sel, d = this.drag;
    for (const c of [s && s.a, s && s.b, s && s.word && s.word.a, d && d.start, d && d.cur]) {
      const pg = c && c.node && c.node.isConnected && c.node.parentElement && c.node.parentElement.closest('.pg');
      if (pg) out.add(Number(pg.dataset.n));
    }
    return out;
  }
  // the pages kept drawn: those on screen, and KEEP each way while the canvases stay within BUDGET — the one ahead (the way
  // the reading goes) before the one behind
  keepRange([a,b] = this.inView()) {
    const full = Math.min(window.devicePixelRatio || 1, 3), s = this.scroller;
    const px = (p) => {   // a page's canvas, and its sharper part if it has (or will have) one
      // A comparison measures pages on demand. Count the layout estimate
      // until real dimensions arrive so adjacent scans cannot bypass the cap.
      const v = this.visBox(p), area = Math.max(0, v.x1 - v.x0) * Math.max(0, v.y1 - v.y0) * full * full;
      return Math.min(area, MAX_PIXELS);
    };
    const part = (p) => {
      const v = this.visBox(p), area = Math.max(0, v.x1 - v.x0) * Math.max(0, v.y1 - v.y0) * full * full;
      return area > MAX_PIXELS ? Math.min(MAX_PIXELS, Math.min(v.x1 - v.x0, s.clientWidth * 1.2) * Math.min(v.y1 - v.y0, s.clientHeight * 1.6) * full * full) : 0;
    };
    let sum = 0, lo = a, hi = b;
    for (let i = a; i <= b; i++) sum += px(this.pages[i]) + part(this.pages[i]);
    const order = this.scrollDir < 0 ? [-1, 1] : [1, -1];
    for (let k = 1; k <= KEEP; k++) for (const d of order) {
      const i = d > 0 ? b + k : a - k, p = this.pages[i];
      if (!p || (d > 0 ? hi !== i - 1 : lo !== i + 1)) continue;
      const c = px(p);
      if (sum + c > (this.peer || this.endCompare || this.o.comparison ? BUDGET / 2 : BUDGET)) continue;
      sum += c; if (d > 0) hi = i; else lo = i;
    }
    return [lo, hi];
  }
  inView() {
    const s = this.scroller;
    return [this.pageAtY(Math.max(0, s.scrollTop - 10)), this.pageAtY(s.scrollTop + s.clientHeight + 10)];
  }
  // Give the next page a head start only during continuous comparison
  // scrolling. Keep selection, sharp crops and reading positions tied to
  // the actual viewport and drop the head start as soon as scrolling ends.
  paintWindow() {
    const range = this.inView(), s = this.scroller;
    if (!this.peer || !this.approach || this.zoom < 1.75 || this.drag || this.press || this.two) return range;
    // A small correction within a page should not repaint the adjacent
    // full-size canvas on every reversal. Only shorten the lead if a preview
    // is ready. Keep the full runway for fast motion and an ongoing draw.
    const ahead = s.clientHeight * .85, down = this.approach > 0;
    const edge = down ? 1 : 0;
    const at = distance => this.pageAtY(down ? s.scrollTop + s.clientHeight + distance : Math.max(0, s.scrollTop - distance));
    const next = at(ahead);
    if (next === range[edge]) return range;
    const p = this.pages?.[next];
    const lead = Math.max(10, s.clientHeight * .2, Math.abs(this.approach) * 10);
    range[edge] = lead < ahead && p?.snap && !p.canvas && this.drawing !== p ? at(lead) : next;
    return range;
  }
  // pages are drawn one at a time, the one in the middle of the screen first, then its neighbours (one before, one after):
  // a page scrolled to is never kept waiting behind pages already scrolled past
  nextToRender() {
    const [a, b] = this.paintWindow(), [lo, hi] = this.keepRange([a,b]), s = this.scroller, mid = s.scrollTop + s.clientHeight / 2;
    let best = null, bd = Infinity;
    for (let i = lo; i <= hi; i++) {
      const p = this.pages[i];
      if (this.pendingSizes?.has(p)) continue;   // draw only at the corrected size, without spinning the pump
      if (p.cScale === this.scale || (p.failed === this.scale && Date.now() - p.failedAt < 4000)) continue;   // a failure is tried again after a pause
      if (p.busy) { this.stopPreview(p); continue; }
      const d = i >= a && i <= b ? Math.abs(p.top + p.ch / 2 - mid) : 1e7 + Math.abs(p.top + p.ch / 2 - mid);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }
  async pump() {
    if (this.pumping) {
      // Superseded zoom levels should not hold up the newly visible text.
      const p = this.drawing;
      if (p?.task && p.renderScale !== this.scale) { try { p.task.cancel(); } catch {} }
      // A slow page can remain inside KEEP even after the reader has moved
      // on. Give ordinary paints time to finish. Only yield the queue when
      // a visible page can actually take its place, never discard a canvas
      // or a text layer just because it is one page away.
      if (p?.stopPaint && p.yieldTimer == null) {
        const [first,last] = this.inView();
        if (p.n < first || p.n > last) {
          const stop = p.stopPaint;
          p.yieldTimer = setTimeout(() => {
            p.yieldTimer = null;
            if (this.dead || this.drawing !== p || p.stopPaint !== stop || this.drag || this.press || this.two) return;
            const [a,b] = this.inView();
            if (p.n >= a && p.n <= b) return;
            const next = this.nextToRender();
            if (!next || next.n < a || next.n > b) return;
            p.paintGeneration = (p.paintGeneration || 0) + 1;
            stop();
            try { p.task?.cancel(); } catch {}
          }, 90);
        }
      }
      return;
    }
    this.pumping = true;
    try {
      for (let p; !this.dead && (p = this.nextToRender());) {
        this.drawing = p;
        await this.render(p);
      }
    } finally { this.drawing = null; this.pumping = false; }
    if (!this.dead) this.restSoon();
  }
  invalidatePaint(p) {
    p.paintGeneration = (p.paintGeneration || 0) + 1;
    p.paintLoad = null;
    p.stopPaint?.();
    const task = p.task;
    p.task = null;
    try { task?.cancel(); } catch {}
  }
  async render(p) {
    if (p.cScale === this.scale || p.busy) return;
    p.cleaned = false;
    p.busy = true;
    const generation = p.paintGeneration;
    const scale = this.scale;
    // A page request can hang before there is a PDF.js task to cancel.
    // Invalidate the entire attempt, including any late getPage result.
    let timer;
    const stalled = new Error('PDF page render timed out');
    const stop = new Promise((resolve, reject) => {
      p.stopPaint = resolve;
      timer = setTimeout(() => reject(stalled), 25000);
    });
    try {
      await Promise.race([this.draw(p), stop]);
    } catch (error) {
      if (p.paintGeneration !== generation || this.dead) return;
      if (error === stalled) this.invalidatePaint(p);
      else if (error?.name === 'RenderingCancelledException') return;
      else console.warn('render', p.n, error);
      if (this.scale !== scale) return;
      p.failed = scale;
      p.failedAt = Date.now();
      this.painted();
    } finally {
      clearTimeout(timer);
      clearTimeout(p.yieldTimer);
      p.yieldTimer = p.stopPaint = null;
      p.busy = false;
    }
  }
  rasterScale(w,h,requested) {
    // Include rounding in Safari's per-canvas budget, even for tall scans.
    const k = Math.min(requested,Math.sqrt(MAX_PIXELS/(w*h)));
    if (Math.round(w*k)*Math.round(h*k) <= MAX_PIXELS) return k;
    return Math.max(0, k - .5 / Math.min(w,h));
  }
  // Do not wait for a cancelled PDF.js promise to settle before dropping its
  // pixels. In particular, a blocked background crop must not hold up a
  // future foreground paint. The owner may already have started another job.
  async waitForRaster(owner, slot, canvas, task) {
    let stop;
    const cancelled = new Promise(resolve => { stop = resolve; });
    const job = {
      cancel() {
        if (!stop) return;
        stop();
        stop = null;
        try { task.cancel(); }
        finally { canvas.width = canvas.height = 0; }
      }
    };
    owner[slot] = job;
    try {
      await Promise.race([task.promise, cancelled]);
      return !!stop && owner[slot] === job;
    } finally {
      stop = null;
      if (owner[slot] === job) owner[slot] = null;
    }
  }
  // Only a published image may outlive the job that allocates it. The page
  // and its sharp crop share the same cancellation and cleanup rules.
  async paintRaster(p, slot, spec, current, publish) {
    const pdfjs = await lib();
    if (!current()) return;
    const { x0, y0, x1, y1, ratio, viewport, css } = spec;
    const canvas = document.createElement('canvas');
    try {
      canvas.width = Math.max(1, Math.round((x1 - x0) * ratio));
      canvas.height = Math.max(1, Math.round((y1 - y0) * ratio));
      canvas.className = slot === 'task' ? 'pg-canvas' : 'pg-detail';
      canvas.style.cssText = css;
      const ctx = canvas.getContext('2d', { alpha: false });
      if (!ctx) throw new Error('PDF canvas unavailable');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const task = p.pdfPage.render({
        canvasContext: ctx, viewport,
        transform: [1, 0, 0, 1, -x0 * ratio, -y0 * ratio],
        annotationMode: pdfjs.AnnotationMode.ENABLE
      });
      if (!await this.waitForRaster(p, slot, canvas, task) || !current()) return;
      publish(canvas, ctx);
    } finally {
      if (canvas !== p.canvas && canvas !== p.detail?.el) {
        canvas.width = canvas.height = 0;
      }
    }
  }
  async draw(p) {
    const generation = p.paintGeneration || 0;
    const live = () => !this.dead && (p.paintGeneration || 0) === generation;
    await this.ensureSize(p);
    if (!live() || this.pendingSizes?.has(p)) return;
    const scale = this.scale;
    if (!p.pdfPage) {
      const page = await this.paintPage(p);
      if (!live() || scale !== this.scale) return;
      p.pdfPage = page;
    }
    const b = this.visBox(p);
    const x0 = Math.floor(b.x0), y0 = Math.floor(b.y0);
    const x1 = Math.max(x0 + 1, Math.ceil(b.x1)), y1 = Math.max(y0 + 1, Math.ceil(b.y1));
    const ratio = this.rasterScale(x1 - x0, y1 - y0, Math.min(window.devicePixelRatio || 1, 3));
    const viewport = p.pdfPage.getViewport({ scale: scale * (p.k || 1) * ratio });
    const cw = p.cw || 1, ch = p.ch || 1;
    const box = { x0: x0 / cw, y0: y0 / ch, x1: x1 / cw, y1: y1 / ch };
    // Keep the old picture correctly placed while the next zoom renders.
    const css = `left:${box.x0 * 100}%;top:${box.y0 * 100}%;width:${(box.x1 - box.x0) * 100}%;height:${(box.y1 - box.y0) * 100}%`;
    p.renderScale = scale;
    await this.paintRaster(p, 'task', { x0, y0, x1, y1, ratio, viewport, css },
      () => live() && scale === this.scale, (canvas, ctx) => {
        canvas.dataset.ratio = ratio;
        this.snapshot(p, canvas, box);
        this.ink(ctx, canvas.width, canvas.height);
        p.el.insertBefore(canvas, p.el.firstChild);
        if (p.canvas) { p.canvas.width = p.canvas.height = 0; p.canvas.remove(); }
        this.dropDetail(p);
        p.canvas = canvas; p.cScale = scale; p.cbox = box; p.cInk = this.inkKey();
        p.el.classList.add('ready');
        this.painted();
        this.textLayerSoon(p, scale);
      });
  }
  // 대비 and 종이색 on a drawn page (its canvas, or a detail of it): the page over itself in Multiply (the greys darker), then
  // the paper's colour in Multiply (white becomes the paper, black stays black)
  inkKey() { return (this.contrast ? 'c' : '') + (this.paper ? 'p' : ''); }
  ink(ctx, w, h) {
    if (this.contrast) { ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = CONTRAST_K; ctx.drawImage(ctx.canvas, 0, 0); ctx.restore(); }
    if (this.paper) { ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = PAPER; ctx.fillRect(0, 0, w, h); ctx.restore(); }
  }
  // 종이색 or 대비 turned on or off: kept on this device, and the pages drawn again where the reader is (the old drawing
  // stays until each is redrawn; the small pictures take the paper's colour from the page under them at once)
  setPaper(on) { this.paper = !!on; this.root.classList.toggle('paper', this.paper); this.o.onPrefs && this.o.onPrefs({ paper: this.paper }); this.reInk(); }
  setContrast(on) { this.contrast = !!on; this.root.classList.toggle('contrast', this.contrast); this.o.onPrefs && this.o.onPrefs({ contrast: this.contrast }); this.reInk(); }
  reInk() {
    if (this.peer && !this.o.comparison) {
      const other = this.peer;
      other.paper = this.paper; other.contrast = this.contrast;
      other.root.classList.toggle('paper', this.paper);
      other.root.classList.toggle('contrast', this.contrast);
      other.reInk();
    }
    for (const q of this.pages) { if (q.cScale > 0 && q.cInk !== this.inkKey()) q.cScale = -1; this.dropDetail(q); }
    if (this.lp && this.lp.on) this.loupePaint();
    this.update();
    if (!this.o.comparison && !this.$('.rd-panel').hidden && this.tab === 'view') this.showTab('view');
  }
  // The words over a page (for selecting, 찾기 and the 판례·조문 marks) are laid once the scrolling pauses: while the pages
  // move, only pictures are drawn, so the scrolling stays smooth.
  textLayerSoon(p, scale) {
    clearTimeout(p.tlT);
    const go = () => {
      if (this.dead || p.cScale !== scale || !p.canvas) return;
      // (a drag carrying the screen on — choosing or marking past its edge — needs the words of the pages it brings: laid at once)
      if (!this.drag && Date.now() - (this.lastScroll || 0) < 140) { p.tlT = setTimeout(go, 160); return; }
      // (a page's words laid again — at a new size — not while a finger presses or drags: the letters under it would be taken
      // away mid-gesture; laid when it lifts — nor under two fingers, 12.13. A page's first words come at once.)
      if (p.tl && (this.press || this.drag || this.two)) { p.tlT = setTimeout(go, 160); return; }
      this.textLayer(p, scale).catch((e) => console.warn('text layer', p.n, e));
    };
    go();
  }
  // a small picture of a drawn page, kept as the page's background: when its drawing is let go (far from the screen) and the
  // page comes back, the picture is there at once and the sharp drawing replaces it — never a blank page
  keepSnapshot(p, visible) {
    if (!p.n || !(this.N > AHEAD_ALL)) return true;
    const [a,b] = visible || this.inView();
    return p.n >= a - SNAP_RADIUS && p.n <= b + SNAP_RADIUS;
  }
  dropSnapshot(p) {
    if (!p.snap) return;
    URL.revokeObjectURL(p.snap);
    p.snap = p.snapBox = null;
    p.el.style.backgroundImage = p.cover ? `url("${p.cover}")` : '';
    p.el.style.backgroundSize = p.el.style.backgroundPosition = '';
  }
  previewScale({ width, height }) {
    // An unusually tall scanned exhibit should not allocate a full-length
    // image merely to make a thumbnail.
    return Math.min(SNAP_W / width, 4 * SNAP_W / height);
  }
  snapshot(p, c, box = null) {
    if (p.snap || p.snapping || !c.width) return;
    p.snapping = true;
    let t;
    try {
      const k = Math.min(1, this.previewScale(c));
      t = document.createElement('canvas');
      t.width = Math.max(1, Math.round(c.width * k)); t.height = Math.max(1, Math.round(c.height * k));
      const x = t.getContext('2d', { alpha: false });
      x.imageSmoothingQuality = 'high';
      x.drawImage(c, 0, 0, t.width, t.height);
      t.toBlob((blob) => {
        p.snapping = false;
        // toBlob may finish after a fast jump. Do not re-add a distant page.
        if (!blob || this.dead || p.snap || !this.keepSnapshot(p)) return;
        p.snap = URL.createObjectURL(blob); p.snapBox = box;
        p.el.style.backgroundImage = `url("${p.snap}")`;
        // (a picture of the part seen: laid on that part — as shares of the page, so it stays in place at any size)
        if (box && (box.x0 > 0 || box.y0 > 0 || box.x1 < 1 || box.y1 < 1)) {
          const w = box.x1 - box.x0, h = box.y1 - box.y0, at = (a, s) => (s >= 0.9999 ? 0 : (100 * a) / (1 - s));
          p.el.style.backgroundSize = `${w * 100}% ${h * 100}%`; p.el.style.backgroundPosition = `${at(box.x0, w)}% ${at(box.y0, h)}%`;
        } else { p.el.style.backgroundSize = ''; p.el.style.backgroundPosition = ''; }
      }, 'image/jpeg', 0.75);
    } catch (e) { p.snapping = false; }
    // toBlob snapshots the bitmap when called. Do not retain the temporary
    // canvas for the duration of compression or after a failed allocation.
    finally { if (t) t.width = t.height = 0; }
  }
  // while the reader rests on a page: the pictures of the pages around it are made ahead (small, quick), so turning to them
  // never shows a blank page; any scrolling stops this at once
  // A page zoomed in past what one canvas may hold (MAX_PIXELS) is drawn whole at less than the screen's sharpness (a Mac's
  // or an iPad's retina screen at twice the size: half its pixels, soft type, 12.11). Once the pages rest, the part of each
  // such page on the screen (and a margin round it) is drawn again over it at the screen's own sharpness: the detail.
  async details() {
    const s = this.scroller, sr = s.getBoundingClientRect();
    const [a, b] = this.inView();
    for (let i = a; i <= b && !this.dead && !this.drag && !this.two && !this.press; i++) {
      const p = this.pages[i];
      if (!p || !p.canvas || p.busy || p.cScale !== this.scale) continue;
      const full = Math.min(window.devicePixelRatio || 1, 3), drawn = +p.canvas.dataset.ratio || full;
      if (drawn >= full * 0.98) { this.dropDetail(p); continue; }
      const r = p.el.getBoundingClientRect();
      // Spend pixels on the visible letters before adding scroll overscan.
      // Retain a sharp crop while it still covers the visible rectangle.
      const d = p.detail, visible = this.visBox(p);
      if (d && d.scale === this.scale && d.x0 <= Math.max(visible.x0,sr.left-r.left)+1 &&
          d.y0 <= Math.max(visible.y0,sr.top-r.top)+1 && d.x1 >= Math.min(visible.x1,sr.right-r.left)-1 &&
          d.y1 >= Math.min(visible.y1,sr.bottom-r.top)-1) continue;
      const spare = clamp((Math.sqrt(MAX_PIXELS / (sr.width * sr.height * full * full)) - 1) / 2, 0, .25);
      const mx = Math.max(0, sr.width * Math.min(.1,spare) - 2), my = Math.max(0, sr.height * spare - 2);
      let x0 = Math.max(0, sr.left - mx - r.left), y0 = Math.max(0, sr.top - my - r.top);
      let x1 = Math.min(r.width, sr.right + mx - r.left), y1 = Math.min(r.height, sr.bottom + my - r.top);
      const vb = visible;
      x0 = Math.max(x0, vb.x0); y0 = Math.max(y0, vb.y0); x1 = Math.min(x1, vb.x1); y1 = Math.min(y1, vb.y1);
      if (x1 <= x0 || y1 <= y0) continue;
      x0 = Math.floor(x0); y0 = Math.floor(y0); x1 = Math.ceil(x1); y1 = Math.ceil(y1);
      const k = this.rasterScale(x1-x0, y1-y0, full);
      if (k <= drawn * 1.02) continue;
      const base = p.canvas, scale = this.scale;
      const viewport = p.pdfPage.getViewport({ scale: scale * (p.k || 1) * k });
      const css = `left:${x0}px;top:${y0}px;width:${x1 - x0}px;height:${y1 - y0}px`;
      const current = () => !this.dead && !this.bgCut && p.canvas === base &&
        scale === this.scale && p.cScale === scale;
      this.bgPage = p;
      try {
        await this.paintRaster(p, 'dtask', { x0, y0, x1, y1, ratio:k, viewport, css },
          current, (canvas, ctx) => {
            this.ink(ctx, canvas.width, canvas.height);
            this.dropDetail(p);
            base.after(canvas);
            p.detail = { el: canvas, k, scale, x0, y0, x1, y1 };
          });
      } catch { /* The base page remains readable if an optional crop fails. */ }
      finally { if (this.bgPage === p) this.bgPage = null; }
      if (this.bgCut) break;
    }
  }
  dropDetail(p) {
    if (p.dtask) { try { p.dtask.cancel(); } catch (e) { /* ignore */ } p.dtask = null; }
    if (p.detail) { p.detail.el.width = p.detail.el.height = 0; p.detail.el.remove(); p.detail = null; }
  }
  restSoon(checkDetail = true) {
    clearTimeout(this.restT);
    if (this.dead) return;
    const [a,b] = this.inView(), native = Math.min(window.devicePixelRatio || 1, 3);
    const sharp = checkDetail && this.pages.slice(a,b+1).some(p => p.canvas && +p.canvas.dataset.ratio < native * .98);
    if (!sharp && (this.o.comparison || this.endCompare)) return;
    this.restT = setTimeout(() => this.rest(sharp), sharp ? 110 : 450);
  }
  async rest(sharp) {
    if (this.dead || this.pumping || this.resting) return;
    if (this.drag || this.two || this.press || this.peer?.drag || this.peer?.two || this.peer?.press ||
        Date.now() - (this.lastScroll || 0) < (sharp ? 90 : 400)) { this.restSoon(); return; }
    this.resting = true; this.bgCut = false;
    try {
      await this.details();
      if (this.dead || this.bgCut) return;
      if (this.o.comparison || this.endCompare) {
        // At high zoom a neighbour may not fit as a full canvas. Prepare
        // only its small fallback while idle, never a long background scan.
        const [a,b] = this.inView(), [lo,hi] = this.keepRange([a,b]);
        const order = this.scrollDir < 0 ? [a-1,b+1,a-2,b+2] : [b+1,a-1,b+2,a-2];
        for (const i of order) {
          if (this.dead || this.bgCut || this.pumping || this.drag || this.two || this.press) break;
          const p = this.pages[i];
          if ((i < a ? lo === a : hi === b) && p && !p.snap && !p.canvas && !p.busy && !p.snapping) await this.picture(p, true);
        }
        return;
      }
      if (sharp) { this.restSoon(false); return; }
      const cur = this.current().page;
      const order = [];
      const far = this.N <= AHEAD_ALL ? this.N : 20;   // (the nearest first: AHEAD each way, then the rest of the paper)
      for (let d = 1; d <= far; d++) { order.push(cur + d); order.push(cur - d); }
      for (const i of order) {
        if (this.drag || this.two || this.press) { this.restSoon(); return; }
        if (this.dead || this.bgCut || this.endCompare || this.pumping || Date.now() - (this.lastScroll || 0) < 400) break;
        const p = this.pages[i];
        if (!p || p.snap || p.canvas || p.busy) continue;
        await this.picture(p);
      }
      if (!this.dead && !this.drag && !this.two && Date.now() - (this.lastScroll || 0) >= 400) this.warmCases();
    } finally { this.resting = false; if (this.bgCut && !this.dead) this.restSoon(); }   // (a picture or a detail stopped by a touch: once more)
  }
  // Reuse the normal, cached reference lookups after the reading page settles.
  // Limit work to three distinct references. Never send surrounding PDF text.
  warmCases() {
    if (this.dead || this.drag || this.press || this.two || document.hidden ||
        navigator.onLine === false || navigator.connection?.saveData) return;
    const p = this.pages[this.current().page];
    if (!p?.cases) return;
    this.warm ||= new Set();
    const keys = new Set();
    for (const c of p.cases) {
      if (keys.size >= 3) break;
      const ref = c.kind === 'court' ? c.ref || c.no : c.no;
      const load = c.kind === 'case' ? this.o.decision : c.kind === 'court' ? this.o.courtCase : null;
      if (!load || !ref) continue;
      const key = c.kind + ':' + ref;
      keys.add(key);
      if (this.warm.has(key)) continue;
      this.warm.add(key);
      Promise.resolve().then(() => load(ref)).catch(() => this.warm.delete(key));
    }
  }
  stopPreview(p) {
    p.stopPreview?.();
    try { p.ptask?.cancel(); } catch { /* Optional preview. */ }
  }
  async picture(p, neighbour = false) {   // (a page's small picture, made apart from drawing it; not preview(), the mark being dragged out)
    p.busy = true;
    let c;
    try {
      // A background range read can be pending before PDF.js supplies a
      // render task. Let the foreground take over the shared page request
      // without waiting for the thumbnail to release the busy flag.
      if (!p.pdfPage) {
        if (this.resting && !this.bgPage) this.bgPage = p;
        const stopped = new Promise(resolve => { p.stopPreview = () => resolve(null); });
        const page = await Promise.race([this.paintPage(p), stopped]);
        p.stopPreview = null;
        if (!page || this.dead || this.bgCut) return;
        p.pdfPage = page;
      }
      if (this.dead || this.bgCut) return;
      const vp = p.pdfPage.getViewport({ scale: this.previewScale(p.pdfPage.getViewport({ scale: 1 })) });
      c = document.createElement('canvas');
      c.width = Math.max(1, Math.floor(vp.width)); c.height = Math.max(1, Math.floor(vp.height));
      const ctx = c.getContext('2d', { alpha: false });
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
      const pdfjs = await lib();
      if (this.dead || this.bgCut || this.drag || this.two || this.press || (this.endCompare && !neighbour)) {
        this.bgCut = true; return;
      }
      this.bgPage = p;
      const task = p.pdfPage.render({ canvasContext: ctx, viewport: vp, annotationMode: pdfjs.AnnotationMode.ENABLE });
      if (!await this.waitForRaster(p, 'ptask', c, task)) return;
      if (!this.dead && !this.bgCut && !p.snap) this.snapshot(p, c, null);
      // (a page far from the one read lets go of what pdf.js kept to draw it: its fonts and drawing steps)
      if (!p.canvas && Math.abs(p.n - this.current().page) > 6) { try { p.pdfPage.cleanup(); } catch (e) { /* ignore */ } }
    } catch { /* The preview is optional. */ }
    finally {
      p.stopPreview = null;
      // A cancelled preview never reaches snapshot(). Release its raster too.
      if (c) c.width = c.height = 0;
      if (this.bgPage === p) this.bgPage = null;
      p.busy = false;
      if (!this.dead && !this.pumping && this.nextToRender()) this.pump();
    }
  }
  isNear(p) {
    const s = this.scroller;
    return p.top < s.scrollTop + s.clientHeight * 2 && p.top + p.ch > s.scrollTop - s.clientHeight;
  }
  cancelTextLayer(p) {
    p.textGeneration = (p.textGeneration || 0) + 1;
    const layer = p.pendingTextLayer;
    p.pendingTextLayer = null;
    if (layer) { try { layer.cancel(); } catch {} }
  }
  async textLayer(p, scale) {
    if (this.o.comparison && (!this.fitOn() || p.cutChecked || !p.n)) return;
    if (p.tl && p.tlScale === scale) return;
    const canvas = p.canvas;
    if (!canvas || this.dead || p.cScale !== scale || scale !== this.scale) return;
    // A released page may be reopened at the same zoom, with a different
    // canvas. Only the current job can install its selection nodes.
    this.cancelTextLayer(p);
    const generation = p.textGeneration;
    const live = () => !this.dead && p.textGeneration === generation &&
      p.canvas === canvas && p.cScale === scale && this.scale === scale;
    const pdfjs = await lib();
    if (!live()) return;
    if (!p.items) {
      const r = await pageItems(this.doc, p.n, p.pdfPage);
      if (!live()) return;
      p.items = r.page; p.tc = r.textContent;
    }
    if (this.fitOn() && !(this.ocr && this.ocr[p.n])) this.checkCut(p, pdfjs);
    if (this.o.comparison || !live()) return;
    const lines = this.ocr && this.ocr[p.n];
    let div, spans = null;
    if (lines && lines.length) div = this.ocrLayer(p, lines);   // a scanned page: its read words, laid where they are on the picture
    else {
      div = el('div', 'textLayer');
      const tl = new pdfjs.TextLayer({ textContentSource: p.tc, container: div, viewport: p.pdfPage.getViewport({ scale: scale * (p.k || 1) }) });
      p.pendingTextLayer = tl;
      try { await tl.render(); }
      catch (e) { if (live()) throw e; return; }
      finally { if (p.pendingTextLayer === tl) p.pendingTextLayer = null; }
      if (!live()) return;
      spans = tl.textDivs && tl.textDivs.length === p.items.items.length ? tl.textDivs.slice() : null;   // (one for each of p.items)
    }
    // Rendering is asynchronous. A new stroke may already be using the
    // old layer even if the page was idle when this render began.
    if (p.tl && (this.press || this.drag || this.two)) { this.textLayerSoon(p,scale); return; }
    const moved = p.tl && this.sel && this.moveSelection(p.tl,div);
    if (p.tl) p.tl.remove();
    p.el.appendChild(div);
    p.tl = div; p.tlScale = scale; p.spans = spans || null; p.bodySz = null;
    if (p.spans) this.hideCut(p);
    if (moved && this.drawSel() && this.popKind === 'sel' && !document.hidden) this.selPop(!!this.$('.rd-pop .pop-row.pal'));
    const src = lines && lines.length ? 'ocr' : 'pdf';
    if (p.casesSrc !== src) this.casesFor(p, src);
    if (this.findQ) this.paintHits(p);
  }
  // A resize or pinch replaces the text nodes under a finished selection.
  // Match by position within this page, never by searching for a phrase
  // that may also occur in a footnote or a second judgment.
  moveSelection(old, next) {
    const s = this.sel;
    const points = [...new Set([s.a,s.b,s.word?.a,s.word?.b])].filter(c => c && old.contains(c.node));
    if (!points.length) return false;
    const before = old.querySelectorAll('span'), after = next.querySelectorAll('span');
    const nodes = points.map(c => after[Array.prototype.indexOf.call(before,c.node.parentNode)]?.firstChild);
    if (before.length !== after.length || old.textContent !== next.textContent ||
        nodes.some((n,i) => n?.nodeType !== 3 || n.data !== points[i].node.data || n.length < points[i].offset)) {
      this.clearSel();
      return false;
    }
    points.forEach((c,i) => { c.node = nodes[i]; });
    return true;
  }
  // invisible words over a scanned page, each stretched to its place on the picture, so selecting, marking and 찾기 work as on any page
  ocrLayer(p, lines) {
    const div = el('div', 'textLayer ocr');
    const W = p.cw, H = p.ch;
    const ctx = ocrMeasure || (ocrMeasure = document.createElement('canvas').getContext('2d'));
    for (const [, y0, , y1, words] of lines) {
      const fs = Math.max(4, (y1 - y0) * H * 0.9);
      ctx.font = `${fs}px sans-serif`;
      words.forEach(([a, b, w], i) => {
        const last = i === words.length - 1;
        const text = last ? w : w + ' ';
        const right = last ? b : Math.max(b, words[i + 1][0]);
        const sp = document.createElement('span');
        sp.textContent = text;
        const nat = ctx.measureText(text).width || 1;
        sp.style.cssText = `left:${(a * 100).toFixed(3)}%;top:${(y0 * 100).toFixed(3)}%;font-size:${fs.toFixed(2)}px;font-family:sans-serif;transform:scaleX(${(Math.max(1, (right - a) * W) / nat).toFixed(4)})`;
        div.appendChild(sp);
      });
      div.appendChild(document.createElement('br'));
    }
    div.appendChild(el('div', 'endOfContent'));
    return div;
  }
  // the words of a scan arrived while it is open: lay them on the pages already drawn
  setOcr(pages, index) {
    if (this.dead) return;
    this.ocr = pages || null;
    if (index) { this.texts = null; this.setIndex(index); }
    for (const p of this.pages) {
      if (!p.tl || !this.ocr || !this.ocr[p.n]) continue;
      p.tl.remove(); p.tl = null; p.tlScale = 0;
      if (p.cScale) this.textLayer(p, this.scale);
    }
  }
  release(p, current) {
    this.stopPreview(p);
    this.invalidatePaint(p);
    this.cancelTextLayer(p);
    clearTimeout(p.tlT); p.tlT = null;
    if (p.canvas) { p.canvas.width = p.canvas.height = 0; p.canvas.remove(); p.canvas = null; }
    this.dropDetail(p);
    if (p.tl) { p.tl.remove(); p.tl = null; p.tlScale = 0; }
    // Preserve searchable strings and annotations. A distant page in a
    // long document can rebuild its glyph geometry when drawn again.
    if (p.hitList || this.findQ) p.el.querySelector('.pg-hits')?.remove();
    p.spans = null; p.bodySz = null; p.hitList = null;
    if (this.dead || this.N > AHEAD_ALL) {
      p.items = p.tc = p.twoC = p.footData = null;
    }
    p.cScale = 0; p.el.classList.remove('ready');
    if (!this.dead && p.pdfPage && !p.busy && Math.abs(p.n - (current ?? this.current().page)) > 6) p.cleaned = p.pdfPage.cleanup();
  }

  // what this page cites — 헌재 decisions (2004헌마554), courts' judgments (대법원 … 2000두7735 판결) and articles of laws
  // (헌법 제37조 제2항) — found in its text layer, the words as laid on the page, so each can be tapped where it is printed;
  // underlined like a footnote marker
  casesFor(p, src) {
    p.casesSrc = src; p.cases = [];
    let layer = p.el.querySelector('.pg-marks');
    layer?.querySelectorAll('.case-ref').forEach((x) => x.remove());
    if (!p.tl) return;
    let flat = ''; const map = [];
    const w = document.createTreeWalker(p.tl, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    while (w.nextNode()) {
      const n = w.currentNode;
      if (n.nodeType === 1) { if (n.tagName === 'BR') { flat += '\n'; map.push(null); } continue; }   // a line ends: nothing runs over it
      for (let i = 0; i < n.data.length; i++) { flat += n.data[i]; map.push([n, i]); }
    }
    // (HWP's ｢ ｣ and 뺷 뺸 read as 「 」 and 『 』, one letter for one: each place found is still the letter laid on the page)
    flat = corners(flat);
    const found = [
      ...scanCases(flat).map((c) => ({ ...c, kind: 'case' })),
      ...scanCourtCases(flat).map((c) => ({ ...c, kind: 'court' })),
      ...scanArticles(flat, this.scopeAt(p.n)).map((c) => ({ ...c, kind: 'art' })),
    ].sort((x, y) => x.i - y.i);
    let end = 0;
    // (every place is measured first and the underlines are added after, all at once: adding one between two measurements
    // made the browser lay the page out again for each citation — most of a page's first paint on a phone)
    for (const c of found) {
      if (c.i < end) continue;
      end = c.i + c.len;
      let a = c.i, b = c.i + c.len - 1;
      while (a <= b && !map[a]) a++;
      while (b >= a && !map[b]) b--;
      if (a > b) continue;
      const r = document.createRange(); r.setStart(map[a][0], map[a][1]); r.setEnd(map[b][0], map[b][1] + 1);
      const rects = this.rectsFor(r, p);
      if (!rects.length) continue;
      p.cases.push({ ...c, rects, ...(c.kind === 'art' ? { ctx: flat.slice(Math.max(0, c.i - 160), c.i + c.len + 80) } : {}) });
    }
    if (!p.cases.length) return;
    layer ||= this.overlay(p,'pg-marks');
    const lines = document.createDocumentFragment();
    for (const c of p.cases) for (const q of c.rects) {
      const d = el('i', 'case-ref');
      d.style.left = (q[0] * 100) + '%'; d.style.top = ((q[1] + q[3]) * 100) + '%'; d.style.width = (q[2] * 100) + '%';
      lines.appendChild(d);
    }
    layer.appendChild(lines);
  }
  // what the pages before page n leave for its citations — the headings above it, the foreign laws named in its section — read
  // from the document's page texts, page by page, once (null until those texts are here: each page is then read on its own)
  scopeAt(n) {
    if (!this.texts) return null;
    const s = this.scopes || (this.scopes = [null]);
    for (let i = s.length; i <= n; i++) s[i] = articleScope(this.texts[i - 1] || '', s[i - 1]);
    return s[n];
  }
  caseAt(p, x, y) {   // x, y as fractions of the page
    const padX = 4 / p.cw, padY = 4 / p.ch;
    return (p.cases || []).find((c) => c.rects.some((r) => x >= r[0] - padX && x <= r[0] + r[2] + padX && y >= r[1] - padY && y <= r[1] + r[3] + padY)) || null;
  }
  /* ---------------- marks ---------------- */
  // several papers open at once: one tab each; on a phone only a count that opens the list
  setTabs(tabs) { this.tabs = tabs || []; this.renderTabs(); }
  renderTabs() {
    const box = this.$('.rd-title'), tabs = this.tabs;
    if (!box) return;
    this.cancelTabDrag?.();   // a rebuilt strip must not retain an old hold
    this.tabsNarrow = this.root.clientWidth < 600;
    // a phone: the paper's name and the count of open papers, which opens their list — where each is closed (the small ×
    // beside the name is gone: '‹ 책장' is the way out, and a finger meant for the title no longer closes the paper)
    if (this.tabsNarrow && this.o.onTabList) {
      // (side by side in a narrow pane: 읽기 stays within reach, and the ▯▯ beside it opens the same list as the count)
      const pairedN = tabs.length > 1 && this.root.classList.contains('rd-paired') && this.root.clientWidth >= 360 && !matchMedia('(max-width: 699px)').matches;
      box.innerHTML = `<b>${esc(this.o.title || '')}</b>` + (pairedN
        ? `<div class="rd-mode" role="group" aria-label="보는 방식"><button type="button" data-mode="read" aria-pressed="false">읽기</button><button type="button" class="rd-tabmore" aria-pressed="true" aria-label="열린 문서 ${tabs.length}개 · 나란히 비교" title="열린 문서 · 나란히 비교">${ICON.side}</button></div>`
        : `<button type="button" class="rd-tabcount" aria-label="열린 문서 ${Math.max(1, tabs.length)}개 · 목록에서 닫기">${Math.max(1, tabs.length)}</button>`);
      box.classList.remove('one'); box.classList.add('has-tabs'); return;
    }
    if (tabs.length < 2) {   // one paper: its name, and the same × as a tab has (closes it and goes back to the shelf)
      box.innerHTML = `<b>${esc(this.o.title || '')}</b><button type="button" class="rd-close1" data-doc-x="${this.o.id}" aria-label="이 문서 닫기" title="닫기">${ICON.close}</button>`;
      box.classList.remove('has-tabs'); box.classList.add('one'); return;
    }
    box.classList.remove('one'); box.classList.add('has-tabs');
    if (this.tabsNarrow) {
      box.innerHTML = `<b>${esc(this.o.title || '')}</b><button type="button" class="rd-tabcount" aria-label="열린 문서 ${tabs.length}개">${tabs.length}</button>`;
      return;
    }
    // (12.13) after the tabs, a small ▯▯: the same list of open papers as a phone's count, with 비교 beside each (side by side) — an
    // iPad's or a PC's tabs had no way to it
    // 읽기 | 나란히: the same list (with 비교 beside each paper) under 나란히; 읽기 closes the pair and is lit while reading one paper
    const paired = this.root.classList.contains('rd-paired');
    const more = this.o.onTabList ? `<div class="rd-mode" role="group" aria-label="보는 방식"><button type="button" data-mode="read" aria-pressed="${!paired}">읽기</button><button type="button" class="rd-tabmore" aria-pressed="${paired}" aria-label="열린 문서 · 나란히 비교" title="열린 문서 · 나란히 비교">${ICON.side}<span>나란히</span></button></div>` : '';
    box.innerHTML = `<div class="rd-tabs" role="tablist">${tabs.map((t) => `<button type="button" role="tab" data-doc="${t.id}" class="${t.id === this.o.id ? 'on' : ''}" aria-selected="${t.id === this.o.id}" title="${esc(t.title)}" aria-keyshortcuts="Alt+Shift+ArrowLeft Alt+Shift+ArrowRight"><span>${esc(t.title)}</span><i class="x" data-doc-x="${t.id}" role="button" aria-label="닫기">${ICON.close}</i></button>`).join('')}</div>${more}`;
    const on = box.querySelector('.on'); if (on) on.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  // the tabs put in the owner's own order: a tab dragged sideways (the mouse: pressed and moved a few px; a finger: held a
  // moment, then moved — a quick swipe still scrolls the strip, a tap still switches), lifted a little while the others slide
  // aside to make room; or, with a tab focused, Alt+Shift+← / →. The order is the app's to keep (onTabMove).
  wireTabDrag() {
    const box = this.$('.rd-title');
    let g = null;   // the press: { id, el, pid, type, x, y, t, timer, on }
    const strip = () => box.querySelector('.rd-tabs');
    const end = (drop) => {
      if (!g) return;
      clearTimeout(g.timer);
      const d = g; g = null;
      try { if (d.el.hasPointerCapture?.(d.pid)) d.el.releasePointerCapture(d.pid); } catch {}
      if (!d.on) return;
      if (drop) {
        this.tabDragged = true;
        clearTimeout(this.tabClickTimer);
        this.tabClickTimer = setTimeout(() => { this.tabDragged = false; }, 400);
      }   // (only the click that comes with this lift)
      const st = strip(); if (st) st.classList.remove('dragging');
      if (!drop || d.to === d.from) { d.el.classList.remove('lift'); d.items.forEach((x) => { x.style.transform = ''; }); if (st) st.querySelectorAll('button').forEach((x) => x.classList.remove('shift')); return; }
      // Commit on release. Only the visual settling may outlive this event:
      // a later open, close or new order must never receive a stale ID list.
      const animate = !matchMedia('(prefers-reduced-motion: reduce)').matches;
      const left = animate ? d.el.getBoundingClientRect().left : 0;
      const ids = this.tabs.map((t) => t.id), [id] = ids.splice(d.from, 1); ids.splice(d.to, 0, id);
      this.moveTabs(ids);
      if (animate && !this.dead) {
        const tab = strip()?.querySelectorAll('button[data-doc]')[d.to];
        if (tab?.dataset.doc === id && tab.animate) {
          const dx = left - tab.getBoundingClientRect().left;
          tab.animate([{transform:`translate(${dx}px,-1px)`},{transform:'none'}], {duration:150,easing:'ease'});
        }
      }
    };
    this.cancelTabDrag = () => end(false);
    const noScroll = (e) => { if (g && g.on && e.cancelable) e.preventDefault(); };   // (a lifted tab: the finger no longer scrolls)
    box.addEventListener('touchmove', noScroll, { passive: false });
    const lift = () => {
      const st = strip(); if (!g || !st) return;
      g.on = true;
      g.items = [...st.querySelectorAll('button[data-doc]')];
      g.from = g.items.indexOf(g.el); g.to = g.from;
      if (g.from < 0) { g.on = false; end(false); return; }
      const gap = parseFloat(getComputedStyle(st).columnGap) || 4;
      g.w = g.el.offsetWidth + gap; g.sl = st.scrollLeft; g.grab = g.x - g.el.getBoundingClientRect().left;
      g.mids = g.items.map((x) => x.offsetLeft + x.offsetWidth / 2);
      st.classList.add('dragging'); g.el.classList.add('lift');
      g.items.forEach((x) => { if (x !== g.el) x.classList.add('shift'); });
      try { g.el.setPointerCapture(g.pid); } catch (e) { /* ignore */ }
      if (g.type !== 'mouse' && navigator.vibrate) { try { navigator.vibrate(8); } catch (e) { /* ignore */ } }
    };
    const follow = (cx) => {
      const st = strip(); if (!st) return;
      // near either end of a strip that scrolls: it scrolls on under the finger
      const r = st.getBoundingClientRect();
      if (st.scrollWidth > st.clientWidth) { if (cx < r.left + 28) st.scrollLeft -= 8; else if (cx > r.right - 28) st.scrollLeft += 8; }
      const dx = cx - g.x + (st.scrollLeft - g.sl);
      const lo = g.items[0].offsetLeft - g.items[g.from].offsetLeft, hi = g.items[g.items.length - 1].offsetLeft + g.items[g.items.length - 1].offsetWidth - g.items[g.from].offsetLeft - g.el.offsetWidth;
      const x = clamp(dx, lo, hi);
      g.el.style.transform = `translateX(${x}px) translateY(-1px)`;
      // (it goes where the finger is: past the middle of a tab, before or after it)
      const mid = g.items[g.from].offsetLeft + g.grab + dx;
      let to = g.from;
      for (let i = 0; i < g.items.length; i++) { if (i < g.from && mid < g.mids[i]) { to = i; break; } }
      if (to === g.from) for (let i = g.items.length - 1; i > g.from; i--) if (mid > g.mids[i]) { to = i; break; }
      g.to = to;
      g.items.forEach((el, i) => { if (i === g.from) return; const s = g.from < i && i <= to ? -g.w : to <= i && i < g.from ? g.w : 0; el.style.transform = s ? `translateX(${s}px)` : ''; });
    };
    box.addEventListener('pointerdown', (e) => {
      if (g && e.isPrimary && e.pointerType === g.type) end(false);
      if (g || (e.pointerType === 'mouse' && e.button !== 0)) return;
      // A new tap, including on Close or the tab menu, is not the drop click.
      this.tabDragged = false; clearTimeout(this.tabClickTimer);
      const el = e.target.closest('.rd-tabs button[data-doc]');
      if (!el || e.target.closest('[data-doc-x]') || this.tabs.length < 2) return;
      g = { id: el.dataset.doc, el, pid: e.pointerId, type: e.pointerType, x: e.clientX, y: e.clientY, on: false };
      if (e.pointerType !== 'mouse') g.timer = setTimeout(lift, 350);
    });
    box.addEventListener('pointermove', (e) => {
      if (!g || e.pointerId !== g.pid) return;
      const dx = e.clientX - g.x, dy = e.clientY - g.y;
      if (!g.on) {
        if (g.type === 'mouse') { if (Math.abs(dx) > 5) lift(); else return; }
        else { if (Math.hypot(dx, dy) > 8) end(false); return; }   // (moved before the hold: a swipe, the strip's own)
      }
      if (!g || !g.on) return;
      e.preventDefault();
      follow(e.clientX);
    });
    box.addEventListener('pointerup', (e) => { if (g && e.pointerId === g.pid) end(true); });
    box.addEventListener('pointercancel', (e) => { if (g && e.pointerId === g.pid) end(false); });
    box.addEventListener('lostpointercapture', (e) => {
      if (g && e.pointerId === g.pid && e.target === g.el && !g.el.hasPointerCapture?.(g.pid)) end(false);
    });
    box.addEventListener('contextmenu', (e) => { if (e.target.closest('.rd-tabs button')) e.preventDefault(); });   // (a held finger: no menu)
    box.addEventListener('keydown', (e) => {
      if (!e.altKey || !e.shiftKey || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
      const el = e.target.closest && e.target.closest('.rd-tabs button[data-doc]'); if (!el) return;
      e.preventDefault(); e.stopPropagation();
      const ids = this.tabs.map((t) => t.id), i = ids.indexOf(el.dataset.doc), j = i + (e.key === 'ArrowLeft' ? -1 : 1);
      if (i < 0 || j < 0 || j >= ids.length) return;
      ids.splice(i, 1); ids.splice(j, 0, el.dataset.doc);
      this.moveTabs(ids, el.dataset.doc);
    });
  }
  moveTabs(ids, focus) {
    const by = new Map(this.tabs.map((t) => [t.id, t]));
    this.tabs = ids.map((id) => by.get(id)).filter(Boolean);
    this.renderTabs();
    if (focus) { const b = this.$(`.rd-tabs button[data-doc="${CSS.escape(focus)}"]`); if (b) b.focus({ preventScroll: false }); }
    this.o.onTabMove && this.o.onTabMove(this.tabs.map((t) => t.id));
  }
  // the end comes into view: the closed paper settles in, once; its small cover is made from the first page a little before
  watchEnd() {
    const show = () => { if (this.endEl) this.endEl.classList.add('shown'); };
    if (!('IntersectionObserver' in window)) { show(); this.endCover(); return; }
    this.endNear = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { this.endNear.disconnect(); this.endCover(); } }, { root: this.scroller, rootMargin: '0px 0px 150% 0px' });
    this.endSeen = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { this.endSeen.disconnect(); show(); } }, { root: this.scroller, rootMargin: '0px 0px -9% 0px' });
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
    this.walkBuild();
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
    if (move) { this.scrollToPage(m.p, m.rects[0][1], true, m.rects[0]); this.flash(m.id); }
    this.$('.rd-walk .wn').innerHTML = `<b>${this.walkI + 1} / ${n}</b><small>${esc(this.pageName(m.p))}</small>`;
    this.$('.rd-walk [data-w="prev"]').disabled = this.walkI === 0;
    this.$('.rd-walk [data-w="next"]').disabled = this.walkI === n - 1;
  }
  walkStop() { this.walking = false; this.root.classList.remove('walking'); this.$('.rd-walk').hidden = true; this.cjFit(); this.cjPaint(); }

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
  markCount() { const n = this.listMarks().length, b = this.$('.rd-panel .seg [data-tab="marks"]'); if (b) b.textContent = n ? `표시 ${n}` : '표시'; this.cjBuild(); }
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
    const key = cols.map((c) => c + by.get(c)).join();
    if (key !== this.cjKey) {
      this.cancelColorDrag?.();   // the former button is about to be removed
      this.cjKey = key;
      box.innerHTML = cols.map((c) => { const nm = `${HL_NAMES[HL.indexOf(c)]} 형광펜 ${by.get(c)}개`; return `<button type="button" class="cj-dot" data-c="${c}" style="--c:${c}" aria-label="${nm}: 위로 끌면 위, 아래로 끌면 다음" aria-keyshortcuts="ArrowUp ArrowDown" title="${nm} · 위로 끌면 위, 아래로 끌면 다음"><i></i></button>`; }).join('')
        + (cols.length ? `<button type="button" class="cj-fold" aria-label="색 점 접기" title="색 점 접기">${ICON.down}</button>` : '');
      // folded: one small button in the tools — the colours as up to three overlapping dots — that opens the row again
      const pal = this.$('.rd-tools [data-cjpal]');
      pal.querySelector('.pal').innerHTML = cols.slice(0, 3).map((c) => `<i style="--c:${c}"></i>`).join('');
      pal.setAttribute('aria-label', `색 점 펼치기 (${cols.length}색)`); pal.title = `색 점 펼치기 (${cols.length}색)`;
      box.hidden = !cols.length;
      this.cjFit();
    }
    this.cjPaint();
  }
  // the dots beside the tools as long as they fit there; then (wide) the tools' labels are let go, or (a phone) the dots take
  // a row of their own above the tools; only past that do they scroll sideways
  cjFit() {
    const t = this.$('.rd-tools'), box = this.$('.rd-cj'); if (!t || !box) return;
    // (wide: kept clear of the page card at the right, on both sides so it stays centred)
    const ind = this.$('.rd-ind'); t.style.setProperty('--cj-room', 2 * ((ind && ind.offsetWidth) || 0) + 2 * 24 + 'px');
    const pg = this.$('.rd-tools .rd-tpg'); this.cjTpg = pg ? pg.textContent.length : 0;
    t.classList.remove('cj-tight', 'cj-row', 'cj-folded'); this.root.classList.remove('cj-row');
    if (box.hidden || !box.clientWidth) { box.classList.remove('more'); return; }
    if (box.scrollWidth > box.clientWidth + 1) {
      // (a phone: their own row — or, folded away there, the one small button that opens it; beside the tools the fold is not used)
      if (this.root.clientWidth <= 640) { t.classList.add('cj-row'); if (this.cjFold) t.classList.add('cj-folded'); else this.root.classList.add('cj-row'); } else t.classList.add('cj-tight');
    }
    this.cjMore();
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
  cjMore() { const box = this.$('.rd-cj'); box.classList.toggle('more', box.scrollLeft + box.clientWidth < box.scrollWidth - 1); }   // (a fade at the right while more colours are past it)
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
    this.$('.rd-erase').hidden = true; this.clearSel();
    const rest = this.scrollToPage(m.p, m.rects[0][1], true, m.rects[0]); this.flash(m.id);
    // (going: still on the way there; the first scroll end that settles it checks it against where it came to rest)
    this.cjAnchor = { id: m.id, rest, ph: this.pagesEl.style.height, going: true };
    this.cjPaint();
  }
  cjSettle() {   // the pages have stopped: a mark gone to stays the place only if they rest where it left them
    const a = this.cjAnchor;
    if (a && a.going) { a.going = false; if (Math.abs(this.scroller.scrollTop - a.rest) > 6) this.cjAnchor = null; }   // (taken elsewhere on the way)
    { const pg = this.$('.rd-tools .rd-tpg'); if (pg && pg.textContent.length !== this.cjTpg) this.cjFit(); }   // (a longer page number: room again)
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
  remember(entries) {   // [id, the mark as it was (null: it did not exist)] for one change
    if (!entries.length) return;
    this.undoStack.push(entries);
    if (this.undoStack.length > 80) this.undoStack.shift();
    this.paintUndo();
  }
  paintUndo() { const b = this.$('.rd-tools [data-undo]'); if (b && b.hidden !== !this.undoStack.length) { b.hidden = !this.undoStack.length; this.cjFit(); } }   // (its coming and going changes the room for the colour dots)
  undo() {
    const e = this.undoStack.pop(); if (!e) return;
    this.unchange(e);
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
  toggleErase() {
    const box = this.$('.rd-erase');
    if (!box.hidden) { box.hidden = true; return; }
    const page = this.current().page, all = this.marks().length, here = this.marks().filter((m) => m.p === page).length;
    box.innerHTML = `<button type="button" data-er="page" ${here ? '' : 'disabled'}>이 쪽의 표시 지우기<em>${here}</em></button><button type="button" data-er="all" ${all ? '' : 'disabled'}>이 문서의 표시 모두 지우기<em>${all}</em></button>`;
    box.hidden = false;
  }
  async erase(scope) {   // 'page': the page in view, 'all': the whole paper (the PDF itself stays as it is)
    const page = this.current().page;
    const list = this.marks().filter((m) => scope === 'all' || m.p === page);
    if (!list.length) { this.o.toast && this.o.toast(scope === 'all' ? '지울 표시가 없습니다' : '이 쪽에는 표시가 없습니다'); return; }
    if (scope === 'all' && this.o.confirm && !(await this.o.confirm('표시 모두 지우기', `이 문서의 표시(밑줄·형광펜) ${list.length}개를 모두 지웁니다. PDF 원본은 그대로이고, 바로 되돌릴 수 있습니다.`, '모두 지우기'))) return;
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
    this.changed();
    if (duplicates.size) this.flash(duplicates);
  }
  setMark(id, patch) {
    const m = this.allMarks.find((x) => x.id === id); if (!m) return;
    this.remember([[id, { ...m }]]);
    this.allMarks[this.allMarks.indexOf(m)] = { ...m, ...patch, t: Math.max(Date.now(), (m.t || 0) + 1) };
    this.changed();
  }
  deleteMark(id) {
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

  // Text range -> one mark per page (boxes merged line by line). text = false: the boxes alone (the tint of what is being
  // chosen, redrawn at every move of a finger, needs no letters)
  marksFromRange(range, kind, color, text = true) {
    const out = [];
    for (const q of this.rangeParts(range)) {
      const rects = q.keep ? this.rectsFor(null, q.p, this.keptRects(q)) : this.rectsFor(q.sub, q.p);
      if (!rects.length) continue;
      let t;
      if (text) {
        const raw = this.rangeText(q.sub, q.keep);
        // A split DOI's second half may look like a superscript marker.
        // Supply only an adjacent identifier as context, never store it twice.
        const prev = out[out.length-1];
        const prefix = prev?.p === q.p.n-1 && /^[a-z0-9]/i.test(raw.trimStart()) &&
          /\b10\.\d{4,9}\/[^\s]*[-./]$/i.exec(prev.text)?.[0];
        const full = prefix && this.clean(prefix + raw.trimStart());
        t = full && full.startsWith(prefix) ? full.slice(prefix.length) : this.clean(raw);
      } else t = q.sub.toString();
      if (!t.trim()) continue;
      out.push(text ? { id: uid(), p: q.p.n, kind, color, rects, text: t, t: Date.now() } : { p:q.p.n, rects });
    }
    return out;
  }
  // what is copied of a range: the letters of its part on each page, read as one text (a word broken at the page's end
  // joined as at a line's end)
  // (for 다듬기: the same letters, as paragraphs — polishText)
  polishCopy(range) {
    const raw = this.rangeParts(range).map((q) => this.rangeText(q.sub, q.keep, true)).join(LINE_END).replace(/\uE000[\s\uE000]*/g, LINE_END);
    const t = polishText(raw.split(LINE_END), (ls) => this.clean(joinLines(ls.join(LINE_END))));
    return t || this.rangeCopy(range);
  }
  rangeCopy(range) { return this.clean(joinLines(this.rangeParts(range).map((q) => this.rangeText(q.sub, q.keep, true)).join(LINE_END))); }
  // The part of a range on each page it touches. A range over a page break follows the text layer's order, which is the
  // PDF's: the foot of a page (its footnotes, its page number) comes after its last line of text, and the next page's
  // running head before its first. A sentence that runs on over the break would take all of that in, so a range over
  // pages keeps, on each, only the letters set no smaller than those it is chosen in (the body's, or a heading's): the
  // small print between is passed over in the tint, the mark and what is copied. (keep: those letters' spans; within one
  // page nothing is passed over, as before.)
  rangeParts(range) {
    const parts = [];
    // A drag normally touches just one page. Keep the general case for
    // ranges rooted outside text spans, such as select-all and copy.
    const pageOf = node => Number((node.nodeType === 3 ? node.parentElement : node)?.closest?.('.pg')?.dataset.n);
    const first = pageOf(range.startContainer), last = pageOf(range.endContainer);
    const bounded = first >= 0 && last >= first && last < this.pages.length;
    for (let i = bounded ? first : 0, end = bounded ? last : this.pages.length - 1; i <= end; i++) {
      const p = this.pages[i];
      if (!p.tl || !range.intersectsNode(p.tl)) continue;
      const sub = document.createRange();
      const lr = document.createRange(); lr.selectNodeContents(p.tl);
      const from = range.compareBoundaryPoints(Range.START_TO_START, lr) > 0, to = range.compareBoundaryPoints(Range.END_TO_END, lr) < 0;
      if (from) sub.setStart(range.startContainer, range.startOffset); else sub.setStart(lr.startContainer, lr.startOffset);
      if (to) sub.setEnd(range.endContainer, range.endOffset); else sub.setEnd(lr.endContainer, lr.endOffset);
      parts.push({ p, sub, from, to });
    }
    // (12.13) within one page, a range of the Pencil or a finger (loose) keeps only the lines between its ends: pdf.js lays
    // some pages' footnotes before their body, so a stroke slipping off the last line onto a note ran over the whole page
    if (parts.length === 1 && parts[0].from && parts[0].to && range.loose) this.bandPart(parts[0], range);
    if (parts.length < 2) return parts;
    const sizeOf = (node, q) => { const sp = node && (node.nodeType === 3 ? node.parentNode : node); return sp && sp.tagName === 'SPAN' && q ? this.spanSize(sp, q.p.el.getBoundingClientRect().height) : 0; };
    // the size the selection is set in: at its start (a heading or the body), never above the body's own (a bracket or a
    // comma is set a size larger)
    const at = sizeOf(range.startContainer, parts[0]) || sizeOf(range.endContainer, parts[parts.length - 1]);
    for (const q of parts) {
      const body = this.bodySize(q.p), ref = Math.min(at || body, body || at) * 0.88;
      if (!ref) continue;
      const H = q.p.el.getBoundingClientRect().height;
      q.keep = new Set();
      for (const sp of q.p.tl.querySelectorAll('span')) {
        if (!sp.firstChild || sp.firstChild.nodeType !== 3 || !q.sub.intersectsNode(sp)) continue;   // (letters, not a span of spans)
        // Space-only PDF runs have boxes of their own. rangeText keeps the
        // spaces in prose, but an isolated space must not create a highlight.
        if (!sp.textContent.trim() || (sp.firstChild===q.sub.endContainer && !q.sub.endOffset) ||
            (sp.firstChild===q.sub.startContainer && q.sub.startOffset===sp.firstChild.length)) continue;
        if (this.spanSize(sp, H) >= ref) q.keep.add(sp);
      }
    }
    this.omitRangeFolios(parts, range);
    return parts;
  }
  // Match a running folio only at a physical margin. A PDF may split its
  // number and journal name into separate runs, or mirror them on odd pages.
  rangeFolio(p, number) {
    const cache = p.bodySz;
    if (!cache?.edges || cache.tl !== p.tl || number < 1 || cache.edges.length > 200) return null;
    if (cache.number === number) return cache.folio;
    cache.number = number;
    cache.folio = null;
    const rows = [];
    for (const run of cache.edges) {
      let row = rows.find(r => Math.abs(r.y-run.y) <= Math.min(r.h,run.h)*0.4);
      if (!row) rows.push(row = {y:run.y,h:run.h,runs:[]});
      row.runs.push(run);
    }
    for (const row of rows) {
      const spans = row.runs.sort((a,b)=>a.left-b.left).map(r=>r.sp);
      const line = spans.map(sp=>sp.textContent).join(' ').normalize('NFKC').trim();
      if (line.length > 80) continue;
      const clean = line.replace(/^[\s|│┃·—–−-]+|[\s|│┃·—–−-]+$/g,'');
      const plain = /^(?:p\.?\s*|page\s+)?(\d{1,4})$|^\[(\d{1,4})\]$/i.exec(clean);
      let title = '', side = '';
      if (plain) {
        if (Number(plain[1] || plain[2]) !== number) continue;
      } else {
        const a = /^(\d{1,4})[\s|│┃·—–-]+(.+)$/.exec(clean);
        const b = /^(.+?)[\s|│┃·—–-]+(\d{1,4})$/.exec(clean);
        if (a && !b && Number(a[1]) === number) { title = a[2]; side = 'left'; }
        else if (b && !a && Number(b[2]) === number) { title = b[1]; side = 'right'; }
        else continue;
        if (/[\d§¶()[\].,:/]|^(?:(?:see|cf|compare|contra|cases?|joined cases?)\b|참고|참조)|(?:제|각주|참조|판례|판결|결정|조문|주석|번호|\b(?:article|section|note|chapter|paragraph))$/i.test(title)) continue;
        title = title.replace(/\s+/g,'').toLowerCase();
        if (title.length < 3) continue;
      }
      if (cache.folio) { cache.folio = null; return null; } // multiple candidates
      cache.folio = {spans, title, side, top:row.y < .5};
    }
    return cache.folio;
  }
  omitRangeFolios(parts, range) {
    const offset = this.labelOff();
    if (!Number.isInteger(offset)) return;
    const journal = name => !/(?:에관한|에대한)연구$/.test(name) && /(?:연구|논총|논집|학보|학회지|저널|법학|법제|법정책|법평론|법학논고|법학논문집|법학평론|review|journal|quarterly)$/.test(name);
    const paper = String(this.o?.title || '').normalize('NFKC').replace(/\s+/g,'').toLowerCase();
    const rows = parts.map(q=>this.rangeFolio(q.p, q.p.n + 1 + offset));
    // If either endpoint is explicitly in a running head, preserve the selection.
    if (rows.some(r=>r?.spans.some(sp=>sp.firstChild===range.startContainer || sp.firstChild===range.endContainer))) return;
    for (let i=1; i<parts.length; i++) {
      const a=rows[i-1], b=rows[i];
      if (!a || !b || parts[i].p.n !== parts[i-1].p.n+1) continue;
      // A repeated legal citation is not evidence of a running title.
      // For alternating titles require mirrored numbers in the indexed band.
      if (a.title === b.title) {
        if (a.title && a.title !== paper && !journal(a.title)) continue;
      } else if (!(a.side && b.side && a.side!==b.side && a.top===b.top &&
          this.labels.scheme===(a.top?'header':'footer') &&
          (journal(a.title) || journal(b.title)))) continue;
      for (const sp of a.spans) parts[i-1].keep?.delete(sp);
      for (const sp of b.spans) parts[i].keep?.delete(sp);
    }
  }
  // the band of a one-page part: its spans from the line of one end to the line of the other, a line spare either side; on a
  // page of two columns, the left end's column from its line down and the other's up to its line. A Pencil stroke whose
  // lines still reach far past how far it went up or down (range.travel, px: 3 times that and 2 lines) keeps the band alone
  // (12.13; a range that leaves nothing out is kept as it was)
  bandPart(q, range) {
    const box = (n) => { const sp = n && (n.nodeType === 3 ? n.parentNode : n); return sp && sp.tagName === 'SPAN' ? sp.getBoundingClientRect() : null; };
    const a = box(range.startContainer), b = box(range.endContainer);
    if (!a || !b || !a.height || !b.height) return;
    const p = q.p, h = Math.max(a.height, b.height), top = Math.min(a.top, b.top) - h, bot = Math.max(a.bottom, b.bottom) + h;
    const e = this.colOf(p);
    if (e && (!p.twoC || p.twoC.items !== p.items)) p.twoC = { items: p.items, v: this.twoCols(p, e) };
    const mid = e && p.twoC.v ? p.el.getBoundingClientRect().left + (e.l + e.r) / 2 * this.scale * (p.k || 1) : null;
    const side = (r) => (mid != null && (r.left + r.right) / 2 >= mid ? 1 : 0);
    const [f, l] = side(a) <= side(b) ? [a, b] : [b, a];
    const all = [];
    // The usual PDF.js range consists of consecutive sibling spans.
    // Nested OCR and marked-content layers still use the general test.
    const start = q.sub.startContainer.parentNode, end = q.sub.endContainer.parentNode;
    let spans;
    if (start?.parentNode === p.tl && end?.parentNode === p.tl && start.tagName === 'SPAN' && end.tagName === 'SPAN') {
      spans = [];
      for (let n = start; n; n = n.nextElementSibling) {
        if (n.tagName === 'SPAN') spans.push(n);
        if (n.childElementCount) { spans = null; break; }
        if (n === end) break;
      }
    }
    for (const sp of spans || p.tl.querySelectorAll('span')) {
      if (!sp.firstChild || sp.firstChild.nodeType !== 3 || !q.sub.intersectsNode(sp)) continue;
      const r = sp.getBoundingClientRect(), cy = (r.top + r.bottom) / 2, band = cy >= top && cy <= bot;
      all.push({ sp, r, band, ok: side(f) === side(l) ? band : side(r) === side(f) ? cy >= f.top - h : cy <= l.bottom + h });
    }
    let keep = all.filter((x) => x.ok);
    const ink = keep.filter((x) => x.r.width && x.sp.textContent.trim());
    if (range.travel != null && ink.length && Math.max(...ink.map((x) => x.r.bottom)) - Math.min(...ink.map((x) => x.r.top)) > 3 * range.travel + 2 * h) keep = all.filter((x) => x.band);
    if (keep.length < all.length) q.keep = new Set(keep.map((x) => x.sp));
  }
  // the spans of a page's footnotes: small print (below 0.88 of the body's size) on lines of its own — not a note's number
  // raised in a line of the body (kept with its text layer, like bodySize)
  noteSpans(p) {
    if (p.notes && p.notes.tl === p.tl) return p.notes.set;
    const H = p.el.getBoundingClientRect().height, ref = this.bodySize(p) * 0.88, set = new Set(), big = [], small = [];
    if (!ref) return set;
    for (const sp of p.tl.querySelectorAll('span')) {
      if (!sp.firstChild || sp.firstChild.nodeType !== 3 || !sp.textContent.trim()) continue;
      const r = sp.getBoundingClientRect(); if (!r.width) continue;
      (r.height / H < ref ? small : big).push([sp, r]);
    }
    for (const [sp, r] of small) { const cy = (r.top + r.bottom) / 2; if (!big.some(([, o]) => o.top < cy && o.bottom > cy)) set.add(sp); }
    p.notes = { tl: p.tl, set };
    return set;
  }
  // a span's type size, as a share of its page's height H (the same at any zoom)
  spanSize(sp, H) {
    const r = sp.getBoundingClientRect();
    return H && r.width ? r.height / H : 0;
  }
  // the size most of a page's letters are set in (kept with its text layer: a layer drawn afresh is measured again)
  bodySize(p) {
    if (p.bodySz && p.bodySz.tl === p.tl) return p.bodySz.v;
    const acc = new Map(), box = p.el.getBoundingClientRect(), H = box.height, edges = [];
    for (const sp of p.tl.querySelectorAll('span')) {
      if (!sp.firstChild || sp.firstChild.nodeType !== 3) continue;
      const n = sp.textContent.replace(/\s/g, '').length; if (!n) continue;
      const rect = sp.getBoundingClientRect();
      const k = H && rect.width && Math.round(rect.height / H * 4000); if (!k) continue;
      // Reuse the font measurement. No second geometry pass during a drag.
      const y = (rect.top + rect.height / 2 - box.top) / H;
      if (edges.length <= 200 && (y < .11 || y > .89)) edges.push({sp,y,h:rect.height/H,left:rect.left});
      acc.set(k, (acc.get(k) || 0) + n);
    }
    let v = 0, best = -1;
    for (const [k, n] of acc) if (n > best) { best = n; v = k / 4000; }
    if (v) p.bodySz = { tl: p.tl, v, edges };   // (not while the page has no size yet)
    return v;
  }
  // the screen boxes of the kept letters of a part (each span clipped to the part's ends)
  keptRects(q) {
    const out = [], r = document.createRange();
    for (const sp of q.keep) {
      const t = sp.firstChild; if (!t) continue;
      r.selectNodeContents(sp);
      if (t === q.sub.startContainer) r.setStart(t, q.sub.startOffset);
      if (t === q.sub.endContainer) r.setEnd(t, q.sub.endOffset);
      for (const b of r.getClientRects()) out.push(b);
    }
    return out;
  }
  clean(s) { try { return this.A.cleanCopy(s); } catch (e) { return String(s).replace(/\s+/g, ' ').trim(); } }
  // The letters of a range as they read. The text layer ends each line with a <br>, which has no letter, so toString() runs
  // the last word of a line into the first of the next. Which is right depends on the script: Korean (and Hanja) is set
  // breaking a word at any syllable, so two syllables meeting at a line's end are mostly one word ("시스템 미비|로 인해") and
  // are joined as they are; anything else (Latin, digits, a full stop) meets the next line across a space, which clean()
  // gives a line break (a word broken at a hyphen is joined without one). A line that ends in a space keeps it.
  // keep: only these spans' letters (a part of a range over pages); open: leave a line end at the very end or start
  // unresolved, for rangeCopy to join the parts of the next page to
  rangeText(range, keep = null, open = false) {
    const c = range.commonAncestorContainer;
    let s = '';
    if (c.nodeType === 3) s = range.toString();   // (within one run of letters)
    else {
      const w = document.createTreeWalker(c, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
      for (let n = w.nextNode(); n; n = w.nextNode()) {
        if (!range.intersectsNode(n)) continue;
        if (n.nodeType === 1) { if (n.tagName === 'BR') s += LINE_END; continue; }
        if (keep && n.parentNode.tagName === 'SPAN' && !keep.has(n.parentNode) && n.data.trim()) continue;   // (a space stays)
        s += n.data.slice(n === range.startContainer ? range.startOffset : 0, n === range.endContainer ? range.endOffset : n.data.length);
      }
    }
    s = s.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '');   // (some journals' fonts map their own brackets 뺷 뺸 to control codes)
    return open ? s : joinLines(s);
  }
  rectsFor(range, p, list = range.getClientRects()) {
    const pr = p.el.getBoundingClientRect();
    const boxes = [];
    for (const r of list) {
      if (r.width < 0.5 || r.height < 0.5) continue;
      const x0 = Math.max(r.left, pr.left), x1 = Math.min(r.right, pr.right), y0 = Math.max(r.top, pr.top), y1 = Math.min(r.bottom, pr.bottom);
      if (x1 - x0 < 0.5 || y1 - y0 < 0.5) continue;
      boxes.push({ x0, x1, y0, y1 });
    }
    // drop boxes wholly inside another (some engines report a span and its text both)
    // A containing rectangle must intersect the vertical band of the
    // smaller one's midpoint. Avoid comparing each glyph to the entire page.
    const bands = new Map(), kept = [];
    for (const b of boxes) {
      b.area = (b.x1 - b.x0) * (b.y1 - b.y0);
      for (let k = Math.floor((b.y0 - .5) / 24); k <= Math.floor((b.y1 + .5) / 24); k++) {
        if (!bands.has(k)) bands.set(k, []);
        bands.get(k).push(b);
      }
    }
    for (const b of boxes) {
      const row = bands.get(Math.floor((b.y0 + b.y1) / 48));
      if (!row.some(o => o.area > b.area + .01 && o.x0 <= b.x0 + .5 && o.x1 >= b.x1 - .5 && o.y0 <= b.y0 + .5 && o.y1 >= b.y1 - .5)) kept.push(b);
    }
    kept.sort((a, b) => (a.y0 + a.y1) / 2 - (b.y0 + b.y1) / 2 || a.x0 - b.x0);
    const lines = [];
    for (const b of kept) {
      const h = b.y1 - b.y0, cy = (b.y0 + b.y1) / 2;
      const line = lines.find((l) => Math.abs(l.cy - cy) < Math.max(3, Math.min(h, l.h) * 0.5) && b.x0 - l.x1 < Math.max(h, l.h) * 3 && l.x0 - b.x1 < Math.max(h, l.h) * 3);
      if (line) { line.x0 = Math.min(line.x0, b.x0); line.x1 = Math.max(line.x1, b.x1); line.y0 = Math.min(line.y0, b.y0); line.y1 = Math.max(line.y1, b.y1); line.h = line.y1 - line.y0; line.cy = (line.y0 + line.y1) / 2; }
      else lines.push({ x0: b.x0, x1: b.x1, y0: b.y0, y1: b.y1, h, cy });
    }
    const W = pr.width, H = pr.height;
    return lines.map((l) => [(l.x0 - pr.left) / W, (l.y0 - pr.top) / H, (l.x1 - l.x0) / W, (l.y1 - l.y0) / H].map((v) => Math.round(v * 1e5) / 1e5));
  }
  markAt(p, x, y) {   // x, y as fractions of the page
    const ms = this.byPage?.get(p.n) || [];
    for (let i = ms.length - 1; i >= 0; i--) {
      for (const r of ms[i].rects) {
        const padX = 2 / p.cw, padY = 3 / p.ch;
        if (x >= r[0] - padX && x <= r[0] + r[2] + padX && y >= r[1] - padY && y <= r[1] + r[3] + padY) return ms[i];
      }
    }
    return null;
  }

  /* ---------------- the text chosen ---------------- */
  // drawn as a light tint with a handle at each end (each handle drags that end, letter by letter)
  removeTint() {
    for (const n of this.tintNodes || []) n.remove();
    this.tintNodes = [];
  }
  removeHandles() {
    for (const n of Object.values(this.handles || {})) n.remove();
    this.handles = {};
  }
  drawSel() {
    this.removeTint();
    this.handles ||= {};
    const s = this.sel; if (!s) { this.removeHandles(); return false; }
    if (!s.a.node.isConnected || !s.b.node.isConnected) { this.clearSel(); return false; }   // its page was put away
    if (this.before(s.b, s.a)) { const t = s.a; s.a = s.b; s.b = t; }
    let range; try { range = this.rangeBetween(s.a, s.b); } catch (e) { this.removeHandles(); return false; }
    s.range = range; range.loose = !!s.loose;   // (a finger's: kept to the lines between its ends, rangeParts)
    const list = this.marksFromRange(range, 'hl', '#2F6FEB', false);
    for (const m of list) {
      const layer = this.overlay(this.pages[m.p], 'pg-marks');
      for (const r of m.rects) {
        const x = el('i', 'mk sel');
        x.style.left = (r[0] * 100) + '%'; x.style.top = (r[1] * 100) + '%'; x.style.width = (r[2] * 100) + '%'; x.style.height = (r[3] * 100) + '%';
        layer.appendChild(x); this.tintNodes.push(x);
      }
    }
    const handle = (m, r, end) => {
      const h = this.handles[end] ||= el('b', 'sel-h ' + end);
      h.dataset.h = end;
      h.style.left = ((end === 'a' ? r[0] : r[0] + r[2]) * 100) + '%';
      h.style.top = ((end === 'a' ? r[1] : r[1] + r[3]) * 100) + '%';
      h.style.setProperty('--lh', `${Math.max(12, r[3] * this.pages[m.p].ch)}px`);
      const pg = this.pages[m.p].el;
      let layer = pg.querySelector('.pg-selh');
      if (!layer) { layer = el('div', 'pg-selh'); pg.appendChild(layer); }
      if (h.parentNode !== layer) layer.appendChild(h);
    };
    const first = list[0], last = list[list.length - 1];
    if (first) handle(first, first.rects[0], 'a');
    if (last) handle(last, last.rects[last.rects.length - 1], 'b');
    // kept for the loupe, which draws them without asking the page again: the tint, and each end as a caret on its line
    const end = (m, r, k) => ({ p: m.p, x: k === 'a' ? r[0] : r[0] + r[2], y: r[1], h: r[3] });
    s.boxes = list;
    s.ends = first ? { a: end(first, first.rects[0], 'a'), b: end(last, last.rects[last.rects.length - 1], 'b') } : null;
    if (!list.length) this.removeHandles();
    return list.length > 0;
  }
  clearSel() {
    this.sel = null;
    this.removeTint(); this.removeHandles();
    if (this.popKind === 'sel') this.hidePop();
  }
  // the word a caret stands in (letters and digits, Hangul and Hanja alike); the caret itself when it is not in one
  wordAt(c) {
    const t = c.node.data || '', isW = (ch) => /[\p{L}\p{N}]/u.test(ch || '');
    let i = c.offset, j = c.offset;
    if (!isW(t[i]) && isW(t[i - 1])) i = j = i - 1;
    if (!isW(t[i])) return { a: c, b: { node: c.node, offset: Math.min(t.length, c.offset + 1) } };
    while (i > 0 && isW(t[i - 1])) i--;
    while (j < t.length && isW(t[j])) j++;
    return { a: { node: c.node, offset: i }, b: { node: c.node, offset: j } };
  }
  before(x, y) {   // the caret x comes before y in the text
    if (x.node === y.node) return x.offset < y.offset;
    try { return !!(x.node.compareDocumentPosition(y.node) & Node.DOCUMENT_POSITION_FOLLOWING); } catch (e) { return false; }
  }
  // the bar over what is chosen: 형광펜 and 밑줄 in their colours (the last used first in mind), and 복사
  selPop(colours = false) {
    const s = this.sel; if (!s || !s.range) return;
    const rect = s.range.getBoundingClientRect();
    if (!rect.width && !rect.height) return;
    const pop = this.$('.rd-pop');
    const sr = this.scroller.getBoundingClientRect();
    if (rect.bottom < sr.top + 40 || rect.top > sr.bottom - 40) { pop.hidden = true; this.popKind = 'sel'; return; }   // scrolled out of sight: back when it returns
    pop.classList.add('slim');
    pop.innerHTML = colours
      ? `<div class="pop-row pal">${HL.map((c, i) => `<button data-mk="hl" data-c="${c}" class="pd ${c === this.hlColor ? 'on' : ''}" style="--c:${c}" aria-label="형광펜 ${HL_NAMES[i]}" title="형광펜 ${HL_NAMES[i]}"><i></i></button>`).join('')}<span class="sep"></span>${UL.map((c, i) => `<button data-mk="ul" data-c="${c}" class="pl ${c === this.ulColor ? 'on' : ''}" style="--c:${c}" aria-label="밑줄 ${UL_NAMES[i]}" title="밑줄 ${UL_NAMES[i]}"><i></i></button>`).join('')}</div>`
      : `<div class="pop-row acts"><button data-mk="hl" data-c="${this.hlColor}"><i class="sa-dot" style="--c:${this.hlColor}"></i><span>형광펜</span></button><span class="sep"></span><button data-mk="ul" data-c="${this.ulColor}"><i class="sa-line" style="--c:${this.ulColor}"></i><span>밑줄</span></button><span class="sep"></span><button data-act="memo"><span>메모</span></button><span class="sep"></span><button data-act="copy"><span>복사</span></button><span class="sep"></span><button data-act="quote" aria-label="인용 문장과 출처 복사" title="문장과 출처 함께 복사"><span>인용</span></button><span class="sep"></span><button data-act="related" aria-label="관련 자료 검색"><span>자료</span></button>${this.o.onPolish ? '<span class="sep"></span><button data-act="polish"><span>다듬기</span></button>' : ''}<span class="sep"></span><button data-act="pal" class="sa-more" aria-label="색 고르기" title="색 고르기"><i class="sa-pal"></i></button></div>`;
    pop.onclick = (e) => {
      const b = e.target.closest('button'); if (!b || !this.sel) return;
      if (b.dataset.act === 'pal') { this.selPop(true); return; }
      if (b.dataset.act === 'memo') { this.editMemo(this.memoAnchor(this.sel.range)); return; }
      if (b.dataset.mk) {
        const kind = b.dataset.mk, color = b.dataset.c;
        if (kind === 'ul') this.ulColor = color; else this.hlColor = color;
        const range = this.sel.range;
        this.clearSel(); this.hidePop();
        this.addMarks(this.marksFromRange(range, kind, color));
      } else if (b.dataset.act === 'quote' || b.dataset.act === 'related') {
        // A range ending at the next page's first caret contains no text from it.
        const parts = this.rangeParts(this.sel.range).map((q) => ({
          n: q.p.n, text: this.rangeText(q.sub, q.keep, true)
        })).filter((q) => q.text.replace(/\uE000/g, '').trim());
        if (!parts.length) return;
        const text = this.clean(joinLines(parts.map((q) => q.text).join(LINE_END)));
        if (!text.trim()) return;
        const first = parts[0].n, last = parts[parts.length - 1].n;
        if (b.dataset.act === 'quote') {
          this.copyQuote(text, first, last);
          this.clearSel(); this.hidePop();
        } else {
          const passage = this.passage(text, first, last);
          this.clearSel(); this.hidePop(); this.o.onRelated(passage);
        }
      } else if (b.dataset.act === 'copy') {
        this.copy(this.rangeCopy(this.sel.range));
        this.clearSel(); this.hidePop();
      } else if (b.dataset.act === 'polish' && this.o.onPolish) {   // (8차 계약: the passage to 다듬기, with the page it starts on)
        const range = this.sel.range, text = this.polishCopy(range), first = this.rangeParts(range)[0];
        const n = first ? first.p.n : this.current().page;
        this.clearSel(); this.hidePop();
        if (text.trim()) this.o.onPolish(text, { fileId: this.o.id, page: n, label: this.label(n), title: this.o.title || '' });
      }
    };
    this.showPop('sel', rect, true);
  }

  /* ---------------- the loupe ---------------- */
  // A finger choosing text hides the very letters it is on. While it presses (before the word is taken), drags the end of
  // what it took or moves a handle, a small magnified view of the letters under it floats above it (below it when there is
  // no room above), the end being moved marked as a caret. It is copied from the page pictures already on screen (the PDF
  // is never drawn again for it), once a frame, every position read before anything is drawn: it follows the finger
  // without holding up the drag. The mouse needs none: a pointer hides nothing.
  // x, y: the finger; tx, ty: where the end is looked for (a handle is held a little away from it); end: 'a', 'b' or none
  loupeAt(x, y, tx = x, ty = y, end = null) {
    let L = this.lp;
    if (!L) {
      L = this.lp = { el: el('div', 'rd-loupe'), cv: document.createElement('canvas'), raf: null, on: false };
      L.el.setAttribute('aria-hidden', 'true');
      L.el.appendChild(el('div')).appendChild(L.cv);
      this.root.appendChild(L.el);
      L.ctx = L.cv.getContext('2d', { alpha: false });
      if (!L.ctx) { L.el.remove(); this.lp = null; return; }
      L.cv.addEventListener('contextlost', () => {
        if (this.lp === L && L.on) this.loupeOff();
      });
    }
    if (!L.on) {   // measured afresh each time it comes (a phone turned, an iPad split since the last time)
      L.on = true; L.shown = false; L.below = false;
      L.w = Math.round(clamp(this.root.clientWidth * 0.44, 150, 216)); L.h = Math.round(L.w * 0.4);
      L.dpr = Math.min(window.devicePixelRatio || 1, 3);
      L.k = clamp(1.9 / this.scale, 1.6, 2);   // the small type of a page fitted to a phone twice as large, larger type a little less
      const cw = Math.round(L.w * L.dpr), ch = Math.round(L.h * L.dpr);
      if (L.cv.width !== cw || L.cv.height !== ch) { L.cv.width = cw; L.cv.height = ch; }
      L.el.style.width = L.w + 'px'; L.el.style.height = L.h + 'px';
      const bg = getComputedStyle(this.$('.rd-body')).backgroundColor || getComputedStyle(this.host).backgroundColor;
      L.desk = bg && !/^transparent$|,\s*0\)$/.test(bg) ? bg : '#E6E9EE';   // around the pages, as on the screen
      const top = this.$('.rd-top');
      L.inset = top ? Math.max(0, parseFloat(getComputedStyle(top).paddingTop) - 6) : 0;   // a phone's status bar: not under it
    }
    L.x = x; L.y = y; L.tx = tx; L.ty = ty; L.end = end;
    if (L.raf != null) return;
    const frame = requestAnimationFrame(() => {
      if (L.raf !== frame || this.lp !== L) return;
      L.raf = null;
      this.loupePaint();
    });
    L.raf = frame;
  }
  // the loupe for what the finger is doing: pressing (nothing chosen yet), taking in more after a long press, or moving a
  // handle (looked for at the handle's own distance from the finger, as move() does)
  loupeFollow(x, y) {
    const d = this.drag;
    if (d && d.mode === 'handle') this.loupeAt(x, y, x + d.ox, y + d.oy, d.end);
    else if (d && d.mode === 'touchsel') this.loupeAt(x, y, x, y, d.lend || 'b');
    else this.loupeAt(x, y);
  }
  loupeOff() {
    clearTimeout(this.loupeT);
    const L = this.lp;
    if (!L || !L.on) return;
    L.on = false;
    if (L.raf != null) { cancelAnimationFrame(L.raf); L.raf = null; }
    L.el.classList.remove('on');
  }
  loupePaint() {
    const lens = this.lp;
    if (!lens?.on || this.dead) return;
    let position;
    try {
      position = paintLoupe(lens, {
        root: this.root.getBoundingClientRect(), pagesTop: this.pagesEl.getBoundingClientRect().top,
        pages: this.pages, pageAtY: y => this.pageAtY(y), scale: this.scale,
        paper: this.paper ? PAPER : '#fff', marks: this.byPage, selection: this.sel
      });
    } catch (error) {
      // A visual failure must not discard a valid text range. Make unexpected
      // failures visible to diagnostics after removing the last painted frame.
      this.loupeOff();
      throw error;
    }
    if (!position) { this.loupeOff(); return; }
    lens.below = position.below;
    lens.el.style.transform = `translate3d(${position.x}px, ${position.y}px, 0)`;
    lens.el.classList.toggle('below', lens.below);
    if (!lens.shown) { lens.shown = true; lens.el.classList.add('on'); }
  }

  /* ---------------- input ---------------- */
  wireZoom() {
    const s = this.scroller;
    // two fingers: pinch zooms (and, without a pinch, they scroll)
    s.addEventListener('touchstart', (e) => this.twoStart(e), { passive: false });
    s.addEventListener('touchstart', (e) => { this.swipe = this.walking && e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() } : null; }, { passive: true });
    s.addEventListener('touchend', (e) => {
      const w = this.swipe; this.swipe = null;
      if (!w || !this.walking || e.changedTouches.length !== 1) return;
      const dx = e.changedTouches[0].clientX - w.x, dy = e.changedTouches[0].clientY - w.y;
      if (Date.now() - w.t < 700 && Math.abs(dx) > 50 && Math.abs(dx) > 1.6 * Math.abs(dy) && s.scrollWidth <= s.clientWidth + 2) this.walkGo(this.walkI + (dx < 0 ? 1 : -1));
    }, { passive: true });
    s.addEventListener('touchmove', (e) => this.twoMove(e), { passive: false });
    s.addEventListener('touchend', (e) => this.twoEnd(e));
    s.addEventListener('touchcancel', (e) => this.twoEnd(e));
    // Safari's own pinch gesture events: stop the page from zooming as a whole
    for (const t of ['gesturestart', 'gesturechange', 'gestureend']) s.addEventListener(t, (e) => e.preventDefault());
    // trackpads and ctrl+wheel
    s.addEventListener('wheel', (e) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const batch = this.wheelZoom ||= { factor:1 };
      batch.factor *= Math.exp(-e.deltaY * .01);
      batch.x = e.clientX; batch.y = e.clientY;
      if (batch.frame == null) batch.frame = requestAnimationFrame(() => {
        this.wheelZoom = null;
        if (!this.dead) this.zoomBy(batch.factor, batch.x, batch.y);
      });
    }, { passive: false });
  }
  wire() {
    const s = this.scroller;
    let raf = 0;
    s.addEventListener('scroll', () => {
      if (this.paneSize?.w === s.clientWidth) this.paneSize.left = s.scrollLeft;
      this.lastScroll = Date.now();
      const step = s.scrollTop - this.lastTop;
      this.approach = this.peer && this.zoom >= 1.75 && Math.abs(step) <= s.clientHeight * .5 ? step : 0;
      if (s.scrollTop !== this.lastTop) { this.scrollDir = s.scrollTop < (this.lastTop || 0) ? -1 : 1; this.lastTop = s.scrollTop; }
      this.root.classList.add('scrolling');
      clearTimeout(this.fadeT);
      this.fadeT = setTimeout(() => {
        this.root.classList.remove('scrolling');
        this.markHere();
        if (this.approach) {
          this.approach = 0;
          if (this.peer && !this.dead) this.update();
        }
      }, 650);
      if (this.resting || this.peer?.resting) this.stopBackground();
      if (!raf) raf = requestAnimationFrame(() => { raf = 0; this.update(true); });
      if (this.o?.comparison) return;
      // the bar over what is chosen steps aside while the pages move, and comes back over it when they rest
      if (this.sel && !this.drag && (!this.popKind || this.popKind === 'sel')) {
        if (this.popKind === 'sel') this.$('.rd-pop').hidden = true;
        clearTimeout(this.selPopT);
        this.selPopT = setTimeout(() => { if (this.sel && !this.drag && (!this.popKind || this.popKind === 'sel') && this.drawSel()) this.selPop(); }, 280);
      }
      clearTimeout(this.posT); this.posT = setTimeout(() => this.o.onPosition && this.o.onPosition(this.place()), 700);
      clearTimeout(this.cjT); this.cjT = setTimeout(() => this.cjSettle(), 140);   // (the ▲ ▼ beside each colour: once the pages rest)
    }, { passive: true });
    // A change of the screen's height alone (a phone's address bar or keyboard, a bar opening above the pages) moves nothing
    // and redraws nothing; only a change of width lays the pages out again, keeping the reader's place.
    this.ro = new ResizeObserver(() => {
      if (this.dead) return;
      if (!this.o?.comparison) {
        const narrow = this.root.clientWidth < 600;
        if (narrow !== this.tabsNarrow) { this.tabsNarrow = narrow; this.renderTabs(); }
        if (this.root.clientWidth !== this.cjW) { this.cjW = this.root.clientWidth; this.cjFit(); }
        this.scrimFit();
      }
      if (!this.pages.length || !this.scale) return;
      const w = s.clientWidth;
      // Rotation can drop capture and both terminal events. Give a queued
      // pointercancel priority before releasing the old layout.
      const d=this.drag;
      if (w > 0 && w !== this.lastW && d?.hadCapture && !s.hasPointerCapture(d.pid))
        this.deferCaptureLoss(d);
      if (w > 0 && (w !== this.lastW || this.fitPending)) { this.refreshFit(); return; }
      if (w && this.paneSize && s.clientHeight) this.paneSize.h = s.clientHeight;
      this.update();
    });
    this.ro.observe(s);
    if (this.o?.comparison) {
      this.wireZoom();
      this.wireReferenceNotes();
      this.wireReferenceMarks();
      this.onBlur = () => { this.cancelTabDrag?.(); this.cancelColorDrag?.(); this.cancelFoot(); this.noteTouch=null; if (this.two) this.twoEnd({ touches: [] }); };
      this.onReaderHidden = () => { if (document.hidden) this.onBlur(); };
      document.addEventListener('visibilitychange', this.onReaderHidden);
      for (const t of ['blur','pagehide']) window.addEventListener(t, this.onBlur);
      s.addEventListener('pointerdown', e => { if (e.isPrimary && this.two) this.onBlur(); });
      s.addEventListener('dblclick', e => { this.cancelFoot(); if (this.scale) this.dblZoom(e.clientX,e.clientY); });
      return;
    }

    // Pencil: no scrolling or system selection with the stylus — it marks
    s.addEventListener('touchstart', (e) => { if (e.target.closest && e.target.closest('.rd-end')) return; if ([...e.changedTouches].some((t) => t.touchType === 'stylus')) e.preventDefault(); }, { passive: false });
    s.addEventListener('touchmove', (e) => { if ([...e.changedTouches].some((t) => t.touchType === 'stylus')) e.preventDefault(); }, { passive: false });

    s.addEventListener('pointerdown', (e) => this.down(e));
    s.addEventListener('pointermove', (e) => this.queueMove(e));
    s.addEventListener('pointerup', (e) => this.up(e));
    const lostCapture = e => {
      const contact=this.drag || this.press;
      if (!contact || contact.pid!==e.pointerId || this.dead || this.earlierContact(e)) return;
      // Touch can lose implicit capture during the 120 ms between showing
      // the lens and selecting a word. Do not promote a released hold.
      this.deferCaptureLoss(contact);
    };
    s.addEventListener('lostpointercapture', lostCapture);
    // A removed implicit capture target (e.g. a recycled text span)
    // reports loss to the document itself, not to the former scroller.
    this.onDetachedCaptureLoss = e => { if (e.target === document) lostCapture(e); };
    document.addEventListener('lostpointercapture', this.onDetachedCaptureLoss, true);
    s.addEventListener('pointercancel', e => {
      if (this.earlierContact(e)) return;
      if (this.drag && this.drag.pid !== e.pointerId) return;
      if (this.press && this.press.pid !== e.pointerId) return;
      if (this.drag || this.press) this.interruptDrag();
      if (this.tapStart?.id === e.pointerId) this.tapStart = null;
    });
    // once a long press has chosen a word, the finger no longer scrolls: it moves the end of what is chosen
    s.addEventListener('touchmove', (e) => { if (this.drag && (this.drag.mode === 'touchsel' || this.drag.mode === 'handle' || this.drag.mode === 'mark')) e.preventDefault(); }, { passive: false });   // (mark: nor a palm under the Pencil, 12.13)
    // a touch's moves go to the element it began on even once that has left the page (a handle drawn anew, a text layer laid
    // again) and then no longer reach the two listeners above: the browser would take the finger for a scroll (pointercancel)
    // and the choosing would stop where it was — so that element itself is told too, until the finger lifts
    const guard = (e) => { if ((this.drag && (this.drag.mode === 'touchsel' || this.drag.mode === 'handle' || this.drag.mode === 'mark')) || [...e.changedTouches].some((t) => t.touchType === 'stylus')) e.preventDefault(); };
    s.addEventListener('touchstart', (e) => {
      // A missing pen release must not block every subsequent finger. Only
      // trust this signal when this browser previously reported the stylus
      // and the sole live touch is now a new direct contact, never a palm
      // resting alongside the pen. Recover the matching pointerdown too.
      const penDrag = this.drag?.pointerType === 'pen' ? this.drag : null;
      if (penDrag && (penDrag.touchId != null || penDrag.capturedStylus)) {
        const finger = penDrag.nextFinger;
        penDrag.nextFinger = null;
        const first = e.changedTouches?.[0];
        if (e.touches?.length === 1 && first?.touchType === 'direct' &&
            e.touches[0].identifier === first.identifier && e.touches[0].touchType === 'direct') {
          const same = finger && finger.target === e.target && Date.now() - finger.at < 400 &&
              Math.hypot(first.clientX - finger.clientX, first.clientY - finger.clientY) <= 12;
          // A moving Pencil can outrun the initial touch pairing below.
          // Without an ID, require both a matching new finger and explicit
          // loss of the capture witnessed while the stylus was present.
          if (penDrag.touchId != null || (same && s.hasPointerCapture?.(penDrag.pid) === false)) {
            this.tapStart = null;
            this.finishLift(penDrag);
            if (same) this.down(finger);
          }
        }
      }
      // Touch.identifier and PointerEvent.pointerId are separate namespaces.
      // Pair only an unambiguous contact, never a palm arriving after the pen.
      const active = this.drag || this.press;
      if (active && active.touchId == null && active.pointerType !== 'mouse') {
        const pen = active.pointerType === 'pen';
        const starts = Array.from(e.changedTouches || []).filter(t => (t.touchType === 'stylus') === pen);
        if (starts.length === 1 && starts[0].identifier != null &&
            Math.hypot(starts[0].clientX - active.x, starts[0].clientY - active.y) <= 12) active.touchId = starts[0].identifier;
        else if (pen && starts.length === 1 && e.touches?.length === 1 && e.touches[0].touchType === 'stylus' &&
            s.hasPointerCapture?.(active.pid)) active.capturedStylus = true;
      }
      const t = e.target, start = this.tapStart;
      if (!t || t === s || !t.addEventListener) return;
      const bound = Array.from(e.changedTouches || [], touch => touch.identifier);
      const off = event => {
        // touchend on a detached handle or PDF span never reaches document.
        // Its identifier may already have been recycled for another contact.
        // The same span can host a palm and a pen. Keep the pen's listener
        // and scroll guard until that contact, too, has really ended.
        if (bound.length && Array.from(event.touches || []).some(touch => bound.includes(touch.identifier))) return;
        if (!t.isConnected && !this.dead && this.tapStart === start) this.onTouchGone(event);
        if (!Array.from(event.touches || []).some(touch => touch.target === t)) t.removeEventListener('touchmove', guard);
        t.removeEventListener('touchend', off); t.removeEventListener('touchcancel', off);
      };
      t.addEventListener('touchmove', guard, { passive: false }); t.addEventListener('touchend', off); t.addEventListener('touchcancel', off);
    }, { passive: true });
    s.addEventListener('contextmenu', (e) => { if (e.target.closest && e.target.closest('.textLayer, .sel-h')) e.preventDefault(); });
    s.addEventListener('dblclick', (e) => {   // the mouse: a double click chooses the word
      const c = this.caretAt(e.clientX, e.clientY); if (!c) return;
      const w = this.wordAt(c); this.sel = { a: w.a, b: w.b };
      if (this.drawSel()) this.selPop(); else this.clearSel();
    });

    this.wireZoom();
    this.onKey = (e) => this.key(e);
    document.addEventListener('keydown', this.onKey);
    // Safari on the iPad now and then never tells the page a finger or the Pencil has lifted (no pointerup, no
    // pointercancel): the drag would be thought still going — the screen carried on and every touch after taken for it,
    // the reader seeming frozen. When the last touch leaves the glass, a drag still open a moment later is ended as if
    // lifted where it last was.
    this.interruptDrag = (closing = false) => {
      this.cancelFoot();
      // touchend may have confirmed a stroke while we are still waiting
      // for pointerup. A later cancellation must not erase that endpoint.
      if (this.drag?.mode === 'mark' && this.drag.lifted && (closing || this.drag.liftPoint)) {
        try { this.finishLift(this.drag); }
        catch {
          // A replaced text layer can invalidate a Range. Still release
          // capture and remove the old reader's listeners on the way out.
          this.o?.toast?.('마지막 표시를 저장했는지 확인해 주세요.', 6000);
        }
      }
      this.endPress();
      this.stopDragFrames();
      const d = this.drag;
      this.drag = this.tapStart = null; this.resumeFit();
      this.loupeOff();
      this.clearPreview();
      if (d) { try { s.releasePointerCapture(d.pid); } catch {} }
      if (!closing && this.sel) this.selPop();
    };
    this.onReaderHidden = () => {
      if (!document.hidden) return;
      this.cancelTabDrag?.(); this.cancelColorDrag?.();
      clearTimeout(this.hitTimer);
      this.cancelFoot();
      // iPadOS may suspend a pinch without touchend. Discard the temporary
      // transform so the next Pencil contact can start a fresh selection.
      if (this.two) {
        if (this.two.pinching) {
          this.pagesEl.style.transform = '';
          this.pagesEl.style.transformOrigin = '';
        }
        this.two = null; this.resumeFit();
      }
      if (this.drag?.lifted) this.finishLift(this.drag);
      if (this.drag || this.press || this.lp?.on) this.interruptDrag();
      this.lastTap = this.tapStart = null;
    };
    document.addEventListener('visibilitychange', this.onReaderHidden);
    // Finish active drags in capture phase, even if a nested control stops
    // propagation. up() clears tapStart, so the bubble phase cannot tap twice.
    this.onLift = e => {
      if (this.dead || this.earlierContact(e) || (this.drag?.pid !== e.pointerId && this.press?.pid !== e.pointerId)) return;
      if (e.type === 'pointercancel') this.interruptDrag();
      else {
        if (!s.contains(e.target)) this.tapStart = null;
        if (this.drag) this.up(e); else this.endPress();
      }
    };
    for (const t of ['pointerup','pointercancel']) document.addEventListener(t, this.onLift, true);
    this.onBlur = () => {
      this.lastTap = this.tapStart = null;
      this.cancelTabDrag?.(); this.cancelColorDrag?.();
      clearTimeout(this.hitTimer);
      this.cancelFoot();
      if (this.two) this.twoEnd({ touches: [] });
      if (this.drag?.lifted) this.finishLift(this.drag);
      if (this.drag || this.press || this.lp?.on) this.interruptDrag();
    };
    for (const t of ['blur','pagehide']) window.addEventListener(t, this.onBlur);
    this.finishLift = d => {
      if (this.drag !== d || this.dead) return;
      const pt = d.liftPoint;
      this.up({ pointerId:d.pid, clientX:pt?.x ?? d.lastX ?? d.x, clientY:pt?.y ?? d.lastY ?? d.y,
        type:pt ? 'pointerup' : undefined, pointerType:d.pointerType, preventDefault() {} });
    };
    const sameContact = (active, t) => t.identifier === active.touchId &&
      (!t.touchType || (t.touchType === 'stylus') === (active.pointerType === 'pen'));
    const otherContact = (active, e) => {
      if (!active || !e.changedTouches?.length) return false;
      const changed = Array.from(e.changedTouches);
      if (active.touchId != null) return !changed.some(t => sameContact(active, t));
      // Some tablets expose the pen only as a PointerEvent. The last
      // finger lifting or being cancelled is not a release of that pen.
      return active.pointerType === 'pen' && changed.every(t => t.touchType === 'direct') &&
        s.hasPointerCapture?.(active.pid) === true;
    };
    this.onTouchGone = (e) => {
      if (this.dead || this.earlierContact(e)) return;
      // (two fingers whose page's words were laid again mid-gesture: their touchend reaches no listener of the scroller, and
      // the reader took every touch after for the pinch — a long press chose nothing, 12.13)
      if (this.two && this.fingers(e).length < 2) this.twoEnd(e);
      // Pencil may lift while a palm remains. Conversely a lifting palm
      // is not the end of a live Pencil stroke.
      const d = this.drag, active = d || this.press;
      if (d?.lifted || d?.pointerType === 'mouse' || otherContact(active,e)) return;
      const last = Array.from(e.changedTouches || []).find(t => active?.touchId != null
        ? sameContact(active, t) : d?.pointerType === 'pen' && t.touchType === 'stylus');
      if (e.touches?.length && !last) return;
      if (e.type === 'touchcancel' && active) this.tapStart = null;
      this.endPress();
      if (!d) { this.loupeOff(); return; }
      if (e.type === 'touchcancel') { this.interruptDrag(); return; }
      this.loupeOff();
      this.stopDragFrames();
      this.tapStart = null;
      d.lifted = true;
      // Prefer a real pointerup in the next 32 ms. If it never arrives,
      // the matched touchend can still carry the last character of the stroke.
      if (last && Number.isFinite(last.clientX) && Number.isFinite(last.clientY)) d.liftPoint = { x:last.clientX, y:last.clientY };
      setTimeout(() => this.finishLift(d), 32);
    };
    document.addEventListener('touchend', this.onTouchGone, true);
    document.addEventListener('touchcancel', this.onTouchGone, true);
    // (12.13) the watchdog: once nothing is on the glass (the last touch off, or the mouse's button up), a drag, a press or
    // two fingers still held 300 ms later — the same ones, not a new touch since — are let go without marking anything (the
    // 32 ms above has had its turn), and counted (stuckCount: how often the reader would have seemed frozen)
    this.onAllUp = (e) => {
      if (this.earlierContact(e)) return;
      if (e.type === 'pointerup' ? (e.pointerType === 'mouse' ? e.buttons : this.nTouch) : e.touches && e.touches.length) return;
      const active = this.drag || this.press;
      if (active && (e.type === 'pointerup' ? e.pointerId !== active.pid : otherContact(active,e))) return;
      const was = { drag: this.drag, press: this.press, two: this.two };
      if (!was.drag && !was.press && !was.two) return;
      setTimeout(() => {
        if (this.dead) return;
        const drag = was.drag && this.drag === was.drag, press = was.press && this.press === was.press, two = was.two && this.two === was.two;
        if (!drag && !press && !two) return;
        stuck++;
        if (two) this.twoEnd({ touches: [] });
        if (drag || press) this.interruptDrag();
      }, 300);
    };
    this.onTouchCount = (e) => {
      if (this.earlierContact(e)) return;
      this.nTouch = e.touches ? e.touches.length : 0;
      // A sole new contact on the other paper can also confirm a missed lift.
      // Require a previously identified touch, loss of capture and no palm or second finger.
      // A pending long press already owns the lens before a drag starts.
      const d = this.drag || this.press;
      if (e.type !== 'touchstart' || this.nTouch !== 1 || e.changedTouches?.length !== 1 ||
          d?.touchId == null || !this.peer?.root?.contains(e.target) || s.hasPointerCapture?.(d.pid) !== false) return;
      const t = e.changedTouches[0];
      if (t.identifier !== e.touches[0].identifier || t.touchType !== e.touches[0].touchType ||
          t.touchType !== (d.pointerType === 'pen' ? 'direct' : 'stylus')) return;
      this.tapStart = this.lastTap = null;
      if (this.drag && (d.lifted || d.pointerType === 'pen')) this.finishLift(d);
      else this.interruptDrag();
    };
    for (const t of ['touchstart', 'touchend', 'touchcancel']) document.addEventListener(t, this.onTouchCount, true);
    for (const t of ['touchend', 'touchcancel', 'pointerup']) document.addEventListener(t, this.onAllUp, true);
    this.onDocDown = (e) => {
      // The reference pane has no editing handlers. A new primary contact
      // of the same kind there can be the first evidence of a missed lift.
      const active = this.drag || this.press;
      if (active && e.isPrimary && e.button === 0 && e.pointerType === active.pointerType &&
          (e.pointerType === 'touch' || e.pointerType === 'pen') && this.peer?.root?.contains(e.target) &&
          !(active.started > 0 && e.timeStamp > 0 && e.timeStamp < active.started) &&
          s.hasPointerCapture?.(active.pid) === false) {
        this.tapStart = this.lastTap = null;
        if (this.drag && (active.lifted || active.pointerType === 'pen')) this.finishLift(active);
        else this.interruptDrag();
      }
      if (!this.drag && !e.target.closest('.rd-pop, .rd-note, .rd-tools')) this.$('.rd-erase').hidden = true;
    };
    document.addEventListener('pointerdown', this.onDocDown, true);
  }

  // caret position under a point: by the page's own letters, the line nearest the point first (the middle of each line, so a
  // point between two lines goes to the nearer, and a tall box of one line does not reach into the next), then the letter.
  // o.line: y is the middle of the line a finger is held on (stay()): a letter of that line, however far past its end the
  // finger has gone (a paragraph's short last line is taken to its end, not traded for the full line above it);
  // o.near: no farther than this many of its line's heights from a letter (a press on the margin chooses nothing)
  caretAt(x, y, o = {}) {
    const pgEl = document.elementsFromPoint(x, y).map((e) => e.closest && e.closest('.pg')).find(Boolean);
    const p = pgEl ? this.pages[Number(pgEl.dataset.n)] : null;
    // The other pane may contain a different page with the very same
    // index. A captured pointer can cross the divider before the lift.
    if (!p || p.el !== pgEl || !p.tl) return null;
    let best = null, bd = Infinity;
    // Cache only for this drag and text layer. Scroll translates the layer without
    // changing its local boxes. Zoom, a new layer or a new page requires fresh boxes.
    const box = p.tl.getBoundingClientRect();
    let hit = this.drag?.hit || o.capture?.hit;
    if (!hit || hit.layer !== p.tl || hit.width !== box.width || hit.height !== box.height) {
      hit = { layer: p.tl, width: box.width, height: box.height, groups: [], midpoints: new WeakMap() };
      for (const sp of p.tl.querySelectorAll('span')) {
        if (!sp.firstChild || sp.firstChild.nodeType !== 3 || !sp.textContent.trim()) continue;
        const r = sp.getBoundingClientRect();
        if (!r.width) continue;
        // Keep text-layer order, including equal-distance ties in columns.
        // Bounds cover the exact vertical tolerance used in the score below.
        let group = hit.groups[hit.groups.length-1];
        if (!group || group.items.length===24) {
          group={items:[], top:Infinity,bottom:-Infinity,left:Infinity,right:-Infinity};
          hit.groups.push(group);
        }
        const mid=(r.top+r.bottom)/2, pad=Math.max(4,r.height)*0.35;
        group.items.push({sp,r,mid,pad});
        group.top=Math.min(group.top,mid-pad);
        group.bottom=Math.max(group.bottom,mid+pad);
        group.left=Math.min(group.left,r.left);
        group.right=Math.max(group.right,r.right);
      }
      hit.left = box.left; hit.top = box.top;
      if (this.drag) this.drag.hit = hit;
      else if (o.capture) o.capture.hit = hit;
    }
    const shiftX = box.left - hit.left, shiftY = box.top - hit.top;
    x -= shiftX; y -= shiftY;
    // o.like: a caret of the other end — only the letters of its kind, a footnote's or not (12.13)
    const lp = o.like && o.like.node.isConnected && o.like.node.parentElement.closest('.pg'), lq = lp && this.pages[Number(lp.dataset.n)];
    const notes = lq && lq.tl ? this.noteSpans(p) : null, note = notes && this.noteSpans(lq).has(o.like.node.parentNode);
    for (const group of hit.groups) {
      const dy0 = Math.max(0,group.top-y,y-group.bottom);
      const dx0 = Math.max(0,group.left-x,x-group.right);
      // Underestimate by an epsilon so rounding cannot change a tie.
      if (dy0*4 + dx0 > bd + 1e-6 || (o.line && dy0>1e-6 && bd<1e6)) continue;
      for (const { sp, r, mid, pad } of group.items) {
        if (notes && notes.has(sp) !== note) continue;
        const dy = Math.max(0, Math.abs(y - mid) - pad);
        const dx = x < r.left ? r.left - x : x > r.right ? x - r.right : 0;
        const d = o.line && dy > 0 ? 1e6 + dy * 4 + dx : dy * 4 + dx;
        if (d < bd) { bd = d; best = { sp, r }; }
      }
      if (!bd) break;
    }
    if (o.line && bd < 1e6) bd = 0; else if (bd >= 1e6) bd -= 1e6;
    if (!best || bd > (o.near != null ? o.near * Math.max(4, best.r.height) : 160)) return null;
    const t = best.sp.firstChild;
    if (x <= best.r.left) return { node: t, offset: 0 };
    if (x >= best.r.right) return { node: t, offset: t.length };
    // Store character midpoints in the same coordinate system as the saved
    // span boxes. A repeated sample on the same letter needs no Range layout.
    let mids = hit.midpoints.get(t);
    if (!mids) { mids = []; hit.midpoints.set(t, mids); }
    let lo = 0, hi = t.length, rg;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (mids[mid] === undefined) {
        rg ||= document.createRange();
        rg.setStart(t, mid); rg.setEnd(t, mid + 1);
        const b = rg.getBoundingClientRect();
        mids[mid] = (b.left + b.right) / 2 - shiftX;
      }
      if (mids[mid] < x) lo = mid + 1; else hi = mid;
    }
    return { node: t, offset: lo };
  }
  rangeBetween(a, b) {
    const r = document.createRange();
    const pos = a.node.compareDocumentPosition(b.node);
    const before = a.node === b.node ? a.offset <= b.offset : !!(pos & Node.DOCUMENT_POSITION_FOLLOWING);
    const [s, e] = before ? [a, b] : [b, a];
    r.setStart(s.node, s.offset); r.setEnd(e.node, e.offset);
    return r;
  }

  // where a touch, a click or the Pencil goes: a handle of what is chosen, the Pencil marking, the mouse choosing, or a finger
  // that scrolls — unless it rests (a long press), which chooses the word under it
  // A Pencil can reuse its pointer ID immediately. An earlier touchend,
  // hover or capture loss must not commit or cancel the new stroke.
  earlierContact(e) {
    const a = this.drag || this.press;
    if (!a || (e.pointerId != null && a.pid !== e.pointerId)) return false;
    if (a.started > 0 && e.timeStamp > 0 && e.timeStamp < a.started) return true;
    return !!(e.type !== 'pointerdown' && e.pointerType && a.pointerType && e.pointerType !== a.pointerType);
  }
  down(e) {
    if (this.earlierContact(e)) return;
    clearTimeout(this.hitTimer);
    this.cancelFoot();
    if (e.target.closest && e.target.closest('.rd-end')) return;
    if (e.button && e.button !== 0) return;
    const prior = this.drag;
    // A primary finger alone cannot distinguish a palm from a missed
    // pen lift. Require capture that we actually held and have since lost.
    if (prior?.lifted || (prior?.pointerType === 'pen' && prior.hadCapture &&
        e.pointerType === 'touch' && e.isPrimary && !this.scroller.hasPointerCapture(prior.pid))) {
      this.tapStart = null;
      this.finishLift(prior);
    }
    if (this.drag?.pointerType === 'pen') {
      if (e.pointerType !== 'pen') {
        if (e.isPrimary && e.pointerType === 'touch' && (this.drag.touchId != null || this.drag.capturedStylus)) {
          this.drag.nextFinger = { pointerType:'touch', isPrimary:true, pointerId:e.pointerId, timeStamp:e.timeStamp, at:Date.now(),
            target:e.target, clientX:e.clientX, clientY:e.clientY, preventDefault() {} };
        }
        return;
      }
      if (e.isPrimary) {
        // A new primary stroke confirms the previous one ended, even if the
        // browser reused its pointer ID. Never join their two text ranges.
        this.tapStart = null;
        this.finishLift(this.drag);
      }
    }
    if (this.two && (e.pointerType === 'touch' || e.pointerType === 'pen') && e.isPrimary) this.twoEnd({ touches: [] });   // (no finger left down: its end went unheard)
    if (this.two || !e.isPrimary) return;
    // A fresh primary contact supersedes a missed lift. Never re-use a
    // previous selection's lens, page metrics or queued animation frame.
    if (this.drag || this.press || this.lp?.on) this.interruptDrag();
    if (e.pointerType !== 'mouse') this.stopBackground();
    // Only the next accepted contact may complete a double tap. A cancelled
    // hold, a pinch or a new stroke must not pass that tap on to a third one.
    this.tapStart = { x: e.clientX, y: e.clientY, t: Date.now(), id: e.pointerId, previous:this.lastTap };
    this.lastTap = null;
    const capture = () => { try { this.scroller.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ } };
    const hd = e.target.closest && e.target.closest('.sel-h');
    if (hd && this.sel) {
      const hr = hd.getBoundingClientRect(), lh = parseFloat(hd.style.getPropertyValue('--lh')) || 16;
      const px = hr.left + hr.width / 2, py = hd.dataset.h === 'a' ? hr.bottom - lh / 2 : hr.top + lh / 2;   // the middle of its line
      this.drag = { mode: 'handle', end: hd.dataset.h, moved: false, started: e.timeStamp, pid: e.pointerId, x: e.clientX, y: e.clientY, ox: px - e.clientX, oy: py - e.clientY, pointerType: e.pointerType };
      capture(); this.watchContact(); e.preventDefault(); this.hidePop();
      if (e.pointerType !== 'mouse') this.loupeFollow(e.clientX, e.clientY);   // the finger is on the handle: its end shows above
      return;
    }
    if (e.pointerType === 'pen') {
      const kind = this.lastMark, initial = {};
      this.clearSel();
      // (12.13) its first point only near a letter (o.near, as a long press): down on the margin, the stroke starts where it
      // reaches the letters, not on a line far off
      this.drag = { mode: 'mark', kind, color: kind === 'ul' ? this.ulColor : this.hlColor, start: this.caretAt(e.clientX, e.clientY, { near: NEAR, capture: initial }), hit: initial.hit, cur: null, moved: false, started: e.timeStamp, pid: e.pointerId, x: e.clientX, y: e.clientY, pointerType: 'pen' };
      capture(); this.watchContact(); e.preventDefault(); this.hidePop();
      return;
    }
    const onText = !!(e.target.closest && e.target.closest('.textLayer'));
    if (e.pointerType === 'mouse') {
      if (!onText) return;
      const initial = {};
      this.drag = { mode: 'sel', start: this.caretAt(e.clientX, e.clientY, { capture: initial }), hit: initial.hit, cur: null, moved: false, started: e.timeStamp, pid: e.pointerId, x: e.clientX, y: e.clientY, pointerType: 'mouse' };
      capture(); e.preventDefault();
      return;
    }
    if (!onText) return;
    this.endPress();
    this.press = { x: e.clientX, y: e.clientY, cx: e.clientX, cy: e.clientY, started: e.timeStamp, pid: e.pointerId, pointerType: 'touch' };   // (cx, cy: where it rests now)
    const hold=this.press;
    this.pressT = setTimeout(() => {
      if (this.dead || this.press!==hold) return;
      try { this.longPress(); } catch { this.abortSelection(); }
    }, 420);
    // the loupe a moment into the press, close to the long press itself: not for a tap (a slow one on a mark or a cited
    // case included), nor for a scroll (which ends the press before), nor for a finger resting on the margin, away from
    // any letter (which chooses nothing either)
    this.loupeT = setTimeout(() => {
      if (this.dead || this.press!==hold || this.drag || this.two) return;
      try {
        if (this.caretAt(hold.cx,hold.cy,{near:NEAR,capture:hold})) this.loupeFollow(hold.cx,hold.cy);
      } catch { this.abortSelection(); }
    }, 300);
  }
  // (12.13) a Pencil or a finger come down: the small pictures and the sharper details being made in the background stop
  // at once — a drawing of ~100 ms held up the first stroke's first moves — and are made again once the pages rest (rest)
  stopBackground() {
    // Only one background task runs per pane. Do not scan every page on
    // every Pencil contact. A gesture in either pane gets priority.
    for (const side of [this,this.peer]) {
      if (!side?.resting) continue;
      side.bgCut = true;
      const p = side.bgPage;
      if (p) side.stopPreview(p);
      try { p?.dtask?.cancel(); } catch {}
    }
  }
  endPress() { clearTimeout(this.pressT); clearTimeout(this.loupeT); if (this.press && !this.drag) this.loupeOff(); this.press = null; this.resumeFit(); }
  longPress() {
    const lp = this.press; this.press = null; this.resumeFit();
    if (!lp || this.two || this.drag) { if (!this.drag) this.loupeOff(); return; }
    // the word under the finger where it rests now (it may have crept a little since it came down): the one the loupe shows
    const c = this.caretAt(lp.cx, lp.cy, { near: NEAR, capture: lp }); if (!c) { this.loupeOff(); return; }   // (not a stray word far off)
    const w = this.wordAt(c);
    this.sel = { a: w.a, b: w.b, word: w, loose: true };
    if (!this.drawSel()) { this.clearSel(); this.loupeOff(); return; }
    this.hidePop();
    this.drag = { mode: 'touchsel', moved: false, started: lp.started, pid: lp.pid, touchId: lp.touchId, hit: lp.hit, x: lp.cx, y: lp.cy, pointerType: 'touch', lend: 'b' };
    try { this.scroller.setPointerCapture(lp.pid); } catch (err) { /* ignore */ }
    this.watchContact();
    if (navigator.vibrate) navigator.vibrate(8);
    this.loupeFollow(lp.cx, lp.cy);
  }
  deferCaptureLoss(contact) {
    setTimeout(() => {
      if (this.dead || (this.drag || this.press) !== contact || this.scroller.hasPointerCapture?.(contact.pid)) return;
      this.tapStart = null;
      if (this.drag) this.finishLift(contact); else this.endPress();
    }, 0);
  }
  // A lost release must not scroll through the rest of a paper or pin
  // the magnifier to it. A stationary finger is also legitimate: pause
  // only the visual feedback, never commit or discard the selected range
  // on a timer. Real movement restarts it; synthetic scrolling does not.
  watchContact() {
    const d = this.drag;
    if (!d || d.pointerType==='mouse') return;
    if (d.hadCapture == null) d.hadCapture = this.scroller.hasPointerCapture?.(d.pid) === true;
    d.inputAt = performance.now();
    if (d.quietTimer != null) return;
    const pause = () => {
      d.quietTimer = null;
      if (this.drag!==d || d.lifted || this.dead) return;
      const remaining = 3000 - (performance.now()-d.inputAt);
      if (remaining>0) { d.quietTimer=setTimeout(pause,Math.ceil(remaining)); return; }
      if (this.asRaf != null) cancelAnimationFrame(this.asRaf);
      this.asRaf=null; d.asT=0;
      this.loupeOff();
    };
    d.quietTimer=setTimeout(pause,3000);
  }
  // Selection depends on the two endpoints. Resolve the first move immediately,
  // then use the latest sample per frame. Never defer press / scroll detection.
  // A PDF page may have replaced the text nodes used by a Range. A
  // broken preview has no reliable endpoint and must not be committed.
  abortSelection() {
    const mark=this.drag?.mode==='mark';
    this.tapStart=null;
    this.endPress(); this.cancelDrag(); this.clearSel();
    if (mark) this.o?.toast?.('페이지가 바뀌어 마지막 표시를 취소했습니다. 다시 그어 주세요.',4000);
  }
  queueMove(e) {
    if (this.earlierContact(e)) return;
    const d = this.drag;
    if (d?.lifted) return;
    if (d?.pid===e.pointerId) this.watchContact();
    // Hover after a dropped release is not part of the marked range.
    if (d && d.pid === e.pointerId && d.pointerType === e.pointerType && e.buttons === 0 &&
        (e.pointerType === 'mouse' || (e.pointerType === 'pen' && e.pressure === 0))) {
      this.tapStart = null;
      this.finishLift(d);
      return;
    }
    if (!d || d.pid !== e.pointerId || !d.moved || ((d.mode === 'mark' || d.mode === 'sel') && !d.start)) {
      try { return this.move(e); } catch { this.abortSelection(); return; }
    }
    e.preventDefault();
    d.pending = { pointerId: d.pid, clientX: e.clientX, clientY: e.clientY, preventDefault() {} };
    if (d.frame == null) d.frame = requestAnimationFrame(() => {
      d.frame = null;
      if (this.drag === d && !this.dead) {
        try { this.flushMove(d); } catch { this.abortSelection(); }
      }
    });
  }
  flushMove(d) {
    if (!d.pending) return;
    const point = d.pending;
    d.pending = null;
    this.move(point);
  }
  move(e) {
    const q = this.press;
    if (q && e.pointerId === q.pid) {
      if (Math.hypot(e.clientX - q.x, e.clientY - q.y) > 8) this.endPress();   // a scroll
      else { q.cx = e.clientX; q.cy = e.clientY; if (this.lp && this.lp.on) this.loupeFollow(q.cx, q.cy); }
    }
    const d = this.drag; if (!d || e.pointerId !== d.pid) return;
    const lens = d.pointerType !== 'mouse' && (d.mode === 'touchsel' || d.mode === 'handle');   // (the loupe goes with the finger)
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 4) { if (lens) this.loupeFollow(e.clientX, e.clientY); return; }
    d.moved = true;
    e.preventDefault();
    d.lastX = e.clientX; d.lastY = e.clientY;
    const ty = e.clientY + (d.mode === 'handle' ? d.oy : 0), hy = lens ? this.stay(ty, d.mode === 'handle' ? d.end : d.lend) : ty;
    // (12.13) the Pencil, a finger and (12.13, later) the mouse too: an end only in letters of the other end's kind, the
    // body's or a footnote's — slipping off the last line onto a note keeps to the line. (A Pencil's stroke not yet begun,
    // down on the margin: it begins only near a letter, as in down())
    const like = d.mode === 'mark' || d.mode === 'sel' ? d.start : !this.sel ? null : d.mode === 'touchsel' ? this.sel.word && this.sel.word.a : d.mode === 'handle' ? this.sel[d.end === 'a' ? 'b' : 'a'] : null;
    const c = this.caretAt(e.clientX + (d.mode === 'handle' ? d.ox : 0), hy, { line: hy !== ty, like, near: d.mode === 'mark' && !d.start ? NEAR : null });
    // Keep the magnifier and edge scrolling live even between character boundaries.
    if ((lens || d.mode === 'sel') && c && this.sel && d.lastCaret && d.lastCaret.node === c.node && d.lastCaret.offset === c.offset) {
      if (lens) this.loupeFollow(e.clientX, e.clientY);
      this.autoScroll();
      return;
    }
    if (lens || d.mode === 'sel') d.lastCaret = c;
    if (d.mode === 'mark') {
      if (!d.start) { d.start = c; return; }
      if (c) d.cur = c;
      this.preview();
    } else if (d.mode === 'sel') {
      if (!d.start) { d.start = c; return; }
      if (c) { this.sel = { a: d.start, b: c, loose: true }; this.drawSel(); }   // (loose: the mouse's too — a drag into a footnote marked ~31 lines, 12.13)
    } else if (d.mode === 'touchsel' && c && this.sel) {
      // from the word first chosen to wherever the finger goes, before it or after it
      const w = this.sel.word;
      if (this.before(c, w.a)) { this.sel.a = c; this.sel.b = w.b; d.lend = 'a'; } else { this.sel.a = w.a; this.sel.b = this.before(c, w.b) ? w.b : c; d.lend = 'b'; }
      this.drawSel();
    } else if (d.mode === 'handle' && c && this.sel) {
      this.sel[d.end] = c; this.sel.loose = true;
      if (this.before(this.sel.b, this.sel.a)) { const t = this.sel.a; this.sel.a = this.sel.b; this.sel.b = t; d.end = d.end === 'a' ? 'b' : 'a'; }
      this.drawSel();
    }
    if (lens) this.loupeFollow(e.clientX, e.clientY);
    this.autoScroll();
  }
  // A finger dragging along a line drifts up and down, and on a phone the next line is a few pixels away: the end being
  // moved stays on its line until the finger is well past the middle between the two lines (into the next one's letters),
  // so it does not flick to the line above or below at the slightest slip, nor when the finger runs on past the end of a
  // short line (caretAt's o.line). y: where the end is looked for; the line's middle is returned while it holds.
  stay(y, end) {
    const e = this.sel && this.sel.ends && end ? this.sel.ends[end] : null, p = e && this.pages[e.p];
    if (!p) return y;
    const r = p.el.getBoundingClientRect(), h = e.h * r.height, mid = r.top + e.y * r.height + h / 2;
    return Math.abs(y - mid) < h * 1.25 ? mid : y;
  }
  preview() {
    const d = this.drag; if (!d || !d.start || !d.cur) return;
    if (d.range && d.lastNode === d.cur.node && d.lastOffset === d.cur.offset) return;
    let range; try { range = this.rangeBetween(d.start, d.cur); } catch (e) { return; }
    // (how far the Pencil went up or down from its first line, for rangeParts' band)
    const sb = d.start.node.parentNode.getBoundingClientRect();
    range.loose = true; range.travel = Math.abs((d.lastY != null ? d.lastY : d.y) - (sb.top + sb.bottom) / 2);
    const marks = this.marksFromRange(range, d.kind, d.color, false);
    const nodes = this.previewNodes || (this.previewNodes = []);
    let count = 0;
    d.lastNode = d.cur.node; d.lastOffset = d.cur.offset;
    for (const m of marks) {
      const layer = this.overlay(this.pages[m.p], 'pg-marks');
      for (const r of m.rects) {
        const x = nodes[count] || (nodes[count] = el('i', 'mk pre ' + d.kind));
        count++;
        const prev = x._preview;
        if (x.parentNode === layer && prev && prev.every((v,i)=>v===r[i])) continue;
        x._preview = r.slice();
        x.style.left = (r[0] * 100) + '%'; x.style.top = (r[1] * 100) + '%'; x.style.width = (r[2] * 100) + '%'; x.style.height = (r[3] * 100) + '%';
        x.style.setProperty('--c', d.color);
        if (x.parentNode !== layer) layer.appendChild(x);
      }
    }
    while (nodes.length > count) nodes.pop().remove();
    d.range = range;
  }
  clearPreview() { if (this.previewNodes) { for (const x of this.previewNodes) x.remove(); this.previewNodes.length = 0; } }
  autoScroll() {
    const d = this.drag;
    if (!d || this.asRaf != null) return;
    let tick = performance.now(), carry = 0;
    const step = () => {
      const time = performance.now(), dt = Math.max(0,Math.min(1000/30,time-tick));
      tick = time;
      // A cancelled callback may already be in the browser's frame batch.
      // It cannot own the scroll loop or coordinates of a subsequent drag.
      if (this.drag !== d || this.asRaf == null) return;
      if (this.dead || !d.moved || d.lifted) { this.asRaf = null; return; }
      // A finger choosing down to the last lines on the screen comes to rest near its edge to see where to stop: the
      // screen is carried on only once it has stayed there a while (0.45 s), slowly at first (a line or two), faster the
      // longer and the nearer the edge it stays, never racing (it chose the whole rest of a page before); the Pencil
      // likewise. The mouse goes on at once, as ever, but no faster than about 840 px a second.
      const touch = d.pointerType !== 'mouse', r = this.scroller.getBoundingClientRect(), edge = touch ? 40 : 56;
      if (this.peer && (d.lastX < r.left || d.lastX >= r.right || d.lastY < r.top || d.lastY >= r.bottom)) {
        d.asT = 0; this.asRaf = null; return;
      }
      const depth = d.lastY < r.top + edge ? -(r.top + edge - d.lastY) : d.lastY > r.bottom - edge ? d.lastY - (r.bottom - edge) : 0;
      let v = 0;
      if (!depth) d.asT = 0;
      else if (!touch) v = Math.max(-14, Math.min(14, depth / 3));
      else {
        if (!d.asT || Math.sign(depth)!==d.edgeDirection) {
          d.asT = time; d.edgeDirection = Math.sign(depth); carry = 0;
        }
        const held = time - d.asT - 450;
        if (held > 0) v = Math.sign(depth) * Math.max(1, Math.min(1, Math.abs(depth) / edge) * Math.min(1, held / 1200) * 9);
        else { this.asRaf = requestAnimationFrame(step); return; }   // (waiting: keep watching)
      }
      if (v) {
        // Speeds above are for 60 Hz. Retain sub-pixel remainders on
        // integer scroll positions. Do not jump after a suspended frame.
        const delta = v * dt * .06 + carry;
        const pixels = Math.trunc(delta);
        carry = delta - pixels;
        if (!pixels) { this.asRaf=requestAnimationFrame(step); return; }
        const before = this.scroller.scrollTop;
        this.scroller.scrollTop += pixels;
        // At either end, stop scheduling hit tests until the pointer moves again.
        if (this.scroller.scrollTop === before) { this.asRaf = null; return; }
        try {
          if (d.mode === 'mark') {
            const c = this.caretAt(d.lastX, d.lastY, { like: d.start });
            if (c) { d.cur = c; this.preview(); }
          } else this.move({ pointerId: d.pid, clientX: d.lastX, clientY: d.lastY, preventDefault() {} });
        } catch { this.abortSelection(); return; }
        this.asRaf = requestAnimationFrame(step);
      }
      else this.asRaf = null;
    };
    this.asRaf = requestAnimationFrame(step);
  }
  up(e) {
    if (this.earlierContact(e)) return;
    const active=this.drag;
    if (!active || active.pid!==e.pointerId) return this.completeInput(e);
    try { return this.completeInput(e); }
    catch {
      // A page can be replaced during a real or recovered release.
      if (this.drag===active) this.cancelDrag();
      this.loupeOff();
      this.clearPreview();
      this.o?.toast?.('마지막 표시를 저장했는지 확인해 주세요.',6000);
    }
  }
  completeInput(e) {
    if (this.press && e.pointerId === this.press.pid) this.endPress();
    const d = this.drag;
    const ts = this.tapStart;
    const isTap = ts && e.pointerId === ts.id && Math.hypot(e.clientX - ts.x, e.clientY - ts.y) < 6 && Date.now() - ts.t < 600;
    if (d && e.pointerId === d.pid) {
      try {
        // The final sample may only be present on pointerup. Synthetic
        // releases (lost capture, touch recovery) must keep the queued one.
        if (e.type === 'pointerup' && Number.isFinite(e.clientX) && Number.isFinite(e.clientY)) {
          const point = d.pending || { clientX:d.lastX ?? d.x, clientY:d.lastY ?? d.y };
          if (point.clientX !== e.clientX || point.clientY !== e.clientY) {
            this.flushMove(d);
            this.move(e);
          }
        }
        this.flushMove(d);
      } finally {
        this.stopDragFrames();
        this.drag = this.tapStart = null; this.resumeFit();
        this.loupeOff();
        try { this.scroller.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      }
      if (d.mode === 'mark') {
        if (d.moved && d.range) {
          let list;
          try { list = this.marksFromRange(d.range, d.kind, d.color); }
          finally { this.clearPreview(); }
          this.addMarks(list);
          return;
        }
        this.clearPreview();
      } else if (d.mode === 'touchsel' || d.mode === 'handle' || (d.mode === 'sel' && d.moved && this.sel)) {
        if (this.sel && this.drawSel()) this.selPop(); else this.clearSel();
        return;
      }
    }
    if (ts?.id === e.pointerId) this.tapStart = null;
    if (isTap && !this.two) this.tap(e.clientX, e.clientY, e.pointerType, ts.previous);
  }
  stopDragFrames() {
    if (this.drag?.quietTimer!=null) {
      clearTimeout(this.drag.quietTimer);
      this.drag.quietTimer=null;
    }
    if (this.asRaf != null) cancelAnimationFrame(this.asRaf);
    this.asRaf = null;
    if (this.drag && this.drag.frame != null) cancelAnimationFrame(this.drag.frame);
  }
  cancelDrag() {
    const d = this.drag;
    this.stopDragFrames();
    this.drag = null; this.resumeFit();
    this.loupeOff();
    this.clearPreview();
    if (d) { try { this.scroller.releasePointerCapture(d.pid); } catch {} }
  }

  // Compare a saved passage in one tap without disturbing the primary paper.
  // Keep an explicit last mark index for multiple highlights on the same line
  // or near the end of a PDF, where distinct marks may share the scroll limit.
  wireReferenceMarks() {
    const box=this.$('.cmp-marknav');
    if (!box) return;
    this.refMarkList=this.listMarks().filter(m=>Number.isInteger(m.p) && m.p>=0 && m.p<this.N &&
      m.rects?.[0]?.length===4 && Number.isFinite(m.rects[0][1]) && m.rects[0][1]>=0 && m.rects[0][1]<=1).sort(readOrder);
    if (!this.refMarkList.length) return;
    box.onclick=e=>{
      const step=e.target.closest('[data-markstep]')?.dataset.markstep;
      if (step==='prev'||step==='next') this.refMarkGo(step);
      if (step==='quote') {
        const mark=this.refMarkList[this.refMarkTargets().i];
        if (typeof mark?.text==='string' && mark.text.trim()) this.referenceMark(mark);
      }
    };
  }
  refMarkTargets() {
    const ms=this.refMarkList||[], a=this.refMarkAnchor;
    if (a && a.scale===this.scale && Math.abs(this.scroller.scrollTop-a.top)<=2 && ms[a.i]) {
      const m=ms[a.i], p=this.pages[m.p], s=this.scroller;
      // A sideways pan can leave the same reading line but hide the
      // selected passage. Offer a way back without quoting a hidden mark.
      if (p?.cw && s.clientWidth>0 && s.scrollWidth>s.clientWidth) {
        const edge=this.inner ? p.ml : (s.scrollWidth-p.cw)/2;
        const x0=s.scrollLeft, x1=x0+s.clientWidth;
        if (!m.rects.some(([x,y,w,h])=>edge+x*p.cw<x1 && edge+(x+w)*p.cw>x0 &&
            p.top+(y+h)*p.ch>s.scrollTop && p.top+y*p.ch<s.scrollTop+s.clientHeight)) {
          const i=edge+m.rects[0][0]*p.cw>=x1 ? a.i : a.i+1;
          return {i:-1,prev:i-1,next:i};
        }
      }
      return {i:a.i,prev:a.i-1,next:a.i+1};
    }
    this.refMarkAnchor=null;
    const {page,f}=this.readingAt();
    const atTop=this.scroller.scrollTop<=1;
    const after=m=>m.p>page || (m.p===page && (atTop || m.rects[0][1]>f+.002));
    const before=m=>m.p<page || (m.p===page && !atTop && m.rects[0][1]<f-.002);
    // Marks are sorted by page, not strictly by y for words on the same line.
    // Skip every other page by binary search, then inspect only this page.
    let lo=0, hi=ms.length;
    while (lo<hi) { const mid=(lo+hi)>>>1; if (ms[mid].p<page) lo=mid+1; else hi=mid; }
    let prev=lo-1, next=-1, end=lo;
    for (;end<ms.length && ms[end].p===page;end++) {
      if (before(ms[end])) prev=end;
      if (next<0 && after(ms[end])) next=end;
    }
    if (next<0 && end<ms.length) next=end;
    return {i:-1,prev,next};
  }
  refMarkPaint() {
    const box=this.$('.cmp-marknav'), ms=this.refMarkList;
    if (!box || !ms?.length || !this.pages.length || !this.scale) return;
    const t=this.refMarkTargets(), prev=box.querySelector('[data-markstep="prev"]'), next=box.querySelector('[data-markstep="next"]');
    box.hidden=false;
    prev.disabled=t.prev<0;
    next.disabled=t.next<0 || t.next>=ms.length;
    const count=box.querySelector('[data-markstep="quote"]');
    count.disabled=!(t.i>=0 && typeof ms[t.i]?.text==='string' && ms[t.i].text.trim());
    const value=t.i<0 ? '표시 '+ms.length : '인용 '+(t.i+1)+'/'+ms.length;
    if (count.textContent!==value) count.textContent=value;
  }
  refMarkGo(step) {
    if (this.dead || !this.scale || !this.pages.length) return;
    const i=this.refMarkTargets()[step], m=this.refMarkList?.[i];
    if (!m) return;
    this.cancelFoot(); this.noteTouch=null;
    this.hideNote(true);
    this.leave(); if (this.ret) this.ret.foot=true;
    this.scrollToPage(m.p,m.rects[0][1],false,m.rects[0]);
    this.refMarkAnchor={i,top:this.scroller.scrollTop,scale:this.scale};
    this.update(); this.flash(m.id);
  }

  // A read-only comparison never installs editing or document selection handlers.
  wireReferenceNotes() {
    const s=this.scroller;
    const ret=this.$('.rd-ret');
    if (ret) ret.onclick=e=>{
      const action=e.target.closest('[data-ret]')?.dataset.ret;
      if (action==='go') this.goBack();
      else if (action==='x') this.dropRet();
    };
    const reset=()=>{this.noteTouch=null;this.cancelFoot();};
    s.addEventListener('pointercancel',reset);
    s.addEventListener('pointerdown',e=>{
      reset();
      if (!e.isPrimary || e.button!==0 || this.two || e.pointerType==='pen') return;
      this.noteTouch={id:e.pointerId,x:e.clientX,y:e.clientY,t:Date.now()};
    });
    s.addEventListener('scroll',reset,{passive:true});
    s.addEventListener('pointerup',e=>{
      const t=this.noteTouch;this.noteTouch=null;
      if (!t || this.two || this.dead || t.id!==e.pointerId || Date.now()-t.t>500 ||
          Math.hypot(e.clientX-t.x,e.clientY-t.y)>8) return;
      if (this.noteView) {this.hideNote(true);return;}
      const node=e.target.closest?.('.pg');
      const p=node && this.pages[Number(node.dataset.n)];
      if (!p || !this.scale) return;
      const r=node.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const fx=(e.clientX-r.left)/r.width, fy=(e.clientY-r.top)/r.height;
      if (fx<0 || fx>1 || fy<0 || fy>1) return;
      this.referenceFoot(p,fx,fy,e.clientX,e.clientY,e.pointerType);
    });
  }
  // Pair only the exact passages the reader still has open, in either order.
  quoteAnchor(mark) {
    return {mark, page:mark.p, text:mark.text, scale:this.scale,
      left:this.scroller?.scrollLeft, top:this.scroller?.scrollTop};
  }
  quoteLive(a, checkPosition=true) {
    const m=a?.mark;
    if (!m || this.dead || m.del || m.p!==a.page || !Number.isInteger(m.p) || !this.pages[m.p] ||
        typeof m.text!=='string' || !m.text.trim() || m.text!==a.text || !this.allMarks.includes(m)) return false;
    return !checkPosition || (!this.drag && !this.press && !this.two && this.scale===a.scale &&
      Math.abs((this.scroller?.scrollLeft??0)-(a.left??0))<=2 &&
      Math.abs((this.scroller?.scrollTop??0)-(a.top??0))<=2);
  }
  // A stored mark in the comparison is evidence to read and copy, never to edit.
  referenceMark(mark) {
    if (!mark || mark.del || typeof mark.text!=='string' || !mark.text.trim() ||
        !Number.isInteger(mark.p) || !this.pages[mark.p]) return false;
    this.cancelFoot();
    this.hideNote(true);
    const passage=this.passage(mark.text,mark.p);
    const where=this.citationPage(mark.p).where;
    const n=this.$('.rd-note');
    // Pair only a deliberately opened primary mark. A nearby mark, cursor
    // position or a previous comparison is never evidence of that choice.
    const main=this.peer, selected=main?.openMark;
    const own=this.quoteAnchor(mark), anchor=main?.mainQuote;
    const current=(checkPosition)=>selected && main===this.peer && main.peer===this &&
      main.markPair===this.pairKey && main.popKind==='mark' && main.openMark===selected && !main.$('.rd-pop').hidden &&
      main.mainQuote===anchor && anchor?.mark===selected && main.quoteLive(anchor,checkPosition) && this.quoteLive(own,checkPosition);
    const first=current(true) ? main.passage(selected.text,selected.p,selected.p,'서지 미확인') : null;
    const quote=p=>p.text+'\n— '+p.source;
    const pair=first ? '[본문] '+quote(first)+'\n\n[비교] '+quote(passage) : '';
    const view=this.noteView={kind:'mark',anchor:own,key:this.pairKey ||= Symbol()};
    this.noteFrom={x:this.root.clientWidth/2,y:this.root.clientHeight/2}; this.noteSide=null; this.noteTrail=[];
    n.classList.add('case','foot-view');
    n.innerHTML=`<div class="note-h"><b></b><button class="ib" data-act="x" type="button" aria-label="닫기">${ICON.close}</button></div>
      <div class="note-t"></div><button type="button" class="note-return" data-act="copy">${pair?'비교 논문만 복사':'인용 문장과 출처 복사'}</button>
      ${pair?'<button type="button" class="note-return" data-act="pair">두 근거 함께 복사</button>':''}`;
    n.querySelector('.note-h b').textContent='저장된 표시 · '+where;
    n.querySelector('.note-t').textContent=pair || passage.text+'\n\n'+passage.source;
    n.onclick=e=>{
      const act=e.target.closest('[data-act]')?.dataset.act;
      if (this.noteView!==view) return;
      if (act==='x') { this.hideNote(true); return; }
      if (act!=='copy' && !(act==='pair' && pair)) return;
      // A review of surrounding text may move a page after the preview.
      // Keep the exact preview bound, while still rejecting a changed mark.
      if (act==='pair' ? !current(false) : !this.quoteLive(own,false)) {
        this.hideNote(true);
        this.o.toast?.('표시가 바뀌었습니다. 다시 선택해 주세요.');
        return;
      }
      if (act==='copy') this.copy(quote(passage),passage.printed?'출처 포함':'출처 포함 · PDF 기준 쪽수');
      else this.copy(pair,first.printed && passage.printed?'두 근거와 출처':'두 근거와 출처 · PDF 기준 쪽수 포함');
    };
    this.notePlace();
    return true;
  }
  async referenceFoot(p,fx,fy,x,y,type) {
    if (type==='pen') return;
    // Bind the tap before PDF.js yields. Never replace it with a mark
    // created at the same location while the text layer was loading.
    const hit=()=>{
      const hits=(this.byPage?.get(p.n)||[]).filter(m=>m.rects?.some(([x,y,w,h])=>
        fx>=x && fx<=x+w && fy>=y && fy<=y+h));
      return hits.length===1 ? hits[0] : null;
    };
    const mark=this.refMarkList?.length && hit(), anchor=mark && this.quoteAnchor(mark);
    const open=()=>{
      if (!anchor || this.noteView || !this.quoteLive(anchor) || hit()!==mark) return;
      const i=this.refMarkList?.indexOf(mark) ?? -1;
      if (i<0 || !this.referenceMark(mark)) return;
      this.refMarkAnchor={i,top:this.scroller.scrollTop,scale:this.scale};
      this.refMarkPaint();
    };
    // The other pane normally has no text layer. Read only the tapped page.
    if (!p.items) {
      const token=this.footRequest={},s=this.scroller,top=s.scrollTop,left=s.scrollLeft,scale=this.scale;
      const live=()=>!this.dead && this.footRequest===token && !this.two && !document.hidden &&
        this.pages[p.n]===p && scale===this.scale && top===s.scrollTop && left===s.scrollLeft;
      // A second tap can share this read, but only the latest one may open a note.
      const pending=p.footItems ||= pageItems(this.doc,p.n,p.pdfPage);
      let r;
      try { r=await pending; } catch { /* saved marks have their own text */ }
      finally { if (p.footItems===pending) p.footItems=null; }
      if (!live()) return;
      if (r?.page) {
        p.items ||= r.page;
        p.tc ||= r.textContent;
        p.pdfPage ||= r.pdfPage;
      }
      if (!p.items) {
        if (!anchor) return;
        // Even without extracted text, a loaded page may have an internal
        // destination. Use the PDF viewport, not the display pixel size.
        let to;
        try {
          const vp=p.pdfPage?.getViewport({scale:1});
          if (vp?.width && vp.height) to=await this.linkedFoot(p,fx*vp.width,fy*vp.height,live);
        } catch { /* an unreadable link cannot displace a saved quotation */ }
        if (!live() || this.noteView) return;
        if (to) this.jumpFoot(to);
        else open();
        return;
      }
    }
    // A numeral inside a highlighted case number or article may resemble
    // a footnote. Let a real note or PDF destination win before opening it.
    if (!anchor) { this.footTap(p,fx,fy,x,y,type); return; }
    if (!this.footTap(p,fx,fy,x,y,type,open)) open();
  }
  cancelFoot() {
    this.footRequest = null;
    clearTimeout(this.footTimer);
  }
  // A deliberate tap near a numeral. A fresh contact, a pan or switching
  // apps must win even if the PDF's named destination resolves much later.
  footTap(p, fx, fy, x, y, type, onMiss) {
    if (!p?.items?.items || type === 'pen') return;
    const a = fx*p.items.W, b = fy*p.items.H;
    const pad = clamp(6 / (this.scale || 1), 2, 8);
    // PDF.js may keep the raised numeral in full-width or superscript form,
    // and a closing bracket can be its own font run. A bracket alone needs
    // a unique local note, never a speculative PDF destination.
    let bracket = false;
    const numeral = p.items.items.some(i=>{
      if (!(a>=i.x-pad && a<=i.x+i.w+pad && b>=i.y-i.h-pad && b<=i.y+pad)) return false;
      if (/^\s*[()\[\]（）［］⁽⁾]\s*$/.test(i.s)) bracket = true;
      return /[0-9０-９⁰¹²³⁴⁵⁶⁷⁸⁹]/.test(i.s);
    });
    if (!numeral && !(bracket && this.localFoot(p,a,b,pad))) return;
    const token = this.footRequest = {}, s = this.scroller;
    const top=s.scrollTop, left=s.scrollLeft, scale=this.scale;
    const live = () => this.footRequest === token && !this.dead && !document.hidden && !this.drag && !this.two && !this.sel && !this.press &&
      this.pages[p.n]===p && this.scale===scale && Math.abs(top-s.scrollTop)<3 && Math.abs(left-s.scrollLeft)<3;
    this.footTimer = setTimeout(async () => {
      if (!live()) return;
      const n = this.localFoot(p,a,b,pad);
      if (n) {
        this.hideNote(true);
        this.noteTrail=[]; this.noteFrom={x,y}; this.noteSide=null;
        const rect=Number.isFinite(n.x0) && n.x1>n.x0 ? [n.x0/p.items.W, n.y0/p.items.H, (n.x1-n.x0)/p.items.W] : null;
        this.noteShow({kind:'footnote',no:n.no,text:n.text,page:p.n,y:n.y0/p.items.H,...(rect ? {rect} : {})});
        return;
      }
      let to;
      try { to = await this.linkedFoot(p,a,b,live); }
      catch { /* unreadable link metadata must not swallow a saved mark */ }
      if (!live()) return;
      if (to) this.jumpFoot(to);
      else onMiss?.();
    },type==='touch'?340:260);
    return true;
  }
  localFoot(p,x,y,pad) {
    if (!this.A?.footnotes || !p.items) return;
    const {notes,refs} = p.footData ||= this.A.footnotes(p.items,this.stats || undefined);
    const hits = refs.filter(r=>x>=r.x-pad && x<=r.x+r.w+pad && y>=r.y-pad && y<=r.y+r.h+pad);
    if (hits.length!==1 || refs.filter(r=>r.no===hits[0].no).length!==1) return;
    const found = notes.filter(n=>n.no===hits[0].no);
    if (found.length===1 && found[0].text && Number.isFinite(found[0].y0)) return found[0];
  }
  async linkedFoot(p,x,y,live) {
    const pg = p.pdfPage;
    if (!pg?.getAnnotations) return;
    const vp=pg.getViewport({scale:1});
    const ann = await pg.getAnnotations({intent:'display'});
    if (!live()) return;
    const links = ann.filter(a=>{
      if (!a.dest || a.url || a.unsafeUrl || a.action || a.subtype!=='Link' || !Array.isArray(a.rect)) return false;
      const [l,t,r,b]=vp.convertToViewportRectangle(a.rect);
      return x>=Math.min(l,r)-1 && x<=Math.max(l,r)+1 && y>=Math.min(t,b)-1 && y<=Math.max(t,b)+1;
    });
    if (links.length!==1) return;
    let dest=links[0].dest;
    if (typeof dest==='string') dest=await this.doc.getDestination(dest);
    if (!live() || !Array.isArray(dest) || dest[0]==null) return;
    const page=Number.isInteger(dest[0]) ? dest[0] : await this.doc.getPageIndex(dest[0]);
    if (!live() || !Number.isInteger(page) || page<0 || page>=this.N) return;
    const kind=dest[1]?.name, top=kind==='XYZ'?dest[3]:kind==='FitH'||kind==='FitBH'?dest[2]:kind==='FitR'?dest[5]:null;
    if (!Number.isFinite(top)) return page===p.n ? null : {page,y:0};
    const target = await this.doc.getPage(page+1);
    const view=target.getViewport({scale:1});
    const hasX=(kind==='XYZ'||kind==='FitR') && Number.isFinite(dest[2]);
    const [vx,vy]=view.convertToViewportPoint(hasX?dest[2]:0,top);
    const f=vy/view.height, xf=vx/view.width;
    if (Number.isFinite(f)) return {page,y:clamp(f,0,1),...(hasX && xf>=0 && xf<=1 ? {rect:[xf,f,1/view.width]} : {})};
  }
  jumpFoot(to) {
    this.leave();
    if (this.ret) this.ret.foot = true;
    this.scrollToPage(to.page,to.y,false,to.rect);
    this.retFit();
  }
  tap(x, y, type, previous = this.lastTap) {
    this.cancelFoot();
    if (this.sel) { this.clearSel(); this.hidePop(); this.lastTap = null; return; }   // a tap away from what is chosen lets it go
    const pgEl = document.elementsFromPoint(x, y).map((e) => e.closest && e.closest('.pg')).find(Boolean);
    const p = pgEl && this.pages[Number(pgEl.dataset.n)];
    // Pointer capture can end a tap over the other paper, even on the same page number.
    if (pgEl && p?.el !== pgEl) { this.lastTap = null; this.hidePop(); return; }
    // two quick taps of a finger in one place: closer (or back to the fitted size) — see dblZoom
    if (type === 'touch') {
      const lt = previous, now = Date.now();
      this.lastTap = { x, y, t: now };
      if (lt && now - lt.t < 330 && Math.hypot(x - lt.x, y - lt.y) < 32) { this.lastTap = null; this.hidePop(); this.dblZoom(x, y); return; }
    }
    if (!pgEl) { this.hidePop(); return; }
    const pr = pgEl.getBoundingClientRect();
    const fx = (x - pr.left) / pr.width, fy = (y - pr.top) / pr.height;
    // the small targets first (a cited case or article), then the marks they may lie in
    const c = this.caseAt(p, fx, fy);
    if (c) { this.refPop(c, x, y); return; }
    const m = this.markAt(p, fx, fy);
    if (m) { this.markPop(m, x, y); return; }
    this.hidePop();
    this.footTap(p,fx,fy,x,y,type);
  }

  // (12.13) the fingers on the glass, not the Pencil: a palm resting while the Pencil writes is no pinch, and while the
  // Pencil marks no other touch is taken for one (it ended the stroke and scrolled the page under it)
  // A palm must not replace one of the fingers that established the
  // original distance and centre. TouchList order is not guaranteed.
  fingers(e, pair = this.two) {
    return Array.from(e.touches || []).filter(t => t.touchType !== 'stylus' &&
      (!pair?.ids || pair.ids.includes(t.identifier)) &&
      (!this.peer || !t.target?.closest || t.target.closest('.rd-scroll') === this.scroller));
  }
  twoStart(e) {
    if (this.o?.comparison && !this.scale) return;
    const f = this.fingers(e);
    if (this.two) {
      // Without reliable IDs, keep the last valid zoom rather than
      // carrying a third contact into the next two-finger distance.
      if (f.length !== 2) this.twoEnd({ touches: [] });
      return;
    }
    if (f.length !== 2 || (this.drag && (this.drag.mode === 'mark' || this.drag.pointerType === 'pen'))) return;
    clearTimeout(this.hitTimer);
    this.endPress(); this.loupeOff();
    this.tapStart = null;
    this.cancelDrag();
    const [a, b] = f;
    const two = this.two = { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), mx: (a.clientX + b.clientX) / 2, my: (a.clientY + b.clientY) / 2, top: this.scroller.scrollTop, left: this.scroller.scrollLeft, k: 1 };
    if (a.identifier != null && b.identifier != null && a.identifier !== b.identifier) two.ids = [a.identifier, b.identifier];
    // a finger's touchend goes to the element it came down on: one taken off the page meanwhile (its words laid again) tells
    // no one else, so it is told to end the two too (12.13)
    for (const t of new Set([a.target, b.target])) {
      if (!t || !t.addEventListener) continue;
      const off = (ev) => { if (this.two === two && this.fingers(ev,two).length >= 2) return; t.removeEventListener('touchend', off); t.removeEventListener('touchcancel', off); if (this.two === two && !t.isConnected) this.twoEnd(ev); };
      t.addEventListener('touchend', off); t.addEventListener('touchcancel', off);
    }
    e.preventDefault();
  }
  twoMove(e) {
    const t = this.two, f = this.fingers(e); if (!t || f.length !== 2) return;
    e.preventDefault();
    const [a, b] = f;
    const d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), mx = (a.clientX + b.clientX) / 2, my = (a.clientY + b.clientY) / 2;
    const k = d / t.d;
    if (Math.abs(k - 1) > 0.06 || t.pinching) {
      t.pinching = true; t.k = clamp(k, 0.5 / this.zoom, 4 / this.zoom);
      const r = this.scroller.getBoundingClientRect();
      // Use one page point from first contact through release. The two fingers
      // may already have scrolled before crossing the pinch threshold.
      t.dx = mx - t.mx; t.dy = my - t.my;
      const sx = this.scroller.scrollLeft, sy = this.scroller.scrollTop;
      const inset = Math.max(0, (r.width - parseFloat(this.pagesEl.style.width || 0)) / 2);
      this.pagesEl.style.transformOrigin = `${t.mx - r.left + t.left - inset}px ${t.my - r.top + t.top}px`;
      this.pagesEl.style.transform = `translate(${t.dx + sx - t.left}px, ${t.dy + sy - t.top}px) scale(${t.k})`;
    } else {
      this.scroller.scrollTop = t.top - (my - t.my);
      this.scroller.scrollLeft = t.left - (mx - t.mx);
    }
  }
  twoEnd(e) {
    const t = this.two; if (!t || this.fingers(e).length >= 2) return;
    this.two = null; this.resumeFit();
    if (t.pinching) {
      this.pagesEl.style.transform = ''; this.pagesEl.style.transformOrigin = '';
      this.zoomBy(t.k, t.mx, t.my, t);
    }
    if (this.sel && !this.drag) setTimeout(() => { if (this.sel && !this.drag && this.drawSel()) this.selPop(); }, 60);   // what is chosen, at the new size
  }
  zoomBy(k, cx, cy, pinch) { this.setZoom(this.zoom * k, cx, cy, pinch); }
  // a double tap: zoomed in, back to the fitted size; at it, closer where tapped — on a page of two columns, the column
  // tapped across the screen (its half of the text, from its edge), on a page of one, up to half again as large; the body
  // text never past 24 px (an iPad's column across its screen would be 47 px type)
  dblZoom(x, y) {
    if (this.zoom > 1.05) { this.setZoom(1, x, y); return; }
    const s = this.scroller, sr = s.getBoundingClientRect();
    const px = ((this.col && this.col.body) || (this.stats && this.stats.bodySize) || 10) * this.scale, most = 24 / px;
    const one = clamp(most, 1.25, 1.5);
    const stack = document.elementsFromPoint(x, y);
    const pgEl = stack.map(e => e.closest?.('.pg')).find(Boolean);
    const p = pgEl ? this.pages[Number(pgEl.dataset.n)] : null;
    if (!p) { this.setZoom(one, x, y); return; }
    const span = p.tl && stack.map(e => e.closest?.('.textLayer span')).find(Boolean);
    if (span && span.getBoundingClientRect().height < 18 && this.noteSpans(p).has(span)) {
      // Only the note itself gets the extra magnification, never a
      // superscript callout in the main text. Keep the tap as the anchor.
      const size = span.getBoundingClientRect().height;
      if (size > 0 && size < 18) { this.setZoom(clamp(20 / size, 1.3, 2.2), x, y); return; }
    }
    const e = this.colOf(p) || { l: 0, r: p.w }, sc0 = this.scale * (p.k || 1), r0 = p.el.getBoundingClientRect();
    if (!this.twoCols(p, e)) { this.setZoom(one, x, y); return; }
    const right = ((x - r0.left) / sc0 - e.l) / (e.r - e.l) >= 0.5, half = (e.r - e.l) / 2 * sc0;
    this.setZoom(clamp(Math.min((sr.width - 16) / half, most), 1.25, 2.6), x, y);
    const r = p.el.getBoundingClientRect(), sc = this.scale * (p.k || 1), w = (e.r - e.l) / 2 * sc;
    const a = r.left + (e.l + (right ? (e.r - e.l) / 2 : 0)) * sc;
    s.scrollLeft = Math.max(0, s.scrollLeft + a - sr.left - Math.max(8, (sr.width - w) / 2));
    this.update();
  }
  // a page set in two columns: almost none of its lines of body text runs on across the middle of the text — a word over
  // it, or words either side of it closer than a gutter (the notes, a title or an abstract across the page are not counted;
  // a page not yet read: no)
  twoCols(p, e) {
    const it = p.items && p.items.items;
    if (!it || !it.length) return false;
    const body = (this.col && this.col.body) || (this.stats && this.stats.bodySize) || 10;
    const mid = (e.l + e.r) / 2, rows = new Map();
    for (const i of it) {
      if (!i.s || !i.s.trim() || Math.abs(i.h - body) > body * 0.08) continue;
      const k = Math.round(i.y / 2);
      (rows.get(k) || rows.set(k, []).get(k)).push(i);
    }
    let n = 0, across = 0;
    for (const row of rows.values()) {
      n++;
      const left = Math.max(-Infinity, ...row.filter((i) => i.x + (i.w || 0) / 2 < mid).map((i) => i.x + (i.w || 0)));
      const right = Math.min(Infinity, ...row.filter((i) => i.x + (i.w || 0) / 2 >= mid).map((i) => i.x));
      if (row.some((i) => i.x < mid - 2 && i.x + (i.w || 0) > mid + 2) || (right - left < body * 0.9)) across++;
    }
    return n >= 12 && across < n * 0.12;
  }
  setZoom(z, cx, cy, pinch) {
    if (this.dead || !this.scale || !this.pages.length) return;
    z = clamp(Math.round(z * 100) / 100, 0.5, 4);
    const s = this.scroller;
    if (Math.abs(z - this.zoom) < 0.005) {
      if (pinch) { s.scrollLeft = pinch.left - pinch.dx; s.scrollTop = pinch.top - pinch.dy; }
      return;
    }
    const r = s.getBoundingClientRect();
    const px = (cx ?? r.left + r.width / 2) - r.left, py = (cy ?? r.top + r.height / 2) - r.top;
    const docX = (s.scrollLeft + px) / this.scale, docY = (pinch?.top ?? s.scrollTop) + py;
    const pi = this.pageAtY(docY), p = this.pages[pi], within = (docY - p.top) / p.ch;
    // The gutters and cropped margins do not grow with the printed text.
    const origin = () => this.pageLeft(p, s.scrollWidth) + (this.inner ? Math.max(0,(s.clientWidth-this.inner)/2) : 0);
    const column = pinch && (pinch.left + px - origin()) / p.cw;
    this.zoom = z;
    this.layout();
    for (const q of this.pages) q.cScale = q.cScale ? -1 : 0;
    s.scrollTop = p.top + within * p.ch - py - (pinch?.dy || 0);
    s.scrollLeft = pinch ? origin() + column * p.cw - px - pinch.dx : docX * this.scale - px;
    this.update();
    this.updateInd();
  }

  key(e) {
    if (!this.root.isConnected || this.memoDialog?.open || document.querySelector('.sheet-wrap')) return;
    // Only the primary reader registers a document key handler. Route
    // shortcuts by the focused pane, including on a hardware iPad keyboard.
    const peer=this.peer, ref=peer?.root.contains(e.target);
    const field=e.target?.closest?.('input,textarea,select,[contenteditable=true]');
    if (peer && (e.isComposing || e.defaultPrevented || field)) return;
    if (e.key==='Escape') {
      const side=ref ? peer : this;
      if (side.noteView || !side.$('.rd-note').hidden) {side.hideNote(true);return;}
      if (peer && (peer.noteView || this.noteView)) return;
      if (this.endCompare) {this.endCompare();return;}
    }
    if (ref) {
      if (e.target.closest('.rd-note') || !(e.ctrlKey || e.metaKey) || e.altKey) return;
      if (!['=','+','-','0'].includes(e.key)) return;
      e.preventDefault();
      if (e.key==='0') peer.setZoom(1);
      else peer.zoomBy(e.key==='-' ? 1/1.15 : 1.15);
      return;
    }
    if (e.target?.closest?.('select,.rd-compare,.rd-note')) return;
    const inField = e.target && e.target.closest && e.target.closest('input, textarea');
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f') { e.preventDefault(); this.action('search'); return; }
    if (inField) return;
    if (this.rv && this.rv.on) {   // (읽기 화면 scrolls by itself; Escape closes the panel over it first, then it)
      if (e.key === 'Escape' && this.root.classList.contains('panel-open') && this.panelOver()) this.setPanel(false); else this.rv.key(e);
      return;
    }
    if (this.walking && !e.metaKey && !e.ctrlKey && !e.altKey) {
      if (['ArrowRight', 'ArrowDown', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); this.walkGo(this.walkI + 1); return; }
      if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key)) { e.preventDefault(); this.walkGo(this.walkI - 1); return; }
      if (e.key === 'Escape') { this.walkStop(); return; }
    }
    if (e.key === 'Escape') {
      if (!this.sel && !this.popKind && this.root.classList.contains('panel-open') && this.panelOver()) { this.setPanel(false); return; }   // (the panel over the pages: Escape closes it)
      this.clearSel(); this.hidePop(); this.$('.rd-erase').hidden = true; return;
    }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'c' && this.sel && this.sel.range) { e.preventDefault(); this.copy(this.rangeCopy(this.sel.range)); return; }
    if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'z') { e.preventDefault(); this.undo(); return; }
    if ((e.metaKey || e.ctrlKey) && (e.key === '=' || e.key === '+')) { e.preventDefault(); this.zoomBy(1.15); }
    else if ((e.metaKey || e.ctrlKey) && e.key === '-') { e.preventDefault(); this.zoomBy(1 / 1.15); }
    else if ((e.metaKey || e.ctrlKey) && e.key === '0') { e.preventDefault(); this.setZoom(1); }
  }

  markPop(m, x, y, colours = false) {
    this.openMark = colours ? null : m;
    this.mainQuote = this.peer && !colours ? this.quoteAnchor(m) : null;
    this.markPair = this.peer && !colours ? (this.peer.pairKey ||= Symbol()) : null;
    const pop = this.$('.rd-pop');
    const list = m.kind === 'ul' ? UL : HL;
    const names = m.kind === 'ul' ? UL_NAMES : HL_NAMES;
    pop.classList.add('slim');
    pop.innerHTML = colours
      ? `<div class="pop-row pal">${list.map((c, i) => `<button data-c="${c}" class="${m.kind === 'ul' ? 'pl' : 'pd'} ${c === m.color ? 'on' : ''}" style="--c:${c}" aria-label="${names[i]}" title="${names[i]}"><i></i></button>`).join('')}</div>`
      : `<div class="pop-row acts"><button data-act="pal"><i class="${m.kind === 'ul' ? 'sa-line' : 'sa-dot'}" style="--c:${m.color}"></i><span>색</span></button><span class="sep"></span><button data-act="swap"><span>${m.kind === 'ul' ? '형광펜으로' : '밑줄로'}</span></button><span class="sep"></span><button data-act="memo"><span>메모</span></button><span class="sep"></span><button data-act="copy"><span>복사</span></button><span class="sep"></span><button data-act="quote" aria-label="인용 문장과 출처 복사" title="문장과 출처 함께 복사"><span>인용</span></button><span class="sep"></span><button data-act="related" aria-label="관련 자료 검색"><span>자료</span></button><span class="sep"></span><button data-act="del" class="danger"><span>지우기</span></button></div>`;
    pop.onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.act === 'pal') { this.markPop(m, x, y, true); return; }
      if (b.dataset.act === 'memo') { this.editMemo({p:m.p,end:m.p,y:m.rects[0][1],rect:m.rects[0],quote:m.text || ''}); return; }
      if (b.dataset.c) this.setMark(m.id, { color: b.dataset.c });
      else if (b.dataset.act === 'swap') this.setMark(m.id, m.kind === 'ul' ? { kind: 'hl', color: this.hlColor } : { kind: 'ul', color: this.ulColor });
      else if (b.dataset.act === 'copy') this.copy(m.text);
      else if (b.dataset.act === 'related') this.o.onRelated(this.passage(m.text || '',m.p));
      else if (b.dataset.act === 'quote') this.copyQuote(m.text, m.p);
      else if (b.dataset.act === 'del') this.deleteMark(m.id);
      this.hidePop();
    };
    this.showPop('mark', { left: x - 1, right: x + 1, top: y - 10, bottom: y + 10, width: 2, height: 20 });
    const peer=this.peer, view=peer?.noteView;
    if (this.mainQuote && peer.peer===this && view?.kind==='mark' && view.key===this.markPair &&
        !peer.$('.rd-note').hidden && peer.quoteLive(view.anchor)) peer.referenceMark(view.anchor.mark);
  }
  // the box over the page for a cited 헌재 decision, court judgment or article; a case number in it opens that one, ‹ goes back
  refPop(c, x, y) {
    this.noteTrail = []; this.noteFrom = { x, y }; this.noteSide = null;
    // (an article the paper cites as it read before — 구 …법, "(… 개정되기 전의 것)" — keeps that: the box says the text is today's)
    this.noteShow(c.kind === 'art' ? { kind: 'art', ref: { law: c.law, art: c.art, sub: c.sub, para: c.para, item: c.item || 0, old: c.old || '', oldcon: c.oldcon || '', ctx: c.ctx || '' } } : { kind: c.kind, no: c.kind === 'court' ? c.ref || c.no : c.no });
  }
  noteForward(to, link) {
    const n = this.$('.rd-note'), body = n.querySelector('.note-t'), v = this.noteView;
    const ref = v.kind === 'footnote' ? { kind:v.kind, no:v.no, text:v.text, page:v.page, y:v.y, ...(v.rect ? {rect:v.rect} : {}) } :
      { kind:v.kind, no:v.no, ref:v.ref, review:v.review };
    const entry = { ref };
    // Preserve form choices, expanded opinions and the exact scroll position.
    // An unfinished lookup needs a fresh view if its response arrives offscreen.
    const busy = v.pending || body.querySelector('[aria-busy="true"],button:disabled') ||
      [...body.querySelectorAll('[role=status],.aj-wrap,.law-list')].some(el =>
        /(?:조회 중|확인하고 있습니다|찾는 중|불러오는 중)…/.test(el.textContent));
    if (!busy) {
      const top = body.getBoundingClientRect().top;
      entry.frame = {
        view:v, nodes:[...n.childNodes], click:n.onclick, body, link,
        anchor:link.getBoundingClientRect().top - top, y:body.scrollTop,
        panes:[...body.querySelectorAll('.op-pair p,.law-diff,.law-list')].map(p => [p,p.scrollTop,p.scrollLeft])
      };
    }
    this.noteTrail.push(entry);
    // Older entries retain just the lookup and the review pagination.
    if (this.noteTrail.length > 3) delete this.noteTrail[this.noteTrail.length-4].frame;
    this.noteShow(to);
  }
  noteBack() {
    const entry = this.noteTrail.pop();
    if (!entry) return;
    if (!entry.frame) { this.noteShow(entry.ref); return; }
    const n = this.$('.rd-note'), f = entry.frame;
    this.noteView = f.view;
    n.replaceChildren(...f.nodes); n.onclick = f.click;
    n.classList.toggle('foot-view',f.view.kind === 'footnote');
    const dock = this.root.classList.contains('legal-side'), button = n.querySelector('[data-act="dock"]');
    if (button) {
      button.hidden = !!(this.o.comparison || this.endCompare);
      button.setAttribute('aria-pressed',String(dock));
      button.textContent = dock ? '띄우기' : '나란히';
    }
    this.notePlace();
    for (const [p,y,x] of f.panes) { p.scrollTop = y; p.scrollLeft = x; }
    f.body.scrollTop = f.y;
    if (f.link.isConnected) {
      // Docking or rotating the tablet can change every line above the link.
      const delta = f.link.getBoundingClientRect().top - f.body.getBoundingClientRect().top - f.anchor;
      if (Math.abs(delta) > 1) f.body.scrollTop += delta;
      f.link.focus({ preventScroll:true });
    }
  }
  noteShow(v) {
    this.noteView = v;
    const n = this.$('.rd-note');
    n.classList.add('case');
    n.classList.toggle('foot-view',v.kind==='footnote');
    n.innerHTML = `<div class="note-h">${this.noteTrail.length ? `<button class="ib" data-act="back" aria-label="뒤로">${ICON.back}</button>` : ''}<b></b><button class="dock-btn" data-act="dock" aria-pressed="${this.root.classList.contains('legal-side')}">${this.root.classList.contains('legal-side') ? '띄우기' : '나란히'}</button><button class="ib" data-act="copy" aria-label="복사">${ICON.copy}</button><button class="ib" data-act="x" aria-label="닫기">${ICON.close}</button></div><div class="note-t"></div>`;
    const head = n.querySelector('.note-h b'), body = n.querySelector('.note-t');
    if (v.kind === 'footnote') {
      head.textContent='각주 '+v.no; v.copy=v.text;
      // Citations in a local footnote open in the same pane. Keep the
      // original text for copying, including its historic qualifiers.
      body.innerHTML=linkCases(v.text,'paper');
      if (this.o.comparison || this.endCompare) {
        const close=el('button','note-return'); close.type='button';
        close.textContent='본문으로 돌아가기';close.dataset.act='x';n.append(close);
      }
      const b=n.querySelector('[data-act="dock"]');
      b.dataset.act='source'; b.removeAttribute('aria-pressed'); b.textContent='원문 위치';
    }
    else if (v.kind === 'case') { head.textContent = '헌재 ' + v.no; v.copy = '헌재 ' + v.no; body.innerHTML = '<p class="cs-wait">불러오는 중…</p>'; this.caseFill(v, head, body); }
    else if (v.kind === 'court') { head.textContent = v.no; v.copy = v.no; body.innerHTML = '<p class="cs-wait">불러오는 중…</p>'; this.courtFill(v, head, body); }
    // (an old constitution's article is headed as the paper names it: 1972년 헌법 제40조)
    else { const w = v.ref.oldcon ? null : wholeOld(v.ref); const t = `${v.ref.oldcon ? v.ref.oldcon.replace(/\(.*$/, '') : w ? '구 ' + w.name : (v.ref.old ? '구 ' : '') + v.ref.law} ${artLabel(v.ref)}${v.ref.para ? ` 제${v.ref.para}항` : ''}${v.ref.item ? ` 제${v.ref.item}호` : ''}`; head.textContent = t; v.copy = t; body.innerHTML = '<p class="cs-wait">불러오는 중…</p>'; this.artFill(v, head, body); }
    const dock = n.querySelector('[data-act="dock"]');
    if (dock && (this.o.comparison || this.endCompare)) dock.hidden = true;
    if (this.o.onCiting && (v.kind === 'case' || v.kind === 'court')) {
      const citing = el('button','note-citing');
      citing.type = 'button';
      citing.textContent = '내 책장에서 인용 논문 찾기';
      citing.onclick = () => this.o.onCiting(v.kind,v.no);
      n.append(citing);
    }
    n.onclick = (e) => {
      const go = (to) => this.noteForward(to, e.target.closest('[data-case],[data-court],[data-art]'));
      const ln = e.target.closest('[data-case]');
      if (ln) { if (!(v.kind === 'case' && v.no === ln.dataset.case)) go({ kind: 'case', no: ln.dataset.case }); return; }
      const lc = e.target.closest('[data-court]');
      if (lc) { if (!(v.kind === 'court' && v.no === lc.dataset.court)) go({ kind: 'court', no: lc.dataset.court }); return; }
      const la = e.target.closest('[data-art]');
      if (la) { const r = articleQuery(la.dataset.art); if (r) go({ kind: 'art', ref: { ...r, old: la.dataset.old || '', by: la.dataset.by || '', caseDate: la.dataset.caseDate || '' } }); return; }
      // (the court's search: the number copied on the way, to paste there; the link opens as it is)
      const cn = e.target.closest('[data-copy-no]'); if (cn) { this.copy(cn.dataset.copyNo, COPY_NO); return; }
      const b = e.target.closest('[data-act]'); if (!b) return;
      if (b.dataset.act === 'source' && v.kind === 'footnote') { this.hideNote(true); this.jumpFoot(v); return; }
      if (b.dataset.act === 'dock') {
        // A citation in a comparison must not close the other paper.
        if (this.o.comparison || this.endCompare) return;
        const dock = this.root.classList.toggle('legal-side');
        b.setAttribute('aria-pressed',String(dock)); b.textContent=dock ? '띄우기' : '나란히';
        this.notePlace(); return;
      }
      if (b.dataset.act === 'back') { this.noteBack(); return; }
      // (a decision's copy is its full form, read when tapped: its 판례집 book may have come since it was shown)
      if (b.dataset.act === 'copy') this.copy(typeof v.copy === 'function' ? v.copy() : v.copy, v.note ? v.note() : '');
      this.hideNote(b.dataset.act === 'x');
    };
    this.notePlace();
  }
  async caseFill(v, head, body) {
    const show = (d) => {
      if (this.noteView !== v) return;
      v.pending = !!d.pending;
      // copied: 헌재 2014. 12. 19. 2013헌다1, 판례집 26-2하, 1 (the short form is in the box's 인용, with its own copy)
      // (until its book is read, the number alone, said so — never '판례집 25-2, 398' where 25-2상 and 25-2하 differ: citeCopy)
      head.textContent = cite(d); v.copy = () => citeCopy(d).text; v.note = () => citeCopy(d).note;
      body.innerHTML = caseView(d); this.reasoningPanel(body,d); wireCase(body, d, { copy: (t, note) => this.copy(t, note), onBook: () => this.notePlace() });
      this.notePlace();
    };
    let d;
    try { d = await (this.o.decision ? this.o.decision(v.no, show) : Promise.reject(Object.assign(new Error('x'), { code: 'unavailable' }))); }
    catch (e) {
      if (this.noteView !== v) return;
      // (and the ways to read it elsewhere, as when it is not found)
      body.innerHTML = missingView(v.no, {}, {}, { failed: unreached(e, '결정 내용을') || '지금은 결정을 불러오지 못했습니다. 잠시 뒤 다시 눌러 보세요.' });
      this.notePlace(); return;
    }
    // not in the court's data: what is known of it (a first number of joined cases is said so) and the ways to read it elsewhere
    // (copied: the digest's cite of it, with its day and book, when the digest has one)
    if (!d) { if (this.noteView === v) { const mc = missingCites(v.no); head.textContent = mc.short; v.copy = mc.full; body.innerHTML = missingView(v.no); this.notePlace(); } return; }
    show(d);
  }
  async courtFill(v, head, body) {
    const msg = (html) => { if (this.noteView === v) { body.innerHTML = html; this.notePlace(); } };
    // (a judgment the 법제처 mirror lacks is not at a /판례/ address either: the site's search, said to be one)
    const out = `<a class="btn ghost small" href="${lawGoKr.precSearch((courtQuery(v.no) || { no: v.no }).no)}" target="_blank" rel="noopener">국가법령정보센터에서 검색</a>`;
    let d;
    try { d = await (this.o.courtCase ? this.o.courtCase(v.no) : Promise.reject(Object.assign(new Error('x'), { code: 'unavailable' }))); }
    catch (e) {
      const why = unreached(e, '판결을') || '지금은 판결을 불러오지 못했습니다. 잠시 뒤 다시 눌러 보세요.';
      msg(`<p class="cs-wait">${why}</p><p>${out}</p>`); return;
    }
    if (!d) { const why = courtQuery(v.no)?.date ? '인용의 선고일과 일치하는 판례를 확인하지 못했습니다. 법원·사건번호·선고일을 원문과 대조하세요.' : '판례 한 건을 특정하지 못했습니다. 법원·선고일·사건번호를 함께 확인하세요.'; msg(`<p class="cs-wait">${why}</p><p>${out}</p>`); return; }
    if (this.noteView !== v) return;
    head.textContent = courtCite(d); v.copy = courtCite(d);
    body.innerHTML = judgmentView(d); this.reasoningPanel(body,d); wireCase(body, d);
    this.notePlace();
  }
  async artFill(v, head, body) {
    const r = v.ref;
    // the way out to 국가법령정보센터: an address only for what was found there (the law in force, the article it has);
    // a name the app could not find (a repealed or renamed law, a foreign one) gets the site's search, said to be one
    const outTo = (law, a) => (law ? `<a class="btn ghost small" href="${a ? lawGoKr.article(law.full, a.art, a.sub) : lawGoKr.law(law.full)}" target="_blank" rel="noopener">국가법령정보센터에서 보기</a>`
      : `<a class="btn ghost small" href="${lawGoKr.search(r.law === '헌법' ? '대한민국헌법' : r.law)}" target="_blank" rel="noopener">국가법령정보센터에서 검색</a>`);
    const out = outTo(null);
    // (an old constitution's article — 1972년 헌법 제40조, 유신헌법, 구 헌법(… 전부개정되기 전의 것) — is not today's 헌법's: what
    // it is, and that its text is not here; no article of today's is opened for it)
    if (r.oldcon) {
      body.innerHTML = `<p class="lc-ahead lc-old">옛 헌법 조문입니다 · ${esc(r.oldcon)}</p><p class="cs-wait">현행 헌법과 조문 번호·내용이 달라 현행 조문을 보여 드리지 않습니다. 그때 조문은 국가법령정보센터의 헌법 연혁에서 볼 수 있습니다.</p>`
        + `<p><a class="btn ghost small" href="${lawGoKr.search('대한민국헌법')}" target="_blank" rel="noopener">국가법령정보센터에서 검색</a></p>`;
      this.notePlace(); return;
    }
    const reviewed = r.law === '헌법' ? (this.o.onHolding ? '<details class="cs-fold" data-reviewed><summary>이 조문이 나오는 헌재 결정요지</summary><p></p></details>' : '') : `<details class="cs-fold" data-reviewed><summary>이 조문을 심판한 헌재 결정</summary><p></p></details>`;
    const wire = () => this.wireReviewed(body, r.law, r.art, r.para, r.sub);
    // (an article of a law cited by a name a 전부개정 replaced — 구 정치자금에관한법률 제30조 — or cited "전부 개정되기 전의 것":
    // today's article of that number is another article; it is never shown as this one's text — artWhole)
    const whole = r.oldcon ? null : wholeOld(r);
    if (whole) { await this.artWhole(v, head, body, r, whole, outTo); return; }
    let got;
    try { got = await (this.o.article ? this.o.article(r) : Promise.reject(Object.assign(new Error('x'), { code: 'unavailable' }))); }
    catch (e) {
      if (this.noteView !== v) return;
      const why = unreached(e, '조문을')
        || (e && e.code === 'nolaw' ? '현행 법령 가운데 이 이름의 법령이 없습니다. 폐지되었거나 이름이 바뀐 법률, 또는 외국 법률일 수 있습니다.'
        : e && e.code === 'repealed' ? `폐지된 ${e.was ? '옛 ' : ''}법률입니다${e.date ? ` (${esc(dateText(String(e.date).replace(/-/g, '')))} 폐지${e.now ? ` · 뒤를 이은 법률: ${esc(e.now)}` : ''})` : ''}.`
        : '지금은 조문을 불러오지 못했습니다. 잠시 뒤 다시 눌러 보세요.');
      body.innerHTML = `<p class="cs-wait">${why}</p><p>${out}</p>${reviewed}`; wire(); this.notePlace(); return;
    }
    if (this.noteView !== v) return;
    const { law, a } = got;
    if (r.art === '전문') {   // 헌법 전문: the preamble itself
      head.textContent = '헌법 전문'; v.copy = `대한민국헌법 전문\n${law.preamble || ''}`.trim();
      body.innerHTML = (law.preamble ? `<div class="lc-t"><p>${esc(law.preamble)}</p></div>` : '<p class="cs-wait">전문을 불러오지 못했습니다.</p>') + `<p>${outTo(law)}</p>${reviewed}`;
      wire(); this.notePlace(); return;
    }
    // (an old text's article that today's law no longer has: the citation is right, the text is gone — said so, with the way
    // to the versions compared at 국가법령정보센터)
    if (!a && r.old) { body.innerHTML = `<p class="lc-ahead lc-old">${esc(oldBand(r.old, r.by || 'paper', true))}</p><p class="cs-wait">${esc(law.full)}의 마지막 조문은 ${artLabel(law.arts[law.arts.length - 1] || { art: 0 })}입니다.</p><p><a class="btn ghost small" href="${lawGoKr.oldNew(law.full)}" target="_blank" rel="noopener">국가법령정보센터 신구법 비교</a> ${outTo(law)}</p>${reviewed}`; wire(); this.notePlace(); return; }
    if (!a) { body.innerHTML = `<p class="cs-wait">${esc(law.full)}에 그 조문이 없습니다 · 마지막 조문은 ${artLabel(law.arts[law.arts.length - 1] || { art: 0 })}입니다.</p><p>${outTo(law)}</p>${reviewed}`; wire(); this.notePlace(); return; }
    const ps=paras(a), part=lawsMod.citationPart(a,r), pick=part?.pick || 0;
    const label=`${law.full} ${artLabel(a)}${r.para ? ` 제${r.para}항` : ''}${r.item ? ` 제${r.item}호` : ''}`;
    head.textContent=label;
    const warning=part ? '' : '<p role="status" class="lc-ahead">해당 항·호를 특정하지 못했습니다. 조문 전체를 표시하며 복사에는 인용 위치만 담습니다.</p>';
    // The copied text names its version independently of the citing judgment or decision.
    const effective = lawsMod.courtDate(law.rev) ? dateText(lawsMod.courtDate(law.rev).replace(/-/g,'')) : '';
    const state = law.ahead ? `시행 예정 조문 · ${effective ? '판본 시행일 '+effective : '판본 시행일 미확인'}`
      : [r.old || r.by === 'judgment' || r.by === 'decision' ? '현행 조회용 조문' : '', effective ? '판본 시행일 '+effective : '판본 시행일 미확인'].filter(Boolean).join(' · ');
    v.copy = `${label} (${[r.old ? '구법 인용 · '+r.old : '',state,part ? '' : '항·호 미확인'].filter(Boolean).join(' · ')})${part ? '\n'+part.text : ''}`;
    const was = r.old ? `<p class="lc-ahead lc-old">${esc(oldBand(r.old, r.by || 'paper',false,law.ahead?'upcoming':'current'))}</p>` : '';
    const context = caseLawNote(r.by,r.caseDate);
    const dateCompare = r.caseDate && typeof a.art === 'number' ? '<button type="button" class="btn ghost small" data-history-date>이 날짜의 공포문 비교</button>' : '';
    const source = context ? `<p class="cs-meta">${esc(context)}${law.ahead ? '' : ' · 아래는 현행 조회용 조문(저장본일 수 있음)'} ${dateCompare}</p>` : '';
    // a coming amendment: the article as it will read (what changes marked), or that it stays; a text not yet in force says so
    const pend = pendingArt(law, a);
    const ahead = law.ahead ? `<p class="lc-ahead">시행 예정 조문 · ${esc(effective ? '판본 시행일 '+effective : '판본 시행일 미확인')}. 지금 시행 중인 조문은 국가법령정보센터에서 확인하세요.</p>` : '';
    const coming = law.ahead ? ''
      : !law.next ? '' : !pend ? `<p class="lc-same">${esc(dateText(law.next.rev))} 시행 예정 개정이 있으나 이 조문은 그대로입니다.</p>`
      : !pend.art ? `<p class="lc-ahead">${esc(pend.date)}부터 이 조문은 없어집니다.</p>`
      : `<details class="lc-next" open><summary>${esc(pend.date)}부터 이렇게 바뀝니다</summary><div class="lc-t">${pendingParas(a, pend.art).map((p) => (p.diff ? `<p class="chg">${p.diff.map(([k, t]) => (k === '=' ? esc(t) : k === '+' ? `<ins>${esc(t)}</ins>` : `<del>${esc(t)}</del>`)).join('')}</p>` : `<p>${linkCases(p.text)}</p>`)).join('')}</div></details>`;
    body.innerHTML = `${was}${source}${ahead}${warning}${a.title ? `<div class="cs-name">${artLabel(a)}(${esc(a.title)})</div>` : ''}<div class="cs-meta">${[a.chapter, law.title].filter(Boolean).map(esc).join(' · ')}</div>`
      + `<div class="lc-t">${ps.map((t, k) => `<p class="${pick === k + 1 ? 'on' : ''}">${linkCases(t)}</p>`).join('')}</div>${coming}<p>${outTo(law, a)}</p>${reviewed}`;
    wire();
    if (!r.old && !r.oldcon) this.articleBills(body, law, a);
    this.historyPanel(body,law,a,r);
    this.notePlace();
  }
  // Reuse the law shelf's per-law cache. Send only the statute name on explicit expansion.
  articleBills(body, law, a) {
    if (!bills.byAssembly(law.full) || !a.art || law.ahead) return;
    const fold = el('details', 'cs-fold');
    fold.innerHTML = '<summary>이 조문 관련 계류 법안</summary><div class="cs-meta" role="status"></div><div></div>';
    body.appendChild(fold);
    const status = fold.querySelector('[role=status]'), list = fold.lastElementChild;
    let busy = false, done = false, shown = null;
    const render = (d) => {
      if (this.dead || !fold.isConnected || !fold.open || d === shown) return;
      shown = d;
      const rows = bills.touching(d, a.art, a.sub);
      const date = d.at && Number.isFinite(+d.at) ? bills.dateText(new Date(+d.at + 9 * 3600e3).toISOString().slice(0, 10)) + ' 기준' : '';
      const state = d.stale || (d.at && Date.now() - d.at > 6 * 3600e3) ? '저장된 자료' : d.stalled ? '일부 조회 중단' : '';
      const progress = d.missing ? '미확인 ' + d.missing + '건' : '';
      status.textContent = ['열린국회정보', date, state, progress, '주요내용에서 확인한 법안 ' + rows.length + '건'].filter(Boolean).join(' · ');
      list.innerHTML = rows.map((x) => '<p class="cs-out"><a target="_blank" rel="noopener noreferrer" href="' + esc(bills.likms(x)) + '">' + esc(x.gist || x.name) + '</a></p><div class="cs-meta">' +
        [x.no && '의안 ' + x.no, bills.byText(x), bills.dateText(x.date), x.step && bills.stepText(x)].filter(Boolean).map(esc).join(' · ') + '</div>').join('');
      this.notePlace();
    };
    fold.addEventListener('toggle', async () => {
      if (!fold.open || busy || done) return;
      busy = true; shown = null;
      status.textContent = '국회 계류 법안을 확인하고 있습니다…';
      try {
        const d = await bills.pending(law.full, render);
        render(d);
        done = fold.open && !d.missing && !d.stale && !d.stalled;
      } catch (e) {
        status.textContent = '계류 법안을 불러오지 못했습니다. 다시 펼치면 재시도합니다.';
      } finally { busy = false; }
    });
  }
  // The Constitution is a search in the official digest, not a list of
  // statutes under review. Ask for results only on expanding the section.
  wireReviewed(body, law, art, para, sub) {
    const fold = body.querySelector('[data-reviewed]');
    const digest = law === '헌법';
    const full = this.o.reviewedAll || casesMod.byLawAll;
    if (!fold || (digest ? !this.o.onHolding : !full && !this.o.reviewed)) return;
    const view = this.noteView;
    const ref = law + ' ' + artLabel({ art, sub }) + (para ? ' 제' + para + '항' : '');
    const p = fold.querySelector('p');
    const rows = el('span'), status = el('span'), more = el('button', 'btn ghost small');
    more.type = 'button'; more.hidden = true;
    status.setAttribute('role','status');
    p.replaceChildren(rows, status, more);
    const state = view.review ||= { page:0, list:[], total:0, open:false, top:0 };
    const current = () => !this.dead && this.noteView === view && fold.isConnected;
    let pending = false;
    const paint = () => {
      rows.innerHTML = state.list.map((x, i) => digest
        ? '<button type="button" class="case-ln" data-digest="' + i + '">' + esc(x.title || x.path || '결정요지') + '</button>'
        : '<button type="button" class="case-ln" data-case="' + esc(x.no) + '">' + esc(x.no) + '</button> ' + esc(x.result || '')
          + (x.date ? ' · ' + esc(x.date) : '') + (x.oldName ? ' · 구 ' + esc(x.oldName) : '')
      ).join('<br>');
      if (state.list.length) rows.append(el('br'));
      status.textContent = state.limited ? '일부 조회에 실패했습니다. ' : state.cut ? '조회 범위가 제한되어 일부 결정이 빠질 수 있습니다. '
        : !state.list.length ? '조회된 결과가 없습니다.' : '';
      more.hidden = !state.limited && state.list.length >= state.total;
      more.textContent = state.limited ? '다시 조회' : '더 보기 · ' + state.list.length + ' / ' + state.total;
    };
    const load = async () => {
      if (pending || !current()) return;
      pending = true; more.disabled = true;
      const page = state.limited ? 1 : state.page + 1;
      status.textContent = '찾는 중… ';
      try {
        let result, limited = false;
        if (digest) result = await casesMod.byHolding(ref, page);
        else {
          try { result = await (full || this.o.reviewed)(law, art, para, page); }
          catch (error) {
            if (page !== 1 || !full || !this.o.reviewed) throw error;
            result = await this.o.reviewed(law, art, para, 1);
            limited = true;
          }
        }
        if (!current()) return;
        if (!result?.rows?.length && (page > 1 || result?.total > 0)) throw new Error('Empty result page');
        state.list = page === 1 ? result.rows : state.list.concat(result.rows);
        Object.assign(state, { page, limited, cut:result.cut, total:result.total || state.list.length });
        paint();
        this.notePlace();
      } catch (error) {
        if (!current()) return;
        status.textContent = (unreached(error, '자료를') || '자료를 불러오지 못했습니다.') + ' ';
        more.hidden = false; more.textContent = '다시 시도';
      } finally { more.disabled = false; pending = false; }
    };
    more.addEventListener('click', load);
    rows.addEventListener('click', e => {
      state.top = body.scrollTop;
      const b = e.target.closest('[data-digest]');
      if (b) {
        const x = state.list[Number(b.dataset.digest)];
        if (x) this.o.onHolding(x.seq, x.title, ref);
      }
    });
    fold.addEventListener('toggle', () => {
      state.open = fold.open;
      if (state.open && !state.page) load();
    });
    if (state.page) paint();
    if (state.open) {
      fold.open = true;
      requestAnimationFrame(() => { if (current()) body.scrollTop = state.top; });
    }
  }
  // an article of a law as it read before a 전부개정 (renamed by it — 정치자금에관한법률 → 정치자금법 — or written anew under the
  // same name — 식품위생법 2009): its numbers do not carry over, so today's article of that number is not shown as it. What
  // is shown: what became of it (laws.successor's note), the article as it read then where the mirror keeps that version,
  // and the articles of today's law that took its place (the 신구 대비 map first, then the likeliest by title and words, the
  // citing sentence's words among them), each opened with a tap; and the 헌재 decisions on it under its old name
  async artWhole(v, head, body, r, w, outTo) {
    const lbl = `${artLabel(r)}${r.para ? ` 제${r.para}항` : ''}${r.item ? ` 제${r.item}호` : ''}`;
    head.textContent = `구 ${w.name} ${lbl}`; v.copy = `구 ${w.name} ${lbl}${w.date ? ` (${w.date} 전부개정 전)` : ''}`;
    const words = citeWords(r.ctx, [w.name, r.law]);
    let suc = null;
    try { suc = typeof lawsMod.successor === 'function' ? await lawsMod.successor(w.name, r.art, w.date || '', { words }) : null; } catch (e) { suc = null; }
    if (this.noteView !== v) return;
    const band = `<p class="lc-ahead lc-old">${esc((suc && suc.note) || oldBand(r.old, r.by || 'paper'))}</p>`;
    const old = suc && suc.old && suc.old.text ? suc.old : null;
    const located = old && lawsMod.citationPart(old,r);
    const then = old ? `${located ? "" : '<p role="status">해당 항·호를 특정하지 못했습니다.</p>'}<div class="cs-name">그때 조문 · ${artLabel(r)}${old.title ? `(${esc(old.title)})` : ''}</div>${old.d ? `<div class="cs-meta">${esc(dateText(String(old.d).replace(/-/g, '')))} 공포된 조문</div>` : ''}`
      + `<div class="lc-t">${paras(old).map((t, k) => `<p class="${located?.pick === k + 1 ? 'on' : ''}">${linkCases(t)}</p>`).join('')}</div>` : '';
    if (old) v.copy = `구 ${w.name} ${lbl}${w.date ? ` (${w.date} 전부개정 전)` : ''}\n${located?.text || '항·호 미확인'}`;
    const cs = (suc && suc.candidates) || [];
    const why = { map: '신구 대비', title: '제목이 같음', text: '내용이 비슷함', words: '본문 낱말', same: '같은 번호' };
    const succ = cs.length ? `<div class="cs-name">이어받은 현행 조문${cs.some((c) => c.why === 'map') ? '' : '(후보)'}</div><p class="lc-succ">${cs.map((c) => `<button type="button" class="case-ln" data-art="${esc(`${c.law} ${artLabel(c)}`)}">${esc(c.law)} ${artLabel(c)}</button>${c.title ? `(${esc(c.title)})` : ''}${why[c.why] ? ` · ${why[c.why]}` : ''}`).join('<br>')}</p>`
      : `<p class="cs-wait">${navigator.onLine === false ? unreached({ code: 'offline' }, '이어받은 현행 조문을') : '이어받은 현행 조문을 찾지 못했습니다. 국가법령정보센터의 신구법 비교에서 확인하세요.'}</p>`;
    const nowName = (suc && suc.now) || w.now || r.law;
    const links = `<p><a class="btn ghost small" href="${lawGoKr.oldNew ? lawGoKr.oldNew(nowName) : lawGoKr.search(nowName)}" target="_blank" rel="noopener">국가법령정보센터 신구법 비교</a> ${outTo(null)}</p>`;
    // (the decisions on it: asked under the old name and number — a same-name 전부개정's old number is today's too: not asked)
    const fold = w.kind === 'rename' ? `<details class="cs-fold" data-reviewed><summary>이 조문을 심판한 헌재 결정</summary><p></p></details>` : '';
    body.innerHTML = band + then + succ + links + fold;
    if (fold) this.wireReviewed(body, w.name, r.art, r.para);
    this.notePlace();
  }
  // near where it was opened: below that point when there is room, else above. The side is chosen once, for the room the
  // box will want (a decision grows when its text arrives), and the edge by the tapped place stays put — the box grows away
  // from it instead of jumping over it.
  historyPanel(body, law, a, ref = {}) {
    if (typeof a.art !== 'number') return;
    const fold = el('details','legal-tool');
    fold.innerHTML = `<summary>날짜별 조문 비교</summary><p>공포일 기준 연혁입니다. 판례 날짜는 비교 기준일입니다. 적용 조문은 개별 시행일과 부칙을 확인해야 합니다.</p>
      <form><input type="date" required aria-label="연혁 기준일"> <button class="btn small ghost">비교</button></form>
      <div role="status"></div><p><a target="_blank" rel="noopener" href="${esc(lawGoKr.oldNew(law.full))}">신구법 비교</a> · <a target="_blank" rel="noopener" href="${esc(lawGoKr.compare3(law.full))}">법률·시행령·시행규칙</a></p>`;
    body.append(fold);
    const input = fold.querySelector('input'), out = fold.querySelector('[role=status]');
    const today = new Date();
    input.max = new Date(+today - today.getTimezoneOffset()*60000).toISOString().slice(0,10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(ref.caseDate || '') && ref.caseDate <= input.max) input.value = ref.caseDate;
    let request = 0;
    input.oninput = () => { request++; out.replaceChildren(); };
    const lookup = async () => {
      if (!input.value || !input.checkValidity()) { input.reportValidity(); return; }
      const day = input.value.replace(/-/g,'');
      const key = ++request;
      out.textContent = '연혁 조회 중…';
      const old = await lawsMod.versionAt(law.full,a.art,day,a.sub || 0).catch(()=>null);
      if (!fold.isConnected || key !== request) return;
      if (!old?.text || !old.d) { out.textContent = '이 날짜의 조문을 확인할 수 없습니다. 아래 신구법 비교에서 확인하세요.'; return; }
      const diff = lawsMod.wordDiff(old.text,a.text);
      const label = old.eff && old.inForce != null ? (old.inForce ? '판본 시행일 ' : '기준일 당시 판본 시행 전 · 판본 시행일 ') + dateText(String(old.eff).replace(/-/g,'')) : '판본 시행일 미확인';
      const asOf = old.asOf && dateText(String(old.asOf).replace(/-/g,''));
      const basis = [asOf ? (old.src === 'mirror' ? '조회 기준일 ' : '자료 기준일 ')+asOf : '', old.cached ? '저장된 자료' : ''].filter(Boolean).join(' · ');
      out.innerHTML = `<p>비교일 ${esc(dateText(day))} · 공포일 ${esc(dateText(String(old.d).replace(/-/g,'')))} · ${esc(label)}</p>${basis ? `<p class="cs-meta">${esc(basis)}</p>` : ''}<details open><summary>당시 공포문</summary><div class="law-diff">${esc(old.text)}</div></details>
        <p>${old.text === a.text ? '위에 표시된 본문과 같습니다.' : '위에 표시된 본문과 대조 · 취소선은 삭제, 밑줄은 추가'}</p>
        ${old.text === a.text ? '' : `<div class="law-diff">${diff.map(([k,t])=> k === '+' ? '<ins>'+esc(t)+'</ins>' : k === '-' ? '<del>'+esc(t)+'</del>' : esc(t)).join('')}</div>`}`;
    };
    fold.querySelector('form').onsubmit = (e) => { e.preventDefault(); lookup(); };
    const dateButton = body.querySelector('[data-history-date]');
    if (dateButton) dateButton.onclick = () => {
      input.value = ref.caseDate;
      fold.open = true;
      body.scrollTop += fold.getBoundingClientRect().top - body.getBoundingClientRect().top;
      lookup();
    };
    this.o.onPrecedents?.(body,law,a);
    if (law.full !== '대한민국헌법' && law.full !== '헌법') this.o.onAdmin?.(body,law,a);
  }
  reasoningPanel(body,d) {
    if (!d || !d.reason) return;
    const fold = el('details','legal-tool');
    fold.innerHTML = '<summary>원문 대조 · 인용 판례</summary>';
    body.prepend(fold);
    fold.ontoggle = () => {
      if (!fold.open || fold.dataset.ready) return;
      fold.dataset.ready = '1';
      const reason = String(d.reason).replace(/\r\n?/g,'\n');
      // Only section headings printed in the original. Do not classify a passage by its conclusion.
      const headings = /^(?:[ \t]*(?:(?:\d{1,2}|[가-하])[.)][ \t]*)?(?:(?:재판관|대법관)[ \t]+[^\n]{1,110}?의[ \t]*)?(?:(?:일부[ \t]*)?(?:반대|별개|보충|다수|법정|합헌|위헌|각하|기각|인용|헌법불합치)[ \t]*의견|범죄사실|공소사실(?:의 요지)?|인정사실|사실관계|법리|판단|원심판단|관련 법리|적용법조|법령의 적용|주문|이유)|【[^\n】]{1,40}】)[ \t]*$/gm;
      const parts = [{name:'원문 첫 부분',at:0}];
      for (const m of reason.matchAll(headings)) {
        if (!reason.slice(parts[parts.length-1].at,m.index).trim()) parts.pop();
        parts.push({name:m[0].trim(),at:m.index});
      }
      const pair = el('div','op-pair');
      const second = parts.findIndex((p,i) => i > 0 && /의견/.test(p.name));
      for (const ix of (parts.length > 1 ? [Math.max(0,second-1),Math.max(1,second)] : [0])) {
        const col = el('section'), sel = el('select'), para = el('p'), copy = el('button','btn ghost small');
        copy.textContent = '선택문 인용'; sel.setAttribute('aria-label',pair.children.length ? '대조할 부분' : '원문 부분');
        parts.forEach((p,i) => sel.add(new Option(p.name,String(i))));
        let excerpt='';
        const show = () => { excerpt=''; const i=sel.selectedIndex; para.textContent=reason.slice(parts[i].at,parts[i+1]?.at).trim(); para.scrollTop=0; };
        sel.selectedIndex=ix; sel.onchange=show; show();
        const remember=()=>{ const s=getSelection(); excerpt=s && para.contains(s.anchorNode) && para.contains(s.focusNode) ? s.toString().trim() : ''; };
        para.onpointerup=remember; para.onkeyup=remember; copy.onpointerdown=remember;
        copy.onclick=()=>{
          if (!excerpt || !para.textContent.includes(excerpt)) return this.o.toast('원문에서 인용할 문장을 먼저 선택하세요.');
          // Constitutional decisions store the bench name in court. Resolve the book at copy time.
          const ref = d.court === true ? { text: courtCite(d) } : citeCopy(d);
          this.copy(excerpt+'\n— '+ref.text+' · '+parts[sel.selectedIndex].name, ref.note);
        };
        col.append(sel,para,copy); pair.append(col);
      }
      fold.append(pair);
      const links = new Map();
      const ownCourt = d.court === true ? lawsMod.courtName(d.courtName) : '';
      for (const row of reason.split('\n')) {
        if (!/\d/.test(row)) continue;
        const label = /^(?:【|\[)?(?:원심판결|원심결정|제1심판결|제1심결정)/.test(row.trim()) ? '심급 표기' : /선례.*변경|판례.*변경|변경.*판례/.test(row) ? '변경 언급' : '원문 인용';
        for (const c of [...scanCases(row).map(x=>({...x,type:'case'})),...scanCourtCases(row).map(x=>({...x,type:'court'}))]) {
          // Two lower courts can use the same docket number.
          if (c.no===d.no && (!ownCourt || !c.court || ownCourt===c.court) && (!c.date || c.date===lawsMod.courtDate(d.date))) continue;
          const target = c.ref || c.no;
          if (!links.has(target)) links.set(target,{...c,label,row,target});
        }
      }
      const year = c => { const n=parseInt(c.no,10);return n<100 ? 1900+n : n; };
      if (links.size) {
        const title=el('b'); title.textContent='사건번호 연도순 · 원문에서 확인'; fold.append(title);
        for (const c of [...links.values()].sort((x,y)=>year(x)-year(y)).slice(0,40)) {
          const line=el('details'), summary=el('summary'), btn=el('button','btn small ghost'), ctx=el('p');
          summary.textContent=c.target+' · '+c.label;
          const i=c.i; // scanner offset survives spaces and abbreviated joined citations
          ctx.textContent=c.row.length<400 ? c.row : c.row.slice(Math.max(0,i-90),i+250);
          btn.dataset[c.type]=c.target; btn.textContent='원문 열기'; line.append(summary,ctx,btn);fold.append(line);
        }
      }
    };
  }
  notePlace() {
    const n = this.$('.rd-note'), { x, y } = this.noteFrom || { x: 0, y: 0 };
    n.hidden = false;
    const W = this.root.clientWidth, H = this.root.clientHeight, wide = n.classList.contains('case');
    const w = Math.min(wide ? 560 : 460, W - 24);
    n.style.width = w + 'px';
    n.style.left = clamp(x - w / 2, 12, W - w - 12) + 'px';
    const below = H - 70 - (y + 18), above = y - 18 - 60;
    const max = Math.round(wide ? Math.min(H * 0.72, 720) : H * 0.5);
    if (Math.max(below, above) < 200) { this.noteSide = 'middle'; n.style.bottom = ''; n.style.top = '60px'; n.style.maxHeight = (H - 130) + 'px'; return; }
    if (!this.noteSide || this.noteSide === 'middle') {
      n.style.maxHeight = max + 'px';
      const need = wide ? Math.min(max, 420) : Math.min(max, n.offsetHeight);
      this.noteSide = below >= need || below >= above ? 'below' : 'above';
    }
    if (this.noteSide === 'below') { n.style.bottom = ''; n.style.top = (y + 18) + 'px'; n.style.maxHeight = Math.min(max, below) + 'px'; }
    else { n.style.top = 'auto'; n.style.bottom = (H - (y - 18)) + 'px'; n.style.maxHeight = Math.min(max, above) + 'px'; }
  }
  hideNote(force=false) {
    if (!force && this.root.classList.contains('legal-side')) return;
    const n = this.$('.rd-note');
    this.root.classList.remove('legal-side'); n.hidden = true;
    if (this.noteView?.kind==='footnote' || this.noteView?.kind==='mark') n.classList.remove('foot-view');
    if (this.noteView) { n.onclick = null; n.replaceChildren(); }
    this.noteView = null; this.noteTrail = [];
  }
  showPop(kind, rect, above) {
    const pop = this.$('.rd-pop');
    pop.hidden = false; this.popKind = kind;
    const R = this.root.getBoundingClientRect();
    const W = this.root.clientWidth, w = pop.offsetWidth, h = pop.offsetHeight;
    let left = (rect.left + rect.right) / 2 - R.left - w / 2;
    left = clamp(left, 8, W - w - 8);
    let top = above ? rect.top - R.top - h - 16 : rect.bottom - R.top + 12;
    if (above && top < 56) top = rect.bottom - R.top + 26;   // no room above: below, clear of the handle
    else if (!above && top + h > this.root.clientHeight - 80) top = rect.top - R.top - h - 12;
    const y = clamp(top, 56, Math.max(56, this.root.clientHeight - h - 84));
    pop.style.left = left + 'px'; pop.style.top = y + 'px';
    pop.style.setProperty('--cx', `${clamp((rect.left + rect.right) / 2 - R.left - left, 16, w - 16)}px`);
    pop.classList.toggle('below', y > rect.top - R.top);
    pop.classList.remove('in'); void pop.offsetWidth; pop.classList.add('in');
    this.hideNote();
  }
  hidePop() { const pop = this.$('.rd-pop'); if (pop) { pop.hidden = true; pop.classList.remove('slim', 'in', 'below'); } this.popKind = null; this.openMark = null; this.markPair = null; this.mainQuote = null; this.hideNote(); }
  // note: what the copied text leaves unsaid, said with it ('판례집 상·하 권은 확인하지 못했습니다')
  // A reading note, not an inferred citation. Unverified pagination stays explicitly PDF-relative.
  citationPage(first, last = first) {
    const offset = this.labelOff();
    const printed = Number.isInteger(offset) && first + 1 + offset > 0;
    const page = (n) => n + 1 + (printed ? offset : 0);
    const range = first === last ? String(page(first)) : page(first) + '–' + page(last);
    const where = (printed ? '' : 'PDF ') + range + '쪽';
    return {where, printed};
  }
  passage(text, first, last = first, fallback = '') {
    const {where, printed} = this.citationPage(first, last);
    const source = this.o.sourceLine ? this.o.sourceLine() : '';
    const line = [this.o.title, source || fallback, where].filter(Boolean).join(' · ');
    return {text:text.trim(), source:line, printed};
  }
  copyQuote(text, first, last = first) {
    if (!text || !text.trim()) return;
    const {source:line, printed} = this.passage(text,first,last);
    this.copy(text.trim() + '\n— ' + line, printed ? '출처 포함' : '출처 포함 · PDF 기준 쪽수');
  }
  copy(text, note = '') {
    const done = () => this.o.toast && this.o.toast(note ? `복사했습니다 · ${note}` : '복사했습니다', note ? 4200 : 2600);
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, () => this.copyFallback(text, done));
    else this.copyFallback(text, done);
  }
  copyFallback(text, done) {
    const t = el('textarea'); t.value = text; t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select();
    let ok = false;
    try { ok = document.execCommand('copy') === true; } catch (e) { ok = false; }
    t.remove();
    if (ok) done(); else this.copyByHand(text);
  }
  copyByHand(text) {   // the browser would not copy (refused, or said false): the words chosen in a small sheet, kept, to copy by hand
    if (this.dead) return;
    const box = el('div', 'rd-jump');
    box.innerHTML = `<div class="jump-card" role="dialog" aria-label="직접 복사"><p>자동으로 복사하지 못했습니다. 아래 글이 선택되어 있으니 직접 복사해 주세요.</p>
      <textarea class="copy-hand" readonly rows="5"></textarea><div class="jump-row copy-row"><button class="go">닫기</button></div></div>`;
    this.root.appendChild(box);
    const ta = box.querySelector('textarea'); ta.value = text;
    const close = () => box.remove();
    box.querySelector('.go').onclick = close;
    box.onclick = (e) => { if (e.target === box) close(); };
    box.onkeydown = (e) => { if (e.key === 'Escape') close(); };
    ta.focus(); ta.select();
  }

  /* ---------------- page indicator and jumps ---------------- */
  // (a page before the one printed 1 — a notice or a cover put before the paper — has no number of its own: 표지)
  label(n) { const o = this.labelOff(), v = n + 1 + (o == null ? 0 : o); return v >= 1 ? String(v) : '표지'; }
  unit() { return '쪽'; }   // printed or not, a page is 쪽, as in the shelf
  pageName(n) { const l = this.label(n); return l === '표지' ? l : l + this.unit(); }   // a page by itself, as a mark or a hit names it (표지, not 표지쪽)
  updateInd() {
    if (!this.pages.length) return;
    const c = this.current().page;
    // Reflow can move the reading line across a page boundary without a page turn.
    const {clientWidth, clientHeight} = this.scroller;
    const resized = this.indW !== clientWidth || this.indH !== clientHeight || this.indScale !== this.scale;
    this.indW = clientWidth; this.indH = clientHeight; this.indScale = this.scale;
    if (c !== this.lastPage) {
      if (!resized && this.ret && this.lastPage != null && performance.now() - (this.jumpT || 0) > 1200 && ++this.retWalk >= 3) this.dropRet();
      this.lastPage = c;
    }
    if (this.o.comparison) { this.o.onPage(c); this.refMarkPaint(); return; }
    const b = this.$('.rd-pg');
    const txt = `${this.label(c)} / ${this.label(this.N - 1)}${this.unit()}`;
    if (b.textContent !== txt) b.textContent = txt;
    // the same number in the tools' pill on phones (one floating thing there, not two): the page drawn in a box as wide as
    // the paper's longest, so the pill keeps its width from page to page
    const tp = this.$('.rd-tpg'), last = this.label(this.N - 1);
    const w = Math.max(last.length, this.label(0) === '표지' ? 4 : 0);
    const html = `<b style="min-width:${w}ch">${esc(this.label(c))}</b> / ${esc(last)}${this.unit()}`;
    if (tp && this.tpgHtml !== html) { this.tpgHtml = html; tp.innerHTML = html; }
  }
  jump() {   // a small sheet: type a page, or slide
    const off = this.labelOff() || 0;
    const unit = this.unit(), cur = this.current().page;
    const box = el('div', 'rd-jump');
    box.innerHTML = `<div class="jump-card"><p>${esc(this.label(0))}–${esc(this.label(this.N - 1))}${unit} 중</p>
      <div class="jump-row"><input type="number" inputmode="numeric" value="${cur + 1 + off}" min="${1 + off}" max="${this.N + off}"><span>${unit}</span><button class="go">이동</button></div>
      <p class="jump-err" role="alert" hidden></p>
      <input type="range" min="0" max="${this.N - 1}" value="${cur}">${(this.outline || []).length ? '<div class="jump-at"></div>' : ''}
      <label class="opt jump-fit"><input type="checkbox"${this.fitOn() ? ' checked' : ''}><span>여백 맞춤 <small>${this.fitText && !this.col ? '(이 문서는 쪽 전체로 보는 중)' : '(위아래·양옆 여백을 잘라 본문을 크게)'}</small></span></label></div>`;
    this.root.appendChild(box);
    const num = box.querySelector('input[type=number]'), rng = box.querySelector('input[type=range]');
    box.querySelector('.jump-fit input').onchange = (e) => this.setFitText(e.target.checked, e.target);
    // where the slider is, by the 목차: 'III. 공법상의 위험책임 · 346쪽' (the entry the reading line will be in once there;
    // on opening, the one it is in now)
    const at = box.querySelector('.jump-at');
    let shown = '';
    const sec = (idx, f) => {
      if (!at) return;
      const p = this.pages[idx], i = this.tocAt(idx, f != null ? f : p ? clamp(this.scroller.clientHeight * 0.3 / p.ch, 0, 1) : 0);
      const html = (i >= 0 ? `<span>${esc(this.outline[i].title)}</span><em>&nbsp;· ` : '<em>') + `${esc(this.pageName(idx))}</em>`;
      if (shown !== html) { shown = html; at.innerHTML = html; }
    };
    if (at) sec(cur, this.readingAt().f);
    const go = (idx) => { this.leave(); this.scrollToPage(clamp(idx, 0, this.N - 1), 0, false); };
    const err = box.querySelector('.jump-err');
    const lo = Math.max(1, 1 + off), hi = this.N + off;   // (the printed numbers there are)
    const wrong = () => {   // (a number out of range is said, and nothing moves: no quiet landing on the first or last page)
      err.textContent = off ? `인쇄 ${lo}~${hi}쪽 또는 PDF 1~${this.N}번째로 입력해 주세요` : `1~${this.N}쪽 사이로 입력해 주세요`;
      err.hidden = false; num.focus(); num.select();
    };
    num.addEventListener('input', () => { err.hidden = true; });
    const close = () => box.remove();
    num.focus(); num.select();
    rng.oninput = () => { num.value = Number(rng.value) + 1 + off; sec(Number(rng.value)); go(Number(rng.value)); };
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
    num.onkeydown = (e) => { if (e.key === 'Enter') box.querySelector('.go').click(); if (e.key === 'Escape') close(); };
    box.onclick = (e) => { if (e.target === box) close(); };
  }

  /* ---------------- actions ---------------- */
  action(a, b) {
    // (찾기 and the 목차·표시 panel are never open together: the one opened puts the other away — 찾기's words and hits are kept
    // and come back with it)
    // 읽기 화면: the paper's text set again for a screen (readview.js, loaded when first asked for)
    if (a === 'reading') { this.readView(); return; }
    if (a === 'search' && this.rv && this.rv.on) this.rv.close();   // (찾기 finds on the pages: back to them, at the same place)
    if (a === 'search') {
      this.setPanel(false); const f = this.$('.rd-find'); f.hidden = false;
      const i = f.querySelector('input'); i.focus(); i.select();
      if (this.findPaused) { this.findPaused = false; if (i.value.trim()) this.find(i.value); }
      return;
    }
    if (a === 'closefind') { this.$('.rd-find').hidden = true; this.resetFind(); return; }
    // the count of hits ('5 / 12') opens the list of them again — on a phone going to a hit puts the list away; open, it
    // shows the hit being looked at
    if (a === 'findlist') {
      const list = this.$('.rd-find-list');
      if (!this.hits || !this.hits.length) return;
      list.hidden = !list.hidden; this.findN();
      if (!list.hidden) { const cur = list.querySelector(`[data-hit="${this.hitI}"]`); if (cur) cur.scrollIntoView({ block: 'nearest' }); }
      return;
    }
    if (a === 'next' || a === 'prev') {
      const n = this.hits?.length, next = a === 'next';
      if (n) this.gotoHit(((this.hitI ?? (next ? -1 : 0)) + (next ? 1 : -1) + n) % n);
      return;
    }
    // (.rd.panel-open, 8차 계약: the 목차·표시 panel is open — the shell hides the tools and the page number under it)
    if (a === 'panel') { this.setPanel(this.$('.rd-panel').hidden); return; }
    if (a === 'share') { this.o.onShare && this.o.onShare(b); return; }
    if (a === 'jump') { this.jump(); return; }
    if (a === 'zin') this.zoomBy(1.2);
    if (a === 'zout') this.zoomBy(1 / 1.2);
  }

  async readView() {
    if (this.rvLoading) return;
    if (!this.rv) {
      this.rvLoading = true;
      try { const m = await import('./readview.js?v=617055b587'); if (this.dead) return; this.rv = new m.ReadView(this); }
      catch (e) { this.o.toast && this.o.toast(unreached({ code: navigator.onLine === false ? 'offline' : 'server' }, '읽기 화면을') || '읽기 화면을 열지 못했어요', 4200); return; }
      finally { this.rvLoading = false; }
    }
    this.clearSel(); this.hidePop(); if (this.walking) this.walkStop();
    if (!this.$('.rd-find').hidden) this.action('closefind');
    if (this.panelOver()) this.setPanel(false);
    this.rv.toggle();
  }
  // the 목차·표시 panel opened or closed: .rd.panel-open (and with-panel, as before) while it is open — under 1100 px the shell
  // hides the floating tools and the page number then, and the scrim beside it closes it; 찾기 is put away while it is open
  setPanel(open) {
    const pn = this.$('.rd-panel');
    if (!pn || this.dead) return;
    if (open && !this.$('.rd-find').hidden) {
      const f = this.$('.rd-find'); f.hidden = true;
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
    pn.hidden = !open;
    this.root.classList.toggle('with-panel', open); this.root.classList.toggle('panel-open', open);
    this.scrimFit();
    if (open) this.showTab(this.tab || 'toc', true);
  }
  // the panel lies over the pages (the CSS's own rule: max-width 1099 px) — then a 목차 or 표시 chosen in it closes it, and
  // the scrim beside it does; beside the pages (1100 px and wider) it stays
  panelOver() { return !!this.endCompare || matchMedia('(max-width: 1099px)').matches; }
  scrimFit() {
    const sc = this.$('.rd-scrim');
    if (sc) sc.hidden = !(this.root.classList.contains('panel-open') && this.panelOver());
  }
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
    if (!this.$('.rd-panel').hidden && this.tab === 'toc') this.showTab('toc');
  }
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
      if (pos <= n + f && pos >= best) { at = i; best = pos; }
    }
    return at;
  }
  // (center: the panel was just opened, or the tab chosen — the 지금 여기 entry is brought to the middle of the list, once,
  // without a glide; a list redrawn under an open panel stays where it was)
  showTab(t, center) {
    this.tab = t;
    for (const b of this.root.querySelectorAll('.rd-panel .seg button')) b.classList.toggle('on', b.dataset.tab === t);
    const box = this.$('.rd-panel-in');
    if (t === 'memos') { this.renderMemos(); this.loadMemos(); return; }
    if (t === 'toc') {
      const ol = this.outline || [];
      if (center) this.tocPin = null;
      // 지금 여기: the entry the reading line (as current() takes it, 30 % down) is in
      let here = -1;
      if (ol.length && this.pages.length) { const r = this.readingAt(); here = this.tocAt(r.page, r.f); }
      box.innerHTML = ol.length ? '<ol class="toc">' + ol.map((x, i) => `<li class="lv${Math.min(3, x.level || 1)}"><button data-toc="${i}"${i === here ? ' aria-current="true"' : ''}><span>${esc(x.title)}</span><em>${this.label(x.page)}</em></button></li>`).join('') + '</ol>'
        : '<p class="empty">이 문서에는 목차가 없습니다.</p>';
      const hb = center && here >= 0 && box.querySelector(`[data-toc="${here}"]`);
      if (hb) {   // (the list's own scroll only: scrollIntoView would move the reader's frames around it too)
        const r = hb.getBoundingClientRect(), k = box.getBoundingClientRect();
        box.scrollTop += r.top - k.top - (box.clientHeight - r.height) / 2;
      }
    } else if (t === 'view') {
      // 보기: how the pages are shown, kept on this device (여백 맞춤 is in the page sheet too)
      const opt = (k, on, name, note, dis) => `<label class="opt vopt"><input type="checkbox" data-view="${k}"${on ? ' checked' : ''}${dis ? ' disabled' : ''}><span><b>${name}</b><small>${note}</small></span></label>`;
      box.innerHTML = `<div class="vset" role="group" aria-label="보기">
        ${opt('fit', this.fitOn(), '여백 맞춤', this.fitText && !this.col ? '이 문서는 본문 폭을 찾지 못해 쪽 전체로 봅니다' : '위아래·양옆 여백을 잘라 본문을 크게')}
        ${opt('paper', this.paper, '종이색', '흰 바탕 대신 눈부심이 덜한 미색 종이로')}
        ${opt('contrast', this.contrast, '대비', '흐린 회색 글자와 가는 획을 더 진하게')}
      </div>`;
    } else {
      const ms = this.listMarks().sort(readOrder);
      this.$('.rd-panel .seg [data-tab="marks"]').textContent = ms.length ? `표시 ${ms.length}` : '표시';
      box.innerHTML = ms.length ? '<ul class="mlist">' + ms.map((m) => `<li><button data-mark="${m.id}"><i class="${m.kind === 'ul' ? 'uw' : 'sw'}" style="--c:${m.color}"></i><span>${esc(m.text)}</span><em>${this.pageName(m.p)}</em></button></li>`).join('') + '</ul>'
        : `<p class="empty">아직 표시가 없습니다.<br>형광펜이나 밑줄을 켜고 글자 위를 드래그하세요.${this.marks().length ? '<br><small>주황 형광펜(가볍게)은 표시로 세지 않습니다.</small>' : ''}</p>`;
      if (ms.length) box.insertAdjacentHTML('beforeend', '<div class="mfoot"><button type="button" class="btn ghost" data-copyall>모두 복사</button><span class="sp"></span><button type="button" class="btn ghost danger" data-clear>표시 모두 지우기</button></div>');
    }
  }
  // 지금 여기 kept true while the 목차 stays open (beside the pages): moved when the reading rests, the list not drawn again (nothing
  // in it moves; its own scroll only when the entry has left its view). An entry chosen is marked at once and held there until
  // the reader is moved away from where that jump came to rest (the end of a paper may stop it short of the entry).
  markHere(pin, top) {
    const panel = this.$('.rd-panel');
    if (!panel || panel.hidden || this.tab !== 'toc' || !(this.outline || []).length) return;
    if (pin != null) this.tocPin = { i: pin, top: top == null ? this.scroller.scrollTop : top };
    else if (this.tocPin && Math.abs(this.scroller.scrollTop - this.tocPin.top) > 4) this.tocPin = null;
    let here = this.tocPin ? this.tocPin.i : -1;
    if (!this.tocPin && this.pages.length) { const r = this.readingAt(); here = this.tocAt(r.page, r.f); }
    const box = this.$('.rd-panel-in'), old = box.querySelector('.toc [aria-current]'), nb = here >= 0 ? box.querySelector(`.toc [data-toc="${here}"]`) : null;
    if (old === nb) return;
    if (old) old.removeAttribute('aria-current');
    if (!nb) return;
    nb.setAttribute('aria-current', 'true');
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
  }
  memoAnchor(range) {
    if (!range) { const at = this.current(); return {p:at.page,end:at.page,y:at.y,quote:''}; }
    const ms = this.marksFromRange(range, 'hl', '', false);
    if (!ms.length) return null;
    const quote = this.rangeCopy(range).trim();
    if (!quote) return null;
    if (quote.length > 6000) { this.o.toast?.('한 번에 6,000자 이내의 문장을 선택해 주세요'); return null; }
    return {p:ms[0].p,end:ms[ms.length-1].p,y:ms[0].rects[0][1],rect:ms[0].rects[0],quote};
  }
  memoText(m) {
    const source = this.passage(m.quote || '',m.p,m.end).source;
    return [...(m.topics?.length ? ['주제: '+m.topics.join(', ')] : []), '내 메모: '+m.body, ...(m.quote ? ['원문: '+m.quote] : []), '출처: '+source].join('\n');
  }
  renderMemos() {
    const box = this.$('.rd-panel-in');
    if (!this.memoKey()) { box.innerHTML = '<p class="empty">이 문서에서는 메모를 사용할 수 없습니다.</p>'; return; }
    const ms = (this.memos || []).slice().sort((a,b)=>a.p-b.p || a.y-b.y || a.created-b.created);
    box.innerHTML = `<div class="rm-head"><button type="button" class="btn primary" data-memo="new">+ 현재 위치 메모</button>
      <p><span data-notebook-status>${esc(this.o.notebookInfo?.()||'이 브라우저에만 저장')}</span> · 로그아웃하면 이 기기의 메모가 지워집니다.</p></div>
      ${!this.memoReady ? (this.memoError ? '<p class="empty">메모를 불러오지 못했습니다.</p><button class="btn ghost" data-memo="retry">다시 불러오기</button>' : '<p class="empty">메모를 불러오는 중…</p>') : ms.length ? `<div class="rm-list">${ms.map(m=>`<article class="rm-card" data-mid="${esc(m.id)}">
        <button type="button" class="rm-loc" data-memo="go" aria-label="원문 위치로 이동">${esc(this.citationPage(m.p,m.end).where)} ↗</button>
        ${m.conflict?'<span class="rm-tags">충돌 사본</span>':''}<div class="rm-body">${esc(m.body)}</div>
        ${m.topics?.length ? '<div class="rm-tags">'+m.topics.map(x=>'<span>'+esc(x)+'</span>').join('')+'</div>' : ''}
        ${m.quote ? `<blockquote class="rm-quote">${esc(m.quote)}</blockquote>` : ''}
        <div class="rm-actions"><button data-memo="edit">수정</button><button data-memo="copy">복사</button><button data-memo="delete">삭제</button></div></article>`).join('')}</div>
        <div class="rm-foot"><button class="btn ghost" data-memo="copyall">모두 복사</button><button class="btn ghost" data-memo="export">텍스트 저장</button></div>` : '<p class="empty">문장을 선택해 메모를 남기거나 현재 위치에 메모를 추가하세요.</p>'}`;
  }
  async memoPanelClick(b) {
    const op = b.dataset.memo;
    if (op === 'retry') { this.memoError=false; this.renderMemos(); await this.loadMemos(); return; }
    if (op === 'new') { this.editMemo(this.memoAnchor()); return; }
    const m = this.memos?.find(x=>x.id===b.closest('[data-mid]')?.dataset.mid);
    if (op === 'copyall' || op === 'export') {
      const text = (this.memos || []).slice().sort((a,b)=>a.p-b.p || a.y-b.y).map(x=>this.memoText(x)).join('\n\n────────\n\n');
      if (!text) return;
      if (op === 'copyall') { this.copy(text); return; }
      const a = el('a'), url = URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));
      a.href=url; a.download=((this.o.title || '논문').replace(/[\\/:*?"<>|]/g,'_').slice(0,100))+'-연구메모.txt';
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(url),30000); return;
    }
    if (!m) return;
    if (op === 'go') { this.leave(); if (this.panelOver()) this.setPanel(false); this.scrollToPage(m.p,m.y,false,m.rect); return; }
    if (op === 'copy') { this.copy(this.memoText(m)); return; }
    if (op === 'edit') { this.editMemo(m); return; }
    if (op === 'delete' && confirm('이 메모를 삭제할까요?')) {
      try {
        this.memos = await memoStore.changeReadingMemo(this.memoKey(),m.id,null,m.rev);
        this.o.onNotebookChange?.();
        if (!this.dead) { this.refreshMemos(); this.o.toast?.('메모를 삭제했습니다'); }
      } catch(e) { this.memoReady=false; await this.loadMemos(); this.o.toast?.('삭제하지 못했습니다. 메모를 다시 확인해 주세요',5000); }
    }
  }
  async editMemo(anchor) {
    if (!anchor || this.memoDialog || !this.memoKey()) return;
    const old = anchor.id ? anchor : null;
    this.clearSel(); this.hidePop();
    const d = this.memoDialog = el('dialog','rm-dialog');
    d.setAttribute('aria-label',old ? '연구 메모 수정' : '연구 메모 추가');
    d.innerHTML = `<form><div class="rm-dhead"><strong>${old?'메모 수정':'연구 메모'}</strong><span>${esc(this.citationPage(anchor.p,anchor.end).where)}</span></div>
      ${anchor.quote ? `<div class="rm-excerpt"><span>선택한 원문</span><blockquote>${esc(anchor.quote)}</blockquote></div>` : ''}
      <label>연구 주제 (쉼표로 구분, 최대 5개)<input name="topics" maxlength="410" placeholder="예: 영장주의, 선거관리" autocomplete="off"></label>
      <label>내 메모<textarea name="body" rows="6" maxlength="4000" placeholder="논점, 반론, 확인할 근거…" required></textarea></label>
      <p class="rm-local"><span data-notebook-status>${esc(this.o.notebookInfo?.()||'이 브라우저에만 저장')}</span> · 책장의 메모 메뉴에서 백업할 수 있습니다.</p>
      <p class="rm-error" role="alert" hidden></p><div class="rm-dfoot"><button type="button" class="btn ghost" data-cancel>취소</button><button class="btn primary" type="submit">저장</button></div></form>`;
    this.root.appendChild(d);
    const form=d.querySelector('form'), body=form.elements.body, topics=form.elements.topics, error=d.querySelector('.rm-error'), save=form.querySelector('[type="submit"]');
    let asCopy=false;
    body.value=old?.body || '';
    topics.value=(old?.topics || []).join(', ');
    const discard = () => {
      if (save.disabled) return;
      if ((body.value !== (old?.body || '') || topics.value !== (old?.topics || []).join(', ')) && !confirm('저장하지 않은 메모를 버릴까요?')) return;
      d.close();
    };
    d.querySelector('[data-cancel]').onclick=discard;
    d.addEventListener('cancel',e=>{e.preventDefault();discard();});
    d.addEventListener('close',()=>{d.remove(); if(this.memoDialog===d)this.memoDialog=null;},{once:true});
    form.onsubmit=async e=>{
      e.preventDefault();
      if(save.disabled || !body.value.trim()) return;
      error.hidden=true; save.disabled=true;
      const now=Date.now(), id=asCopy?uid():(old?.id || uid());
      // Version 1 backups and notebook sync require a category. Retain legacy values on edit.
      const item={...anchor,id,category:old?.category ?? memoStore.MEMO_CATEGORIES[0],body:body.value.trim(),topics:memoStore.memoTopics(topics.value),fileTitle:String(this.o.title||old?.fileTitle||'').slice(0,500),created:old?.created || now,updated:Math.max(now,old?.updated||0),rev:uid()};
      try {
        if(asCopy){item.originId=old.originId||old.id;item.conflict=true;item.created=now;}
        this.memos=await memoStore.changeReadingMemo(this.memoKey(),id,item,asCopy?null:(old?.rev || null));
        this.o.onNotebookChange?.();
        this.memoReady=true;
        if(!this.dead){d.close();this.refreshMemos();this.o.toast?.('메모를 저장했습니다 · 이 기기');}
      } catch(e) {
        if(e?.message==='memo-conflict'){this.memoReady=false;this.loadMemos();if(old){asCopy=true;save.textContent='사본으로 저장';}}
        error.textContent=e?.message==='memo-conflict'?'원래 메모가 변경되었거나 삭제되었습니다. 작성 중인 내용은 사본으로 저장할 수 있습니다.':'저장하지 못했습니다. 입력 내용은 유지됩니다. 다시 시도해 주세요.';
        error.hidden=false; save.disabled=false;
      }
    };
    d.showModal();
    body.focus();
  }

  panelClick(e) {
    const mb = e.target.closest('[data-memo]'); if (mb) { this.memoPanelClick(mb); return; }
    if (e.target.closest('[data-clear]')) { this.erase('all'); return; }
    if (e.target.closest('[data-copyall]')) {
      const ms = this.listMarks().sort(readOrder);
      const header = [this.o.title, this.o.sourceLine?.()].filter(Boolean).join(' · ');
      this.copy([header, '', ...ms.map((m) => `${this.citationPage(m.p).where}  ${m.text}`)].join('\n'));
      return;
    }
    const t = e.target.closest('[data-toc]');
    // (in 읽기 화면, an entry or a mark chosen goes to its place there)
    if (this.rv && this.rv.on && (t || e.target.closest('[data-mark]'))) {
      const x = t ? this.outline[Number(t.dataset.toc)] : this.allMarks.find((m) => m.id === e.target.closest('[data-mark]').dataset.mark);
      if (x) { const n = t ? x.page : x.p, f = t ? (x.yf != null ? x.yf : x.y && this.pages[x.page] ? x.y / this.pages[x.page].h : 0) : x.rects[0][1]; if (n != null) this.rv.goTo(n, f); }
      if (this.panelOver()) this.setPanel(false);
      return;
    }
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

  /* ---------------- find in this document ---------------- */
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
  async find(q, preferPage) {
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
    n.textContent = more ? `${FIND_MAX}곳 넘음` : hits.length ? `${hits.length}곳` : '없음';
    list.innerHTML = hits.slice(0, 200).map((h, i) => `<button data-hit="${i}"><em>${this.pageName(h.page)}</em><span>…${esc(h.snip)}<mark>${esc(h.word)}</mark>${esc(h.after)}…</span></button>`).join('');
    if (hits.length > 200) list.insertAdjacentHTML('beforeend', `<p class="rd-find-more" style="padding:10px 14px;font-size:13px;color:var(--faint)">${more ? `${FIND_MAX}곳이 넘어` : `${hits.length}곳 가운데`} 앞 200곳만 보입니다</p>`);
    // An asynchronous scan can finish in the middle of a Pencil stroke.
    // Keep the hits available without moving or covering the active page.
    const editing = this.drag || this.press || this.two;
    list.hidden = !hits.length || !!editing;
    this.findN();
    for (const p of this.pages) if (p.tl) this.paintHits(p);
    if (hits.length && !editing) {
      const start = preferPage != null ? Math.max(0, hits.findIndex((h) => h.page >= preferPage)) : Math.max(0, hits.findIndex((h) => h.page >= this.current().page));
      this.gotoHit(start, true);
    }
  }
  findN() {   // the count's name for a screen reader, and whether it can open the list
    const n = this.$('.rd-find-n'), list = this.$('.rd-find-list'), k = (this.hits || []).length;
    n.disabled = !k;
    if (k) { n.setAttribute('aria-label', `검색 결과 ${this.hitsMore ? k + '곳 넘게' : k + '곳'} ${list.hidden ? '보기' : '닫기'}`); n.setAttribute('aria-expanded', String(!list.hidden)); }
    else { n.removeAttribute('aria-label'); n.removeAttribute('aria-expanded'); }
  }
  gotoHit(i, keepList) {
    const h = this.hits[i]; if (!h) return;
    this.leave();
    this.cancelFoot();
    this.hitI = i;
    this.$('.rd-find-n').textContent = `${i + 1} / ${this.hits.length}${this.hitsMore ? '+' : ''}`;
    if (!keepList || innerWidth < 900) this.$('.rd-find-list').hidden = true;
    this.$('.rd-find-list').querySelectorAll('[data-hit]').forEach((x) => { if (Number(x.dataset.hit) === i) x.setAttribute('aria-current', 'true'); else x.removeAttribute('aria-current'); });
    this.findN();
    this.scrollToPage(h.page, 0, false);
    this.root.querySelectorAll('.hit.cur').forEach((x) => x.classList.remove('cur'));
    const sc = this.scroller, top = sc.scrollTop, left = sc.scrollLeft, scale = this.scale;
    // The text layer may paint late. Never recenter under a finger or a
    // Pencil, after a manual pan, or once another jump has taken precedence.
    this.hitTimer = setTimeout(() => {
      if (this.dead || this.hits?.[i] !== h || this.hitI !== i || this.scale !== scale ||
          this.drag || this.press || this.two || Math.abs(sc.scrollTop - top) > 2 || Math.abs(sc.scrollLeft - left) > 2) return;
      const target = this.markCur(this.pages[h.page], i);
      if (target) {
        const r = target.getBoundingClientRect(), s = sc.getBoundingClientRect();
        const x = this.columnForBox(sc.scrollLeft + r.left - s.left, r.width);
        if (x != null) sc.scrollLeft = x;
        sc.scrollTop += (r.top - s.top) - s.height * 0.35;
      }
    }, 300);
  }
  // a page's hits, as find() counts them: in the letters of pageText (analyze.pageTextParts — no running head or foot, no
  // raised note marker), in its order; each hit's boxes carry its number on the page (data-h), and a box out of sight (cut
  // off by 여백 맞춤) is not drawn. A scanned page's words (OCR) are searched as laid.
  pageHits(p) {
    if (!p.tl || !p.spans || !p.items || !this.A || !this.A.pageTextParts) return null;
    const parts = this.A.pageTextParts(p.items, this.stats || undefined);
    if (!parts) return null;
    let T = ''; const at = [];
    for (const [k, a, b] of parts) {
      const s = p.items.items[k].s;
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
  // the boxes of hit i (find()'s numbering) on its page: the hit with its place among the page's hits — or, should the
  // page's letters not be quite those find() read (a paper's index made by an older reading), the one whose words before it
  // are find()'s — marked as the current one; null when it has none on the page (out of sight)
  markCur(p, i) {
    const h = this.hits[i]; if (!h || !p) return null;
    const nth = this.hits.slice(0, i).filter((x) => x.page === h.page).length, total = this.hits.filter((x) => x.page === h.page).length;
    let want = nth;
    const ph = p.hitList;
    if (ph && ph.length !== total) {
      const tail = (t) => squeeze(t).flat.slice(-12), mine = tail(h.snip);
      let best = -1, bs = -1;
      ph.forEach((x, n) => { const o = tail(x.snip); let k = 0; while (k < o.length && k < mine.length && o[o.length - 1 - k] === mine[mine.length - 1 - k]) k++; const sc = k * 100 - Math.abs(n - nth); if (sc > bs) { bs = sc; best = n; } });
      if (best >= 0) want = best;
    }
    let target = null;
    p.el.querySelectorAll('.hit').forEach((x) => { const on = Number(x.dataset.h) === want; x.classList.toggle('cur', on); if (on && !target) target = x; });
    return target;
  }

  get stuckCount() { return stuck; }   // (the watchdog's count, wire(): no UI — window.rd?.stuckCount)
  destroy() {
    if (this.dead) return;
    this.cancelTabDrag?.(); this.cancelColorDrag?.();
    clearTimeout(this.tabClickTimer);
    this.cancelFoot();
    this.noteView = null; this.noteTrail = [];
    // Resolve a completed stroke before removing its PDF text layer. Do
    // not persist an unfinished preview when switching tabs mid-stroke.
    if (this.interruptDrag) this.interruptDrag(true);
    else this.stopDragFrames();
    this.dead = true;
    this.clearFlash();
    if (this.wheelZoom?.frame != null) cancelAnimationFrame(this.wheelZoom.frame);
    this.wheelZoom = null;
    document.removeEventListener('visibilitychange', this.onReaderHidden);
    if (this.onDetachedCaptureLoss) document.removeEventListener('lostpointercapture', this.onDetachedCaptureLoss, true);
    for (const t of ['pointerup','pointercancel']) document.removeEventListener(t, this.onLift, true);
    for (const t of ['blur','pagehide']) window.removeEventListener(t, this.onBlur);
    this.endCompare?.();
    if (this.rv) this.rv.destroy();
    clearTimeout(this.findT); clearTimeout(this.hitTimer); this.findRequest = null;
    clearTimeout(this.posT); clearTimeout(this.fadeT); clearTimeout(this.cjT); clearTimeout(this.pairTimer);
    try { this.coverTask?.cancel(); } catch {}
    if (this.endNear) this.endNear.disconnect();
    if (this.endSeen) this.endSeen.disconnect();
    if (this.ro) this.ro.disconnect();
    document.removeEventListener('keydown', this.onKey);
    document.removeEventListener('pointerdown', this.onDocDown, true);
    document.removeEventListener('touchend', this.onTouchGone, true); document.removeEventListener('touchcancel', this.onTouchGone, true);
    for (const t of ['touchstart', 'touchend', 'touchcancel']) document.removeEventListener(t, this.onTouchCount, true);
    for (const t of ['touchend', 'touchcancel', 'pointerup']) document.removeEventListener(t, this.onAllUp, true);
    clearTimeout(this.restT); this.endPress(); this.loupeOff();
    if (this.lp?.cv) this.lp.cv.width = this.lp.cv.height = 0;
    for (const p of this.pages) {
      this.release(p);
      if (p.snap) this.dropSnapshot(p);
      try { p.pdfPage && p.pdfPage.cleanup(); } catch (e) { /* ignore */ }
    }
    if (this.coverUrl) URL.revokeObjectURL(this.coverUrl);
    if (this.endUrl) URL.revokeObjectURL(this.endUrl);
    this.painted();
    this.root.remove();
  }
}

// a citation of an article as it read before a 전부개정: { name (the law then), date, now, kind: 'rename' | 'same' } or null.
// ref.old is laws.scan's note: '정치자금에관한법률: 2005. 8. 4. 전부개정 전' (a name a 전부개정 replaced), or the paper's own
// '(2009. 2. 6. 법률 제9432호로 전부 개정되기 전의 것)'
function wholeOld(r) {
  const o = String((r && r.old) || '').trim();
  if (!o) return null;
  const nm = /^([^:]+?):\s*(.*)$/.exec(o);
  const ol = nm && typeof lawsMod.oldLaw === 'function' ? lawsMod.oldLaw(nm[1]) : null;
  if (ol && ol.whole && !ol.gone) return { name: ol.name, date: ol.date || '', now: ol.now || r.law, kind: 'rename' };
  if (ol) return null;   // (renamed only: the numbers stay — today's article, said so)
  if (!/전부\s*개정/.test(o)) return null;
  const d = /((?:19|20)\d{2})\s*[.년]\s*(\d{1,2})\s*[.월]\s*(\d{1,2})/.exec(o);
  return { name: r.law, date: d ? `${d[1]}. ${Number(d[2])}. ${Number(d[3])}.` : '', now: r.law, kind: 'same' };
}
// the words of the sentence a citation stands in, for finding the article that took an old one's place ('기부', '정치자금',
// '수수'): Korean words of two letters or more, their endings (조사) taken off, the law's own name and the words every
// article has left out
const CITE_STOP = new Set(['법률', '조문', '규정', '경우', '이하', '관한', '대한', '따른', '따라', '의하여', '위반', '처벌', '해당', '같은', '이러한', '그러나', '또한', '있는', '없는', '것이', '것은', '하는', '한다', '이다', '있다', '없다', '된다', '및', '등']);
export function citeWords(ctx, names = []) {
  const skip = new Set(names.filter(Boolean).map((n) => String(n).replace(/\s/g, '')));
  const out = [];
  for (const m of String(ctx || '').matchAll(/[가-힣]{2,}/g)) {
    let w = m[0].replace(/(?:으로|에서|에게|에는|이나|이라|이며|이고|하여|하는|되는|된|한|은|는|이|가|을|를|의|에|와|과|도|로)$/, '');
    if (w.length < 2 || CITE_STOP.has(w) || [...skip].some((n) => n.includes(w) || w.includes(n)) || /^제\d*/.test(w)) continue;
    if (/(?:개정|제정|폐지|시행|공포)$/.test(w) || /(?:하였|했|되었|됐|하며|하고|는데|으며|였다|한다|된다|있다|없다)/.test(w)) continue;   // (the history and the verbs say nothing of the article)
    if (!out.includes(w)) out.push(w);
    if (out.length >= 10) break;
  }
  return out;
}

// a passage sent to 다듬기: the page's lines run together again as the paragraphs they were. A line ends a paragraph when it
// ends a sentence and falls short of the passage's full lines (a single line break is the page's, not the author's); an
// empty line ends one too. Each paragraph is then joined as 복사 joins lines (Korean syllables meeting at a line's end are
// one word, anything else meets across a space, a word broken at a hyphen is mended) — so what is polished is the prose,
// paragraph by paragraph, not the page's layout.  lines: the visual lines; join(lines) → one paragraph's text
export function polishText(lines, join = (ls) => ls.join(' ')) {
  // (a line that ends in a space keeps it for the join: '선거 ' + '운동' is two words, as 복사 has them; the tests read it trimmed)
  const ls = (lines || []).map((l) => String(l || '').replace(/[ \t\u00a0\u3000]+/g, ' ').replace(/^ /, ''));
  const lens = ls.map((l) => l.trim()).filter(Boolean).map((l) => [...l].length).sort((x, y) => x - y);
  const wide = lens.length >= 3 ? lens[Math.floor(lens.length * 0.75)] : 0;   // (a full line: the passage's longer lines)
  const out = [];
  let cur = [];
  const flush = () => { if (cur.length) { const t = join(cur).trim(); if (t) out.push(t); cur = []; } };
  for (let i = 0; i < ls.length; i++) {
    const l = ls[i].trim();
    if (!l) { flush(); continue; }
    cur.push(ls[i]);
    const ends = /(?:[.?!。．]|[.?!]["”’」』)\]])$/.test(l), short = wide && [...l].length < wide * 0.8;
    if (ends && short) flush();
  }
  flush();
  return out.join('\n\n');
}

let stuck = 0;   // (12.13) gestures the watchdog let go (wire(), onAllUp), for all readers of this page
let ocrMeasure = null;
// a page's words as analyze reads them, without text set across or up the page (a download stamp along the margin is no
// edge of the text): r is pageItems()'s { page, textContent, pdfPage }
function upright(pdfjs, r) {
  const vt = r.pdfPage.getViewport({ scale: 1 }).transform, tis = r.textContent.items.filter((it) => 'str' in it);
  const items = r.page.items.filter((it, k) => { const t = tis[k] && pdfjs.Util.transform(vt, tis[k].transform); return t && t[0] > 0 && Math.abs(t[1]) <= t[0] * 0.05; });
  return { ...r.page, items };
}
// no answer: the internet is off, or it is on and the shelf's server is down ('server' from cases.js and laws.js; an 'offline'
// while the device is online is the server too) — said as app.js says it
function unreached(e, what) {
  const c = e && e.code;
  if (c !== 'offline' && c !== 'server') return '';
  return c === 'offline' && navigator.onLine === false ? `인터넷에 연결되면 ${what} 볼 수 있습니다.` : '책장 서버에 연결할 수 없습니다. 잠시 뒤 다시 눌러 보세요.';
}
const FIND_MAX = 999;   // 찾기 keeps at most this many hits
// every box of B lies within a box of A on the same line (A covers B)
function covers(A, B) {
  const e = 0.004;
  return B.every((r) => A.some((q) => {
    const top = Math.max(q[1], r[1]), bot = Math.min(q[1] + q[3], r[1] + r[3]);
    return bot - top >= 0.6 * Math.min(q[3], r[3]) && q[0] <= r[0] + e && q[0] + q[2] >= r[0] + r[2] - e;
  }));
}

// text without white space, with a map back to positions in the original
function squeeze(t) {   // (hanja read in Hangul, as 찾기 compares them)
  const han = HAS_HAN.test(t), src = han ? searchForm(t) : t;
  let flat = ''; const map = [];
  for (let i = 0; i < t.length; i++) if (!/\s/.test(t[i])) { flat += src[i].toLowerCase(); map.push(i); }
  return { flat, map, han };
}
