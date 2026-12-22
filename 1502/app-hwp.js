// 책장 (app.js's part): a 한글 file (.hwp, .hwpx) read, changed and put back. hwpfile.js reads and writes it; here it is drawn
// as flowing text on paper (its fonts, sizes, tables, pictures and notes — not 한글's own page breaks) and edited in place.
// One contenteditable holds a whole section, so the arrows, a selection and composing Korean are the browser's own. Typing
// inside a paragraph is left to the browser and read back into the model; whatever crosses paragraphs (Enter, a deletion over
// several, a paste) is done on the model and drawn from it.
// What is changed is kept on this device as it is typed; 저장 puts a new file on the shelf and the one before it in the trash.
import * as api from './api.js';
import * as store from './store.js';
import { pdfkit, $, esc, el, noNet, I, S, fileById } from './app.js';
import { openHwp, edit, split, merge, shown, walk, counted, OBJ } from './hwpfile.js';
import { renderBg } from './app-draw.js';
import { getBytes } from './app-reading.js';
import { saveFile } from './app-share.js';
import { toast } from './app-ui.js';

const CSS_PX = 96 / 72, px = (pt) => (pt * CSS_PX).toFixed(2), hu = (n) => n / 100;   // (한글's unit: 1/100 pt)
const DRAFT = 'hwp:draft:', ZOOM = 'hwp:zoom';
const MYEONG = /바탕|명조|궁서|순명|신명|Batang|Myung|Serif|Times/i;
const face = (f) => `${f ? `"${f.replace(/["\\;{}<>]/g, '')}",` : ''}${!f || MYEONG.test(f) ? 'var(--hw-serif)' : 'var(--f)'}`;
const visible = (p) => { const at = []; for (let i = 0; i < p.c.length; i++) if (shown(p.at[i])) at.push(i); return at; };   // the places of what is seen in the line itself
const under = (p) => p.at.filter((a) => a && !shown(a) && a.k !== 'hid');
const TYPES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp', svg: 'image/svg+xml', webp: 'image/webp' };

export class HwpView {
  constructor(host, file, doc, { draft = false, query = '' } = {}) {
    Object.assign(this, { host, file, doc, query, urls: [], undo: [], redo: [], editing: false, saved: !draft, rev: 0, held: 0 });
    let z = 0; try { z = +localStorage.getItem(ZOOM); } catch (e) { /* this time only */ }
    this.zoom = z >= 0.7 && z <= 2 ? z : 1;
    host.innerHTML = `<header class="hw-top"><button type="button" class="ib hw-back" aria-label="책장으로">${I.back}</button><div class="hw-name"><b></b><span class="hw-state" role="status"></span></div>
      <div class="hw-acts"><button type="button" class="ib hw-ed" data-a="undo" aria-label="되돌리기" title="되돌리기">${ICO.undo}</button><button type="button" class="ib hw-ed" data-a="redo" aria-label="다시 하기" title="다시 하기">${ICO.redo}</button>
      <button type="button" class="ib hw-size" data-a="less" aria-label="글자 작게" title="글자 작게">가<i>−</i></button><button type="button" class="ib hw-size" data-a="more" aria-label="글자 크게" title="글자 크게">가<i>+</i></button>
      <button type="button" class="ib" data-a="out" aria-label="내보내기" title="내보내기">${ICO.out}</button><button type="button" class="btn small hw-main" data-a="edit">고치기</button></div></header>
      <div class="hw-scroll" tabindex="-1"><style></style></div>`;
    $('.hw-name b', host).textContent = file.name.replace(/\.hwpx?$/i, '');
    this.scroll = $('.hw-scroll', host); this.state = $('.hw-state', host);
    $('.hw-back', host).onclick = () => history.back();
    $('.hw-acts', host).onclick = (e) => { const b = e.target.closest('[data-a]'); if (b) this.act(b.dataset.a); };
    $('.hw-acts', host).onpointerdown = (e) => { if (this.editing && e.target.closest('.hw-ed')) e.preventDefault(); };   // (the caret stays where it is)
    this.onKey = (e) => this.key(e); addEventListener('keydown', this.onKey);
    this.onHide = () => { if (document.hidden) this.keep(true); }; document.addEventListener('visibilitychange', this.onHide);
    this.setZoom(this.zoom); this.paint();
  }
  destroy() {
    this.dead = true; clearTimeout(this.keepT); if (!this.saved) this.keep(true);
    removeEventListener('keydown', this.onKey); document.removeEventListener('visibilitychange', this.onHide);
    this.urls.forEach((u) => URL.revokeObjectURL(u)); this.host.remove();
  }
  async act(a) {
    if (a === 'edit') { if (this.editing && !this.saved) await this.save(); else this.setEditing(!this.editing); }
    else if (a === 'undo' || a === 'redo') this.back(a === 'redo');
    else if (a === 'less' || a === 'more') this.setZoom(this.zoom + (a === 'more' ? 0.1 : -0.1));
    else if (a === 'out') this.out();
  }
  setZoom(z) { this.zoom = Math.round(Math.min(2, Math.max(0.7, z)) * 10) / 10; this.scroll.style.setProperty('--z', this.zoom); try { localStorage.setItem(ZOOM, this.zoom); } catch (e) { /* this time only */ } }
  paint(word) {
    this.host.classList.toggle('is-editing', this.editing);
    const main = $('.hw-main', this.host);
    main.textContent = this.editing ? (this.saved ? '마치기' : '저장') : '고치기'; main.classList.toggle('primary', this.editing); main.disabled = !!this.busy;
    $('[data-a=undo]', this.host).disabled = !this.undo.length; $('[data-a=redo]', this.host).disabled = !this.redo.length;
    this.state.textContent = word || (this.saved ? '' : '저장하지 않은 내용이 있습니다');
  }

  /* ---------- drawing ---------- */
  css(kind, id) {   // a class for each shape of the file, made when first met
    const name = kind + String(id).replace(/[^\w-]/g, '_'); this.seen = this.seen || new Set();
    if (this.seen.has(name)) return name;
    this.seen.add(name);
    let r = '';
    if (kind === 'c') {
      const c = this.doc.char(id), small = c.sup || c.sub ? 0.65 : 1;
      r = `font-family:${face(c.font)};font-size:calc(var(--z)*${px((c.size || 10) * small)}px);${c.color && c.color !== '#000000' ? `color:${c.color};` : ''}${c.b ? 'font-weight:700;' : ''}${c.i ? 'font-style:italic;' : ''}${c.u || c.s ? `text-decoration:${c.u ? 'underline ' : ''}${c.s ? 'line-through' : ''};` : ''}${c.sup ? 'vertical-align:super;' : c.sub ? 'vertical-align:sub;' : ''}${c.shade && c.shade !== '#ffffff' ? `background:${c.shade};` : ''}${c.sp ? `letter-spacing:${(c.sp / 100).toFixed(3)}em;` : ''}`;
    } else {
      const p = this.doc.para(id), n = (v) => `calc(var(--z)*${px(v || 0)}px)`, ind = p.indent || 0;
      const lh = typeof p.lh === 'object' ? `calc(var(--z)*${px(Math.max(p.lh.pt, 6))}px)` : Math.max(1, (p.lh || 1.6)).toFixed(2);
      r = `text-align:${p.align || 'justify'};line-height:${lh};margin:${n(Math.max(0, p.prev))} ${n(Math.max(0, p.right))} ${n(Math.max(0, p.next))} ${n(Math.max(0, p.left) + (ind < 0 ? -ind : 0))};text-indent:${n(ind)};`;
    }
    $('style', this.scroll).append(`.hw-paper .${name}{${r}}`);
    return name;
  }
  inner(p) {   // what stands in the paragraph's own line
    let out = '', run = '', ref = null;
    const flush = () => { if (run) out += `<span class="${this.css('c', ref.id)}">${esc(run)}</span>`; run = ''; };
    for (const i of visible(p)) {
      const a = p.at[i];
      if (p.ch[i] !== ref) { flush(); ref = p.ch[i]; }
      if (!a || a.k === 'ch') { run += p.c[i]; continue; }
      flush();
      out += a.k === 'note' ? `<sup class="hw-fn" contenteditable="false" data-a="${i}">${a.no || ''}${a.end ? '' : ')'}</sup>` : `<span class="${a.k === 'eq' ? 'hw-eq' : (a.k === 'num' ? 'hw-num ' : '') + this.css('c', ref.id)}" contenteditable="false" data-a="${i}">${esc(a.text || (a.k === 'eq' ? '수식' : ''))}</span>`;
    }
    flush();
    return out && !/\n<\/span>$/.test(out) ? out : out + '<br>';
  }
  block(p) {   // a paragraph and what stands under it (tables, boxes, pictures)
    const b = el('div', 'hw-b'); b._p = p;
    const things = under(p), empty = !visible(p).length;
    const line = el('p', `hw-p ${this.css('p', p.pid)} ${this.css('c', (p.end || {}).id)}`, this.inner(p));
    if (things.length && empty) line.classList.add('hw-none');
    b.append(line);
    for (const a of things) b.append(a.k === 'table' ? this.table(a) : this.thing(a));
    return b;
  }
  list(l, cls = '') { const d = el('div', 'hw-l ' + cls); d._l = l; d.append(...l.paras.map((p) => this.block(p))); return d; }
  table(a) {
    const t = a.table, line = (b) => (b ? `${Math.max(1, b.w * 96 / 25.4).toFixed(1)}px ${b.t} ${b.c || '#000'}` : '0'), box = el('div', 'hw-tb');
    if (a.cap) for (const c of a.cap) box.append(this.list(c, 'hw-cap'));
    const tb = el('table'), body = el('tbody'); tb.style.width = `calc(var(--z)*${px(hu(t.w))}px)`; if (t.cols <= 4) tb.style.maxWidth = '100%';   // (more columns than a phone holds: slid sideways)
    const widths = new Array(t.cols).fill(0); for (const r of t.rows) for (const c of r) if (c.cs === 1) widths[c.col] = Math.max(widths[c.col] || 0, c.w);
    const sum = widths.reduce((s, w) => s + w, 0);
    if (sum && widths.every(Boolean)) tb.append(el('colgroup', '', widths.map((w) => `<col style="width:${(w / sum * 100).toFixed(2)}%">`).join('')));
    for (const r of t.rows) {
      const tr = el('tr');
      for (const c of [...r].sort((x, y) => x.col - y.col)) {
        const td = el('td'), bd = this.doc.border(c.bid); if (c.cs > 1) td.colSpan = c.cs; if (c.rs > 1) td.rowSpan = c.rs;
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
      this.doc.image(a.img).then((im) => {
        const type = im && TYPES[(im.name.split('.').pop() || '').toLowerCase()];
        if (this.dead) return;
        if (!type) { d.append(el('span', 'hw-lost', '여기서는 볼 수 없는 그림입니다')); return; }
        const i = el('img'), u = URL.createObjectURL(new Blob([im.bytes], { type })); this.urls.push(u); i.alt = '문서의 그림'; i.draggable = false; i.src = u; if (w) i.style.width = `calc(var(--z)*${px(w)}px)`; d.prepend(i);
      }).catch(() => {});
    }
    for (const l of a.lists || []) d.append(this.list(l));
    if (!d.childNodes.length && a.img === undefined) d.classList.add('hw-none');
    return d;
  }
  async render() {
    let n = 0;
    for (const s of this.doc.sections) {
      const g = s.page, w = g.land && g.w < g.h ? g.h : g.w, art = el('article', 'hw-paper');
      art.style.setProperty('--w', px(hu(w || 59528))); art.style.setProperty('--pl', px(hu(g.l || 8504))); art.style.setProperty('--pr', px(hu(g.r || 8504))); art.style.setProperty('--pt', px(hu((g.t || 5668) + 1400)));
      art._s = s; this.count(s);
      const body = el('div', 'hw-l hw-body'); body._l = s.list; art.append(body); this.scroll.append(art); this.listen(art);
      for (const p of s.list.paras) { body.append(this.block(p)); if (++n % 120 === 0) { await new Promise((r) => setTimeout(r, 0)); if (this.dead) return; } }
      const notes = el('div', 'hw-notes'); art.append(notes); this.notes(art); this.number(art);
    }
    if (this.query) this.find(this.query);
  }
  count(s) { let f = 0, e = 0; s.notes = []; for (const p of walk(s.list, false)) for (const a of p.at) if (a && a.k === 'note') { a.no = a.end ? ++e : ++f; s.notes.push(a); } }
  notes(art) {   // the notes after the text, each with its number; kept as they are where nothing changed
    const box = $('.hw-notes', art), have = new Map([...box.children].map((d) => [d._a, d]));
    const want = art._s.notes.filter((a) => a.lists); box.hidden = !want.length;
    want.forEach((a, i) => { let d = have.get(a); have.delete(a); if (!d) { d = el('div', 'hw-note', `<span class="hw-no" contenteditable="false"></span>`); d._a = a; for (const l of a.lists) d.append(this.list(l)); } $('.hw-no', d).textContent = a.no + (a.end ? '' : ')'); if (box.children[i] !== d) box.insertBefore(d, box.children[i] || null); });
    have.forEach((d) => d.remove());
    for (const x of art.querySelectorAll('.hw-fn')) { const a = x.closest('.hw-b')._p.at[x.dataset.a]; if (a && a.no) { const t = a.no + (a.end ? '' : ')'); if (x.textContent !== t) x.textContent = t; } }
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
      if ((line.dataset.n || '') !== mark) { if (mark) line.dataset.n = mark + ' '; else delete line.dataset.n; }
    }
  }
  find(q) {
    const bare = (t) => t.replace(/\s+/g, '').toLowerCase(), want = bare(q); if (!want) return;
    const b = [...this.scroll.querySelectorAll('.hw-b')].find((x) => bare(x._p.c).includes(want)); if (!b) return;
    b.scrollIntoView({ block: 'center' }); b.classList.add('hw-hit'); setTimeout(() => b.classList.remove('hw-hit'), 2400);
  }

  /* ---------- editing ---------- */
  setEditing(on) {
    if (on && !('CompressionStream' in window)) { toast('이 브라우저에서는 고칠 수 없습니다'); return; }
    this.editing = on;
    for (const a of this.scroll.querySelectorAll('.hw-paper')) { if (on) { a.contentEditable = 'plaintext-only'; if (a.contentEditable !== 'plaintext-only') a.contentEditable = 'true'; a.spellcheck = false; } else a.removeAttribute('contenteditable'); }
    if (on) toast('고칠 곳을 누르세요'); else if (document.activeElement) document.activeElement.blur();
    this.paint();
  }
  listen(art) {
    art.addEventListener('beforeinput', (e) => this.before(e));
    art.addEventListener('input', (e) => { if (e.target.closest && !e.isComposing) this.read(); else this.composing = true; });
    art.addEventListener('compositionstart', () => { this.composing = true; const r = this.range(); if (r && r.cross) this.cut(r); });
    art.addEventListener('compositionend', () => { this.composing = false; setTimeout(() => this.read(), 0); });
    art.addEventListener('paste', (e) => { if (!this.editing) return; e.preventDefault(); this.put(e.clipboardData.getData('text/plain')); });
    art.addEventListener('drop', (e) => { if (this.editing) e.preventDefault(); });
    art.addEventListener('dragstart', (e) => { if (this.editing) e.preventDefault(); });
    art.addEventListener('click', (e) => { if (this.editing) return; const x = e.target.closest('.hw-fn, .hw-no'); if (x) this.jump(x); });
  }
  jump(x) {   // a note's number, and back
    const art = x.closest('.hw-paper'), a = x.classList.contains('hw-no') ? x.parentNode._a : x.closest('.hw-b')._p.at[x.dataset.a];
    const to = x.classList.contains('hw-no') ? [...art.querySelectorAll('.hw-fn')].find((y) => y.closest('.hw-b')._p.at[y.dataset.a] === a) : [...art.querySelectorAll('.hw-note')].find((d) => d._a === a);
    if (!to) return; to.scrollIntoView({ block: 'center' }); to.classList.add('hw-hit'); setTimeout(() => to.classList.remove('hw-hit'), 1600);
  }
  // a place in the page → { b: the paragraph's block, i: how many of its visible characters come before }
  spot(node, off) {
    const e = node.nodeType === 1 ? node : node.parentNode; let line = e && e.closest('.hw-p');
    if (!line) {   // (between blocks: the nearest line)
      const b = e && e.closest('.hw-b') || (node.nodeType === 1 && (node.childNodes[off] || node.lastChild)); line = b && (b.matches && b.matches('.hw-p') ? b : b.querySelector && b.querySelector('.hw-p'));
      if (!line || !line.closest('.hw-b')) return null;
      return { b: line.closest('.hw-b'), i: 0 };
    }
    const r = document.createRange(); r.setStart(line, 0); r.setEnd(node, off);
    return { b: line.closest('.hw-b'), i: this.chars(r.cloneContents()).length };
  }
  chars(root) {   // a line as the page now has it: its letters, OBJ for a control
    let t = '';
    const go = (n) => { for (const c of n.childNodes) { if (c.nodeType === 3) t += c.data.replace(/[\u200b\ufeff\r]/g, ''); else if (c.nodeType === 1) { if (c.dataset && c.dataset.a !== undefined) t += OBJ; else if (c.tagName === 'BR') t += '\n'; else go(c); } } };
    go(root); return t;
  }
  range(sr) {
    const sel = getSelection(); if (!sr) { if (!sel.rangeCount) return null; sr = sel.getRangeAt(0); if (!this.scroll.contains(sr.startContainer)) return null; }
    const a = this.spot(sr.startContainer, sr.startOffset), z = this.spot(sr.endContainer, sr.endOffset);
    return a && z ? { a, z, cross: a.b !== z.b } : null;
  }
  caret(b, i) {
    const line = b.querySelector('.hw-p'); let left = i, put = null; line.classList.remove('hw-none');
    const go = (n) => { for (const c of [...n.childNodes]) { if (put) return; if (c.nodeType === 3) { if (left <= c.length) { put = [c, left]; return; } left -= c.length; } else if (c.dataset && c.dataset.a !== undefined) { if (!left) { put = [c.parentNode, [...c.parentNode.childNodes].indexOf(c)]; return; } left--; } else if (c.tagName !== 'BR') go(c); } };
    go(line); const [n, o] = put || [line, line.childNodes.length && line.lastChild.tagName !== 'BR' ? line.childNodes.length : 0];
    getSelection().collapse(n, o);
    const r = getSelection().getRangeAt(0).getBoundingClientRect(), box = r.height ? r : line.getBoundingClientRect(), v = this.scroll.getBoundingClientRect(), low = Math.min(v.bottom, visualViewport ? visualViewport.height + visualViewport.offsetTop : v.bottom);
    if (box.top < v.top + 20 || box.bottom > low - 20) this.scroll.scrollTop += box.top - (v.top + low) / 2;
  }
  // what is on the page put into the model: only the stretch that differs is changed, so shapes and controls around it stay
  read() {
    if (this.composing || !this.editing) return;
    const sel = getSelection(), n = sel.rangeCount && sel.getRangeAt(0).startContainer, b = n && (n.nodeType === 1 ? n : n.parentNode).closest('.hw-b');
    const holder = b && b.parentNode;
    if (!b || !holder._l || !holder._l.paras.includes(b._p) || holder.children.length !== holder._l.paras.length || [...holder.children].some((x, i) => x._p !== holder._l.paras[i] || !x.querySelector(':scope > .hw-p'))) { this.redraw(); return; }
    const line = b.querySelector('.hw-p'), p = b._p, at = visible(p), was = at.map((i) => (shown(p.at[i]) && p.at[i] && p.at[i].k !== 'ch' ? OBJ : p.c[i])).join('');
    let now = this.chars(line); if (now.endsWith('\n') && !(was.endsWith('\n') && now === was)) now = now.slice(0, -1);   // (the empty line's own <br>)
    now = now.replace(/\u00a0/g, (c, i) => (was[i] === c ? c : ' '));
    if (now === was) return;
    let s = 0, e = 0; while (s < was.length && s < now.length && was[s] === now[s]) s++;
    while (e < was.length - s && e < now.length - s && was[was.length - 1 - e] === now[now.length - 1 - e]) e++;
    const cut = was.length - e, i0 = s ? at[s - 1] + 1 : at.length ? at[0] : p.c.length, i1 = cut > s ? at[cut - 1] + 1 : i0;
    const q = edit(p, i0, i1 - i0, now.slice(s, now.length - e)), l = holder._l, prev = l.paras;
    l.paras = prev.map((x) => (x === p ? q : x)); b._p = q;
    const r = this.range(), c = r ? r.z.i : s;
    this.note(l, prev, [prev.indexOf(p), Math.min(cut, was.length)], [prev.indexOf(p), c], p.k);
    if (was.includes(OBJ)) { let k = 0; const now2 = visible(q); for (const x of line.querySelectorAll('[data-a]')) { while (k < now2.length && (!q.at[now2[k]] || q.at[now2[k]].k === 'ch')) k++; if (k < now2.length) x.dataset.a = now2[k++]; } }
    if ((was.match(/\ufffc/g) || []).length !== (now.match(/\ufffc/g) || []).length) this.recount(line.closest('.hw-paper'));
  }
  recount(art) { this.count(art._s); this.notes(art); this.number(art); }
  note(l, before, from, to, typing) {   // one step of 되돌리기; typing in one paragraph within a moment is one step
    const t = Date.now(), last = this.undo[this.undo.length - 1];
    if (typing && last && last.typing === typing && last.l === l && t - last.t < 900) { last.after = l.paras; last.to = to; last.t = t; }
    else { this.undo.push({ l, before, after: l.paras, from, to, typing, t }); if (this.undo.length > 300) this.undo.shift(); }
    this.redo = []; this.dirty();
  }
  dirty() { this.saved = false; this.rev++; this.paint(); clearTimeout(this.keepT); this.keepT = setTimeout(() => this.keep(), 2500); }
  back(again) {
    this.read(); const from = again ? this.redo : this.undo, x = from.pop(); if (!x) return;
    x.l.paras = again ? x.after : x.before; x.typing = null; (again ? this.undo : this.redo).push(x); this.dirty(); this.drawList(x.l, again ? x.to : x.from);
  }
  drawList(l, at) {   // the list as it now is: a paragraph that is the same keeps its place on the page
    let d = [...this.scroll.querySelectorAll('.hw-l')].find((x) => x._l === l);
    if (!d) { this.redraw(); d = [...this.scroll.querySelectorAll('.hw-l')].find((x) => x._l === l); if (!d) return; }
    const have = new Map([...d.children].map((b) => [b._p, b])), art = d.closest('.hw-paper'); this.count(art._s);
    l.paras.forEach((p, i) => { const b = have.get(p) || this.block(p); have.delete(p); if (d.children[i] !== b) d.insertBefore(b, d.children[i] || null); });
    while (d.children.length > l.paras.length) d.lastChild.remove();
    this.notes(art); this.number(art);
    if (at && this.editing && d.children[at[0]]) { art.focus({ preventScroll: true }); this.caret(d.children[at[0]], at[1]); }
  }
  redraw() {   // the page did what the model does not know: drawn again from the model
    for (const art of this.scroll.querySelectorAll('.hw-paper')) { const y = this.scroll.scrollTop; this.count(art._s); $('.hw-body', art).replaceChildren(...art._s.list.paras.map((p) => this.block(p))); $('.hw-notes', art).replaceChildren(); this.notes(art); this.number(art); this.scroll.scrollTop = y; }
  }
  before(e) {
    if (!this.editing) { e.preventDefault(); return; }
    const t = e.inputType, sr = e.getTargetRanges && e.getTargetRanges()[0], r = this.range(sr || undefined), here = this.range();
    if (t === 'historyUndo' || t === 'historyRedo') { e.preventDefault(); this.back(t === 'historyRedo'); return; }
    if (/^format/.test(t) || t === 'insertFromDrop' || t === 'deleteByDrag') { e.preventDefault(); return; }
    if (!here) { e.preventDefault(); return; }
    if (t === 'insertParagraph' || (t === 'insertLineBreak' && !this.shift)) { e.preventDefault(); this.put('\n'); return; }
    if (t === 'insertLineBreak') { e.preventDefault(); this.put('\v'); return; }
    if (/^delete/.test(t)) {
      const back = !/Forward/.test(t), end = visible(here.a.b._p).length;
      if (here.cross) { e.preventDefault(); this.cut(here); return; }
      if (here.a.i === here.z.i && ((back && here.a.i === 0) || (!back && here.a.i === end))) { e.preventDefault(); this.join(here.a.b, back); return; }
      if (r && r.cross) e.preventDefault();   // (a line or a word that would run into the next paragraph)
      return;
    }
    if (here.cross && e.cancelable) { e.preventDefault(); this.put(e.data || ''); }
  }
  // the real place, in the paragraph's own characters, of the i-th visible one
  real(p, i) { const at = visible(p); return i ? at[Math.min(i, at.length) - 1] + 1 : at.length ? at[0] : p.c.length; }
  cut(r) {   // a stretch over several paragraphs taken out; between a table's cells or into a note, only what lies in the first list
    this.composingWas = this.composing; const d = r.a.b.parentNode, l = d && d._l; if (!l) return false;
    let zb = r.z.b, zi = r.z.i; const i = l.paras.indexOf(r.a.b._p); if (i < 0) return false;
    while (zb && zb.parentNode !== d) { const up = zb.parentNode.closest('.hw-b'); if (!up) { zb = d.lastElementChild; zi = visible(zb._p).length; break; } zb = up; zi = 0; }
    const j = l.paras.indexOf(zb._p); if (j < i) return false;
    const before = l.paras, a = l.paras[i], z = l.paras[j], s = this.real(a, r.a.i), n = r.a.i;
    if (i === j) l.paras = before.map((p) => (p === a ? edit(a, s, Math.max(0, this.real(a, zi) - s), '') : p));
    else {
      const e = this.real(z, zi), head = edit(a, s, a.c.length - s, ''), tail = edit(z, 0, zi ? e : 0, '');
      const mid = before.slice(i + 1, j).filter((p) => under(p).length).map((p) => edit(p, 0, p.c.length, ''));   // (a table between them stays: it is not lost to a stroke)
      l.paras = [...before.slice(0, i), head, ...mid, tail, ...before.slice(j + 1)];
      if (!mid.length && !under(head).length) merge(l, i + 1);
    }
    this.note(l, before, [i, n], [i, n]); this.drawList(l, [i, n]); return true;
  }
  put(text) {   // text put at the caret; each line break begins a paragraph, \v only a line
    this.read(); let r = this.range(); if (!r) return;
    const steps = this.undo.length; if (r.cross) { if (!this.cut(r)) return; r = this.range(); if (!r) return; }
    const l = r.a.b.parentNode._l; let i = l.paras.indexOf(r.a.b._p); if (i < 0) return;
    const before = l.paras, from = [i, r.a.i], rows = String(text).replace(/\r\n?/g, '\n').replace(/\n+$/, (m) => (text === '\n' ? '\n' : '')).split('\n').map((x) => x.replaceAll('\v', '\n'));
    const p = l.paras[i], s = this.real(p, r.a.i), e = r.z.i > r.a.i ? this.real(p, r.z.i) : s; let at = s, vis = r.a.i;
    l.paras = before.map((x) => (x === p ? edit(p, s, e - s, rows[0]) : x)); at += rows[0].length; vis += rows[0].length;
    for (const row of rows.slice(1)) { split(l, i++, at); l.paras = l.paras.map((x, k) => (k === i ? edit(x, 0, 0, row) : x)); at = row.length; vis = row.length; }
    this.note(l, before, from, [i, vis]);
    if (this.undo.length > steps + 1) { const y = this.undo.pop(), x = this.undo.pop(); if (x.l === y.l) this.undo.push({ ...x, after: y.after, to: y.to }); else this.undo.push(x, y); }
    this.drawList(l, [i, vis]);
  }
  join(b, back) {   // Backspace at a paragraph's start, Delete at its end
    this.read(); const l = b.parentNode._l; let j = l.paras.indexOf(b._p); if (!back) j++; if (j < 1 || j >= l.paras.length) return;
    const a = l.paras[j - 1], z = l.paras[j], before = l.paras, n = visible(a).length;
    if (under(a).length && visible(z).length) return;   // (a line is not drawn up into a table)
    if (under(a).length || (under(z).length && !a.c)) { if (under(a).length) { if (z.c) return; l.paras = before.filter((p) => p !== z); } else l.paras = before.filter((p) => p !== a); }
    else if (!a.c && !z.at.some((x) => x && x.sec)) l.paras = before.filter((p) => p !== a);   // (an empty line goes: the text below keeps its look)
    else merge(l, j);
    this.note(l, before, back ? [j, 0] : [j - 1, n], [j - 1, n]); this.drawList(l, [j - 1, n]);
  }
  key(e) {
    this.shift = e.shiftKey; if (this.dead || document.querySelector('.sheet-wrap')) return;
    const cmd = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (cmd && k === 's') { e.preventDefault(); if (this.editing && !this.saved) this.save(); return; }
    if (this.editing && cmd && (k === 'z' || k === 'y')) { e.preventDefault(); this.back(k === 'y' || e.shiftKey); return; }
    if (k === 'escape' && !e.isComposing) { if (this.editing) { if (this.saved) this.setEditing(false); else document.activeElement.blur(); } else history.back(); }
  }

  /* ---------- keeping ---------- */
  async keep(now) {   // what is not saved yet, on this device
    clearTimeout(this.keepT); if (this.saved || this.keeping === this.rev) return; const rev = this.rev; this.keeping = rev;
    try { const bytes = await this.doc.save(); if (this.rev === rev && !this.saved) await store.put('kv', DRAFT + this.file.id, { bytes: new Blob([bytes]), at: Date.now() }); }
    catch (e) { if (this.keeping === rev) this.keeping = -1; if (!this.dead) this.paint('이 기기에 남기지 못했습니다'); }
  }
  async bytes() { this.composing = false; this.read(); return this.doc.changed() ? this.doc.save() : new Uint8Array(await (await this.source()).arrayBuffer()); }
  async source() { return (await store.get('kv', DRAFT + this.file.id).catch(() => null))?.bytes || getBytes(this.file); }
  async out() {
    try { const b = await this.bytes(); saveFile(new File([b], this.file.name, { type: 'application/octet-stream' })); toast('내보냈습니다'); }
    catch (e) { toast('파일을 만들지 못했습니다'); }
  }
  async save() {
    if (this.busy) return; if (noNet()) { this.keep(true); toast('인터넷에 연결되면 저장할 수 있습니다. 고친 내용은 이 기기에 남아 있습니다.'); return; }
    this.composing = false; this.read(); this.busy = true; const rev = this.rev; this.paint('저장하는 중…');
    try {
      const old = fileById(this.file.id) || this.file, bytes = await this.bytes(), rec = await putHwp(bytes, old.name, old.folder ?? null, this.doc);
      if (rec.id !== old.id) {
        const r = await api.ops([...(old.stars ? [{ op: 'updateFile', id: rec.id, set: { stars: old.stars }, at: Date.now(), sent: Date.now() }] : []), { op: 'trashFile', id: old.id }]);
        S.index = r.index; await store.put('kv', 'index', S.index);
      }
      await store.del('kv', DRAFT + old.id);
      this.file = fileById(rec.id) || { ...old, id: rec.id }; S.readerId = rec.id; history.replaceState({ r: rec.id }, '', '#r=' + rec.id);
      if (this.rev === rev) this.saved = true;
      this.busy = false; this.paint(); renderBg(); toast('저장했습니다. 고치기 전 파일은 7일 동안 휴지통에 있습니다.', 5000);
    } catch (e) {
      this.busy = false; this.paint(); this.keeping = -1; this.keep(true);
      toast(e && e.code === 'full' ? '저장 공간이 찼습니다. 고친 내용은 이 기기에 남아 있습니다.' : '저장하지 못했습니다. 고친 내용은 이 기기에 남아 있습니다.', 6000);
    }
  }
}
const ICO = Object.fromEntries(Object.entries({
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>', redo: '<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>', out: '<path d="M12 15V3"/><path d="m7 10 5 5 5-5"/><path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
}).map(([k, d]) => [k, `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`]));

// a 한글 file put on the shelf: its bytes, its words for 찾기, and its row (a name no reading of a paper's first page changes)
export async function putHwp(bytes, name, folder, doc, onProgress) {
  const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), id = await pdfkit.sha256id(buf), blob = new Blob([buf], { type: 'application/octet-stream' });
  await api.uploadFile(id, blob, onProgress);
  const words = doc.text().map((t) => t.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n'), t = { v: 1, pages: [words], labels: { offset: null, confident: false }, outline: [], chars: words.length };
  let text = false; try { await api.putMeta(id, 'text', await pdfkit.gzipJSON(t), 'application/gzip'); text = true; } catch (e) { /* 찾기 will not include it */ }
  const add = (f) => ({ op: 'addFile', v: 2, file: { id, name, orig: name, folder: f, size: buf.byteLength, pages: 0, thumb: false, text } }), lock = { op: 'updateFile', v: 2, id, set: { name, nameLock: true, paper: null, paperLock: true } };
  let r = await api.ops([add(folder), lock]);
  if (!r.results[0].ok && r.results[0].error === 'no_folder') r = await api.ops([add(null), lock]);
  if (!r.results[0].ok && r.results[0].error !== 'exists') throw new Error(r.results[0].error);
  S.index = r.index; await store.put('kv', 'index', S.index); await store.put('files', id, blob); S.cached.add(id); if (text) await store.put('texts', id, t);
  return { id };
}
export async function openHwpFile(host, f, at = {}) {
  const kept = await store.get('kv', DRAFT + f.id).catch(() => null);
  let doc = null, draft = false;
  if (kept && kept.bytes) { try { doc = await openHwp(new Uint8Array(await kept.bytes.arrayBuffer())); draft = true; } catch (e) { /* the file itself */ } }
  if (!doc) doc = await openHwp(new Uint8Array(await (await getBytes(f)).arrayBuffer()));
  const v = new HwpView(host, f, doc, { draft, query: at.query });
  if (draft) { v.setEditing(true); toast('저장하지 않은 내용을 이어서 엽니다', 9000, { label: '원래 파일 열기', fn: async () => { await store.del('kv', DRAFT + f.id); v.saved = true; at.again(); } }); }
  return v;
}
