// 책장 (app-hwp.js's part, fetched when the first of them is opened): the windows that set a 한글 document or a section of it — 쪽 번호,
// 각주 모양, 편집 용지 — and the one that asks for a file's name and folder. What is set in the first two is seen on the page at once
// (HwpView.tried), and is one step of 되돌리기 once 설정 is pressed; 취소, Esc and the way back leave everything as it was.
import { $, esc, el, childFolders, liveFiles } from './app.js';
import { FACES, shownFace } from './hwpfaces.js';
import { counted, pageNumbers, setPageNumbers, NUMBERED, noteLook, setNotes, setPage, splitSection, sectionBar, textOf, tooWide } from './hwpfile.js';
import { sheet, closeSheet, toast, hideToast, backCloses } from './app-ui.js';

const MM = 7200 / 25.4, mm = (n) => String(+(n / MM).toFixed(1));   // (한글's unit: 1/100 pt)
const row = (label, x) => `<div class="hw-row"><span>${label}</span>${x}</div>`, foot = (t) => `<p class="hw-foot1">${t}</p>`;
const pick = (k, list, cls = 'hw-sw') => `<div class="${cls}" data-k="${k}" role="group">${list.map(([v, face, name]) => `<button type="button" data-v="${esc(v)}"${name ? ` aria-label="${name}" title="${name}"` : ''}>${face}</button>`).join('')}</div>`;
const choose = (k, name, list) => `<select class="hw-in" data-k="${k}" aria-label="${name}">${list.map(([v, w]) => `<option value="${esc(v)}">${esc(w)}</option>`).join('')}</select>`;
const type = (k, name, more = '') => `<input class="hw-in" type="text" inputmode="decimal" autocomplete="off" data-k="${k}" aria-label="${name}"${more}>`;
const step = (k, name, by, lo, hi, unit = '', from = lo) => `<div class="hw-step"><button type="button" data-by="${-by}" aria-label="${name} 줄이기">−</button>${type(k, name, ` data-lo="${lo}" data-hi="${hi}" data-unit="${unit}" data-from="${from}"`)}<button type="button" data-by="${by}" aria-label="${name} 늘리기">+</button></div>`;
const boxes = (l) => l.map(([k, w]) => `<label>${w}${type(k, w)}</label>`).join('');
const common = (l) => (l.every((x) => x === l[0]) ? l[0] : undefined), inAll = (list) => Object.fromEntries(Object.keys(list[0]).map((k) => [k, common(list.map((x) => x[k]))]));   // (undefined: not the same in all the sections)
const WHOLE = ['all', '문서 전체'], HERE = ['one', '현재 구역'];

/* Each window: { title, live: seen on the page as it is set, scopes(w): what it can be set for, begin(secs): what is set to begin with,
   read(secs): what is there, html(v, secs), show(v, secs): what html does not say, bar(secs, set): why it cannot be set, act(secs, set),
   near: what is to be in sight }. w: the window (below); v: what is there under what has been set; set: only what has been */

/* ---------- 쪽 번호 ---------- */
const PLACE = { TOP_LEFT: '위 왼쪽', TOP_CENTER: '위 가운데', TOP_RIGHT: '위 오른쪽', BOTTOM_LEFT: '아래 왼쪽', BOTTOM_CENTER: '아래 가운데', BOTTOM_RIGHT: '아래 오른쪽', OUTSIDE_TOP: '위 바깥쪽', OUTSIDE_BOTTOM: '아래 바깥쪽', INSIDE_TOP: '위 안쪽', INSIDE_BOTTOM: '아래 안쪽' };
const num = {
  title: '쪽 번호', live: true, near: '.hw-sheet', scopes: (w) => (w.all.length > 1 ? [WHOLE, HERE] : [WHOLE]),
  later: (w, secs) => secs.length === 1 && secs[0] !== w.all[0],   // (one section, with others before it)
  // (none in it yet: at the foot, in the middle, between dashes, as 한글's own window opens)
  begin: (w, secs) => (secs.map(pageNumbers).some((n) => n.pos !== 'NONE' || n.hand) ? {} : { pos: 'BOTTOM_CENTER', form: 0, side: '-' }),
  read(w, secs) { const l = secs.map(pageNumbers), { pos, form, side } = inAll(l); return { pos, form, side, hide: l[0].hide, start: l[0].start || (this.later(w, secs) ? '' : 1), on: secs.length > 1 ? common(l.slice(1).map((n) => !n.start)) : !l[0].start }; },
  html(w, v, secs) {
    const l = secs.map(pageNumbers), own = l.map((n) => n.pos).find((p) => p !== 'NONE' && !NUMBERED.places.includes(p)), forms = [...new Set([...NUMBERED.forms, ...l.map((n) => n.form)])];
    return `<div class="hw-where"><div><div class="hw-leaf" data-k="pos" role="group"><i></i><i></i><i></i>${NUMBERED.places.map((p) => `<button type="button" data-v="${p}" aria-label="${PLACE[p]}" title="${PLACE[p]}"></button>`).join('')}</div>${pick('pos', [...(own ? [[own, PLACE[own]]] : []), ['NONE', '번호 없음']], 'hw-forms hw-one')}</div>
      <div>${pick('form', forms.map((f) => [f, counted(1, f)]), 'hw-forms')}${row('줄표', pick('side', [['', '없음'], ['-', '- 1 -']]))}${row('첫 쪽', pick('hide', [[false, '넣기'], [true, '넣지 않기']]))}</div></div>`
      + (w.all.length > 1 ? row('번호', pick('on', this.later(w, secs) ? [[true, '앞에서 이어서'], [false, '새로 시작']] : [[true, '이어서'], [false, '구역마다 새로']])) : '')
      + row('시작 번호', step('start', '시작 번호', 1, 1, 9999)) + (l.some((n) => n.hand) ? foot('머리말·꼬리말에 직접 넣은 번호는 시작 번호만 따릅니다.') : '');
  },
  show(w, v, secs) {
    const none = v.pos === 'NONE', still = none && !secs.some((s) => pageNumbers(s).hand), n = counted(v.start || 1, v.form || 0);   // (a number put by hand counts from 시작 번호 too)
    for (const b of w.box.querySelectorAll('.hw-leaf button')) b.textContent = b.dataset.v !== v.pos ? '' : v.side ? `${v.side} ${n} ${v.side}` : n;
    for (const b of w.box.querySelectorAll('[data-k]:not([data-k=pos]):not([data-k=scope]) > button')) b.disabled = b.parentNode.dataset.k === 'on' ? still : none;
    for (const b of w.box.querySelectorAll('.hw-step > *')) b.disabled = still || (this.later(w, secs) && v.on !== false);
  },
  act(w, secs, { on, start, ...set }) {
    if (this.later(w, secs)) { if (on) set.start = 0; else if (on === false || start) set.start = start || 1; } else { if (start) set.start = start; if (on !== undefined) set.on = on; }
    return setPageNumbers(w.doc, secs, set);
  },
};

/* ---------- 각주 모양 ---------- */
const SIGNS = ['0||)', '0|(|)', '0||.', '0||', '1||', '11||', '3||)', '2||.', '5||)', '4||)', '8||)', '10||)'];   // form|before|after: 1) (1) 1. 1 ① ㉠ ⅰ) Ⅰ. a) A) 가) ㄱ)
const sample = (sign) => { const [form, pre, post] = sign.split('|'); return esc(pre + counted(1, +form) + post); };
const fn = {
  title: '각주 모양', live: true, near: '.hw-foot > .hw-note', scopes: num.scopes, begin: () => ({}),
  read(w, secs) { const v = noteLook(w.doc, secs), whole = [v.form, v.pre, v.post]; return { ...v, sign: whole.includes(undefined) ? undefined : whole.join('|'), font: v.font && shownFace(v.font), lh: typeof v.lh === 'number' ? Math.round(v.lh * 100) : undefined }; },
  html(w, v, secs) {
    const signs = v.sign && !SIGNS.includes(v.sign) ? [v.sign, ...SIGNS] : SIGNS, faces = [...new Set([...(v.font ? [v.font] : []), ...w.x.faces(), ...FACES.filter((f) => !f.hwpx || w.doc.kind === 'hwpx').map((f) => f.name)])].map((f) => [f, f]);
    const other = v.rule !== undefined && ![0, -1, -4].includes(v.rule) ? [[v.rule, { '-2': '2cm', '-3': '1/3' }[v.rule] || mm(v.rule) + 'mm']] : [];   // (a line of another length, in a file of 한글's)
    return pick('sign', signs.map((s) => [s, sample(s)]), 'hw-forms') + row('시작 번호', step('start', '시작 번호', 1, 1, 9999))
      + ('size' in v ? row('글꼴', choose('font', '글꼴', v.font ? faces : [['', ''], ...faces])) + row('글자 크기', step('size', '글자 크기', 0.5, 4, 40, 'pt', 9)) + row('줄 간격', step('lh', '줄 간격', 10, 50, 500, '%', 130)) : foot('글꼴과 크기는 각주를 넣은 뒤에 정할 수 있습니다.'))
      + row('구분선', pick('rule', [[0, '없음'], ...other, [-1, '5cm'], [-4, '본문 너비']])) + row('간격 (mm)', '') + `<div class="hw-3">${boxes([['above', '구분선 위'], ['below', '구분선 아래'], ['between', '각주 사이']])}</div>`
      + (secs.length > 1 ? row('번호', pick('each', [['', '이어서'], ['section', '구역마다 새로']])) : '') + (v.each === 'page' ? foot('쪽마다 새로 매기는 번호는 한글에서 맞게 나옵니다.') : '');
  },
  show() { /* html says it all */ },
  act(w, secs, { sign, lh, ...set }) { if (sign) { const [form, pre, post] = sign.split('|'); Object.assign(set, { form: +form, pre, post }); } return setNotes(w.doc, secs, lh ? { ...set, lh: lh / 100 } : set); },
};

/* ---------- 편집 용지 ---------- */
const PAPERS = [['210x297', 'A4 (210 × 297)'], ['182x257', 'B5 (182 × 257)'], ['148x210', 'A5 (148 × 210)'], ['152x225', '신국판 (152 × 225)'], ['190x260', '190 × 260'], ['176x250', '176 × 250']];
const MARGINS = [['t', '위쪽'], ['b', '아래쪽'], ['hd', '머리말'], ['ft', '꼬리말'], ['l', '왼쪽'], ['r', '오른쪽']];
const upright = ({ w, h }) => ({ w: Math.min(w, h), h: Math.max(w, h) }), sized = (kind) => { const [w, h] = kind.split('x').map((n) => +n * MM); return { w, h: kind === '210x297' ? 84188 : h }; };   // (A4 as 한글 writes it)
const kindOf = (g) => { const a = upright(g); return (PAPERS.find(([k]) => { const b = sized(k); return Math.abs(a.w - b.w) < 60 && Math.abs(a.h - b.h) < 60; }) || ['own'])[0]; };
const paper = {
  title: '편집 용지', scopes: (w) => [...(w.all.length > 1 ? [HERE] : []), WHOLE, ...(w.place && w.doc.kind === 'hwpx' && !sectionBar(w.doc, w.sec, ...w.place) ? [['on', '여기부터']] : [])], begin: () => ({}),
  read: (w, secs) => inAll(secs.map((s) => ({ ...s.page, ...upright(s.page), land: s.page.land || s.page.w > s.page.h, kind: kindOf(s.page) }))),
  html: (w, v, secs) => row('용지', `<div class="hw-side">${choose('kind', '용지', [...(v.kind ? [] : [['', '']]), ...PAPERS, ['own', '직접 입력']])}${pick('land', [[false, '세로'], [true, '가로']])}</div>`)
    + `<div class="hw-3 hw-own">${boxes([['w', '너비 (mm)'], ['h', '높이 (mm)']])}</div>` + row('여백 (mm)', '') + `<div class="hw-mm"><div class="hw-pict" aria-hidden="true"></div>${boxes(secs.some((s) => s.page.gut) ? [...MARGINS, ['gut', '제본']] : MARGINS)}</div>`,
  lying(v) { const g = v.kind && v.kind !== 'own' ? sized(v.kind) : upright(v); return v.land ? { ...v, w: g.h, h: g.w, land: false } : { ...v, ...g, land: false }; },   // (as wide and as high as it lies)
  show(w, v) {
    $('.hw-own', w.box).hidden = v.kind !== 'own'; const g = Object.fromEntries(Object.entries({ gut: 0, ...this.lying(v) }).map(([k, n]) => [k, (n || 0) / MM])), k = 118 / Math.max(g.w, g.h), n = (a) => (a * k).toFixed(1);
    const x = g.l + g.gut, y = g.t + g.hd, tw = g.w - x - g.r, th = g.h - y - g.b - g.ft, line = (at) => `M${n(x)} ${n(at)}h${n(tw)}`;
    $('.hw-pict', w.box).innerHTML = `<svg viewBox="-1 -1 ${+n(g.w) + 2} ${+n(g.h) + 2}"><rect width="${n(g.w)}" height="${n(g.h)}" rx="1.5"/>${tw > 0 && th > 0 ? `<rect class="hw-text" x="${n(x)}" y="${n(y)}" width="${n(tw)}" height="${n(th)}"/><path d="${line(g.t)}${line(g.h - g.b)}"/>` : ''}</svg>`;
  },
  bar(w, secs, set) { return secs.every((s) => { const r = textOf(this.lying({ ...this.read(w, [s]), ...set })); return r.w >= 5669 && r.h >= 5669; }) ? '' : '글이 들어갈 자리가 모자랍니다'; },
  act(w, secs, { kind, ...set }) { if (kind || set.w) Object.assign(set, { land: this.read(w, secs).land }, set, kind && kind !== 'own' ? sized(kind) : {}); return setPage(w.doc, secs, set); },
};

const LENGTHS = ['above', 'below', 'between', 'w', 'h', 'gut', ...MARGINS.map(([k]) => k)], said = (v) => ({ true: true, false: false })[v] ?? (/^-?\d+$/.test(v) ? +v : v);
class SetWindow {
  constructor(x, kind) {
    const { at, sec, place } = x.where(); Object.assign(this, { x, K: { num, fn, paper }[kind], doc: x.doc, all: x.doc.sections, at, sec, place, top: x.scroll.scrollTop, set: {}, why: '' });
    this.scopes = this.K.scopes(this); this.scope = this.scopes[0][0]; this.set = { ...this.K.begin(this, this.secs()) };
    const d = this.box = el('div', 'hw-pop hw-win', `<h2>${this.K.title}</h2><div class="hw-ins"></div><p class="hw-no" role="alert"></p><div class="hw-dos"><button type="button" class="btn ghost" data-w="no">취소</button><button type="button" class="btn primary" data-w="ok">설정</button></div>`);
    d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', this.K.title); d.tabIndex = -1;
    d.onclick = (e) => this.press(e.target.closest('button')); d.oninput = (e) => { if (e.target.tagName === 'INPUT') this.typed(e.target); };
    d.onchange = (e) => { if (e.target.tagName === 'INPUT') this.typed(e.target, true); else if (e.target.value) this.put(e.target.dataset.k, e.target.value); };
    d.onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing && e.target.tagName === 'INPUT') { e.preventDefault(); this.typed(e.target, true); this.close(true); } };
    d.addEventListener('focusin', (e) => { if (e.target.tagName === 'INPUT') e.target.select(); });
  }
  secs() { return this.scope === 'all' ? this.all : [this.sec]; }
  values() { return { ...this.K.read(this, this.secs()), ...this.set }; }
  open() {
    const { x, box } = this, phone = x.bar.dataset.mode === 'phone'; x.win = this; this.free = backCloses(() => this.close()); this.hold(true);
    this.draw(); x.host.append(box); if (phone) hideToast(); else box.style.top = x.bar.getBoundingClientRect().bottom + 12 + 'px';   // (a notice would lie over it)
    this.apply(); box.focus({ preventScroll: true });
  }
  near() {   // what is set stands where it can be seen: the nearest page foot, or note, clear of the window
    const { x, box } = this, v = x.scroll.getBoundingClientRect(), low = x.bar.dataset.mode === 'phone' ? box.getBoundingClientRect().top : v.bottom, all = this.K.near ? [...x.scroll.querySelectorAll(this.K.near)].map((n) => n.getBoundingClientRect()) : [], next = all.find((r) => r.bottom > v.top + 40) || all.at(-1);
    if (next && next.bottom > low - 8) x.scroll.scrollTop += next.bottom - low + 24; else if (next && next.bottom < v.top) x.scroll.scrollTop -= v.top - next.top + 24;
  }
  hold(on) { const { x } = this; for (const b of [x.bar, $('.hw-top', x.host)]) b.inert = on; x.host.classList.toggle('has-win', on); x.editable(); }   // (nothing else is done to the document meanwhile)
  draw() { $('.hw-ins', this.box).innerHTML = this.K.html(this, this.values(), this.secs()) + (this.scopes.length > 1 ? row('적용 범위', pick('scope', this.scopes)) : ''); this.show(); }
  show(typing) {   // (typing: the box being typed in, whose letters stay as they are)
    const v = { ...this.values(), scope: this.scope };
    for (const b of this.box.querySelectorAll('[data-v]')) { const n = v[b.parentNode.dataset.k], on = n !== undefined && String(n) === b.dataset.v; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', on); }
    for (const i of this.box.querySelectorAll('input, select')) { const n = v[i.dataset.k]; if (i !== typing) i.value = n === undefined || n === '' ? '' : LENGTHS.includes(i.dataset.k) ? mm(n) : n + (i.dataset.unit || ''); }
    this.K.show(this, v, this.secs());
  }
  apply(typing) {
    this.why = this.K.live ? this.x.tried(() => this.K.act(this, this.secs(), this.set)) : this.K.bar(this, this.secs(), this.set);
    $('.hw-no', this.box).textContent = this.why; $('[data-w=ok]', this.box).disabled = !!this.why; this.show(typing); this.near();
  }
  put(k, v, typing) {
    if (k === 'scope') { if (this.K.live) this.x.tried(null); this.scope = v; this.draw(); this.apply(); return; }
    if (k === 'kind' && v === 'own') Object.assign(this.set, upright(paper.lying(this.values()))); if (k === 'kind' && v !== 'own') { delete this.set.w; delete this.set.h; }
    this.set[k] = v; this.apply(typing);
  }
  press(b) {
    if (!b || b.disabled) return; if (b.dataset.w) { this.close(b.dataset.w === 'ok'); return; }
    if (b.dataset.v !== undefined) { this.put(b.parentNode.dataset.k, said(b.dataset.v)); return; }
    const i = $('input', b.parentNode), { k, lo, hi, from } = i.dataset, by = +b.dataset.by, n = (this.values()[k] || +from) / Math.abs(by);   // (to the next whole step; from: where it is not the same in all)
    this.put(k, Math.min(+hi, Math.max(+lo, (by > 0 ? Math.floor(n + 1e-6) + 1 : Math.ceil(n - 1e-6) - 1) * Math.abs(by))));
  }
  typed(i, done) {
    const { k, lo = 0, hi = 9999 } = i.dataset, n = k === 'start' ? parseInt(i.value, 10) : parseFloat(i.value), good = n >= +lo && n <= +hi, v = LENGTHS.includes(k) ? Math.round(n * MM) : n;
    if (good && (LENGTHS.includes(k) ? mm(this.values()[k] ?? -1) !== mm(v) : this.values()[k] !== v)) this.put(k, v, done ? null : i); else if (done) this.show();
  }
  // what the paper is set for: all of it, this section, or a new one from the caret on
  whole() {
    if (this.scope !== 'on') return this.K.act(this, this.secs(), this.set);
    const cut = splitSection(this.doc, this.sec, ...this.place); if (typeof cut === 'string') return cut;
    const got = this.K.act(this, [this.next()], this.set); if (typeof got !== 'string') return [...cut, ...got];
    for (const p of cut.reverse()) p.l.paras = p.before; return got;
  }
  next() { return this.doc.sections[this.doc.sections.indexOf(this.sec) + 1]; }
  close(set) {
    if (set && this.why) return; const { x } = this; let why = ''; this.free(); x.win = null; this.box.remove(); this.hold(false);
    if (!set) x.tried(null); else if (!this.K.live) why = x.tried(() => this.whole());
    const at = set && !why && this.scope === 'on' ? [this.next().list, 0, 0] : this.at; x.settle(this.at, at); if (x.dead || !x.editing) return;
    if (!set) x.scroll.scrollTop = this.top; if (at) x.stand(at); else x.scroll.focus({ preventScroll: true });
    const wide = set && !this.K.live ? this.doc.sections.reduce((n, s) => n + tooWide(s), 0) : 0; if (why || wide) toast(why || `본문보다 넓은 표 ${wide}개는 그대로 두었습니다`, 5000);
  }
}
export const openWindow = (x, kind) => new SetWindow(x, kind).open();

/* ---------- a file's name and folder ---------- */
// ok(name, folder) → whether it is there: the window stands with what was typed until it is
export function askName({ title, name, ext, folder, ok, closed }) {
  const dirs = (id, deep) => childFolders(id).flatMap((f) => [[f.id, '\u2003'.repeat(deep) + f.name], ...dirs(f.id, deep + 1)]);
  const box = sheet(`<h2>${title}</h2><label class="field"><span>이름</span><span class="hw-kind"><input type="text" maxlength="190" autocomplete="off" value="${esc(name)}"><i>${ext}</i></span></label><p class="sheet-p small hw-no" role="alert"></p>
    <label class="field"><span>폴더</span><select>${[['', '책장 (맨 위)'], ...dirs(null, 0)].map(([id, w]) => `<option value="${id}"${id === (folder || '') ? ' selected' : ''}>${esc(w)}</option>`).join('')}</select></label><div class="row-btns"><button type="button" class="btn ghost cancel">취소</button><button type="button" class="btn primary ok">저장</button></div>`);
  const i = $('input', box), at = $('select', box), go = $('.ok', box), full = () => i.value.trim() + ext; let busy = false;
  const look = () => { const had = liveFiles().some((f) => (f.folder || '') === at.value && f.name.normalize() === full().normalize()); $('.hw-no', box).textContent = had ? '이 폴더에 같은 이름이 있습니다.' : ''; go.disabled = busy || had || !i.value.trim(); };
  i.oninput = at.onchange = look; look(); setTimeout(() => { i.focus(); i.select(); }, 60);
  go.onclick = async () => { busy = true; look(); const done = await ok(full(), at.value || null); busy = false; if (done) closeSheet(); else if (box.isConnected) look(); };
  $('.cancel', box).onclick = () => closeSheet(); box.closest('.sheet-wrap')._closed = closed;
  i.onkeydown = (e) => { if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return; e.preventDefault(); if (!go.disabled) go.click(); };
}
