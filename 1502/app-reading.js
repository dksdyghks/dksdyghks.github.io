// 책장 (app.js's part): reading — opening a paper over the shelf, related papers
import * as api from './api.js';
import * as store from './store.js';
import { shared, pdfkit, A, Reader, cases, laws, moleg, rules, precq, pfind, papers, naming, write, $, esc, el, S, I, WRITE_ON, noteGone, liveFiles, fileById, freshOf, notebookInfo, notifyNotebook, queueNotebook } from './app.js';
import { marksNamed, markName, WATCH_DAY, watchList, watchSoon } from './app-prefs.js';
import { closeRail } from './app-shell.js';
import { render, hasDrafts, labnext } from './app-draw.js';
import { stopAsking } from './app-head.js';
// LOG1502-BEGIN
import { sendResearchDraft } from './app-memos.js';
// LOG1502-END
import { passageDesk } from './app-memo-store.js';
import { lineName, tabInfo, rememberTab, addTab, moveTabs, switchTab, closeTab, tabsPanel } from './app-shelf.js';
import { ppHidden, ppSearchHidden, paperExcerpt, ppScope, openPaper } from './app-papers-find.js';
import { paperLinks, readableMark, matchingFile, shelfTitles, kciSheet, elsewhereRow } from './app-paper-sheet.js';
import * as match from './kci-match.js';
import { citedCase, lawRow, ruleRows } from './app-law-screens.js';
import { appendShelfCites, billSheet, courtSheet, lawGo, caseSheet, ruleSheet } from './app-bills.js';
import { textOf } from './app-tables.js';
import { rate, clearAllMarks, doOps } from './app-list.js';
import { shareSheet } from './app-share.js';
import { whenReaderIdle, takeMarks, SLOW, loadMarks, saveMarks, pushMarks, allMarks, pageLabel } from './app-marks.js';
import { ocrData, scanFound, scanOf } from './app-ocr.js';
import { infoOf, citeLine, citeOf, citeStem, citeName, fillPaperInfo, paperLine, upSay, fileOfCase, openCase } from './app-paper-info.js';
import { caseOf, contentsOf } from './judgment.js';
import { savePosition, rested, goOn } from './app-places.js';
import { paintSteps } from './app-steps.js';
import { isDoc, nav, navNow, navHash, noteScroll, stepBack, toShelf, backCloses, toast, sheet, closeSheet, leaveBeside, confirmBox, stem, shownName } from './app-ui.js';
/* ================= reading ================= */
// what a sentence copied from a paper is footnoted with: none for a scan, whose words were read by machine
const citedAs = (f) => (f.ocr ? '' : citeOf(f));
const sourceOf = (f) => citeLine(f) || caseOf(f)?.name || '';
// this device's copy, read here (iOS spoils one now and then: it is there, and empty or not to be read; such a one is fetched again)
const keptBytes = (id) => store.get('files', id).then((b) => (b?.size ? b.arrayBuffer() : null)).catch(() => null);
async function getBytes(f, far) {
  const kept = await keptBytes(f.id);
  if (kept) return new Blob([kept]);
  const blob = await api.download('/files/' + f.id, null, far && ((piece, total, got) => far(got / total)));
  await store.put('files', f.id, blob).then(() => S.cached.add(f.id), () => { /* no room: used all the same */ });
  if (!f.text || !(f.id in S.info)) { clearTimeout(getBytes.t); getBytes.t = setTimeout(fillPaperInfo, 3000); }   // now its first page can be read here
  return blob;
}

// a paper's document: this device's copy, else as it comes from the server, and then kept here (far: as pdfkit's openComing)
async function docOf(id, far) {
  const kept = await keptBytes(id);
  if (kept) return pdfkit.openBytes(kept);
  if (!navigator.onLine) throw Object.assign(new Error('offline'), { code: 'offline' });
  const doc = await pdfkit.openComing((take, signal) => api.download('/files/' + id, signal, take), (from, to, signal) => api.filePart(id, from, to, signal), far);
  doc.file.then((blob) => store.put('files', id, blob)).then(() => S.cached.add(id), () => { /* not kept */ });
  return doc;
}

/* A paper opens over the shelf. Its reader is made underneath, out of sight, and shown only once its first pages are drawn:
   switching between open papers keeps the one on screen (with a thin line at its top after 300 ms) until the next is ready —
   no '여는 중' card, no empty grey screen between the two. Only a first open that takes a while shows the card, after 250 ms
   (and the shelf stays under it until then). */
let openSeq = 0;
// The card: the way back to the shelf (Escape too), the paper's name, and how much of it has come (far: 0 to 1)
function waiting(f) {
  const c = el('div', 'rd', `<header class="rd-top"><button type="button" class="ib rd-back" aria-label="책장으로">${I.back}<span>책장</span></button><div class="rd-title one"><b>${esc(lineName(f))}</b></div></header>
    <div class="loading"><div class="spin"></div><p>여는 중…</p><div class="lbar"><i></i></div></div>`);
  c.tabIndex = -1;   // (a press on the card keeps the keys here)
  $('.rd-back', c).onclick = toShelf;
  c.onkeydown = (e) => { if (e.key === 'Escape') { e.preventDefault(); toShelf(); } };
  c.far = opening(c);
  return c;
}
// what an opening says of itself: how much of the paper has come, and that the line is waited for once nothing has for eight seconds
function opening(c) {
  let t; const wait = () => { clearTimeout(t); t = setTimeout(() => { $('p', c).textContent = '연결을 기다리는 중…'; }, 8000); };
  wait(); return (n) => { $('p', c).textContent = '여는 중…'; $('.lbar i', c).style.width = Math.min(1, n) * 100 + '%'; wait(); };
}
// Reader-only lookup. Local work happens on opening, external queries only on explicit submit.
function readerPrecedents(body,law,a) {
  const fold = el('details','legal-tool','<summary>관련 판결 · 쟁점별 검색</summary>');
  body.append(fold);
  fold.ontoggle = () => {
    if (!fold.open || fold.dataset.ready) return;
    fold.dataset.ready='1';
    fold.insertAdjacentHTML('beforeend',`<form class="sheet-find"><input type="search" aria-label="판결 검색어" placeholder="쟁점 · 구성요건" maxlength="90"><button class="lf-ico" type="submit">검색</button></form><p role="status"></p><div class="list law-list"></div>`);
    const list=$('.law-list',fold),status=$('[role=status]',fold),input=$('input',fold);
    let turn=0;
    const run = async () => {
      const key=++turn, q=input.value.trim();
      list.replaceChildren();status.textContent='판결 조회 중…';
      try {
        const data=q ? await precq.search(q,1,12) : await precq.citingAll(law.full,a.art,a.sub,1,12);
        if (!fold.isConnected || key!==turn) return;
        const rows=data.rows.slice(0,12);
        status.textContent=(q ? '전체 판결에서 ‘'+q+'’' : '이 조문 인용 · 옛 조문 포함')+' · '+(data.total||0)+'건'+(data.total>rows.length?' 중 '+rows.length+'건 표시':'');
        list.innerHTML=rows.map(lawRow.court).join('');
        list.querySelectorAll('[data-court-open]').forEach(b=>{ b.dataset.court=b.dataset.courtOpen; b.removeAttribute('data-court-open'); });
      } catch { if(key===turn)status.textContent='판결 색인을 불러오지 못했습니다. 다시 검색해 주세요.'; }
    };
    $('form',fold).onsubmit=e=>{e.preventDefault();input.blur();run();};
    run();
  };
}
function readerAdmin(body,law,a) {
  const fold = el('details','legal-tool','<summary>법령해석례 · 행정심판 재결례</summary>');
  body.append(fold);
  fold.ontoggle = () => {
    if (!fold.open || fold.dataset.ready) return;
    fold.dataset.ready='1';
    const exp = el('div','law-list','해석례 조회 중…'), aj=el('section','aj-wrap','재결례 조회 중…');
    exp.onclick = (e) => { const r = ruleRows.get(e.target.closest('[data-rule]')?.dataset.rule); if (r) ruleSheet('expc', r); };
    fold.append(exp,aj);
    moleg.articleInterps(law.full,a.art,a.sub).then(r => {
      if (exp.isConnected) exp.innerHTML = r.rows.slice(0,8).map(lawRow.expc).join('') || '조회 범위에서 해석례 없음';
    }).catch(()=>{exp.textContent='해석례 연결 제한';});
    import('./adjud.js').then(m => m.render(aj,law.full+' '+laws.artLabel(a),()=>aj.isConnected,{sheet,closeSheet,lawGo,caseSheet,courtSheet,toast})).then(()=>{
      if (aj.hidden || !aj.textContent.trim()) { aj.hidden=false; aj.textContent='표시할 재결례 없음'; }
    }).catch(()=>{aj.textContent='재결례 연결 제한';});
  };
}

// Consult a second document without touching its annotations. Its saved position follows only once it is read on here.
// The two roots are siblings: transforms, popovers and input stay in their pane.
async function compareFile(id, start, restore, primaryAt) {
  const rd = S.reader, f = fileById(id);
  if (!rd || rd.dead || !f || id === S.readerId) return;
  closeSheet(); rd.endCompare?.(); rd.hideNote(true); rd.setPanel(false);
  const panel = el('aside','rd rd-compare',`<header class="rd-top cmp-head">
    <b title="${esc(shownName(f))}">${esc(lineName(f))}</b>
    <button type="button" class="cmp-swap" disabled>${I.swap}<span>자리 바꾸기</span></button>
    <button class="ib" aria-label="옆 논문 닫기" title="닫기">${I.close}</button>
    </header><div class="rd-body"><div class="rd-scroll" tabindex="0" aria-label="옆 논문 본문"><div class="rd-pages"></div></div>
    <div class="cmp-wait"><p role="status">여는 중…</p><div class="lbar"><i></i></div></div></div>
    <div class="rd-ret" hidden><button type="button" class="rt-go" data-ret="go"></button><button type="button" class="rt-x" data-ret="x" aria-label="돌아가기 닫기">${I.close}</button></div>
    <div class="rd-note" hidden></div>`);
  panel.setAttribute('aria-label','옆 논문');
  panel.classList.toggle('paper', rd.paper);
  rd.root.classList.add('rd-paired');
  rd.host.append(panel);
  // A full-width tab can clamp the saved column, and has its line lower down
  // than half a phone's screen. Restore both in the split pane before
  // awaiting the other PDF, so later user scrolling wins.
  if (primaryAt?.id === S.readerId) {
    rd.refreshFit();
    rd.scrollToPage(primaryAt.page,primaryAt.y,false);
    rd.restoreColumn(primaryAt.page,primaryAt.x);
  }
  const wait = $('.cmp-wait',panel), far = opening(wait), swapBtn = $('.cmp-swap',panel);
  let doc, ref, gone = false, ready = false, saveTimer, stood;   // (stood: where it was when its pane was first touched, then where it was last kept)
  const primary = S.readerId;
  const both = () => ({a:{id:primary,...rd.localPlace(),zoom:rd.zoom},b:{id,...ref.localPlace(),zoom:ref.zoom}});
  function remember() {
    clearTimeout(saveTimer);
    if (!ready || gone || !ref?.scale || !rd.scale) return;
    const pair = both();
    S.lastPair = pair;
    store.put('kv','lastPair',pair).catch(()=>{});
    const at = ref.place();
    if (!stood || (at.page === stood.page && Math.abs(at.y - stood.y) < .01)) return;
    stood = at;   // read on beside: its own place from now on, as if it had been read alone
    const tab = S.tabs.find((t) => t.id === id); if (tab) Object.assign(tab, {page:at.page,y:at.y});
    rememberTab(); savePosition(id,at,ref.N,document.hidden);
  }
  const away = () => { if (document.hidden) remember(); };   // (put away within the wait below, and perhaps never woken)
  function later() {
    if (ready && !gone) { clearTimeout(saveTimer); saveTimer = setTimeout(remember,600); }
  }
  function clear() {
    if (gone) return;
    if (ready) {
      rd.scroller.removeEventListener('scroll',later); ref.scroller.removeEventListener('scroll',later);
      window.removeEventListener('pagehide',remember); document.removeEventListener('visibilitychange',away);
      remember();
    }
    gone = true;
    rd.endCompare = rd.swapCompare = null;
    rd.cancelFoot();
    if (rd.noteView?.kind==='footnote') rd.hideNote(true);
    const dock = rd.noteView && rd.$('.rd-note [data-act="dock"]');
    if (dock) dock.hidden = false;
    rd.root.classList.remove('rd-paired');
    if (ref) { rd.peer = null; ref.peer = null; ref.destroy(); }
    panel.remove();
    doc?.destroy();
    if (!rd.dead) { rd.scrimFit(); rd.refreshFit(); keepRead(); }   // (kept whole again: in half a screen the place read is another line)
  }
  rd.endCompare = clear;
  $('.cmp-head .ib',panel).onclick = clear;
  // the two change places, each at its line and size: the one now on the left is the one marked and quoted from
  async function swap() {
    if (!ready || gone || rd.dead) return;
    ref.dropRet();   // (after a step to a mark: the line on screen, not the place left)
    const {a,b} = both(), left = await openFile(id,{...b,resume:true,replace:true});
    if (left && S.reader === left) compareFile(primary,a.page,a,b);
  }
  rd.swapCompare = swapBtn.onclick = swap;
  try {
    // Labels are useful for quotations, but opening the second file must not wait on its text index.
    const labels = store.get('texts',id).catch(() => null);
    let saved;
    [doc, saved] = await Promise.all([docOf(id, (n) => { far(n); return !gone; }), store.get('marks', id).catch(() => null)]);
    if (gone) { doc.destroy(); return; }
    const loc = rested(id) ? null : S.state.files[id];
    const at = start != null ? {page:start,y:restore?.y || 0} : {page:loc?.page || 0,y:loc?.y || 0};
    ref = new Reader(panel, { id,doc,at,analyze:A,marks:saved?.marks,comparison:rd,toast,
      onPick:()=>toast('여기서는 문장을 고를 수 없습니다',6000,{label:'자리 바꾸기',fn:swap}),
      decision:rd.o.decision, article:rd.o.article, courtCase:rd.o.courtCase, onBill:rd.o.onBill,
      title:shownName(f) || '제목 미확인', citeTitle:()=>citeName(fileById(id)||f),
      po:f.po, onShare:(b,print)=>shareSheet(fileById(id)||f,print), sourceLine:()=>sourceOf(fileById(id)||f) || '서지 미확인', citeOf:()=>citedAs(fileById(id)||f),
      prefs:{paper:rd.paper,contrast:rd.contrast,fitText:rd.fitText} });
    labels.then(index=>{
      // Only this file's cached index, tied to the PDF's current page count.
      if (gone || index?.pages?.length !== doc.numPages) return;
      if (index.ocr || index.v > 1) ref.texts = index.pages;   // (an older reading: its search reads the pages itself)
      const labels = ref.numbering(index); if (labels?.confident) { ref.labels = labels; ref.updateInd(); }
    });
    await ref.start();
    if (gone) return;
    if (restore?.zoom >= .5 && restore.zoom <= 4 && ref.zoom !== restore.zoom) {
      ref.setZoom(restore.zoom);
      ref.scrollToPage(at.page,at.y,false);
    }
    ref.restoreColumn(at.page,restore?.x);
    ready = true;
    rd.scroller.addEventListener('scroll',later,{passive:true});
    ref.scroller.addEventListener('scroll',later,{passive:true});
    window.addEventListener('pagehide',remember); document.addEventListener('visibilitychange',away); remember();
    for (const press of ['wheel','pointerdown','keydown']) panel.addEventListener(press,()=>{ stood ||= ref.place(); },{capture:true,passive:true});
    wait.remove();
    swapBtn.disabled = false;
    loadMarks(id).catch(() => {});   // (as the server has them now: takeMarks draws them)
  } catch {
    if (gone) return;
    clear();
    toast('옆에 놓을 논문을 열지 못했습니다. 연결을 확인해 주세요.');
  }
}

// Search the local library without transmitting titles, marked passages or
// journal details. A multi-word hit must identify a single passage or paper.
function relatedMatcher() {
  const fold = value => String(value || '').normalize('NFC').replace(/[\s\u00ad\u200b]/gu,'').toLowerCase();
  const descriptions = new WeakMap();
  function contains(text, term) {
    if (!/\d$/.test(term)) return text.includes(term);
    for (let at=text.indexOf(term); at>=0; at=text.indexOf(term,at+1)) {
      if (!/\d/.test(text[at+term.length]) && (!/^\d/.test(term) || at===0 || !/\d/.test(text[at-1]))) return true;
    }
    return false;
  }
  return async (query, files, marks, current, valid = () => true) => {
    const key=fold(query);
    if (!key) return [];
    // Yield the main thread during scanning too, not just while waiting for
    // the local database. A change of query or reader invalidates this scan.
    let count=0, until=performance.now()+5;
    const pauseDue = () => (++count & 31) === 0 && performance.now() >= until;
    async function pause() {
      if (globalThis.scheduler?.yield) await globalThis.scheduler.yield();
      else await new Promise(resolve => setTimeout(resolve,0));
      until=performance.now()+5;
      return valid();
    }
    // Never split a spaced case number into independently matching numbers.
    const parts = [...new Set(query.trim().split(/\s+/).map(fold).filter(Boolean))];
    const multi = parts.length > 1 && parts.length <= 8 && !/^(?:\d{2}|\d{4})[가-힣]{1,3}\d+$/.test(key);
    const rank = text => contains(text,key) ? 2 : multi && parts.every(t=>contains(text,t)) ? 1 : 0;
    const hits = [];
    for (const f of files) {
      if (pauseDue() && !await pause()) return [];
      if (f.id === current) continue;
      let info=descriptions.get(f);
      if (!info) {
        const b=infoOf(f) || {};
        info={text:fold([stem(f.name),b.journal,b.issue,b.society,b.date].filter(Boolean).join(' '))};
        descriptions.set(f,info);
      }
      let m=null, score=0;
      for (const mark of marks.get(f.id) || []) {
        if (pauseDue() && !await pause()) return [];
        let cached=relatedText.get(mark);
        if (!cached || cached.raw !== mark.text) {
          cached={raw:mark.text,key:fold(mark.text)};
          relatedText.set(mark,cached);
        }
        const n=rank(cached.key);
        if (n>score) { m=mark;score=n; }
        if (score===2) break;
      }
      const title=rank(info.text);
      if (m || title) hits.push({f,m,score:score*4+title});
    }
    return hits.sort((a,b)=>b.score-a.score).slice(0,6);
  };
}
// Reopening the sheet can reuse this index only as long as the corresponding
// mark is still in the local library cache. Nothing is written to storage.
const relatedText = new WeakMap();
// All sources share one relevance ordering, even if a slow API finishes last.
function relatedPapers(pool, view, shelf, current, exclude = ppHidden) {
  const rows=[];
  const candidates=pool.filter(r=>view.keep(r) && !exclude(r) && view.lv(r)===0).sort(view.cmp);
  for (const r of candidates) {
    const mine=matchingFile(shelf, r);
    if (mine && mine.id===current) continue;
    rows.push({r,mine});
    if (rows.length===8) break;
  }
  return rows;
}

function relatedSheet(text, again = false, passage = null) {
  const rd = S.reader;
  if (!rd) return;
  const box = sheet(`<div class="cs-head"><h2>관련 자료</h2></div><div class="cs-body">
    <form class="sheet-find"><input type="search" aria-label="관련 자료 검색어" maxlength="160" placeholder="쟁점 · 사건번호 · 조문"><button class="lf-ico" type="submit">논문 검색</button></form>
    <div class="rel-ref"></div><div class="rel-local"></div><div class="rel-papers"></div></div>`);
  box.classList.add('case-sheet', 'rel-sheet');
  // LOG1502-BEGIN
  if (location.pathname.startsWith('/1502/') && passage && passage.text.trim()) {
    const send = el('button','btn ghost small','로그 초안으로');
    send.type = 'button';
    $('.cs-head',box).append(send);
    send.onclick = () => sendResearchDraft(passage,send,()=>rd===S.reader && !rd.dead);
  }
  // LOG1502-END

  const inp = $('input', box), local = $('.rel-local', box), results = $('.rel-papers', box), ref = $('.rel-ref', box);
  const clean = (s) => s.replace(/\s+/g, ' ').trim();
  const seed = clean(text);
  inp.value = seed.length <= 160 ? seed : '';
  let timer, seq = 0, disconnect = () => {};
  const observer = new MutationObserver(() => {
    if (!box.isConnected) { clearTimeout(timer); disconnect(); observer.disconnect(); }
  });
  observer.observe(document.body, { childList: true });
  const matchLocal = relatedMatcher();
  async function nearby() {
    const turn = ++seq, q = clean(inp.value);
    ref.replaceChildren(); local.replaceChildren();
    if (!q) return;
    const cite = citedCase(q), cc = cases.caseQuery(q) || cite?.cno, court = laws.courtQuery(q) || cite?.court;
    const art = laws.articleQuery(q);
    const target = cc ? {kind:'case', no:cc} : court ? {kind:'court', no:court.no, ref:laws.courtRef(court)} : art && art.art ? {...art, kind:'art'} : null;
    if (target) {
      const title = target.no || (art.law + ' ' + laws.artLabel(art));
      ref.innerHTML = `<button class="btn ghost small">${esc(title)} · ${cc ? '결정' : court ? '판결' : '조문'} 보기 ›</button>`;
      ref.firstChild.onclick = () => {
        closeSheet();
        if (rd === S.reader) rd.refPop(target, innerWidth / 2, innerHeight / 2);
      };
    }
    const map = await allMarks().catch(() => new Map());   // (unreadable: the titles all the same)
    const valid = () => box.isConnected && turn === seq && q === clean(inp.value) && rd === S.reader;
    if (!valid()) return;
    const hits = await matchLocal(q,liveFiles(),map,S.readerId,valid);
    if (!valid()) return;
    if (!hits.length) {
      local.innerHTML = '<p class="cs-wait">제목이나 표시에 이 말이 있는 다른 논문이 없습니다</p>';
      return;
    }
    local.innerHTML = '<h3 class="sec-h">내 책장 · 다른 논문</h3><div class="list law-list">' + hits.map(({f,m}, i) => { const line=m ? '' : paperLine(f);
      return `<div class="rel-entry"><button class="lrow pp-row" data-hit="${i}"><b>${esc(shownName(f))}</b>${m ? `<span>${esc(pageLabel(f.id,m.p))} · 내 표시</span><span class="pp-ab">${paperExcerpt(m.text,q)}</span>` : line ? `<span>${line}</span>` : ''}</button><button class="side-btn" data-side="${i}">나란히</button></div>`; }).join('') + '</div>';
    local.onclick = (e) => {
      const cmp=e.target.closest('[data-side]');
      if (cmp) { const {f,m}=hits[cmp.dataset.side]; compareFile(f.id,m?.p); return; }
      const b = e.target.closest('[data-hit]'); if (!b) return;
      const {f,m} = hits[b.dataset.hit]; closeSheet();
      openFile(f.id, {replace:true, ...(m ? {page:m.p,mark:m.id} : {tab:true})});
    };
  }
  inp.oninput = (event) => {
    clearTimeout(timer); disconnect(); seq++; ref.replaceChildren(); results.replaceChildren(); local.replaceChildren();
    if (!event?.isComposing) timer = setTimeout(nearby, 180);
  };
  inp.addEventListener('compositionend', () => inp.oninput());
  const search = () => {
    const q = clean(inp.value); if (!q) { inp.focus(); return; }
    inp.blur(); disconnect();
    const feed = pfind.feed(q, 'ARTICLE'), v = pfind.view(feed, 'rel', '', []);
    const shelf = shelfTitles();
    const rows = [];
    results.innerHTML = '<h3 class="sec-h">관련 논문</h3><p role="status" class="pp-scope"></p><div class="list law-list"></div>' + elsewhereRow(q);
    const list = $('.list', results), status = $('[role=status]', results);
    let active = true;
    function paint() {
      if (!active || !box.isConnected || rd !== S.reader || q !== clean(inp.value)) return;
      const pending = v.srcs.some(s => s.state === 'busy' || s.state === 'delayed');
      const top = relatedPapers(feed.pool.recs,v,shelf,S.readerId,ppSearchHidden);
      status.textContent = ppScope(v,new Set()) + (!pending && !top.length && v.srcs.every(s=>s.state==='ok') ? ' · 다른 일치 논문 없음' : '');
      if (!pending && v.srcs.some(s=>s.state==='err' && !pfind.refused(s.err))) {
        const retry=el('button','btn ghost small','다시 시도');
        retry.type='button'; retry.onclick=search; status.append(' ',retry);
      }
      // Reuse each paper's own button so keyboard focus and a press in
      // progress cannot be reassigned to an unrelated result.
      const keep=new Set();
      for (const [i,{r,mine}] of top.entries()) {
        let b=rows.find(item=>item.r===r)?.button;
        if (!b) { b=el('button','lrow pp-row'); b.type='button'; }
        const meta=[r.a.slice(0,3).join('·'),r.journal,r.y].filter(Boolean).join(' · ');
        const body=`<b>${esc(r.t)}${mine ? ' <em class="pp-mine">내 책장</em>' : readableMark(r)}</b><span>${esc(meta)}</span>${r.ab ? `<span class="pp-ab">${paperExcerpt(r.ab,q)}</span>` : ''}`;
        if (b._summary!==body) { b.innerHTML=body; b._summary=body; }
        b.dataset.rel=i;
        if (list.children[i]!==b) list.insertBefore(b,list.children[i] || null);
        top[i].button=b; keep.add(b);
      }
      for (const old of rows) if (!keep.has(old.button)) old.button.remove();
      rows.splice(0,rows.length,...top);
      list.hidden=!rows.length;
    }
    disconnect = () => { active = false; feed.hear.delete(paint); };
    list.onclick = (e) => {
      const b = e.target.closest('[data-rel]'); if (!b) return;
      disconnect(); openPaper(rows[b.dataset.rel].r, () => { if (S.reader === rd) relatedSheet(q, true, passage); });
    };
    v.start(); feed.hear.add(paint); paint();
    paperLinks().then(paint);   // (the publishers' catalogue may add or withdraw a mark)
  };
  $('form',box).onsubmit = (e) => { e.preventDefault(); search(); };
  nearby(); if (again) search();
}

async function openFile(id, at = {}) {
  const f = fileById(id) || freshOf(id); if (!f) return;
  if (!S.reader && S.readerId === id && at.page == null && !at.mark && !at.replace) return;   // (tapped twice: it is on its way)
  const my = ++openSeq;
  shared.fgUntil = Date.now() + 8000;   // the background waits while this paper's first pages come (released once drawn)
  // what is on screen now: the paper being read (a tab switch), kept until the next is drawn
  const old = S.reader ? { reader: S.reader, id: S.readerId, host: S.reader._host || document.querySelector('.reader-host:not(.rh-next):not(.rh-wait)') } : null;
  if (old && old.id === id && at.page == null && !at.mark) return;   // (already the one on screen)
  if (old) keepRead(at.noRemember);
  dropNext();
  if (S.hwp) { S.hwp.destroy(); S.hwp = null; S.readerId = null; }
  const used = S.tabs.find((t) => t.id === id)?.at, tab = isDoc(f) ? {} : addTab(id), was = S.state.files[id];
  if (at.tab && tab.page != null && !rested(id)) at = { ...at, resume: true, ...(used < was?.at ? {} : { page: tab.page, y: tab.y, x: tab.x, zoom: tab.zoom }) };   // (read on on another device since it was left here: there)
  // (from a sheet that can be opened again from the history — a decision, a judgment: after it; another sheet: in its place)
  leaveBeside();
  // (the place is this paper's already — asked for twice in a row, or at another line of it: no second one)
  if (!old && !at.replace) noteScroll();   // (the screen it is opened from: Back goes to its line, the page read again meanwhile or not)
  const hs = history.state, again = hs?.r === id, own = at.replace || again || (hs && hs.sheet && !hs.rec), depth = (hs?.depth || 0) + (own ? 0 : 1);
  const over = hs?.r ? (hs.over || 0) + (own ? 0 : 1) : 0, place = (r) => ({ r, depth, ...(over ? { over } : {}) });   // (over: the papers under this one, toShelf)
  if (old && !own && hs?.r) history.replaceState({ ...hs, find: old.reader.findState(), pair: !!old.reader.peer }, '');   // (what was looked for in the paper read, and the one beside it: there again when it comes back)
  if (own) history.replaceState(place(id), '', '#r=' + id); else history.pushState(place(id), '', '#r=' + id);
  shared.lastDepth = depth; paintSteps();
  const host = el('div', 'reader-host rh-next');
  host.style.visibility = 'hidden'; host._depth = depth;
  document.body.appendChild(host);
  reading(true); closeRail();
  if (isDoc(f)) { await openDoc(f, host, at, my); return; }
  let cover = null;   // the card shown meanwhile on a first open, or the thin line on the paper being read
  const coverT = setTimeout(() => {
    if (my !== openSeq) return;
    if (old && old.host) old.host.classList.add('rd-busy');
    else if (!host._shown) {
      cover = el('div', 'reader-host rh-wait'); cover.card = waiting(f); cover.append(cover.card);
      document.body.insertBefore(cover, host); cover.card.focus({ preventScroll: true });
    }
  }, old ? 300 : 250);
  const drop = () => { clearTimeout(coverT); if (cover) cover.remove(); if (old && old.host) old.host.classList.remove('rd-busy'); };
  // (S.reader and S.readerId stay the paper on screen until the next is drawn: what syncs and marks meanwhile goes to the one
  // seen; a first open has no paper on screen, and is known as the one opening)
  if (!old) S.readerId = id;
  let doc;
  try {
    doc = await docOf(id, (n) => {
      if (my !== openSeq) return false;
      shared.fgUntil = Math.max(shared.fgUntil, Date.now() + (host._shown ? 1500 : 8000));   // (as long as it comes, the background waits)
      cover?.card.far(n);
    });
    if (my !== openSeq) { doc.destroy(); return; }
    const remoteMarks = navigator.onLine ? api.getMarks(id).catch(() => null) : null;
    const ocrAsk = f.ocr ? ocrData(f).catch(() => null) : null;
    let ocrT;
    const [saved, index, ocrNow] = await Promise.all([
      store.get('marks', id), store.get('texts', id).catch(() => null),
      ocrAsk && Promise.race([ocrAsk, new Promise(res => { ocrT = setTimeout(() => res(SLOW), 150); })]).finally(() => clearTimeout(ocrT))
    ]);
    const marks = saved?.marks || [];
    if (my !== openSeq) { doc.destroy(); return; }
    const ocr = ocrNow === SLOW ? null : ocrNow;
    const s = S.state.files[id], left = s && !s.done && s.page > 0 ? { page: s.page, y: s.y } : null;   // (where it was being read)
    const is = caseOf(f), rd = new Reader(host, {
      onCiting: (kind,no) => {
        const term = kind === 'court' ? (laws.courtQuery(no)?.no || no) : no;
        const box = sheet(`<div class="cs-head"><h2>${esc(no)}</h2></div><div class="cs-body"></div>`);
        box.classList.add('case-sheet');
        appendShelfCites(box,term,'내 책장 인용 논문','이 사건번호를');
      },
      onCaseFile: ({ kind, no }) => { const file = fileOfCase(kind === 'court' ? laws.courtQuery(no) || { no } : { no }); return file && file.id !== id && (() => openFile(file.id)); },
      ...(is && { onCase: () => openCase(is), contents: (texts, had) => contentsOf(texts, had, async (n) => (await pdfkit.pageItems(doc, n)).page) }),
      onPrecedents: readerPrecedents, onAdmin: readerAdmin, onBill: billSheet, onRelated: (passage) => relatedSheet(passage.text, false, passage),
      onCited: openCited, onShelf: (work) => !!shelfCopy(work),
      interp: (ask) => rules.interp(ask), onInterp: (row) => ruleSheet('expc', row),
      doc, title: shownName(f), analyze: A, marks, index, ocr: ocr && ocr.pages,
      citeTitle: () => citeName(fileById(id) || f), sourceLine: () => sourceOf(fileById(id) || f), citeOf: () => citedAs(fileById(id) || f),
      passages: passageDesk(id),   // (메모: the passage chosen, kept at the press)
      // 인쇄 쪽수, set once for the paper (po: how far its printed numbers run ahead of the PDF's; null: as read from the paper)
      po: f.po, onPrinted: async (po) => {
        if (!await doOps([{ op: 'updateFile', id, set: { po } }])) return false;
        const kept = (fileById(id)?.po ?? null) === po;
        toast(!kept ? '쪽 번호를 저장하지 못했습니다' : po == null ? '논문에서 읽은 쪽 번호로 되돌렸습니다' : '쪽 번호를 저장했습니다');
        return kept;
      },
      at: at.page != null ? { page: at.page, y: at.y || 0, x: at.x, query: at.query, nth: at.nth, mark: at.mark, memoRect:at.memoRect, find: at.find, from: at.resume ? null : left }
        : rested(id) ? { from: left, rest: true } : (s && (at.resume || !s.done) ? { page: s.page, y: s.y } : {}),
      zoom: at.zoom,
      id, tabs: tabInfo(), scan: () => scanOf(id),
      onTab: (t) => (t === S.readerId ? stayReading() : switchTab(t)),
      onTabClose: (t) => closeTab(t),
      onTabList: (at) => {   // (at: the reader's 나란히 beside its tabs. Two papers open: the other one comes at once; else the list, under it)
        const other = at && !rd.endCompare && S.tabs.length === 2 && S.tabs.find((t) => t.id !== id);
        if (other) compareFile(other.id); else tabsPanel(at);
      },
      onTabMove: (ids) => moveTabs(ids),
      prefs: S.prefs,
      onMemos: () => queueNotebook(1),   // (another device's memos, while its list is looked at)
      onClose: toShelf, backCloses,
      onNotebookChange:notifyNotebook, notebookInfo,
      onMarks: (list) => {
        // (no room on this device: straight to the server)
        const persist = () => saveMarks(id, list).catch(() => api.putMarks(id, list)).catch(() => toast('이 기기에 표시를 저장하지 못했습니다', 9000, { label:'다시 시도', fn:persist }));
        return persist();
      },
      onPrefs: (p) => { S.prefs = { ...S.prefs, ...p }; store.put('kv', 'prefs', S.prefs); },
      onPosition: (pos) => { if (!rd.dead) savePosition(id, pos, doc.numPages); },   // (dead: a last scroll heard after it closed, its pages gone)
      onShare: (b, print) => shareSheet(f, print),
      stars: f.stars || 0,
      markName: (n) => (marksNamed() ? markName(n) : ''),
      onRate: (v) => rate(id, v),
      onClearAll: () => clearAllMarks(fileById(id) || f),
      confirm: (t, x, ok) => confirmBox(t, x, ok, true),
      decision: (no, onRow) => cases.decision(no, onRow),
      article: (r) => laws.lawText(r.law).then((law) => ({ law, a: laws.findArt(law, r.art, r.sub) })),
      courtCase: (no) => laws.courtCase(no),
      // 다듬기로 보내기: the passage chosen goes to 다듬기's box, with where it was read (going back returns to that page)
      onPolish: WRITE_ON ? (text, at) => polishFrom(text, at || {}, id) : null,
      toast,
    });
    rd.docRef = doc; rd._host = host; host._reader = rd;
    await rd.start();
    if (my !== openSeq) return;   // (another paper was asked for meanwhile: it takes over; this one is dropped with its host)
    // drawn: shown in one frame, and what was on screen goes — kept where it was read on to meanwhile (two side by side: parted
    // first, which keeps it as well), and this one stays the tab last used
    if (old) {
      if (old.reader.endCompare) old.reader.endCompare(); else keepRead(at.noRemember);
      tab.at = Date.now() + 1;
      try { old.reader.destroy(); } catch (e) { /* gone */ } if (old.reader.docRef) old.reader.docRef.destroy();
    }
    S.reader = rd; S.readerId = id; if (at.page == null ? S.state.files[id] !== s : at.resume && S.state.files[id] !== was) goOn(rd); shared.readerTabsSig = JSON.stringify(tabInfo());
    if (hasDrafts()) labnext('reader', rd, { id, get title() { return citeStem(fileById(id) || f); } });   // LABNEXT-HOOK 4/4 (내 원고 창)
    host.classList.remove('rh-next'); host.style.visibility = ''; host._shown = true; host._reader = null;
    rd.focusPages();   // (only now: the reader's own focus at start fell on a hidden host)
    drop();
    document.querySelectorAll('.reader-host').forEach((h) => { if (h !== host) h.remove(); });
    noteGone(true);
    shared.fgUntil = Date.now() + 1500;   // drawn: the background goes on a moment later
    keepAwake();
    if (ocrNow === SLOW) ocrAsk.then(d => { if (d) whenReaderIdle(rd, () => rd.setOcr(d.pages)); });
    if (remoteMarks) remoteMarks.then(async remote => {
      if (remote && !rd.dead && S.reader === rd && (remote.tag !== saved?.tag || !saved)) await takeMarks(id, remote.marks || [], remote.tag);
      if (saved?.pending) await pushMarks(id);
    }).catch(() => {});
    if (index?.v === 1 && !index.ocr && !f.ocr) readAgain(rd, id, index).catch(() => {});
    if (index && !index.chars && !f.scan) scanFound(f, doc, index.pages).catch(() => {});
    if (!index && f.text) textOf(f).then((t) => { if (S.reader === rd) rd.setIndex(t); }).catch(() => {});
    return rd;
  } catch (e) {
    if (my !== openSeq) return;
    shared.fgUntil = 0;
    drop();
    if (host._reader) { try { host._reader.destroy(); } catch (x) { /* gone */ } }
    doc?.destroy(); host.remove();
    if (old && S.reader === old.reader) {   // (a switch that failed: the paper on screen stays the one read)
      if (at.replace || old.id === id) history.replaceState(place(old.id), '', '#r=' + old.id); else stepBack(() => {});
    } else {
      S.reader = null; S.readerId = null; reading(false); unplace(at); toRow(id);
    }
    toast(e.engine ? 'PDF 보기를 불러오지 못했습니다. 연결을 확인하고 다시 열어 주세요.' : e.code === 'offline' ? '이 파일은 아직 이 기기에 없습니다. 인터넷에 연결되면 열 수 있습니다.' : e.name === 'PasswordException' ? '암호가 걸린 PDF입니다'
      : (e.code === 'timeout' || api.serverDown()) && !S.cached.has(id) ? '서버에 닿지 않아 열지 못했습니다. 이 기기에 받아 둔 논문은 열 수 있습니다.' : '파일을 열지 못했습니다');
  }
}
// (Tab and a screen reader stay in the paper, off the shelf under it; a note lies over both)
const reading = (on) => { document.body.classList.toggle('reading', on); for (const x of document.querySelectorAll('.app > :not(.toast)')) x.inert = on; };
// (an open still on its way: given up. stopOpening: by Back, the paper read staying on screen)
function dropNext() { document.querySelectorAll('.reader-host.rh-next, .reader-host.rh-wait').forEach((h) => { if (h._reader) { try { h._reader.destroy(); } catch (e) { /* gone */ } if (h._reader.docRef) h._reader.docRef.destroy(); } h.remove(); }); }
export function stopOpening() {
  if (!S.reader || !document.querySelector('.reader-host.rh-next')) return false;
  openSeq++; dropNext(); S.reader._host?.classList.remove('rd-busy');
  return true;
}
// (the lit tab pressed, or Escape: the paper read stays. The history goes back to its place; a tab's press had taken that one, so it is written there again)
function stayReading() {
  if (!S.reader || !document.querySelector('.reader-host.rh-next')) return;
  const far = S.reader._host._depth - history.state.depth;
  if (far) { history.go(far); return; }
  history.replaceState({ ...history.state, r: S.readerId }, '', '#r=' + S.readerId); stopOpening();
}
// a work a footnote cites ({ title, by, y }): its file on the shelf, or null when the title (Ⅱ and (하) told apart) or the name is
// another's, or either gives no name
function shelfCopy({ title, by }) {
  const f = matchingFile(shelfTitles(), { t: title }); if (!f) return null;
  const name = (n) => papers.norm(naming.personName(n.trim()) || n), [who, own] = naming.filedBy(f.name), names = who.replace(/ 외$/, '').split(/[·,]/).map(name);
  return by.some((n) => names.includes(name(n))) && (match.bears({ t: own }, title) || match.bears({ t: title }, own)) ? f : null;
}
// … pressed: opened as a tab when it is here, else its record's sheet, else its title searched. live: the footnote still open.
// A file of another year is the work (its year misprinted, or a reprint) unless KCI has one of the year cited: a yearly survey keeps its title
async function openCited(work, live) {
  const f = shelfCopy(work), year = parseInt((f && infoOf(f) || {}).date, 10), here = () => openFile(f.id, { tab: true });
  if (f && !(year && work.y && Math.abs(year - work.y) > 1)) { here(); return; }
  let box; const say = (body) => { box = sheet(`<div class="cs-head"><h2>${esc(work.title)}</h2></div><div class="cs-body"><p class="cs-wait" role="status">${body}</p></div>`); };
  const slow = setTimeout(() => { if (live() && !f) say('검색 중…'); }, 1000);
  const row = await match.cited(work).catch(() => undefined);   // (undefined: it could not be looked up, which is not that there is none)
  clearTimeout(slow);
  if (!live() || (box && !box.isConnected)) return;
  if (f && String(row?.y) !== String(work.y)) { here(); return; }
  if (row) kciSheet(row); else if (row === null) relatedSheet(work.title, true);
  else { say('지금은 논문 자료에 닿지 않습니다 · <button type="button" class="link">다시 시도</button>'); $('.link', box).onclick = () => openCited(work, live); }
}
// a paper that could not be opened: its place in the history goes, or is the screen's where it took the place of another
function unplace(at) { if (!location.hash.startsWith('#r=')) return; if (at.replace) nav(); else history.back(); }
let wake = null, wakeT = null;
async function keepAwake() {
  clearTimeout(wakeT); wakeT = setTimeout(letSleep, 10 * 60e3);
  if (wake || !S.reader || document.hidden || !('wakeLock' in navigator)) return;
  try { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); } catch (e) { wake = null; }
}
function letSleep() { clearTimeout(wakeT); if (wake) { wake.release().catch(() => {}); wake = null; } }
let awakeAt = 0;
function nudgeAwake() { const t = Date.now(); if (S.reader && t - awakeAt > 20e3) { awakeAt = t; keepAwake(); } }
['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach((ev) => document.addEventListener(ev, nudgeAwake, { passive: true, capture: true }));
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.reader) keepAwake(); });

/* 다듬기로 보내기 (the reader's selection pop): the passage chosen is put in 다듬기's box — the draft there before it one tap
   from coming back (되돌리기) — with the line '읽던 곳: <title> · 12쪽' above it. The paper closes as it would by going back
   (its tab and page kept), and 다듬기 comes in its place in the history: Back returns to the paper at that page, and the
   line's button (‹ 읽던 곳으로) opens it there too. */
async function polishFrom(text, at, id) {
  const t = String(text || '').trim(); if (!t) return;
  const f = fileById(at.fileId || id) || fileById(id);
  // (the draft there now: the box itself when it is drawn, else as write.js keeps it — localStorage first, then IndexedDB)
  let prev = null, prevFrom = null;
  const ta0 = document.querySelector('.wr-in');
  try { prev = ta0 ? ta0.value : localStorage.getItem('shelf:write:draft'); prevFrom = JSON.parse(localStorage.getItem('shelf:write:from') || 'null'); } catch (e) { /* none kept here */ }
  if (prev == null) prev = await store.get('kv', 'write:draft').catch(() => null);
  if (!prevFrom) prevFrom = await store.get('kv', 'write:from').catch(() => null);
  const from = { title: at.title || (f ? shownName(f) : ''), page: at.label != null && at.label !== '' ? at.label : (Number.isInteger(at.page) ? at.page + 1 : ''), fileId: (f && f.id) || id, at: Number.isInteger(at.page) ? at.page : undefined };
  write.setDraft(t, { from });
  const back = shared.lastDepth;
  closeReader(true);   // (its place and tab kept: rememberTab, savePosition)
  S.view = { kind: 'write', folder: null }; S.q = ''; S.select = null;
  stopAsking(); render(); closeRail();
  // (the reader's place in the history stays where it is: 다듬기 goes on top of it)
  const n = navNow(), url = location.pathname + location.search + navHash(n);
  history.pushState({ nav: n, depth: back + 1, typed: false, key: Math.random().toString(36).slice(2), from: 'reader', reader: from.fileId, page: from.at }, '', url);
  shared.lastDepth = back + 1; paintSteps();
  const c = $('.content'); if (c) c.scrollTop = 0;
  if (prev && prev.trim() && prev.trim() !== t) toast('전에 있던 글 대신 넣었습니다', 7000, { label: '되돌리기', fn: () => write.setDraft(prev, { from: prevFrom }) });
  else toast('다듬기 칸에 넣었습니다');
  setTimeout(() => { const ta = document.querySelector('.wr-in'); if (ta && matchMedia('(pointer: fine)').matches) ta.focus({ preventScroll: true }); }, 60);
}
// '‹ 읽던 곳으로' above 다듬기's box: the paper at the page the passage came from (going back to the place in the history
// it was left at, when it is the one right behind)
function openFrom(f) {
  if (!f || !f.fileId || !fileById(f.fileId)) { toast('그 논문이 책장에 없습니다'); return; }
  const st = history.state;
  if (st && st.from === 'reader' && !st.spots && st.reader === f.fileId && S.view.kind === 'write') { history.back(); return; }
  openFile(f.fileId, Number.isInteger(f.at) ? { page: f.at } : { tab: true });
}
// a 한글 file: its own page over the shelf (app-hwp.js), in the reader's place in the history; no tab of its own
async function openDoc(f, host, at, my) {
  const old = S.reader;
  host.classList.remove('rh-next'); host.style.visibility = ''; host.classList.add('hw-host');
  const card = waiting(f); host.replaceChildren(card); card.focus({ preventScroll: true });
  if (old) { old.endCompare?.(); try { old.destroy(); } catch (e) { /* gone */ } if (old.docRef) old.docRef.destroy(); S.reader = null; }
  document.querySelectorAll('.reader-host').forEach((h) => { if (h !== host) h.remove(); });
  S.readerId = f.id;
  try {
    const { openHwpFile } = await import('./app-hwp.js');
    const v = await openHwpFile(host, f, { query: at.query, far: (n) => { if (my !== openSeq) return false; card.far(n); }, again: () => openFile(f.id, { replace: true }) });
    if (my !== openSeq) { v.destroy(); return; }
    S.hwp = v; await v.render();
  } catch (e) {
    if (my !== openSeq) return;
    host.remove(); S.hwp = null; S.readerId = null; reading(false); unplace(at);
    render(); toRow(f.id); toast(e.hwp ? e.message : e.code === 'offline' || !navigator.onLine ? '이 파일은 아직 이 기기에 없습니다. 인터넷에 연결되면 열 수 있습니다.' : '파일을 열지 못했습니다');
  }
}
// the shelf again, after a paper or one that did not open: Tab and PageDown go on from its row
function toRow(id) { if (document.activeElement === document.body && matchMedia('(pointer: fine)').matches) $(`.content .row[data-file="${id}"] .meta`)?.focus({ preventScroll: true }); }
// where the paper on screen is read: in its tab, and as its own place (not a passage only looked at)
function keepRead(noTab) {
  const rd = S.reader;
  if (!noTab) rememberTab();
  if (!rd.looking) savePosition(S.readerId, rd.place(), rd.N, true, rd.movedAt);
}
function closeReader(silent, noRemember) {
  if (!S.reader && !S.readerId) return;
  openSeq++;   // (an open on its way is given up)
  const id = S.readerId;
  if (S.hwp) { S.hwp.destroy(); S.hwp = null; }
  S.reader?.endCompare?.();   // (first: the place is read from the whole screen)
  if (S.reader) { keepRead(noRemember); const d = S.reader.docRef; S.reader.destroy(); if (d) d.destroy(); }
  document.querySelectorAll('.reader-host').forEach((h) => { if (h._reader && h._reader !== S.reader) { try { h._reader.destroy(); } catch (e) { /* gone */ } if (h._reader.docRef) h._reader.docRef.destroy(); } h.remove(); });
  S.reader = null; S.readerId = null; shared.memoSnapshotDirty=true; letSleep();
  reading(false);
  upSay();   // (the word on new papers that waited while this one was read)
  if (watchList().some((w) => Date.now() - (w.chk || 0) > WATCH_DAY)) watchSoon(10000);   // (what waited while the paper was read)
  if (silent) return;
  render(); toRow(id);
}
// A paper in two columns whose kept text was read straight across them (v 1): read again from the PDF in hand while it is
// open, a moment after it is drawn, and kept on this device. Marks and memos lie on the page, not in this text.
async function readAgain(rd, id, index) {
  const open = () => S.reader === rd && !rd.dead;
  await new Promise((r) => setTimeout(r, 4000));
  if (!open() || !rd.pages.some((p) => p.items && A.twoColumns(p.items, rd.stats))) return;
  const stop = new AbortController(), t = await pdfkit.textIndex(rd.doc, A, () => { if (!open()) stop.abort(); }, stop.signal);
  const next = { ...(await store.get('texts', id) || index), v: t.v, pages: t.pages, chars: t.chars, outline: t.outline.length ? t.outline : index.outline };
  await store.put('texts', id, next);
  if (open() && !rd.findQ) rd.setIndex(next);
}

export { getBytes, compareFile, openFile, openFrom, closeReader };
