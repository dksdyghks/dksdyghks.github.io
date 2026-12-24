/* 내 원고 창 — the writing pane beside the reader ("나란히"), or on a stand of the app with no paper (labnext.js writing: a stand is
   the reader's host and root only). It takes the place the comparison pane takes (aside.rd.rd-compare,
   rd-paired on the reader, rd.endCompare to close) so the reader needs no change. A draft is saved on this device a moment
   after each change (its last words also as the page goes away: drafts.js stash), and goes to the room's server from there (drafts.js); a record changed
   elsewhere meanwhile is never overwritten: this pane's words go on as a 충돌 사본.
   Paragraphs are plain <textarea>s — the browser's own editing, so composing Korean and selection behave as everywhere. Undo is
   the pane's own (draftmodel.js steps): the browser's knows nothing of a paragraph divided or a footnote put in, and goes on into the title. */
import * as M from './draftmodel.js';
import { readAll as readKept, write, remove, copyOf, uid, newRev, stash, unstash, recover, arriving, desk } from './drafts.js';
import { PRESETS } from './docmodel.js';
import { brief, fileCite } from './naming.js';
import { kindOf } from './evidence.js';
import { joinText, sourced } from './memos.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const SAVE_MS = 700, SAVE_MAX = 3000;   // after the last key; and at the longest, while the typing goes on

// a footnote kept with a PDF's own page, or with 근거함's older line, is read as it would be written now (its place in the PDF
// stays in from.page, one tap away; the page of any but 근거함's is its pin)
const mendLinks = (store, d) => ({ ...d, blocks: d.blocks.map((b) => ({ ...b, links: b.links.map((l) => ({ ...l,
  cite: store.mended({ kind: l.kind, cite: l.cite, file: l.from.file, ...(l.from.type === 'evidence' ? { page: l.from.page, identity: l.from.ref } : {}) }).cite,
  pin: /^PDF \d+(?:–\d+)?쪽$/.test(l.pin) ? '' : l.pin })) })) });
export const readAll = async (store, room) => (await readKept(store, room)).map((d) => mendLinks(store, d));

// a footnote takes the printed page; where it is not known the pin is left for the writer (the picker shows the PDF's page)
const pinOf = (rd, p, end = p) => { const at = rd.citationPage(p, end); return at.printed ? at.where : ''; };
// The preview belongs to the picker. Only bibliographic data and a location may enter the draft.
export function memoCitations(rd, file, cite) {
  if (!rd.memoReady || !file || !cite || !Number.isInteger(rd.N)) return [];
  return (rd.memos || []).filter(m => m && Number.isInteger(m.p) && m.p >= 0 &&
      Number.isInteger(m.end) && m.end >= m.p && m.end < rd.N && (m.body || m.quote || '').trim())
    .sort((a,b) => a.p-b.p || a.y-b.y).map(m => ({
      label: (m.body || m.quote).trim().slice(0,100), where: rd.citationPage(m.p, m.end).where,
      source: { cite, kind: 'PDF', pin: pinOf(rd, m.p, m.end), from: { type: 'memo', file, page: m.p, ref: m.id || '' } }
    }));
}

// a card of 메모 as a footnote: what is kept of its source, or the paper it was read in with the printed page where that is known
const fromCard = (c) => { const [r] = c.rows; return r ? { cite: r.cite, kind: r.kind, from: { type: 'evidence', file: r.file || '', page: r.file ? r.page : null, ref: r.identity } }
  : { cite: c.work || c.cite, kind: 'PDF', pin: /면$/.test(c.where) ? c.where : '', from: { type: 'memo', file: c.file, page: c.page, ref: c.note.id } }; };
function save(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
// 복사: the formatted text and the plain lines together (한글 takes the first, a plain editor the second); where the browser
// gives no ClipboardItem, the plain lines alone
export async function copyBoth(text, html) {
  if (globalThis.ClipboardItem && navigator.clipboard && navigator.clipboard.write) {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([text], { type: 'text/plain' }) })]);
      return '서식과 각주 목록을 복사했습니다. 한글에서 원본 서식을 유지해 붙여 넣으세요.';
    } catch (e) { /* the plain lines below */ }
  }
  try { await navigator.clipboard.writeText(text); } catch (e) { throw new Error('복사가 막혔습니다. 한글 파일(.hwpx)을 내려받아 주세요.'); }
  return '글과 각주 목록을 복사했습니다.';
}
const fileName = (d, ext) => (d.title || '원고').replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 60) + '.' + ext;

/* ---------- the pane. ctx: { rd, room, store, toast, live(), title, sourceLine(), fileId, sync(ms, saved) } → { close() } */
export async function open(ctx) {
  const { rd, room, store } = ctx;
  const toast = ctx.toast || (() => {});
  const live = ctx.live || (() => true);
  if (!rd || rd.dead || !room || !live()) return null;
  if (rd.host.querySelector('.sd')) return null;
  rd.endCompare?.(); rd.hideNote?.(true); rd.setPanel?.(false);

  const pane = document.createElement('aside');
  pane.className = 'rd rd-compare sd';
  pane.setAttribute('aria-label', '원고');
  pane.innerHTML = `<header class="rd-top sd-head">${rd.o.menu ? '<button type="button" class="ib menu-btn" data-sd="menu" aria-label="폴더 · 휴지통 · 설정"><svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button>' : ''}<b>원고</b>
      <select class="sd-pick" aria-label="글 고르기"></select>
      <span class="sd-state" role="status" aria-live="polite"></span>
      <button type="button" class="sd-btn" data-sd="view">읽기</button>
      <button type="button" class="sd-btn" data-sd="out">내보내기</button>
      <button type="button" class="sd-btn" data-sd="new">새 글</button>
      <button type="button" class="ib sd-x" data-sd="close" aria-label="원고 창 닫기">✕</button></header>
    <div class="sd-body" tabindex="-1">
      <p class="sd-wait" role="status">여는 중…</p>
      <div class="sd-main" hidden>
        <input class="sd-title" type="text" maxlength="${M.LIMITS.title}" placeholder="글의 제목" aria-label="글의 제목" autocomplete="off">
        <div class="sd-blocks"></div>
        <div class="sd-addrow"><button type="button" class="sd-btn" data-sd="add-body">＋ 문단</button><button type="button" class="sd-btn" data-sd="add-heading">＋ 소제목</button></div>
        <section class="sd-notes" aria-label="각주"><h3>각주</h3><ol></ol></section>
      </div>
    </div>
    <div class="sd-sheet" hidden></div>`;
  const $ = (q) => pane.querySelector(q);
  const blocksBox = $('.sd-blocks'), state = $('.sd-state'), sheet = $('.sd-sheet'), pick = $('.sd-pick');
  rd.root.classList.add('rd-paired');
  rd.host.append(pane);
  rd.refreshFit?.();

  let drafts = [], d = null, timer = 0, dirty = false, saving = null, gone = false, reading = false, composing = false;
  let agreed = {}, since = 0, coming = '', stashed = null, fresh = false, opened = null;   // agreed: per draft, the rev the server has (drafts.js base); coming: the rev being saved; fresh: opened before the drafts of the others had all come (opened: the one shown then)
  let focus = null;   // { id, at }: where the caret last stood, for a footnote added from the sheet
  let way = M.steps(), half = false;   // what Ctrl+Z goes back through, in the draft shown; half: a syllable being put together has begun

  const say = (t, bad = false) => { state.textContent = t; state.classList.toggle('sd-bad', bad); };
  const kept = () => say(!d.rev ? '' : d.rev === (agreed[d.id] || [])[0] ? '동기화됨' : '이 기기에 저장됨');
  const sync = (ms, saved) => ctx.sync?.(ms, saved);
  const blockOf = (id) => d.blocks.find((b) => b.id === id);
  const swapped = (b) => d.blocks.map((x) => (x.id === b.id ? b : x));
  const swap = (b) => { d = { ...d, blocks: swapped(b) }; };
  function touch() {
    dirty = true; say('저장 전');
    since = since || Date.now();
    clearTimeout(timer); timer = setTimeout(flush, Math.max(0, Math.min(SAVE_MS, since + SAVE_MAX - Date.now())));
  }
  async function flush() {   // (false: not saved)
    clearTimeout(timer);
    if (!d || !dirty) return saving;
    if (saving) { await saving; if (!dirty) return; }
    dirty = false; since = 0;
    const sent = d, held = stashed;
    if (M.isEmpty(sent) && !sent.rev) return kept();   // nothing written yet: nothing kept
    saving = (async () => {
      try {
        let now;
        coming = newRev();
        try { now = await write(store, room, sent, undefined, coming); } catch (e) {
          if (!e.conflict) throw e;
          now = await write(store, room, copyOf(sent));   // (changed or deleted elsewhere: the words written here go on as a copy)
          if (d.id === sent.id) apart(now);
          toast('다른 곳에서 바뀐 글 · 충돌 사본으로 저장', 5000);
        }
        if (d.id === now.id) d = { ...d, rev: now.rev, at: now.at };
        const i = drafts.findIndex((x) => x.id === now.id);
        if (i >= 0) drafts[i] = now; else { drafts.unshift(now); list(); }
        if (!dirty) kept();
        if (held && held === stashed) late();   // (what was put by as the page went is in what is saved now)
        sync(8000, true);
      } catch (e) { dirty = true; say('저장하지 못했습니다. 저장 공간을 확인해 주세요.', true); clearTimeout(timer); if (!gone || !stashed) timer = setTimeout(flush, 5000); return false;
      } finally { saving = null; }
    })();
    return saving;
  }

  // everything written here is saved, what is typed meanwhile too (false: it could not be): only then does another draft take its place
  async function settled() { while (dirty || saving) if (await flush() === false) return false; return true; }
  // the page goes: what is not saved yet, where it is kept at once (keep), and taken away again once it is saved
  function late(keep) {
    if (stashed) unstash(room, stashed.id);
    stashed = keep && stash(room, d, [d.rev, coming]) ? { id: d.id } : null;
  }
  function leave() { if (d && (dirty || saving) && !(M.isEmpty(d) && !d.rev)) late(true); return flush(); }

  // the words written here go on under another name (c: the copy), the caret where it is; the draft itself is as it was changed elsewhere
  function apart(c) {
    const t = $('.sd-title'), at = t.selectionEnd;
    d = { ...d, id: c.id, title: d.title === c.title ? c.title : copyOf(d).title, rev: c.rev }; way = M.steps(); t.value = d.title; list();   // (its title as it stands now: typed on meanwhile)
    if (document.activeElement === t) t.setSelectionRange(at, at);
  }
  // the records as they are now, after the sync or another window changed them; a draft being typed in is left to its own saving
  async function refresh(round) {
    const all = await readAll(store, room).catch(() => null);
    if (!all || gone || !d) return;
    // (nothing written or chosen yet: once all the others have is here, the one written last)
    const first = round && fresh && (d === opened || (!d.rev && M.isEmpty(d))) && all[0];
    if (round && all.length) fresh = false;
    drafts = all;
    const now = first || all.find((x) => x.id === d.id);
    if (dirty || saving || composing || (now ? now.rev : '') === d.rev) { list(); return; }
    if (!now) toast('다른 곳에서 지운 글입니다.');
    closeSheet(); show(now || all[0] || M.create(''), !!now && !first);
  }
  function list() {
    const names = drafts.some((x) => x.id === d.id) ? drafts : [d, ...drafts];
    pick.innerHTML = names.map((x) => `<option value="${esc(x.id)}"${x.id === d.id ? ' selected' : ''}>${esc(x.id === d.id ? (d.title || '제목 없는 글') : (x.title || '제목 없는 글'))}</option>`).join('');
    pick.hidden = names.length < 2; $('.sd-head > b').hidden = !pick.hidden;
  }
  function grow(...fields) {   // whole lines, 32px each (labnext.css). All are measured before one is set: a long draft is laid out once
    for (const t of fields) t.style.height = 'auto';
    const lines = fields.map((t) => Math.ceil(t.scrollHeight / 32));
    fields.forEach((t, i) => { t.style.height = lines[i] * 32 + 'px'; });
  }
  // the pane made narrower or wider breaks its lines anew: the fields are measured again, and the paragraph at the top stays there
  let across = 0;
  const fit = new ResizeObserver(() => {
    if (!blocksBox.clientWidth || blocksBox.clientWidth === across) return;
    across = blocksBox.clientWidth;
    const box = $('.sd-body'), y = (x) => x.getBoundingClientRect(), held = [...blocksBox.children].find((x) => y(x).bottom > y(box).top), was = held && y(held).top;
    grow(...blocksBox.querySelectorAll('textarea'));
    if (held) box.scrollTop += y(held).top - was;
  });
  fit.observe(blocksBox);
  function linksHtml(b, notes) {
    const mine = notes.filter((n) => n.block === b.id);
    return mine.map((n) => {
      const l = b.links.find((x) => x.id === n.id);
      return `<li data-link="${esc(n.id)}"><b>${n.n}</b><span class="sd-cite" title="${esc(n.text)}">${esc(n.text)}</span>
        <input class="sd-pin" type="text" maxlength="40" value="${esc(l.pin)}" placeholder="면수" aria-label="각주 ${n.n}의 인용 면수" autocomplete="off">
        ${l.from.type && l.from.page != null && l.from.file ? `<button type="button" class="sd-mini" data-sd="go" aria-label="각주 ${n.n}의 원문 자리로">원문</button>` : ''}
        <button type="button" class="sd-mini" data-sd="unlink" aria-label="각주 ${n.n} 지우기">지우기</button></li>`;
    }).join('');
  }
  function blockHtml(b, notes, i) {
    const head = b.kind === 'heading';
    return `<div class="sd-b${head ? ' sd-h' : ''}" data-id="${esc(b.id)}">
      <textarea rows="1" maxlength="${M.LIMITS.text}" placeholder="${head ? '소제목' : '여기에 씁니다'}" aria-label="${head ? '소제목' : '문단'} ${i + 1}" spellcheck="false">${esc(b.text)}</textarea>
      <ul class="sd-links">${head ? '' : linksHtml(b, notes)}</ul>
      <div class="sd-tools">${head ? '' : '<button type="button" class="sd-mini sd-go" data-sd="cite">각주 넣기</button>'}
        <button type="button" class="sd-mini" data-sd="kind">${head ? '문단으로' : '소제목으로'}</button>
        <button type="button" class="sd-mini" data-sd="up" aria-label="위로 옮기기"${i ? '' : ' disabled'}>↑</button>
        <button type="button" class="sd-mini" data-sd="down" aria-label="아래로 옮기기"${i < d.blocks.length - 1 ? '' : ' disabled'}>↓</button>
        <button type="button" class="sd-mini" data-sd="drop" aria-label="이 ${head ? '소제목' : '문단'} 지우기">지우기</button></div></div>`;
  }
  function notesHtml(notes) {
    $('.sd-notes').hidden = !notes.length;
    $('.sd-notes ol').innerHTML = notes.map((n) => `<li>${esc(n.text)}</li>`).join('');
  }
  const fieldOf = ({ id, link }) => (id ? blocksBox.querySelector(`[data-id="${CSS.escape(id)}"] ${link ? `[data-link="${CSS.escape(link)}"] .sd-pin` : 'textarea'}`) : $('.sd-title'));
  function render(keep) {
    const notes = M.notes(d), here = pane.contains(document.activeElement);
    if (reading) {
      blocksBox.innerHTML = d.blocks.filter((b) => b.text.trim() || b.links.length).map((b) => `<${b.kind === 'heading' ? 'h4' : 'p'} class="sd-r">${M.pieces(b, notes).map((p) => (typeof p === 'string' ? esc(p) : `<sup>${p.n})</sup>`)).join('')}</${b.kind === 'heading' ? 'h4' : 'p'}>`).join('') || '<p class="sd-none">아직 쓴 글이 없습니다.</p>';
    } else {
      blocksBox.innerHTML = d.blocks.map((b, i) => blockHtml(b, notes, i)).join('');
      grow(...blocksBox.querySelectorAll('textarea'));
      const t = keep && fieldOf(keep);
      if (t) { t.focus({ preventScroll: true }); try { t.setSelectionRange(keep.at, keep.at); } catch (e) { /* not focusable yet */ } }
      if (t && keep.id && !keep.link) focus = keep;
    }
    if (here && !pane.contains(document.activeElement)) $('.sd-body').focus({ preventScroll: true });   // (the button pressed is gone: the keys stay the pane's)
    notesHtml(notes);
    $('.sd-addrow').hidden = reading;
    $('.sd-title').readOnly = reading;
    $('[data-sd="view"]').textContent = reading ? '쓰기' : '읽기';
    const c = M.count(d);
    $('[data-sd="view"]').title = `글자 ${c.chars.toLocaleString('ko-KR')}자 · 각주 ${c.notes}개`;
  }
  /* a page number changes what the footnotes say, never their order: the words are set in place, the field being typed in stays */
  function reword() {
    const notes = M.notes(d);
    blocksBox.querySelectorAll('.sd-cite').forEach((x, i) => { x.textContent = x.title = notes[i].text; });
    notesHtml(notes);
  }
  /* the paragraphs changed: from and to, the places the caret leaves and goes to. still: only where it stands in the text now
     (elsewhere a touch screen's keyboard would come up) */
  function change(blocks, from, to = from, still) {
    const keep = !still || blocksBox.contains(document.activeElement);
    way.mark(d, from, to); d = { ...d, blocks }; touch(); render(keep && to);
  }
  const standing = (b) => ({ id: b.id, at: focus && focus.id === b.id ? focus.at : b.text.length });
  function typed(e, place, was, text) { way.typed(d, place, was, text, e.inputType, half, e.timeStamp); half = composing; }
  function back(again) {   // Ctrl+Z, and forward again
    const s = !reading && d && way.step(d, again);
    if (!s) return;
    d = { ...d, title: s.title, blocks: s.blocks };
    $('.sd-title').value = d.title; list(); touch(); render(s.place);
    const t = fieldOf(s.place), box = $('.sd-body');   // brought into view where it is not (a paragraph can be longer than the pane)
    if (!t) return;
    const r = t.getBoundingClientRect(), v = box.getBoundingClientRect(), y = r.top + r.height * (t.value.length ? s.place.at / t.value.length : 0);
    if (y < v.top || y > v.bottom - 32) box.scrollTop += y - (v.top + v.bottom) / 2;
  }
  const SOON = ' 지운 직후에는 되돌릴 수 있습니다.';
  // 되돌리기 beside what was just taken out (a phone has no Ctrl+Z). was: the paragraph before it, after: the one it stood
  // under (when it went whole). Written on since, only what was taken is put back, and what was written stays
  function dropped(words, was, after) {
    const { id, blocks } = d;
    toast(words, 8000, { label: '되돌리기', fn: () => {
      if (!gone && d.id === id && d.blocks === blocks && !reading) return back();
      const next = !gone && d.id === id && M.putBack(d.blocks, was, after);
      if (next) change(next, standing(was), undefined, true); else toast('되돌리지 못했습니다');
    } });
  }
  function show(next, stay) {   // (stay: the same draft, newer — the place on the page and the caret stay)
    const box = $('.sd-body'), top = box.scrollTop, at = stay && blocksBox.contains(document.activeElement) ? focus : null;
    d = next; dirty = false; since = 0; focus = at; way = M.steps();
    $('.sd-wait').hidden = true; $('.sd-main').hidden = false;
    $('.sd-title').value = d.title;
    list(); render(at); kept();
    if (!fresh) lastOne(d.id);
    if (stay) box.scrollTop = top;
  }
  const lastOne = (id) => { try { localStorage.setItem('sd-last:' + room, id); } catch (e) { /* private mode */ } };
  async function turn(id) {   // to another draft, as it is in the store now: another window may have changed it since the list was read
    let ok;
    do { ok = await settled(); if (ok) drafts = await readAll(store, room).catch(() => drafts); } while (ok && (dirty || saving));
    const next = drafts.find((x) => x.id === id);
    if (gone) return;
    if (ok && next) { fresh = false; show(next); } else list();
  }
  // at the footnote a memo is used in (메모's 쓴 곳), what is typed here saved first
  async function reveal(id, link) {
    if (id !== d.id) await turn(id);
    if (gone || d.id !== id) return;
    if (reading) { reading = false; render(); }
    closeSheet();
    const row = blocksBox.querySelector(`[data-link="${CSS.escape(link)}"]`), box = $('.sd-body');
    if (!row) return toast('글에서 지운 각주입니다.');
    const p = row.closest('.sd-b');
    box.scrollTop += p.getBoundingClientRect().top - box.getBoundingClientRect().top - 24;
    p.classList.add('sd-here'); setTimeout(() => p.classList.remove('sd-here'), 2400);
  }
  // a deleted draft is written back under a new name: its deletion goes its own way, to the server and the other devices. The
  // pane open now turns to it (another than this one, perhaps); with none open it is the one that opens next
  async function giveBack(was) {
    try {
      const { id } = await write(store, room, { ...was, id: uid(), rev: '' });
      lastOne(id); await desk.pane?.turn(id);
      sync(300, true); toast('되돌렸습니다');
    } catch (e) { toast('되돌리지 못했습니다'); }
  }
  // asked in the app's own box (yes only while the same draft is still here: a round with the server may have changed it meanwhile)
  const ask = async (...words) => { const { id } = d; return await rd.o.confirm(...words) && !gone && d.id === id; };

  /* ---------- 각주 넣기: where the citation comes from */
  let sheetFree = null;   // (the phone's back takes the sheet away before the pane)
  function openSheet(html) { closeSheet(); sheet.innerHTML = html; sheet.hidden = false; sheetFree = rd.o?.backCloses?.(closeSheet); }
  function closeSheet() { sheetFree?.(); sheetFree = null; sheet.hidden = true; sheet.innerHTML = ''; }
  async function citeSheet(id) {
    const b = blockOf(id);
    if (!b) return;
    const at = focus && focus.id === id ? focus.at : b.text.length;
    const marks = (rd.allMarks || []).filter((m) => m && !m.del && typeof m.text === 'string' && m.text.trim()).sort((x, y) => x.p - y.p || (x.rects?.[0]?.[1] || 0) - (y.rects?.[0]?.[1] || 0)).slice(0, 200);
    const here = fileCite(ctx.title, ctx.sourceLine ? ctx.sourceLine() : '');
    let cards;
    try { cards = (await Promise.race([ctx.cards(), new Promise((_, no) => setTimeout(() => no(new Error('t')), 4000))])).filter(sourced); } catch (e) { cards = null; }
    if (gone || !blockOf(id)) return;
    const page = (p) => rd.citationPage(p).where;
    const opts = [];
    const add = (label, sub, source) => { opts.push(source); return `<li><button type="button" data-pick="${opts.length - 1}"><b>${esc(label)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}</button></li>`; };
    const nowPage = rd.current ? rd.current().page : null;
    let html = `<div class="sd-sh-head"><b>각주 넣기</b><button type="button" class="ib" data-sd="sheet-x" aria-label="닫기">✕</button></div><div class="sd-sh-body">`;
    if (here) html += `<h4>지금 읽는 문헌</h4><ul>${add(here, nowPage != null ? '보고 있는 쪽 · ' + page(nowPage) : '', { cite: here, kind: 'PDF', pin: nowPage != null ? pinOf(rd, nowPage) : '', from: { type: 'file', file: ctx.fileId, page: nowPage } })}</ul>`;
    const notes = memoCitations(rd, ctx.fileId, here);
    if (notes.length) {
      html += '<h4>이 논문에 쓴 메모</h4><ul>' +
        notes.map(({label, where, source}) => add(label, where, source)).join('') + '</ul>';
    }
    if (here && marks.length) html += `<h4>이 문헌에 표시한 곳 ${marks.length}</h4><ul>${marks.map((m) => add(m.text.trim().slice(0, 90), page(m.p), { cite: here, kind: 'PDF', pin: pinOf(rd, m.p), quote: m.text, from: { type: 'mark', file: ctx.fileId, page: m.p, ref: m.id } })).join('')}</ul>`;
    if (notes.length) cards = cards?.filter((c) => !c.note || c.file !== ctx.fileId);   // (listed above)
    html += '<h4>메모에 담은 자료</h4>' + (!cards ? '<p class="sd-none">메모를 읽지 못했습니다. 잠시 후 다시 열어 주세요.</p>'
      : cards.length ? `<ul>${cards.map((c) => { const from = fromCard(c); return add(from.cite, [c.rows.length ? kindOf(c.rows[0]) : c.where, ...c.issues, brief(joinText(c.quote, c.body), 60)].filter(Boolean).join(' · '), from); }).join('')}</ul>`
        : '<p class="sd-none">메모에 담은 자료가 없습니다.</p>');
    html += `<h4>직접 쓰기</h4><form class="sd-own"><input type="text" maxlength="600" placeholder='예) 홍길동, "논문 제목", 『학술지』 제1권 제1호, 학회, 2024, 15면' aria-label="인용 직접 쓰기" autocomplete="off"><button type="submit" class="sd-btn">넣기</button></form></div>`;
    openSheet(html);
    const put = (source) => {
      const cur = blockOf(id);
      if (!cur) return closeSheet();
      if (cur.links.length >= M.LIMITS.links) { toast('한 문단에 넣을 수 있는 각주 수를 넘었습니다.'); return; }
      const next = M.addLink(cur, source, at);
      if (next === cur) return;
      closeSheet(); change(swapped(next), { id, at });
      if (source.quote) toast('각주를 넣었습니다.');
    };
    sheet.onclick = (e) => {
      const t = e.target.closest('button');
      if (!t) return;
      if (t.dataset.sd === 'sheet-x') return closeSheet();
      if (t.dataset.pick != null) put(opts[+t.dataset.pick]);
    };
    sheet.querySelector('.sd-own').onsubmit = (e) => { e.preventDefault(); const v = e.target.querySelector('input').value.trim(); if (v) put({ cite: v, kind: '' }); };
    sheet.querySelector('button')?.focus({ preventScroll: true });
  }

  /* ---------- 내보내기 */
  function outSheet() {
    const n = M.count(d).notes;
    let type = 'basic';
    try { type = localStorage.getItem('lab-draft-type:' + room) || 'basic'; } catch (e) { /* private mode */ }
    if (!PRESETS[type]) type = 'basic';
    openSheet(`<div class="sd-sh-head"><b>내보내기</b><button type="button" class="ib" data-sd="sheet-x" aria-label="닫기">✕</button></div><div class="sd-sh-body">
      <label class="sd-type"><span>서식</span><select data-sd="type">${Object.entries(PRESETS).map(([k, p]) => `<option value="${k}"${k === type ? ' selected' : ''}>${esc(p.name)} · ${esc(p.font)} ${p.body}pt</option>`).join('')}</select></label>
      <h4>이 글</h4><ul>
        <li><button type="button" data-out="hwpx" class="sd-main-out"><b>한글 파일 (.hwpx)</b><span>본문 · 쪽 아래 각주 ${n}개 · 참고문헌</span></button></li>
        <li><button type="button" data-out="txt"><b>복사</b><span>한글에 붙여 넣기 · 각주 번호와 글 끝의 각주 목록</span></button></li>
        ${n ? '<li><button type="button" data-out="ris"><b>참고문헌 RIS</b><span>EndNote · Zotero · RefWorks</span></button></li><li><button type="button" data-out="bib"><b>참고문헌 BibTeX</b><span>.bib</span></button></li>' : ''}
        <li><button type="button" data-out="docx"><b>Word 파일 (.docx)</b><span>본문 · 각주 ${n}개 · 참고문헌</span></button></li></ul>
      <h4>백업</h4><ul>
        <li><button type="button" data-out="backup"><b>모든 글 백업 파일</b><span>이 연구실의 글 ${Math.max(1, drafts.length)}편 · 암호화하지 않은 파일</span></button></li>
        <li><button type="button" data-out="restore"><b>백업 파일 가져오기</b></button></li>
        <li><button type="button" data-out="delete" class="sd-danger"><b>이 글 지우기</b></button></li></ul>
      <input type="file" accept=".json,application/json" hidden></div>`);
    const input = sheet.querySelector('input[type=file]');
    sheet.querySelector('[data-sd="type"]').onchange = (e) => { type = PRESETS[e.target.value] ? e.target.value : 'basic'; try { localStorage.setItem('lab-draft-type:' + room, type); } catch (err) { /* private mode */ } };
    sheet.onclick = async (e) => {
      const t = e.target.closest('button');
      if (!t) return;
      if (t.dataset.sd === 'sheet-x') return closeSheet();
      const what = t.dataset.out;
      try {
        if (what === 'docx' || what === 'hwpx') {
          if (M.isEmpty(d)) return toast('내보낼 글이 없습니다.');
          const kit = await (what === 'docx' ? import('./docxkit.js') : import('./hwpxkit.js'));   // (each a literal: the build stamps them)
          save(kit[what](M.toDoc(d, { type })), fileName(d, what));
          toast(what === 'docx' ? 'Word 파일을 만들었습니다.' : '한글 파일을 만들었습니다. 한글에서 열어 확인해 주세요.', 4200);
        } else if (what === 'txt') {
          if (M.isEmpty(d)) return toast('복사할 글이 없습니다.');
          toast(await copyBoth(M.toText(d, { type }), M.toHtml(d, { type })), 5200);
        } else if (what === 'ris' || what === 'bib') {
          const x = await import('./refexport.js'), recs = M.works(d);
          save(new Blob([what === 'ris' ? x.ris(recs) : x.bibtex(recs)], { type: what === 'ris' ? 'application/x-research-info-systems' : 'application/x-bibtex' }), fileName(d, what));
        } else if (what === 'backup') {
          await flush();
          let all = await readAll(store, room);
          if (dirty && !M.isEmpty(d)) all = [d, ...all.filter((x) => x.id !== d.id || x.rev !== d.rev)];   // (it could not be saved: as it stands on the screen)
          save(new Blob([M.exportFile(all.length ? all : [d], room)], { type: 'application/json' }), '내원고-' + store.localDay() + '.json');
        } else if (what === 'restore') {
          input.onchange = async () => {
            const f = input.files && input.files[0];
            input.value = '';
            if (!f) return;
            try {
              if (f.size > M.LIMITS.bytes) throw new Error('파일이 너무 큽니다.');
              await flush();
              const mine = await readAll(store, room), add = M.merge(mine, M.parseFile(await f.text(), room));
              for (const x of add) await write(store, room, x);
              drafts = await readAll(store, room); list(); closeSheet(); sync(300, true);
              toast(add.length ? `글 ${add.length}편을 가져왔습니다.` : '이미 모두 있는 글입니다.');
            } catch (err) { toast(err && err.name === 'Error' ? err.message : '가져오지 못했습니다. 저장 공간을 확인해 주세요.', 5200); }
          };
          input.click();
        } else if (what === 'delete') {
          const name = brief(d.title || d.blocks.find((b) => b.text.trim())?.text);
          if (!await ask('글 지우기', `${name ? `‘${name}’` : '이'} 글을 모든 기기에서 지웁니다. 지운 직후에만 되돌릴 수 있습니다.`, '지우기')) return;
          clearTimeout(timer); dirty = false; since = 0; if (saving) await saving;
          late();
          const was = d;
          if (!await remove(store, room, was)) { await refresh(); throw new Error('다른 곳에서 바뀐 글입니다. 다시 확인해 주세요.'); }
          drafts = drafts.filter((x) => x.id !== was.id); closeSheet();
          if (d.id === was.id) show(drafts[0] || M.create('')); else list(); sync(300, true);
          toast('글을 지웠습니다', 8000, { label: '되돌리기', fn: () => giveBack(was) });
        }
      } catch (err) { toast(err && err.name === 'Error' ? err.message : '만들지 못했습니다. 다시 시도해 주세요.', 5200); }
    };
    sheet.querySelector('button')?.focus({ preventScroll: true });
  }

  /* ---------- events */
  blocksBox.addEventListener('input', (e) => {
    const t = e.target, box = t.closest('.sd-b');
    if (!box) return;
    const b = blockOf(box.dataset.id);
    if (!b) return;
    if (t.matches('textarea')) {
      if (t.value.length >= M.LIMITS.text) toast('한 문단에는 20,000자까지 들어갑니다.', 6000);
      const at = M.oneLine(t.value.slice(0, t.selectionEnd)).length, next = M.setText(b, t.value, at);
      if (next.text !== t.value) { t.value = next.text; t.setSelectionRange(at, at); }   // (pasted line breaks and control characters)
      typed(e, { id: b.id, at }, b.text, next.text);
      swap(next); grow(t); focus = { id: b.id, at };   // (the notes keep their order and numbers: nothing else to draw)
    } else if (t.matches('.sd-pin')) {
      const id = t.closest('[data-link]').dataset.link;
      typed(e, { id: b.id, link: id, at: t.selectionEnd }, b.links.find((l) => l.id === id).pin, t.value);
      swap({ ...b, links: b.links.map((l) => (l.id === id ? { ...l, pin: t.value.replace(/\s+/g, ' ').trim().slice(0, 40) } : l)) });
      reword();
    }
    touch();
  });
  const caret = (e) => { const t = e.target; if (t.matches && t.matches('.sd-b textarea')) focus = { id: t.closest('.sd-b').dataset.id, at: t.selectionStart }; };
  blocksBox.addEventListener('keyup', caret); blocksBox.addEventListener('pointerup', caret); blocksBox.addEventListener('focusout', caret);
  function join(t) {   // Backspace at the start of a paragraph: it goes on where the one before it ends
    if (!t.matches('.sd-b textarea') || t.selectionStart || t.selectionEnd) return false;
    const b = blockOf(t.closest('.sd-b').dataset.id), a = d.blocks[d.blocks.indexOf(b) - 1], one = a && M.joined(a, b);
    if (one) change(d.blocks.filter((x) => x !== b).map((x) => (x === a ? one : x)), { id: b.id, at: 0 }, { id: a.id, at: one.text.length - b.text.length });
    return !!one;
  }
  blocksBox.addEventListener('keydown', (e) => {
    const t = e.target;
    if (!t.matches('.sd-b textarea') || e.isComposing || e.keyCode === 229) return;
    if (e.key === 'Backspace' && join(t)) e.preventDefault();
    if (e.key !== 'Enter' || e.shiftKey) return;
    e.preventDefault();   // Enter starts the next paragraph, carrying what stood after the caret
    const b = blockOf(t.closest('.sd-b').dataset.id);
    if (!b || d.blocks.length >= M.LIMITS.blocks) return;
    const at = t.selectionStart, end = t.selectionEnd, rest = b.text.slice(end);
    const first = M.setText(b, b.text.slice(0, at)), second = M.block('body', rest.replace(/^\s+/, ''));
    const cut = rest.length - second.text.length;
    second.links = b.kind === 'body' ? b.links.filter((l) => l.at > end).map((l) => ({ ...l, at: Math.max(0, l.at - end - cut) })) : [];
    first.links = first.links.filter((l) => !second.links.some((x) => x.id === l.id));
    const i = d.blocks.indexOf(b);
    change([...d.blocks.slice(0, i), first, second, ...d.blocks.slice(i + 1)], { id: b.id, at }, { id: second.id, at: 0 });
  });
  // the paragraph being written keeps its focus while ＋ 문단, a tool or a note's button is pressed: its tools would fold away on the press, move the row up
  // from under the pointer, and the click would be lost
  pane.addEventListener('mousedown', (e) => { if (e.target.closest('.sd-addrow, .sd-tools, .sd-links button')) e.preventDefault(); });
  pane.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-sd]');
    if (!t || sheet.contains(t)) return;
    const act = t.dataset.sd, box = t.closest('.sd-b');
    let b = box && blockOf(box.dataset.id);
    const sure = async (...words) => await ask(...words) && (b = blockOf(b.id));   // (as it is after the answer)
    if (act === 'close') return close();
    if (act === 'menu') return rd.o.menu();
    if (act === 'new') { if (await settled()) { fresh = false; show(M.create('')); } return; }
    if (!d) return;   // (not read yet, or they could not be)
    if (act === 'out') return outSheet();
    if (act === 'view') { reading = !reading; closeSheet(); return render(); }
    if (act === 'add-body' || act === 'add-heading') {
      if (d.blocks.length >= M.LIMITS.blocks) return toast('문단이 너무 많습니다.');
      const nb = M.block(act === 'add-heading' ? 'heading' : 'body'), last = d.blocks[d.blocks.length - 1];
      return change([...d.blocks, nb], focus && blockOf(focus.id) ? focus : standing(last), { id: nb.id, at: 0 });
    }
    if (!b) return;
    const i = d.blocks.indexOf(b);
    if (act === 'cite') return citeSheet(b.id);
    if (act === 'unlink') {
      const id = t.closest('[data-link]').dataset.link, note = brief(M.notes(d).find((n) => n.id === id)?.text, 40);
      if (!await sure('각주 지우기', `‘${note}’ 각주를 지웁니다.${SOON}`, '지우기')) return;
      change(swapped(M.dropLink(b, id)), standing(b), undefined, true);
      return dropped('각주를 지웠습니다', b);
    }
    if (act === 'go') {
      const l = b.links.find((x) => x.id === t.closest('[data-link]').dataset.link);
      if (l && l.from.file === ctx.fileId && rd.goTo) rd.goTo(l.from.page);
      else if (l && ctx.openFile) { await flush(); ctx.openFile(l.from.file, l.from.page); }
      else toast('지금 열린 문헌의 자리가 아닙니다.');
      return;
    }
    if (act === 'kind') {
      if (b.kind === 'body' && b.links.length && !await sure('소제목으로', `소제목에는 각주를 둘 수 없어 이 문단의 각주 ${b.links.length}개를 지웁니다.${SOON}`, '지우고 바꾸기')) return;
      const n = b.links.length;
      change(swapped({ ...b, kind: b.kind === 'heading' ? 'body' : 'heading', links: [] }), { id: b.id, at: b.text.length });
      return n ? dropped(`각주 ${n}개를 지웠습니다`, b) : null;
    }
    if (act === 'up' || act === 'down') {
      const j = i + (act === 'up' ? -1 : 1);
      if (j < 0 || j >= d.blocks.length) return;
      const next = d.blocks.slice(); next.splice(i, 1); next.splice(j, 0, b);
      return change(next, standing(b), undefined, true);
    }
    if (act === 'drop') {
      const what = b.kind === 'heading' ? '소제목' : '문단', full = b.text.trim() || b.links.length, name = brief(b.text);
      if (full && !await sure(what + ' 지우기', `${name ? `‘${name}’` : '이'} ${what}${b.links.length ? `과 각주 ${b.links.length}개를` : '을'} 지웁니다.${SOON}`, '지우기')) return;
      const at = d.blocks.indexOf(b), next = d.blocks.filter((x) => x !== b);
      if (!next.length) next.push(M.block('body'));
      change(next, standing(b), standing(next[Math.max(0, at - 1)]), true);
      return full ? dropped(what + '을 지웠습니다', b, next[at - 1]?.id ?? null) : null;
    }
  });
  $('.sd-title').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); $('.sd-b textarea')?.focus(); } });
  $('.sd-title').addEventListener('input', (e) => {
    const v = e.target.value;
    typed(e, { id: '', at: e.target.selectionEnd ?? v.length }, d.title, v);
    d = { ...d, title: v.replace(/\s+/g, ' ').slice(0, M.LIMITS.title) }; list(); touch();
  });
  pick.addEventListener('change', () => turn(pick.value));
  pane.addEventListener('keydown', (e) => {
    e.stopPropagation();   // the reader's keys (space, arrows, letters) must not act while one writes
    if (e.key === 'Escape' && !e.isComposing) { if (!sheet.hidden) closeSheet(); else close(); }
    const k = (e.ctrlKey || e.metaKey) && !e.altKey && !e.isComposing && !sheet.contains(e.target) && ({ ㅋ: 'z', ㅛ: 'y' }[e.key] || e.key.toLowerCase());   // (an iPad's or a Mac's keyboard set to Korean names the letter so)
    if (k === 'z' || k === 'y') { e.preventDefault(); back(k === 'y' || e.shiftKey); }
  });
  // (the same asked for otherwise — the menu of the right button, a gesture; and Backspace from a keyboard on the screen, which names no key.
  // The sheet's own field keeps the browser's undo, which must not go on from there into the text)
  pane.addEventListener('beforeinput', (e) => {
    if (/^history/.test(e.inputType) && !sheet.contains(e.target)) { e.preventDefault(); if (!composing && !sheet.contains(document.activeElement)) back(e.inputType === 'historyRedo'); }
    else if (e.inputType === 'deleteContentBackward' && join(e.target)) e.preventDefault();
  });
  for (const type of ['keyup', 'keypress', 'wheel', 'pointerdown', 'touchstart', 'paste', 'copy', 'cut']) pane.addEventListener(type, (e) => e.stopPropagation(), { passive: true });
  for (const type of ['compositionstart', 'compositionend']) pane.addEventListener(type, () => { composing = type === 'compositionstart'; half = false; });
  const hidden = async () => { if (document.visibilityState !== 'hidden') return refresh(); if (dirty || saving) { await leave(); sync(1, true); } };
  document.addEventListener('visibilitychange', hidden);
  addEventListener('pagehide', leave);

  function close() {
    if (gone) return;
    gone = true; desk.pane = null; closeSheet();
    (desk.leaving = Promise.resolve(leave())).then(() => sync(1, true));
    document.removeEventListener('visibilitychange', hidden);
    removeEventListener('pagehide', leave); fit.disconnect();
    if (rd.endCompare === close) rd.endCompare = null;
    rd.root.classList.remove('rd-paired');
    pane.remove();
    if (!rd.dead) { rd.refreshFit?.(); rd.scrimFit?.(); }
    ctx.onClose && ctx.onClose();
  }
  rd.endCompare = close;

  try {
    drafts = await Promise.race([recover(store, room).then(() => readAll(store, room)), new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 8000))]);
  } catch (e) {
    $('.sd-wait').textContent = '저장된 글을 읽지 못했습니다. 창을 닫고 다시 열어 주세요.';
    $('.sd-wait').classList.add('sd-bad');
    return { close, pane };
  }
  if (gone) return null;
  let last = '';
  try { last = localStorage.getItem('sd-last:' + room) || ''; } catch (e) { /* private mode */ }
  const mine = drafts.find((x) => x.id === last);
  fresh = !drafts.length || (!mine && await arriving(store, room).catch(() => false));
  if (gone) return null;
  if (d) { fresh = false; list(); } else show(mine || drafts[0] || M.create(''));   // (새 글 was pressed meanwhile, and perhaps written in)
  opened = d;
  // what the sync asks of this pane, and tells it (drafts.js)
  desk.pane = {
    hold: (id) => id === d.id && (dirty || !!saving || composing),
    turn,
    // (was: the rev copied. Another window's words are not those shown here: they stay in their copy)
    took: async (id, copy, was) => { if (copy && id === d.id && d.rev === was) { apart(copy); if (!dirty) kept(); } await refresh(); },
    done: async (base, failed) => {
      agreed = base;
      if (fresh) await refresh(true);
      if (failed.get(d.id) === 413) say('동기화 용량 초과 · 백업 필요', true); else if (!dirty && !saving) kept();
    },
  };
  sync(1);
  return { close, pane, flush, reveal, get draft() { return d; } };
}
