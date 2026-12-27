// 책장 (app.js's part): a 한글 file (.hwp, .hwpx) read, changed and put back. hwpfile.js reads and writes it; here it is drawn
// as pages on paper (its fonts, sizes, tables, pictures; each page's notes at its foot) and edited in place.
// One contenteditable holds a whole section, so the arrows, a selection and composing Korean are the browser's own. Typing
// inside a paragraph is left to the browser and read back into the model; whatever crosses paragraphs (Enter, a deletion over
// several, a paste) is done on the model and drawn from it. The sheets lie behind the text, which only leaves room for what
// stands between two pages: a paragraph's lines are never cut into pieces (layout()).
// What is changed is kept on this device as it is typed; 저장 puts a new file on the shelf and the one before it in the trash.
import * as api from './api.js';
import * as store from './store.js';
import { pdfkit, $, esc, el, noNet, unreached, noteGone, I, S, fileById } from './app.js';
import { openHwp, edit, split, real, merge, cut, typed, shown, visible, lookAt, walk, notesOf, counted, OBJ, setChar, setPara, setBreak, removeAt, insertNote, insertTable, addRow, addCol, delRow, delCol, fitTable, textOf, allIn, slice, paste, pages, margins, restamp, splitSection, joinSection } from './hwpfile.js';
import { FACES, LATIN, STAND, drawnBy, shownFace, spacing } from './hwpfaces.js';
import { blankHwpx } from './hwpxkit.js';
import { renderBg } from './app-draw.js';
import { takeIndex } from './app-list.js';
import { judged, caseName } from './app-paper-info.js';
import { REST } from './app-places.js';
import { uiGet, uiSet } from './app-prefs.js';
import { getBytes } from './app-reading.js';
import { isIOS } from './app-settings.js';
import { saveFile } from './app-share.js';
import { toast, confirmBox, menu, sheet } from './app-ui.js';
import { wipCarry } from './app-wip.js';
import { dayOf, judgmentOf } from './judgment.js';
import { extractCitations, checkNotes, citeText, citeMeta, reportText } from './doccheck.js';

const CSS_PX = 96 / 72, px = (pt) => (pt * CSS_PX).toFixed(2), hu = (n) => n / 100;   // (한글's unit: 1/100 pt)
const DRAFT = 'hwp:draft:', PLACE = 'hwp:place:', ZOOM = 'hwp:size', CHECK = 'hwp.check', KEEP_MS = 2500, KEEP_MAX = 15000, KEEP_BIG = 8;   // kept so long after the last stroke, and at the longest while the typing goes on
// a large document pays more for a keeping: 500 문단 or 1 MB and up, in proportion, up to eight times as long
const keepScale = (paras = 0, bytes = 0) => Math.min(KEEP_BIG, Math.max(1, paras / 500, bytes / (1024 * 1024)));
export { keepScale };
const CONFLICT = ' (충돌 사본)';   // (as drafts.js copyOf names a draft saved over another device's)
// a name for a copy saved beside the file another device has saved meanwhile: the suffix before the extension, numbered if taken
export function conflictName(name, taken = []) {
  const m = /^(.*?)(\.hwpx?)$/i.exec(name || '') || [null, name || '문서', ''], stem = m[1] || '문서', ext = m[2] || '';
  const base = stem.endsWith(CONFLICT) ? stem : stem + CONFLICT, has = new Set(taken); let out = base + ext, n = 2;
  while (has.has(out)) out = `${base} ${n++}${ext}`;
  return out;
}
// whether another device saved the file this one has open: the file it was opened from is in the trash, or a later file of the same name stands in its folder
function clashing(old, name, folder) {
  if (!old) return false; if (old.trashed) return true;
  const here = folder ?? null, files = (S.index && S.index.files) || [];
  return files.some((f) => f.id !== old.id && !f.trashed && f.name === name && (f.folder ?? null) === here && (f.added == null || old.added == null || f.added > old.added));
}
// what a paste from another program leaves behind: a table, shapes or a note the editor keeps as letters only
const NOTE_MARK = /(?:\[\d{1,3}\]|\d{1,3}\))/;
const noteTextOf = (a) => (a && a.lists || []).map((l) => [...walk(l)].map((p) => p.c.replace(/\uFFFC/g, '')).join('\n')).join('\n').trim();   // (a note's words, its number left out)
export function pasteLost(html = '', text = '') {
  if (html && /<(?:table|thead|tbody|tr|td|th|sup|sub|img|ul|ol|li|h[1-6]|a|font)\b|<(?:b|strong|i|em|u|s|strike)\b|\bstyle\s*=\s*["'][^"']*:[^"']*["']/i.test(html)) return '서식·표·각주 없이 글자만 붙였습니다.';
  const m = NOTE_MARK.exec(text || '');
  if (m && text.indexOf(m[0], m.index + m[0].length) >= 0) return '서식·표·각주 없이 글자만 붙였습니다.';   // (a note's mark in the text, and its number again where the note stands)
  return '';
}
// what is not saved yet, on this device; where that has no room for it (or a private window takes none), here for as long as the page stands
const spare = new Map(), draftOf = (id) => spare.get(id) || store.get('kv', DRAFT + id).catch(() => null), dropDraft = (id) => { spare.delete(id); S.written.delete(id); return store.del('kv', DRAFT + id).catch(() => {}); };
addEventListener('beforeunload', (e) => { if (spare.size) e.preventDefault(); });
let late = null;   // the last keeping of a document that was closed: what is opened next waits for it
const MYEONG = /바탕|명조|궁서|순명|신명|Batang|Myung|Serif|Times/i;
const named = (f) => `"${f.replace(/["\\;{}<>\u0000-\u001f]/g, '')}"`;
const FAMILY = { a: '"Lab Myeongjo A",var(--hw-serif)', b: '"Lab Myeongjo B",var(--hw-serif)', serif: 'var(--hw-serif)', sans: 'var(--hw-sans)' };   // (hwpfaces.js by; the first two: /fonts/hwp/)
document.head?.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: '/fonts/hwp/hwp.css?v=ad80ce1121' }));   // (its own digest: test-hwpfile.mjs)
const standing = (f) => drawnBy(f || '') || { by: !f || MYEONG.test(f) ? 'serif' : 'sans', w: 400, em: null };
// a font this device has not is drawn in one near it, each letter as far from the next, and each blank as wide, as in 한글: a line
// holds as much here as there, and a heading drawn together in the file does not run into itself
const pen = document.createElement('canvas').getContext('2d'), met = new Map();
const own = (f) => { if (!met.has(f)) { const w = (g, t = '가나다 Wim.') => { pen.font = `100px ${g}`; return pen.measureText(t).width; }; met.set(f, ['monospace', 'serif'].some((g) => w(`${named(f)}, ${g}`) !== w(g)) && [w(named(f), '가') / 100, w(named(f), ' ') / 100]); } return met.get(f); };   // [how wide its 한글 and its blank are], or false
const face = (c) => `${c.latin && (/^Times/.test(c.latin) || own(c.latin)) ? named(c.latin) + ',' : ''}${c.font ? named(c.font) + ',' : ''}${FAMILY[standing(c.font).by]}`;
const spaced = (c) => { const d = standing(c.font), had = c.font && own(c.font); return spacing(had ? had[0] : d.em ?? 0.97, had || STAND[d.by], (c.wide || 100) / 100, (c.sp || 0) / 100).map((n) => +n.toFixed(3)); };
const NILS = /[\u200b\ufeff\r]/g;   // (letters that show nothing: a file's own stay in it, and here one holds the place of what is typed next)
const stands = (p, k) => !!p.at[k] && p.at[k].k !== 'ch', some = (r) => r.cross || r.a.i !== r.z.i || !!r.z.all;
const OVER = '.sheet-wrap, .ask, .menu-wrap';   // (what stands over the document)
const LINE = '.hw-p:not(.hw-none)', elementOf = (n) => (n.nodeType === 1 ? n : n.parentNode), inLine = (n) => !!elementOf(n).closest('.hw-p');
const unmeasured = (b) => { if (b) b._m = b._h = null; };   // (as tall as it was no more: to be measured again)
const under = (p) => p.at.filter((a) => a && !shown(a) && a.k !== 'hid');
const noteOf = (a) => a && a.k === 'note';
const alike = (a, b) => a.start === b.start && a.hide === b.hide && a.num === b.num && ['heads', 'foots'].every((k) => a[k].length === b[k].length && a[k].every((x, i) => x.lists === b[k][i].lists));   // (what stands on every page)
const once = (parts) => { const by = new Map(); for (const p of parts) { const q = by.get(p.l); if (q) q.after = p.after; else by.set(p.l, { ...p }); } return [...by.values()]; };   // (a list changed twice: as it was at first and as it is at last)
const signed = (a) => `${a.pre || ''}${counted(a.no || 1, (a._f || {}).form)}${a.post || ''}`;   // a note's number as it is printed
const isPhone = () => innerWidth < 700;
const TYPES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp', svg: 'image/svg+xml', webp: 'image/webp' };

export class HwpView {
  constructor(host, file, doc, bytes, { draft = false, query = '' } = {}) {   // bytes: what doc was read from
    Object.assign(this, { host, file, doc, was: bytes, query, urls: [], pics: new Map(), touched: new Set(), undo: [], redo: [], editing: false, saved: !draft, rev: 0, kept: 0, fit: 1, clip: null });
    let z = 0; try { z = +localStorage.getItem(ZOOM); } catch (e) { /* this time only */ }
    this.zoom = z >= 0.7 && z <= 2 ? z : host.clientWidth >= 700 ? 1.3 : 1;   // (a page at its printed size is small type on a wide screen)
    host.innerHTML = `<header class="hw-top"><button type="button" class="ib hw-back" aria-label="${S?.view?.kind === 'docs' ? '문서로' : '책장으로'}">${I.back}</button><div class="hw-name"><b></b><span class="hw-meta"><span class="hw-state" role="status"></span><span class="hw-count"></span></span></div>
      <div class="hw-acts"><button type="button" class="hw-pc-toggle" data-a="check" aria-label="문서 점검" aria-pressed="false" title="문서 점검">${ICO.pc}<span>문서 점검</span><i class="hw-pc-n" hidden></i></button><button type="button" class="ib hw-seek" data-a="find" aria-label="검색" title="검색 (Ctrl+F)">${ICO.find}</button><button type="button" class="ib hw-size" data-a="less" aria-label="화면 작게" title="화면 작게">${ICO.less}</button><button type="button" class="ib hw-size" data-a="more" aria-label="화면 크게" title="화면 크게">${ICO.more}</button>
      <button type="button" class="ib hw-out" data-a="out" aria-label="내려받기" title="내려받기">${ICO.out}</button><button type="button" class="btn small hw-main" data-a="edit">고치기</button><button type="button" class="btn small primary hw-dn" data-a="as" aria-haspopup="menu" aria-label="저장 더 보기" title="저장 더 보기">${ICO.down}</button></div></header>
      <div class="hw-bar" role="toolbar" aria-label="고치기 도구"></div><div class="hw-scroll" tabindex="-1"><style></style></div><aside class="hw-panel" hidden aria-label="문서 점검"></aside>`;
    this.entitle();
    this.scroll = $('.hw-scroll', host); this.state = $('.hw-state', host); this.countEl = $('.hw-count', host); this.bar = $('.hw-bar', host);
    $('.hw-back', host).onclick = () => history.back();
    $('.hw-acts', host).onclick = (e) => { const b = e.target.closest('[data-a]'); if (b) this.act(b.dataset.a); };
    const hold = (e) => { if (!e.target.closest('input')) e.preventDefault(); };   // (a tool takes neither the caret nor the keyboard away)
    this.bar.addEventListener('mousedown', hold); this.bar.onclick = (e) => { const b = e.target.closest('[data-t]'); if (b && !b.disabled) this.tool(b.dataset.t, b.dataset.v, b); };
    this.hold = hold; $('.hw-acts', host).addEventListener('mousedown', (e) => { if (e.target.closest('.hw-size') || matchMedia('(pointer: fine)').matches) hold(e); });   // (nor does a button of the head; under a finger 저장 closes the keyboard, over which its answer would lie)
    this.onKey = (e) => this.key(e); addEventListener('keydown', this.onKey);
    this.onHide = () => { if (document.hidden) { this.flush(); this.keep(); this.keepPlace(); } }; document.addEventListener('visibilitychange', this.onHide);
    this.onLeave = (e) => { this.flush(); if (this.saved || (this.kept === this.rev && !(fileById(this.file.id) || {}).trashed)) return; this.keep(); e.preventDefault(); e.returnValue = ''; }; addEventListener('beforeunload', this.onLeave);   // (asked only while something written is not on this device yet, or is kept under a file another device has put in the trash)
    this.onSel = () => { if (this.editing && !this.selT) this.selT = requestAnimationFrame(() => { this.selT = 0; this.selected(); }); }; document.addEventListener('selectionchange', this.onSel);
    this.onDown = (e) => { if (this.popup && !this.popup.contains(e.target) && !(e.target.closest && e.target.closest('[data-pop]'))) this.shut(); if (this.card && !this.card.contains(e.target)) this.uncard(); }; document.addEventListener('pointerdown', this.onDown, true);
    this.onUp = (e) => { if (e.type === 'pointercancel') this.press = null; if (this.down) { this.down = false; this.selected(); } }; for (const k of ['pointerup', 'pointercancel']) document.addEventListener(k, this.onUp);   // (a finger that scrolls has pressed nothing)
    this.onFonts = () => { clearTimeout(this.fontT); this.fontT = setTimeout(() => { met.clear(); this.relay(true); }, 120); }; if (document.fonts) document.fonts.addEventListener('loadingdone', this.onFonts);
    this.scroll.addEventListener('scroll', () => this.uncard(), { passive: true });
    this.watch = new ResizeObserver(() => { const w = this.scroll.clientWidth; if (w && w !== this.width && this.drawn) { const held = this.anchor(); this.size(); this.relay(true, held); if (this.editing) this.drawBar(); } }); this.watch.observe(this.scroll);
    this.panel = $('.hw-panel', host); this.pcT = 0; this.checkData = null; this.checkOpen = false;
    if (this.panel && this.panel.addEventListener) {
      this.panel.addEventListener('click', (e) => this.onCheck(e));
      this.panel.addEventListener('mousedown', (e) => { if (e.target && e.target.closest && e.target.closest('button')) this.hold(e); });   // (a button of the panel takes neither the caret nor the keyboard away)
    }
    let checkOn = false; try { checkOn = localStorage.getItem(CHECK) === '1'; } catch (e) { /* this time only */ }
    this.setCheck(checkOn, false);
    this.arts = []; this.paint();
  }
  entitle() { $('.hw-name b', this.host).textContent = this.file.name.replace(/\.hwpx?$/i, ''); }
  // where it is read, kept on this device: the paragraph at the top of the window and how far into it (a share of the whole
  // length is another line once a font has come or the window is turned)
  paras() { return [...this.scroll.querySelectorAll('.hw-body > .hw-b')].map((b) => b.getBoundingClientRect()); }
  keepPlace() {
    if (!this.drawn || (this.file.fresh && this.saved) || (this.rest && !this.scroll.scrollTop)) return;   // (a new document left empty; at the first page after a rest: the place left stays)
    const top = this.scroll.getBoundingClientRect().top + 1, all = this.paras(), i = all.findLastIndex((r) => r.top < top), r = all[i];
    store.put('kv', PLACE + this.file.id, r ? { i, part: (top - r.top) / (r.height || 1), at: Date.now() } : null).catch(() => {});
  }
  // (not read for ten days: from its first page, as a paper — app-places.js — with the way back to where it was; words not saved
  // are gone on with where they were left: that notice stays)
  resume() {
    this.rest = this.saved && Date.now() - this.place.at >= REST;
    if (this.rest) toast('첫 면부터 열었습니다', 8000, { label: '읽던 곳으로', fn: () => { if (!this.dead) this.toPlace(this.place); } }); else this.toPlace(this.place);
  }
  toPlace({ i, part }) { const r = this.paras()[i]; if (r) this.scroll.scrollTop += r.top + part * r.height - this.scroll.getBoundingClientRect().top - 1; }
  destroy() {
    if (this.win) this.win.close();
    this.keepPlace(); this.flush(); if (!this.saved) noteGone(false, true); this.dead = true; clearTimeout(this.findT); late = (this.file.fresh && this.saved ? dropDraft(this.file.id) : this.keep()).then(() => removeEventListener('beforeunload', this.onLeave));
    removeEventListener('keydown', this.onKey); document.removeEventListener('visibilitychange', this.onHide); document.removeEventListener('selectionchange', this.onSel); document.removeEventListener('pointerdown', this.onDown, true); for (const k of ['pointerup', 'pointercancel']) document.removeEventListener(k, this.onUp);
    if (document.fonts) document.fonts.removeEventListener('loadingdone', this.onFonts); clearTimeout(this.fontT); this.watch.disconnect(); this.mark([]);
    this.urls.forEach((u) => URL.revokeObjectURL(u)); this.host.remove();
  }
  async act(a) {
    if (a === 'edit') { this.flush(); if (this.editing && !this.saved) await this.save(); else if (this.file.fresh) history.back(); else this.setEditing(!this.editing); }
    else if (a === 'check') this.toggleCheck();
    else if (a === 'find') this.openFind();
    else if (a === 'less' || a === 'more') this.setZoom(this.zoom + (a === 'more' ? 0.1 : -0.1));
    else if (a === 'out') this.out();
    else if (a === 'as') { const k = await menu($('.hw-dn', this.host).getBoundingClientRect(), [['as', '다른 이름으로 저장'], ['save', '내려받기']]); if (k === 'as') this.saveAs(); else if (k) this.out(); }
  }
  setZoom(z) { const held = this.drawn && this.anchor(); this.zoom = Math.round(Math.min(2, Math.max(0.7, z)) * 10) / 10; try { localStorage.setItem(ZOOM, this.zoom); } catch (e) { /* this time only */ } if (this.drawn) { this.size(); this.relay(true, held); } }
  paint(word) {
    this.host.classList.toggle('is-editing', this.editing);
    const main = $('.hw-main', this.host);
    main.textContent = this.editing ? (this.saved ? '마치기' : '저장') : '고치기'; main.classList.toggle('primary', this.editing); for (const b of [main, $('.hw-dn', this.host)]) b.disabled = !!this.busy;
    for (const [k, l] of [['undo', this.undo], ['redo', this.redo]]) { const b = $(`[data-t=${k}]`, this.bar); if (b) b.disabled = !l.length; }
    this.state.textContent = word || (this.saved ? '' : spare.has(this.file.id) ? '이 기기에 남기지 못했습니다' : '저장 전');
  }
  // 글자 수(공백 포함) and the pages as they now stand; a selection adds its own count. Counted a moment after typing, not on every letter
  countLater(ms = 160) {
    if (!this.countEl) return; clearTimeout(this.countT);
    this.countT = setTimeout(() => { this.countT = 0; if (!this.dead) this.showCount(); }, ms);
  }
  charCount() { return this.doc.text().reduce((n, t) => n + t.replace(/[\u200b\ufeff]/g, '').length, 0); }
  selCount() {
    const r = this.range(); if (!r || (!r.cross && r.a.i === r.z.i)) return 0;
    let n = 0; for (const { b, from, to } of this.spans(r)) { const p = b._p, at = visible(p).slice(from, to); for (const k of at) if (!p.at[k] || p.at[k].k === 'ch') { const c = p.c[k]; if (c !== '\u200b' && c !== '\ufeff') n++; } }
    return n;
  }
  showCount() {
    if (!this.countEl) return;
    const n = (x) => x.toLocaleString('ko-KR'), pages = this.drawn ? this.leaves() : 0, sel = this.selCount();
    const text = `${pages ? pages + '쪽 · ' : ''}${n(this.charCount())}자${sel ? ` · 선택 ${n(sel)}자` : ''}`;
    if (this.countEl.textContent !== text) this.countEl.textContent = text;
  }

  /* ---------- 문서 점검: 인용 → 원문, ＋ 각주, 각주 검증 (doccheck.js) ---------- */
  toggleCheck() { this.setCheck(!this.checkOpen); }
  setCheck(on, keep = true) {
    this.checkOpen = !!on;
    if (this.panel) this.panel.hidden = !this.checkOpen;
    if (this.host && this.host.classList) this.host.classList.toggle('has-check', this.checkOpen);
    const b = $('.hw-pc-toggle', this.host);
    if (b) {
      if (typeof b.setAttribute === 'function') { b.setAttribute('aria-pressed', String(this.checkOpen)); b.title = this.checkOpen ? '문서 점검 닫기' : '문서 점검'; }
      b.classList.toggle('is-on', this.checkOpen);
    }
    if (keep) { try { localStorage.setItem(CHECK, this.checkOpen ? '1' : '0'); } catch (e) { /* this time only */ } }
    if (this.checkOpen) { if (this.drawn) this.refreshCheck(); else this.checkSoon(); }
    if (this.drawn && this.scroll && this.scroll.clientWidth) { const held = this.anchor(); this.size(); this.relay(true, held); }   // (the paper takes the room the panel leaves)
  }
  checkSoon(ms = 180) {
    if (!this.panel) return; clearTimeout(this.pcT);
    this.pcT = setTimeout(() => { this.pcT = 0; if (!this.dead) this.refreshCheck(); }, ms);
  }
  refreshCheck() {
    if (!this.panel || !this.drawn || this.dead) return;
    const segs = [], notes = [], atoms = [];
    for (const s of this.doc.sections) {
      for (const p of walk(s.list, false)) segs.push({ part: 'body', text: p.c.replace(/\uFFFC/g, ' ') });
      for (const a of s.notes || []) { notes.push({ no: a.no || 0, text: noteTextOf(a) }); atoms.push(a); }
    }
    const cites = extractCitations(segs), result = checkNotes(notes);
    this.checkData = { cites, notes, atoms, result };
    const n = $('.hw-pc-n', this.host);
    if (n) { n.textContent = result.need ? String(result.need) : ''; n.hidden = !result.need; }
    if (this.checkOpen) this.renderCheck();
  }
  renderCheck() {
    const d = this.checkData; if (!this.panel || !d) return;
    const { cites, notes, result } = d, need = result.need;
    const badge = need ? `<span class="hw-pc-badge">확인 필요 ${need}</span>` : '<span class="hw-pc-badge is-ok">이상 없음</span>';
    const citeRows = cites.map((c) => `<li class="hw-pc-cite" data-key="${esc(c.key)}"><span class="hw-pc-ico">${c.kind === 'law' ? ICO.law : ICO.case}</span><span class="hw-pc-t"><b>${esc(c.label)}</b><span>${esc(citeMeta(c))}</span></span><button type="button" class="hw-pc-add" data-add="${esc(c.key)}" aria-label="${esc(c.label)} 각주로 넣기">＋ 각주</button><button type="button" class="hw-pc-src" data-open="${esc(c.key)}" aria-label="${esc(c.label)} 원문 열기">원문</button></li>`).join('');
    const issueRows = result.issues.map((it) => `<li class="hw-pc-iss" data-i="${it.i}"><span class="hw-pc-ico is-warn">${ICO.warn}</span><span class="hw-pc-t"><b>${esc(it.headline)}</b><span>${esc(it.detail)}</span></span><button type="button" class="hw-pc-go" data-go="${it.i}" aria-label="주 ${it.no}로 이동">이동</button></li>`).join('');
    const pass = result.total
      ? `<p class="hw-pc-pass">${ICO.ok}<span>${esc(result.pass || '점검할 참조가 없습니다')}</span></p>`
      : '<p class="hw-pc-none">아직 각주가 없습니다. 각주를 넣으면 자동으로 검사합니다.</p>';
    this.panel.innerHTML = `<div class="hw-panel-h"><div class="hw-panel-t"><h2>문서 점검</h2>${badge}</div><button type="button" class="ib hw-panel-x" data-pc="x" aria-label="문서 점검 닫기">${ICO.close}</button></div>
      <p class="hw-panel-sub">쓰는 동안 자동 점검 · 각주 ${notes.length} · 인용 ${cites.length}</p>
      <div class="hw-panel-b">
        <section class="hw-pc-sec"><h3 class="hw-pc-h">원문 바로 확인 <span>인용 ${cites.length}</span></h3><p class="hw-pc-help">인용을 누르면 원문이 열리고, ＋ 각주로 바로 넣습니다.</p>${cites.length ? `<ul class="hw-pc-list">${citeRows}</ul>` : '<p class="hw-pc-none">본문과 각주에서 법령 조문·판례 사건번호를 찾지 못했습니다.</p>'}</section>
        <section class="hw-pc-sec"><h3 class="hw-pc-h">각주·인용 자동 검증 <span class="${need ? 'is-warn' : 'is-ok'}">${need ? `확인 필요 ${need}` : '이상 없음'}</span></h3>${result.issues.length ? `<ul class="hw-pc-list hw-pc-issues">${issueRows}</ul>` : ''}${pass}</section>
      </div>
      <footer class="hw-panel-f"><span>총 ${notes.length}개 각주 · ${need ? `확인 필요 ${need}` : '이상 없음'}</span><button type="button" class="hw-pc-report" data-pc="report">점검 보고서 복사</button></footer>`;
  }
  onCheck(e) {
    const t = e.target; if (!t || !t.closest) return;
    const pc = t.closest('[data-pc]');
    if (pc) { if (pc.dataset.pc === 'x') this.setCheck(false); else if (pc.dataset.pc === 'report') this.copyReport(); return; }
    const add = t.closest('[data-add]'); if (add) { this.insertCiteFootnote(add.dataset.add); return; }
    const src = t.closest('[data-open]'); if (src) { this.openCite(src.dataset.open); return; }
    const go = t.closest('[data-go]'); if (go) { this.gotoNote(Number(go.dataset.go)); return; }
  }
  // where the footnote is put: the caret, or the end of the paragraph the selection ends in
  citeSpot() {
    this.flush(); const r = this.here(); if (!r) return null;
    if (!r.cross && r.a.i === r.z.i) {
      const b = r.a.b; if (!this.isBody(b)) return null; const l = b.parentNode._l, i = l ? l.paras.indexOf(b._p) : -1; if (i < 0) return null;
      const v = Math.max(r.a.i, this.lead(b)); return { b, l, i, p: l.paras[i], v, at: real(l.paras[i], v) };
    }
    const sp = this.spans(r).filter((x) => this.isBody(x.b)), x = sp[sp.length - 1]; if (!x) return null;
    const b = x.b, l = b.parentNode._l, i = l ? l.paras.indexOf(b._p) : -1; if (i < 0) return null;
    const v = visible(l.paras[i]).length; return { b, l, i, p: l.paras[i], v, at: real(l.paras[i], v) };
  }
  insertCiteFootnote(key) {
    const d = this.checkData, c = d && d.cites.find((x) => x.key === key);
    if (!c) { toast('인용을 찾지 못했습니다'); return; }
    if (!this.editing) this.setEditing(true);
    this.flush(); const h = this.citeSpot();
    if (!h) { toast('각주를 넣을 곳을 먼저 눌러 주세요'); return; }
    const s = h.b.closest('.hw-paper')._s;
    let q = insertNote(this.doc, s, h.p, h.at);
    if (!q) { toast('여기에는 각주를 넣을 수 없습니다'); return; }
    const a = q.at.find((x) => noteOf(x) && !h.p.at.includes(x));
    let a2 = a;
    if (a && a.lists && a.lists[0] && a.lists[0].paras && a.lists[0].paras[0]) {   // (the note is written with the citation as it is put in)
      const inner = a.lists[0].paras[0], filled = edit(inner, inner.c.length, 0, citeText(c), inner.end);
      a2 = { ...a, lists: [{ ...a.lists[0], paras: [filled, ...a.lists[0].paras.slice(1)] }, ...a.lists.slice(1)] };
      q = { ...q, at: q.at.map((x) => (x === a ? a2 : x)) };
    }
    const before = h.l.paras;
    h.l.paras = before.map((p) => (p === h.p ? q : p));
    this.note(h.l, before, [h.i, h.v], [h.i, h.v + 1]);   // (one step: Ctrl+Z puts the whole note back)
    this.draw([h.l], [h.l, h.i, h.v + 1]);
    this.checkSoon();
    toast(`각주를 넣었습니다 — ${c.label}`, 3200);
  }
  gotoNote(i) {
    const d = this.checkData, a = d && d.atoms[i]; if (!a) return;
    const box = [...this.scroll.querySelectorAll('.hw-paper .hw-note')].find((x) => x._a === a), ref = this.refOf(a);
    for (const x of [box, ref]) if (x) { x.classList.add('hw-hit'); setTimeout(() => { if (x && x.classList) x.classList.remove('hw-hit'); }, 1700); }
    if (this.editing) this.toNote(a);
    if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'center' });
    if (box && !this.editing && typeof box.focus === 'function') { box.tabIndex = -1; box.focus({ preventScroll: true }); }
  }
  // the original text, through the room's own viewers: the decision · judgment sheet (app-bills.js), and the article card
  // (app-law-screens.js) in a sheet — no new server call
  async openCite(key) {
    const d = this.checkData, c = d && d.cites.find((x) => x.key === key); if (!c) return;
    this.flush();
    try {
      if (c.kind === 'law') {
        const m = await import('./app-law-screens.js'), lawsMod = await import('./laws.js');
        const a = (lawsMod.articleQuery && lawsMod.articleQuery(`${c.law} 제${c.art}조${c.sub ? '의' + c.sub : ''}${c.para ? ` 제${c.para}항` : ''}`)) || { law: c.law, art: c.art, sub: c.sub, para: c.para || 0 };
        const box = sheet(`<div class="cs-head"><h2>${esc(c.label)}</h2></div><div class="cs-body"><div class="art-sec slot-art"></div></div>`);
        if (!box) return;
        box.classList.add('case-sheet', 'cs-tall', 'hw-src');
        const art = $('.art-sec', box), live = () => box.isConnected;
        const show = (x) => { if (!live() || !x) return; const h = $('h2', box); if (h) h.textContent = `${x.law} 제${x.art}조${x.sub ? '의' + x.sub : ''}`; m.articleCard(art, x, live); };
        box.addEventListener('click', async (ev) => {
          const ln = ev.target.closest && ev.target.closest('.case-ln, [data-lq], [data-art]'); if (!ln) return;
          if (ln.dataset.case) { (await import('./app-bills.js')).caseSheet(ln.dataset.case); return; }
          if (ln.dataset.court) { (await import('./app-bills.js')).courtSheet(ln.dataset.court); return; }
          const q = ln.dataset.art || ln.dataset.lq; if (q && lawsMod.articleQuery) { const x = lawsMod.articleQuery(q); if (x) show(x); }
        });
        show(a);
      } else {
        const bills = await import('./app-bills.js');
        if (c.kind === 'case') bills.caseSheet(c.no, [], {});
        else bills.courtSheet(c.ref || c.no);
      }
    } catch (e) { toast(unreached('원문을 열 수 있습니다')); }
  }
  async copyReport() {
    const d = this.checkData; if (!d) return;
    const text = reportText(d.result, { title: this.file.name.replace(/\.hwpx?$/i, ''), cites: d.cites });
    try { if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); toast('점검 보고서를 복사했습니다'); return; } } catch (e) { /* the older way below */ }
    try { const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.append(ta); ta.select(); document.execCommand('copy'); ta.remove(); toast('점검 보고서를 복사했습니다'); } catch (e) { toast('점검 보고서를 복사하지 못했습니다'); }
  }

  /* ---------- drawing ---------- */
  css(kind, id) {   // a class for each shape of the file, made when first met
    const name = kind + String(id).replace(/[^\w-]/g, '_'); this.seen = this.seen || new Set();
    if (this.seen.has(name)) return name;
    this.seen.add(name);
    let r = '', number = '';
    if (kind !== 'p') {   // (e: a line's own, for its height and its number: how its last letter looks is not how the others do)
      const c = this.doc.char(id), small = c.sup || c.sub ? 0.65 : 1, [sp, blank] = spaced(c), w = c.b ? 700 : c.font && own(c.font) ? 400 : standing(c.font).w;
      r = `font-family:${face(c)};font-size:calc(var(--z)*${px((c.size || 10) * small)}px);${c.sup ? 'vertical-align:super;' : c.sub ? 'vertical-align:sub;' : ''}`;
      const look = `${c.color && c.color !== '#000000' ? `color:${c.color};` : ''}${w === 400 ? '' : `font-weight:${w};`}${c.i ? 'font-style:italic;' : ''}${c.u || c.s ? `text-decoration:${c.u ? 'underline ' : ''}${c.s ? 'line-through' : ''};` : ''}${c.shade && c.shade !== '#ffffff' ? `background:${c.shade};` : ''}${sp ? `letter-spacing:${sp}em;` : ''}${blank ? `word-spacing:${blank}em;` : ''}`;
      if (kind === 'c') r += look; else number = `.hw-host .${name}::before{${look}}`;
    } else {
      const p = this.doc.para(id), n = (v) => `calc(var(--z)*${px(v || 0)}px)`, ind = p.indent || 0, most = (v) => (v > 0 ? `min(${n(v)},var(--in,100%))` : '0px');   // (an indent made for a whole page may not push the text out of a cell or a phone)
      const lh = typeof p.lh === 'object' ? `calc(var(--z)*${px(Math.max(p.lh.pt, 6))}px)` : Math.max(1, (p.lh || 1.6)).toFixed(2);
      r = `text-align:${p.align || 'justify'};line-height:${lh};margin:${n(Math.max(0, p.prev))} ${most(p.right)} ${n(Math.max(0, p.next))} ${ind < 0 && p.left > 0 ? `calc(${most(p.left)} + ${most(-ind)})` : most(ind < 0 ? -ind : p.left)};text-indent:${ind < 0 ? `calc(-1 * ${most(-ind)})` : most(ind)};${this.byWord(id) ? '' : p.align === 'center' ? 'word-break:var(--mid,normal);' : 'word-break:normal;'}${p.align === 'center' ? 'text-wrap:var(--even,wrap);' : ''}`;
    }
    $('style', this.scroll).append(`.hw-host .${name}{${r}}${number}`);
    return name;
  }
  // 한글 breaks a line between any two syllables, or between words, as the paragraph's shape says: seen from its own lines
  byWord(id) {
    if (!this.words) {
      this.words = new Map(); const at = /[가-힣]/;
      for (const s of this.doc.sections) for (const p of walk(s.list)) for (const l of (p.lines || []).slice(1)) if (at.test(p.c[l.at - 1] || '') && at.test(p.c[l.at] || '')) this.words.set(p.pid, false); else if (!this.words.has(p.pid)) this.words.set(p.pid, true);
      this.most = ![...this.words.values()].includes(false);
    }
    return this.words.get(id) ?? this.most;
  }
  inner(p) {   // what stands in the paragraph's own line
    let out = '', run = '', ref = null;
    const flush = () => { if (run) out += `<span class="${this.css('c', ref.id)}">${esc(run)}</span>`; run = ''; };
    for (const i of visible(p)) {
      const a = p.at[i];
      if (p.ch[i] !== ref) { flush(); ref = p.ch[i]; }
      if (!a || a.k === 'ch') { run += p.c[i]; continue; }
      flush();
      out += a.k === 'note' ? `<sup class="hw-fn" contenteditable="false" data-a="${i}">${esc(signed(a))}</sup>` : a.k === 'num' ? `<span class="${this.css('c', ref.id)} hw-num" contenteditable="false" data-a="${i}" data-of="${a.of}"${a.sup ? ' data-sup' : ''}>${esc((a.pre || '') + a.text + (a.post || ''))}</span>` : `<span class="${a.k === 'eq' ? 'hw-eq' : this.css('c', ref.id)}" contenteditable="false" data-a="${i}">${esc(a.text || (a.k === 'eq' ? '수식' : ''))}</span>`;
    }
    flush();
    return this.held(p) ? out + '<br>' : out;
  }
  held(p) { const k = visible(p).at(-1); return k === undefined || p.c[k] === '\n' || stands(p, k); }   // a line with nothing at its end for the caret to stand by (empty, after a break, after a note's number) is held open by a <br>
  block(p) {   // a paragraph and what stands under it (tables, boxes, pictures)
    const b = el('div', 'hw-b'); b._p = p;
    const things = under(p), empty = !visible(p).length;
    const line = el('p', `hw-p ${this.css('p', p.pid)} ${this.css(empty ? 'c' : 'e', (p.end || {}).id)}`, this.inner(p));
    if (things.length && empty) line.classList.add('hw-none');
    b.append(line);
    for (const a of things) b.append(a.k === 'table' ? this.table(a) : this.thing(a));
    return b;
  }
  list(l, cls = '') { const d = el('div', 'hw-l ' + cls); d._l = l; d.append(...l.paras.map((p) => this.block(p))); return d; }
  table(a) {
    const t = a.table; const line = (b) => (b ? `${Math.max(1, b.w * 96 / 25.4).toFixed(1)}px ${b.t} ${b.c || '#000'}` : '0'), box = el('div', 'hw-tb'); box._a = a;
    if (a.cap) for (const c of a.cap) box.append(this.list(c, 'hw-cap'));
    const tb = el('table'), body = el('tbody'); tb.style.width = `calc(var(--z)*${px(hu(t.w))}px)`; if (Math.max(...t.rows.map((r) => r.filter((c) => c.w > t.w * 0.06).length)) <= 4) tb.style.maxWidth = '100%';   // (more columns than a phone holds: slid sideways)
    const widths = new Array(t.cols).fill(0); for (const r of t.rows) for (const c of r) if (c.cs === 1) widths[c.col] = Math.max(widths[c.col] || 0, c.w);
    const sum = widths.reduce((s, w) => s + w, 0);
    if (sum && widths.every(Boolean)) tb.append(el('colgroup', '', widths.map((w) => `<col style="width:${(w / sum * 100).toFixed(2)}%">`).join('')));
    for (const r of t.rows) {
      const tr = el('tr');
      for (const c of [...r].sort((x, y) => x.col - y.col)) {
        const td = el('td'), bd = this.doc.border(c.bid); td._c = c; if (c.cs > 1) td.colSpan = c.cs; if (c.rs > 1) td.rowSpan = c.rs; if (![bd.l, bd.r, bd.t, bd.b].every(Boolean)) td.className = 'hw-bare';
        Object.assign(td.style, { borderLeft: line(bd.l), borderRight: line(bd.r), borderTop: line(bd.t), borderBottom: line(bd.b), background: bd.fill || '', verticalAlign: { CENTER: 'middle', BOTTOM: 'bottom' }[c.va] || 'top', height: c.rs === 1 ? `calc(var(--z)*${px(Math.min(hu(c.h), 400))}px)` : '' });
        td.append(this.list(c.list)); tr.append(td);
      }
      body.append(tr);
    }
    tb.append(body); const w = el('div', 'hw-tw'); w.append(tb); box.append(w);
    return box;
  }
  thing(a) {
    const d = el('div', a.k === 'pic' ? 'hw-pic' : 'hw-box'); d.contentEditable = a.k === 'pic' ? 'false' : 'inherit';
    if (a.img !== undefined && a.img !== '') {
      const w = hu(a.w) || 0; d.classList.add('hw-pic');
      if (!this.pics.has(a.img)) this.pics.set(a.img, this.doc.image(a.img).then((im) => { const type = im && TYPES[(im.name.split('.').pop() || '').toLowerCase()]; if (!type || this.dead) return ''; const u = URL.createObjectURL(new Blob([im.bytes], { type })); this.urls.push(u); return u; }));
      this.pics.get(a.img).then((u) => {
        if (this.dead) return;
        if (!u) { d.append(el('span', 'hw-lost', '여기서는 볼 수 없는 그림입니다')); return; }
        const i = el('img'); i.alt = '문서의 그림'; i.draggable = false; i.src = u; if (w) i.style.width = `calc(var(--z)*${px(w)}px)`; i.onload = () => this.stale(d); d.prepend(i);
      }).catch(() => {});
    }
    for (const l of a.lists || []) d.append(this.list(l));
    if (!d.childNodes.length && a.img === undefined) d.classList.add('hw-none');
    return d;
  }
  article(s) {   // a section on the page, its paragraphs yet to come
    const box = el('article', 'hw-doc', '<div class="hw-sheets"></div>'), art = el('div', 'hw-paper'), info = pages(s);
    Object.assign(art, { _s: s, _set: s.set, _box: box, _sheets: box.firstChild, _body: el('div', 'hw-l hw-body'), _ends: el('div', 'hw-ends'), _foot: el('div', 'hw-foot'), _marks: el('div', 'hw-marks'), _fit: 1, _marg: margins(s), _st: new Map() });
    if (info) s.list.paras.forEach((p, i) => { if (info[i]) art._st.set(p.k, { ...info[i], p }); });
    art._body._l = s.list; art.append(art._body, art._ends, art._foot); box.append(art, art._marks); this.listen(art); return art;
  }
  async render() {
    let n = 0; this.count();
    for (const s of this.doc.sections) {
      const art = this.article(s); this.scroll.append(art._box); this.arts.push(art);
      if (this.arts.length === 1) this.size();
      for (const p of s.list.paras) { art._body.append(this.block(p)); if (++n % 150 === 0) { await new Promise((r) => setTimeout(r, 0)); if (this.dead) return; } }
    }
    this.drawn = true; this.renumber(); this.size(); this.relay(true); this.editable(); this.showCount(); this.checkSoon(0);
    if (!this.host.contains(document.activeElement)) this.scroll.focus({ preventScroll: true });   // (PageDown and Tab: in the document, not in the shelf under it)
    if (this.query) this.find(this.query); else if (this.place) this.resume(); else if (this.file.fresh) this.stand([this.doc.sections[0].list, 0, 0]);
  }
  arrange() {   // the sections as they now are: one that stays keeps its place on the page
    const had = new Map(this.arts.map((x) => [x._s, x]));
    this.arts = this.doc.sections.map((s) => { const at = had.get(s); had.delete(s); if (at) return at; const art = this.article(s); art._body.append(...s.list.paras.map((p) => this.block(p))); return art; });
    for (const x of had.values()) x._box.remove(); let was = $('style', this.scroll); for (const x of this.arts) { if (was.nextElementSibling !== x._box) was.after(x._box); was = x._box; } this.editable();
  }
  renumber() { this.count(); for (const art of this.arts) { this.notes(art); this.number(art); } }
  // the notes numbered through the document as hwpfile.js numbers them on saving
  count() {
    const from = this.doc.firsts();
    this.doc.sections.forEach((s, i) => { s.notes = [...notesOf(s.list)]; const no = { ...from[i] }; for (const a of s.notes) { const k = a.end ? 'en' : 'fn'; a.no = no[k]++; a._f = s.note[k]; } });
  }
  notes(art) {   // each note's text once: footnotes for the foot of their page, endnotes after the text of the last section
    const put = (box, want) => {
      const have = new Map([...box.children].map((d) => [d._a, d]));
      want.forEach((a, i) => { let d = have.get(a); have.delete(a); if (!d) { d = el('div', 'hw-note'); d._a = a; for (const l of a.lists) d.append(this.list(l)); } if (box.children[i] !== d) box.insertBefore(d, box.children[i] || null); });
      have.forEach((d) => d.remove());
    };
    put(art._foot, art._s.notes.filter((a) => a.lists && !a.end)); art._at = new Map([...art._foot.children].map((d) => [d._a, d]));
    put(art._ends, art === this.arts[this.arts.length - 1] ? this.doc.sections.flatMap((s) => s.notes).filter((a) => a.lists && a.end) : []);
    this.signs(art);
  }
  signs(art) {   // the numbers as they now are, in the text and before the notes
    const put = (x, t) => { if (x && x.textContent !== t) x.textContent = t; };
    for (const x of art.querySelectorAll('.hw-fn')) { const a = this.atom(x); if (noteOf(a)) put(x, signed(a)); }
    for (const box of [art._foot, art._ends]) for (const d of box.children) put($('.hw-num', d), signed(d._a));
  }
  atom(x) { return x.closest('.hw-b')._p.at[x.dataset.a]; }

  /* ---------- pages ---------- */
  size() {   // the paper as wide as it is, or as the window lets it be; on a phone the text fills the width and its pages follow one another
    const W = this.width = this.scroll.clientWidth, flow = W < 640, page = (s) => { const g = s.page, turn = g.land && g.w < g.h; return { ...g, w: hu((turn ? g.h : g.w) || 59528) * CSS_PX, h: hu((turn ? g.w : g.h) || 84188) * CSS_PX }; };
    const wide = Math.max(...this.doc.sections.map((s) => page(s).w)), z = flow ? this.zoom : this.zoom * Math.min(1, (W - 32) / wide), u = (n) => hu(n || 0) * CSS_PX * z;
    this.flow = flow; this.host.classList.toggle('is-flow', flow); this.scroll.style.setProperty('--z', z.toFixed(4));
    for (const art of this.arts) {
      const g = page(art._s), sheet = g.w * z, bind = u(g.l) + u(g.gut), full = Math.max(120, sheet - bind - u(g.r)), pw = flow ? W : Math.min(sheet, W - 32), tw = flow ? W - 40 : Math.min(full, pw - 48), left = flow ? 20 : (pw - tw) * (full < sheet - 1 ? bind / (sheet - full) : 0.5);
      const pt = u(g.t) + u(g.hd), pb = u(g.b) + u(g.ft), cap = Math.max(200, g.h * z - pt - pb), n = art._s.note.fn, over = n.rule > 0 ? u(n.rule) : { 0: 0, '-2': u(5669), '-3': tw / 3, '-4': tw }[n.rule] ?? u(14173);
      art._g = { z, pw, left, tw, pt: flow ? 26 : pt, pb: flow ? 56 : pb, min: flow ? 0 : g.h * z, cap: flow ? cap * full / tw : cap, desk: flow ? 8 : 20, over: Math.min(tw, over), rule: u(n.above), sep: u(n.above) + u(n.below), gap: u(n.between), top: u(g.t), foot: u(g.b), hd: u(g.hd), ft: u(g.ft) };
      Object.assign(art._box.style, { width: pw + 'px' }); Object.assign(art.style, { padding: `${art._g.pt}px ${pw - tw - left}px 0 ${left}px` });
      Object.assign(art._foot.style, { left: left + 'px', width: tw + 'px' });
    }
  }
  soon() { if (!this.raf) this.raf = requestAnimationFrame(() => { this.raf = 0; this.relay(); }); }
  stale(x) { const b = this.top(x); if (b) { unmeasured(b); this.soon(); } }
  relay(all, held = this.drawn && this.anchor()) {   // the pages laid out again, with what is being read or written kept where it is on the screen (held: where that was, when it has moved since)
    if (this.dead || !this.drawn || !this.scroll.clientWidth) return;
    if (all) for (const art of this.arts) for (const box of [art._body, art._ends, art._foot]) for (const b of box.children) unmeasured(b);
    let no = 0; for (const art of this.arts) no = this.layout(art, art._marg.start || no + 1);
    if (held) { const d = held.y() - held.at; if (Math.abs(d) > 0.5) this.scroll.scrollTop += d; }
    if (this.seek) this.refind(); this.countLater();
  }
  anchor() {
    const v = this.scroll.getBoundingClientRect(), inside = (r) => r && r.bottom > v.top && r.top < v.bottom; let y = null;
    if (this.editing) { const s = getSelection(), n = s.rangeCount && s.focusNode; if (n && this.scroll.contains(n)) y = () => { const q = document.createRange(); q.setStart(n, Math.min(s.focusOffset, n.nodeType === 3 ? n.length : n.childNodes.length)); const r = q.getClientRects()[0] || ((n.nodeType === 1 ? n : n.parentNode).closest('.hw-p') || this.scroll).getBoundingClientRect(); return r; }; }
    if (y && !inside(y())) y = null;
    if (!y && this.scroll.scrollTop > 0) { const b = this.first(v) || [0.12, 0.3, 0.5].map((k) => document.elementFromPoint(v.left + v.width / 2, v.top + v.height * k)).map((x) => x && this.scroll.contains(x) && x.closest('.hw-b')).find(Boolean); if (b) { const r = b.getBoundingClientRect(), far = r.top < v.top && r.height ? (v.top - r.top) / r.height : 0; y = () => { const q = b.getBoundingClientRect(); return { top: q.top + far * q.height }; }; } }   // (in a long paragraph: the place in it at the top of the window)
    return y ? { y: () => y().top, at: y().top } : null;
  }
  first(v) {   // the paragraph of the text at the top of the window v (none, where only notes are in sight)
    const art = this.arts.find((x) => x.getBoundingClientRect().bottom > v.top), l = art ? art._body.children : []; let a = 0, z = l.length;
    while (a < z) { const m = (a + z) >> 1; if (l[m].getBoundingClientRect().bottom > v.top + 1) z = m; else a = m + 1; }
    return l[a] && l[a].getBoundingClientRect().top < v.bottom ? l[a] : null;
  }
  top(x) { let t = x.closest('.hw-b, .hw-note'); while (t && !/hw-body|hw-ends|hw-foot/.test(t.parentNode.className)) t = t.parentNode.closest('.hw-b, .hw-note'); return t; }
  tall(b) { return b.getBoundingClientRect().height; }
  // after a stroke: only a paragraph that is taller, or shorter, than it was moves the pages
  grown(b) {
    if (!b) return; const h = this.tall(b);
    if (b._h) { if (Math.abs(b._h - h) > 0.6) { b._h = null; this.soon(); } }
    else if (b._m) { b._m.units = null; if (Math.abs(b._m.h + (b._key ? (b._out || 0) + (b._by || 0) + (b._m.by || 0) : 0) - h) > 0.6) { b._m = null; this.soon(); } } else this.soon();
  }
  notesIn(p) { return [...notesOf({ paras: [p] })].filter((a) => !a.end && a.lists); }
  // where a paragraph may be parted between two pages: before one of its lines, a row of its table, or what stands under it
  units(b) {
    const m = b._m; if (m.units) return m.units;
    this.unpart(b); const y0 = b.getBoundingClientRect().top, out = [], add = (top, bottom, kind, it) => out.push({ y0: top - y0, y1: bottom - y0, kind, it, notes: [] });
    for (const c of b.children) {
      const box = c.getBoundingClientRect(); if (!box.height) continue;
      if (c.classList.contains('hw-p')) {
        const r = document.createRange(), rows = []; r.selectNodeContents(c);
        // (a letter's box and that of the span it is in, a raised number's: whatever has its middle within a line is of it)
        for (const [m, q] of [...r.getClientRects()].filter((x) => x.height).map((x) => [(x.top + x.bottom) / 2, x]).sort((x, y) => x[0] - y[0])) { const l = rows[rows.length - 1]; if (l && m < l.b) { l.t = Math.min(l.t, q.top); l.b = Math.max(l.b, q.bottom); } else rows.push({ t: q.top, b: q.bottom }); }
        rows.forEach((l, i) => { const a = i ? (rows[i - 1].b + l.t) / 2 : box.top; if (i) out[out.length - 1].y1 = a - y0; add(a, box.bottom, 'line'); });
        if (!rows.length) add(box.top, box.bottom, 'line');
      } else {
        add(box.top, box.bottom, 'thing', c); const tb = c._a && c._a.k === 'table' && $('table', c);
        if (tb && !(c._a.inline && box.height <= b.closest('.hw-paper')._g.cap)) {
          const rows = [...tb.rows], over = new Set(); rows.forEach((r, i) => { for (const td of r.cells) for (let k = 1; k < td.rowSpan; k++) over.add(i + k); });
          rows.forEach((r, i) => { if (!i || over.has(i)) return; const q = r.getBoundingClientRect(); out[out.length - 1].y1 = q.top - y0; add(q.top, box.bottom, 'row', r); });
        }
      }
    }
    if (!out.length) add(y0, y0 + m.h, 'thing', b);
    out[0].y0 = 0; out[out.length - 1].y1 = m.h;
    for (const x of b.querySelectorAll('.hw-fn')) { const a = this.atom(x); if (!m.notes.includes(a)) continue; const q = x.getBoundingClientRect(), y = (q.top + q.bottom) / 2 - y0; let u = out[0]; for (const v of out) if (v.y0 <= y) u = v; u.notes.push(a); }
    return (m.units = out);
  }
  lineAt(b, i) {   // the unit that holds place i of the paragraph's characters
    const us = this.units(b), at = (b._m.at = b._m.at || new Map()); if (at.has(i)) return at.get(i);
    const line = b.querySelector('.hw-p'), v = visible(b._p).filter((k) => k < i).length, [n, o] = this.point(line, v + 1), r = document.createRange(); r.setStart(n, Math.max(0, o - 1)); r.setEnd(n, o);
    const q = [...r.getClientRects()].pop(), w = line.getBoundingClientRect(); let k = 0;
    if (q) { const y = (q.top + q.bottom) / 2 - b.getBoundingClientRect().top; us.forEach((u, j) => { if (u.kind === 'line' && u.y0 <= y) k = j; }); if (k + 1 < us.length && q.left > w.left + w.width * 0.6) k++; }   // (our lines are not quite 한글's: the nearer end)
    at.set(i, k); return k;
  }
  unpart(b) {
    if (!b._key) return; b._key = ''; b._out = 0; b.style.marginTop = ''; b.classList.remove('hw-cut'); b.style.removeProperty('--gh'); b.style.removeProperty('--gs');
    for (const x of b._put || []) if (x.tagName === 'TR') x.remove(); else x.style.marginTop = ''; b._put = null;
  }
  // room left before some of a block's parts: a margin, a row that shows nothing, or, between two lines, a float the letters
  // flow round, so that the line above stays drawn out to its end and the text itself is not touched
  part(b, cuts) {
    const key = cuts.map(([u, g]) => u + ':' + g.toFixed(1)).join(); if ((b._key || '') === key) return false;
    this.unpart(b); if (!key) return true; b._key = key; b._put = []; b._by = 0; let by = 0; const at = [];
    for (const [u, g] of cuts) {
      if (!u) { b.style.marginTop = g + 'px'; continue; }
      const q = b._m.units[u]; b._out = (b._out || 0) + g;
      if (q.kind === 'line') { const a = q.y0 + by + (q.y1 - q.y0) * 0.35, z = Math.round(q.y0 + by + g); at.push(`0 ${a.toFixed(1)}px,100% ${a.toFixed(1)}px,100% ${z}px,0 ${z}px`); b.style.setProperty('--gh', z + 'px'); b._by += z - q.y0 - by - g; by = z - q.y0; }
      else if (q.kind === 'row') { const tr = el('tr', 'hw-gap', `<td colspan="${Math.max(1, b.querySelector('table') && [...q.it.cells].reduce((s, c) => s + c.colSpan, 0))}" style="height:${g}px"></td>`); tr.contentEditable = 'false'; q.it.before(tr); b._put.push(tr); }
      else { q.it.style.marginTop = g + 6 + 'px'; b._put.push(q.it); }
    }
    if (at.length) { b.style.setProperty('--gs', `polygon(${at.join()})`); b.classList.add('hw-cut'); }
    return true;
  }
  // Where 한글's own pages are known they are kept, and a sheet grows a little where our letters take more room than its own.
  // Once something on a page is changed, that page is filled to its height, and the pages after it stay as they were as far as
  // they can: a place where 한글 began a page is passed over only while the one before it is less than half full.
  layout(art, first) {
    const g = art._g, st = art._st, had = st.size > 0, kids = [...art._body.children, ...art._ends.children], stale = kids.filter((b) => !b._m), feet = [...art._foot.children];
    stale.forEach((b) => this.unpart(b));
    for (const d of feet) if (!d._h) d._h = this.tall(d);
    for (const b of stale) b._m = { h: this.tall(b), notes: b._p ? this.notesIn(b._p) : [], marks: b._p ? allIn([b._p]).filter((a) => a.hide || (a.start && a.start.of === 'page')) : [] };
    const foot = (l) => (l.length ? g.sep + l.reduce((s, a) => s + ((art._at.get(a) || {})._h || 0) + g.gap, 0) : 0);
    const out = [], cuts = new Map(), most = g.cap * art._fit + 8 * g.z; let pg = { n: 0, notes: [], no: first, whole: had, hide: art._marg.hide }, y = 0, cur = 0;
    const cut = (b, u, at, whole, by = 1) => { out.push(pg); const c = cuts.get(b) || []; c.push([u, pg]); cuts.set(b, c); pg = { n: at, notes: [], no: pg.no + by, whole: whole && had, brk: !u && b._p && b._p.brk ? b : null }; };
    const used = (to, more) => to - pg.n + foot(more ? pg.notes.concat(more) : pg.notes);
    kids.forEach((b, i) => {
      const m = b._m, p = b._p, o = p && st.get(p.k), same = o && o.p === p;
      if (i && p && p.brk) { cut(b, 0, y, true, same ? Math.max(1, o.start - cur) : 1); if (o) cur = o.start; }
      else if (same && i && o.start > cur) { if (pg.whole || used(y) >= g.cap / 2) cut(b, 0, y, true, Math.max(1, o.start - cur)); cur = o.start; }
      if (!same) pg.whole = false;
      const from = cur, runs = same && o.end > o.start;   // (한글 parted it)
      let no = pg.no; const told = () => { for (const a of m.marks) { if (a.start) pg.no = no = a.start.no; if (a.hide) pg.hide |= a.hide; } };   // (새 번호, 감추기: of the page they stand on)
      if (!runs && (pg.whole || used(y + m.h, m.notes) <= most)) { told(); pg.notes.push(...m.notes); }
      else {
        const us = this.units(b), stops = new Set(same ? o.breaks.map((k) => this.lineAt(b, k)) : []);
        us.forEach((u, j) => {
          const at = y + u.y0;
          if (j && stops.has(j)) { if (pg.whole || used(at) >= g.cap / 2) cut(b, j, at, true); }
          else if (at > pg.n + 1 && (!pg.whole || (runs && !stops.size)) && used(y + u.y1, u.notes) > most) cut(b, j, at, pg.whole);
          if (!j) told(); pg.notes.push(...u.notes);
        });
      }
      if (o) cur = Math.max(cur, o.end); if (same) pg.no = Math.max(pg.no, no + o.end - from);
      y += m.h;
    });
    out.push(pg);
    if ((art._s.note || {}).fn && art._s.note.fn.each === 'page') { for (const q of out) q.notes.forEach((a, i) => { a.no = (art._s.note.fn.start || 1) + i; }); this.signs(art); }
    let top = 0, most1 = 0;
    out.forEach((q, i) => {
      const h = (out[i + 1] ? out[i + 1].n : y) - q.n, f = foot(q.notes); q.top = top; q.s = Math.max(this.flow && this.editing && art === this.arts.at(-1) && i === out.length - 1 ? this.scroll.clientHeight - 8 : g.min, g.pt + h + f + g.pb); q.gap = q.s + g.desk - h; q.rule = f ? q.s - g.pb - f + g.rule : 0; if (i < out.length - 1) most1 = Math.max(most1, (h + f) / g.cap);
      let t = top + q.s - g.pb - f + g.sep; for (const a of q.notes) { const d = art._at.get(a); if (!d) continue; const v = t.toFixed(1) + 'px'; if (d.style.top !== v) d.style.top = v; t += d._h + g.gap; }
      top += q.s + g.desk;
    });
    if (out.every((q) => q.whole)) art._fit = Math.min(1.35, Math.max(1, most1));
    // (a browser puts lines on whole pixels: what a parted paragraph gains or loses by it is made up at the next page)
    const cutting = kids.filter((b) => cuts.has(b) || b._key);
    for (let turn = 0, moved = true; moved && turn < 3; turn++) {
      let off = 0; const anew = []; for (const b of cutting) { const c = cuts.get(b); if (this.part(b, (c || []).map(([u, q], i) => [u, q.gap - (i ? 0 : off)]))) anew.push(b); if (c) off = (b._by || 0) + (b._m.by || 0); }
      for (const b of anew) b._m.by = this.tall(b) - b._m.h - (b._out || 0) - b._by; moved = anew.length > 0;
    }
    const all = top - g.desk + 'px'; if (art.style.minHeight !== all) art.style.minHeight = all;
    this.sheets(art, out); this.marks(art, out); return pg.no;
  }
  sheets(art, out) {   // the paper itself, behind the text: its edge, the rule over the notes, and what stands on every page
    const g = art._g, m = art._marg, box = art._sheets, total = out[out.length - 1].no;
    while (box.children.length > out.length) box.lastChild.remove();
    out.forEach((q, i) => {
      let d = box.children[i]; if (!d) { d = el('section', 'hw-sheet'); box.append(d); }
      const key = [q.top, q.s, q.rule, g.over, q.no, q.hide, total, g.z, g.pw].join(); if (d._k === key && d._m === m) return; d._m = m; d._k = key;
      Object.assign(d.style, { top: q.top + 'px', height: q.s + 'px' }); d.replaceChildren();
      if (q.rule && g.over) { const r = el('i', 'hw-rule'); Object.assign(r.style, { top: q.rule + 'px', left: g.left + 'px', width: g.over + 'px' }); d.append(r); }
      const n = !(q.hide & 32) && m.num; if (n) { const s = n.side ? n.side + ' ' : '', t = el('span', 'hw-pn', esc(s + counted(q.no, n.form) + (n.side ? ' ' + n.side : ''))), up = /TOP/.test(n.pos), side = /LEFT|RIGHT|CENTER/.exec(n.pos)?.[0] || (/OUT/.test(n.pos) === (q.no % 2 === 1) ? 'RIGHT' : 'LEFT');
        Object.assign(t.style, { textAlign: side.toLowerCase(), left: g.left + 'px', width: g.tw + 'px', [up && !this.flow ? 'top' : 'bottom']: (this.flow ? 16 : up ? g.top + g.hd * 0.2 : g.foot + g.ft * 0.2) + 'px' }); d.append(t); }
      if (this.flow) return;
      for (const [l, foot] of [[m.heads, false], [m.foots, true]]) {
        if (q.hide & (foot ? 2 : 1)) continue;
        const h = l.find((x) => x.on === (q.no % 2 ? 'odd' : 'even')) || l.find((x) => x.on === 'both'); if (!h) continue;
        const b = el('div', 'hw-run'); Object.assign(b.style, { left: g.left + 'px', width: g.tw + 'px', [foot ? 'bottom' : 'top']: (foot ? g.foot : g.top) + 'px' }); for (const x of h.lists) b.append(this.list(x));
        for (const x of b.querySelectorAll('.hw-num')) { if (x.dataset.of === 'page') x.textContent = q.no; else if (x.dataset.of === 'pages') x.textContent = total; }
        d.append(b);
      }
    });
  }
  // while it is written in: where a page or a section was begun by hand, over its first line, and the way to take that out. It takes no
  // room and holds no caret
  marks(art, out) {
    const g = art._g, all = this.editing ? out.flatMap((q, i) => (i ? q.brk ? [[q, '쪽 나누기', q.brk]] : [] : art !== this.arts[0] ? [[q, '구역 나누기', null]] : [])) : [], box = art._marks; while (box.children.length > all.length) box.lastChild.remove();
    all.forEach(([q, name, b], i) => {
      let d = box.children[i]; if (!d) { d = el('div', 'hw-brk', '<button type="button"></button>'); d.onmousedown = this.hold; d.onclick = (e) => { if (e.target.closest('button')) this.unbreak(art, d._b); }; box.append(d); }
      const x = d.firstChild; d._b = b; if (d._n !== name) { d._n = name; x.innerHTML = name + ICO.close; x.setAttribute('aria-label', name + ' 지우기'); x.title = name + ' 지우기'; } Object.assign(d.style, { top: q.top + g.pt - (this.flow ? 27 : 34) + 'px', left: g.left + 'px', width: g.tw + 'px' });
    });
  }
  number(art) {   // 문단 번호: counted afresh down the section, drawn before the line (never part of its text)
    const at = {}, s = art._s;
    for (const b of art.querySelectorAll('.hw-b')) {
      const p = this.doc.para(b._p.pid), line = b.firstElementChild; let mark = '';
      if (p.head === 3) mark = (this.doc.bullet(p.num) || '•').replace(/[\ue000-\uf8ff]|[\u{f0000}-\u{10ffff}]/gu, '•');   // (a symbol font's own sign)
      else if (p.head) {
        const id = p.head === 1 ? 'o' + (s.outline || p.num) : p.num, levels = this.doc.numbering(p.head === 1 ? s.outline || p.num : p.num), L = p.level || 0;
        if (levels && levels[L]) { const c = (at[id] = at[id] || []); c[L] = c[L] === undefined ? levels[L].start : c[L] + 1; c.length = L + 1; mark = levels[L].text.replace(/\^(\d)/g, (m, k) => { const q = k - 1; return levels[q] ? counted(c[q] ?? levels[q].start, levels[q].form) : ''; }); }
      }
      const n = b.parentNode.parentNode;
      if (!mark && n._a && b === n.querySelector('.hw-b') && !b._p.at.some((a) => a && a.k === 'num')) mark = signed(n._a);   // (a note whose text does not hold its number)
      if ((line.dataset.n || '') !== (mark && mark + ' ')) { if (mark) line.dataset.n = mark + ' '; else delete line.dataset.n; unmeasured(this.top(b)); }
    }
  }
  find(q) {
    const bare = (t) => t.replace(/\s+/g, '').toLowerCase(), want = bare(q); if (!want) return;
    const b = [...this.scroll.querySelectorAll('.hw-paper .hw-b')].find((x) => bare(x._p.c).includes(want)); if (!b) return;
    b.scrollIntoView({ block: 'center' }); b.classList.add('hw-hit'); setTimeout(() => b.classList.remove('hw-hit'), 2400);
  }

  /* ---------- a note beside its number ---------- */
  peek(x) {   // read where it is, without leaving the line
    const a = this.atom(x); if (!noteOf(a) || !a.lists) return; const was = this.card && this.card._a; this.uncard(); if (was === a) return;
    const d = this.card = el('div', 'hw-card'); d._a = a; d.setAttribute('role', 'note'); d.style.setProperty('--z', Math.max(1.12, Math.min(1.3, this.zoom)));
    for (const l of a.lists) d.append(this.list(l)); for (const n of d.querySelectorAll('.hw-num')) n.textContent = signed(a);
    this.host.append(d); x.classList.add('is-on');
    const r = x.getBoundingClientRect(), w = d.offsetWidth, h = d.offsetHeight, v = this.scroll.getBoundingClientRect(), up = r.bottom + 10 + h > innerHeight - 12 && r.top - h - 10 > v.top;
    Object.assign(d.style, { left: Math.min(innerWidth - w - 12, Math.max(12, r.left + r.width / 2 - w / 2)) + 'px', top: (up ? r.top - h - 10 : r.bottom + 10) + 'px' }); d.classList.toggle('is-up', up);
  }
  uncard() { if (!this.card) return false; this.card.remove(); this.card = null; for (const x of this.scroll.querySelectorAll('.hw-fn.is-on')) x.classList.remove('is-on'); return true; }
  jump(x) {   // from a note back to its place in the text
    const a = x.closest('.hw-note')._a, to = this.refOf(a); if (!to) return;
    if (this.editing) { this.caret(to.closest('.hw-b'), visible(to.closest('.hw-b')._p).indexOf(+to.dataset.a) + 1); return; }
    to.scrollIntoView({ block: 'center' }); to.classList.add('hw-hit'); setTimeout(() => to.classList.remove('hw-hit'), 1600);
  }
  refOf(a) { return [...this.scroll.querySelectorAll('.hw-paper .hw-fn')].find((y) => this.atom(y) === a); }
  toNote(a) { const d = this.scroll.querySelectorAll('.hw-paper .hw-note'), n = [...d].find((x) => x._a === a), b = n && n.querySelector('.hw-l').lastElementChild; if (b) this.caret(b, visible(b._p).length); }

  /* ---------- editing ---------- */
  setEditing(on) {
    if (!on) { this.flush(); this.lift(); } if (this.win) this.win.close();
    if (on && !('CompressionStream' in window)) { toast('이 브라우저에서는 고칠 수 없습니다'); return; }
    this.editing = on; this.uncard(); this.shut(); this.editable(); this.pend = null;
    if (!on) this.scroll.focus({ preventScroll: true });
    if (this.seek) this.openFind();
    this.paint(); this.drawBar(); this.relay(true);
    if (on && this.drawn && !this.range() && matchMedia('(pointer: fine)').matches) {   // at the first line in sight (not by touch: the keyboard would come up over the page)
      const v = this.scroll.getBoundingClientRect(), top = (x) => x.getBoundingClientRect().top; let b = this.first(v); if (b && top(b) < v.top) b = b.nextElementSibling;
      if (b && top(b) < v.bottom - 40) this.caret(b, 0);
    }
  }
  editable() { for (const a of this.arts) { if (this.editing && this.drawn && !this.win) { a.contentEditable = 'plaintext-only'; if (a.contentEditable !== 'plaintext-only') a.contentEditable = 'true'; a.spellcheck = false; } else a.removeAttribute('contenteditable'); } }
  listen(art) {
    art.addEventListener('beforeinput', (e) => this.before(e)); art.addEventListener('pointerdown', (e) => { this.press = [e.clientX, e.clientY]; this.down = e.pointerType === 'mouse'; });
    art.addEventListener('input', (e) => { const b = this.inBlock(); for (const x of [b, this.comp]) if (x) this.touched.add(x); this.composing = !!e.isComposing; this.comp = b; if (!e.isComposing) this.read(); this.grown(b && b.isConnected ? this.top(b) : this.inBlock() && this.top(this.inBlock())); this.mind(); });
    art.addEventListener('compositionstart', () => {
      this.land(true); let r = this.range(); if (r && (r.cross || r.z.all)) { this.cut(r); r = this.range(); }
      if (r) { const lead = this.lead(r.a.b), line = r.a.b.querySelector('.hw-p'); if (r.a.i < lead) getSelection().setBaseAndExtent(...this.point(line, lead), ...this.point(line, Math.max(lead, r.z.i))); }
      this.composing = true; this.comp = this.inBlock();
    });
    art.addEventListener('compositionend', () => { this.composing = false; setTimeout(() => this.read(), 0); });   // (what was composed is read where it was, wherever the caret has gone meanwhile)
    art.addEventListener('copy', (e) => this.copy(e)); art.addEventListener('cut', (e) => { if (!this.editing) return; this.copy(e); const r = this.range(); if (e.defaultPrevented && r) this.cut(r); });
    art.addEventListener('paste', (e) => {
      if (!this.editing) return; e.preventDefault();
      const cd = e.clipboardData, text = cd.getData('text/plain') || '', html = cd.getData('text/html') || '', why = pasteLost(html, text);
      if (why) toast(why, 4200);
      this.take(text);
    });
    art.addEventListener('drop', (e) => { if (this.editing) e.preventDefault(); });
    art.addEventListener('dragstart', (e) => { if (this.editing) e.preventDefault(); });
    art.addEventListener('click', (e) => {
      const p = this.editing && e.detail === 3 && e.target.closest('.hw-p'); if (p) { const b = p.parentNode; getSelection().setBaseAndExtent(...this.point(p, this.lead(b)), ...this.point(p, visible(b._p).length)); return; }   // (the browser's own runs on to the next paragraph)
      const x = e.target.closest('.hw-fn, .hw-note .hw-num, .hw-note .hw-p[data-n]'); if (!x || (getSelection().toString() && !x.classList.contains('hw-fn'))) return;
      if (!x.classList.contains('hw-fn')) { if (x.dataset.n === undefined || e.offsetX < 16) this.jump(x); }
      else if (this.editing) this.toNote(this.atom(x)); else this.peek(x);
    });
  }
  inBlock() { const s = getSelection(), n = s.rangeCount && s.focusNode; return n && this.scroll.contains(n) ? elementOf(n).closest('.hw-b') : null; }
  // a place in the page → { b: the paragraph's block, i: how many of its visible characters come before }
  spot(node, off, from) {   // (from: a selection begins there)
    const e = elementOf(node); let line = e && e.closest('.hw-p');
    if (!line) {   // (between blocks: the nearest line; the end of a whole list: its end, and what stands under it; so after a table)
      if (e && e._l && off && off >= e.childNodes.length) { const b = e.lastElementChild; return { b, i: visible(b._p).length, all: true }; }
      const d = e && e.closest('.hw-tb'), t = d && $('table', d); if (t && !t.contains(e)) {
        const b = d.parentNode, i = visible(b._p).length, r = document.createRange(); r.setStart(node, off); if (r.comparePoint(t, 0) > 0) return { b, i };
        const next = from && [...b.closest('.hw-paper').querySelectorAll(LINE)].find((x) => (t.compareDocumentPosition(x) & 20) === 4); return next ? { b: next.parentNode, i: 0 } : { b, i, all: !d.nextElementSibling };
      }
      const b = e && e.closest('.hw-b') || (node.nodeType === 1 && (node.childNodes[off] || node.lastChild)); line = b && (b.matches && b.matches('.hw-p') ? b : b.querySelector && b.querySelector('.hw-p'));
      if (!line || !line.closest('.hw-b')) return null;
      return { b: line.closest('.hw-b'), i: 0 };
    }
    const r = document.createRange(); r.setStart(line, 0); r.setEnd(node, off);
    return { b: line.closest('.hw-b'), i: this.chars(r.cloneContents()).length };
  }
  chars(root) {   // a line as the page now has it: its letters, OBJ for a control (a <br> at its end only holds the empty line open)
    let t = '', br = ''; const add = (x) => { if (x) { t += br + x; br = ''; } };
    const go = (n) => { for (const c of n.childNodes) { if (c.nodeType === 3) add(c.data.replace(NILS, '')); else if (c.nodeType === 1) { if (c.dataset && c.dataset.a !== undefined) add(OBJ); else if (c.tagName === 'BR') br += '\n'; else go(c); } } };
    go(root); return t;
  }
  range(sr) {
    const sel = getSelection(); if (!sr) { if (!sel.rangeCount) return null; sr = sel.getRangeAt(0); if (!this.scroll.contains(sr.startContainer)) return null; }
    const a = this.spot(sr.startContainer, sr.startOffset, !sr.collapsed); let z = sr.collapsed ? a : this.spot(sr.endContainer, sr.endOffset); if (!a || !z) return null; if (sr.collapsed) a.all = false;
    if (z.all && z.b !== a.b && z.b.contains(a.b)) { const b = [...z.b.querySelectorAll(LINE)].pop().parentNode; z = { b, i: visible(b._p).length }; }   // (from a cell on: as far as the table goes)
    return { a, z, cross: a.b !== z.b || (!sr.collapsed && !(inLine(sr.startContainer) && inLine(sr.endContainer))) };
  }
  point(line, i) {   // the place in the page after i visible characters of a line
    let left = i, put = null;
    const go = (n) => { for (const c of n.childNodes) { if (put) return;
      if (c.nodeType === 3) { const t = c.data; if (!/[\u200b\ufeff]/.test(t)) { if (left <= t.length) { put = [c, left]; return; } left -= t.length; continue; } for (let k = 0; k <= t.length; k++) { if (!left && !/[\u200b\ufeff]/.test(t[k] || '')) { put = [c, k]; return; } if (k < t.length && !/[\u200b\ufeff]/.test(t[k])) left--; } }
      else if (c.dataset && c.dataset.a !== undefined) { if (!left) { put = [c.parentNode, [...c.parentNode.childNodes].indexOf(c)]; return; } left--; } else if (c.tagName !== 'BR') go(c); } };
    go(line); return put || [line, line.childNodes.length - (line.lastChild && line.lastChild.tagName === 'BR' ? 1 : 0)];
  }
  caret(b, i, zb, zi) {
    const line = b.querySelector('.hw-p'); if (line.classList.contains('hw-none')) { line.classList.remove('hw-none'); this.bared = b; this.stale(b); } const [n, o] = this.point(line, i), art = b.closest('.hw-paper');
    if (document.activeElement !== art) art.focus({ preventScroll: true });
    if (zb) getSelection().setBaseAndExtent(n, o, ...this.point(zb.querySelector('.hw-p'), zi)); else getSelection().collapse(n, o);
    if (this.raf) { cancelAnimationFrame(this.raf); this.raf = 0; this.relay(); }
    this.mind(true);
  }
  // The browser lets the caret stand before and after a table as well, in no line: what is written there would be on the page and
  // nowhere else. On its way into the table it goes on in; else it comes to the line on that side, laid where there is none
  land(over) {   // (over: something is about to be written) → whether it was moved
    const s = getSelection(), o = over && !s.isCollapsed && s.getRangeAt(0), w = o && !inLine(o.startContainer) && elementOf(o.startContainer).closest('.hw-tw');
    if (w) { const b = w.closest('.hw-b'), z = this.spot(o.endContainer, o.endOffset); if (z && (z.b === b ? z.all : z.b === b.nextElementSibling && !z.i)) s.collapse(w, w.childNodes.length); }   // (a table picked out by presses beside it is not written over)
    const n = s.rangeCount && s.isCollapsed ? s.focusNode : null, e = n && elementOf(n), art = e && e.closest('.hw-paper'), at = this.press; if (n) this.press = null;
    const mark = e && e.closest('[data-a]'); if (mark) { s.collapse(mark.parentNode, [...mark.parentNode.childNodes].indexOf(mark) + (s.focusOffset || mark.matches('.hw-num') ? 1 : 0)); return true; }   // (WebKit puts it in a note's mark, where nothing can be written: beside that)
    if (!art || !this.scroll.contains(art) || !e.isContentEditable || inLine(n)) return false;
    const r = s.getRangeAt(0), d = e.closest('.hw-tb'), t = d && $('table', d), go = (x, end) => { if (x) this.caret(x.parentNode, end ? visible(x.parentNode._p).length : this.lead(x.parentNode)); return !!x; };
    if (!t || t.contains(e)) { const all = [...art.querySelectorAll(LINE)].filter((x) => x.isContentEditable), k = all.findIndex((x) => r.comparePoint(x, 0) >= 0); return go(all.at(k), k < 0); }
    const b = d.parentNode, own = b.firstElementChild, q = t.getBoundingClientRect(), was = this.last; let end = r.comparePoint(t, 0) < 0;
    const into = () => { const all = [...t.querySelectorAll(LINE)]; return go(end ? all.at(-1) : all[0], end); };
    if (at && at[1] >= q.top && at[1] <= q.bottom) {   // (a press beside one of its rows: into that row)
      const w = t.parentNode.getBoundingClientRect(), x = end ? Math.min(q.right, w.right) - 4 : Math.max(q.left, w.left) + 4, c = document.caretRangeFromPoint && document.caretRangeFromPoint(x, at[1]);
      if (c && inLine(c.startContainer) && t.contains(c.startContainer)) { s.collapse(c.startContainer, c.startOffset); return true; } return into();
    }
    if (at) end = at[1] > q.bottom;
    else if (end !== (!was || !was.startContainer.isConnected || r.compareBoundaryPoints(0, was) > 0) && into()) return true;
    if (end ? d.nextElementSibling : d.previousElementSibling !== own) return into();   // (between two that stand in one paragraph)
    if (!end && own.matches(LINE)) return go(own, true);
    const by = end ? b.nextElementSibling : b.previousElementSibling, x = by && by.firstElementChild; if (x && x.matches(LINE) && (end || x === by.lastElementChild)) return go(x, !end);
    this.lay(b, t, end); return true;
  }
  // a line laid beside a table: the list has it while the caret is there, and keeps it once something is written on it (step)
  lay(b, t, end) {
    this.lift(); const l = b.parentNode._l, before = l.paras, p = b._p, i = before.indexOf(p) + (end ? 1 : 0), two = { paras: [p] };
    split(two, 0, end ? p.c.length : real(p, 0)); l.paras = end ? [...before.slice(0, i), two.paras[1], ...before.slice(i)] : before.flatMap((x) => (x === p ? two.paras : [x])); if (!end) b._p = two.paras[1];
    const c = [...t.querySelectorAll('td')].filter((x) => x._c).at(end ? -1 : 0)._c.list, k = end ? c.paras.length - 1 : 0;
    this.laid = { l, before, now: l.paras, q: l.paras[i], b, p, from: [c, k, end ? visible(c.paras[k]).length : 0] }; this.draw([l], [l, i, 0]);
  }
  lift() {   // the caret has left it: gone again, unless something is on it
    if (!this.laid) return; for (const b of (this.box(this.laid.l) || {}).children || []) if (b._p === this.laid.q) this.touched.add(b); this.flush(); const x = this.laid; this.laid = null; if (!x || x.l.paras !== x.now) return; x.l.paras = x.before; x.b._p = x.p; this.draw([x.l]);
  }
  unlaid(f) {   // f done without a line that nothing is written on yet, and without what a window only shows
    const x = this.laid, on = x && x.l.paras === x.now, shown = this.trial || []; for (const p of shown) p.l.paras = p.before; if (on) x.l.paras = x.before;
    try { return f(); } finally { if (on) x.l.paras = x.now; for (const p of shown) p.l.paras = p.after; }
  }
  // what a window sets is seen on the page at once: done anew, at each change, from what was there when it was opened (act: none, all
  // as it was) → '' or the words why not
  tried(act) {
    const had = this.trial || []; for (const p of [...had].reverse()) p.l.paras = p.before; const got = act ? act() : [], no = typeof got === 'string'; this.trial = no ? null : got;
    this.draw([...new Set([...had, ...(no ? [] : got)].map((p) => p.l))]); return no ? got : '';
  }
  settle(at, to = at) { const got = this.trial; this.trial = null; if (got && got.length) this.step(once(got), at, to); }   // … and is one step
  where() {   // where the caret is: [its list, which paragraph, how far into it], its section, and in the text itself [which paragraph, at which place of its characters] (null at its very beginning)
    const r = this.here(), b = r ? r.a.b : this.arts[0]._body.firstElementChild, art = b.closest('.hw-paper'), l = b.parentNode._l, i = l ? l.paras.indexOf(b._p) : -1;
    return { at: r && i >= 0 ? [l, i, r.a.i] : null, sec: art._s, place: r && l === art._s.list && (i || r.a.i) ? [i, real(b._p, r.a.i)] : null };
  }
  mind(far) {   // the caret in sight: above the keyboard and the tools on it, below what is over the page
    const s = getSelection(); if (this.win || !s.rangeCount || !this.scroll.contains(s.focusNode)) return; const q = document.createRange(); q.setStart(s.focusNode, s.focusOffset);
    const r = q.getClientRects()[0] || elementOf(s.focusNode).getBoundingClientRect(), v = this.scroll.getBoundingClientRect(), low = this.low();
    if (r.top < v.top + 8 || r.bottom > low - 12) { const mid = far && (r.bottom < v.top || r.top > low); this.scroll.scrollTop += mid ? r.top - (v.top + low) / 2 : r.top < v.top + 8 ? r.top - v.top - 28 : r.bottom - low + 28; }
  }
  low() { const v = this.scroll.getBoundingClientRect().bottom, bar = this.bar.getBoundingClientRect(), end = window.visualViewport ? visualViewport.height + visualViewport.offsetTop : v; return Math.min(v, end, isPhone() && this.editing && bar.height ? (this.popup || this.bar).getBoundingClientRect().top : v); }
  // what is on the page put into the model: every paragraph written in since, and the one the caret is in
  read() {
    if (this.composing || !this.editing || !this.drawn) return; this.gather(); const here = this.inBlock(), all = new Set(this.touched); this.touched.clear(); if (here) all.add(here);
    let lost = false; for (const b of all) if (b.isConnected && !this.readLine(b, b === here)) lost = true; if (lost) this.redraw();
  }
  readLine(b, here) {   // one of them; false where the page is not what the model could have made of it
    const holder = b.parentNode, l = holder._l, line = b.querySelector(':scope > .hw-p'), p = b._p; if (!line || !l || !l.paras.includes(p) || holder.children.length !== l.paras.length || [...holder.children].some((x, i) => x._p !== l.paras[i] || !x.firstElementChild?.matches('.hw-p'))) return false;
    const r = here && this.range(), lead = this.lead(b), pend = this.pend && this.pend.line === line ? this.pend : null, marks = [...line.querySelectorAll('[data-a]')], got = typed(this.doc, p, this.chars(line), marks.map((x) => +x.dataset.a), { lead, pend, gone: this.gone && this.gone.p === p ? this.gone : null }); if (!got) return false;
    let c = r ? r.z.i : 0; if (got.num !== null && (got.num < 0 || c <= got.num)) c += lead;
    const q = got.p, prev = l.paras; if (q === p && got.num === null) return true; if (got.pend) this.pend = null; if (isIOS()) this.gone = got.gone && { ...got.gone, p: q };   // (iOS joins 한글 letters by taking the last one out and typing the fuller one)
    if (q !== p) { const k = prev.indexOf(p); l.paras = prev.map((x) => (x === p ? q : x)); b._p = q; this.step([{ l, before: prev, after: l.paras }], [l, k, got.to], [l, k, c], p.k); }
    const now = visible(q).filter((n) => stands(q, n)); if (got.num === null) marks.forEach((x, i) => { x.dataset.a = now[i]; });
    if (got.num !== null || !this.fits(line, q)) { if (got.num !== null || !isIOS()) this.rewrite(b, here && c); else this.odd = b; }   // (iOS joins 한글 letters by what stands before the caret, and must find it as it was)
    if (now.length !== visible(p).filter((n) => stands(p, n)).length) { this.stale(b); this.renumber(); }
    return true;
  }
  gather() {   // words the browser has put where there is no line: taken up, and written where the caret comes to from there
    const s = getSelection(), n = s.focusNode, e = n && elementOf(n); if (!e || !this.scroll.contains(e) || !e.closest('.hw-paper') || inLine(n)) return;
    const w = document.createTreeWalker(e, 5, (x) => (x.nodeType === 3 ? 1 : x.matches('.hw-p, .hw-lost') ? 2 : 3)), out = []; while (w.nextNode()) out.push(w.currentNode);
    const text = out.map((x) => x.data.replace(NILS, '')).join(''); if (!text.trim()) return;
    s.collapse(out[0].parentNode, [...out[0].parentNode.childNodes].indexOf(out[0])); out.forEach((x) => x.remove()); if (this.land()) this.put(text);
  }
  rewrite(b, i) { const line = b.querySelector('.hw-p'); line.innerHTML = this.inner(b._p); if (i !== false) getSelection().collapse(...this.point(line, i)); }
  fits(line, q) {   // whether each letter on the page has the look the model gives it, and an empty last line is held open
    const at = visible(q); let i = 0, ok = !this.held(q) || (!!line.lastChild && line.lastChild.tagName === 'BR');
    const go = (n) => { for (const c of n.childNodes) { if (!ok) return; if (c.nodeType === 3) { let last = null; for (let k = c.data.replace(NILS, '').length; k > 0; k--, i++) { const f = q.ch[at[i]]; if (f !== last) { last = f; if (!f || !n.classList.contains(this.css('c', f.id))) { ok = false; return; } } } } else if (c.dataset && c.dataset.a !== undefined) i++; else go(c); } };
    go(line); return ok;
  }
  // one step of 되돌리기: the lists it changed, as they were and as they are; typing in one paragraph within a moment is one step
  step(parts, from, to, typing) {
    const x = this.laid, on = x && parts.find((q) => q.l === x.l && q.before === x.now); if (on) { on.before = x.before; from = x.from; this.laid = null; }   // (written on: the line laid is taken back with it)
    const t = Date.now(), last = this.undo[this.undo.length - 1];
    if (typing && last && last.typing === typing && last.parts[0].l === parts[0].l && t - last.t < 900) { last.parts[0].after = parts[0].after; last.to = to; last.t = t; }
    else { this.undo.push({ parts, from, to, typing, t }); if (this.undo.length > 300) this.undo.shift(); }
    this.redo = []; this.dirty(); this.moved = true;   // (the places found are to be sought again)
  }
  note(l, before, from, to) { this.step([{ l, before, after: l.paras }], [l, ...from], [l, ...to]); }
  fold(n) {   // what was done since there were n steps, as one
    if (this.undo.length <= n + 1) return; const all = this.undo.splice(n);
    this.undo.push({ parts: once(all.flatMap((x) => x.parts)), from: all[0].from, to: all[all.length - 1].to, typing: null, t: Date.now() });
  }
  dirty() { this.saved = false; this.rev++; this.paint(); this.countLater(); this.checkSoon(); clearTimeout(this.keepT); const now = Date.now(); this.since ||= now; const scale = keepScale(this.doc.sections.reduce((n, s) => n + s.list.paras.length, 0), (this.was && this.was.byteLength) || 0); this.keepT = setTimeout(() => this.keep(), Math.max(0, Math.min(KEEP_MS * scale, this.since + KEEP_MAX * scale - now))); }
  back(again) {
    this.flush(); const from = again ? this.redo : this.undo, x = from.pop(); if (!x) return; this.lift();
    for (const p of x.parts) p.l.paras = again ? p.after : p.before;
    x.typing = null; (again ? this.undo : this.redo).push(x); this.dirty(); this.moved = true; this.draw(x.parts.map((p) => p.l), again ? x.to : x.from);
  }
  flush() { this.composing = false; this.read(); }   // (a word still being composed is read as it stands)
  box(l) { return [...this.scroll.querySelectorAll('.hw-paper .hw-l')].find((x) => x._l === l); }
  draw(lists, at) {   // lists as they now are: a paragraph that is the same keeps its place on the page
    this.pend = null; let anew = lists.includes(this.doc.spine); if (anew) this.arrange();
    const boxes = new Map([...this.scroll.querySelectorAll('.hw-paper .hw-l')].map((x) => [x._l, x]));
    for (const l of lists) {
      const d = boxes.get(l); if (!d || !d.isConnected) continue;   // (in a table, or a note, that is drawn with what holds it, or is there no more)
      const have = new Map([...d.children].map((b) => [b._p, b])), gone = new Set(have.keys()); let was = d.firstElementChild; const clear = () => { while (was && !l.paras.includes(was._p)) { const x = was; was = was.nextElementSibling; x.remove(); } }; clear();
      l.paras.forEach((p) => { const b = have.get(p) || this.block(p); gone.delete(p); if (was === b) was = b.nextElementSibling; else d.insertBefore(b, was); clear(); });
      for (const p of gone) have.get(p).remove();
      const t = d.closest('.hw-note') || d.closest('.hw-b'); if (t) unmeasured(this.top(t));
    }
    for (const x of this.arts) { if (lists.includes(x._s.list)) { const m = margins(x._s); if (!alike(m, x._marg)) x._marg = m; } if (x._set !== x._s.set) { x._set = x._s.set; anew = true; } }   // (another paper, or other notes)
    if (anew) this.size(); this.renumber(); this.relay(anew); if (at && this.editing) this.stand(at); this.countLater(); this.checkSoon();
  }
  stand([l, i, v, zl, zi, zv]) {   // the caret, or the selection, put back
    const d = this.box(l), b = d && d.children[i], z = zl && this.box(zl), zb = z && z.children[zi]; if (b) this.caret(b, v, zb, zv);
  }
  redraw() {   // the page did what the model does not know: the words it has beyond the model are taken in, and all is drawn again from it
    if (!this.drawn) return; const y = this.scroll.scrollTop, r = this.range(), parts = []; let b = r && r.a.b; while (b && !b._p) b = b.previousElementSibling;
    const l = b && b.parentNode._l, k = l ? l.paras.indexOf(b._p) : -1; let at = k < 0 ? null : [l, k, b === r.a.b ? r.a.i : visible(b._p).length];
    for (const d of this.scroll.querySelectorAll('.hw-paper .hw-l')) { const q = this.beyond(d); if (!q) continue; const l = d._l, before = l.paras, [k, v, text] = q; l.paras = before.map((p, i) => (i === k ? edit(p, real(p, v), 0, text, lookAt(p, v)) : p)); parts.push({ l, before, after: l.paras }); at = [l, k, v + text.length]; }
    if (parts.length) this.step(parts, at, at);
    this.touched.clear(); for (const art of this.arts) { art._body.replaceChildren(...art._s.list.paras.map((p) => this.block(p))); art._foot.replaceChildren(); art._ends.replaceChildren(); }
    this.renumber(); this.relay(); this.scroll.scrollTop = y; if (at) this.stand(at);
  }
  beyond(d) {   // the letters a list has on the page and not in the model: [in which paragraph, at which place, the letters]
    const bare = (t) => t.replace(/[\n\u200b\ufeff\r]/g, '').replace(/\u00a0/g, ' '), letter = (p) => (k) => !stands(p, k) && p.c[k] !== '\n', had = d._l.paras.map((p) => bare(visible(p).filter(letter(p)).map((k) => p.c[k]).join(''))), was = had.join(''); let now = '', s = 0, e = 0;
    const go = (n) => { for (const c of n.childNodes) if (c.nodeType === 3) now += bare(c.data); else if (c.matches && !c.matches('.hw-l, .hw-lost, [data-a]')) go(c); }; go(d);
    while (s < was.length && was[s] === now[s]) s++; while (e < Math.min(was.length, now.length) - s && was.at(-1 - e) === now.at(-1 - e)) e++;
    const text = now.slice(s, now.length - e); if (!text.trim()) return null;
    let k = 0, n = s; while (k < had.length - 1 && n > had[k].length) n -= had[k++].length;
    const p = d._l.paras[k], at = visible(p); let v = 0; while (v < at.length && (n || (p.at[at[v]] || {}).k === 'num')) if (letter(p)(at[v++])) n--;
    return [k, v, text];
  }
  before(e) {
    if (!this.editing) { e.preventDefault(); return; }
    const t = e.inputType; if (this.popup) this.shut();
    if (t === 'historyUndo' || t === 'historyRedo') { e.preventDefault(); if (!this.win && !document.querySelector(OVER)) this.back(t === 'historyRedo'); return; }
    if (/^format/.test(t) || t === 'insertFromDrop' || t === 'deleteByDrag') { e.preventDefault(); return; }
    const moved = !this.composing && this.land(!/^delete/.test(t)), sr = !moved && e.getTargetRanges && e.getTargetRanges()[0], r = this.range(sr || undefined), here = this.range();
    if (!here || (moved && (/^delete/.test(t) || (this.laid && /^insert(Paragraph|LineBreak)/.test(t))))) { e.preventDefault(); return; }   // (beside a table: Enter only lays a line)
    if (t === 'insertParagraph' || (t === 'insertLineBreak' && !this.shift)) { e.preventDefault(); this.put('\n'); return; }
    if (t === 'insertLineBreak') { e.preventDefault(); this.put('\v'); return; }
    if (/^delete/.test(t)) {
      const back = !/Forward/.test(t), end = visible(here.a.b._p).length, one = !some(here), lead = this.lead(here.a.b), unit = /Word/.test(t) ? 'word' : /Line/.test(t) ? 'lineboundary' : 'character';
      if (here.cross || here.z.all) { e.preventDefault(); this.cut(here); return; }
      if (one && back && here.a.i === lead && lead) { e.preventDefault(); return; }
      if (lead && r && r.a.i < lead) { e.preventDefault(); this.cut({ a: r.a, z: r.z }); return; }
      if (one && ((back && here.a.i === 0) || (!back && here.a.i === end))) { e.preventDefault(); this.join(here.a.b, back); return; }
      if (one && (this.pend || (lead && back && unit !== 'character'))) { e.preventDefault(); this.rub(here.a.b, back, unit); return; }
      if (r && r.cross) e.preventDefault();   // (a line or a word that would run into the next paragraph)
      return;
    }
    const lead = this.lead(here.a.b);
    if ((moved || here.cross || here.z.all || here.a.i < lead) && e.cancelable) { e.preventDefault(); this.put(e.data || ''); }
  }
  // a letter, a word or a line taken out by the caret: past the place kept for a look, and not a note's number with it
  rub(b, back, unit) {
    if (this.pend) { const { x, line, i } = this.pend; this.pend = null; x.remove(); getSelection().collapse(...this.point(line, i)); }
    getSelection().modify('extend', back ? 'backward' : 'forward', unit); const r = this.range(); if (r) this.cut(r.a.b === b ? r : { a: { b, i: 0 }, z: r.z, cross: r.z.b !== b });
  }
  // a note's own number, before which nothing is written and which goes only with the note
  lead(b) { const n = b.parentNode.parentNode; if (!n._a || b !== b.parentNode.firstElementChild) return 0; return visible(b._p).findIndex((k) => b._p.at[k] && b._p.at[k].k === 'num') + 1; }
  // the end of a stretch as far as the list it begins in goes: [the last block of that list, how far into it]
  within(r) {
    const d = r.a.b.parentNode; let zb = r.z.b, zi = r.z.i;
    while (zb && zb.parentNode !== d) { const up = zb.parentNode.closest('.hw-b'); if (!up) { zb = d.lastElementChild; zi = visible(zb._p).length; break; } zb = up; zi = 0; }
    return [zb, zi];
  }
  cut(r) {   // what is selected taken out; from the text into a table, or into a note, only as far as the first list goes
    const A = r.a.b.closest('td'), Z = r.z.b.closest('td'), T = A && A.closest('table'); if (T && Z && A !== Z && Z.closest('table') === T) return this.clear(r, T);
    const d = r.a.b.parentNode, l = d && d._l; if (!l) return false;
    const [zb, zi] = this.within(r), i = l.paras.indexOf(r.a.b._p), j = l.paras.indexOf(zb._p), all = !!r.z.all; if (i < 0 || j < i) return false;
    const before = l.paras, n = Math.max(r.a.i, this.lead(r.a.b)); if (i === j && zi <= n && !all) { this.stand([l, i, n]); return true; }
    cut(l, i, real(before[i], n), j, zi ? real(before[j], zi) : 0, all);
    this.note(l, before, [i, n], [i, n]); this.draw([l], [l, i, n]); return true;
  }
  clear(r, T) {   // over several cells of a table: what is selected in each
    const by = new Map(), pos = [r.a.b.parentNode._l, r.a.b.parentNode._l.paras.indexOf(r.a.b._p), r.a.i];
    for (const { b, from, to } of this.spans(r)) { if (b.closest('table') !== T) continue; const l = b.parentNode._l, j = l.paras.indexOf(b._p), x = by.get(l); if (x) { x.j = j; x.to = to; } else by.set(l, { i: j, from, j, to }); }
    const parts = [...by].map(([l, x]) => { const before = l.paras; cut(l, x.i, real(before[x.i], x.from), x.j, x.to ? real(before[x.j], x.to) : 0); return { l, before, after: l.paras }; });
    this.step(parts, pos, pos); this.draw(parts.map((p) => p.l), pos); return true;
  }
  // the caret's place as the model has it: { l, i, v, p, at, b }. What was selected is taken out first (like: the look of its first
  // letter); with keep it stays, and the place is where it ends
  spotOut(keep) {
    this.flush(); this.land(true); let r = this.range(), like; if (!r) return null;
    if (some(r) && keep) { const x = this.spans(r).pop(); if (x) { let i = x.to; const p = x.b._p, at = visible(p); while (keep === 'word' && i > x.from + 1 && p.c[at[i - 1]] === ' ') i--; r = { a: { b: x.b, i } }; } else r = { a: r.z }; }
    else if (some(r)) { const p = r.a.b._p, k = visible(p)[Math.max(r.a.i, this.lead(r.a.b))]; like = k === undefined ? undefined : p.ch[k]; if (!this.cut(r)) return null; r = this.range(); if (!r) return null; }
    const l = r.a.b.parentNode._l, i = l ? l.paras.indexOf(r.a.b._p) : -1; if (i < 0) return null; const v = Math.max(r.a.i, this.lead(r.a.b)); return { l, i, v, p: l.paras[i], at: real(l.paras[i], v), b: r.a.b, like };
  }
  put(text) {   // text put at the caret; each line break begins a paragraph, \v only a line
    const steps = this.undo.length, pend = this.pend, h = this.spotOut(); if (!h) return; const { l, p } = h; let { i, at, v: vis } = h;
    const before = l.paras, from = [i, vis], like = h.like || lookAt(p, vis), rows = String(text).replace(/\r\n?/g, '\n').replace(/\n+$/, (m) => (text === '\n' ? '\n' : '')).split('\n').map((x) => x.replaceAll('\v', '\n'));
    l.paras = before.map((x) => { if (x !== p) return x; const q = edit(p, at, 0, rows[0], like); return pend && rows[0] ? setChar(this.doc, q, at, rows[0].length, pend.set) : q; }); at += rows[0].length; vis += rows[0].length;
    for (const row of rows.slice(1)) { split(l, i++, at); l.paras = l.paras.map((x, k) => (k === i ? edit(x, 0, 0, row, like) : x)); at = row.length; vis = row.length; }
    const open = pend && text === '\n', bare = open && !visible(l.paras[i]).length; if (bare) l.paras = l.paras.map((x, k) => (k === i ? setChar(this.doc, x, 0, x.c.length, pend.set) : x));
    this.note(l, before, from, [i, vis]); this.fold(steps); this.draw([l], [l, i, vis]); if (open && !bare) this.char(pend.set);   // (a look chosen for what is typed next goes on to the new line)
  }
  join(b, back) {   // Backspace at a paragraph's start, Delete at its end
    this.flush(); const l = b.parentNode._l; let j = l.paras.indexOf(b._p); const before = l.paras;
    if (!back) j++; if (!j && back) { const n = this.doc.sections.findIndex((s) => s.list === l); if (n > 0) this.joinSec(n); return; } if (j < 1 || j >= l.paras.length) return; if (this.laid && this.laid.q === b._p) { getSelection().modify('move', back ? 'backward' : 'forward', 'character'); return; }   // (a line only laid goes by itself)
    const a = l.paras[j - 1], z = l.paras[j], n = visible(a).length, was = back ? [j, 0] : [j - 1, n];
    if (z.brk) { l.paras = before.map((p) => (p === z ? setBreak(p, false) : p)); this.note(l, before, was, was); this.draw([l], [l, ...was]); return; }   // (the page break first)
    if (under(a).length && visible(z).length) return;   // (a line is not drawn up into a table)
    if (under(a).length || (under(z).length && !a.c)) { if (under(a).length) { if (z.c) return; l.paras = before.filter((p) => p !== z); } else l.paras = before.filter((p) => p !== a).map((p) => (p === z ? setBreak(z, a.brk) : p)); }
    else if (!a.c && !z.at.some((x) => x && x.sec)) l.paras = before.filter((p) => p !== a).map((p) => (p === z ? setBreak(z, a.brk) : p));   // (an empty line goes: the text below keeps its look)
    else merge(l, j);
    const t = under(a).filter((x) => x.k === 'table').pop(), c = t && t.table.rows.flat().pop(), to = c ? [c.list, c.list.paras.length - 1, visible(c.list.paras.at(-1)).length] : [l, j - 1, n];   // (from the line under a table into its last cell)
    this.step([{ l, before, after: l.paras }], [l, ...was], to); this.draw([l], to);
  }

  /* ---------- the clipboard ---------- */
  // what is selected as text, a note's number left out; within this document it goes back in with its shapes, notes and tables
  copy(e) {
    const r = this.range(); if (!r || !some(r)) return; if (this.editing) this.flush();
    const text = this.spans(r).map(({ b, from, to }) => { const p = b._p; return visible(p).slice(from, to).filter((k) => !p.at[k] || p.at[k].k === 'ch').map((k) => p.c[k]).join(''); }).join('\n');
    e.preventDefault(); e.clipboardData.setData('text/plain', text); const l = r.a.b.parentNode._l, [zb, zi] = this.within(r), i = l ? l.paras.indexOf(r.a.b._p) : -1, j = l ? l.paras.indexOf(zb._p) : -1;
    this.clip = i >= 0 && j >= i ? { text, cut: slice(this.doc, l, i, r.a.i ? real(l.paras[i], r.a.i) : 0, j, r.z.all && zb === r.z.b ? zb._p.c.length : zi ? real(l.paras[j], zi) : 0) } : null;
  }
  take(text) {
    const mine = this.clip && this.clip.text.replace(/\s/g, '') === text.replace(/\s/g, '') ? this.clip.cut : null; if (!mine) { if (text) this.put(text); return; }
    const steps = this.undo.length, h = this.spotOut(); if (!h) return; const { l, i, v } = h, before = l.paras;
    const [k, at] = paste(this.doc, l, i, h.at, mine, { notes: this.isBody(h.b) }), to = visible(l.paras[k]).filter((n) => n < at).length;
    this.note(l, before, [i, v], [k, to]); this.fold(steps); this.draw([l], [l, k, to]);
  }
  isBody(b) { return !b.closest('.hw-note, .hw-box, .hw-pic, .hw-cap'); }

  /* ---------- the tools ---------- */
  // the paragraphs a selection runs over, each with the part of it: [{ b, from, to }]
  spans(r) {
    if (!r.cross) return [{ b: r.a.b, from: r.a.i, to: r.z.i }];
    const all = [...r.a.b.closest('.hw-paper').querySelectorAll('.hw-b')], i = all.indexOf(r.a.b), j = all.indexOf(r.z.b); if (i < 0 || j < i) return [];
    return all.slice(i, j + 1).map((b) => ({ b, from: b === r.a.b ? r.a.i : 0, to: b === r.z.b ? r.z.i : visible(b._p).length })).filter((x) => x.b !== r.z.b || x.to || !visible(x.b._p).length);
  }
  here() {   // the selection the tools work on: the last one in the text, when the caret is now in a box of ours
    this.flush(); let r = this.range(); if (r || !this.last || !this.last.startContainer.isConnected) return r;
    const s = getSelection(); this.last.startContainer.parentNode.closest('.hw-paper').focus({ preventScroll: true }); s.removeAllRanges(); s.addRange(this.last); r = this.range(); return r;
  }
  // every paragraph of the selection made anew by make(p, from, to), in one step, with the selection kept
  change(r, make) {
    const spans = this.spans(r), lists = new Map(), at = (x) => [x.b.parentNode._l, x.b.parentNode._l.paras.indexOf(x.b._p), x.i], pos = r.cross || r.a.i !== r.z.i ? [...at(r.a), ...at(r.z)] : at(r.a);
    for (const { b, from, to } of spans) { const l = b.parentNode._l, q = make(b._p, from, to); if (!q || q === b._p) continue; if (!lists.has(l)) lists.set(l, new Map()); lists.get(l).set(b._p, q); }
    if (!lists.size) return; const parts = [...lists].map(([l, m]) => { const before = l.paras; l.paras = before.map((p) => m.get(p) || p); return { l, before, after: l.paras }; });
    this.step(parts, pos, pos); this.draw(parts.map((p) => p.l), pos); this.selected();
  }
  shape(p, i) { return lookAt(p, i).id; }
  char(set) {   // set: what is to change, or a function of what is there
    const r = this.here(); if (!r) return; const of = (id) => (typeof set === 'function' ? set(this.doc.char(id)) : set), none = !r.cross && r.a.i === r.z.i;
    if (none && visible(r.a.b._p).length) {   // nothing selected: the look of what is typed next, in a span of its own at the caret
      if (!inLine(getSelection().focusNode)) this.caret(r.a.b, r.a.i); const line = r.a.b.querySelector('.hw-p'), was = this.pend && this.pend.line === line && this.pend.i === r.a.i ? this.pend : null, base = this.shape(r.a.b._p, r.a.i), all = { ...(was ? was.set : {}), ...of(was ? this.doc.withChar(base, was.set) : base) };
      const own = !was && [...line.classList].find((k) => k[0] === 'c'); if (own) { line.classList.replace(own, this.css('e', r.a.b._p.end.id)); this.rewrite(r.a.b, r.a.i); }   // (begun empty, in the look of its line)
      const x = was ? was.x : el('span'); x.className = this.css('c', this.doc.withChar(base, all));
      if (!was) {
        x.textContent = '\u200b'; const g = document.createRange(), s = getSelection(); g.setStart(s.focusNode, s.focusOffset); g.insertNode(x);
        const run = x.parentNode, rest = run.cloneNode(); if (run !== line) { while (x.nextSibling) rest.append(x.nextSibling); run.after(x, rest); }   // (out of the letters it stands among: it would look as they do)
      }
      getSelection().collapse(x.firstChild, x.firstChild.length); this.pend = { x, line, i: r.a.i, set: all }; this.selected(); return;
    }
    this.change(r, (p, from, to) => {
      const at = visible(p); if (!at.length) return setChar(this.doc, p, 0, p.c.length, of(p.end.id)); if (to <= from) return p;
      const whole = !from && to >= at.length; let a = whole ? 0 : at[from]; const z = whole ? p.c.length : at[to - 1] + 1; if (typeof set !== 'function') return setChar(this.doc, p, a, z - a, set);
      let q = p; while (a < z) { let e = a + 1; while (e < z && p.ch[e] === p.ch[a]) e++; q = setChar(this.doc, q, a, e - a, of(p.ch[a].id)); a = e; } return q;
    });
  }
  para(set) { const r = this.here(); if (r) this.change(r, (p) => setPara(this.doc, p, typeof set === 'function' ? set(this.doc.para(p.pid)) : set)); }
  selected() {   // the caret has moved
    if (this.composing && this.inBlock() !== this.comp) this.flush();   // (some keyboards never say that a word is done)
    if (!this.composing && !this.down) this.land(); const b = this.inBlock(), s = getSelection(), on = (n) => n && (elementOf(n).closest('.hw-b') || {})._p; if (this.laid && !this.composing && ![on(s.anchorNode), on(s.focusNode)].includes(this.laid.q)) this.lift();
    if (this.odd && b !== this.odd) { if (this.odd.isConnected) this.rewrite(this.odd, false); this.odd = null; }
    if (this.bared && b !== this.bared) { const x = this.bared; this.bared = null; if (x.isConnected && under(x._p).length && !visible(x._p).length) { x.querySelector('.hw-p').classList.add('hw-none'); this.stale(x); } }   // (the line over a table, open only while the caret is in it)
    const r = this.range(); if (!r) return; this.last = getSelection().getRangeAt(0).cloneRange();
    if (this.pend && !(this.pend.line === r.a.b.querySelector('.hw-p') && this.pend.x.contains(getSelection().focusNode))) { const x = this.pend.x; this.pend = null; if (x.textContent === '\u200b') x.remove(); }
    this.showState(r); this.countLater();
  }
  stateOf(r) {
    const spans = this.spans(r), none = !r.cross && r.a.i === r.z.i, ids = new Set(), pids = new Set(), b = r.a.b, cell = b.closest('td');
    for (const { b: x, from, to } of spans) { const p = x._p, at = visible(p); pids.add(p.pid); if (none) ids.add(this.pend ? this.doc.withChar(this.shape(p, from), this.pend.set) : this.shape(p, from)); else if (!at.length) ids.add(p.end.id); else for (const k of at.slice(from, to)) ids.add(p.ch[k].id); }
    const cs = [...ids].map((i) => this.doc.char(i)), ps = [...pids].map((i) => this.doc.para(i)), one = (l, k) => (l.length && l.every((x) => (x[k] || '') === (l[0][k] || '')) ? l[0][k] || '' : null), lh = one(ps.map((p) => ({ lh: typeof p.lh === 'object' ? +p.lh.pt.toFixed(1) + 'pt' : Math.round((p.lh || 1.6) * 100) + '%' })), 'lh');
    return { ...Object.fromEntries(['b', 'i', 'u', 's', 'sup', 'sub', 'font', 'latin', 'size', 'color', 'shade'].map((k) => [k, one(cs, k)])), align: one(ps, 'align'), lh, left: one(ps, 'left'), indent: one(ps, 'indent'), cell: cell && cell._c && b.closest('.hw-paper') ? cell : null, body: this.isBody(b), note: !!b.closest('.hw-foot'), main: b.parentNode.classList.contains('hw-body'), brk: !!b._p.brk };
  }
  showState(r) {
    if (!r) return; const s = this.now = this.stateOf(r), on = { sec: s.main && !r.a.i && this.arts.some((x, i) => i && x._body.firstElementChild === r.a.b), b: s.b, i: s.i, u: s.u, s: s.s, sup: s.sup, sub: s.sub, brk: s.main && s.brk && !r.a.i, table: !!s.cell }, pt = (n) => (n === null ? '' : +(+n || 0).toFixed(1) + 'pt');
    const val = { font: shownFace(s.font || ''), latin: s.latin ?? null, size: s.size ? +(+s.size).toFixed(1) : '', lh: s.lh || '', left: pt(s.left), indent: pt(s.indent) };
    for (const box of [this.bar, this.popup]) if (box) {
      for (const b of box.querySelectorAll('[data-t]')) { const t = b.dataset.t, v = b.dataset.v; if (t in on) { b.classList.toggle('is-on', !!on[t]); b.setAttribute('aria-pressed', !!on[t]); } else if (t === 'align') { const y = s.align === v; b.classList.toggle('is-on', y); b.setAttribute('aria-pressed', y); } else if (v !== undefined && t in val && b.classList.contains('hw-opt')) b.classList.toggle('is-on', String(val[t]) === v); if (t === 'note') { b.disabled = !s.body && !s.note; const w = s.note ? '각주 모양' : '각주 넣기'; if (b.title !== w) { b.title = w; b.setAttribute('aria-label', w); } } else if (t === 'brk' || t === 'sec') b.disabled = !s.main; }
      const tb = box.querySelector('[data-pop=table]'); if (tb) tb.disabled = !s.body;
      for (const x of box.querySelectorAll('[data-val]')) { const v = String(val[x.dataset.val]); if (x.textContent !== v) x.textContent = v; }
      for (const x of box.querySelectorAll('[data-ink]')) x.style.background = s[x.dataset.ink] || (x.dataset.ink === 'color' ? '#000' : 'transparent');
      const al = box.querySelector('[data-pop=align]'); if (al) al.innerHTML = ICO[s.align || 'justify'];
    }
  }
  drawBar() {   // one strip: whole where there is room, gathered where there is less, and on a phone sliding above the keyboard
    this.shut(); if (!this.editing) { this.bar.replaceChildren(); return; }
    const W = this.host.clientWidth, mode = W < 640 ? 'phone' : W < 1000 ? 'slide' : W < 1330 ? 'mid' : 'full'; this.bar.dataset.mode = mode;
    const t = (k, label, face, keys = '', x = '') => `<button type="button" class="hw-t" data-t="${k}" aria-label="${label}" title="${label}${keys ? ` (${keys})` : ''}"${x}>${face}</button>`, pop = (k, label, face, cls = '') => `<button type="button" class="hw-t ${cls}" data-t="pop" data-pop="${k}" aria-haspopup="true" aria-expanded="false" aria-label="${label}" title="${label}">${face}</button>`;
    const g = {
      undo: t('undo', '되돌리기', ICO.undo, 'Ctrl+Z') + t('redo', '다시 하기', ICO.redo, 'Ctrl+Y'),
      font: pop('font', '글꼴', '<span data-val="font"></span>', 'hw-wide'), size: t('size-', '글자 작게', '−', 'Ctrl+[') + pop('size', '글자 크기', '<span data-val="size"></span>', 'hw-num1') + t('size+', '글자 크게', '+', 'Ctrl+]'),
      b: t('b', '굵게', '<b>가</b>', 'Ctrl+B'), i: t('i', '기울임', '<i>가</i>', 'Ctrl+I'), u: t('u', '밑줄', '<u>가</u>', 'Ctrl+U'), s: t('s', '취소선', '<s>가</s>'),
      color: pop('color', '글자색', '<span class="hw-ink">가<i data-ink="color"></i></span>'), shade: pop('shade', '형광', '<span class="hw-ink hw-mark">가<i data-ink="shade"></i></span>'),
      sup: t('sup', '위 첨자', '가<sup>2</sup>', 'Alt+Shift+P'), sub: t('sub', '아래 첨자', '가<sub>2</sub>', 'Alt+Shift+S'),
      aligns: ALIGNS.map(([k, n]) => t('align', n, ICO[k], '', ` data-v="${k}"`)).join(''), align: pop('align', '정렬', ICO.justify), lh: pop('lh', '줄 간격', ICO.lh), out: t('left-', '내어쓰기', ICO.out1), in: t('left+', '들여쓰기', ICO.in1), first: pop('para', '첫 줄과 여백', ICO.first),
      note: t('note', '각주 넣기', ICO.note), table: pop('table', '표', ICO.table), page: pop('page', '쪽', ICO.brk), sym: pop('sym', '특수문자', ICO.sym), find: t('find', '검색·바꾸기', ICO.find, 'Ctrl+F'), more: pop('more', '더 보기', ICO.dots),
    };
    const plan = { full: ['undo', 'font size', 'b i u s color shade sup sub', 'aligns', 'lh out in first', 'note table page sym', 'find'], mid: ['undo', 'font size', 'b i u s color shade', 'align lh first', 'note table page sym', 'find more'], slide: ['undo', 'b i u s color shade', 'size', 'note page sym find', 'font', 'align lh first', 'table out in', 'sup sub'], phone: ['undo', 'b u shade color', 'note sym', 'size', 'align'] }[mode];
    this.bar.innerHTML = `<div class="hw-strip">${plan.map((x) => `<div class="hw-g">${x.split(' ').map((k) => g[k]).join('')}</div>`).join('')}</div>${mode === 'phone' ? `<div class="hw-g hw-end">${g.more}</div>` : ''}`;
    this.paint(); this.showState(this.range());
  }
  shut() { if (!this.popup) return false; this.popup.remove(); this.popup = null; for (const b of this.bar.querySelectorAll('[aria-expanded=true]')) b.setAttribute('aria-expanded', 'false'); return true; }
  open(kind, by) {
    const again = this.popup && this.popup._k === kind; this.shut(); if (again) return; this.flush();
    const opt = (t, v, face, st = '') => `<button type="button" class="hw-opt" data-t="${t}" data-v="${esc(v)}"${st ? ` style="${st}"` : ''}>${face}</button>`, row = (label, x) => `<div class="hw-row"><span>${label}</span>${x}</div>`;
    const steps = (k) => `<div class="hw-step"><button type="button" data-t="${k}-" aria-label="줄이기">−</button><b data-val="${k}"></b><button type="button" data-t="${k}+" aria-label="늘리기">+</button></div>`, sq = (k, label, face) => `<button type="button" class="hw-t" data-t="${k}" aria-label="${label}" title="${label}">${face}</button>`;
    const aligns = () => `<div class="hw-seg">${ALIGNS.map(([k, n]) => `<button type="button" class="hw-t" data-t="align" data-v="${k}" aria-label="${n}" title="${n}">${ICO[k]}</button>`).join('')}</div>`, para = () => row('왼쪽 여백', steps('left')) + row('첫 줄', steps('indent')), scripts = sq('sup', '위 첨자', '가<sup>2</sup>') + sq('sub', '아래 첨자', '가<sub>2</sub>');
    const head = (x, y = '') => `<div class="hw-h"><span>${x}</span><span>${y}</span></div>`, hue = (t, l) => `<div class="hw-hues">${l.map(([c, n]) => `<button type="button" class="hw-hue${c ? '' : ' is-none'}" data-t="${t}" data-v="${c}" aria-label="${n}" title="${n}"${c ? ` style="background:${c}"` : ''}></button>`).join('')}</div>`;
    const cell = this.now && this.now.cell, html = {
      font: () => {
        const at = (name, w, q = '') => opt('font', name, `<span>${esc(name)}</span>${q && `<span class="hw-q">${q}</span>`}`, `font-family:${esc(face({ font: name })).replace(/&quot;/g, "'")};font-weight:${w}`);
        const own = this.faces(), all = FACES.filter((f) => !own.includes(f.name) && !(f.hwpx && this.doc.kind === 'hwp')), group = (g, y) => { const l = all.filter((f) => f.group === g); return l.length ? head(g, y) + l.map((f) => at(f.name, f.w || 400, f.install ? 'PC에 설치 필요' : f.used || '')).join('') : ''; };
        return head('이 문서') + own.map((f) => at(f, standing(f).w)).join('') + group('명조', all.some((f) => f.group === '명조' && f.used && !f.install) ? '인쇄에 쓴 학술지' : '') + group('고딕') + group('제목') + head('영문 · 숫자') + opt('latin', '', '한글 글꼴과 같게') + LATIN.map((f) => opt('latin', f, f, `font-family:'${f}',serif`)).join('') + '<p class="hw-foot1">화면에는 비슷한 글꼴로 보이고, 한글에서는 고른 글꼴로 열립니다.</p>';
      }, size: () => SIZES.map((n) => opt('size', n, n)).join(''), lh: () => LEADS.map((n) => opt('lh', n + '%', n + '%')).join(''),
      color: () => hue('color', INKS), shade: () => hue('shade', SHADES), align: aligns, para,
      sym: () => { const late = lately(), grid = (l, cls = '') => `<div class="hw-syms ${cls}">${l.map((c) => `<button type="button" data-t="sym" data-v="${c}">${c}</button>`).join('')}</div>`, on = Math.max(0, SYMS.findIndex(([, l]) => l.includes(uiGet(LATE, '')[0]))); return grid(late.slice(0, isPhone() ? 8 : 10), 'hw-late') + `<div class="hw-tabs" role="tablist">${SYMS.map(([name, l], i) => `<button type="button" role="tab" data-t="tab" data-v="${i}" aria-selected="${i === on}" aria-label="${name}" title="${name}">${l[0] === '「' ? '「」' : l[0]}</button>`).join('')}</div>` + SYMS.map(([, l], i) => grid([...l], i === on ? '' : 'is-off')).join(''); },
      page: () => [['brk', '쪽 나누기', 'Ctrl+Enter'], ['sec', '구역 나누기', this.doc.kind === 'hwpx' ? 'Alt+Shift+Enter' : '.hwpx에서만'], null, ['num', '쪽 번호'], ['paper', '편집 용지', 'F7'], ['fn', '각주 모양']].map((x) => (x ? `<button type="button" class="hw-opt" data-t="${x[0]}">${x[1]}${x[2] ? `<span class="hw-q">${x[2]}</span>` : ''}</button>` : '<hr>')).join(''),
      table: () => (cell ? this.tableTools(cell).map(([k, n, f]) => `<button type="button" class="hw-opt" data-t="${k}"${f(true) ? '' : ' disabled'}>${n}</button>`).join('') : `<div class="hw-pick">${Array.from({ length: 48 }, (_, i) => `<button type="button" data-t="grid" data-v="${(i / 8 | 0) + 1},${i % 8 + 1}" aria-label="${(i / 8 | 0) + 1}줄 ${i % 8 + 1}칸"></button>`).join('')}</div><p class="hw-sum">줄 × 칸</p>`),
      more: () => (this.bar.dataset.mode === 'phone' ? row('글꼴', `<button type="button" class="hw-field" data-t="pop" data-pop="font"><span data-val="font"></span></button>`) + row('글자', `<div class="hw-seg">${sq('i', '기울임', '<i>가</i>')}${sq('s', '취소선', '<s>가</s>')}${scripts}</div>`) + row('줄 간격', steps('lh')) + para() + `<div class="hw-two"><button type="button" class="hw-field" data-t="pop" data-pop="table">${ICO.table}표</button>${[['brk', '쪽 나누기'], ['sec', '구역 나누기'], ['num', '쪽 번호'], ['paper', '편집 용지'], ['fn', '각주 모양'], ['find', '검색']].map(([k, w]) => `<button type="button" class="hw-field" data-t="${k}">${ICO[k]}${w}</button>`).join('')}</div>` : row('첨자', `<div class="hw-seg">${scripts}</div>`)),
    }[kind];
    const d = this.popup = el('div', `hw-pop hw-pop-${kind}`, html()); d._k = kind; d.addEventListener('mousedown', this.hold);
    d.onclick = (e) => { const b = e.target.closest('[data-t]'); if (b && !b.disabled) this.tool(b.dataset.t, b.dataset.v, b); };
    if (kind === 'table' && !cell) { const cells = [...d.querySelectorAll('.hw-pick button')], show = (b) => { const [r, c] = b.dataset.v.split(',').map(Number); cells.forEach((x, i) => x.classList.toggle('is-on', (i / 8 | 0) < r && i % 8 < c)); $('.hw-sum', d).textContent = `${r}줄 × ${c}칸`; }; d.addEventListener('pointerover', (e) => { const b = e.target.closest('.hw-pick button'); if (b) show(b); }); }
    this.host.append(d); const btn = by && this.bar.contains(by) ? by : null; if (btn) btn.setAttribute('aria-expanded', 'true');
    if (this.bar.dataset.mode !== 'phone') { const r = (btn || this.bar).getBoundingClientRect(); Object.assign(d.style, { top: r.bottom + 6 + 'px', left: Math.max(8, Math.min(innerWidth - d.offsetWidth - 8, r.left)) + 'px', maxHeight: Math.max(160, this.low() - r.bottom - 20) + 'px' }); }
    else { const v = window.visualViewport; d.style.maxHeight = Math.max(150, Math.min((v ? v.height : innerHeight) * 0.56, this.bar.getBoundingClientRect().top - this.scroll.getBoundingClientRect().top - 12)) + 'px'; this.mind(); }
    this.showState(this.range()); const on = $('.hw-opt.is-on', d); if (on) d.scrollTop = on.offsetTop - d.clientHeight / 2 + 20;
  }
  tool(t, v, by) {   // a button of the strip or of a window under it (by), or a key
    if (t === 'pop') { this.open(by.dataset.pop, by); return; }
    const stay = by && this.popup && this.popup.contains(by) && (/^(size|lh|left|indent)[+-]$/.test(t) || ['align', 'sym', 'tab'].includes(t) || SWITCHES.includes(t));
    if (!stay) this.shut();
    if (t === 'tab') { [...this.popup.querySelectorAll('[role=tab]')].forEach((x, i) => { x.setAttribute('aria-selected', i === +v); x.parentNode.parentNode.querySelectorAll('.hw-syms:not(.hw-late)')[i].classList.toggle('is-off', i !== +v); }); return; }
    if (!this.range() && !this.last && !/^(undo|redo|num|paper|fn)$/.test(t)) { toast('고칠 곳을 먼저 눌러 주세요'); return; }
    if (TOOLS[t]) TOOLS[t](this, v); else if (/^(row|col|tbl)/.test(t)) this.reshape(t);
  }
  addNote() {
    const h = this.spotOut('word'); if (!h || !this.isBody(h.b)) return; const s = h.b.closest('.hw-paper')._s, q = insertNote(this.doc, s, h.p, h.at); if (!q) { toast('여기에는 각주를 넣을 수 없습니다'); return; }
    const a = q.at.find((x) => noteOf(x) && !h.p.at.includes(x)), before = h.l.paras; h.l.paras = before.map((p) => (p === h.p ? q : p));
    this.note(h.l, before, [h.i, h.v], [h.i, h.v + 1]); this.draw([h.l]); this.toNote(a);
  }
  addTable(rows, cols) {
    const h = this.spotOut(true); if (!h || !this.isBody(h.b)) return; const s = h.b.closest('.hw-paper')._s, cell = h.b.closest('td'), q = insertTable(this.doc, s, h.p, rows, cols, cell && cell._c ? Math.max(1000, cell._c.w - 1100) : 0); if (!q) return;
    const before = h.l.paras, next = before[h.i + 1]; h.l.paras = [...before.slice(0, h.i + 1), q, ...before.slice(h.i + 1)];
    if (!next || under(next).length) { const two = { paras: [h.p] }; split(two, 0, h.p.c.length); h.l.paras = [...before.slice(0, h.i + 1), q, two.paras[1], ...before.slice(h.i + 1)]; }   // (a line to go on writing on)
    this.note(h.l, before, [h.i, h.v], [h.i, h.v]); this.draw([h.l], [q.at[0].table.rows[0][0].list, 0, 0]);
  }
  tableAt(td) { const box = td.closest('.hw-tb'), b = box.parentNode, l = b.parentNode._l; return { l, b, p: b._p, i: b._p.at.indexOf(box._a), c: td._c }; }
  tableTools(td) {   // [what, its name, f: the table so changed, or with true only whether it can be]
    const { l, p, i, c } = this.tableAt(td), d = this.doc, s = td.closest('.hw-paper')._s, down = c.row + c.rs - 1, right = c.col + c.cs - 1;
    return [['row-', '위에 줄 넣기', (ask) => addRow(d, p, i, c.row, false, ask)], ['row+', '아래에 줄 넣기', (ask) => addRow(d, p, i, down, true, ask)], ['col-', '왼쪽에 칸 넣기', (ask) => addCol(d, p, i, c.col, false, ask)], ['col+', '오른쪽에 칸 넣기', (ask) => addCol(d, p, i, right, true, ask)], ['rowx', '줄 지우기', (ask) => delRow(d, p, i, c.row, ask)], ['colx', '칸 지우기', (ask) => delCol(d, p, i, c.col, ask)], ['tblw', '본문 너비에 맞추기', (ask) => l === s.list && !l.paras.some((q) => q.at.some((a) => a && a.cols > 1)) && fitTable(d, p, i, textOf(s.page).w - 566, ask)], ['tblx', '표 지우기', () => removeAt(p, i)]];   // (566: the room 한글 leaves at the two sides of a table of its own)
  }
  reshape(t) {
    const r = this.here(), td = r && r.a.b.closest('td'); if (!td || !td._c) return; const { l, p, i, c } = this.tableAt(td), got = this.tableTools(td).find((x) => x[0] === t)[2](); if (!got) return;
    const before = l.paras, k = before.indexOf(p); l.paras = before.map((x) => (x === p ? got : x)); const from = [c.list, 0, 0];
    if (t === 'tblx') { this.step([{ l, before, after: l.paras }], from, [l, k, 0]); this.draw([l], [l, k, 0]); return; }
    const row = t === 'row+' ? c.row + c.rs : t === 'rowx' ? Math.max(0, c.row - (c.row >= got.at[i].table.rows.length ? 1 : 0)) : c.row, col = t === 'col+' ? c.col + c.cs : t === 'colx' ? Math.max(0, c.col - (c.col >= got.at[i].table.cols ? 1 : 0)) : c.col;
    const at = got.at[i].table.rows.flat().find((x) => x.row <= row && row < x.row + x.rs && x.col <= col && col < x.col + x.cs), to = at ? [at.list, 0, 0] : [l, k, 0]; this.step([{ l, before, after: l.paras }], from, to); this.draw([l], to);
  }
  bodyAt() { const h = this.spotOut(true); return h && h.b.parentNode.classList.contains('hw-body') ? h : null; }
  pageBreak() {   // what follows the caret begins a page
    const h = this.bodyAt(); if (!h) return; const { l, i, v, p } = h, before = l.paras;
    if (!v && i) { this.turn(l, p, !p.brk); return; }
    split(l, i, h.at); l.paras = l.paras.map((x, k) => (k === i + 1 ? setBreak(x, true) : x)); this.note(l, before, [i, v], [i + 1, 0]); this.draw([l], [l, i + 1, 0]);
  }
  turn(l, p, on) { const before = l.paras, i = before.indexOf(p); l.paras = before.map((x) => (x === p ? setBreak(p, on) : x)); this.note(l, before, [i, 0], [i, 0]); this.draw([l], [l, i, 0]); }
  sectionBreak() {   // … or a section, which has a paper, notes and page numbers of its own → whether it does
    const h = this.bodyAt(); if (!h) return false; const s = h.b.closest('.hw-paper')._s, n = this.doc.sections.indexOf(s), from = [h.l, h.i, h.v]; if (n > 0 && !h.i && !h.v) { this.joinSec(n); return false; }
    const got = splitSection(this.doc, s, h.i, h.at); if (typeof got === 'string') { toast(got); return false; }
    const to = [this.doc.sections[n + 1].list, 0, 0]; this.step(got, from, to); this.draw(got.map((p) => p.l), to); return true;
  }
  joinSec(n) {   // section n goes on from the one before it, on that one's paper
    this.flush(); const [a, b] = [this.doc.sections[n - 1], this.doc.sections[n]], k = a.list.paras.length, got = joinSection(this.doc, n); if (typeof got === 'string') { toast(got); return; }
    this.step(got, [b.list, 0, 0], [a.list, k, 0]); this.draw(got.map((p) => p.l), [a.list, k, 0]);
  }
  unbreak(art, b) { this.flush(); if (b) this.turn(art._s.list, b._p, false); else this.joinSec(this.arts.indexOf(art)); }
  faces() {   // the document's own, the most used first, by the names 한글's menu has for them
    const n = new Map(); for (const s of this.doc.sections) for (const p of walk(s.list)) for (const r of p.ch.length ? new Set(p.ch) : [p.end]) { const f = shownFace(this.doc.char(r.id).font || ''); if (f) n.set(f, (n.get(f) || 0) + (p.ch.length || 1)); }
    return [...n].sort((a, b) => b[1] - a[1]).map(([f]) => f);
  }
  async window(kind) {   // 쪽 번호, 편집 용지, 각주 모양
    this.flush(); this.lift(); this.uncard(); let m; try { m = await import('./app-hwp-win.js'); } catch (e) { toast(unreached('열 수 있습니다')); return; }
    if (!this.dead && this.editing && !this.win) m.openWindow(this, kind);
  }
  symbol(c) {   // a bracket or a quotation mark put round what is selected
    const r = this.here(), pair = PAIRS.find((x) => x.includes(c)); if (!r) return; uiSet(LATE, [c, ...lately().filter((x) => x !== c)].slice(0, 10).join(''), true);
    if (!pair || r.cross || r.a.i === r.z.i) { this.put(c); return; }
    const pos = [r.a.b.parentNode._l, r.a.b.parentNode._l.paras.indexOf(r.a.b._p), r.z.i + 2]; this.change(r, (p, from, to) => edit(edit(p, real(p, to), 0, pair[1]), visible(p)[from], 0, pair[0])); this.undo[this.undo.length - 1].to = pos; this.stand(pos);
  }

  /* ---------- finding ---------- */
  openFind(change) {
    this.shut(); this.uncard(); const had = this.seek, s = getSelection().toString().trim(); if (had && change === undefined && had.dataset.edit === String(this.editing)) { $('input', had).focus(); $('input', had).select(); return; }
    const kept = had ? $('input', had).value : s && s.length < 60 && !s.includes('\n') ? s : this.lastFind || ''; if (had) had.remove();
    const d = this.seek = el('div', 'hw-find', `<div class="hw-fr"><input type="text" class="hw-in" data-k="find" placeholder="검색" aria-label="검색어" enterkeyhint="search" autocomplete="off"><span class="hw-cnt" role="status"></span><button type="button" class="hw-t" data-f="prev" aria-label="앞의 것" title="앞의 것">${ICO.up}</button><button type="button" class="hw-t" data-f="next" aria-label="다음 것" title="다음 것">${ICO.down}</button><button type="button" class="hw-t" data-f="shut" aria-label="닫기" title="닫기">${ICO.close}</button></div>${this.editing ? '<div class="hw-fr"><input type="text" class="hw-in" data-k="to" placeholder="바꿀 말" aria-label="바꿀 말" autocomplete="off"><button type="button" class="hw-tx" data-f="one">바꾸기</button><button type="button" class="hw-tx" data-f="all">모두</button></div>' : ''}`);
    d.dataset.edit = this.editing; d.addEventListener('mousedown', this.hold); this.host.append(d); const [q] = d.querySelectorAll('input'); q.value = kept;
    d.oninput = (e) => { if (e.target !== q) return; clearTimeout(this.findT); this.findT = setTimeout(() => { this.hit = -1; this.refind(); this.go(1); }, 140); };
    d.onkeydown = (e) => { if (e.key !== 'Enter' || e.isComposing) return; e.preventDefault(); if (e.target === q) this.go(e.shiftKey ? -1 : 1); else this.replace(false); };
    d.onclick = (e) => { const b = e.target.closest('[data-f]'); if (!b) return; const f = b.dataset.f; if (f === 'shut') this.endFind(); else if (f === 'one' || f === 'all') this.replace(f === 'all'); else this.go(f === 'prev' ? -1 : 1); };
    this.hit = -1; this.refind(); q.focus({ preventScroll: true }); q.select(); if (q.value) this.go(1);
  }
  endFind() {
    clearTimeout(this.findT); if (this.moved) this.refind(); const m = this.hits && this.hits[this.hit]; this.lastFind = $('input', this.seek).value; this.seek.remove(); this.seek = null; this.hits = null; this.mark([]);
    if (this.editing && m && m.b.isConnected) this.caret(m.b, m.from, m.b, m.to); else if (this.editing) this.here();
    return true;
  }
  refind() {   // every place of the words, in the text, its tables and its notes; a note's number does not part a word
    const q = $('input', this.seek).value.toLowerCase(), k0 = this.hit, had = this.hits && this.hits[k0]; this.hits = []; this.moved = false;
    if (q.trim()) for (const b of this.scroll.querySelectorAll('.hw-paper .hw-b')) {
      const p = b._p; if (p.c.length < q.length) continue; const at = visible(p), v = []; let t = ''; at.forEach((k, i) => { if (!p.at[k] || p.at[k].k === 'ch') { v.push(i); t += p.c[k]; } }); t = t.toLowerCase(); if (t.length !== v.length) continue;
      for (let k = t.indexOf(q); k >= 0 && this.hits.length < 5000; k = t.indexOf(q, k + q.length)) this.hits.push({ b, from: v[k], to: v[k + q.length - 1] + 1 });
    }
    this.hit = had ? this.hits.findIndex((m) => m.b === had.b && m.from === had.from) : -1; if (had && this.hit < 0 && k0 < this.hits.length) this.hit = k0; this.mark(this.hits); this.counts();
  }
  counts() { const n = this.hits.length, c = $('.hw-cnt', this.seek); c.textContent = $('input', this.seek).value.trim() ? (!n ? '없음' : this.hit < 0 ? n : `${this.hit + 1}/${n}`) : ''; for (const b of this.seek.querySelectorAll('[data-f]')) if (b.dataset.f !== 'shut') b.disabled = !n; }
  go(by) {
    if (this.seek && this.moved) this.refind(); if (!this.hits || !this.hits.length) { if (this.seek) this.counts(); return; } const n = this.hits.length, v = this.scroll.getBoundingClientRect();
    if (this.hit < 0) { const from = this.last && this.last.startContainer.isConnected ? this.last.startContainer.parentNode.getBoundingClientRect().top : v.top; const k = this.hits.findIndex((m) => m.b.getBoundingClientRect().bottom > Math.min(from, v.bottom)); this.hit = by > 0 ? Math.max(0, k) : (k < 0 ? n : k + n - 1) % n; } else this.hit = (this.hit + by + n) % n;
    this.mark(this.hits); this.counts(); const m = this.hits[this.hit], r = this.spanOf(m).getBoundingClientRect(), top = Math.max(v.top, this.seek.getBoundingClientRect().bottom), low = this.low();
    if (r.top < top + 24 || r.bottom > low - 24) this.scroll.scrollTop += r.top - (top + low) / 2;
    if (!window.CSS || !CSS.highlights) { m.b.classList.remove('hw-hit'); m.b.getBoundingClientRect(); m.b.classList.add('hw-hit'); }
  }
  spanOf(m) { const line = m.b.querySelector('.hw-p'), r = document.createRange(); r.setStart(...this.point(line, m.from)); r.setEnd(...this.point(line, m.to)); return r; }
  mark(hits) {   // the places shown by the browser's own highlighting: nothing is put in the text
    if (!window.CSS || !CSS.highlights) return; CSS.highlights.delete('hw-find'); CSS.highlights.delete('hw-found'); if (!hits.length) return;
    CSS.highlights.set('hw-find', new Highlight(...hits.map((m) => this.spanOf(m)))); if (hits[this.hit]) { const h = new Highlight(this.spanOf(hits[this.hit])); h.priority = 1; CSS.highlights.set('hw-found', h); }
  }
  replace(all) {
    this.flush(); if (this.moved) this.refind(); if (!this.hits.length) return; if (this.hit < 0) this.go(1); const to = $('[data-k=to]', this.seek).value, list = all ? this.hits : [this.hits[this.hit]], by = new Map(), n = list.length;
    for (const m of [...list].reverse()) { const p = m.b._p, l = m.b.parentNode._l; if (!by.has(l)) by.set(l, new Map()); const g = by.get(l); g.set(p, this.swap(g.get(p) || p, m.from, m.to, to)); }
    const m0 = list[0], pos = [m0.b.parentNode._l, m0.b.parentNode._l.paras.indexOf(m0.b._p), m0.from], parts = [...by].map(([l, g]) => { const before = l.paras; l.paras = before.map((p) => g.get(p) || p); return { l, before, after: l.paras }; });
    this.step(parts, pos, pos); this.draw(parts.map((p) => p.l)); this.hit = -1; this.refind(); if (all) { toast(`${n}곳을 바꿨습니다`); return; }
    const box = this.box(pos[0]), b = box && box.children[pos[1]], next = b ? this.hits.findIndex((m) => (m.b === b ? m.from >= pos[2] + to.length : b.compareDocumentPosition(m.b) & 4)) : -1; this.hit = Math.max(0, next) - 1; if (this.hits.length) { if (this.hit < 0) this.hit = this.hits.length - 1; this.go(1); }   // (on from what was put in, which may hold the words again)
  }
  swap(p, from, to, text) {   // the letters between two places changed for others in the look of the first; a note among them stays
    const at = visible(p).slice(from, to).filter((k) => !p.at[k] || p.at[k].k === 'ch'), runs = []; for (const k of at) { const l = runs[runs.length - 1]; if (l && l[1] === k) l[1]++; else runs.push([k, k + 1]); }
    let q = p; const like = p.ch[at[0]]; runs.reverse().forEach(([a, z], i) => { q = edit(q, a, z - a, i === runs.length - 1 ? text : '', like); });
    return q;
  }
  key(e) {
    this.shift = e.shiftKey; this.press = null; if (this.dead || document.querySelector(OVER)) return;
    if (this.win) { if (e.key === 'Escape' && !e.isComposing) { e.preventDefault(); this.win.close(); } return; }
    const act = this.shortcut(e);
    if (act) { e.preventDefault(); act(); } else if (e.key === 'Escape' && !e.isComposing) this.escape();
  }
  shortcut(e) {   // what a key does here, if anything
    const cmd = e.ctrlKey || e.metaKey, alt = e.altKey, shift = e.shiftKey, k = (cmd && /^Key([A-Z])$/.exec(/^[a-z]$/i.test(e.key) ? '' : e.code)?.[1] || e.key).toLowerCase();   // (the same key while the keyboard is on 한글)
    if (cmd && k === 's') return () => { if (this.editing && !this.saved) this.save(); };
    if (cmd && !alt && !shift && (k === 'f' || (this.editing && (k === 'h' || k === 'f2')))) return () => this.openFind();
    if (k === 'f3' && this.seek) return () => this.go(shift ? -1 : 1);
    if (this.editing && k === 'f7' && !cmd && !alt && !shift) return () => this.tool('paper');
    if (this.editing && e.code === 'KeyV' && alt && !cmd && !shift) return () => this.saveAs();
    return this.editing && !(e.target.closest && e.target.closest('input')) ? this.writingKey(e, k, cmd, alt, shift) : null;
  }
  writingKey(e, k, cmd, alt, shift) {
    const styled = (t) => t && (() => { this.showState(this.range()); this.tool(t); });
    if (cmd && (k === 'z' || k === 'y')) return () => this.back(k === 'y' || shift);
    if (cmd && !alt) {
      if (k === 'a' && !shift) return () => this.whole();
      if (k === 'end' || k === 'home') return this.far(k === 'end', shift) && (() => {});   // (gone there already)
      if (shift && e.code === 'KeyL') return () => this.tool('align', 'left');
      if (k === 'f10') return () => this.open('sym', $('[data-pop=sym]', this.bar));
      return !shift && styled(CTRL_KEYS[e.code]);
    }
    if (alt && shift && !cmd) return styled(ALT_KEYS[e.code]);
    return k === 'tab' && !cmd && !alt ? this.tab(shift) : null;
  }
  tab(back) {   // in a table the next cell, or the one before
    const r = this.range(), td = r && r.a.b.closest('td'); if (!r || !document.activeElement?.closest('.hw-paper')) return null;
    return () => { if (td && td._c) this.nextCell(td, back ? -1 : 1); else if (!back) this.put('\t'); };
  }
  escape() {   // what stands open is shut first
    if (this.uncard() || this.shut() || (this.seek && this.endFind())) return;
    const n = this.editing && this.inBlock() && this.inBlock().closest('.hw-note'); if (n) { this.jump(n.firstElementChild); return; }
    if (this.editing) { if (this.saved) this.setEditing(false); else this.scroll.focus({ preventScroll: true }); } else history.back();
  }
  whole() {   // all of the text, or of the note the caret is in
    const b = this.inBlock(); if (!b) return; const n = b.closest('.hw-note'), l = n ? n.querySelector('.hw-l') : b.closest('.hw-paper')._body, z = l.lastElementChild, first = l.firstElementChild;
    getSelection().setBaseAndExtent(...this.point(first.querySelector('.hw-p'), this.lead(first)), ...(n ? this.point(z.querySelector('.hw-p'), visible(z._p).length) : [l, l.childNodes.length]));
  }
  far(end, more) {   // to the end of the text (in a note, to its own end or beginning)
    this.flush(); const b = this.inBlock(), n = b && b.closest('.hw-note'); if (!b || (!n && !end)) return false;
    let to = n ? n.querySelector('.hw-l')[end ? 'lastElementChild' : 'firstElementChild'] : this.arts[this.arts.length - 1]._body.lastElementChild; while (to.querySelector('.hw-p').classList.contains('hw-none') && to.querySelector('.hw-b')) to = [...to.querySelectorAll('.hw-b')].pop();
    const i = end ? visible(to._p).length : this.lead(to); if (more) { getSelection().extend(...this.point(to.querySelector('.hw-p'), i)); this.mind(true); } else this.caret(to, i); return true;
  }
  nextCell(td, by) { const all = [...td.closest('table').querySelectorAll('td')].filter((x) => x._c && x.closest('table') === td.closest('table')), n = all[all.indexOf(td) + by]; if (n) { const b = n.querySelector('.hw-b'); this.caret(b, visible(b._p).length); } }

  /* ---------- keeping ---------- */
  async keep() {   // what is not saved yet, on this device → once it is there
    clearTimeout(this.keepT); this.since = 0; if (!this.saved && this.keeping !== this.rev) this.due = this.stash(this.keeping = this.rev); await this.due;
  }
  async stash(rev) {
    const { file: { id, fresh, folder, name }, doc: { kind } } = this, about = { pages: this.leaves(), name: fresh ? this.firstLine() : name.replace(/\.hwpx?$/i, ''), kind, folder: folder ?? null }; let it;
    if (fresh && !about.name && !this.scroll.querySelector('td')) { await dropDraft(id); this.kept = rev; return; }   // (nothing in it: nothing of it is left)
    try { const bytes = await this.unlaid(() => this.doc.save({ verify: false })); if (this.keeping === rev && !this.saved) { it = { bytes, at: Date.now(), ...about }; S.written.set(id, { at: it.at, ...about }); if (this.dead) renderBg(); await store.put('kv', DRAFT + id, it); this.kept = rev; if (spare.delete(id) && !this.dead) this.paint(); } }
    catch (e) { if (it) spare.set(id, it); if (this.keeping === rev) this.keeping = -1; if (!this.dead) this.paint('이 기기에 남기지 못했습니다'); }
  }
  async bytes() { this.flush(); return this.unlaid(() => (this.doc.changed() ? this.doc.save() : this.was)); }   // (all undone: as it was opened, whatever has been saved or kept since)
  async out() {
    try { const b = await this.bytes(); if (saveFile(new Blob([b], { type: 'application/octet-stream' }), this.file.name)) toast('내려받았습니다'); }
    catch (e) { toast('파일을 만들지 못했습니다'); }
  }
  leaves() { return this.arts.reduce((n, a) => n + a._sheets.children.length, 0); }
  firstLine() { for (const s of this.doc.sections) for (const p of walk(s.list, false)) { const t = p.c.replace(/[\ufffc\u200b\ufeff\s]+/g, ' ').trim(); if (t) return t.slice(0, 40).trim(); } return ''; }
  async save() {
    if (this.busy) return; this.flush(); if (this.file.fresh) { await this.saveAs(); return; }
    if (noNet()) { await this.unsaved('인터넷에 연결되면 저장할 수 있습니다.'); return; }
    const old = fileById(this.file.id) || this.file; await this.shelve(old.name, old.folder ?? null, old);
  }
  // beside the file it was opened from, which stays as it was last saved (a new document's first 저장: there is none)
  async saveAs() {
    if (this.busy) return; this.flush(); if (noNet()) { await this.unsaved('인터넷에 연결되면 저장할 수 있습니다.'); return; }
    let m; try { m = await import('./app-hwp-win.js'); } catch (e) { toast(unreached('저장할 수 있습니다')); return; } if (this.dead || this.win) return;
    const { fresh } = this.file, old = fileById(this.file.id) || this.file, ext = '.' + this.doc.kind, used = new Set(S.index.files.map((f) => f.name));
    const stem = fresh ? this.firstLine().replace(/[\\/:*?"<>|]/g, ' ').trim() || '새 문서' : old.name.replace(/\.hwpx?$/i, ''), nth = (n) => (n > 1 ? `${stem} (${n})` : stem); let n = fresh ? 1 : 2; while (used.has(nth(n) + ext)) n++;
    m.askName({ title: fresh ? '저장' : '다른 이름으로 저장', name: nth(n), ext, folder: old.folder ?? null, ok: (name, folder) => this.shelve(name, folder), closed: () => { if (!this.dead && matchMedia('(pointer: fine)').matches) this.here(); } });   // (the caret where it was; under a finger the keyboard stays away)
  }
  async shelve(name, folder, old) {   // put on the shelf, and gone on with as that file (old: in the place of which) → whether it is there
    if (this.busy) return false; this.flush(); this.busy = true;
    let put = old, copy = false;
    if (clashing(old, name, folder)) {   // (another device saved it meanwhile: never put a second file of that name on the shelf without a word)
      const alt = conflictName(name, ((S.index && S.index.files) || []).filter((f) => !f.trashed && (f.folder ?? null) === (folder ?? null)).map((f) => f.name));
      const ok = await confirmBox('다른 기기에서 이 문서를 저장했습니다', `이 문서는 다른 기기에서 먼저 저장되어 이 기기의 파일이 바뀌었습니다. 내 내용을 ‘${alt}’ 파일로 따로 저장합니다.`, '충돌 사본으로 저장');
      if (!ok) { this.busy = false; this.paint(); return false; }
      name = alt; put = undefined; copy = true;
    }
    const { rev } = this, { id: was, fresh } = this.file; this.paint('저장하는 중…');
    try {
      const made = await this.bytes(), bytes = put ? made : restamp(made), rec = await putHwp(bytes, name, folder, this.doc, { old: put, typed: !put, pages: this.leaves() });   // (restamp: the shelf knows a file by its bytes)
      if (old && rec.id !== was) wipCarry(was, rec.id);
      await dropDraft(was);
      this.file = fileById(rec.id) || { ...(put || old || { folder }), name, id: rec.id }; if (!this.dead) { this.entitle(); S.readerId = rec.id; history.replaceState({ ...history.state, r: rec.id }, '', '#r=' + rec.id); }
      if (this.rev === rev) this.saved = true; else { this.keeping = this.kept = -1; this.keep(); }   // (written while this was on its way: kept by the new file's id)
      this.busy = false; this.paint(); renderBg(); toast(copy ? '충돌 사본으로 저장했습니다. 다른 기기에서 저장한 파일은 그대로 있습니다.' : fresh ? '책장에 저장했습니다' : !old ? '새 파일로 저장했습니다. 처음 파일은 그대로 있습니다.' : rec.id === was ? '저장했습니다' : '저장했습니다. 고치기 전 파일은 7일 동안 휴지통에 있습니다.', 5000); return true;
    } catch (e) {
      this.busy = false; this.paint(); this.keeping = -1;
      await this.unsaved(e && e.code === 'full' ? '저장 공간이 찼습니다.' : '저장하지 못했습니다.'); return false;
    }
  }
  async unsaved(why) { await this.keep(); toast(this.keeping < 0 ? why : why + ' 고친 내용은 이 기기에 남아 있습니다.', 6000); }   // (keeping -1: the device had no room either)
}
const ICO = Object.fromEntries(Object.entries({
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>', redo: '<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>', out: '<path d="M12 15V3"/><path d="m7 10 5 5 5-5"/><path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
  find: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.3-4.3"/>', sec: '<path d="M7 3v5h10V3M7 21v-5h10v5M3 11h18M3 13.6h18"/>', num: '<rect x="5" y="3.5" width="14" height="17" rx="1.5"/><path d="M8.5 8h7M8.5 11.5h7M11 17h2"/>', paper: '<rect x="5" y="3.5" width="14" height="17" rx="1.5"/><path d="M8.5 7.5h7v9h-7z"/>', fn: '<path d="M4 6h10M4 10h16M4 15h7M4 18.5h16M18 3.5v4"/>', less: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.3-4.3M8.3 11h5.4"/>', more: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.3-4.3M8.3 11h5.4M11 8.3v5.4"/>',
  justify: '<path d="M4 6h16M4 10h16M4 14h16M4 18h16"/>', left: '<path d="M4 6h16M4 10h10M4 14h16M4 18h10"/>', center: '<path d="M4 6h16M7 10h10M4 14h16M7 18h10"/>', right: '<path d="M4 6h16M10 10h10M4 14h16M10 18h10"/>',
  lh: '<path d="M11 6h9M11 12h9M11 18h9M5.5 5v14M3 7.5 5.5 5 8 7.5M3 16.5 5.5 19 8 16.5"/>', out1: '<path d="M4 5h16M11 10h9M11 14h9M4 19h16M7 9.5 4.5 12 7 14.5"/>', in1: '<path d="M4 5h16M11 10h9M11 14h9M4 19h16M4.5 9.5 7 12l-2.5 2.5"/>', first: '<path d="M10 6h10M4 11h16M4 15h16M4 19h11M4 4l2.5 2L4 8"/>',
  note: '<path d="M4 6h11M4 10h8M4 19h7"/><path d="M4 15.5h16" stroke-opacity=".45"/><path d="M18 5.2 19.8 4v6"/>', table: '<rect x="4" y="5" width="16" height="14" rx="1.5"/><path d="M4 10h16M4 14.5h16M10.5 5v14"/>', brk: '<path d="M6 3v5.5h12V3M6 21v-5.5h12V21"/><path d="M3 12h2.5M8.5 12h2.5M14 12h2.5M19 12h2"/>',
  sym: '<path d="M12 4H7v10M12 20h5V10"/>', up: '<path d="m6 14.5 6-6 6 6"/>', down: '<path d="m6 9.5 6 6 6-6"/>', close: '<path d="m6 6 12 12M18 6 6 18"/>', dots: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="2.6"/>',
  pc: '<rect x="4" y="3.5" width="16" height="17" rx="2.5"/><path d="m8 11.2 2.2 2.2L14.6 9M8 16.2h8"/>', law: '<path d="M6 3.5h8.5L19 8v12.5H6z"/><path d="M14.5 3.5V8H19M9.5 12h6M9.5 15.5h6"/>', case: '<path d="M12 4v15M8 19.5h8M5 7h14"/><path d="m5 7-2.4 5a2.4 2.4 0 0 0 4.8 0zM19 7l-2.4 5a2.4 2.4 0 0 0 4.8 0z"/>', warn: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v5.6M12 16.3v.1"/>', ok: '<circle cx="12" cy="12" r="8.5"/><path d="m8 12.2 2.8 2.8 5.4-5.5"/>',
}).map(([k, d]) => [k, `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`]));
const ALIGNS = [['justify', '양쪽 정렬'], ['left', '왼쪽 정렬'], ['center', '가운데 정렬'], ['right', '오른쪽 정렬']], SIZES = [8, 9, 10, 11, 12, 13, 14, 16, 18, 20, 24, 28, 32], LEADS = [100, 130, 150, 160, 170, 180, 200, 250];
const INKS = [['#000000', '검정'], ['#595959', '회색'], ['#c00000', '빨강'], ['#c55a11', '주황'], ['#7f6000', '황토'], ['#2e7d32', '초록'], ['#0070c0', '파랑'], ['#1f3864', '남색'], ['#6a329f', '보라']];
const SHADES = [['', '없음'], ['#fff2a8', '노랑'], ['#ffdcb8', '주황'], ['#d5efc8', '초록'], ['#cfe6ff', '파랑'], ['#ffd6de', '분홍'], ['#e6dbf7', '보라'], ['#e4e4e4', '회색']];
const CTRL_KEYS = { KeyB: 'b', KeyI: 'i', KeyU: 'u', BracketLeft: 'size-', BracketRight: 'size+', Enter: 'brk' }, ALT_KEYS = { KeyE: 'size+', KeyR: 'size-', KeyP: 'sup', KeyS: 'sub', KeyA: 'lh-', KeyZ: 'lh+', Enter: 'sec' };   // (Alt+Shift: 한글's own)
// what each button does: x the page (HwpView), v the button's value
const SWITCHES = ['b', 'i', 'u', 's', 'sup', 'sub'], within = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const sizeBy = (n) => (x) => x.char((c) => ({ size: within(Math.round((c.size || 10) + n), 4, 200) }));
const lhBy = (n) => (x) => x.para((p) => ({ lh: within(Math.round(((typeof p.lh === 'object' ? 1.6 : p.lh || 1.6) + n) * 100) / 100, 0.5, 5) }));
const leftBy = (n) => (x) => x.para((p) => ({ left: within(Math.round((p.left || 0) + n), 0, Infinity) }));
const indentBy = (n) => (x) => x.para((p) => ({ indent: within(Math.round((p.indent || 0) + n), -200, 200) }));
const TOOLS = {
  ...Object.fromEntries(SWITCHES.map((k) => [k, (x) => x.char({ [k]: !(x.now && x.now[k]) })])),
  undo: (x) => x.back(false), redo: (x) => x.back(true), font: (x, v) => x.char({ font: v }), latin: (x, v) => x.char({ latin: v }), size: (x, v) => x.char({ size: +v }), color: (x, v) => x.char({ color: v }), shade: (x, v) => x.char({ shade: v }),
  align: (x, v) => x.para({ align: v }), lh: (x, v) => x.para({ lh: parseInt(v, 10) / 100 }), 'size+': sizeBy(1), 'size-': sizeBy(-1), 'lh+': lhBy(0.1), 'lh-': lhBy(-0.1), 'left+': leftBy(10), 'left-': leftBy(-10), 'indent+': indentBy(5), 'indent-': indentBy(-5),
  note: (x) => (x.now && x.now.note ? x.window('fn') : x.addNote()), sec: (x) => (x.doc.kind === 'hwpx' ? x.sectionBreak() : toast('구역은 .hwpx 문서에서만 나눌 수 있습니다')), num: (x) => x.window('num'), paper: (x) => x.window('paper'), fn: (x) => x.window('fn'), grid: (x, v) => x.addTable(...v.split(',').map(Number)), brk: (x) => x.pageBreak(), sym: (x, v) => x.symbol(v), find: (x) => x.openFind(true),
};
const run = (a, n) => String.fromCodePoint(...Array.from({ length: n }, (_, i) => a + i));
const SYMS = [['동그라미 숫자', run(0x2460, 20) + run(0x3251, 15) + run(0x32b1, 15)], ['로마 숫자', run(0x2160, 10) + run(0x2170, 10)], ['동그라미 한글', run(0x3260, 28)], ['괄호 숫자와 한글', run(0x2474, 20) + run(0x3200, 14)], ['낫표와 괄호', '「」『』〈〉《》【】〔〕“”‘’'], ['기호', '§※†‡¶·ㆍ…∼～–—→←↔⇒×÷±≠≤≥°℃‰㎡№○●△▲□■◇◆☆★'], ['유럽 글자', 'äöüÄÖÜßéèêëàâçîïôûœæñ']];
const LATE = 'hwp.sym', lately = () => [...new Set([...uiGet(LATE, ''), ...'「」『』§※·①②③'])], PAIRS = ['「」', '『』', '〈〉', '《》', '【】', '〔〕', '“”', '‘’'];   // (the signs last put in, in every device of the room)

export function hwpWords(doc) {   // its words, in the shape of a paper's page texts
  const words = doc.text().map((t) => t.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
  return { v: 1, pages: [words], labels: { offset: null, confident: false }, outline: [], chars: words.length };
}
// a 한글 file put on the shelf: its bytes, its words for 찾기, and its row (a name no reading of a paper's first page changes).
// old: the file it was saved from, put in the trash in the same word to the library, its stars handed on; typed: named by
// hand, so that a judgment is not named by its case
export async function putHwp(bytes, name, folder, doc, { onProgress, old, typed = false, pages = 0 } = {}) {
  const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), id = await pdfkit.sha256id(buf), blob = new Blob([buf], { type: 'application/octet-stream' });
  const orig = name, t = hwpWords(doc), lines = t.pages[0].split('\n'), is = judgmentOf(lines);
  if (is) { is.day = dayOf(is, lines); if (!old && !typed) name = caseName(is, name) || name; }
  const [text] = await Promise.all([pdfkit.gzipJSON(t).then((z) => api.putMeta(id, 'text', z, 'application/gzip')).then(() => true, () => false), api.uploadFile(id, blob, onProgress)]);   // (no text: mendTexts, later)
  const add = (f) => ({ op: 'addFile', v: 2, file: { id, name, orig, folder: f, size: buf.byteLength, pages, thumb: false, text } }), lock = { op: 'updateFile', v: 2, id, set: judged(is, name) };
  const from = old && old.id !== id ? [...(old.stars ? [{ op: 'updateFile', id, set: { stars: old.stars } }] : []), { op: 'trashFile', id: old.id }] : [], tell = (f) => api.opsTogether([add(f), lock, ...from]);
  let r = await tell(folder);
  if (!r.results[0].ok && r.results[0].error === 'no_folder') r = await tell(null);
  if (!r.results[0].ok && r.results[0].error !== 'exists') throw new Error(r.results[0].error);
  await takeIndex(r.index);   // it is on the shelf: what this device has no room to keep is only fetched again
  await store.put('files', id, blob).then(() => S.cached.add(id), () => {}); if (text) await store.put('texts', id, t).catch(() => {});
  return { id };
}
// words not saved here when another device saved the file: each 저장 there put a new file in the place of the one before, which went
// in the trash at that very moment (by an older app, a second or two later). They are opened in this one's place, still words of the
// file they were written in (of): saved, they are a file beside this one, which stays on the shelf
async function earlier(f) {
  for (let o = f; o;) {
    const { added } = o; o = S.index.files.find((x) => x.name === f.name && x.added < added && x.trashed >= added && x.trashed < added + 5000);
    const kept = o && await draftOf(o.id);
    if (kept) return { ...kept, of: o };
  }
}
export async function openHwpFile(host, f, at = {}) {
  await late; const kept = await draftOf(f.id) || await earlier(f);
  let doc = null, draft = false, bytes; const all = async (b) => (bytes = new Uint8Array(await new Blob([b]).arrayBuffer()));
  if (kept && kept.bytes) { try { doc = await openHwp(await all(kept.bytes)); draft = true; } catch (e) { if (f.fresh) throw e; /* else the file itself */ } }
  if (!doc) doc = await openHwp(await all(f.fresh ? await blankHwpx() : await getBytes(f, at.far)));
  const own = draft && kept.of || f, v = new HwpView(host, own, doc, bytes, { draft, query: at.query }); v.place = await store.get('kv', PLACE + own.id).catch(() => null);
  if (f.fresh) v.setEditing(true);
  else if (draft) { v.setEditing(true); toast('저장하지 않은 내용을 이어서 엽니다', 9000, { label: '원래 파일 열기', fn: async () => {
    if (!await confirmBox('원래 파일 열기', '저장하지 않은 내용을 지우고 원래 파일을 엽니다. 되돌릴 수 없습니다.', '지우고 열기', true) || v.dead) return;
    await dropDraft(v.file.id); v.saved = true; at.again();
  } }); }
  return v;
}
