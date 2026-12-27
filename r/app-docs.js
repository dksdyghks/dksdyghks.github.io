// 책장 (app.js's part): 문서 — every 한글 file, whether written here or put in, those with words not saved yet (S.written), and the
// old 원고, the last written first. A file is on the shelf as well, in its folder: this is a second door to it
import * as store from './store.js';
import { $, esc, S, I, ROOM, folderById, freshOf, liveFiles, loadWritten } from './app.js';
import { hasDrafts, paint, patchList, renderBg } from './app-draw.js';
import { boxFor, headFor, lineFor } from './app-head.js';
import { onTools } from './app-list.js';
import { openFile } from './app-reading.js';
import { hasWords, wordsOf } from './app-search.js';
import { fileRow, hdIcon, told } from './app-shelf.js';
import { textOf } from './app-tables.js';
import { ago, backCloses, confirmBox, date, isDoc, menu, rid, titleText } from './app-ui.js';

let words = '', free = null, old = [];   // words: what is looked for; old: the 원고
const texts = new Map();   // (a file → its words, once something is looked for)

const lastOf = (f) => S.written.get(f.id)?.at || f.added;
function docs() {
  const files = [...liveFiles().filter(isDoc), ...(S.indexKnown ? [...S.written.keys()].map(freshOf).filter(Boolean) : [])];
  return [...files.map((f) => ({ f, at: lastOf(f), name: titleText(f) })), ...old.map((d) => ({ d, at: d.at, name: d.title || '제목 없는 글' }))].sort((a, b) => b.at - a.at);
}
function subOf({ f, d, at }) {
  if (d) return `원고 · ${date(at)}`;
  const kept = S.written.get(f.id), pages = kept?.pages || f.pages, folder = folderById(f.folder);
  return `${kept ? '<span class="dc-new">저장 전</span> · ' : ''}${ago(at)}${f.fresh ? ' · 이 기기에만 있음' : (pages ? ` · ${pages}쪽` : '') + (folder && !kept ? ` · ${esc(folder.name)}` : '')}`;
}
const oldRow = (x) => `<div class="row file" data-old="${esc(x.d.id)}"><span class="thumb th-doc"></span><span class="meta" role="button" tabindex="0"><b>${esc(x.name)}</b><span class="sub"><span class="sub-cut">${subOf(x)}</span></span></span></div>`;
function renderDocs(c) {
  if (hasDrafts()) import('./drafts.js').then((m) => m.readAll(store, ROOM)).then((l) => { const was = JSON.stringify(old); old = l; if (JSON.stringify(l) !== was) renderBg(); }, () => {}); else old = [];
  const all = docs(), keys = wordsOf(words), shown = words ? all.filter((x) => hasWords(x.name + '|' + ((x.f && texts.get(x.f.id)) || ''), keys)) : all;
  const lost = S.written.lost ? '저장 전 문서를 불러오지 못했습니다' : '';
  if (lost) loadWritten().then(() => { if (!S.written.lost) renderBg(); });
  lineFor(all.length ? told((words ? `${shown.length}개` : `전체 ${all.length}개`) + (lost && ' · ' + lost)) : '');
  if (!shown.length) { paint(c, words ? '<p class="none">검색 결과가 없습니다</p>' : `<div class="empty-big">${I.doc}<p>${lost || '아직 문서가 없습니다'}</p><p class="sub"><button class="link" data-t="newdoc">새 문서</button> · <button class="link" data-t="upload">파일 올리기</button> · <button class="link" data-t="newdraft">새 원고</button></p></div>`); return; }
  if (!c.querySelector(':scope > .dc-list')) { c.innerHTML = '<div class="list dc-list"></div>'; c._html = null; }
  patchList(c.firstElementChild, shown, (x) => (x.f || x.d).id, (x) => (x.d ? oldRow(x) : fileRow(x.f, '', false, `<span class="sub-cut">${subOf(x)}</span>`)));
}
function docsHead() {
  boxFor({ id: 'docs', hint: '문서 검색', words, wait: 80, typing: seek, ask: seek, clear: () => seek(''), undo: () => seek('') });
  headFor({ press: onTools, left: '<b>문서</b>', name: '<b class="hd-self">문서</b>', acts: hdIcon('add', I.plus, '새 문서 · 올리기'), line: null });
}
async function seek(q) {
  if (q === words) return;
  words = q; if (free) free(); free = q ? backCloses(() => seek('')) : null; renderBg();
  const left = q ? docs().filter((x) => x.f && !x.f.fresh && !texts.has(x.f.id)) : [];
  if (left.length) { await Promise.all(left.map(({ f }) => textOf(f).then((t) => texts.set(f.id, (t?.pages || []).join('\n')), () => {}))); renderBg(); }
}
// a new one, open to be written in: nothing of it is on the shelf before its first 저장, nor on this device before its first word
async function newDoc() {
  const id = 'new-' + rid(10);
  S.written.set(id, { folder: S.view.kind === 'home' && !S.q ? S.view.folder : null, at: Date.now() }); await openFile(id);
  if (!S.hwp && S.written.get(id) && !S.written.get(id).kind) S.written.delete(id);   // (it did not open)
}
async function freshMenu(id, at) {
  const f = freshOf(id); if (!f || await menu(at, [['trash', '지우기']]) !== 'trash') return;
  if (!await confirmBox('지우기', '저장하지 않은 글을 지웁니다. 되돌릴 수 없습니다.', '지우기', true)) return;
  S.written.delete(id); renderBg(); await store.del('kv', 'hwp:draft:' + id).catch(() => {});
}
addEventListener('keydown', (e) => {
  if (!e.altKey || e.code !== 'KeyN' || e.ctrlKey || e.metaKey || e.shiftKey || e.repeat || S.view.kind !== 'docs' || S.readerId || document.querySelector('.sheet-wrap, .menu-wrap, .lock-wrap') || !$('.app')) return;
  e.preventDefault(); newDoc();
});

export { renderDocs, docsHead, newDoc, freshMenu };
