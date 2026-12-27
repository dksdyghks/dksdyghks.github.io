// 책장 (app.js's part): 논문 찾기 (국회도서관 국가학술정보), DOI, a journal's papers
import * as api from './api.js';
import { OPEN } from './research.js';
import * as store from './store.js';
import { shared, naming, cases, laws, papers, research, kci, kciq, pfind, $, I, unbroken, esc, el, unreached, S, LOCAL_KCI, liveFiles } from './app.js';
import { KH, kciHiddenReady, kciHidden, kciIssue, kciWhen, kciHouse, titleHtml, byLine, kciRow, kciFav } from './app-kci.js';
import { favKey, favX, favOf, favBtn, favPress } from './app-favs.js';
import { openCheckedPdf, paperLinks, openIds, paperShortcut, kciSheet, elsewhereRow, matchingFile, shelfTitles, paperSheet, shelfPut } from './app-paper-sheet.js';
import { recRow } from './app-recs.js';
import { searchHome } from './app-search-home.js';
import { upload } from './app-upload.js';
import { hasAuthor } from './app-paper-info.js';
import { downNote } from './app-settings.js';
import { readyBox, frameHtml, setAsked, staleAsked } from './app-law-screens.js';
import { srcHead, paintSteps } from './app-steps.js';
import { boxRests } from './app-head.js';
import { render } from './app-draw.js';
import { beside } from './app-beside.js';
import { afterSheet, isDoc, isNarrow, isStep, narrowIn, nav, narrowedTo, navNow, noteScroll, sheet, stepBack, stepping, toast } from './app-ui.js';
/* ---------- 논문 찾기: 국회도서관 국가학술정보 (학술논문·학위논문·단행본) ----------
   Asked through the shelf's server (which holds the key). A paper already on this shelf is marked; a paper opens a sheet with its
   abstract, contents and keywords, and the ways to its full text (국회도서관) and to other catalogues (RISS, 구글 학술검색). */
const ppRows = new Map();   // the papers on screen, for their sheets
const paperKey = () => [(S.pq || '').trim(), S.pjv || '', S.pj || '', S.ks || 'rel', S.pk ?? 'ARTICLE', S.ps || '', narrowedTo().years || '', narrowedTo().open ? 'open' : '', narrowedTo().mine ? 'mine' : '', ...(narrowedTo().words || []), narrowedTo().raw ? 'raw' : '', narrowedTo().near || ''].join('|');
// Treat only an exact article ID, KCI download filename or KCI URL as
// an identifier. Never pass query strings from a pasted address to libraries.
function paperId(input) {
  let q=String(input||'').trim();
  if (q.length>2048) return '';
  const close=({'<':'>','(':')','[':']','「':'」','“':'”','"':'"'})[q[0]];
  if (close) {
    q=q.replace(/[.,;。，]+$/,'');
    if (!q.endsWith(close)) return '';
    q=q.slice(1,-1).trim();
  }
  const m=/^(?:ART(\d{9})|KCI_FI(\d{9})(?:\.pdf)?)$/i.exec(q);
  if (m) return 'ART'+(m[1]||m[2]);
  if (!/^(?:https?:\/\/)?(?:www\.)?kci\.go\.kr\//i.test(q) || /[\s\\]/.test(q)) return '';
  try {
    const url=new URL(/^https?:/i.test(q)?q:'https://'+q);
    // A copied URL can carry the same field twice, or two different
    // parameter names. Never choose the first of conflicting references.
    const another=/ART\d{9}|KCI_FI\d{9}|https?:\/\/|10\.\d{4,9}\//i;
    if (another.test(decodeURIComponent(url.hash))) return '';
    let id='';
    for (const [key,value] of url.searchParams) {
      if (!/^(?:sereArticleSearchBean\.artiId|artiId|arti_id)$/i.test(key)) {
        if (another.test(value)) return '';
        continue;
      }
      if (!/^ART\d{9}$/i.test(value) || (id && id!==value.toUpperCase())) return '';
      id=value.toUpperCase();
    }
    return id;
  } catch { return ''; }
}
async function exactPaper(c,id,live) {
  c.dataset.kq='';
  c.innerHTML='<section class="pp-res"><p class="none" role="status">KCI 논문 확인 중…</p></section>';
  const box=$('.pp-res',c);
  const current=()=>live() && box.isConnected;
  let row=await kciq.article(id).catch(()=>null), failed=false;
  if (!current()) return;
  if (!row && current()) {
    try {
      const saved=await store.get('kv','kci:lookup:'+id).catch(()=>null);
      if (saved?.row?.id===id && Date.now()-saved.at<7*86400000) row=saved.row;
      else {
        const result=pfind.kciParse(await api.kciSearch({id},{mark:false}));
        row=result.rows.find(r=>r.id===id);
        if (result.total && !row) failed=true;
        if (row) {
          const {raw,...brief}=row;
          store.put('kv','kci:lookup:'+id,{at:Date.now(),row:brief}).catch(()=>{});
        }
      }
    } catch { failed=true; }
  }
  if (!current()) return;
  const msg=failed ? 'KCI에서 논문 정보를 확인하지 못했습니다.' : '해당 번호로 등록된 논문을 찾지 못했습니다.';
  box.innerHTML='<div class="list-h"><h2 class="sec-h">KCI · '+esc(id)+'</h2></div><div class="list law-list">'+
    (row ? kciRow(row,shelfTitles(),{snip:true,jtap:true,exactId:true}) : '<p class="none" role="status">'+msg+'</p>'+
      (failed ? '<button type="button" class="more">다시 시도</button>' : '') +
      '<a class="more" href="https://www.kci.go.kr/kciportal/ci/sereArticleSearch/ciSereArtiView.kci?sereArticleSearchBean.artiId='+encodeURIComponent(id)+'" target="_blank" rel="noopener">KCI에서 확인 ↗</a>')+'</div>';
  const retry=$('button.more',box);
  if (retry) retry.onclick=()=>{ if (current()) exactPaper(c,id,live); };
}
// Keep DOI searches local. Only the reader can choose to open the resolver.
async function exactDoi(c,doi,live) {
  c.dataset.kq='';
  c.innerHTML='<section class="pp-res"><p class="none" role="status">DOI로 논문 확인 중…</p></section>';
  const box=$('.pp-res',c);
  const current=()=>live() && box.isConnected;
  let row, failed, ambiguous, changed;
  try { row=await kciq.doiArticle(doi); }
  catch (e) { ambiguous=e.code==='ambiguous'; changed=e.changed; failed=!ambiguous && !changed; }
  if (!current()) return;
  const msg=changed ? `색인이 갱신됐습니다. ${OPEN ? '새로고침해' : '연구실을 다시 열어'} 주세요`
    : failed ? '논문 색인을 불러오지 못했습니다. 연결 상태를 확인해 주세요'
    : ambiguous ? '같은 DOI가 여러 논문에 등록되어 있습니다. 제목으로 검색해 주세요'
    : '공개 색인에 없는 DOI입니다. 발행처에서 확인하거나 제목으로 검색해 주세요';
  const hint=!row && /[.,;:。]$/.test(doi) ? ' 링크가 열리지 않으면 끝의 문장부호를 확인해 주세요.' : '';
  // Use the matched identifier (a trailing citation mark may have been
  // removed) and keep the publisher one tap away even on a preview hit.
  const url='https://doi.org/'+(row?.doi || doi).split('/').map(encodeURIComponent).join('/');
  box.innerHTML='<div class="list-h"><h2 class="sec-h">DOI · '+esc(row?.doi || doi)+'</h2></div><div class="list law-list">'+
    (row ? kciRow(row,shelfTitles(),{snip:true,jtap:true,exactId:true}) : '<p class="none" role="status">'+msg+hint+'</p>'+
      (failed ? '<button type="button" class="more">다시 시도</button>' : ''))+
    '<a class="more" href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">DOI 페이지에서 확인 ↗</a></div>';
  const retry=$('button.more',box);
  if (retry) retry.onclick=()=>{ if (current()) exactDoi(c,doi,live); };
}
// Malformed links and mixed citations should not be sent as keyword queries.
// (what is typed as one paper's own number: its article ID or its DOI, else '')
const paperRef = q => paperId(q) || kciq.doiInput(q) || '';
const paperLinkText = q => /https?:\/\/|\bkci\.go\.kr\/|(?:^|[\s([<「“‘"'【])(?:doi\s*[:：]|(?:dx\.)?doi\.org\/|10\.\d{4,9}\/)/i.test(q);
// (a quotation mark alone, its words still to come, asks nothing)
const worded = (q) => /[\p{L}\p{N}]/u.test(q);
// asked of 논문 by the box in the head (srcHead). It returns a paper's own number, taken out of the address it was pasted in
function askPapers(typed, how) {
  const art = paperRef(typed), words = art || typed;
  // (typed on a journal's page: asked of that journal alone — not a paper's own number, nor words that begin with a journal's
  // name, unless it is this one's and others have it too)
  const [name, pub] = (S.pjv || (history.state?.typed && ppJournals().length === 1 ? S.pj : '')).split('\u0001'), its = name && pfind.facetName(name, pub);
  const within = name && words && !art && (words.startsWith(name) ? its !== name : !kciq.journalLike(words.split(/\s+/)[0]));
  noteScroll(); $('.content').scrollTop = 0; if (S.nar?.near) S.nar = null; S.pq = words; S.pj = within ? its : ''; S.pjv = '';
  srcHead(); ppHow = how; renderPapers($('.content')); ppHow = ''; nav(how);
  return art || undefined;
}
let ppSeq = 0;   // each drawing of 논문 찾기 (an older one still waiting for its answer gives way to the newer)
async function renderPapers(cIn) {
  paperLinks();
  const q = (S.pq || '').trim();
  if (S.nar?.q !== q) S.nar = null;   // (another question: narrowed to nothing)
  const key = paperKey(), seq = ++ppSeq;
  if (!cIn.querySelector(':scope > .law-cols[data-mode="papers"]')) { cIn.innerHTML = frameHtml('papers'); if (!q) readyBox(); }
  const cols = $(':scope > .law-cols', cIn);
  downNote(cols, 'papers');
  const c = $('.pp-body', cols);
  // (새로고침, or back from a paper to a room begun anew: as many papers as were opened, and the place)
  const held = !ppHow && (c.dataset.ppkey === key ? { n: c.querySelectorAll('.pp-klist > .kci-item').length, y: cIn.scrollTop } : isStep() && history.state.rows && { n: history.state.rows, y: history.state.scroll });
  c.dataset.ppkey = key;
  const live = () => S.view.kind === 'papers' && !S.q && paperKey() === key && seq === ppSeq;
  if (S.pjv) { journalView(cols, c, live); return; }
  if (!worded(q)) {
    setAsked(cols, '');
    store.del('kv', 'paperRecent').catch(() => {});
    searchHome(c, 'papers', live);
    return;
  }
  if (paperAddress(c, q, live)) { setAsked(cols, q); return; }
  // the words are looked for everywhere at once: 국회도서관, KCI and this device's KCI index, as one list
  paperResults(cIn, cols, c, q, live, held);
}
// one paper asked by its number, its DOI or its address at KCI: looked up into c (true: q was one, or tried to be)
function paperAddress(c, q, live) {
  const art = paperId(q), doi = !art && kciq.doiInput(q);
  if (art) exactPaper(c, art, live);
  else if (doi) exactDoi(c, doi, live);
  else if (paperLinkText(q)) { c.dataset.kq = ''; c.innerHTML = '<p class="none">DOI, KCI 논문 주소 또는 논문 제목으로 검색해 주세요.</p>'; }
  else return false;
  return true;
}
/* 논문 찾기's answer: every source the server reaches asked together (pfind.js) and made one list of papers — each paper once,
   with what any source knows of it — under one short line naming the sources that answered (all years, not only the KCI
   papers gathered here). The list is drawn once the quick sources have answered or PP_WAIT has passed, and no row moves after
   that unless asked: a paper a slower source adds to one already drawn is drawn again in its place (KCI's 권호, 피인용 …); papers
   it brings that this page would show are announced on the line above the list ('KCI에서 관련 높은 논문 2편이 더 왔습니다 ·
   보기'), and drawn, in order, only when that is tapped (by themselves while nobody has touched the list yet: ppCalm); the rest
   wait for 더 보기. Drawing each answer as it came would put
   the best papers first, but would move the rows one is reading or about to tap — and what is below the list with them;
   waiting for the slowest would leave the screen empty when one source is slow. The row of journals is made once too. */
const PP_WAIT = 410;    // how long the first drawing waits for the slower sources
const PP_STAND = 620;   // while typing, how long the words must stand after the last letter before the servers are asked
const PP_CALM = 5000;   // how long after the first drawing late papers may take their places by themselves
let ppTouched = 0;      // when the page was last pressed, or the mouse moved over the answer
document.addEventListener('pointerdown', () => { ppTouched = Date.now(); }, { capture: true, passive: true });
// (a name within a row's button: Enter on it is not the row's)
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches?.('i.pp-jn')) { e.preventDefault(); e.target.click(); } });
// from the first drawing of a question just asked: nobody has pressed, scrolled, tabbed into the answer or moved over it yet
function ppCalm(cols) {
  const at = Date.now(), c = $('.content'), top = c.scrollTop;
  cols.onpointermove = (e) => { if (e.movementX || e.movementY) ppTouched = Date.now(); };
  return () => Date.now() - at < PP_CALM && ppTouched < at && c.scrollTop === top && !cols.contains(document.activeElement);
}
let ppHow = '';          // how the list was asked for: 'push' (Enter), 'typing', 'narrow' or 'view' (a sort, a journal …), or '' (going back)
const PP_SORTS = [['rel', '관련도'], ['new', '최신'], ['cited', '피인용']];
const ppOn = (on, cls = '') => `class="${cls}${on ? ' on' : ''}" aria-pressed="${on}"`;
const ppSortsHtml = (sort, cites) => PP_SORTS.filter(([k]) => k !== 'cited' || cites || sort === 'cited').map(([k, t]) => `<button type="button" data-ks="${k}" ${ppOn(k === sort)}>${t}</button>`).join('');
const PP_YEARS = [['', '모든 기간'], ['1', '올해'], ['3', '최근 3년'], ['5', '최근 5년'], ['10', '최근 10년']];
const yearsText = (years) => PP_YEARS.find(([k]) => k === years)?.[1] || years.replace('-', '–');   // (or given by hand: '2015-2020')
const ppJournals = () => (S.pj || '').split('\n').filter(Boolean);   // (the journals chosen, one or more)
// a journal pressed: chosen with the others, or let go ('': all of them again)
function ppJournal(name) {
  const k = pfind.facetKey(name), was = ppJournals(), rest = was.filter((x) => pfind.facetKey(x) !== k);
  S.pj = !name ? '' : (rest.length < was.length ? rest : [...was, name]).join('\n');
}
const ppAsked = (q) => [q, ...(narrowedTo().words || [])].join(' ');   // (the question with the words looked for in its answer)
const ppArt = (kind) => kind === 'ARTICLE' || kind === '';
const ppChoose = (nk, name, list, now, on) => `<select data-nk="${nk}" aria-label="${name}"${on ? ' class="on"' : ''}>${list.map(([k, t]) => `<option value="${k}"${k === now ? ' selected' : ''}>${t}</option>`).join('')}</select>`;
// over the list: its order, and only what can be read (or only what is on this shelf). Beside it (above it on a narrow screen),
// what narrows it: the kind, the years, and the journals of the answer — and the way back out of them while none is found
// (0128.kr/search — OPEN: no 책장 behind the page, so nothing is offered to narrow to it or put a paper on one)
const ppBarHtml = (sort, cites, kind, none = false, n = narrowedTo()) => `<div class="pp-bar"${none && !n.open && !n.mine ? ' hidden' : ''}><div class="pp-sort" role="group" aria-label="순서"${none ? ' hidden' : ''}>${ppSortsHtml(sort, cites)}</div>${ppArt(kind) ? `<button type="button" data-nk="open" ${ppOn(!!n.open, 'pp-only')}><span>원문<i> 있는 것</i>만</span></button>${OPEN ? '' : `<button type="button" data-nk="mine" ${ppOn(!!n.mine, 'pp-only')} title="내 책장에 있는 논문만"><span>내 책장<i>에 있는 것</i>만</span></button>`}` : ''}</div>`;
const ppNarHtml = (kind, journals = '', n = narrowedTo()) => `<div class="pp-fcs"><div class="pp-nar" role="group" aria-label="좁히기">${OPEN ? '' : ppChoose('kind', '자료 종류', papers.KINDS, kind, kind !== 'ARTICLE')}${ppChoose('years', '기간', [...PP_YEARS, ...(/-/.test(n.years) ? [[n.years, yearsText(n.years)]] : []), ['own', '직접 입력']], n.years || '', n.years)}</div>${journals}</div>`;
// beside the list: how many, and the way back when something here, the order or the journal is not as it was at the start
// ('1편 · 비슷한 논문 29편': on a phone one over the other; out: with none of those, the sources a phone's line of them cannot name)
const ppNumber = (text, out = '') => (text && out && !text.includes(' · ') ? `${text}<i class="pp-miss">${out} 빠짐</i>` : text.replace(/ · .*/, (more) => `<i><i> · </i>${more.slice(3)}</i>`));
const ppCountHtml = (text, out) => `<p class="pp-n"><span class="sec-n" role="status">${ppNumber(text, out)}</span>${isNarrow(navNow()) ? '<button type="button" class="pp-reset" data-nk="reset">모두 풀기</button>' : ''}</p>`;
// the words looked for in the answer — and, where the row of journals is not shown (a phone), those chosen — each let go by one press
function ppChosenHtml() {
  const all = [...ppJournals().map((j) => ['j' + j, pfind.facetLabel(j)]), ...(narrowedTo().words || []).map((w) => ['w' + w, `‘${w}’`])];
  return all.length ? `<div class="pp-held" role="group" aria-label="고른 조건">${all.map(([k, text]) => `<button type="button" data-off="${esc(k)}" aria-label="${esc(text)} 조건 풀기"><span>${esc(text)}</span>${I.close}</button>`).join('')}</div>` : '';
}
// (with a word to look for in the answer at hand: the question in the box above stays as it is)
const ppToldHtml = (kind, count, scope, journals = '', out = '') => `${ppCountHtml(count, out)}<form class="pp-word"><label>${I.search}<input type="search" data-nk="word" placeholder="이 결과에서 검색" aria-label="이 결과에서 검색" autocomplete="off" enterkeyhint="search"></label></form><p class="pp-scope">${scope}</p>${ppChosenHtml()}${ppNarHtml(kind, journals)}`;
// … drawn anew around the word being typed, which stays as it is, half a syllable included
function ppTell(told, html) {
  const typed = document.activeElement?.closest?.('.pp-word');
  if (!typed) { told.innerHTML = html; return; }
  const box = el('div'); box.innerHTML = html;
  const all = [...box.children], at = all.findIndex((x) => x.matches('.pp-word'));
  for (const x of [...told.children]) if (x !== typed) x.remove();
  typed.before(...all.slice(0, at)); typed.after(...all.slice(at + 1));
}
// … as the sources are asked (a thesis or a book is not said to be open or not)
async function ppNarrowed(kind, n = narrowedTo()) {
  const [y0, y1] = String(n.years || '').split('-').map(Number), o = y1 ? { y0, y1 } : y0 ? { y0: new Date().getFullYear() - y0 + 1 } : {};
  if (n.open && ppArt(kind)) { await Promise.race([paperLinks(), new Promise((ok) => setTimeout(ok, 2000))]); o.open = openIds(); }
  if (!OPEN && n.mine && ppArt(kind)) o.mine = mineIds();   // (0128.kr/search: no personal 책장 to narrow to)
  if (n.words?.length) o.words = n.words.join(' ');
  return o;
}
// 내 책장에 있는 것만: the papers on this shelf as pfind.view's `mine` takes them — by KCI number or by title and author
// (matchingFile, the same test that puts the 내 책장 badge on a row) — one set for the shelf as it stands, its tag in the
// view's key so that the same question asked again with it is another answer
let mineSets = null, mineSeq = 0;
function mineIds() {
  if (mineSets?.files === S.index.files) return mineSets.ids;
  const shelf = shelfTitles(), tag = 'shelf' + (++mineSeq);
  mineSets = { files: S.index.files, ids: { tag, got: (r) => !!matchingFile(shelf, r) } };
  return mineSets.ids;
}
const ppHidden = (r) => !!(r.kci && kciHidden(r.kci));   // 관심 없음 (KCI papers set aside), on every device
// An explicit search in 1502 includes papers set aside on the home feed.
// A submitted reader search follows the same rule as the paper search box.
const ppSearchHidden = LOCAL_KCI ? () => false : ppHidden;
// what was chosen, drawn, and its place in the history
function ppGo(cIn, added) {
  if (beside()) { afterSheet(() => ppGo(cIn, added)); return; }
  if (stepping()) return;   // (a step back still on its way: it draws what is chosen by then)
  const st = history.state || {}, now = isNarrow(navNow());
  if (st.narrow && (!now || st.narrow === narrowIn(navNow()).join('|'))) { stepBack(() => ppGo(cIn)); return; }   // (as wide as before: the place kept for that)
  noteScroll(); ppHow = now && st.nav && (added || !isNarrow(st.nav)) ? 'narrow' : 'view';
  renderPapers(cIn); nav(ppHow); ppHow = '';
}
// an order, a kind or a journal chosen above the list: shown at once, the answer follows — the same while the first answer
// is still awaited (the frame drawn then has these buttons too)
function ppPick(t, cIn) {
  const cols = t.closest('.law-cols');
  const pick = (sel, b) => { if (cols) for (const x of cols.querySelectorAll(sel)) { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); } };
  const sort = ['new', 'cited'].includes(S.ks) ? S.ks : 'rel', kind = S.pk ?? 'ARTICLE';
  const go = () => ppGo(cIn);
  const ks = t.closest('[data-ks]'); if (ks) { if (ks.dataset.ks !== sort) { pick('[data-ks]', ks); S.ks = ks.dataset.ks; go(); } return true; }
  const nk = t.closest('[data-nk]');
  if (nk) {
    const k = nk.dataset.nk, n = narrowedTo(), set = (x) => { S.nar = { ...n, q: (S.pq || '').trim(), ...x }; go(); };
    if (k === 'open') { nk.classList.toggle('on', !n.open); nk.setAttribute('aria-pressed', !n.open); set({ open: !n.open }); }
    else if (k === 'mine') { if (OPEN) return true; nk.classList.toggle('on', !n.mine); nk.setAttribute('aria-pressed', !n.mine); set({ mine: !n.mine }); }
    else if (k === 'word') return true;
    else if (k === 'years') { if (nk.value === 'own') ownYears(nk, n.years || '', (years) => set({ years })); else if (nk.value !== (n.years || '')) set({ years: nk.value }); }
    else if (k === 'kind') { if (nk.value !== kind) { S.pk = nk.value; S.pj = ''; go(); } }
    else { if (k === 'reset') S.ks = 'rel'; if (k === 'reset' || !ppArt(kind)) S.pk = 'ARTICLE'; S.pj = ''; set({ years: '', open: false, mine: false, words: [] }); }   // (초기화 · 조건 풀기)
    return true;
  }
  const off = t.closest('[data-off]')?.dataset.off, jp = off?.[0] === 'j' ? off.slice(1) : t.closest('[data-jpick]')?.dataset.jpick;
  if (jp !== undefined) {
    if (!jp && !S.pj) return true;
    ppJournal(jp);
    const on = pfind.facetKeys(S.pj);
    for (const x of cols.querySelectorAll('[data-jpick]')) { const is = x.dataset.jpick ? on.includes(pfind.facetKey(x.dataset.jpick)) : !S.pj; x.classList.toggle('on', is); x.setAttribute('aria-pressed', is); }
    go(); return true;
  }
  if (off) {
    const n = narrowedTo();
    S.nar = { ...n, words: n.words.filter((w) => 'w' + w !== off) }; go(); return true;
  }
  return false;
}
// a word entered beside the answer: one more that its papers must hold (a letter alone is in no index: not taken)
function ppWord(e, cIn) {
  e.preventDefault();
  const inp = $('input', e.target), w = inp.value.split(/\s+/).filter((x) => papers.norm(x).length > 1).join(' '), n = narrowedTo(), words = n.words || [];
  if (!w || words.includes(w)) return;
  inp.value = ''; if (!finePointer()) inp.blur();   // (the keyboard goes: the answer is under it)
  S.nar = { ...n, q: (S.pq || '').trim(), words: [...words, w] }; ppGo(cIn, true);
}
// the first and the last year, given by hand in the place of the list of years: taken once both are there (no last one: until now)
function ownYears(sel, now, take) {
  const f = el('form', 'pp-own'), [y0, y1] = now.includes('-') ? now.split('-') : ['', ''];
  f.innerHTML = [['시작 연도', y0, new Date().getFullYear() - 6], ['끝 연도', y1, new Date().getFullYear()]].map(([name, y, hint]) => `<input inputmode="numeric" maxlength="4" autocomplete="off" aria-label="${name}" value="${y}" placeholder="${hint}">`).join('<span>–</span>');
  sel.value = now; sel.replaceWith(f);
  const both = [...f.querySelectorAll('input')], [from, to] = both;
  let done = false;
  const end = (left) => {
    if (done) return; done = true;
    const years = [from.value, to.value || to.placeholder].filter((y) => /^(?:19|20)\d\d$/.test(y)).sort();
    const at = f.contains(document.activeElement); f.replaceWith(sel); if (at) sel.focus({ preventScroll: true });
    if (!left && years.length === 2 && years.join('-') !== now) take(years.join('-'));
  };
  f.oninput = (e) => { if (e.target.value.length < 4) return; if (e.target === to) end(); else { to.focus(); to.select(); } };
  f.onkeydown = (e) => { if (['Enter', 'Escape'].includes(e.key)) { e.preventDefault(); end(e.key === 'Escape'); } };
  f.addEventListener('focusout', (e) => { if (!f.contains(e.relatedTarget)) end(); });
  from.focus(); from.select();
}
// the choice holding the cursor (an order, a kind, the years, a journal, an issue), given it again once its row is drawn anew — one let go of: the next
function ppHeld(box) {
  const at = document.activeElement, k = at && box.contains(at) && ['ks', 'nk', 'jpick', 'off', 'ji'].find((x) => at.dataset[x] !== undefined);
  if (!k) return () => {};
  const was = at.dataset[k];
  return () => { const all = [...box.querySelectorAll(`[data-${k}]`)]; (all.find((x) => x.dataset[k] === was) || (k === 'off' && (all[0] || $('[data-nk="kind"]', box))))?.focus?.({ preventScroll: true }); };
}
async function paperResults(cIn, cols, c, q, live, held) {
  const how = ppHow, kind = S.pk ?? 'ARTICLE', sort = ['new', 'cited'].includes(S.ks) ? S.ks : 'rel';
  // what is there stays, faded, until the answer is drawn (a new question too: never a frame of an empty list between two)
  const was = c.querySelector(':scope > .pp-res');
  if (was) {
    was.classList.add('pp-stale', 'is-stale');
    if (c.dataset.kq !== q) { c.dataset.kq = ''; for (const x of c.children) x.classList.add('is-stale'); staleAsked(cols); }
  }
  else {
    c.dataset.kq = '';
    setAsked(cols, q);
    const told = $('.law-told', cols);
    told.innerHTML = ppToldHtml(kind, '', '<span class="pp-src">검색 중…</span>');
    c.innerHTML = `<section class="pp-res pp-kci" aria-label="논문">${ppBarHtml(sort, false, kind)}<div class="list law-list kci-list pp-klist"><p class="none">검색 중…</p></div></section>`;
    const first = $(':scope > .pp-res', c); told.onclick = told.onchange = first.onclick = (e) => { ppPick(e.target, cIn); };
    told.onsubmit = (e) => ppWord(e, cIn);
    paintSteps();
  }
  // still typing: the servers are asked only once the words have stood PP_STAND since the last letter (Enter asks at once),
  // and only if the box still says them
  if (how === 'typing' && navigator.onLine && !await boxRests(q, PP_STAND, live)) return;
  const { raw = false, near } = narrowedTo(), o = await ppNarrowed(kind);
  if (!live()) return;
  const got = await paperAsk(q, live, { kind, sort, journal: S.pj || '', o, raw, near, how });
  if (!live()) return;
  if (!got.v.shown.length) got.calm = ppCalm(cols);   // (a list as it was left, reached by going back, keeps its places)
  ppPaint(cIn, cols, c, q, got, live);
  const { v } = got, y = cIn.scrollTop, res = $(':scope > .pp-res', c);
  if (!held || held.n <= v.shown.length) return;
  while (v.shown.length < held.n && (await res._further(held.n - v.shown.length))?.length);
  if (live() && Math.abs(cIn.scrollTop - y) < 2) cIn.scrollTop = held.y;
}
// (what narrows the list is one line to scroll through on a narrow screen, a column on a wide one: the journal or the year chosen is brought into sight)
function inSight(told) {
  const on = told.querySelector('.pp-facet > .pp-fc.on'); if (!on) return;
  requestAnimationFrame(() => {
    const line = on.closest('.pp-fcs'), side = on.closest('.law-side'), [x, l, s] = [on, line, side].map((b) => b.getBoundingClientRect());
    if (x.right > l.right - 20 || x.left < l.left) line.scrollLeft += x.left - l.left - Math.max(0, (l.width - x.width) / 2);
    if (x.bottom > s.bottom || x.top < s.top) side.scrollTop += x.top - s.top - s.height / 2;
  });
}
// a question asked of every source of papers at once, waited for until the quick ones have answered: its feed, its view and
// the journals (null: another question came meanwhile); named: the journal the question itself names. 논문 and 전체 ask here, so what one has fetched the other shows
async function paperAsk(q, live, { kind = 'ARTICLE', sort = 'rel', journal = '', o = {}, raw = false, near, how = '' } = {}) {
  if (!worded(q)) return null;
  if (OPEN && !raw) q = cases.caseQuery(q) || laws.courtQuery(q)?.no || q;   // (a citation written out: the papers on its number)
  // Start direct searches as soon as device preferences are ready.
  const directory = kciq.journals().catch(() => []);
  kciHiddenReady().catch(()=>{});
  const wait = (ms) => Promise.race([directory, new Promise((ok) => setTimeout(() => ok([]), ms))]);
  const asks = !journal && !raw && pfind.mayNameHouse(q);
  const [jl] = await Promise.all([journal ? directory : wait(asks || o.words ? 2500 : 120), KH.local]);
  const said = asks ? await pfind.journalQuestion(q, jl) : null, named = said?.name ? said : null;
  if (!live()) return null;
  if (said) q = said.q;
  if (named) journal = named.name + (named.pub ? '\u0001' + named.pub : '');
  pfind.setPeople(ppPeople());   // (a name among the words is taken for a person's when the app knows it for one)
  const f = pfind.feed(q, kind, raw, near), v = pfind.view(f, sort, journal, jl, o);
  if (how) v.reset();   // asked or chosen now: drawn anew (going back shows it as it was left)
  if (!v.j && ['push', 'typing'].includes(how)) f.facet = null;
  v.start();
  shared.fgUntil = Math.max(shared.fgUntil, Date.now() + 4000);   // (the shelf's own lookups in the background wait while this is answered)
  await v.settle(PP_WAIT, 1, 850);
  // nothing holds every word ('김대인 공법상 계약'): is a word someone's name? if so, their papers on the rest, waited for too
  if (live()) {
    const probe = v.probe();
    if (!v.shown.length && !v.avail(ppSearchHidden).length && await Promise.race([probe, new Promise((ok) => setTimeout(() => ok(false), 320))]) && live()) await v.settle(220, 1, 440);
  }
  return live() ? { f, v, jl, named } : null;
}
// the people this app knows by name: the owner, and the authors its shelf's papers are named by (저자_제목: 홍길동·김철수_…)
function ppPeople() {
  const out = new Set(research.ME ? [research.ME] : []);
  for (const f of liveFiles()) {
    if (isDoc(f) || !hasAuthor(f.name)) continue;
    for (const p of naming.filedBy(f.name)[0].split(/[\s·ㆍ,]+/)) { const n = p !== '외' && naming.personName(p); if (n) out.add(n); }
  }
  return [...out];
}
// the index's journals by name, for a tap on a paper's journal (its own list, by issue): only when the name tells which one
function ppJournalOf(jl) {
  const m = new Map();
  for (const j of jl || []) { const k = pfind.jkey(j[0]); if (k) m.set(k, [...(m.get(k) || []), j]); }
  return (r) => {
    const l = m.get(pfind.jkey(r.journal));
    if (!l) return null;
    if (['법학연구','법학논총'].includes(pfind.jkey(r.journal))) {
      const exact = l.filter(j => r.sere && j[3] ? j[3] === r.sere
        : r.publisher && !/^(?:부설)?법학연구[소원]$/.test(r.publisher) && j[1] === r.publisher);
      return exact.length===1 ? exact[0] : null;
    }
    if (l.length === 1) {
      // A sole local issue list need not be this university's namesake journal.
      const university = name => papers.norm(name || '').match(/^(.+?)대학교/)?.[1];
      const a = university(r.publisher), b = university(naming.publisherOf(...l[0]));
      return a && b && a !== b ? null : l[0];
    }
    const p = papers.norm(r.publisher), hit = p ? l.filter((j) => papers.norm(j[1]) === p) : [];
    return hit.length === 1 ? hit[0] : null;
  };
}
// (a mouse can point at a journal's name and its issue in a row; on a touch screen they are plain text, and the paper's sheet has the
// buttons to both — a tap meant for the paper never lands on a name 15 px tall)
const finePointer = () => matchMedia('(pointer: fine)').matches;
// the words of a question as a text may have them: without the particle typed after one; a longer one spaced otherwise too
const wordsOf = (q) => [...new Set(String(q || '').split(/\s+/).map((w) => kciq.bare?.(w) || w).filter((w) => w.length > 1))];
const written = (w) => (/^[가-힣]{4,}$/.test(w) ? [...w].join('\\s?') : w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
function paperExcerpt(text, query, before = 23, fill = 118) {
  const words = wordsOf(query).slice(0, 6).sort((a, b) => b.length - a.length), re = words.length && new RegExp(`(${words.map(written).join('|')})`, 'gi');
  const hits = re ? [...text.matchAll(re)].map((m) => ({ i: m.index, end: m.index + m[0].length, w: m[0].replace(/\s/g, '').toLowerCase(), from: Math.max(0, m.index - before) })) : [], seen = {};
  for (const h of hits) seen[h.w] = (seen[h.w] || 0) + 1;
  // (where most of the words stand together; else where the one it says least stands)
  for (const h of hits) { const at = new Set(hits.filter((x) => x.i >= h.from && x.end <= h.from + 118).map((x) => x.w)); h.n = at.size - Math.min(...[...at].map((w) => seen[w])) / 1e4; }
  // (from a word's head, and early enough to fill two lines — 전체's one line only begins near the word; what is over them the screen cuts)
  const at = Math.max(0, Math.min(hits.sort((a, b) => b.n - a.n || a.i - b.i)[0]?.from || 0, text.length - fill)), start = at && text.lastIndexOf(' ', at) + 1;
  const part = text.slice(start, start + 240);
  const html = re ? part.split(re).map((s, i) => (i % 2 ? `<mark>${esc(s)}</mark>` : esc(s))).join('') : esc(part);   // (every word asked, wherever it stands)
  return (start ? '… ' : '') + html;
}
// the words asked for that a paper's title does not say and its abstract does
function saidBelow(r, q) {
  const t = papers.norm(r.t), ab = papers.norm(r.ab);
  return wordsOf(q).filter((w) => ab.includes(papers.norm(w)) && !t.includes(papers.norm(w)));
}
// the keywords of a paper that have what neither its title nor its abstract says
function inKeywords(r, q) {
  const said = papers.norm(r.t + ' ' + (r.ab || '')), ws = wordsOf(q).map(papers.norm).filter((w) => w && !said.includes(w));
  return (r.kw || []).filter((k) => ws.some((w) => papers.norm(k).includes(w))).slice(0, 3);
}
// (brief: a row of 전체 — of its abstract one line, and only where that says why it is here)
// a paper not on this shelf yet: ＋ 책장 — one press looks for its openly posted PDF and puts it on the shelf (app-paper-sheet.js:
// shelfPut). A paper on the shelf carries 내 책장 instead, and keeps only the way to open its file.
const ppPutHtml = (r) => OPEN ? '' : `<span class="pp-put"><button type="button" class="pp-putb" data-shelf-put="${r.n}" aria-label="책장에 담기${r.t ? ': ' + esc(papers.mainTitle(r.t)) : ''}">＋ 책장</button></span>`;
function ppRow(r, shelf, jOf, kind, q = ppAsked(S.pq), brief = false) {
  const mine = matchingFile(shelf,r);
  const who = r.a.length > 3 ? r.a.slice(0, 3).join('·') + ' 외' : r.a.join('·');
  const x = { journal: r.journal, v: r.v, i: r.i, y: r.y, m: r.m }, iss = unbroken(kciIssue(x)), when = kciWhen(x);
  // (its journal and its issue, where a mouse can point at them; the issue only where the index of this device has it)
  const art = !r.kind || r.kind === 'ARTICLE', jj = art && r.journal && finePointer() ? jOf(r) : null, own = jj && r.parts.idx;
  const to = (text, more = '') => `<i class="pp-jn" role="link" tabindex="0" data-jn="${esc(jj[0])}" data-jp="${esc(jj[1] || '')}"${more}>${esc(text)}</i>`;
  const jn = !art || !r.journal ? '' : jj ? to(r.journal) : esc(r.journal);
  const no = iss && own?.y && (own.v || own.i) ? to(iss, ` data-jy="${esc(own.y)}" data-ji="${esc(kciq.issueKey(own))}"`) : esc(iss);
  const where = art ? [jn + esc(kciHouse(r)) + (iss ? (jn ? ' ' : '') + no : '')] : [kind === '' ? esc(r.kindName || '') : '', esc(r.publisher || '')];
  const meta = byLine(who, [...where, when && `<span class="pp-when">${esc(when)}</span>`]);
  // (KCI 등재 · 등재후보 only where an answer said so of the journal: a bare 'KCI' would read as that standing, and it only
  // meant that KCI's record had come back)
  const grade = art ? pfind.gradeOf(r) : '';
  const badges = `${grade ? ` <em class="pp-kcib">${esc(grade)}</em>` : ''}${mine ? ' <em class="pp-mine">내 책장</em>' : ''}${r.c ? ` <em class="pp-cited">피인용 ${r.c}</em>` : ''}`;
  const why = brief ? saidBelow(r, q) : [];
  const kw = inKeywords(r, q).map((k) => paperExcerpt(k, q)).join(', ');
  const ab = [kw && '주제어 ' + kw, /\p{L}/u.test(r.ab || '') && (!brief || why.length) && (brief ? paperExcerpt(r.ab, why.join(' '), kw ? 0 : 9, 0) : paperExcerpt(r.ab, q))].filter(Boolean).join('\u00a0· ');
  // (즐겨찾기 beside the row, worked out here: a row drawn again — repaint — keeps it as it stands)
  const fx = favX(r), fk = favOf(fx), key = fk || favKey(fx);
  // (the title is a button of its own, and the journal and issue are links beside it: what can be pressed is never nested in
  // a button that can be pressed — HTML allows a button no content that is itself focusable. The row body is one .lrow; its
  // first data attribute stays the row's own number, which the beside panel and these keys go by.)
  return `<div class="kci-item${key ? '' : ' no-x'}" data-row="${r.n}"><div class="lrow pp-row" data-pr="${r.n}" tabindex="-1"><button type="button" class="pp-go"><b>${titleHtml(r.t, badges)}</b></button>${r.reading ? `<span class="pp-read">${esc(r.reading)}</span>` : ''}<span${ab ? '' : ' class="lrow-end"'}>${meta}</span>${ab && `<span class="pp-ab lrow-end">${ab}</span>`}</div>${mine ? '' : ppPutHtml(r)}${paperShortcut(r,mine,true)}${key ? favBtn(key, !!fk, r.t) : ''}</div>`;
}
// a row pressed: its bookmark, or the paper (false: the press was for something else in the list)
function ppPress(t, f) {
  const fb = t.closest('[data-fav]'), pr = t.closest('[data-pr]'), sb = t.closest('[data-shelf-put]');
  if (sb) { const r = f.pool.recs[Number(sb.dataset.shelfPut)]; if (r) shelfPut(sb, ppKci(r)); return true; }   // (＋ 책장: the paper of this row)
  if (!fb && !pr) return false;
  const r = f.pool.recs[Number(fb ? fb.closest('[data-row]')?.dataset.row : pr.dataset.pr)];
  if (r && fb) favPress(fb, favX(r));   // (its row stays as it is)
  else if (r) { openCheckedPdf(r, pr); openPaper(r); }
  return true;
}
// An upload changes shelf membership without changing the query or record version.
// Preserve the result, its focus and the favourite button while replacing just the shortcut.
function syncPaperShelf(list, records) {
  const shelf = shelfTitles();
  for (const row of list.querySelectorAll(':scope > .kci-item[data-row]')) {
    const r = records[Number(row.dataset.row)];
    if (!r) continue;
    const mine = matchingFile(shelf, r), old = row.querySelector(':scope > .pp-direct');
    if (old?.dataset.open === mine?.id) continue;
    const button = row.querySelector(':scope > [data-pr]');
    if (!button) continue;
    const badge = button.querySelector('.pp-mine');
    if (mine && !badge) { const b = button.querySelector('b'); b.insertBefore(el('em', 'pp-mine', '내 책장'), b.querySelector('.pp-cited')); }
    if (!mine) badge?.remove();
    const focused = old?.contains(document.activeElement);
    old?.remove();
    const put = row.querySelector(':scope > .pp-put');
    if (mine) { put?.remove?.(); row.querySelector(':scope > .pp-putmsg')?.remove?.(); }   // (on the shelf now: ＋ 책장 and what it said go)
    (mine ? button : put || button).insertAdjacentHTML('afterend', (!mine && !put ? ppPutHtml(r) : '') + paperShortcut(r, mine, true));
    if (focused) (row.querySelector('[data-open], .pp-direct a, [data-shelf-put]') || button).focus({preventScroll:true});
  }
}
// Identify the partial archive independently of the title API, even
// when other sources filled the first screen before the latter answered.
function ppScope(v, onScreen) {
  if (OPEN) return '';
  const ok = b => v.state(b)?.state === 'ok';
  const zero = b => { const s = v.state(b); return !!s && s.state === 'ok' && s.total === 0; };   // (answered with none: left out of the line, named on its hover)
  const a = ['nanet', 'idx'].filter(b => ok(b) && (!onScreen.size || onScreen.has(b)) && !zero(b)).map(b => pfind.NAMES[b]);
  const wait = v.srcs.some(s=>s.state==='busy'), out = ppOutAll(v);
  if (v.srcs.some(s=>s.base==='kci' && s.state==='delayed')) a.push('KCI 늦어짐');
  else if (ok('kci') && !zero('kci')) a.push('KCI');
  if (out) a.push(navigator.onLine===false ? '오프라인' : out+' 빠짐');   // (why is said under the list: ppTrouble)
  if (wait) a.push('더 검색 중');
  if (a.length) return a.join(' · ');
  return ['nanet', 'idx', 'kci'].some(ok) || wait || out ? '' : '자료원에 연결하지 못했습니다';
}
// (every source heard from, with what it answered — the ones the line leaves out included: the line's hover)
function ppScopeTitle(v) {
  const parts = ['nanet', 'idx', 'kci'].filter((b) => v.state(b)?.state === 'ok').map((b) => `${pfind.NAMES[b]} ${Number(v.state(b).total || 0).toLocaleString()}편`);
  return parts.length ? parts.join(' · ') : '';
}
// (this device's index, all there is to ask on 0128.kr/search, or a file of it that the question needed)
const noIndex = (v) => !!v.f?.thin || v.srcs.some((s) => s.base === 'idx' && s.state === 'err');
const answered = (v, b) => (OPEN || b === 'idx' ? !noIndex(v) && v.state('idx')?.state === 'ok' : b ? v.state(b)?.state === 'ok' : v.srcs.some((s) => s.state === 'ok'));
// the sources that could not be asked, by name; (full) those whose use for today is up
const ppOut = (v, full = false) => ['nanet', 'kci', 'idx'].filter((b) => { if (b === 'idx') return !full && noIndex(v); const s = v.state(b); return s?.state === 'err' && (b === 'kci' || !pfind.refused(s.err)) && (s.err?.code === 'busy') === full; }).map((b) => pfind.NAMES[b] + (b === 'idx' && v.state(b)?.state === 'ok' ? ' 일부' : '')).join('\u2060·');
const ppOutAll = (v) => [ppOut(v), ppOut(v, true)].filter(Boolean).join('·');
// (rows: papers are on screen, though no source has answered this time; lib: 국회도서관 is among those not asked)
function ppTrouble(v, rows = false) {
  const na = v.state('nanet'), e = na && na.state === 'err' ? na.err : null;
  if (!navigator.onLine || e?.code === 'offline') {
    if (OPEN && answered(v)) return null;
    const why = navigator.onLine ? '서버에 닿지 않' : '인터넷에 연결되지 않';
    return { offline: true, lib: true, text: rows && ['nanet', 'kci'].some((b) => answered(v, b)) && !OPEN ? `${why}습니다 · 앞서 검색한 결과만 보여 드립니다` : answered(v, 'idx') ? `${why}아 ${pfind.NAMES.idx}에서만 검색했습니다` : rows ? '받아 둔 논문만 표시합니다' : unreached('검색할 수 있습니다', '검색해 보세요') };
  }
  const far = ppOut(v), full = ppOut(v, true);
  const text = [far && `${far}에 닿지 않아 빠졌습니다`, full && `${full}${/관$/.test(full) ? '은' : '는'} 오늘 이용량이 다 차서 빠졌습니다 · 자정 뒤 다시 포함됩니다`].filter(Boolean).join(' · ');
  return text ? { text, lib: !!e && !pfind.refused(e) } : null;
}
const ppCommon = (v) => v.srcs.some((s) => s.common) && !v.srcs.some((s) => s.total);
// why no paper is shown, when it is not that there is none ('': there is none, as far as every source says). 전체 says it too
function ppWhyNone(v) {
  const any = (f) => v.srcs.some(f), off = ppTrouble(v);
  return off?.offline ? (answered(v, 'idx') ? '검색 결과가 없습니다 · ' : '') + off.text : !answered(v) ? '지금은 논문 자료에 닿지 않습니다' : ppCommon(v) ? '너무 흔한 낱말입니다' : noIndex(v) || any((s) => s.state === 'err' || s.state === 'delayed') ? '일부 미확인' : '';
}
// the question is a person (a paper here was written by someone of exactly that name, pfind's view.who): a card to the
// researcher's page, with where they are and how many papers KCI holds by them once KCI has said
function ppWho(v) {
  const who = v.who;
  if (OPEN || !who) return '';
  const card = ppWhoInfo(v);
  return `<div class="pp-wholine"><button type="button" class="pp-who pp-card" data-who="${esc(who)}" data-aid="${esc(card.id)}"><b>${esc(who)}</b><span class="pp-cardm">${esc(card.meta)}</span><span class="pp-cardgo">연구자 ${card.pick ? '선택' : '정보'} ›</span></button></div>`;
}
function ppWhoInfo(v) {
  const ids = new Set(), affiliations = new Set();
  for (const r of v.f.pool.recs) {
    const id = r.parts.nanet?.raw?.ids?.[v.who], aff = r.affOf?.[v.who];
    if (id) ids.add(id);
    if (aff) affiliations.add(aff);
  }
  // When a later source reveals namesakes, use the existing author picker.
  if (ids.size > 1 || v.namesakes) return { id: '', meta: '동명이인', pick: true };
  if (affiliations.size > 1) return { id: '', meta: '' };
  return { id: [...ids][0] || '', meta: [...affiliations][0] || '' };
}
// the question is a journal's very name (one this device's index knows, and only one of that name): a card to its own list,
// issue by issue, above its papers
function ppJournalCard(q, jl, v, named) {
  const k = papers.norm(named ? named.name : q);
  if (!named && (v.j || v.who || k.length < 2)) return '';
  const hit = (jl || []).filter((j) => pfind.jkey(j[0]) === k && (!named?.pub || j[1] === named.pub));
  if (named ? !hit.length : hit.length !== 1) return '';
  const [name, pub] = hit[0], sc = v.f.scope, year = sc ? sc.year || v.shown[0]?.y || '' : '';   // (an issue asked for: the year it is of)
  return `<div class="pp-wholine"><button type="button" class="pp-card pp-jcard" data-jn="${esc(name)}" data-jp="${esc(pub || '')}" data-jy="${esc(year)}"><b>${esc(name)}</b><span class="pp-cardm">${esc(pub || '')}</span><span class="pp-cardgo">호별로 보기 ›</span></button></div>`;
}
// a paper opens the richest sheet there is: KCI's when its KCI id is known, else 국회도서관's record as one
// (with what the others know of it: 국회도서관's keywords and its record's page, each author's affiliation as KCI gave it)
const ppKci = (r) => ({ id: r.kci || '', o: r.o || '', t: r.t, a: r.a || [], journal: r.journal || '', publisher: r.publisher || '', sere:r.sere || '', y: r.y || '', m: r.m || '', v: r.v || '', i: r.i || '', fp: r.fp || '', lp: r.lp || '',
  open: !!(r.open && r.kci), c: r.c || 0, doi: r.doi || '', ab: r.ab || '', affs: r.affs || [], affOf: r.affOf || null, kw: r.kw || [],
  nanet: (r.parts.nanet && r.parts.nanet.raw && r.parts.nanet.raw.page) || '',
  links: [], fx: favX(r) });
// back: where the sheet was opened from (a researcher's page) — its ‹ goes there again
function openPaper(r, back) {
  const na = r.parts.nanet && r.parts.nanet.raw;
  if (!r.kci && na) { ppRows.set(na.id + ':' + na.kind, na); paperSheet(na, back, favX(r)); return; }
  kciSheet(ppKci(r), back);
}
function ppPaint(cIn, cols, c, q, got, live) {
  const { f, v, jl, named } = got;
  const refocus = ppHeld(cols), kind = v.f.kind, sort = v.sort, art = ppArt(kind), told = $('.law-told', cols);
  if (c.dataset.kq !== q) {   // (once per question: a sort, a kind or a journal leaves what is under the list as it is)
    c.dataset.kq = q;
    c.innerHTML = `<section class="pp-res pp-kci" aria-label="논문"></section><section class="nr-sec" hidden></section>${elsewhereRow(q)}`;
    setAsked(cols, q);
  }
  // 국회입법조사처's reports whose titles hold the words (nars.js, loaded on first use; nothing found: nothing shown) — no papers,
  // so only where every kind is asked for
  const nr = $(':scope > .nr-sec', c);
  if (kind) { if (nr.dataset.on) nr.outerHTML = '<section class="nr-sec" hidden></section>'; }
  else if (!nr.dataset.on) {
    nr.dataset.on = '1';
    pfind.narsSection(nr, q, { upload, toast, live: () => S.view.kind === 'papers', mine: (t) => shelfTitles().get(papers.norm(papers.mainTitle(t))) });
  }
  const res = $(':scope > .pp-res', c), token = {};
  if (res._unhear) res._unhear();
  res._token = token;
  res.classList.remove('pp-stale', 'is-stale');
  // (the index, which counts the journals over its whole answer, still at it: their row stands empty and is filled then — the
  // few papers here would name other journals, in another order)
  if ((f.facetOf || '') !== v.nk) { f.facet = null; f.facetOf = v.nk; }   // (narrowed otherwise: other journals, other numbers)
  const telling = () => art && !named && !f.facet?.length && v.srcs.some((s) => s.base === 'idx' && s.state === 'busy');
  if (!f.facet?.length && !telling()) f.facet = pfind.journalsOf(f, ppSearchHidden);
  const at = (e) => v.js.includes(pfind.facetKey(e.name)), counted = (name) => pfind.journalCounts(f, ppSearchHidden).get(pfind.facetKey(name))?.n || 0;
  // (a few to tap, the one chosen always among them; all of them by the button beside. A journal the question names: no others)
  const journals = () => (!art || named ? [] : (f.facet || []).filter((e, i) => i < PP_CHIPS || at(e)).concat(ppJournals().filter((name) => !f.facet?.some((e) => pfind.facetKey(e.name) === pfind.facetKey(name))).map((name) => ({ name, n: counted(name) }))));
  const allJournals = () => pfind.journalsOf(f, ppSearchHidden, v, 1);
  let facet = journals();
  const rows = v.shown.filter((r) => !ppSearchHidden(r));
  if (rows.length < pfind.PAGE) rows.push(...v.next(pfind.PAGE - rows.length, ppSearchHidden));
  const jOf = ppJournalOf(jl);
  let trouble = ppTrouble(v, !!rows.length);
  const waiting = () => v.waiting;
  const delayed = () => v.srcs.some((s) => s.state === 'delayed');
  const drawn = new Map();   // the papers on screen, each with what it knew when drawn (one that learns more is drawn again)
  const onScreen = () => { const s = new Set(); for (const r of drawn.keys()) for (const b of r.srcs) s.add(b); return s; };
  const atPaint = new Set(v.srcs.filter((s) => s.state === 'ok').map((s) => s.id)), lateFrom = new Set();
  let lastG = null, late = null, lateN = 0, busy = false;
  // rows in the view's order, a line above each group after the first (여기부터 비슷한 논문 …)
  const rowsHtml = (list) => {
    const shelf = shelfTitles();
    return list.map((r) => {
      const g = v.g(r), prev = lastG === null ? '' : v.label(lastG);
      let lab = v.label(g);
      if (!lab && prev) lab = v.who ? `${v.who}의 글` : '논문';   // (back to the first group after a later one, as a late answer may bring)
      drawn.set(r, {ver:r.ver, grade:pfind.gradeOf(r)}); lastG = g;
      return (lab && lab !== prev ? `<div class="pp-div">${esc(ppGroupLine(v, g, lab))}</div>` : '') + ppRow(r, shelf, jOf, kind);
    }).join('');
  };
  // ('1편 · 비슷한 논문 29편': the question's own papers and the widened ones, said apart — v.countLine)
  const countText = () => { const k = v.count(ppSearchHidden); return k.n ? (typeof v.countLine === 'function' ? v.countLine(ppSearchHidden) : `${k.n.toLocaleString()}편${k.more ? '+' : ''}`) : waiting() || delayed() || v.srcs.some(s=>s.state==='err') || k.more ? '' : '0편'; };   // (why there is none is said in the list and the line above it)
  // (nothing as typed, asked again as it was meant: '‘헌법재판소’로 찾았습니다')
  const fixLine = () => (v.fixed ? `<p class="pp-split pp-fix" role="status">${esc(v.fixed.text)} · <button type="button" class="law-eg" data-raw>입력한 대로 검색</button></p>` : '');
  const nameLine = () => { const nn = typeof v.nameNote === 'function' ? v.nameNote() : null; return nn ? `<p class="pp-split pp-nn">${esc(nn.text)} · <button type="button" class="law-eg" data-unsplit>${esc(nn.again)}</button></p>` : ''; };
  // (a person's papers are read newest first, a few pages at a time: while there are older ones, nothing found is not 'none')
  const LATE = 'KCI 응답이 늦어지고 있습니다';
  const empty = () => (trouble?.offline ? (answered(v, 'idx') ? nothing() + ' · ' : '') + trouble.text : delayed() ? LATE : !answered(v) && !waiting() ? '조회하지 못했습니다 · 검색을 눌러 다시 해 주세요' : nothing() + (trouble ? ` · ${trouble.text}` : ''));
  const nothing = () => (unmet() ? (v.hasMore(ppSearchHidden) ? '고른 조건에 맞는 논문을 아직 찾지 못했습니다' : '고른 조건에 맞는 논문이 없습니다') : v.who && v.topic ? (v.hasMore(ppSearchHidden) ? `${v.who}의 최근 글 가운데에는 ‘${v.topic}’에 관한 글이 없습니다 · 예전 글은 아래에서 더 검색해 보세요`
    : `${v.who}의 글 가운데 ‘${v.topic}’에 관한 글을 찾지 못했습니다`)
    : ppCommon(v) ? '너무 흔한 낱말입니다' : '검색 결과가 없습니다');
  // nothing found, and a word of the question could be a person's name not yet known for one: offered as that person's papers
  // on the rest ('김대인의 글에서 공법상 계약 찾기')
  const unmet = () => (v.nk || (v.j && !named) || !ppArt(kind)) && !shownN() && v.srcs.some((s) => s.state === 'ok');   // (an answer came, with none of what was chosen)
  const hintHtml = () => { if (unmet()) return '<p class="pp-split"><button type="button" class="law-eg" data-nk="">조건 풀기</button></p>'; const h = !trouble?.lib && !delayed() && v.hint(); return h ? `<p class="pp-split"><button type="button" class="law-eg" data-split="${esc(h.who)}">${esc(h.who)}의 글에서 ${esc(h.topic)} 검색</button></p>` : ''; };
  const shownN = () => v.shown.filter((r) => !ppSearchHidden(r)).length;
  // (no count to give — a person's papers on a topic are picked from their list as it is read — is no '0 / 0')
  const moreText = () => { const n = Math.max(v.count(ppSearchHidden).n, shownN()); return !shownN() && v.who && v.topic ? `${v.who}의 예전 글에서 더 검색` : n > shownN() ? `더 보기 · ${shownN().toLocaleString()} / ${n.toLocaleString()}` : '더 보기'; };
  const moreHtml = () => (v.hasMore(ppSearchHidden) ? `<button type="button" class="more">${esc(moreText())}</button>` : '');
  // none holding every word, the similar papers of a widened question shown: said above them — a person's papers on a topic,
  // none of theirs on it, as the empty screen says it; a name not yet known for a person's, with the offer of their papers
  const noneAbove = () => (v.count(ppSearchHidden).exact ? '' : v.who && v.topic ? nothing() : !trouble?.lib && v.hint() ? '모든 낱말이 든 논문은 찾지 못했습니다' : '');
  const aboveHtml = () => { const t = waiting() ? '' : noneAbove(); return t ? `<p class="none">${esc(t)}</p>${hintHtml()}` : ''; };
  const listHtml = rows.length ? aboveHtml() + rowsHtml(rows) : `<p class="none">${esc(waiting() ? '검색 중…' : empty())}</p>${waiting() ? '' : hintHtml()}`;
  const facetHtml = () => `<button type="button" ${ppOn(!v.j, 'pp-fc')} data-jpick="">모든 학술지</button>${facet.map((j) => `<button type="button" ${ppOn(at(j), 'pp-fc')} data-jpick="${esc(j.name)}"><span>${esc(pfind.facetLabel(j.name))}</span>${j.n ? ` <em>${j.n}</em>` : ''}</button>`).join('')}`;
  const allText = () => { const n = allJournals().length; return `학술지${n ? ` ${n}종` : ''}`; };
  const none = !rows.length && !waiting();   // (nothing found: no orders to choose among)
  const scopeHtml = () => (late ? `<span class="pp-src">${esc(late)}</span> <button type="button" class="pp-lateb" aria-label="${esc(late)} · 보기"><i>${lateN.toLocaleString()}편 더 </i>보기</button>` : `<span class="pp-src"${ppScopeTitle(v) ? ` title="${esc(ppScopeTitle(v))}"` : ''}>${esc(ppScope(v, onScreen()))}</span>`);
  const out = () => ppOutAll(v);
  ppTell(told, ppToldHtml(kind, countText(), scopeHtml(), facet.length || telling() ? `<div class="pp-js"><div class="pp-facet" role="group" aria-label="학술지">${facetHtml()}</div><button type="button" class="pp-fall" aria-haspopup="dialog" data-jall>${allText()}</button></div>` : '', out()));
  res.innerHTML = `${ppBarHtml(sort, v.hasCites(), kind, none)}
    ${fixLine()}${ppWho(v)}${nameLine()}${ppJournalCard(f.q, jl, v, named)}
    <div class="list law-list kci-list pp-klist">${listHtml}${moreHtml()}</div>
    <div class="pp-foot"></div>`;
  refocus();
  paintSteps();
  const list = $('.pp-klist', res);
  // (a tall screen sees what is under the list — 다른 곳에서 — while the answers are on their way: the list keeps
  // the rest of the screen until it has a page of papers, so those come in above the fold instead of pushing it down. The
  // room is kept under a short final list until the next question: given back, it would pull up what is under it)
  const hold = () => {
    if (!waiting()) { list.style.minHeight = ''; return; }
    if (!list.isConnected || list.querySelectorAll('.lrow').length >= pfind.PAGE) return;
    const want = Math.round(innerHeight - list.getBoundingClientRect().top + 24);
    if (want > list.offsetHeight) list.style.minHeight = want + 'px';
  };
  hold();
  if (v.j) inSight(told);
  // the line above the list: the sources whose papers are on screen — or, when papers came late that this page would show,
  // how many and from where, with 보기 (one line either way: what is below it does not move)
  const scope = () => {
    const sc = $('.pp-scope', told); if (sc) sc.innerHTML = scopeHtml();
  };
  // what could not be asked: under the papers shown, so that they never move for it (with none, the list's own line says it)
  const tellOut = () => {
    const t = list.querySelector('.lrow') ? [trouble?.text, !trouble?.offline && delayed() && LATE].filter(Boolean).join(' · ') : '', p = $('.pp-foot > .pp-note', res);
    if (!t) p?.remove(); else if (p) p.textContent = t; else $('.pp-foot', res).insertAdjacentHTML('afterbegin', `<p class="pp-note">${esc(t)}</p>`);
  };
  const word = () => { const w = $('.pp-word', told); if (w && !w.contains(document.activeElement)) w.hidden = !list.querySelector('.lrow') && !waiting(); };   // (nothing found: nothing to look in)
  tellOut(); word();
  const refresh = () => {   // what may change in place without moving a row: the count, the orders, the line above, the journals' numbers, 더 보기
    trouble = ppTrouble(v, !!list.querySelector('.lrow'));
    tellOut(); word();
    const n = $('.pp-n > .sec-n', told), now = ppNumber(countText(), out()); if (n && n.innerHTML !== now) n.innerHTML = now;
    const sg = $('.pp-sort', res);
    if (sg) {
      sg.hidden = !list.querySelector('.lrow') && !waiting();
      sg.parentElement.hidden = sg.hidden && !narrowedTo().open && !narrowedTo().mine;
      if (v.hasCites() && !sg.querySelector('[data-ks="cited"]')) sg.insertAdjacentHTML('beforeend', `<button type="button" data-ks="cited" ${ppOn(false)}>피인용</button>`);   // (citation counts came late)
    }
    scope();
    const fc = $('.pp-facet', told);
    if (fc && !f.facet?.length && !telling()) {   // (the one chosen may stand there alone meanwhile)
      f.facet = pfind.journalsOf(f, ppSearchHidden);
      if (!(facet = journals()).length) fc.parentElement.remove();
      else if (f.facet.length) { const back = ppHeld(told); fc.innerHTML = facetHtml(); back(); if (v.j) inSight(told); }
    }
    if (facet.length) {
      const all = $('.pp-fall', told); if (all) all.textContent = allText();
      const m = pfind.journalCounts(f, ppSearchHidden);
      for (const j of facet) { const x = m.get(pfind.facetKey(j.name)); if (x && x.n > j.n) j.n = x.n; }   // (kept, for coming back)
      for (const b of told.querySelectorAll('.pp-fc[data-jpick]')) { const e = b.querySelector('em'), j = facet.find((x) => x.name === b.dataset.jpick); if (e && j && j.n) e.textContent = j.n; }
    }
    tellWho();
    if (busy) return;
    // (a 더 보기 that comes only now is put below the rows while that place is out of sight: else it would push down what is
    // under the list as one reads it — the line above says what came, and 보기 draws it with its 더 보기)
    const old = list.querySelector(':scope > .more'), has = v.hasMore(ppSearchHidden);
    if (old && has) old.textContent = moreText(); else if (old) old.remove(); else if (has && (!list.querySelector('.lrow') || !endSeen())) list.insertAdjacentHTML('beforeend', moreHtml());
  };
  // the person's card as it is known by now. A name asked alone: no paper of the index says which of the people of that name
  // wrote it, so 국회도서관's list of researchers says whether there are several (with a topic, its author search has the numbers)
  const tellWho = () => {
    const wm = $('.pp-who', res); if (!wm) return;
    const card = ppWhoInfo(v);
    wm.dataset.aid = card.id; wm.querySelector('.pp-cardm').textContent = card.meta;
    if (v.topic || v.namesakes !== undefined) return;
    v.namesakes = false;
    papers.namesakes(v.who).then((many) => { v.namesakes = many; if (many && res._token === token && live()) tellWho(); }, () => {});
  };
  tellWho();
  const endSeen = () => list.getBoundingClientRect().bottom <= innerHeight;
  const append = (add) => {
    if (!add.length) return;
    const nn = list.querySelector(':scope > .none'); if (nn) { const t = waiting() ? '' : noneAbove(); if (t) nn.textContent = t; else nn.remove(); }
    // (the offer of a person's papers stays while none hold every word: the similar papers a widened question found come
    // under it — '오정민의 글에서 공법상 계약 찾기' is still the way to what was meant)
    const sp = list.querySelector(':scope > .pp-split'); if (sp && (v.count(ppSearchHidden).exact || !v.hint())) sp.remove();
    const at = list.querySelector(':scope > .more');
    const html = rowsHtml(add);
    if (at) at.insertAdjacentHTML('beforebegin', html); else list.insertAdjacentHTML('beforeend', html);
  };
  // the next papers, put under the rows; where one belongs above the last of them, the list is drawn again in its order, the
  // last row staying where it is on the screen
  const further = async (n) => {
    const had = [...v.shown];
    busy = true;
    const add = await v.more(n, ppSearchHidden);
    busy = false;
    if (res._token !== token || !live()) return null;
    repaint();
    if (had.every((r, i) => r === v.shown[i])) append(add);
    else {
      const end = [...drawn.keys()].at(-1), row = () => list.querySelector(`:scope > .kci-item[data-row="${end.n}"]`), y = row().getBoundingClientRect().top;
      for (const e of list.querySelectorAll(':scope > .kci-item, :scope > .pp-div')) e.remove();
      drawn.clear(); lastG = null;
      append(v.shown.filter((r) => !ppSearchHidden(r)));
      cIn.scrollTop += row().getBoundingClientRect().top - y;
    }
    lateNote(); refresh();
    return add;
  };
  res._further = further;
  // a paper on screen that a later answer told more of (KCI's 권호, month, 피인용, its title as KCI writes it): drawn again in
  // its place
  const repaint = () => {
    let shelf;
    for (const [r, prior] of drawn) {
      // Another result may confirm or contradict this journal's inferred standing.
      const grade = pfind.gradeOf(r);
      if (r.ver === prior.ver && grade === prior.grade) continue;
      drawn.set(r, {ver:r.ver, grade});
      const el = list.querySelector(`:scope > .kci-item[data-row="${r.n}"]`);
      if (el) el.outerHTML = ppRow(r, shelf ||= shelfTitles(), jOf, kind);
    }
  };
  // papers that came after the drawing and that a drawing made now would put on this page (above its last row, or filling
  // a short page): told on the line above, drawn in order only when 보기 is tapped
  const lateNote = () => {
    late = null;
    const have = [...drawn.keys()].filter((r) => !ppSearchHidden(r)), last = have[have.length - 1];
    if (busy || !last) return;
    const next = v.peek(pfind.PAGE, ppSearchHidden);
    const above = next.filter((r) => v.cmp(r, last) < 0), fill = have.length < pfind.PAGE ? next.slice(0, pfind.PAGE - have.length) : [];
    const add = new Set([...above, ...fill]);
    if (!add.size) {   // (papers for after this page, and no 더 보기 under it that could be put there unseen)
      const rest = v.left(ppSearchHidden).length;
      lateN = rest;
      if (rest && !list.querySelector(':scope > .more') && endSeen()) late = `논문 ${rest.toLocaleString()}편이 더 왔습니다`;
      return;
    }
    const from = ['kci', 'nanet', 'idx'].filter((b) => lateFrom.has(b) && [...add].some((r) => r.srcs.has(b))).map((b) => pfind.NAMES[b]);
    const what = above.length ? { rel: '관련 높은 ', new: '더 최근 ', cited: '더 많이 인용된 ' }[sort] : '';
    lateN = add.size; late = `${from.length ? from.join(' · ') + '에서 ' : ''}${what}논문 ${add.size}편이 더 왔습니다`;
  };
  const hear = (s) => {
    if (res._token !== token || !res.isConnected || !live()) { f.hear.delete(hear); return; }
    if (!v.ids.includes(s.id)) return;
    if (s.state === 'ok' && !atPaint.has(s.id)) lateFrom.add(s.base);
    if (busy) return;   // (더 보기 is under way: what came is drawn with it)
    repaint();
    if (!list.querySelector('.lrow')) {   // nothing on screen yet: the first papers are simply drawn
      if (v.fixed && !res.querySelector('.pp-fix')) list.insertAdjacentHTML('beforebegin', fixLine());
      const add = v.next(pfind.PAGE, ppSearchHidden);
      if (add.length) append(add);
      else {
        const nn = list.querySelector(':scope > .none');
        if (nn && !waiting()) {
          trouble = ppTrouble(v); nn.textContent = empty();
          const sp = list.querySelector(':scope > .pp-split'); if (sp) sp.remove();
          nn.insertAdjacentHTML('afterend', hintHtml());
          if (v.who && !res.querySelector('.pp-wholine')) list.insertAdjacentHTML('beforebegin', ppWho(v));   // (a name found on the way: its card)
        }
      }
    } else {
      // a short page (the quick sources had few, the library answered later): what came is added under the rows there, so
      // the page fills — nothing above moves; papers that rank above the rows shown are still told on the line above
      const have = [...drawn.keys()].filter((r) => !ppSearchHidden(r)), last = have.at(-1);
      if (last && have.length < pfind.PAGE) append(v.next(pfind.PAGE - have.length, (r) => ppSearchHidden(r) || v.cmp(r, last) < 0));
      lateNote();
      if ((late || !v.ordered()) && got.calm?.()) { again(); return; }
    }
    // the person's card: below the list, and only while that is out of sight
    // (asked where it is only when there is something to put there: the rows just written would be laid out for it)
    const foot = $('.pp-foot', res);
    if (!res.querySelector('.pp-who')) { const w = ppWho(v); if (w && foot && foot.getBoundingClientRect().top > innerHeight) foot.insertAdjacentHTML('beforeend', w); }
    refresh();
    hold();
  };
  f.hear.add(hear);
  res._unhear = () => f.hear.delete(hear);
  // the connection is back: with no paper here the question is asked anew; else only what could not be asked, and what comes is
  // told as any late answer is
  res._again = () => {
    if (res._token !== token || !live() || !(noIndex(v) || v.srcs.some((s) => s.state === 'err'))) return;
    if (!list.querySelector('.lrow')) { renderPapers(cIn); return; }
    v.start(); refresh();
  };
  let files = S.index.files;
  res._refreshShelf = () => {
    if (files === S.index.files || res._token !== token || !live()) return;
    syncPaperShelf(list, f.pool.recs);
    files = S.index.files;
  };
  const again = () => { v.reset(); ppPaint(cIn, cols, c, q, got, live); };
  told.onclick = (e) => {
    const t = e.target;
    if (ppPick(t, cIn)) return;
    if (t.closest('[data-jall]')) journalSheet(allJournals(), S.pj || '', (name) => { ppJournal(name); ppGo(cIn); });
    else if (t.closest('.pp-lateb')) { late = null; again(); }   // (the late papers in their places: drawn anew)
  };
  told.onchange = (e) => { ppPick(e.target, cIn); };
  told.onsubmit = (e) => ppWord(e, cIn);
  res.onclick = async (e) => {
    const t = e.target;
    if (ppPick(t, cIn)) return;
    if (t.closest('[data-raw]')) { noteScroll(); S.nar = { ...narrowedTo(), q, raw: true }; renderPapers(cIn); nav(); return; }   // (a question of its own: ‹ goes back to what it was read as)
    const us = t.closest('[data-unsplit]');
    if (us && typeof v.unsplit === 'function') {   // a word read as a person's name, taken back: the words alone, widened, drawn anew once answered
      us.disabled = true; us.textContent = '검색 중…';
      v.unsplit(); v.start();
      await v.settle(PP_WAIT);
      if (res._token === token && live()) again();
      return;
    }
    const sp = t.closest('[data-split]');
    if (sp) {   // the offer taken: that person's papers on the rest, asked now and drawn anew once they have answered
      sp.disabled = true; sp.textContent = '검색 중…';
      v.force(sp.dataset.split);
      await v.settle(PP_WAIT);
      if (res._token === token && live()) again();
      return;
    }
    const jc = t.closest('.pp-jcard'); if (jc) { openJournal(jc.dataset.jn, jc.dataset.jp, jc.dataset.jy); return; }
    if (t.closest('.pp-jn')) return;   // (a journal's name: its own list, opened by the content's click)
    const mb = t.closest('.pp-klist > .more');
    if (mb) {
      if (busy) return;
      mb.textContent = '불러오는 중…';
      const add = await further(pfind.PAGE);
      if (add && !add.length && v.failed) {   // (a page that could not be had: said, and asked again on the next tap)
        const msg = navigator.onLine ? '불러오지 못했습니다 · 다시 시도' : '인터넷에 연결되면 더 볼 수 있습니다 · 다시 시도';
        const b = list.querySelector(':scope > .more');
        if (b) b.textContent = msg; else list.insertAdjacentHTML('beforeend', `<button type="button" class="more">${esc(msg)}</button>`);
      }
      return;
    }
    ppPress(t, f);
  };
}
// every journal of the answer, those chosen marked: a few letters find one
const PP_CHIPS = 6;
function journalSheet(list, now, pick) {
  const on = (name) => (name ? pfind.facetKeys(now).includes(pfind.facetKey(name)) : !now);
  const row = (name, label, n) => `<button type="button" data-jl="${esc(name)}" data-w="${esc(papers.norm(label + name))}" ${ppOn(on(name))}><span>${esc(label)}</span>${n ? `<em>${n.toLocaleString()}</em>` : ''}</button>`;
  const box = sheet(`<h2>학술지</h2>${list.length > 12 ? '<input type="search" class="jl-q" placeholder="학술지 · 대학 이름" aria-label="학술지 이름으로 검색" autocomplete="off" enterkeyhint="done">' : ''}<div class="sc"><div class="sc-in jl">${row('', '모든 학술지', 0)}${list.map((j) => row(j.name, pfind.facetLabel(j.name), j.n)).join('')}</div></div><p class="none" role="status" hidden>검색 결과가 없습니다</p>`);
  box.classList.add('jl-sheet');
  const inp = $('.jl-q', box), l = $('.jl', box), rows = () => [...l.children].filter((b) => !b.hidden);
  const take = (b) => { if (!b) return; if (!b.dataset.jl && !now) afterSheet(() => {}); else afterSheet(() => pick(b.dataset.jl)); };
  l.onclick = (e) => take(e.target.closest('[data-jl]'));
  if (inp) inp.oninput = () => {
    const ws = inp.value.trim().split(/\s+/).map((w) => papers.norm(w).replace(/대학교?$/, '대')).filter(Boolean);
    for (const b of l.children) b.hidden = ws.length > 0 && (!b.dataset.jl || !ws.every((w) => b.dataset.w.includes(w)));
    $('.none', box).hidden = !!rows().length; l.scrollTop = 0;
  };
  box.addEventListener('keydown', (e) => {
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === 'Enter' && e.target === inp) { e.preventDefault(); if (inp.value.trim()) take(rows().find((b) => !b.classList.contains('on'))); return; }   // (never one chosen already: Enter adds)
    const by = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!by) return;
    e.preventDefault();
    const bs = rows(), i = bs.indexOf(document.activeElement), to = i < 0 ? (by > 0 ? 0 : -1) : i + by;
    if (to < 0 && inp) inp.focus(); else bs[Math.min(Math.max(to, 0), bs.length - 1)]?.focus();
  });
  l.style.height = l.offsetHeight + 'px';   // (as tall while a few are found: the box typed in stays where it is)
  const cur = $('.on', l);
  if (cur && now) l.scrollTop = cur.offsetTop - (l.clientHeight - cur.offsetHeight) / 2;
  if (finePointer()) (inp || cur)?.focus({ preventScroll: true });
}
window.addEventListener('online', () => $('.pp-body > .pp-res')?._again?.());
// the line above a group: '여기부터 비슷한 논문', '피인용 정보 없음 (국회도서관)' …
function ppGroupLine(v, g, lab) {
  if (g >> 2) return lab;   // (비슷한 논문: their number is in the heading)
  if (v.sort === 'cited' && (g & 1)) {
    const from = ['nanet'].filter((b) => v.srcs.some((s) => s.base === b && s.state === 'ok')).map((b) => pfind.NAMES[b]);
    return lab + (from.length ? ` (${from.join(' · ')})` : '');
  }
  return lab;
}
/* a journal's papers, newest issue first (reached by tapping a journal's name), under a head for each issue — '제23권 제3호 ·
   2026. 10. · 13편' — and, above them, how much of the journal the shelf's index holds: '모은 호 2개 · 2024. 2. – 2026. 10.'
   with the way to the rest at KCI. Where two issues shown are not one after the other, a quiet line says the issues between
   are not gathered yet (kciq.issues: gapAfter) — never read as a journal that published nothing. The heads, the line on what
   is held and the first rows come in one frame. */
const kciJournalUrl = (name) => `https://www.kci.go.kr/kciportal/po/search/poTotalSearList.kci?sereArticleSearchBean.keyword=${encodeURIComponent(name)}`;
async function journalView(cols, c, live) {
  let [name, pub, year = '', issue = ''] = String(S.pjv).split('\u0001'), pages = history.state?.nav?.pjv === S.pjv && history.state.pages || 1;   // (reached by going back: as many papers as were opened)
  const journalKey = name + '\u0001' + (pub || '');
  const direct=kciq.journals().then(rows=>kci.journalOf(name,pub,
    rows.find(j=>j[0]===name && j[1]===pub)?.[3])).catch(()=>null);
  await kciq.ready().catch(() => {});   // (an index not to be opened: the list below says so and offers another try)
  if (!live()) return;
  setAsked(cols, name, 'law-name');
  const told = $('.law-told', cols);
  if (c.querySelector('.pp-jv')?.dataset.j !== journalKey || !told.firstChild) {
    told.innerHTML = `<p class="pp-n">${pub ? `<span>${esc(pub)}</span>` : ''}<span class="sec-n"></span></p><p class="law-note pp-jcov">&nbsp;</p>`;
    c.innerHTML = `<section class="pp-jv" data-j="${esc(journalKey)}" aria-label="${esc(name)}"><div class="list law-list kci-list pp-jlist"><p class="none">불러오는 중…</p></div></section>`;
    paintSteps();
  }
  const list = $('.pp-jlist', c), cov = $('.pp-jcov', told), back = ppHeld(told), side = ['first', 'last'].find((x) => list.querySelector(`.pp-near > button:${x}-child`)?.matches(':focus'));
  const iss = typeof kciq.issues === 'function' ? await kciq.issues(journalKey).catch(() => null) : null;
  if (!live()) return;
  const byKey = new Map(((iss && iss.issues) || []).map((g, i) => [g.key, { ...g, i }]));
  const years = new Map();   // (how many papers each has)
  for (const g of byKey.values()) if (g.date) years.set(g.date.slice(0, 4), (years.get(g.date.slice(0, 4)) || 0) + g.n);
  if (years.size && !years.has(year)) year = '';
  if (!byKey.has(issue)) issue = '';
  const nameOf = (g) => kciIssue({ journal: name, v: g.vol, i: g.no }) || '권호 미상';
  if (years.size > 1) {
    if (!$('.pp-fcs', told)) told.insertAdjacentHTML('beforeend', `<div class="pp-fcs"><div class="pp-js"><div class="pp-facet" role="group" aria-label="연도">${[['', '모든 기간'], ...years].map(([y, n]) => `<button type="button" class="pp-fc" data-jy="${y}">${y ? `<span>${y}</span> <em>· ${n}편</em>` : n}</button>`).join('')}</div></div></div>`);
    // (the issues of the year chosen: under it, where the years stand one under another; else in a line of their own under the line of the years)
    const issuesIn = (y) => {
      const line = $('.pp-fcs', told), down = getComputedStyle(line).flexDirection === 'column';
      $('.pp-fis', told)?.remove();
      if (y) (down ? $(`[data-jy="${y}"]`, told) : line).insertAdjacentHTML('afterend', `<div class="pp-fis${down ? '' : ' pp-fcs'}" role="group" aria-label="${y}년의 호">${[...byKey.values()].filter((g) => g.date.startsWith(y)).reverse().map((g) => `<button type="button" ${ppOn(g.key === issue, 'pp-fc pp-fi')} data-ji="${esc(g.key)}"><span>${esc(nameOf(g))}</span> <em>· ${g.n}편</em></button>`).join('')}</div>`);
    };
    const chosen = (to) => { issuesIn(to); for (const b of told.querySelectorAll('[data-jy]')) { b.classList.toggle('on', b.dataset.jy === to); b.setAttribute('aria-pressed', b.dataset.jy === to); } };
    chosen(year); back(); inSight(told);
    // (the first year chosen takes a place of its own in the history, so going back shows them all again: nav, 'narrow')
    told.onclick = (e) => {
      const one = e.target.closest('[data-ji]'), to = e.target.closest('[data-jy]')?.dataset.jy;
      if (one) { go(year, one.dataset.ji === issue ? '' : one.dataset.ji); return; }
      if (to === undefined || (to === year && !issue) || !live() || stepping()) return;
      if (!to && history.state?.narrow) { history.back(); return; }
      chosen(to); go(to);
    };
  }
  const go = (y, one = '') => {
    if (!live() || stepping()) return;
    noteScroll(); list.classList.add('is-stale'); S.pjv = journalKey + (y && '\u0001' + y) + (one && '\u0001' + one);
    renderPapers($('.content')); $('.content').scrollTop = 0; nav(year ? 'view' : 'narrow');
  };
  const keyOf = (x) => (typeof kciq.issueKey === 'function' ? kciq.issueKey(x) : [x.v || '', x.i || '', x.y || ''].join('|'));
  const headOf = (g, x) => [g ? nameOf(g) : kciIssue({ ...x, journal: name }), g ? unbroken(g.date) : kciWhen(x), g && g.n ? `${g.n}편` : ''].filter(Boolean).join(' · ') || '권호 미상';
  let address=kciJournalUrl(name);
  direct.then(j=>{
    if (j && /^(?:SER|[A-Z])?\d{5,12}$/.test(j.s)) address='https://www.kci.go.kr/kciportal/po/search/poArtiSearList.kci?sereId='+encodeURIComponent(j.s);
    if (live()) for (const link of cols.querySelectorAll('a.pp-kcilink')) link.href=address;
  });
  const link = () => `<a class="pp-kcilink" href="${esc(address)}" target="_blank" rel="noopener">KCI에서 보기</a>`;
  let page = 1, busy = false, lastKey = null;
  const seenKeys = new Set(), at = byKey.get(issue), when = year ? { y0: +year, y1: +year, ...(at ? { vol: at.vol, iss: at.no } : {}) } : {};
  // one issue: the one before it and the one after, on either side of its name
  const step = (g, way) => (g ? `<button type="button" data-ji="${esc(g.key)}" aria-label="${way} ${esc(nameOf(g))}">${esc(nameOf(g))}</button>` : '<span></span>');
  const around = (head) => { const l = [...byKey.values()]; return `<div class="pp-near">${step(l[at.i + 1], '이전 호')}${head}${step(l[at.i - 1], '다음 호')}</div>`; };
  list.onclick = (e) => { const b = e.target.closest('[data-ji]'); if (b) go(byKey.get(b.dataset.ji).date.slice(0, 4), b.dataset.ji); else kciFav(e); };
  const draw = async (append) => {
    const next=append?page+1:pages;
    const r = await kciq.search('', { sort: 'issue', journal: journalKey, page:append ? next : 1, size:at ? 300 : append ? 24 : 24 * pages, papers:true, ...when }).catch(() => null);
    if (!live() || !list.isConnected) return;
    if (at && r) { r.rows = r.rows.filter((x) => keyOf(x) === issue); r.total = r.rows.length; }
    list.classList.remove('is-stale');
    if (!r) {
      if (!append) { list.innerHTML = '<p class="none">목록을 불러오지 못했습니다</p>'; cov.innerHTML=link(); }
      let retry=list.querySelector('button.more');
      if (!retry) { retry=el('button','more'); retry.type='button'; list.appendChild(retry); }
      retry.textContent='다시 시도';
      retry.onclick=async()=>{ if(busy || !live())return; busy=true;try{ await draw(append); }finally{busy=false;} };
      return;
    }
    page=next;
    if (history.state?.nav?.pjv === S.pjv) history.replaceState({ ...history.state, pages: page }, '');
    const kciLink=link();
    if (!append) {
      list.innerHTML = '';
      $('.pp-n > .sec-n', told).textContent = `${r.total.toLocaleString()}편`;
      const n = iss ? iss.issues.length : 0;
      cov.innerHTML = n ? `모은 호 ${n}개${iss.from && iss.to ? ` · ${esc(unbroken(iss.from === iss.to ? iss.to : `${iss.from} – ${iss.to}`))}` : ''} <span>${iss.gaps ? '빠진 호는 ' : ''}${kciLink}</span>` : `${OPEN ? '' : '책장의 '}KCI 색인에 있는 논문입니다 · 다른 호는 ${kciLink}`;
    }
    const old = list.querySelector('.more'); if (old) old.remove();
    const shelf = shelfTitles();
    let html = '';
    for (const x of r.rows) {
      const k = keyOf(x);
      if (k !== lastKey && !seenKeys.has(k)) {
        const g = byKey.get(k), pg = lastKey != null ? byKey.get(lastKey) : null;
        // (the issue before it in the list is not the one before it in the journal: the issues between are not here)
        if (pg && pg.gapAfter && g && g.i === pg.i + 1) html += `<p class="none pp-gap">이 사이 호는 아직 모으지 못했습니다 · ${kciLink}</p>`;
        const head = `<div class="kci-month pp-iss" data-iss="${esc(k)}">${esc(headOf(g, x))}${g?.kciUrl ? ' · <a href="'+esc(g.kciUrl)+'" target="_blank" rel="noopener" aria-label="'+esc(name+' '+headOf(g,x)+' KCI 목차 확인')+'">KCI 목차 대조 완료 ↗</a>' : ''}</div>`;
        html += at ? around(head) : head;
        seenKeys.add(k);
      }
      lastKey = k;
      html += recRow(x, shelf, { issue: true });
    }
    list.insertAdjacentHTML('beforeend', html);
    if (!r.total) list.innerHTML='<p class="none">아직 이 학술지에서 수집한 논문이 없습니다</p>';
    const shown = list.querySelectorAll('.lrow').length;
    if (!at && shown < r.total && r.rows.length) {
      list.insertAdjacentHTML('beforeend', `<button type="button" class="more">더 보기 · ${shown.toLocaleString()} / ${r.total.toLocaleString()}</button>`);
      list.lastElementChild.onclick = async (e) => { if (busy) return; busy = true; e.currentTarget.textContent = '불러오는 중…'; try { await draw(true); } finally { busy=false; } };
    }
  };
  await draw(false);
  if (side && live()) (list.querySelector(`.pp-near > button:${side}-child`) || list.querySelector('.pp-near > button'))?.focus({ preventScroll: true });   // (the issues walked through by the keys)
}
function openJournal(name, pub, year = '', issue = '') {   // to a journal's own list of papers, by issue — the year's or one issue, when that is meant; the box says whose it is
  noteScroll();
  S.pjv = name + '\u0001' + (pub || '') + (year && '\u0001' + year) + (year && issue && '\u0001' + issue); S.pq = name; S.pj = '';
  if (S.view.kind === 'all') { S.view = { kind: 'papers', folder: null }; render(); nav(); return; }   // (from a sheet over 전체: 논문's own screen)
  const cIn = $('.content');
  if (cIn) { srcHead(); renderPapers(cIn); nav(); }
}
export { askPapers, finePointer, worded, ppChoose, ppRows, paperKey, paperRef, paperLinkText, paperAddress, paperAsk, ppRow, ppPress, syncPaperShelf, ppJournalOf, renderPapers, ppHidden, ppSearchHidden, ppWhyNone, noIndex, paperExcerpt, ppScope, openPaper, openJournal };
