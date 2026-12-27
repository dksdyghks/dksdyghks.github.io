// 책장 (app.js's part): 국회 계류 법안
import * as api from './api.js';
import { cases, laws, bills, moleg, rules, pfind, precq, hjq, ccnews, $, esc, el, unreached, offline, S, I, fileById } from './app.js';
import { setText, patchList, render, labnext } from './app-draw.js';
import { stopAsking } from './app-head.js';
import { showEvidence } from './app-memos.js';
import { caseCardFav, caseSheetFav } from './app-law-favs.js';
import { snipsHtml, pageHits } from './app-search.js';
import { openPaper, paperLinkText } from './app-papers-find.js';
import { kciIssue, kciWhen, titleHtml } from './app-kci.js';
import { paperLinks, readableMark, keepOrigin, returnFromCitation, paperGo, matchingFile, shelfTitles } from './app-paper-sheet.js';
import { hintOf, lawView, sayResult, lawErr, goneText } from './app-law-screens.js';
import { linkByl, copyText } from './app-tables.js';
import { compareFile, openFile } from './app-reading.js';
import { printedPage } from './app-marks.js';
import { OPEN } from './research.js';
import { upload } from './app-upload.js';
import { partsOf } from './app-outline.js';
import { fileOfCase, isOfCase, keptCase } from './app-paper-info.js';
import { asLeft, hereLine, nav, noteScroll, scrollBackTo, secKey, secScroll, toast, sheetRec, placeOf, leaveSheet, sheet, closeSheet, nameHtml, shownName } from './app-ui.js';
/* ---------- 국회 계류 법안 ---------- */
// Under an article, the bills now before the Assembly that would change it; under a whole law, all of them, newest first.
// The first look at a law with many bills takes a while (the server reads each bill's 주요내용): what is found shows as it comes.
const billRows = new Map();   // bill number → { x, law }: the rows on screen, for their sheets
const billArtsText = (x, max = 4) => (x.arts && x.arts.length ? x.arts.slice(0, max).map((k) => { const a = bills.artOf(k); return a ? laws.artLabel(a) : k; }).join(' · ') + (x.arts.length > max ? ` 외 ${x.arts.length - max}개` : '') : '');
function billRow(x, law, here) {
  billRows.set(x.no, { x, law });
  const arts = here ? billArtsText({ arts: x.arts.filter((k) => k !== here) }, 3) : billArtsText(x);
  const meta = [here && arts ? '함께 바꾸는 조문 ' + arts : arts, bills.byText(x), bills.dateText(x.date), bills.stepText(x)].filter(Boolean);
  return `<button type="button" class="lrow bill-row" data-bill="${esc(x.no)}"><b>${esc(x.gist || x.name)}</b><span>${meta.map(esc).join(' · ')}</span>${x.gist ? '' : '<span class="lr-o">주요내용을 읽는 중…</span>'}</button>`;
}
/* Under an article (or a law), one line of 48 px — '이 조문을 고치는 계류 법안 3건 ›', '… 없음 · 개정안 291건 중' — that
   opens the bills on a tap. It never grows by itself, however long the server takes or however many bills it finds. */
function billLine(at, law, a, live) {
  if (!at || !bills.byAssembly(law.full)) return;   // a 시행령 or 규칙 is not amended by the Assembly
  const name = law.full, here = a ? bills.artKey(a.art, a.sub) : null;
  let more = 10, d0 = null, open = false;
  at.innerHTML = '<button type="button" class="bill-line" aria-expanded="false"><span class="bl-t">국회 계류 법안</span><small class="bl-s">불러오는 중</small></button><section class="bill-sec" hidden></section>';
  const btn = $('.bill-line', at), sec = $('.bill-sec', at);
  const whole = () => `<button type="button" class="law-eg" data-lq="${esc(name)}">${esc(name)} 계류 법안 전체 보기</button>`;
  const say = (t, sm) => { btn.innerHTML = `<span class="bl-t">${t}</span>${sm ? `<small class="bl-s">${esc(sm)}</small>` : ''}`; };
  const rowsOf = (d) => (here ? bills.touching(d, a.art, a.sub) : d.rows);
  const line = (d) => {
    const rows = rowsOf(d), reading = d.missing > 0 && !d.stale && !d.stalled;
    const when = d.at ? `${bills.dateText(new Date(d.at + 9 * 3600e3).toISOString().slice(0, 10))} 기준` : '';
    btn.disabled = !rows.length && !reading && !d.total;   // (none: a line to read, not a button)
    if (rows.length) say(`${here ? '이 조문을 고치는 계류 법안' : '국회 계류 법안'} <b>${rows.length}건</b>`, reading ? `주요내용 살피는 중 ${d.total - d.missing}/${d.total}` : when);
    else if (reading) say(here ? '이 조문을 고치는 계류 법안 검색 중' : '국회 계류 법안 검색 중', `${d.total - d.missing}/${d.total}`);
    else if (!d.total) { say('계류 중인 개정안 없음', when); open = false; sec.hidden = true; }
    else { say(`${esc(name)} 계류 법안 <b>${d.total}건</b>`, when); btn.dataset.lq = name; btn.removeAttribute('aria-expanded'); open = false; sec.hidden = true; }   // (none names the article's number — which is not to say none would change it: to the law's own list)
  };
  const panel = (d) => {
    const rows = rowsOf(d), when = d.at ? `${bills.dateText(new Date(d.at + 9 * 3600e3).toISOString().slice(0, 10))} 기준` : '';
    const list = rows.slice(0, more);
    sec.innerHTML = `<div class="list law-list">${list.map((x) => billRow(x, law, here)).join('') || '<p class="none">이 조문을 고치는 법안 검색 중…</p>'}${rows.length > list.length ? `<button type="button" class="more bill-more">더 보기 · ${list.length} / ${rows.length}</button>` : ''}</div>
      <p class="law-note bill-foot">${here ? `${whole()} · ` : ''}열린국회정보${when ? ` · ${when}` : ''}${d.stale ? ' · 지금은 국회 의안정보에 닿지 않아 전에 받은 목록입니다' : d.stalled && d.missing ? ` · 법안 ${d.missing}건의 주요내용은 아직 읽지 못했습니다` : ''}</p>`;
    const mb = $('.bill-more', sec); if (mb) mb.onclick = () => { more += 20; panel(d); };
  };
  btn.onclick = () => {
    if (btn.dataset.lq) return;   // (goes to the law: app-list.js)
    open = !open; btn.setAttribute('aria-expanded', String(open)); sec.hidden = !open;
    if (open) { if (d0) panel(d0); else sec.innerHTML = '<p class="law-note">국회 의안정보를 불러오는 중…</p>'; }
  };
  const draw = (d) => { if (!live() || !at.isConnected || !d) return; d0 = d; line(d); if (open) panel(d); };
  bills.pending(name, draw).then(draw, (e) => {
    if (!live() || !at.isConnected) return;
    const t = offline(e) ? unreached('국회 계류 법안을 볼 수 있습니다', '열어 보세요') : '지금은 국회 의안정보에 닿지 않습니다';
    say(esc(t)); btn.disabled = true; sec.hidden = true; open = false; btn.setAttribute('aria-expanded', 'false');   // (opened before it failed: closed with it)
  });
}
// one bill: who proposed it and how far it has gone, its 제안이유 및 주요내용 (the articles it names, one tap away), the
// meetings that took it up, and its page at 의안정보시스템 (검토보고서·원문)
function billSheet(x, law) {
  const name = law.full;
  const arts = (x.arts || []).map((k) => { const a = bills.artOf(k); return a ? `<button type="button" data-art="${esc(name + ' ' + laws.artLabel(a))}">${laws.artLabel(a)}</button>` : ''; }).join('');
  const step = bills.stepText(x) + (x.step !== '접수' && x.stepAt ? ` (${bills.dateText(x.stepAt)})` : '');
  const box = sheet(`<div class="cs-head"><h2>${esc(x.name)}</h2></div><div class="cs-body">
    <div class="cs-meta">의안번호 ${esc(x.no)} · ${esc(bills.byText(x))} · ${esc(bills.dateText(x.date))} 제안</div>
    <div class="cs-meta">${esc(step)}</div>
    ${arts ? `<div class="bill-arts">${arts}</div>` : ''}
    <section class="cs-sec bill-sum"><p class="cs-wait">제안이유 및 주요내용을 불러오는 중…</p></section>
    <section class="cs-sec bill-min" hidden></section>
  </div><div class="row-btns"><a class="btn ghost" href="${bills.likms(x)}" target="_blank" rel="noopener">${x.review ? '검토보고서 · 원문' : '원문'} (의안정보시스템)</a><button type="button" class="btn ghost cs-copy">인용 복사</button><button type="button" class="btn ghost ev-add">메모에 담기</button></div>`);
  box.classList.add('case-sheet', 'bill-sheet');
  $('.cs-copy', box).onclick = () => copyText(bills.cite(x));
  $('.ev-add',box).onclick=()=>showEvidence({kind:'의안',title:x.name,cite:bills.cite(x),url:bills.likms(x)},box);
  const sum = $('.bill-sum', box), min = $('.bill-min', box);
  // the articles a bracket names ("(안 제24조제1항 및 제24조의2 신설)"), each one tap from its text in this law
  const linkArts = (t) => esc(t).replace(/\(\s*안\s*제[^()]*\)/g, (g) => g.replace(/제\s*(\d+)\s*조(?:\s*의\s*(\d+))?/g, (m, n, sub) => `<button type="button" class="case-ln" data-art="${esc(name)} 제${n}조${sub ? '의' + sub : ''}">${m}</button>`));
  const read = () => bills.one(x).then((d) => {
    if (!box.isConnected) return;
    const t = String(d.summary || '').replace(/\r/g, '').trim();
    if (d.summary === null) { sum.innerHTML = '<p class="cs-wait">지금은 제안이유 및 주요내용을 불러오지 못했습니다</p>'; cases.askAgain(sum, read); }
    else sum.innerHTML = t ? t.split(/\n\s*\n+/).map((p) => p.trim()).filter(Boolean).map((p) => (/^(?:제안이유(?:\s*및\s*주요내용)?|주요내용|참고사항)$/.test(p) ? `<h4>${esc(p)}</h4>` : `<p>${linkArts(p)}</p>`)).join('') : '<p class="cs-wait">제안이유 및 주요내용이 아직 실리지 않았습니다. 의안정보시스템에서 원문을 보세요.</p>';
    if (d.minutes && d.minutes.length) {
      min.hidden = false;
      min.innerHTML = `<h4>회의록</h4><div class="bill-mins">${d.minutes.map((m) => `<a href="${esc(m.url)}" target="_blank" rel="noopener"><b>${esc(m.kind || '회의록')}</b><span>${esc([m.sess, m.dgr].filter(Boolean).join(' '))} · ${esc(bills.dateText(m.date))}</span></a>`).join('')}</div>`;
    }
  }, (e) => { if (box.isConnected) { sum.innerHTML = `<p class="cs-wait">${offline(e) ? unreached('제안이유 및 주요내용을 볼 수 있습니다', '열어 보세요') : '지금은 제안이유 및 주요내용을 불러오지 못했습니다'}</p>`; cases.askAgain(sum, read); } });
  read();
  sheetLinks(box, null, null, null);
}
// a court's judgment (대법원 and the other courts, as 법제처 publishes them); a number two courts share shows the other too
// (file: the judgment itself, kept in 책장, which bears its number and day out)
const courtNone = (q, file) => (file ? '법제처가 공개한 판결 가운데 이 사건이 없습니다.' : q.date ? '인용의 선고일과 일치하는 판례를 확인하지 못했습니다. 법원·사건번호·선고일은 원문에서 확인해 주세요.'
  : '법제처가 공개한 판결 가운데 이 사건이 없습니다. 공개되지 않은 판결이거나 번호가 다를 수 있습니다.');
/* A judgment 법제처 has not published (2031두101, in 판례공보 but not in the public set): what can be known of it all the same.
   Its court and day, as the question or the shelf's papers cite it ('대법원 2011. 6. 30. 선고', in a line held from the start);
   the ways to it — 국가법령정보센터's search and 대법원 종합법률정보 (its number copied on the way, to paste there); and, in a sheet,
   the shelf's papers that cite it with their pages. */
const GLAW = 'https://glaw.scourt.go.kr/';
const COURT_AT = /(대법원|대판|[가-힣]{2,10}(?:고등법원|지방법원|행정법원|가정법원|특허법원|고법|지법|행법)(?:\s?[가-힣]{2,4}지원)?)[\s,]*((?:19|20)\d{2})\s*\.\s*(\d{1,2})\s*\.\s*(\d{1,2})\s*\.?\s*(선고|자)?\s*$/;
function courtDayIn(texts) {   // the court and day most of the texts put just before the number
  const n = new Map();
  for (const t of texts) {
    const m = COURT_AT.exec(String(t || '').replace(/\s+/g, ' ').slice(-60)); if (!m) continue;
    const k = `${m[1] === '대판' ? '대법원' : m[1]} ${m[2]}. ${Number(m[3])}. ${Number(m[4])}. ${m[5] || '선고'}`;
    n.set(k, (n.get(k) || 0) + 1);
  }
  return [...n.entries()].sort((a, b) => b[1] - a[1])[0] || null;
}
const courtSaid = (q) => [q.court, q.date && laws.dateText(q.date.replace(/-/g, '')), q.no].filter(Boolean).join(' ');   // ('대법원 2022. 8. 25. 2020도6061': not known to be a 판결 or a 결정)
// (file: this very judgment stands on the shelf already, so nothing is asked to be put in)
const courtMissHtml = (ref, no, why, file) => `<div class="law-card court-miss"><div class="lc-h"><b>${esc(ref)}</b><span>법원 판결</span></div>
  <p class="law-note cm-day">${OPEN ? '' : '&nbsp;'}</p><p class="law-note">${why}</p>
  <div class="lc-acts">${laws.ownWay(ref)}<a class="btn ghost small" href="${laws.lawGoKr.precSearch(no)}" target="_blank" rel="noopener">국가법령정보센터에서 검색</a><a class="btn ghost small" href="${GLAW}" target="_blank" rel="noopener" data-copy-no="${esc(no)}">대법원 종합법률정보에서 검색</a>${file ? '' : laws.fileWay()}</div></div>`;
function courtDayLine(box, q, results) {
  const line = $('.cm-day', box); if (!line) return;
  const fromQ = courtDayIn([String(q || '').replace(/\s*\d{2,4}\s*[가-힣]{1,3}\s*\d+[\s\S]*$/, '')]);   // ('대법원 2011. 6. 30. 선고 2031두101 판결' pasted)
  const fromP = results && results.length ? courtDayIn(results.flatMap((r) => r.snips.map((x) => x.a))) : null;
  const hit = fromQ || fromP;
  if (!hit) return;
  setText(line, fromQ ? hit[0] : `${hit[0]} · 내 책장 논문 ${results.length}편이 인용한 대로`);
  const way = $('.lc-acts a', box), no = way?.dataset.copyNo;   // (asked by its number alone: its court is known now)
  if (no) way.outerHTML = laws.ownWay(`${hit[0]} ${no}`) || way.outerHTML;
}
// (beside it, those it may be and those that cite it: later.js offer)
const courtOffer = (box, ref) => import('./later.js').then((L) => L.offer($('.court-miss .lc-acts', box), ref)).catch(() => {});
async function courtCard(box, q, live, mineP = null, asked = '') {
  const ref = laws.courtRef(q), own = keptCase(q);
  const file = fileOfCase(own), here = hereLine(lawView() && file), plain = (why) => here + courtMissHtml(courtSaid(q), q.no, why, file);
  box._again = () => live() && courtCard(box, q, live, mineP, asked);   // (its file put in: app-judg.js)
  box.innerHTML = `<h2 class="sec-h">법원 판결</h2><p class="none">판결 검색 중…</p>`;
  try {
    const d = await laws.courtCase(ref);
    if (!live()) return;
    if (!d && own !== q) return courtCard(box, own, live, mineP, asked);   // (none of that number alone is public: the one kept here)
    const apart = d && file && laws.courtName(d.courtName) !== laws.courtName(own.court);   // (the one kept here is another court's of that number)
    const others = d ? [...new Set([...d.others || [], ...(apart ? [own.court] : [])])] : [];
    const head = d && (d.points || d.summary || cases.partOf(d.reason, '주문') || d.reason || '').split('\n').find((l) => l.trim()) || '';
    box.innerHTML = d ? `<h2 class="sec-h">법원 판결</h2>${apart ? '' : here}${caseCardFav(`<button type="button" class="case-card" data-court-open="${esc(ref)}"><b>${esc(d.name || d.no)}</b><span>${esc(laws.courtCite(d))}</span>${head ? `<em>${esc(head.length > 160 ? head.slice(0, 158) + '…' : head)}</em>` : ''}</button>`, d)}`
      + (others.length ? `<p class="law-note court-also">같은 번호의 다른 판결 ${others.map((c) => `<button type="button" class="law-eg" data-cq="${esc(c + ' ' + q.no)}">${esc(c)}</button>`).join(' · ')}</p>` : '')
      + (d.note ? `<p class="law-note">${esc(d.note)}</p>` : '') : plain(courtNone(q, file));
    if (d) precq.nowOf(String(d.courtName || '').replace(/\s+/g, ''), d.filed?.no || d.no).then((now) => { if (now && live()) $('.case-card > span', box).insertAdjacentHTML('beforeend', `\u00a0·\u00a0<span class="pq-now">${esc(now)}</span>`); }, () => {});
    if (!d) { courtOffer(box, ref); box.onclick = (e) => { const b = e.target.closest('[data-court]'); if (b) courtSheet(b.dataset.court); }; courtDayLine(box, asked, null); const mp = mineP && mineP(); if (mp) mp.then((rs) => { if (live() && box.isConnected) courtDayLine(box, asked, rs); }); }
  } catch (e) {
    if (live()) { box.innerHTML = plain(lawErr(e)); cases.askAgain(box, box._again); courtDayLine(box, asked, null); const mp = mineP && mineP(); if (mp) mp.then((rs) => { if (live() && box.isConnected) courtDayLine(box, asked, rs); }); }
  }
}
function lawLinkCard(a, why, e) {
  const label = `${a.law}${a.art ? ` ${laws.artLabel(a)}` : ''}${a.para ? ` 제${a.para}항` : ''}`;   // (no article: the law itself)
  const msg = OPEN && why === 'nolaw' ? lawErr({ code: why }) : why === 'nolaw' ? '현행 법령 가운데 이 이름의 법령이 없습니다. 폐지되었거나 이름이 바뀐 법률일 수 있습니다 — 정식 이름이나 약칭으로 검색해 보세요.'
    : why === 'repealed' ? `폐지된 법률입니다${goneText(e)}. 이 조문을 다룬 판례는 아래 ‘이 조문의 판례’에서 볼 수 있습니다.`
    : offline(e) ? unreached('볼 수 있습니다', '열어 보세요') : '지금은 불러오지 못했습니다';
  return `<div class="law-card"><div class="lc-h"><b>${esc(label)}</b></div>
    <p class="law-note">${msg}</p>
    <div class="lc-acts"><a class="btn ghost small" href="${laws.lawGoKr.search(a.law === '헌법' ? '대한민국헌법' : a.law)}" target="_blank" rel="noopener">국가법령정보센터에서 검색</a></div></div>`;
}
// A page excerpt is evidence of a citation, never a classification of the author's position.
// Bound retained text and use the same offsets as the existing reader links.
function citedPassage(text,page,start,end) {
  const lo = Math.max(0,start-190), hi = Math.min(text.length,end+190);
  const clean = s => s.replace(/\s+/g,' ');
  return {page, a:(lo ? '…' : '') + clean(text.slice(lo,start)),
    w:clean(text.slice(start,end)), b:clean(text.slice(end,hi)) + (hi<text.length ? '…' : '')};
}
function citedPair(results) {
  const seen = new Set();
  const rows = results.filter(r => {
    if (!r.passages?.length || seen.has(r.f.id)) return false;
    seen.add(r.f.id); return true;
  });
  if (rows.length < 2) return null;
  const files = [0,1], pos = [0,0];
  const row = side => rows[files[side]];
  const current = side => ({r:row(side), index:pos[side], s:row(side).passages[pos[side]]});
  return { rows, current, pick(side,i) {
    if (!Number.isInteger(i) || !rows[i] || files[1-side] === i) return;
    files[side] = i; pos[side] = 0;
  }, turn(side,step) {
    const next = pos[side]+step;
    if (Number.isInteger(next) && row(side).passages[next]) pos[side] = next;
  } };
}
function citedPanel(sec,results,term) {
  const pair = citedPair(results);
  if (!pair) return;
  const details = el('details','cite-pair','<summary>두 논문 인용문 비교</summary>');
  sec.insertBefore(details, $('.cs-cites',sec));
  details.ontoggle = () => {
    if (!details.open || details.querySelector('.cp-grid')) return;
    const grid = el('div','cp-grid');
    const intro = el('p','cp-hint');
    intro.textContent = term + ' · 사건번호가 일치하는 쪽의 발췌입니다. 법원과 인용 취지는 원문에서 확인하세요.';
    const both = el('button','btn ghost small','두 원문 나란히 열기');
    both.type = 'button';
    details.append(intro,grid,both);
    const panes = ['첫 번째','두 번째'].map((label,side) => {
      const pane = el('div','cp-pane',`<select aria-label="${label} 논문"></select><b></b>
        <div class="cp-nav"><button type="button" aria-label="${label} 논문 이전 인용">‹</button>
        <span aria-live="polite"></span><button type="button" aria-label="${label} 논문 다음 인용">›</button></div>
        <p class="cp-text" tabindex="0" aria-label="${label} 논문 인용 문맥"></p>
        <button type="button" class="cp-source"></button>`);
      const choose = $('select',pane), text = $('.cp-text',pane);
      const [prev,next,source] = pane.querySelectorAll('button');
      const refresh = () => {
        const {r,s,index} = pair.current(side);
        const other = pair.current(1-side).r;
        const printed = r.o == null ? '' : printedPage(s.page,r.o) + ' · ';
        const place = printed + 'PDF ' + (s.page+1) + '쪽';
        $('b',pane).innerHTML = nameHtml(r.f);
        choose.value = String(pair.rows.indexOf(r));
        for (const option of choose.options) option.disabled = pair.rows[option.value] === other;
        choose.hidden = pair.rows.length === 2;
        prev.disabled = !index; next.disabled = index+1 >= r.passages.length;
        $('.cp-nav span',pane).textContent = (index+1) + ' / ' + r.passages.length + (r.n>r.passages.length ? ' (전체 '+r.n+'곳)' : '');
        text.innerHTML = esc(s.a) + '<mark>' + esc(s.w) + '</mark>' + esc(s.b);
        source.textContent = place + ' 열기';
        source.setAttribute('aria-label',label+' 논문 '+place+' 열기');
        const mark = $('mark',text);
        text.scrollTop += mark.getBoundingClientRect().top - text.getBoundingClientRect().top - text.clientHeight/2 + mark.offsetHeight/2;
      };
      if (pair.rows.length > 2) pair.rows.forEach((r,i) => choose.add(new Option(shownName(r.f),String(i))));
      choose.onchange = () => {
        pair.pick(side,Number(choose.value)); refresh();
        const other = panes[1-side].choose;
        for (const opt of other.options) opt.disabled = opt.value === choose.value;
      };
      prev.onclick = () => { pair.turn(side,-1); refresh(); };
      next.onclick = () => { pair.turn(side,1); refresh(); };
      source.onclick = () => {
        const {r,s} = pair.current(side);
        if (!fileById(r.f.id)) return toast('책장에서 이 논문을 찾을 수 없습니다.');
        leaveSheet(); openFile(r.f.id,{page:s.page,query:term,nth:s.nth});
      };
      grid.append(pane);
      return {refresh,choose};
    });
    panes.forEach(p => p.refresh());
    both.onclick = async () => {
      const [a,b] = [pair.current(0),pair.current(1)];
      if (![a,b].every(x => fileById(x.r.f.id))) return toast('책장에서 논문을 찾을 수 없습니다.');
      leaveSheet();
      const rd = await openFile(a.r.f.id,{page:a.s.page,query:term,nth:a.s.nth});
      if (rd && S.reader === rd && !rd.dead) compareFile(b.r.f.id,b.s.page);
    };
  };
}
// the shelf's own papers that name this case (by its number), each with the page to jump to — added inside a case sheet
// (the number as papers write it is found in its 등 form too — '2007헌마1001등' holds '2007헌마1001', and a longer number
// never matches a shorter one: pageHits. onDone(results): what was found, once every paper is read — 평석 찾기 puts these first)
function appendShelfCites(box, term, label, what = '이 결정을', onDone = null, at = null) {
  if (OPEN || !term || box.dataset.cited) return null;
  box.dataset.cited = '1';
  const body = $('.cs-body', box); if (!body) return null;
  // (its place at the sheet's foot from the start — how far the reading has come, then how many papers, or one line saying
  // that none of them does: the section never goes away)
  const sec = el('section', 'cs-sec cs-shelf');
  sec.innerHTML = `<h4>${esc(label)} <span class="sec-n">검색 중</span></h4><div class="cs-cites"></div><p class="cs-wait cs-none" hidden></p>`;
  if (at && at.parentNode === body) body.insertBefore(sec, at); else body.appendChild(sec);
  const list = $('.cs-cites', sec), n = $('.sec-n', sec), none = $('.cs-none', sec);
  const q = term.replace(/\s+/g, '');
  pageHits([q], () => sec.isConnected, (results, done, all) => {
    results = results.filter((r) => !isOfCase(r.f, q));   // (the judgment itself, kept here)
    setText(n, done < all ? `검색 중 ${done}/${all}` : results.length ? `${results.length}개` : '없음');
    patchList(list, results.slice(0, 20), (r) => r.f.id, (r) => `<div class="cs-cite"><b>${nameHtml(r.f)}</b>${snipsHtml(r, term)}</div>`);
    const nt = done === all && !results.length ? (all ? `내 책장 파일 ${all}개에는 ${what} 인용한 곳이 없습니다` : '본문을 읽은 파일이 아직 없습니다') : '';
    setText(none, nt); if (none.hidden !== !nt) none.hidden = !nt;
    if (done === all && results.length > 1) citedPanel(sec,results,term);
    if (done === all && onDone) { const f = onDone; onDone = null; f(results); }
  },null,true);
  box.addEventListener('click', (e) => { const o = e.target.closest('.cs-cites [data-open]'); if (o) { leaveSheet(); openFile(o.dataset.open, { page: Number(o.dataset.page), query: o.dataset.q, nth: Number(o.dataset.nth) }); } });
  return sec;
}
/* 평석 찾기: at the foot of a decision's or a judgment's sheet, the papers written on the case — the shelf's own first, then
   those the KCI index and 국회도서관 hold (pfind.aboutCase: a title or an abstract naming its number), eight at most, the rest
   one tap away in 논문 찾기. Its head is there from the start and stays ('찾지 못했습니다' when none); it is asked once the
   section comes into view (a sheet opened and closed asks the library nothing). */
let aboutIO = null;
function aboutSec(box, no, d, here) {   // (here: the sheet's place, for the ‹ of a paper opened over it)
  if (!no || box.dataset.about || typeof pfind.aboutCase !== 'function') return;
  box.dataset.about = '1';
  const body = $('.cs-body', box); if (!body) return;
  const sec = el('section', 'cs-sec cs-about');
  sec.innerHTML = `<h4>이 사건을 다룬 논문 <span class="sec-n"></span></h4><div class="list law-list cs-about-l"></div><p class="cs-wait cs-none" hidden></p><p class="cs-about-go"><button type="button" class="law-eg cs-about-more">논문에서 ‘${esc(no)}’ 검색 ›</button></p>`;
  body.appendChild(sec);
  const n = $('.sec-n', sec), list = $('.cs-about-l', sec), none = $('.cs-none', sec);
  const recs = [];
  const go = () => {
    setText(n, '검색 중');
    const shelf = shelfTitles();
    const onShelf = (r) => matchingFile(shelf, r), more = d ? [...new Set([...cases.scanCases(String(d.info || '').replace(/[‧⋅•]/g, '·')).map((c) => c.no), d.filed, d.no])].filter((x) => x && x !== no) : [];   // (numbers decided with it: a paper may name one of those)
    pfind.caseResults(no, { shelf: (r) => !!onShelf(r), more }).then(({rows,failed,limited,no: named}) => {
      if (!sec.isConnected) return;
      if (named && named !== no) { no = named; setText($('.cs-about-more', sec), `논문에서 ‘${no}’ 검색 ›`); }
      const shown = rows.slice(0, 8);
      recs.push(...shown);
      const whole = !limited && !failed;   // (a number only of all of them)
      setText(n, rows.length && whole ? `${rows.length}편` : '');
      const html = () => shown.map((r, i) => {
        const f = r.onShelf ? onShelf(r) : null;
        const who = (r.a || []).length > 3 ? r.a.slice(0, 3).join('·') + ' 외' : (r.a || []).join('·');
        const iss = kciIssue({ journal: r.journal, v: r.v, i: r.i }), when = kciWhen({ y: r.y, m: r.m });
        const meta = [who, [r.journal, iss].filter(Boolean).join(' '), when].filter(Boolean).map(esc).join(' · ');
        return `<button type="button" class="lrow pp-row" data-about="${i}"${f ? ` data-about-file="${f.id}"` : ''}><b>${titleHtml(r.t, (f ? ' <em class="pp-mine">내 책장</em>' : '') + readableMark(r))}</b><span>${meta}</span></button>`;
      }).join('');
      const first = list.innerHTML = html();
      // (the publishers' catalogue, when it comes after the papers, may add or withdraw a mark)
      paperLinks().then(() => { const now = html(); if (sec.isConnected && now !== first) list.innerHTML = now; });
      if (rows.length > shown.length) setText($('.cs-about-more', sec), `논문 검색에서 ‘${no}’ 더 보기${whole ? ` · ${rows.length}편` : ''} ›`);
      const nt = failed===4 ? '지금은 논문 자료에 닿지 않습니다' :
        failed ? '일부 자료는 확인하지 못했습니다' : rows.length ? '' : '제목과 초록에서 이 사건번호를 찾지 못했습니다';
      setText(none, nt); if (none.hidden !== !nt) none.hidden = !nt;
    });
  };
  if (!aboutIO) aboutIO = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { aboutIO.unobserve(e.target); const f = e.target._go; e.target._go = null; if (f) f(); } }, { rootMargin: '240px' });
  sec._go = go; aboutIO.observe(sec);
  sec.addEventListener('click', (e) => {
    if (e.target.closest('.cs-about-more')) { leaveSheet(); paperGo(no); return; }
    const b = e.target.closest('[data-about]'); if (!b) return;
    if (b.dataset.aboutFile) { leaveSheet(); openFile(b.dataset.aboutFile); return; }
    const r = recs[Number(b.dataset.about)], at = here(), open = () => openPaper(r, trailBack(at));
    if (r) sheetRec({ kind: 'paper', key: keepOrigin(open), trail: at }, open);
  });
}
// read in the list's place, the whole text stands open: its parts beside it are the way through (app-outline.js)
const readOpen = (box) => { const all = box.closest('.page') && $('.cs-fold[data-part="reason"]', box); if (all) all.open = true; };
// said: what the paper it is opened from says about it (quoted.js)
function courtSheet(no, trail = [], said = null) {
  const askedCourt = laws.courtQuery(no) || { no }, bare = askedCourt.no, file = fileOfCase(askedCourt);
  const box = sheetRec({ kind: 'court', no, trail }, `<div class="cs-head">${trail.length ? `<button class="ib cs-back" aria-label="뒤로">${I.back}</button>` : ''}<h2>${esc(courtSaid(askedCourt))}</h2></div><div class="cs-body"><p class="cs-wait">불러오는 중…</p></div><div class="row-btns"><button class="btn ghost cs-copy" hidden>인용 복사</button><button type="button" class="btn ghost ev-add" hidden>메모에 담기</button></div>`);
  box.classList.add('case-sheet', 'cs-tall');
  const body = $('.cs-body', box), h = $('h2', box), cp = $('.cs-copy', box);
  box._again = () => courtSheet(no, trail, said);   // (its file put in: app-judg.js)
  // (not among the published judgments, or not reached: its day as the papers cite it, the two ways to it, and the papers)
  const missing = (why, failed) => {
    body.innerHTML = courtMissHtml(courtSaid(askedCourt), bare, why, file); sayHere(body, file);
    if (failed) cases.askAgain(body, box._again);
    courtOffer(body, no);
    courtDayLine(body, no, null);
    appendShelfCites(box, bare, '내 책장에서 이 판결을 인용한 곳', '이 판결을', (rs) => { if (box.isConnected) courtDayLine(body, no, rs); });
    aboutSec(box, bare, null, here);
  };
  // 대법원's judgments of these weeks stand in its own news alone (court.js): drawn from there at once; an older one is looked for
  // there when the collections do not have it
  const near = ccnews.known(askedCourt);
  const orNews = (why, failed) => ccnews.find(askedCourt).catch(() => null).then((x) => { if (!box.isConnected) return; if (x) newsJudgment(box, x); else missing(why, failed); });
  const read = () => laws.courtCase(no).then((d) => {
    if (!box.isConnected) return;
    if (!d) { orNews(courtNone(askedCourt, file)); return; }
    h.textContent = laws.courtCite(d); body.innerHTML = cases.judgmentView(d); sayHere(body, file); readOpen(box); cases.wireCase(body, d);
    if (said) import('./quoted.js').then((m) => m.show(body, d, said), () => {});
    if (typeof labnext === 'function') labnext('caseSheet', box, d);   // LABNEXT-HOOK 2/4 (what it cites)
    linkByl(body, '', d.date || '');
    if (file) $('[data-judg-shelf]', body)?.remove();
    if (d.own) ($('.cs-out', body) || body.appendChild(el('p', 'cs-out'))).insertAdjacentHTML('beforeend', `<button type="button" class="btn ghost small danger" data-judg-del="${esc(d.own)}">삭제</button>`);
    cp.hidden = false; cp.onclick = () => copyText(laws.courtCite(d), d.date ? '' : '선고일 없음'); caseSheetFav(box, d);
    const add=$('.ev-add',box);
    add.hidden=false;
    add.onclick=()=>keepPassage({kind:'판결',title:d.name||no,cite:laws.courtCite(d),url:d.own?'':laws.lawGoKr.case(bare)},box);
    appendShelfCites(box, bare, '내 책장에서 이 판결을 인용한 곳', '이 판결을');
    aboutSec(box, bare, null, here);
  }, (e) => orNews(lawErr(e), true));
  if (near && ccnews.recent(near)) laws.isOwn({ ...askedCourt, court: '대법원' }).then((own) => { if (own) read(); else if (box.isConnected) newsJudgment(box, near); });
  else read();
  const here = () => [...trail, { kind: 'court', no, ...placeOf(box) }];
  sheetLinks(box, (to) => courtSheet(to, here()), no, trailBack(trail), (to) => caseSheet(to, here()));
}
/* A judgment as the Supreme Court's news has it (court.js): what the day's list says of it at once, then its own posting — the
   법리 and how the court reasoned — and the judgment itself, opened or put on the shelf. */
function newsJudgment(box, x) {
  const body = $('.cs-body', box), cite = laws.courtCite(ccnews.cite(x)), file = fileOfCase({ no: x.no, court: '대법원' });
  $('h2', box).textContent = cite;
  body.innerHTML = ccnews.judgmentHtml(x); sayHere(body, file);
  const cp = $('.cs-copy', box), add = $('.ev-add', box);
  cp.hidden = add.hidden = false; caseSheetFav(box, { ...ccnews.cite(x), name: x.name });
  cp.onclick = () => copyText(cite);
  add.onclick = () => showEvidence({ kind: x.kind, title: x.name || x.no, cite, url: ccnews.source(x) }, box);
  const rest = () => ccnews.more(x).then((m) => {
    const at = $('.ct-more', body); if (!box.isConnected || !at) return;
    if (!m) { at.innerHTML = `<p class="cs-wait">법리와 ${x.kind}문은 ${ccnews.recent(x) ? '아직 ' : ''}게시되지 않았습니다</p>`; return; }
    const pdf = (m.files || []).find((f) => /\.pdf$/.test(f.url));
    at.outerHTML = (pdf ? `<div class="ct-acts"><a class="btn ghost ct-file" href="${esc(pdf.url)}" target="_blank" rel="noopener">${x.kind}문 PDF</a>${file ? '' : '<button type="button" class="btn ghost ct-put">책장에 넣고 열기</button>'}</div>` : '') + ccnews.reasonHtml(x, m.text);
    const put = $('.ct-put', body); if (put) put.onclick = () => putJudgment(put, pdf.url, cite, x.kind + '문');
  }, (e) => {
    const at = $('.ct-more', body); if (!box.isConnected || !at) return;
    at.innerHTML = `<p class="cs-wait">${e && e.code === 'offline' ? `인터넷에 연결되면 법리와 ${x.kind}문을 볼 수 있습니다` : `지금은 법리와 ${x.kind}문을 불러오지 못했습니다 · <button type="button" class="law-eg">다시 불러오기</button>`}</p>`;
    const b = $('button', at); if (b) b.onclick = () => { at.innerHTML = '<p class="cs-wait">불러오는 중…</p>'; rest(); };
  });
  rest();
}
async function putJudgment(btn, url, name, what) {
  if (btn.disabled) return;
  btn.disabled = true; btn.textContent = '받는 중…';
  const again = (msg) => { btn.disabled = false; btn.textContent = '책장에 넣고 열기'; toast(msg); };
  try {
    const got = await api.paperPdf({ court: url });
    if (!got || !got.blob) { again(`지금은 ${what}을 받지 못했습니다 · ‘${what} PDF’로 열어 보세요`); return; }
    btn.textContent = '넣는 중…';
    upload([new File([got.blob], name.replace(/[\\/:*?"<>|]+/g, ' ') + '.pdf', { type: 'application/pdf' })], '', null,
      { given: true, open: true, tell: true, done: (there) => { btn.disabled = there; btn.textContent = there ? '넣었습니다' : '책장에 넣고 열기'; } });
  } catch (e) { again(e && e.code === 'offline' ? '인터넷에 연결되면 받을 수 있습니다' : `지금은 ${what}을 받지 못했습니다`); }
}
// one of the lower courts' 주요 판결, as that court posted it (ref: 'number:court'); the judgment is on its own page there
function courtPost(ref) {
  const [seq, code] = String(ref).split(':');
  const box = sheetRec({ kind: 'post', ref }, `<div class="cs-head"><h2>전국법원 주요판결</h2></div><div class="cs-body"><p class="cs-wait">불러오는 중…</p></div><div class="row-btns"><a class="btn ghost" href="${esc(ccnews.lowerPage({ seq, code }))}" target="_blank" rel="noopener">판결문 · 법원 홈페이지</a><button class="btn ghost cs-copy" hidden>인용 복사</button><button type="button" class="btn ghost ev-add" hidden>메모에 담기</button></div>`);
  box.classList.add('case-sheet');
  const body = $('.cs-body', box);
  const read = () => ccnews.post(seq, code).then((x) => {
    if (!box.isConnected) return;
    const c = ccnews.postCase(x), cp = $('.cs-copy', box), add = $('.ev-add', box);
    body.innerHTML = ccnews.postHtml(x);
    if (!c) { $('h2', box).textContent = `${x.court} 주요판결`; return; }
    const cite = laws.courtCite(c); $('h2', box).textContent = cite;
    cp.hidden = add.hidden = false; caseSheetFav(box, { ...c, name: c.name || x.title });
    cp.onclick = () => copyText(cite);
    add.onclick = () => showEvidence({ kind: c.kind, title: c.name || x.title, cite, url: ccnews.lowerPage(x) }, box);
  }, (e) => {
    if (!box.isConnected) return;
    body.innerHTML = `<p class="cs-wait">${e && e.code === 'offline' ? '인터넷에 연결되면 볼 수 있습니다' : '지금은 불러오지 못했습니다 · <button type="button" class="law-eg">다시 불러오기</button>'}</p>`;
    const b = $('button', body); if (b) b.onclick = () => { body.innerHTML = '<p class="cs-wait">불러오는 중…</p>'; read(); };
  });
  read();
  sheetLinks(box, null, '', null);
}
// a 행정규칙, a 자치법규 or an interpretation of 법제처 in full (rules.js: 법제처's text from the public mirror, checked to be this one); one the mirror has no
// file for, or not reached, says so, with its page at 국가법령정보센터 one tap away. Its citations link as a judgment's do
function ruleSheet(t, r) {
  const page = moleg.page[t](r.seq);
  const box = sheetRec({ kind: 'rule', t, row: r }, `<div class="cs-head"><h2>${esc(r.name)}</h2></div><div class="cs-body"><p class="cs-wait">불러오는 중…</p></div><div class="row-btns"><a class="btn ghost" href="${esc(page)}" target="_blank" rel="noopener">국가법령정보센터</a><button class="btn ghost cs-copy">이름 복사</button></div>`);
  box.classList.add('case-sheet', 'rule-sheet');
  const body = $('.cs-body', box);
  $('.cs-copy', box).onclick = () => copyText(r.name);
  rules.open(t, r).then((rec) => {
    if (!box.isConnected) return;
    if (rec || t !== 'expc' || !r.seq) { body.innerHTML = rec ? rules.view({ ...r, ...rec }) : rules.missHtml(t, r); if (rec && rec.page && /^https:\/\/www\.law\.go\.kr\//.test(rec.page)) { const a = $('.row-btns a', box); if (a) a.href = rec.page; } return; }
    // (법령해석례 the mirror has no file for: 국가법령정보 공동활용의 본문 — the owner's LAW_OC key, through our server)
    api.lawItem({ target: 'expc', ID: String(r.seq) }).then((d) => {
      if (!box.isConnected) return;
      const got = rules.expcService(d, r);
      body.innerHTML = got ? rules.expcServiceView(got) : rules.missHtml(t, r);
    }, () => { if (box.isConnected) body.innerHTML = rules.missHtml(t, r); });
  }, (e) => { if (box.isConnected) { body.innerHTML = rules.missHtml(t, r, e); cases.askAgain(body, () => ruleSheet(t, r)); } });
  sheetLinks(box, null, '', null);
}
// 메모에 담기 with a passage of an opinion that is not the Court's: it goes with whose it is
function keepPassage(source, box) {
  const s = getSelection(), at = s?.rangeCount && s.getRangeAt(0).startContainer.parentElement?.closest('.cs-para'), said = at && box.contains(at) && String(s).trim();
  const part = said && partsOf(box, true).filter((p) => p.el.parentNode === at.parentNode && !(at.compareDocumentPosition(p.el) & 4)).pop(), name = part ? part.name.replace(/^\d+\.\s*/, '') : '';
  showEvidence(/의견$/.test(name) && !/(?:다수|법정)의견$/.test(name) ? { ...source, opinion: name } : source, box);
}
// links inside a decision or judgment: another decision or judgment opens in the sheet; an article, in 법령
// the ‹ in the head of a sheet reached from another (a place of its own in the history): the history's own back
const chainBack = (fn) => () => { const st = history.state; if (!S.readerId && st && st.sheet && st.chain > (st.spots || 0)) history.go(-1 - (st.spots || 0)); else fn(); };
// … over a paper, where a sheet has no place in the history: the last of its trail — each a sheet with where it was being read
const trailBack = (trail) => chainBack(() => returnFromCitation(trail, closeSheet));
// 내 책장에 있습니다 in a case's sheet, under what it is called (not over that very file); opened
function sayHere(body, f) {
  if (!f || f.id === S.readerId) return;
  const meta = $('.cs-meta', body);
  (meta || body).insertAdjacentHTML(meta ? 'afterend' : 'afterbegin', hereLine(f));
}
function openHere(e) {
  const o = e.target.closest('[data-open-file]'); if (!o) return false;
  leaveSheet(); openFile(o.dataset.openFile);
  return true;
}
function sheetLinks(box, again, self, back, decision) {
  box.addEventListener('click', (e) => {
    if (openHere(e)) return;
    const cn = e.target.closest('[data-copy-no]'); if (cn) { copyText(cn.dataset.copyNo, cases.COPY_NO); return; }   // (and the link opens)
    const ln = e.target.closest('[data-case]'); if (ln) { if (ln.dataset.case !== self) (decision || caseSheet)(ln.dataset.case); return; }
    const lc = e.target.closest('[data-court]'); if (lc) { if (lc.dataset.court !== self) (again || courtSheet)(lc.dataset.court); return; }
    const la = e.target.closest('[data-art]'); if (la) { leaveSheet(); lawGo(la.dataset.art, 'law', oldOf(la)); return; }
    if (back && e.target.closest('.cs-back')) back();
  });
}
// old: { old, by } for an article opened from a citation of its old text (cases.linkCases' data-old): kept with this
// question (S.lold, and in the history with it), so its card says the text shown is today's — any other question drops it
// 전체 | 논문 | 판례 | 법령 over a search box: the other screen, asked what the box holds now (typed and not yet asked too);
// an empty box opens its first page, as does a paper's address asked of 판례 or 법령. A new place in the history, so ‹ comes back here
function srcGo(kind, v, bySwitch = false) {
  const q = (kind === 'cases' || kind === 'law') && paperLinkText(v) ? '' : String(v || '').replace(/\s+/g, ' ').trim();
  // (a question asked by a pause in the typing is a passing place, which the next one takes over: made a place of its own
  // here, so ‹ comes back to the answer that was on screen, not to the screen before it)
  const st = history.state; if (st && st.nav && st.typed && !st.sheet) history.replaceState({ ...st, typed: false }, '');
  // (the question it was asked last: its answer as it was left — the pages, what it was narrowed to, the line)
  const again = bySwitch && !!q && q === { all: S.aq, papers: S.pq, cases: S.cq, law: S.lq }[kind];
  if (kind === 'papers') { noteScroll(); stopAsking(); S.view = { kind, folder: null }; S.q = ''; S.select = null; if (!bySwitch || q !== S.pq) { S.pjv = ''; S.pj = ''; } S.pq = q; drawn(again); return; }   // (the same words by the switch: the journal chosen there still is)
  lawGo(q, kind, null, again);
}
function drawn(again) {
  if (again) asLeft(); else render();
  $('.content').scrollTop = 0; window.scrollTo(0, 0); nav();
  if (again) scrollBackTo(secScroll.get(secKey()) || 0);
}
function lawGo(q, kind = 'law', old = null, again = false) {   // to 법령 (or 판례, or 전체), asking q
  noteScroll(); stopAsking();
  S.view = { kind, folder: null }; S.q = ''; S.select = null; if (kind === 'cases') S.cq = q; else if (kind === 'all') S.aq = q; else S.lq = q;
  S.lold = kind === 'law' && old ? { q, ...old } : null;
  drawn(again);
}
// Preserve the citation's source date in navigation history even if it does not explicitly name an older law version.
const oldOf = (el) => {
  const d = el?.dataset;
  if (!d || (!d.old && !cases.caseLawNote(d.by, d.caseDate))) return null;
  return { old: d.old || '', by: d.by || '', caseDate: cases.caseLawDay(d.caseDate) };
};
// a holding of the digest, by its heading and its own title (cases.holding: the heading alone answers all its holdings, the
// first not being the one tapped); q, the words its list was asked, tells apart holdings of one title. trail: the holdings
// opened before it here, for ‹
function holdingSheet(seq, title, q, trail = []) {
  const box = sheetRec({ kind: 'holding', seq, title, q: q || '', trail }, `<div class="cs-head">${trail.length ? `<button class="ib cs-back" aria-label="뒤로">${I.back}</button>` : ''}<h2>결정요지</h2></div><div class="cs-body"><p class="cs-wait">불러오는 중…</p></div>`);
  box.classList.add('case-sheet');
  const body = $('.cs-body', box);
  cases.holding(seq, title, q).then((h) => {
    if (!box.isConnected) return;
    body.innerHTML = cases.holdingView(h); cases.wireHolding(body);
    if (!h.read) cases.askAgain(body, () => holdingSheet(seq, title, q, trail));
  }, (e) => { if (box.isConnected) { body.innerHTML = `<p class="cs-wait">${lawErr(e)}</p>`; cases.askAgain(body, () => holdingSheet(seq, title, q, trail)); } });
  box.addEventListener('click', (e) => {
    const here = () => [...trail, { kind: 'holding', seq, title, q: q || '', ...placeOf(box) }];
    const o = e.target.closest('[data-holding]'); if (o) { holdingSheet(o.dataset.holding, o.dataset.title, '', here()); return; }
    const ln = e.target.closest('[data-case]'); if (ln) { caseSheet(ln.dataset.case, here(), hintOf(ln)); return; }
    const lc = e.target.closest('[data-court]'); if (lc) { courtSheet(lc.dataset.court, here()); return; }
    const la = e.target.closest('[data-art]'); if (la) { leaveSheet(); lawGo(la.dataset.art, 'law', oldOf(la)); return; }
    if (e.target.closest('.cs-back')) trailBack(trail)();
  });
}
// a 헌재 decision. hint: what the line it was opened from knows of it (caseRow) — a second way to it, and what is shown when
// the court's data has nothing. 인용 복사 copies the full form (판례집 or 공보 with it) once its book is read
function caseSheet(no, trail = [], hint = {}, said = null) {
  const box = sheetRec({ kind: 'case', no, trail, hint }, `<div class="cs-head">${trail.length ? `<button class="ib cs-back" aria-label="뒤로">${I.back}</button>` : ''}<h2>헌재 ${esc(no)}</h2></div><div class="cs-body"><p class="cs-wait">불러오는 중…</p></div><div class="row-btns"><button class="btn ghost cs-copy" hidden>인용 복사</button><button type="button" class="btn ghost ev-add" hidden>메모에 담기</button></div>`);
  box.classList.add('case-sheet', 'cs-tall');
  const body = $('.cs-body', box), h = $('h2', box), cp = $('.cs-copy', box);
  const here = () => [...trail, { kind: 'case', no, hint, ...placeOf(box) }];
  // (the index has its name, day and result, and what the digest quotes from it, at once — and still when the court does not answer)
  let own = null, told = false;
  const file = fileOfCase({ no });
  const show = (d) => {
    if (!box.isConnected) return;
    if (own) d = { ...d, says: own.says };
    h.textContent = cases.cite(d); body.innerHTML = cases.caseView(d); sayHere(body, file); linkByl(body, '');
    const add=$('.ev-add',box);
    add.hidden=!!d.pending; caseSheetFav(box, { ...own, ...d });
    add.onclick=()=>keepPassage({kind:'헌재결정',title:cases.cite(d),cite:cases.citeCopy(d).text,url:laws.lawGoKr.decision(no)},box);
    readOpen(box);
    cases.wireCase(body, d, { hint, copy: copyText, onBook: () => { h.textContent = cases.cite(d); cp.hidden = false; cp.onclick = () => { const c = typeof cases.citeCopy === 'function' ? cases.citeCopy(d) : { text: cases.citeFull(d), note: cases.citeNote(d) }; copyText(c.text, c.incomplete ? c.note || '판례집 권·쪽 없이 복사했습니다' : c.note); }; } });
    if (said && (!d.pending || said.words)) import('./quoted.js').then((m) => m.show(body, d, said), () => {});
    if (!d.pending && typeof labnext === 'function') labnext('caseSheet', box, d);   // LABNEXT-HOOK 3/4 (what it cites)
    if (!d.pending) { appendShelfCites(box, no, '내 책장에서 이 결정을 인용한 곳'); aboutSec(box, no, d, here); }   // (after the preview: its body is replaced)
  };
  const known = hjq.decision(no).then((r) => { own = r; if (r && !told) show({ ...r, court: '전원재판부', pending: true }); }, () => {});
  cases.decision(no, show, hint).then((d) => {
    told = true;
    if (!box.isConnected) return;
    if (d) { show(d); for (const row of document.querySelectorAll(`.content :is(.lrow, .cn-row)[data-case-open="${no}"]`)) sayResult(row, d.order && d.result); return; }
    hint = { ...own, ...hint };
    // (a citation needs its day: from the line opened, or as the digest cites it — with its book then: missingCites)
    const mc = cases.missingCites(no, hint);
    h.textContent = mc.short; body.innerHTML = cases.missingView(no, hint, undefined, { holdings: true }); sayHere(body, file);
    cp.hidden = !mc.dated; cp.onclick = () => copyText(mc.full);
    appendShelfCites(box, no, '내 책장에서 이 결정을 인용한 곳'); aboutSec(box, no, null, here);   // (the shelf's papers name it all the same)
  }, async (e) => {
    // the court's service did not answer: what the line opened knows (name, day, field) and the ways to read it elsewhere stay
    // (a refusal may come before the index has been read: what the index has is waited for, not laid over this word afterwards)
    await Promise.race([known, new Promise((ok) => setTimeout(ok, 4000))]);
    if (!box.isConnected) return;
    told = true; hint = OPEN ? { ...hint, ...own } : { ...own, ...hint };
    const was = cases.missOf(no) || {}, mc = cases.missingCites(no, hint, was);   // (what an earlier answer told of it, if any)
    const failed = OPEN ? '결정문 전문은 국가법령정보센터에서 볼 수 있습니다' : offline(e) ? unreached('결정 내용을 볼 수 있습니다', '열어 보세요') : '지금은 헌법재판소 판례정보에서 결정을 불러오지 못했습니다';
    if (own) { show({ ...own, court: '전원재판부', pending: true, failed }); cp.insertAdjacentHTML('beforebegin', `<a class="btn ghost" href="${laws.lawGoKr.decision(no)}" target="_blank" rel="noopener">결정문 전문</a>`); }
    else { h.textContent = mc.short; body.innerHTML = cases.missingView(no, hint, was, { failed }); sayHere(body, file); }
    if (!OPEN) cases.askAgain(body, () => caseSheet(no, trail, hint, said));
    cp.hidden = !mc.dated; cp.onclick = () => copyText(mc.full, OPEN && !mc.joined && !own?.says.length ? '병합 사건이면 ‘등’을 붙이세요' : '');   // (the index does not know it of one the digest does not quote)
    appendShelfCites(box, no, '내 책장에서 이 결정을 인용한 곳'); aboutSec(box, no, null, here);   // (this device's papers answer without the court)
  });
  box.addEventListener('click', (e) => {
    if (openHere(e)) return;
    const cn = e.target.closest('[data-copy-no]'); if (cn) { copyText(cn.dataset.copyNo, cases.COPY_NO); return; }   // (and the link opens)
    const ho = e.target.closest('[data-holding]'); if (ho) { holdingSheet(ho.dataset.holding, ho.dataset.title, ho.dataset.q, here()); return; }   // (its holdings, when the decision is missing)
    const ln = e.target.closest('[data-case]');
    if (ln) { if (ln.dataset.case !== no) caseSheet(ln.dataset.case, here(), hintOf(ln)); return; }
    const lc = e.target.closest('[data-court]'); if (lc) { courtSheet(lc.dataset.court, here()); return; }
    const la = e.target.closest('[data-art]'); if (la) { leaveSheet(); lawGo(la.dataset.art, 'law', oldOf(la)); return; }
    if (e.target.closest('.cs-back')) trailBack(trail)();
  });
}
export { billRows, billLine, billSheet, openHere, courtCard, lawLinkCard, citedPassage, appendShelfCites, courtSheet, courtPost, ruleSheet, srcGo, lawGo, oldOf, holdingSheet, caseSheet };
