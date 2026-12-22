/* 내 원고 창 — the writing pane beside the reader ("나란히"). It takes the place the comparison pane takes (aside.rd.rd-compare,
   rd-paired on the reader, rd.endCompare to close) so the reader needs no change, and keeps what is written on this device:
   one record per draft in the app's own kv store under a versioned, room-scoped key (draftmodel.keyOf). A draft is saved a
   moment after each change and when the page is hidden; a record another tab changed meanwhile is never overwritten.
   Paragraphs are plain <textarea>s — the browser's own editing, so composing Korean, undo and selection behave as everywhere. */
import * as M from './draftmodel.js';
import { PRESETS } from './docmodel.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const LOCAL_NOTICE = '이 브라우저에만 저장되며 로그아웃하면 삭제됩니다. 백업 파일을 내보내 두세요.';
const SAVE_MS = 700;

/* ---------- the store: read all drafts of a room, write one with a revision check (as 근거함 does) */
export async function readAll(store, room) {
  const p = M.prefix(room), out = [];
  for (const [k, v] of await store.entries('kv')) {
    if (typeof k !== 'string' || !k.startsWith(p)) continue;
    const d = M.check(v);
    if (d) out.push(d);   // a record of another shape is left where it is, untouched
  }
  return out.sort((a, b) => (b.at || 0) - (a.at || 0));
}
export async function write(store, room, draft, now = Date.now()) {
  const key = M.keyOf(room, draft.id), cur = await store.get('kv', key);
  if (cur && (cur.rev || '') !== (draft.rev || '')) { const e = new Error('다른 창에서 바뀐 글입니다. 이 창의 글은 백업 파일로 내보낸 뒤 다시 열어 주세요.'); e.conflict = true; throw e; }
  const next = { ...draft, rev: (globalThis.crypto && crypto.randomUUID ? crypto.randomUUID() : String(now) + Math.random()), at: now };
  await store.put('kv', key, next);
  return next;
}
export const remove = (store, room, id) => store.del('kv', M.keyOf(room, id));

/* the citation line of the open paper, in the words the app already shows for it: the journal in 『 』 where its issue tells it
   from other words, and the shelf's '(권호 확인 필요)' where the issue belongs, not after the year */
export function fileCite(title, line) {
  const t = String(title || '').trim(), i = t.indexOf('_');
  const head = i > 0 && i < 40 ? `${t.slice(0, i).trim()}, "${t.slice(i + 1).trim()}"` : t;
  const known = String(line || ''), full = known.replace(' (권호 확인 필요)', ''), [journal, ...rest] = full.split(' · ').map((x) => x.trim());
  const j = full !== known ? `『${journal}』 (권호 확인 필요)` : journal.replace(/^(.+?) ((?:제\d|통권|Vol\.).*)$/, '『$1』 $2');
  return [head, j, ...rest].filter(Boolean).join(', ');
}

// The preview belongs to the picker. Only bibliographic data and a location may enter the draft.
export function memoCitations(rd, file, cite) {
  if (!rd.memoReady || !file || !cite || !Number.isInteger(rd.N)) return [];
  return (rd.memos || []).filter(m => m && Number.isInteger(m.p) && m.p >= 0 &&
      Number.isInteger(m.end) && m.end >= m.p && m.end < rd.N && typeof m.body === 'string' && m.body.trim())
    .sort((a,b) => a.p-b.p || a.y-b.y).map(m => ({
      label: m.body.trim().slice(0,100),
      source: { cite, kind: 'PDF', pin: rd.citationPage(m.p, m.end).where, from: { type: 'file', file, page: m.p } }
    }));
}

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

/* ---------- the pane. ctx: { rd, room, store, toast, live(), title, sourceLine(), fileId } → { close() } */
export async function open(ctx) {
  const { rd, room, store } = ctx;
  const toast = ctx.toast || (() => {});
  const live = ctx.live || (() => true);
  if (!rd || rd.dead || !room || !live()) return null;
  if (rd.host.querySelector('.sd')) return null;
  rd.endCompare?.(); rd.hideNote?.(true); rd.setPanel?.(false);

  const pane = document.createElement('aside');
  pane.className = 'rd rd-compare sd';
  pane.setAttribute('aria-label', '내 원고');
  pane.innerHTML = `<header class="rd-top sd-head"><b>내 원고</b>
      <select class="sd-pick" aria-label="글 고르기"></select>
      <button type="button" class="sd-btn" data-sd="new">새 글</button>
      <button type="button" class="ib sd-x" data-sd="close" aria-label="원고 창 닫기">✕</button></header>
    <div class="sd-body" tabindex="-1">
      <p class="sd-local">${esc(LOCAL_NOTICE)}</p>
      <p class="sd-wait" role="status">여는 중…</p>
      <div class="sd-main" hidden>
        <input class="sd-title" type="text" maxlength="${M.LIMITS.title}" placeholder="글의 제목" aria-label="글의 제목" autocomplete="off">
        <div class="sd-blocks"></div>
        <div class="sd-addrow"><button type="button" class="sd-btn" data-sd="add-body">＋ 문단</button><button type="button" class="sd-btn" data-sd="add-heading">＋ 소제목</button></div>
        <section class="sd-notes" aria-label="각주"><h3>각주</h3><ol></ol></section>
      </div>
    </div>
    <div class="sd-sheet" hidden></div>
    <footer class="sd-foot"><span class="sd-state" role="status" aria-live="polite"></span>
      <button type="button" class="sd-btn" data-sd="view">읽기</button>
      <button type="button" class="sd-btn" data-sd="out">내보내기</button></footer>`;
  const $ = (q) => pane.querySelector(q);
  const blocksBox = $('.sd-blocks'), state = $('.sd-state'), sheet = $('.sd-sheet'), pick = $('.sd-pick');
  rd.root.classList.add('rd-paired');
  rd.host.append(pane);
  rd.refreshFit?.();

  let drafts = [], d = null, timer = 0, dirty = false, saving = null, stuck = false, gone = false, reading = false;
  let focus = null;   // { id, at }: where the caret last stood, for a footnote added from the sheet

  const say = (t, bad = false) => { state.textContent = t; state.classList.toggle('sd-bad', bad); };
  const blockOf = (id) => d.blocks.find((b) => b.id === id);
  const swap = (b) => { d = { ...d, blocks: d.blocks.map((x) => (x.id === b.id ? b : x)) }; };
  function touch() {
    if (stuck) return;
    dirty = true; say('저장 전');
    clearTimeout(timer); timer = setTimeout(flush, SAVE_MS);
  }
  async function flush() {
    clearTimeout(timer);
    if (!d || !dirty || stuck) return saving;
    if (saving) { await saving; if (!dirty) return; }
    dirty = false;
    const sent = d;
    saving = (async () => {
      try {
        if (M.isEmpty(sent) && !sent.rev) return;   // nothing written yet: nothing kept
        const kept = await write(store, room, sent);
        if (d && d.id === kept.id) d = { ...d, rev: kept.rev, at: kept.at };
        const i = drafts.findIndex((x) => x.id === kept.id);
        if (i >= 0) drafts[i] = { ...sent, rev: kept.rev, at: kept.at }; else { drafts.unshift({ ...sent, rev: kept.rev, at: kept.at }); list(); }
        if (!dirty) say('이 기기에 저장됨');
      } catch (e) {
        if (e.conflict) { stuck = true; say(e.message, true); }
        else { dirty = true; say('저장하지 못했습니다. 저장 공간을 확인해 주세요.', true); clearTimeout(timer); timer = setTimeout(flush, 5000); }
      } finally { saving = null; }
    })();
    return saving;
  }

  function list() {
    const names = drafts.some((x) => x.id === d.id) ? drafts : [d, ...drafts];
    pick.innerHTML = names.map((x) => `<option value="${esc(x.id)}"${x.id === d.id ? ' selected' : ''}>${esc(x.id === d.id ? (d.title || '제목 없는 글') : (x.title || '제목 없는 글'))}</option>`).join('');
    pick.hidden = names.length < 2;
  }
  const grow = (t) => { t.style.height = 'auto'; t.style.height = Math.ceil(t.scrollHeight / 32) * 32 + 'px'; };   // (whole ruled lines: 32px each, labnext.css)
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
  function render(keep) {
    const notes = M.notes(d);
    if (reading) {
      blocksBox.innerHTML = d.blocks.filter((b) => b.text.trim() || b.links.length).map((b) => `<${b.kind === 'heading' ? 'h4' : 'p'} class="sd-r">${M.pieces(b, notes).map((p) => (typeof p === 'string' ? esc(p) : `<sup>${p.n})</sup>`)).join('')}</${b.kind === 'heading' ? 'h4' : 'p'}>`).join('') || '<p class="sd-none">아직 쓴 글이 없습니다.</p>';
    } else {
      blocksBox.innerHTML = d.blocks.map((b, i) => blockHtml(b, notes, i)).join('');
      blocksBox.querySelectorAll('textarea').forEach(grow);
      if (keep) { const t = blocksBox.querySelector(`[data-id="${CSS.escape(keep.id)}"] textarea`); if (t) { t.focus({ preventScroll: true }); try { t.setSelectionRange(keep.at, keep.at); } catch (e) { /* not focusable yet */ } } }
    }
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
  function show(next) {
    d = next; stuck = false; dirty = false; focus = null;
    $('.sd-wait').hidden = true; $('.sd-main').hidden = false;
    $('.sd-title').value = d.title;
    list(); render(); say(d.rev ? '이 기기에 저장됨' : '');
  }

  /* ---------- 각주 넣기: where the citation comes from */
  function closeSheet() { sheet.hidden = true; sheet.innerHTML = ''; }
  async function citeSheet(id) {
    const b = blockOf(id);
    if (!b) return;
    const at = focus && focus.id === id ? focus.at : b.text.length;
    const marks = (rd.allMarks || []).filter((m) => m && !m.del && typeof m.text === 'string' && m.text.trim()).sort((x, y) => x.p - y.p || (x.rects?.[0]?.[1] || 0) - (y.rects?.[0]?.[1] || 0)).slice(0, 200);
    const here = fileCite(ctx.title, ctx.sourceLine ? ctx.sourceLine() : '');
    let rows = [];
    try { rows = await Promise.race([store.evidenceRows(room), new Promise((_, no) => setTimeout(() => no(new Error('t')), 4000))]); } catch (e) { rows = null; }
    if (gone || !blockOf(id)) return;
    const page = (p) => (rd.citationPage ? rd.citationPage(p).where : 'PDF ' + (p + 1) + '쪽');
    const opts = [];
    const add = (label, sub, source) => { opts.push(source); return `<li><button type="button" data-pick="${opts.length - 1}"><b>${esc(label)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}</button></li>`; };
    const nowPage = Number.isInteger(rd.page) ? rd.page : null;
    let html = `<div class="sd-sh-head"><b>각주 넣기</b><button type="button" class="ib" data-sd="sheet-x" aria-label="닫기">✕</button></div><div class="sd-sh-body">`;
    if (here) html += `<h4>지금 읽는 문헌</h4><ul>${add(here, nowPage != null ? '보고 있는 쪽 · ' + page(nowPage) : '', { cite: here, kind: 'PDF', pin: nowPage != null ? page(nowPage) : '', from: { type: 'file', file: ctx.fileId, page: nowPage } })}</ul>`;
    const notes = memoCitations(rd, ctx.fileId, here);
    if (notes.length) {
      html += '<h4>이 논문에 쓴 메모</h4><p class="sd-none">메모를 고르면 출처와 쪽수만 각주에 들어갑니다.</p><ul>' +
        notes.map(({label, source}) => add(label, source.pin, source)).join('') + '</ul>';
    }
    if (here && marks.length) html += `<h4>이 문헌에 표시한 곳 ${marks.length}</h4><ul>${marks.map((m) => add(m.text.trim().slice(0, 90), page(m.p), { cite: here, kind: 'PDF', pin: page(m.p), quote: m.text, from: { type: 'mark', file: ctx.fileId, page: m.p, ref: m.id } })).join('')}</ul>`;
    html += '<h4>근거함</h4>' + (rows === null ? '<p class="sd-none">근거함을 읽지 못했습니다. 잠시 후 다시 열어 주세요.</p>'
      : rows.length ? `<ul>${rows.slice(0, 300).map((r) => add(r.cite, [r.kind, r.issue].filter(Boolean).join(' · '), { cite: r.cite, kind: r.kind, from: { type: 'evidence', file: r.file || '', page: r.file ? r.page : null, ref: r.identity } })).join('')}</ul>`
        : '<p class="sd-none">근거함에 담은 자료가 없습니다.</p>');
    html += `<h4>직접 쓰기</h4><form class="sd-own"><input type="text" maxlength="600" placeholder='예) 홍길동, "논문 제목", 『학술지』 제1권 제1호, 학회, 2024, 15면' aria-label="인용 직접 쓰기" autocomplete="off"><button type="submit" class="sd-btn">넣기</button></form></div>`;
    sheet.innerHTML = html; sheet.hidden = false;
    const put = (source) => {
      const cur = blockOf(id);
      if (!cur) return closeSheet();
      if (cur.links.length >= M.LIMITS.links) { toast('한 문단에 넣을 수 있는 각주 수를 넘었습니다.'); return; }
      const next = M.addLink(cur, source, at);
      if (next === cur) return;
      swap(next); closeSheet(); touch(); render({ id, at });
      if (source.quote) toast('각주를 넣었습니다. 표시한 문장은 따로 붙여 넣지 않았습니다.');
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
    closeSheet();
    const n = M.count(d).notes;
    let type = 'basic';
    try { type = localStorage.getItem('lab-draft-type:' + room) || 'basic'; } catch (e) { /* private mode */ }
    if (!PRESETS[type]) type = 'basic';
    sheet.innerHTML = `<div class="sd-sh-head"><b>내보내기</b><button type="button" class="ib" data-sd="sheet-x" aria-label="닫기">✕</button></div><div class="sd-sh-body">
      <label class="sd-type"><span>서식</span><select data-sd="type">${Object.entries(PRESETS).map(([k, p]) => `<option value="${k}"${k === type ? ' selected' : ''}>${esc(p.name)} · ${esc(p.font)} ${p.body}pt</option>`).join('')}</select></label>
      <h4>이 글</h4><ul>
        <li><button type="button" data-out="hwpx" class="sd-main-out"><b>한글 파일 (.hwpx)</b><span>본문 · 쪽 아래 각주 ${n}개 · 참고문헌</span></button></li>
        <li><button type="button" data-out="txt"><b>복사</b><span>한글에 붙여 넣기 · 각주 번호와 글 끝의 각주 목록</span></button></li>
        ${n ? '<li><button type="button" data-out="ris"><b>참고문헌 RIS</b><span>EndNote · Zotero · RefWorks</span></button></li><li><button type="button" data-out="bib"><b>참고문헌 BibTeX</b><span>.bib</span></button></li>' : ''}
        <li><button type="button" data-out="docx"><b>Word 파일 (.docx)</b><span>본문 · 각주 ${n}개 · 참고문헌</span></button></li></ul>
      <h4>백업</h4><ul>
        <li><button type="button" data-out="backup"><b>모든 글 백업 파일</b><span>이 연구실의 글 ${Math.max(1, drafts.length)}편 · 암호화하지 않은 파일</span></button></li>
        <li><button type="button" data-out="restore"><b>백업 파일 가져오기</b></button></li>
        <li><button type="button" data-out="delete" class="sd-danger"><b>이 글 지우기</b><span>되돌릴 수 없습니다</span></button></li></ul>
      <input type="file" accept=".json,application/json" hidden></div>`;
    sheet.hidden = false;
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
          try { localStorage.setItem('lab-did-export:' + room, '1'); } catch (err) { /* private mode */ }
        } else if (what === 'txt') {
          if (M.isEmpty(d)) return toast('복사할 글이 없습니다.');
          toast(await copyBoth(M.toText(d, { type }), M.toHtml(d, { type })), 5200);
        } else if (what === 'ris' || what === 'bib') {
          const x = await import('./refexport.js'), recs = M.works(d);
          save(new Blob([what === 'ris' ? x.ris(recs) : x.bibtex(recs)], { type: what === 'ris' ? 'application/x-research-info-systems' : 'application/x-bibtex' }), fileName(d, what));
          try { localStorage.setItem('lab-did-export:' + room, '1'); } catch (err) { /* private mode */ }
        } else if (what === 'backup') {
          await flush();
          const all = await readAll(store, room);
          save(new Blob([M.exportFile(all.length ? all : [d], room)], { type: 'application/json' }), '내원고-' + new Date().toISOString().slice(0, 10) + '.json');
        } else if (what === 'restore') {
          input.onchange = async () => {
            const f = input.files && input.files[0];
            input.value = '';
            if (!f) return;
            try {
              if (f.size > M.LIMITS.bytes) throw new Error('파일이 너무 큽니다.');
              await flush();
              const mine = await readAll(store, room), add = M.merge(mine, M.parseFile(await f.text(), room));
              if (mine.length + add.length > M.LIMITS.drafts) throw new Error('글이 너무 많습니다. 쓰지 않는 글을 지운 뒤 다시 가져와 주세요.');
              for (const x of add) await write(store, room, x);
              drafts = await readAll(store, room); list(); closeSheet();
              toast(add.length ? `글 ${add.length}편을 가져왔습니다.` : '이미 모두 있는 글입니다.');
            } catch (err) { toast(err && err.name === 'Error' ? err.message : '가져오지 못했습니다. 저장 공간을 확인해 주세요.', 5200); }
          };
          input.click();
        } else if (what === 'delete') {
          if (!confirm('이 글을 지울까요? 되돌릴 수 없습니다.')) return;
          clearTimeout(timer); dirty = false; if (saving) await saving;
          await remove(store, room, d.id);
          drafts = drafts.filter((x) => x.id !== d.id); closeSheet();
          show(drafts[0] || M.create(''));
        }
      } catch (err) { toast(err && err.name === 'Error' ? err.message : '만들지 못했습니다. 다시 시도해 주세요.', 5200); }
    };
    sheet.querySelector('button')?.focus({ preventScroll: true });
  }

  /* ---------- events */
  blocksBox.addEventListener('input', (e) => {
    const t = e.target, box = t.closest('.sd-b');
    if (!box || stuck) return;
    const b = blockOf(box.dataset.id);
    if (!b) return;
    if (t.matches('textarea')) {
      const at = M.oneLine(t.value.slice(0, t.selectionEnd)).length, next = M.setText(b, t.value, at);
      if (next.text !== t.value) { t.value = next.text; t.setSelectionRange(at, at); }   // (pasted line breaks and control characters)
      swap(next); grow(t); focus = { id: b.id, at };   // (the notes keep their order and numbers: nothing else to draw)
    } else if (t.matches('.sd-pin')) {
      const id = t.closest('[data-link]').dataset.link;
      swap({ ...b, links: b.links.map((l) => (l.id === id ? { ...l, pin: t.value.replace(/\s+/g, ' ').trim().slice(0, 40) } : l)) });
      reword();
    }
    touch();
  });
  const caret = (e) => { const t = e.target; if (t.matches && t.matches('.sd-b textarea')) focus = { id: t.closest('.sd-b').dataset.id, at: t.selectionStart }; };
  blocksBox.addEventListener('keyup', caret); blocksBox.addEventListener('pointerup', caret); blocksBox.addEventListener('focusout', caret);
  blocksBox.addEventListener('keydown', (e) => {
    const t = e.target;
    if (!t.matches('.sd-b textarea') || e.key !== 'Enter' || e.isComposing || e.keyCode === 229 || e.shiftKey) return;
    e.preventDefault();   // Enter starts the next paragraph, carrying what stood after the caret
    const b = blockOf(t.closest('.sd-b').dataset.id);
    if (!b || stuck || d.blocks.length >= M.LIMITS.blocks) return;
    const at = t.selectionStart, end = t.selectionEnd, rest = b.text.slice(end);
    const first = M.setText(b, b.text.slice(0, at)), second = M.block('body', rest.replace(/^\s+/, ''));
    const cut = rest.length - second.text.length;
    second.links = b.kind === 'body' ? b.links.filter((l) => l.at > end).map((l) => ({ ...l, at: Math.max(0, l.at - end - cut) })) : [];
    first.links = first.links.filter((l) => !second.links.some((x) => x.id === l.id));
    const i = d.blocks.indexOf(b);
    d = { ...d, blocks: [...d.blocks.slice(0, i), first, second, ...d.blocks.slice(i + 1)] };
    touch(); render({ id: second.id, at: 0 });
  });
  // the paragraph being written keeps its focus while ＋ 문단 is pressed: its tools would fold away on the press, move the row up
  // from under the pointer, and the click would be lost
  pane.addEventListener('mousedown', (e) => { if (e.target.closest('.sd-addrow')) e.preventDefault(); });
  pane.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-sd]');
    if (!t || sheet.contains(t)) return;
    const act = t.dataset.sd, box = t.closest('.sd-b'), b = box && blockOf(box.dataset.id);
    if (act === 'close') return close();
    if (act === 'out') return outSheet();
    if (act === 'view') { reading = !reading; closeSheet(); return render(); }
    if (act === 'new') { await flush(); return show(M.create('')); }
    if (stuck) return;
    if (act === 'add-body' || act === 'add-heading') {
      if (d.blocks.length >= M.LIMITS.blocks) return toast('문단이 너무 많습니다.');
      const nb = M.block(act === 'add-heading' ? 'heading' : 'body');
      d = { ...d, blocks: [...d.blocks, nb] }; touch(); return render({ id: nb.id, at: 0 });
    }
    if (!b) return;
    const i = d.blocks.indexOf(b);
    if (act === 'cite') return citeSheet(b.id);
    if (act === 'unlink') { swap(M.dropLink(b, t.closest('[data-link]').dataset.link)); touch(); return render(); }
    if (act === 'go') {
      const l = b.links.find((x) => x.id === t.closest('[data-link]').dataset.link);
      if (l && l.from.file === ctx.fileId && rd.goTo) rd.goTo(l.from.page);
      else if (l && ctx.openFile) { await flush(); ctx.openFile(l.from.file, l.from.page); }
      else toast('지금 열린 문헌의 자리가 아닙니다.');
      return;
    }
    if (act === 'kind') {
      if (b.kind === 'body' && b.links.length && !confirm('소제목에는 각주를 둘 수 없습니다. 이 문단의 각주를 지우고 바꿀까요?')) return;
      swap({ ...b, kind: b.kind === 'heading' ? 'body' : 'heading', links: [] }); touch(); return render({ id: b.id, at: b.text.length });
    }
    if (act === 'up' || act === 'down') {
      const j = i + (act === 'up' ? -1 : 1);
      if (j < 0 || j >= d.blocks.length) return;
      const next = d.blocks.slice(); next.splice(i, 1); next.splice(j, 0, b);
      d = { ...d, blocks: next }; touch(); return render();
    }
    if (act === 'drop') {
      if ((b.text.trim() || b.links.length) && !confirm('이 ' + (b.kind === 'heading' ? '소제목' : '문단') + '을 지울까요?')) return;
      const next = d.blocks.filter((x) => x !== b);
      d = { ...d, blocks: next.length ? next : [M.block('body')] }; touch(); return render();
    }
  });
  $('.sd-title').addEventListener('input', (e) => { if (stuck) return; d = { ...d, title: e.target.value.replace(/\s+/g, ' ').slice(0, M.LIMITS.title) }; list(); touch(); });
  pick.addEventListener('change', async () => {
    await flush();
    const next = drafts.find((x) => x.id === pick.value);
    if (next) show(next);
  });
  pane.addEventListener('keydown', (e) => {
    e.stopPropagation();   // the reader's keys (space, arrows, letters) must not act while one writes
    if (e.key === 'Escape' && !e.isComposing) { if (!sheet.hidden) closeSheet(); else close(); }
  });
  for (const type of ['keyup', 'keypress', 'wheel', 'pointerdown', 'touchstart', 'paste', 'copy', 'cut']) pane.addEventListener(type, (e) => e.stopPropagation(), { passive: true });
  const hidden = () => { if (document.visibilityState === 'hidden') flush(); };
  document.addEventListener('visibilitychange', hidden);
  addEventListener('pagehide', flush);

  function close() {
    if (gone) return;
    gone = true;
    flush();
    document.removeEventListener('visibilitychange', hidden);
    removeEventListener('pagehide', flush);
    if (rd.endCompare === close) rd.endCompare = null;
    rd.root.classList.remove('rd-paired');
    pane.remove();
    if (!rd.dead) { rd.refreshFit?.(); rd.scrimFit?.(); }
    ctx.onClose && ctx.onClose();
  }
  rd.endCompare = close;

  try {
    drafts = await Promise.race([readAll(store, room), new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 8000))]);
  } catch (e) {
    $('.sd-wait').textContent = '저장된 글을 읽지 못했습니다. 창을 닫고 다시 열어 주세요.';
    $('.sd-wait').classList.add('sd-bad');
    return { close, pane };
  }
  if (gone) return null;
  let last = '';
  try { last = localStorage.getItem('sd-last:' + room) || ''; } catch (e) { /* private mode */ }
  show(drafts.find((x) => x.id === last) || drafts[0] || M.create(''));
  pick.addEventListener('change', () => { try { localStorage.setItem('sd-last:' + room, pick.value); } catch (e) { /* */ } });
  return { close, pane, flush, get draft() { return d; } };
}
