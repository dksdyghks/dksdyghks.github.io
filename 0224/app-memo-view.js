// 책장 (app.js's part): the 메모 screen — every memo as a card, under its issue, by its source or by day; searched, opened,
// written, moved and taken away in its place. What it reads and saves is app-memo-store.js's, what a card is memos.js's.
import { shared, $, esc, el, S, I, fileById, checkNotebook, notebookLabel, notebookReady, notebookState, queueEvidence, queueNotebook, syncNotebook, toggleNotebook } from './app.js';
import { hasDrafts, labnext, narrow, setAttr, setText } from './app-draw.js';
import { boxFor, headFor, stopAsking } from './app-head.js';
import { fetchAllMarks } from './app-marks.js';
import { copyText } from './app-tables.js';
import { citeOf as paperCite } from './app-paper-info.js';
import { cited } from './judgment.js';
import { openFile } from './app-reading.js';
import { backupSheet, importFile } from './app-memo-files.js';
import { act, askDrop, askIssue, closeWords, forgetWords, keepPassage, keepWords, lateWords, memosSeen, nameNow, openCard, openWords, readMemos, sameWords, spanOf, tidy, whenSaved, wordsNow, writePassage, writeWords } from './app-memo-store.js';
import { toList } from './app-steps.js';
import { backCloses, lit, menu, noteScroll, promptBox, toast } from './app-ui.js';
import { NONE, MOST, besideOf, byIssue, bySource, inIssue, isIt, issuesOf, marked, matches, maxPassage, maxWords, move, newMemo, readCards, remove, rename, sourced, termsOf, usesOf, wordsOf } from './memos.js';

const ui = { by: 'issue', only: '', unused: false, query: '', open: '', at: '', mending: false, limit: 40, fresh: null };
let data = null, plan = [], root = null, marksOpen = new Set();
const WAYS = [['issue', '쟁점별'], ['source', '자료별'], ['recent', '최근']];
const icon = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`, DOWN = icon('M6 9l6 6 6-6');
const wide = () => $('.main').classList.contains('mm-wide');

/* ---------- one card */
const cardOf = (id) => (ui.fresh?.id === id ? ui.fresh : data?.cards.find((c) => c.id === id));
const CASE = { 헌재결정: ['case-open', /\d{2,4}헌[가-힣]{1,2}\d+/], 판결: ['court-open', /\d{2,4}[가-힣]{1,3}\d+/] };
// its source, in one line (the whole citation once the card is open): a paper at its line, a decision in its own sheet,
// anything else at the site it is from
function sourceLine(c, open, terms) {
  const from = ui.by === 'source', issues = c.issues.join(' · ');
  if (!sourced(c)) return from && issues ? `<p class="mm-src"><span>${esc(issues)}</span></p>` : '';
  const lone = c.kind === 'PDF' && c.where.startsWith('PDF'), gone = c.kind === 'PDF' && !c.there;
  const name = from ? esc(issues || NONE) : open ? marked(c.cite, terms, esc) : !c.quote && !c.body ? esc(c.kind) : marked(c.short || c.cite, terms, esc);
  const at = gone ? '책장에 없는 논문' : c.kind === 'PDF' && (!open || from || lone) ? c.where : '';
  const [sheet, re] = CASE[c.kind] || [], no = re?.exec(c.cite)?.[0], line = (sign) => `<span>${name}</span><em>${esc(at)}${sign}</em>`;
  if (gone || !(no || c.kind === 'PDF' || c.url)) return `<p class="mm-src">${line('')}</p>`;
  if (!no && c.kind !== 'PDF') return `<a class="mm-src" href="${esc(c.url)}" target="_blank" rel="noopener noreferrer">${line(' ↗')}</a>`;
  return `<button type="button" class="mm-src" ${no ? `data-${sheet}="${esc(no)}"` : 'data-mm="source"'}>${line(' ›')}</button>`;
}
const usedLines = (c) => usesOf(c, data.uses).map((u) => `<button type="button" class="mm-used" data-mm="used" data-draft="${esc(u.draft)}" data-link="${esc(u.link)}"><i></i><span>원고 「${esc(u.title || '제목 없는 글')}」 각주 ${u.n}</span></button>`).join('');
function textHtml(c, open, terms) {
  if (open && ui.mending) return `<p class="mm-k">대목</p>`;
  const words = !open && [c.body, c.apart].filter(Boolean).join('\n\n');
  return (c.quote ? `<p class="mm-q">“${marked(c.quote, terms, esc)}”</p>` : !c.body && sourced(c) ? `<p class="mm-q">${marked(c.cite, terms, esc)}</p>` : '')
    + (words ? `<p class="mm-w">${marked(words, terms, esc)}</p>` : open && !c.quote && (c.body || !sourced(c)) ? '<p class="mm-k">내 말</p>' : '');
}
function openHtml(c) {
  const apart = besideOf(c), chip = (x) => `<button type="button" class="mm-chip" data-mm="issue" data-from="${esc(x)}">${esc(x)}${DOWN}</button>`;
  return `${ui.mending ? `<textarea class="mm-q-in" aria-label="대목" maxlength="${maxPassage(c)}">${esc(c.quote)}</textarea>` : ''}
    <textarea class="mm-w-in" aria-label="내 말" ${c.quote || sourced(c) && !c.body ? 'placeholder="내 말" ' : ''}maxlength="${maxWords(c)}">${esc(wordsOf(c))}</textarea>${apart ? `<p class="mm-w mm-beside">${esc(apart)}</p>` : ''}`
    + `<!--source--><div class="mm-chips">${c.issues.map(chip).join('')}${c.issues.length < MOST ? `<button type="button" class="mm-chip add" data-mm="issue" data-from="">${c.issues.length ? I.plus + '쟁점' : '쟁점' + DOWN}</button>` : ''}</div>
    <div class="mm-do"><button type="button" class="btn" data-mm="copy">복사</button>${sourced(c) ? '<button type="button" class="btn" data-mm="cite">출처 복사</button>' : ''}${c.quote && !ui.mending ? '<button type="button" class="btn" data-mm="mend">대목 고치기</button>' : ''}<button type="button" class="btn r" data-mm="drop">삭제</button></div>`;
}
function cardHtml(c, is) {
  const open = ui.open === c.id && ui.at === is, terms = termsOf(ui.query), lines = sourceLine(c, open, terms) + usedLines(c);
  const drag = !open && wide() && matchMedia('(pointer: fine)').matches;
  return `<article class="mm-c${open ? ' open' : ''}" data-id="${esc(c.id)}" data-is="${esc(is)}"${drag ? ' draggable="true"' : ''}>
    <div class="mm-t" data-mm="card" role="button" tabindex="0" aria-expanded="${open}">${textHtml(c, open, terms)}</div>${c.conflict ? '<p class="mm-k mm-copy">다른 기기에서 고친 사본</p>' : ''}
    ${open ? openHtml(c).replace('<!--source-->', () => lines) : lines}</article>`;
}

// the phone's back shuts the open card, or the search, before it leaves the screen
const backs = {};
function over(what, on, shut) {
  if (on === !!backs[what]) return;
  if (!on) backs[what]();
  backs[what] = on ? backCloses(shut) : null;
}

/* ---------- the list: sections of cards, drawn forty at a time */
function markRows(file) {
  const open = !ui.only && !ui.unused && !ui.query && data.marks.get(file);
  return open || [];
}
const marksHtml = (g) => `<details class="mm-marks" data-file="${esc(g.file)}"${marksOpen.has(g.file) ? ' open' : ''}><summary>표시 ${g.marks.length}곳</summary>${g.marks.map((m, i) => `<button type="button" class="mm-mk" data-mm="mark" data-i="${i}"><i class="${m.kind === 'ul' ? 'ul' : ''}" style="--c:${esc(m.color || '')}"></i><span>${esc(m.text)}</span><em>${esc(spanOf({ page: m.p, end: m.p }, g.off))}</em></button>`).join('')}</details>`;
function groupsNow() {
  const terms = termsOf(ui.query), all = ui.fresh ? [ui.fresh, ...data.cards] : data.cards;
  const cards = all.filter((c) => c.id === ui.open || (inIssue(c, ui.only) && matches(c, terms) && (!ui.unused || !usesOf(c, data.uses).length)));
  if (ui.by === 'issue') return byIssue(cards).filter((g) => !ui.only || g.name === ui.only);
  if (ui.by === 'recent') return cards.length ? [{ name: '', key: '', cards }] : [];
  const groups = bySource(cards), with_ = new Set(groups.map((g) => g.file));
  for (const [file, f] of data.files) if (!with_.has(file) && markRows(file).length) groups.push({ name: f.title, key: file, file, cards: [] });
  for (const g of groups) { g.marks = g.file && data.files.has(g.file) ? markRows(g.file) : []; g.off = data.files.get(g.file)?.off; }
  return groups.sort((a, b) => !a.key - !b.key || a.name.localeCompare(b.name, 'ko', { numeric: true }));
}
function draw(from, to) {   // → [the rest of the section already begun, the sections after it]
  const out = ['', ''];
  let at = 0;
  for (let i = from; i < to; i++) {
    const { g, c, first, last } = plan[i], named = ui.by === 'issue';
    if (first) { at = 1; out[1] += (g.name ? `<h2 class="mm-sec" data-is="${esc(g.key)}"><span>${esc(g.name)}</span> <em>${g.cards.length || ''}</em>${g.key && g.key !== NONE && g.cards.length ? `<button type="button" class="ib" data-mm="sec" aria-label="${esc(g.name)} 메뉴">${I.more}</button>` : ''}</h2>` : '') + '<div class="mm-sheet">'; }
    out[at] += c ? cardHtml(c, named ? g.name : '') : marksHtml(g);
    if (at && (last || i === to - 1)) out[1] += '</div>';
  }
  return out;
}
const grow = (t) => { t.style.height = 'auto'; t.style.height = Math.max(72, t.scrollHeight + 2) + 'px'; };
function drawMore() {
  if (ui.limit >= plan.length) return;
  const from = ui.limit; ui.limit = Math.min(plan.length, from + 60);
  const [rest, next] = draw(from, ui.limit), list = $('.mm-list', root);
  if (rest) list.lastElementChild.insertAdjacentHTML('beforeend', rest);
  list.insertAdjacentHTML('beforeend', next);
}
const choices = () => ['', ...(data.cards.some((c) => !c.issues.length) ? [NONE] : []), ...issuesOf(data.cards)];
function column() {
  if (!data.cards.length) return '';
  const count = (x) => data.cards.filter((c) => inIssue(c, x)).length;
  const row = (x) => `<button type="button" class="mm-r${ui.only === x ? ' on' : ''}" data-only="${esc(x)}"${ui.only === x ? ' aria-current="true"' : ''}><span>${esc(x || '전체')}</span><em>${count(x)}</em></button>`;
  return choices().map(row).join('') + `<button type="button" class="mm-r mm-new" data-mm="new">${I.plus}<span>새 메모</span></button>`;
}
// what is typed and not stored yet is ahead of what was last read, and stands on the screen though its card is not stored at all
function wordsIn() {
  for (const { card, text } of wordsNow()) {
    let c = cardOf(card.id);
    if (!c) data.cards.unshift(c = { ...card });
    Object.assign(c, { quote: card.quote, body: text, apart: card.one ? '' : card.apart, hay: undefined });
  }
}
function paint() {
  if (!data || !root?.isConnected || S.view.kind !== 'memos') return;
  wordsIn();
  if (!hasDrafts()) ui.unused = false;
  if (!choices().includes(ui.only)) ui.only = '';
  const held = ui.open && openCard(), c = cardOf(ui.open) || (held && data.cards.find((x) => isIt(x, held)));
  const places = !c ? [] : ui.by !== 'issue' ? [''] : c.issues.length ? c.issues : [NONE];
  ui.open = c ? c.id : '';
  if (c) openWords(c); else closeWords();
  if (c && !places.includes(ui.at)) [ui.at] = places;
  plan = groupsNow().flatMap((g) => { const l = [...g.cards.map((x) => ({ g, c: x })), ...(g.marks?.length ? [{ g }] : [])]; l[0].first = true; l.at(-1).last = true; return l; });
  ui.limit = Math.max(ui.limit, plan.findIndex((x) => x.c?.id === ui.open) + 1);
  const list = $('.mm-list', root), html = draw(0, Math.min(ui.limit, plan.length))[1] || (data.cards.length ? `<p class="none">${ui.query ? '검색 결과가 없습니다' : '안 쓴 메모가 없습니다'}</p>`
    : `<div class="empty-big">${I.memo}<p>아직 메모가 없습니다</p><p class="sub"><button type="button" class="link" data-mm="new">새 메모</button></p></div>`);
  if (list._html !== html) list.innerHTML = list._html = html;   // (read again and the same: what the finger or the keys are on stays)
  $('.mm-col', root).innerHTML = column();
  $('.pick', root).hidden = !issuesOf(data.cards).length && !hasDrafts();
  setText($('.pick span', root), (ui.only || '모든 쟁점') + (ui.unused ? ' · 안 쓴 것' : ''));
  memoHead();
  over('card', !!ui.open, () => press($('.mm-c.open', root)));
  list.querySelectorAll('textarea').forEach(grow);
}
// drawn again with the card pressed where it was under the finger
function paintAt(id, is, top) {
  paint();
  const art = articleOf(id, is); if (!art) return null;
  root.parentElement.scrollTop += art.getBoundingClientRect().top - top;
  art.scrollIntoView({ block: 'nearest' });
  return art;
}
const articleOf = (id, is) => [...root.querySelectorAll('.mm-c')].find((a) => a.dataset.id === id && (is == null || a.dataset.is === is));

/* ---------- reading: at once what was seen last, then as it is now */
let loading = null, more = false, pressed = false, owed = false, wrote = false;
const typing = () => !!root?.isConnected && root.contains(document.activeElement) && document.activeElement.matches('textarea');
// drawn as read: not under a finger (a button drawn anew is not pressed), nor over a box being typed in, whose card waits (owed)
// until it is left
async function drawSoon() {
  while (pressed) await new Promise((ok) => setTimeout(ok, 60));
  if (!data || !root?.isConnected) return;
  if (!typing()) return paint();
  owed = true;
  const c = cardOf(ui.open), box = !ui.mending && $('.mm-q-in', root);
  if (c && box) { $('.mm-t', box.parentElement).innerHTML = textHtml(c, true, []); box.remove(); }   // (left for the box beside it)
  if (c) sameWords(c);
}
function load() {
  if (loading) { more = true; return loading; }
  shared.memoSnapshotDirty = false; root._index = S.index;
  loading = (async () => {
    await lateWords();
    // (saved meanwhile: this reading may be older than that, and another follows)
    const take = (d) => { if (more && data) return; data = d; drawSoon(); };
    take(await readMemos(take));
  })().catch(() => { if (!data && root) $('.mm-list', root).innerHTML = '<p class="none" role="alert">메모를 열지 못했습니다. 연결과 저장 공간을 확인해 주세요.</p>'; })
    .finally(() => { loading = null; if (more) { more = false; load(); } });
  return loading;
}
async function again() {   // after an act (one done in a paper, before this screen was ever drawn: nothing to draw)
  if (!root) return;
  while (loading) await loading;
  await load();
}

/* ---------- what is done to a card */
function leavePassage() { ui.mending = false; keepPassage().then((ok) => { if (!ok) drawSoon(); }); }
function shutCard() {
  if (ui.mending) leavePassage();
  closeWords(); ui.open = ''; ui.fresh = null;
  if (wrote || owed) { wrote = owed = false; load(); }
}
function press(art) {
  const { id, is } = art.dataset, top = art.getBoundingClientRect().top, open = art.classList.contains('open');
  shutCard();
  if (!open) { ui.open = id; ui.at = is; }
  return paintAt(id, is, top);
}
function fresh() {
  shutCard();
  Object.assign(ui, { query: '', unused: false, by: ui.by === 'source' ? 'issue' : ui.by });
  stopAsking();
  const [c] = readCards({ docs: [], rows: [newMemo(ui.only === NONE ? '' : ui.only, '', crypto.randomUUID())[0].after] });
  c.fresh = true; ui.fresh = c; ui.open = c.id;
  paint();
  const art = articleOf(c.id); art.scrollIntoView({ block: 'center' }); $('textarea', art).focus({ preventScroll: true });
}
const jong = (t) => { const x = t.at(-1).charCodeAt(0) - 0xAC00; return x >= 0 && x < 11172 && x % 28 && x % 28 !== 8 ? '으로' : '로'; };   // (쟁점으로, 비례로, 법률로)
function moveTo(id, from, to) {
  const c = cardOf(id);
  if (!from && to !== NONE && c.issues.length >= MOST) return toast('쟁점은 다섯까지입니다');
  if (c.fresh) { c.rows[0].issue = to; c.issues = to === NONE ? [] : [to]; ui.at = to; return paint(); }
  if (ui.open === id && ui.at === (from || NONE)) ui.at = to;
  return act(() => move(cardOf(id), from, to), to === NONE ? `‘${from}’에서 뺐습니다` : from && from !== NONE ? `‘${to}’${jong(to)} 옮겼습니다` : `‘${to}’에 넣었습니다`, again);
}
async function pickIssue(id, from, b) {
  const have = cardOf(id).issues, to = await askIssue(b, data.cards, have, !!from);
  if (to && to !== from && !(from !== to && have.includes(to) && !from) && !(to === NONE && !from)) moveTo(id, from, to);
}
async function drop(id) {
  const c = cardOf(id), words = (c.quote || wordsOf(c) || (sourced(c) ? c.cite : '')).replace(/\s+/g, ' ').trim();
  if (c.fresh && !words) { shutCard(); return paint(); }
  if (!await askDrop(words)) return;
  act(() => remove(cardOf(id)), '메모를 삭제했습니다', (done) => { if (ui.open === id) { ui.open = ''; forgetWords(); } return again(done); });
}
async function renameIssue(x) {
  const v = await promptBox('쟁점 이름 바꾸기', '쟁점 이름', x, '바꾸기', '', 80), to = v && nameNow(v, data.cards);
  if (!v || tidy(v) === x) return;
  const joined = to !== NONE && to !== x && issuesOf(data.cards).includes(to), name = joined || to === NONE ? to : tidy(v);
  if (ui.only === x) ui.only = name;
  if (ui.at === x) ui.at = name;
  act(() => rename(data.cards, x, name), joined ? `‘${to}’에 합쳤습니다` : to === NONE ? `‘${x}’에서 뺐습니다` : '이름을 바꿨습니다', (done) => { if (ui.only === name && !data.cards.some((c) => c.issues.includes(name))) ui.only = ''; return again(done); });
}

/* ---------- copying */
// (a judgment by itself, with no page: its print's are none of its own)
const citeOf = (c) => c.cite + (c.where?.startsWith('PDF') && !cited(c.cite) ? ' (' + c.where + ')' : '');
const asText = (c) => [c.quote && '“' + c.quote + '”', c.body, c.apart, sourced(c) && citeOf(c)].filter(Boolean).join('\n');
// the sections in sight, or one of them, with what is typed and not stored yet
function sections(key) {
  wordsIn();
  return groupsNow().filter((g) => !key || g.key === key).map((g) => ({ ...g, cards: g.cards.filter((c) => c.quote || c.body || c.apart || sourced(c)) })).filter((g) => g.cards.length);
}
function copyList(key) {
  const groups = sections(key), n = new Set(groups.flatMap((g) => g.cards)).size;
  if (n) copyText(groups.map((g) => [g.name, ...g.cards.map(asText)].filter(Boolean).join('\n\n')).join('\n\n\n'), '메모 ' + n + '개');
  else toast('메모가 없습니다');
}
// 한글 파일로: the same, each source a footnote (labnext.js memoFile)
async function hwpxList(key) {
  const groups = sections(key), one = key ? groups[0]?.name : ui.only !== NONE && ui.only;
  if (!groups.length) toast('메모가 없습니다');
  else if (!await labnext('memoFile', groups, one || '')) toast('만들지 못했습니다. 다시 해 주세요.');
}

/* ---------- the head (app-head.js): the box, the ways of looking, the menu */
// (over the list a decision is read in its place: what is asked of the memos comes back to them, as in 검색)
function look(set) { toList(); shutCard(); Object.assign(ui, set, { limit: 40 }); paint(); root.parentElement.scrollTop = 0; }
async function pickOnly(b) {
  const names = choices();
  const k = await lit(b, menu(b.getBoundingClientRect(), [...names.map((x, i) => ['i' + i, x || '모든 쟁점']), ...(hasDrafts() ? [['-'], ['unused', '안 쓴 것']] : [])], ['i' + names.indexOf(ui.only), ui.unused && 'unused']));
  if (k) look(k === 'unused' ? { unused: !ui.unused } : { only: names[k.slice(1)] });
}
// what the list of works says of a memo's source: a paper on the shelf is written whole, its own pages with it (the memo has the page it is on)
const workOf = (c) => { const f = c.file && fileById(c.file), cite = f && paperCite(f); return cite ? { cite, kind: '논문' } : { cite: c.cite, kind: c.kind }; };
async function moreMenu(b) {
  const k = await lit(b, menu(b.getBoundingClientRect(), [...(data.cards.length ? [['copy', '목록 복사'], ['hwpx', '한글 파일로'], ['refs', '참고문헌'], ['backup', '백업']] : []), ['import', '가져오기'], ...(notebookReady || notebookState?.enabled ? [['sync', notebookState?.enabled ? '동기화 끄기' : '동기화 켜기']] : [])]));
  if (k === 'copy') copyList();
  if (k === 'hwpx') hwpxList();
  if (k === 'refs') { await keepWords(); if (!await labnext('refsDialog', data.cards.filter(sourced).flatMap((c) => (c.issues.length ? c.issues : [NONE]).map((issue) => ({ issue, ...workOf(c) }))))) toast('만들지 못했습니다. 다시 해 주세요.'); }
  if (k === 'backup') { await keepWords(); backupSheet(); }
  if (k === 'import') $('.mm-file', root).click();
  if (k === 'sync') toggleNotebook();
}
const KINDS = `<div class="src-sw" role="group" aria-label="보는 방법">${WAYS.map(([k, t]) => `<button type="button" data-by="${k}">${t}</button>`).join('')}</div>`;
const OFF = '<button type="button" class="btn ghost" data-mm="unused">안 쓴 것</button>';
const NEW = `<button type="button" class="ib" data-mm="new" aria-label="새 메모" title="새 메모">${I.plus}</button>`, MORE = `<button type="button" class="ib" data-mm="more" aria-label="더 보기" title="더 보기">${I.more}</button>`;
function memoHead() {
  const seek = (query) => { if (query !== ui.query) look({ query }); };
  boxFor({ id: 'memos', hint: '메모 검색', words: ui.query, wait: 80, typing: seek, ask: seek, clear: () => seek(''), undo: () => seek('') });
  headFor({ press: onHead, ...(wide() ? { kinds: KINDS, acts: (hasDrafts() ? OFF : '') + MORE } : narrow() ? { kinds: KINDS + MORE, acts: NEW } : { kinds: KINDS, acts: MORE + NEW }) });
  for (const b of document.querySelectorAll('.src-sw [data-by]')) { const on = b.dataset.by === ui.by; b.classList.toggle('on', on); setAttr(b, 'aria-pressed', String(on)); }
  setAttr($('.bar [data-mm="unused"]'), 'aria-pressed', String(ui.unused));
  over('find', !!ui.query, () => { stopAsking(); look({ query: '' }); });
}
function onHead(e) {
  const b = e.target.closest('button'), what = b?.dataset.mm; if (!b || !data) return;
  if (b.dataset.by) look({ by: b.dataset.by });
  if (what === 'unused') look({ unused: !ui.unused });
  if (what === 'new') fresh();
  if (what === 'more') moreMenu(b);
}

/* ---------- presses, keys and the mouse's drag in the list */
async function onSecMenu(x, b) {
  const k = await lit(b, menu(b.getBoundingClientRect(), [...(ui.by === 'issue' ? [['name', '이름 바꾸기']] : []), ['copy', '목록 복사'], ['hwpx', '한글 파일로']]));
  if (k === 'copy') copyList(x);
  if (k === 'hwpx') hwpxList(x);
  if (k === 'name') renameIssue(x);
}
function openAt(file, at) { noteScroll(); keepWords(); openFile(file, at); }
const DOES = {
  card: (b, art) => press(art),
  source: (b, art, c) => openAt(c.file, { page: c.page, y: c.y, memoRect: c.note?.rect }),
  used: (b) => { keepWords(); labnext('writing', { id: b.dataset.draft, link: b.dataset.link }); },
  mark: (b) => { const { file } = b.closest('details').dataset, m = data.marks.get(file)[b.dataset.i]; openAt(file, { page: m.p, mark: m.id }); },
  issue: (b, art, c) => pickIssue(c.id, b.dataset.from, b),
  copy: async (b, art, c) => { await keepWords(); copyText(asText(cardOf(c.id) || c)); },
  cite: (b, art, c) => copyText(citeOf(c)),
  mend: (b, art, c) => { ui.mending = true; const now = paintAt(c.id, art.dataset.is, art.getBoundingClientRect().top); $('.mm-q-in', now)?.focus({ preventScroll: true }); },
  drop: (b, art, c) => drop(c.id),
  sec: (b) => onSecMenu(b.closest('.mm-sec').dataset.is, b),
  new: () => fresh(),
  pick: (b) => pickOnly(b),
  retry: () => { if (notebookState?.enabled === false) toggleNotebook(); else { queueEvidence(1); syncNotebook(); } },
};
function onPress(e) {
  const b = e.target.closest('button, [data-mm]'); if (!b || !data) return;
  if (b.dataset.only !== undefined) return look({ only: b.dataset.only, by: ui.by === 'source' ? 'issue' : ui.by });
  const art = b.closest('.mm-c'), c = art && cardOf(art.dataset.id);
  if (ui.mending) leavePassage();
  if (!art || c || b.dataset.mm === 'card') DOES[b.dataset.mm]?.(b, art, c);
}
function onType(e) {
  const t = e.target; if (!t.matches('textarea')) return;
  grow(t);
  if (t.value.length >= t.maxLength) toast('글이 너무 깁니다');
  if (t.matches('.mm-w-in')) writeWords(t.value); else writePassage(t.value);
}
function onKey(e) {
  if (e.isComposing) return;
  if (e.target.matches('.mm-t') && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); $('.mm-t', press(e.target.closest('.mm-c')))?.focus({ preventScroll: true }); }
  if (e.key === 'Escape' && e.target.matches('textarea')) {
    e.stopPropagation();
    const art = e.target.closest('.mm-c');
    if (e.target.matches('.mm-q-in')) { writePassage(null); e.target.blur(); } else $('.mm-t', press(art))?.focus({ preventScroll: true });
  }
}
// a card carried onto an issue of the column: out of the one it lay under, into that one
function wireDrag() {
  let held = null;
  const over = (e) => held && e.target.closest?.('.mm-r[data-only]:not([data-only=""])'), clear = () => root.querySelectorAll('.mm-r.over').forEach((x) => x.classList.remove('over'));
  root.addEventListener('dragstart', (e) => { const a = e.target.closest?.('.mm-c'); if (!a) return; held = a.dataset; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', cardOf(held.id)?.quote || ''); });
  root.addEventListener('dragend', () => { held = null; clear(); });
  root.addEventListener('dragover', (e) => { const r = over(e); clear(); if (r) { e.preventDefault(); r.classList.add('over'); } });
  root.addEventListener('drop', (e) => {
    const r = over(e), c = r && cardOf(held.id); clear(); if (!c) return;
    e.preventDefault();
    const to = r.dataset.only, from = held.is || (inIssue(c, ui.only) && ui.only) || (c.issues.length === 1 ? c.issues[0] : c.issues.length ? '' : NONE);
    if (to !== from && !(to === NONE && !from)) moveTo(c.id, from, to);
  });
}
function wire(c) {
  root.addEventListener('click', onPress); root.addEventListener('input', onType); root.addEventListener('keydown', onKey);
  root.addEventListener('focusout', (e) => { if (document.activeElement === e.target) return; if (e.target.matches('.mm-q-in')) { if (ui.mending) leavePassage(); } else if (e.target.matches('.mm-w-in')) { keepWords(); if (owed) { owed = false; setTimeout(drawSoon); } } });
  root.addEventListener('pointerdown', () => { pressed = true; const up = () => setTimeout(() => { pressed = false; }, 60); for (const t of ['pointerup', 'pointercancel']) addEventListener(t, up, { once: true }); });
  root.addEventListener('toggle', (e) => { const f = e.target.dataset?.file; if (f) marksOpen[e.target.open ? 'add' : 'delete'](f); }, true);
  $('.mm-file', root).onchange = (e) => { const [f] = e.target.files; e.target.value = ''; if (f) importFile(f, again); };
  new IntersectionObserver((l) => { if (l.at(-1).isIntersecting) drawMore(); }, { root: c, rootMargin: '1600px' }).observe($('.mm-end', root));
  // (gone from the page: its size is none, and the bar and the margins of the next screen are its own again)
  const me = root, fit = () => $('.main').classList.toggle('mm-wide', me.isConnected && $('.main').clientWidth >= 930);
  new ResizeObserver(() => { if (me !== root) return; const was = wide(); fit(); if (!me.isConnected) { over('card', false); over('find', false); } if (me.isConnected && wide() !== was) { if (typing()) memoHead(); else paint(); } }).observe(root); fit();
  wireDrag();
}
whenSaved((was, next) => {
  if (!data) return;
  wrote = true; if (loading) more = true;
  const i = data.cards.findIndex((c) => c.id === was);
  if (ui.fresh?.id === was) ui.fresh = null;
  if (i >= 0) data.cards[i] = next; else data.cards.unshift(next);
  if (i < 0 || was !== next.id) load();   // (deleted elsewhere, or a text met there: that one too is to be seen)
  if (was === next.id || !root?.isConnected) return;
  if (ui.open === was) ui.open = next.id;
  for (const a of root.querySelectorAll('.mm-c')) if (a.dataset.id === was) a.dataset.id = next.id;
}, again);
function renderMemoView(c) {
  if (root?.isConnected && root.parentElement === c) { if (shared.memoSnapshotDirty || root._index !== S.index) load(); return; }
  shutCardLeft();
  root = el('section', 'mm', `<button type="button" class="pick" data-mm="pick"><span></span>${DOWN}</button>` + '<p class="mm-state" role="status" hidden><span></span> <button type="button" class="link" data-mm="retry"></button></p><nav class="mm-col" aria-label="쟁점"></nav><div class="mm-list"><p class="none">메모를 불러오는 중…</p></div><div class="mm-end"></div><input type="file" class="mm-file" accept=".json,.evault,application/json" hidden>');
  root._reload = load;
  c.replaceChildren(root); c._html = null; c._first = undefined; setAttr(c, 'aria-busy', null);
  data ||= memosSeen();
  wire(c); paint(); load(); notebookLabel();
  checkNotebook(); queueNotebook(1); queueEvidence(300);   // (this device's memos at once, another's as soon as the round brings them)
  fetchAllMarks().then((changed) => { if (changed && root?.isConnected) load(); });
}
const shutCardLeft = () => { if (ui.mending) leavePassage(); closeWords(); ui.fresh = null; };   // (left with a card open: it is open on coming back)
export { memoHead, renderMemoView };
