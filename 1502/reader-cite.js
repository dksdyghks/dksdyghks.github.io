// The box over a citation in the reader (part of the Reader, reader.js): a cited 헌재 decision, court judgment or article of
// a law opened over the page — its text, history, related bills and reasoning, one box leading to another — and what is
// copied of a passage, with its citation.
import { ICON, citeWords, clamp, el, esc, unreached, wholeOld } from './reader.js';
import * as casesMod from './cases.js';
import { COPY_NO, caseLawNote, caseView, cite, citeCopy, judgmentView, linkCases, missingCites, missingView, oldBand, scanCases, wireCase } from './cases.js';
import * as bills from './bills.js';
import * as lawsMod from './laws.js';
import { artLabel, articleQuery, courtCite, courtQuery, dateText, lawGoKr, paras, pendingArt, pendingParas, scanCourtCases } from './laws.js';

export class ReaderCite {
  // the box over the page for a cited 헌재 decision, court judgment or article; a case number in it opens that one, ‹ goes back
  refPop(c, x, y) {
    this.noteTrail = []; this.noteFrom = { x, y }; this.noteSide = null;
    // (an article the paper cites as it read before — 구 …법, "(… 개정되기 전의 것)" — keeps that: the box says the text is today's)
    this.noteShow(c.kind === 'art' ? { kind: 'art', ref: { law: c.law, art: c.art, sub: c.sub, para: c.para, item: c.item || 0, old: c.old || '', oldcon: c.oldcon || '', ctx: c.ctx || '' } } : { kind: c.kind, no: c.kind === 'court' ? c.ref || c.no : c.no });
  }
  noteForward(to, link) {
    const n = this.$('.rd-note'), body = n.querySelector('.note-t'), v = this.noteView;
    const ref = v.kind === 'footnote' ? { kind:v.kind, no:v.no, text:v.text, page:v.page, y:v.y, ...(v.rect ? {rect:v.rect} : {}) } :
      { kind:v.kind, no:v.no, ref:v.ref, review:v.review };
    const entry = { ref };
    // Preserve form choices, expanded opinions and the exact scroll position.
    // An unfinished lookup needs a fresh view if its response arrives offscreen.
    const busy = v.pending || body.querySelector('[aria-busy="true"],button:disabled') ||
      [...body.querySelectorAll('[role=status],.aj-wrap,.law-list')].some(el =>
        /(?:조회 중|확인하고 있습니다|검색 중|불러오는 중)…/.test(el.textContent));
    if (!busy) {
      const top = body.getBoundingClientRect().top;
      entry.frame = {
        view:v, nodes:[...n.childNodes], click:n.onclick, body, link,
        anchor:link.getBoundingClientRect().top - top, y:body.scrollTop,
        panes:[...body.querySelectorAll('.op-pair p,.law-diff,.law-list')].map(p => [p,p.scrollTop,p.scrollLeft])
      };
    }
    this.noteTrail.push(entry);
    // Older entries retain just the lookup and the review pagination.
    if (this.noteTrail.length > 3) delete this.noteTrail[this.noteTrail.length-4].frame;
    this.noteShow(to);
  }
  noteBack() {
    const entry = this.noteTrail.pop();
    if (!entry) return;
    if (!entry.frame) { this.noteShow(entry.ref); return; }
    const n = this.$('.rd-note'), f = entry.frame;
    this.noteView = f.view;
    n.replaceChildren(...f.nodes); n.onclick = f.click;
    n.classList.toggle('foot-view',f.view.kind === 'footnote');
    const dock = this.root.classList.contains('legal-side'), button = n.querySelector('[data-act="dock"]');
    if (button) {
      button.hidden = !!(this.o.comparison || this.endCompare);
      button.setAttribute('aria-pressed',String(dock));
      button.textContent = dock ? '띄우기' : '나란히';
    }
    this.notePlace();
    for (const [p,y,x] of f.panes) { p.scrollTop = y; p.scrollLeft = x; }
    f.body.scrollTop = f.y;
    if (f.link.isConnected) {
      // Docking or rotating the tablet can change every line above the link.
      const delta = f.link.getBoundingClientRect().top - f.body.getBoundingClientRect().top - f.anchor;
      if (Math.abs(delta) > 1) f.body.scrollTop += delta;
      f.link.focus({ preventScroll:true });
    }
  }
  noteShow(v) {
    this.noteView = v;
    const n = this.$('.rd-note');
    n.classList.add('case');
    n.classList.toggle('foot-view',v.kind==='footnote');
    n.innerHTML = `<div class="note-h">${this.noteTrail.length ? `<button class="ib" data-act="back" aria-label="뒤로">${ICON.back}</button>` : ''}<b></b><button class="dock-btn" data-act="dock" aria-pressed="${this.root.classList.contains('legal-side')}">${this.root.classList.contains('legal-side') ? '띄우기' : '나란히'}</button><button class="ib" data-act="copy" aria-label="복사">${ICON.copy}</button><button class="ib" data-act="x" aria-label="닫기">${ICON.close}</button></div><div class="note-t"></div>`;
    const head = n.querySelector('.note-h b'), body = n.querySelector('.note-t');
    if (v.kind === 'footnote') {
      head.textContent='각주 '+v.no; v.copy=v.text;
      // Citations in a local footnote open in the same pane. Keep the
      // original text for copying, including its historic qualifiers.
      body.innerHTML=linkCases(v.text,'paper');
      if (this.o.comparison || this.endCompare) {
        const close=el('button','note-return'); close.type='button';
        close.textContent='본문으로 돌아가기';close.dataset.act='x';n.append(close);
      }
      const b=n.querySelector('[data-act="dock"]');
      b.dataset.act='source'; b.removeAttribute('aria-pressed'); b.textContent='원문 위치';
    }
    else if (v.kind === 'case') { head.textContent = '헌재 ' + v.no; v.copy = '헌재 ' + v.no; body.innerHTML = '<p class="cs-wait">불러오는 중…</p>'; this.caseFill(v, head, body); }
    else if (v.kind === 'court') { head.textContent = v.no; v.copy = v.no; body.innerHTML = '<p class="cs-wait">불러오는 중…</p>'; this.courtFill(v, head, body); }
    // (an old constitution's article is headed as the paper names it: 1972년 헌법 제40조)
    else { const w = v.ref.oldcon ? null : wholeOld(v.ref); const t = `${v.ref.oldcon ? v.ref.oldcon.replace(/\(.*$/, '') : w ? '구 ' + w.name : (v.ref.old ? '구 ' : '') + v.ref.law} ${artLabel(v.ref)}${v.ref.para ? ` 제${v.ref.para}항` : ''}${v.ref.item ? ` 제${v.ref.item}호` : ''}`; head.textContent = t; v.copy = t; body.innerHTML = '<p class="cs-wait">불러오는 중…</p>'; this.artFill(v, head, body); }
    const dock = n.querySelector('[data-act="dock"]');
    if (dock && (this.o.comparison || this.endCompare)) dock.hidden = true;
    if (this.o.onCiting && (v.kind === 'case' || v.kind === 'court')) {
      const citing = el('button','note-citing');
      citing.type = 'button';
      citing.textContent = '내 책장에서 인용 논문 검색';
      citing.onclick = () => this.o.onCiting(v.kind,v.no);
      n.append(citing);
    }
    n.onclick = (e) => {
      const go = (to) => this.noteForward(to, e.target.closest('[data-case],[data-court],[data-art]'));
      const ln = e.target.closest('[data-case]');
      if (ln) { if (!(v.kind === 'case' && v.no === ln.dataset.case)) go({ kind: 'case', no: ln.dataset.case }); return; }
      const lc = e.target.closest('[data-court]');
      if (lc) { if (!(v.kind === 'court' && v.no === lc.dataset.court)) go({ kind: 'court', no: lc.dataset.court }); return; }
      const la = e.target.closest('[data-art]');
      if (la) { const r = articleQuery(la.dataset.art); if (r) go({ kind: 'art', ref: { ...r, old: la.dataset.old || '', by: la.dataset.by || '', caseDate: la.dataset.caseDate || '' } }); return; }
      // (the court's search: the number copied on the way, to paste there; the link opens as it is)
      const cn = e.target.closest('[data-copy-no]'); if (cn) { this.copy(cn.dataset.copyNo, COPY_NO); return; }
      const b = e.target.closest('[data-act]'); if (!b) return;
      if (b.dataset.act === 'source' && v.kind === 'footnote') { this.hideNote(true); this.jumpFoot(v); return; }
      if (b.dataset.act === 'dock') {
        // A citation in a comparison must not close the other paper.
        if (this.o.comparison || this.endCompare) return;
        const dock = this.root.classList.toggle('legal-side');
        b.setAttribute('aria-pressed',String(dock)); b.textContent=dock ? '띄우기' : '나란히';
        this.notePlace(); return;
      }
      if (b.dataset.act === 'back') { this.noteBack(); return; }
      // (a decision's copy is its full form, read when tapped: its 판례집 book may have come since it was shown)
      if (b.dataset.act === 'copy') this.copy(typeof v.copy === 'function' ? v.copy() : v.copy, v.note ? v.note() : '');
      this.hideNote(b.dataset.act === 'x');
    };
    this.notePlace();
  }
  async caseFill(v, head, body) {
    const show = (d) => {
      if (this.noteView !== v) return;
      v.pending = !!d.pending;
      // copied: 헌재 2014. 12. 19. 2013헌다1, 판례집 26-2하, 1 (the short form is in the box's 인용, with its own copy)
      // (until its book is read, the number alone, said so — never '판례집 25-2, 398' where 25-2상 and 25-2하 differ: citeCopy)
      head.textContent = cite(d); v.copy = () => citeCopy(d).text; v.note = () => citeCopy(d).note;
      body.innerHTML = caseView(d); this.reasoningPanel(body,d); wireCase(body, d, { copy: (t, note) => this.copy(t, note), onBook: () => { head.textContent = cite(d); this.notePlace(); } });
      this.notePlace();
    };
    let d;
    try { d = await (this.o.decision ? this.o.decision(v.no, show) : Promise.reject(Object.assign(new Error('x'), { code: 'unavailable' }))); }
    catch (e) {
      if (this.noteView !== v) return;
      // (and the ways to read it elsewhere, as when it is not found)
      body.innerHTML = missingView(v.no, {}, {}, { failed: unreached(e, '결정 내용을') || '지금은 결정을 불러오지 못했습니다. 잠시 뒤 다시 눌러 보세요.' });
      this.notePlace(); return;
    }
    // not in the court's data: what is known of it (a first number of joined cases is said so) and the ways to read it elsewhere
    // (copied: the digest's cite of it, with its day and book, when the digest has one)
    if (!d) { if (this.noteView === v) { const mc = missingCites(v.no); head.textContent = mc.short; v.copy = mc.full; body.innerHTML = missingView(v.no); this.notePlace(); } return; }
    show(d);
  }
  async courtFill(v, head, body) {
    const msg = (html) => { if (this.noteView === v) { body.innerHTML = html; this.notePlace(); } };
    // (a judgment the 법제처 mirror lacks is not at a /판례/ address either: the site's search, said to be one)
    const out = `<a class="btn ghost small" href="${lawGoKr.precSearch((courtQuery(v.no) || { no: v.no }).no)}" target="_blank" rel="noopener">국가법령정보센터에서 검색</a>`;
    let d;
    try { d = await (this.o.courtCase ? this.o.courtCase(v.no) : Promise.reject(Object.assign(new Error('x'), { code: 'unavailable' }))); }
    catch (e) {
      const why = unreached(e, '판결을') || '지금은 판결을 불러오지 못했습니다. 잠시 뒤 다시 눌러 보세요.';
      msg(`<p class="cs-wait">${why}</p><p>${out}</p>`); return;
    }
    if (!d) { const why = courtQuery(v.no)?.date ? '인용의 선고일과 일치하는 판례를 확인하지 못했습니다. 법원·사건번호·선고일을 원문과 대조하세요.' : '판례 한 건을 특정하지 못했습니다. 법원·선고일·사건번호를 함께 확인하세요.'; msg(`<p class="cs-wait">${why}</p><p>${out}</p>`); return; }
    if (this.noteView !== v) return;
    head.textContent = courtCite(d); v.copy = courtCite(d);
    body.innerHTML = judgmentView(d); this.reasoningPanel(body,d); wireCase(body, d);
    this.notePlace();
  }
  async artFill(v, head, body) {
    const r = v.ref;
    // the way out to 국가법령정보센터: an address only for what was found there (the law in force, the article it has);
    // a name the app could not find (a repealed or renamed law, a foreign one) gets the site's search, said to be one
    const outTo = (law, a) => (law ? `<a class="btn ghost small" href="${a ? lawGoKr.article(law.full, a.art, a.sub) : lawGoKr.law(law.full)}" target="_blank" rel="noopener">국가법령정보센터에서 보기</a>`
      : `<a class="btn ghost small" href="${lawGoKr.search(r.law === '헌법' ? '대한민국헌법' : r.law)}" target="_blank" rel="noopener">국가법령정보센터에서 검색</a>`);
    const out = outTo(null);
    // (an old constitution's article — 1972년 헌법 제40조, 유신헌법, 구 헌법(… 전부개정되기 전의 것) — is not today's 헌법's: what
    // it is, and that its text is not here; no article of today's is opened for it)
    if (r.oldcon) {
      body.innerHTML = `<p class="lc-ahead lc-old">옛 헌법 조문입니다 · ${esc(r.oldcon)}</p><p class="cs-wait">현행 헌법과 조문 번호·내용이 달라 현행 조문을 보여 드리지 않습니다. 그때 조문은 국가법령정보센터의 헌법 연혁에서 볼 수 있습니다.</p>`
        + `<p><a class="btn ghost small" href="${lawGoKr.search('대한민국헌법')}" target="_blank" rel="noopener">국가법령정보센터에서 검색</a></p>`;
      this.notePlace(); return;
    }
    const reviewed = r.law === '헌법' ? (this.o.onHolding ? '<details class="cs-fold" data-reviewed><summary>이 조문이 나오는 헌재 결정요지</summary><p></p></details>' : '') : `<details class="cs-fold" data-reviewed><summary>이 조문을 심판한 헌재 결정</summary><p></p></details>`;
    const wire = () => this.wireReviewed(body, r.law, r.art, r.para, r.sub);
    // (an article of a law cited by a name a 전부개정 replaced — 구 정치자금에관한법률 제30조 — or cited "전부 개정되기 전의 것":
    // today's article of that number is another article; it is never shown as this one's text — artWhole)
    const whole = r.oldcon ? null : wholeOld(r);
    if (whole) { await this.artWhole(v, head, body, r, whole, outTo); return; }
    let got;
    try { got = await (this.o.article ? this.o.article(r) : Promise.reject(Object.assign(new Error('x'), { code: 'unavailable' }))); }
    catch (e) {
      if (this.noteView !== v) return;
      const why = unreached(e, '조문을')
        || (e && e.code === 'nolaw' ? '현행 법령 가운데 이 이름의 법령이 없습니다. 폐지되었거나 이름이 바뀐 법률, 또는 외국 법률일 수 있습니다.'
        : e && e.code === 'repealed' ? `폐지된 ${e.was ? '옛 ' : ''}법률입니다${e.date ? ` (${esc(dateText(String(e.date).replace(/-/g, '')))} 폐지${e.now ? ` · 뒤를 이은 법률: ${esc(e.now)}` : ''})` : ''}.`
        : '지금은 조문을 불러오지 못했습니다. 잠시 뒤 다시 눌러 보세요.');
      body.innerHTML = `<p class="cs-wait">${why}</p><p>${out}</p>${reviewed}`; wire(); this.notePlace(); return;
    }
    if (this.noteView !== v) return;
    const { law, a } = got;
    if (r.art === '전문') {   // 헌법 전문: the preamble itself
      head.textContent = '헌법 전문'; v.copy = `대한민국헌법 전문\n${law.preamble || ''}`.trim();
      body.innerHTML = (law.preamble ? `<div class="lc-t"><p>${esc(law.preamble)}</p></div>` : '<p class="cs-wait">전문을 불러오지 못했습니다.</p>') + `<p>${outTo(law)}</p>${reviewed}`;
      wire(); this.notePlace(); return;
    }
    // (an old text's article that today's law no longer has: the citation is right, the text is gone — said so, with the way
    // to the versions compared at 국가법령정보센터)
    if (!a && r.old) { body.innerHTML = `<p class="lc-ahead lc-old">${esc(oldBand(r.old, r.by || 'paper', true))}</p><p class="cs-wait">${esc(law.full)}의 마지막 조문은 ${artLabel(law.arts[law.arts.length - 1] || { art: 0 })}입니다.</p><p><a class="btn ghost small" href="${lawGoKr.oldNew(law.full)}" target="_blank" rel="noopener">국가법령정보센터 신구법 비교</a> ${outTo(law)}</p>${reviewed}`; wire(); this.notePlace(); return; }
    if (!a) { body.innerHTML = `<p class="cs-wait">${esc(law.full)}에 그 조문이 없습니다 · 마지막 조문은 ${artLabel(law.arts[law.arts.length - 1] || { art: 0 })}입니다.</p><p>${outTo(law)}</p>${reviewed}`; wire(); this.notePlace(); return; }
    const ps=paras(a), part=lawsMod.citationPart(a,r), pick=part?.pick || 0;
    const label=`${law.full} ${artLabel(a)}${r.para ? ` 제${r.para}항` : ''}${r.item ? ` 제${r.item}호` : ''}`;
    head.textContent=label;
    const warning=part ? '' : '<p role="status" class="lc-ahead">해당 항·호를 특정하지 못했습니다. 조문 전체를 표시하며 복사에는 인용 위치만 담습니다.</p>';
    // The copied text names its version independently of the citing judgment or decision.
    const effective = lawsMod.courtDate(law.rev) ? dateText(lawsMod.courtDate(law.rev).replace(/-/g,'')) : '';
    const state = law.ahead ? `시행 예정 조문 · ${effective ? '판본 시행일 '+effective : '판본 시행일 미확인'}`
      : [r.old || r.by === 'judgment' || r.by === 'decision' ? '현행 조회용 조문' : '', effective ? '판본 시행일 '+effective : '판본 시행일 미확인'].filter(Boolean).join(' · ');
    v.copy = `${label} (${[r.old ? '구법 인용 · '+r.old : '',state,part ? '' : '항·호 미확인'].filter(Boolean).join(' · ')})${part ? '\n'+part.text : ''}`;
    const was = r.old ? `<p class="lc-ahead lc-old">${esc(oldBand(r.old, r.by || 'paper',false,law.ahead?'upcoming':'current'))}</p>` : '';
    const context = caseLawNote(r.by,r.caseDate);
    const dateCompare = r.caseDate && typeof a.art === 'number' ? '<button type="button" class="btn ghost small" data-history-date>이 날짜의 공포문 비교</button>' : '';
    const source = context ? `<p class="cs-meta">${esc(context)}${law.ahead ? '' : ' · 아래는 현행 조회용 조문(저장본일 수 있음)'} ${dateCompare}</p>` : '';
    // a coming amendment: the article as it will read (what changes marked), or that it stays; a text not yet in force says so
    const pend = pendingArt(law, a);
    const ahead = law.ahead ? `<p class="lc-ahead">시행 예정 조문 · ${esc(effective ? '판본 시행일 '+effective : '판본 시행일 미확인')}. 지금 시행 중인 조문은 국가법령정보센터에서 확인하세요.</p>` : '';
    const coming = law.ahead ? ''
      : !law.next ? '' : !pend ? `<p class="lc-same">${esc(dateText(law.next.rev))} 시행 예정 개정이 있으나 이 조문은 그대로입니다.</p>`
      : !pend.art ? `<p class="lc-ahead">${esc(pend.date)}부터 이 조문은 없어집니다.</p>`
      : `<details class="lc-next" open><summary>${esc(pend.date)}부터 이렇게 바뀝니다</summary><div class="lc-t">${pendingParas(a, pend.art).map((p) => (p.diff ? `<p class="chg">${p.diff.map(([k, t]) => (k === '=' ? esc(t) : k === '+' ? `<ins>${esc(t)}</ins>` : `<del>${esc(t)}</del>`)).join('')}</p>` : `<p>${linkCases(p.text)}</p>`)).join('')}</div></details>`;
    body.innerHTML = `${was}${source}${ahead}${warning}${a.title ? `<div class="cs-name">${artLabel(a)}(${esc(a.title)})</div>` : ''}<div class="cs-meta">${[a.chapter, law.title].filter(Boolean).map(esc).join(' · ')}</div>`
      + `<div class="lc-t">${ps.map((t, k) => `<p class="${pick === k + 1 ? 'on' : ''}">${linkCases(t)}</p>`).join('')}</div>${coming}<p>${outTo(law, a)}</p>${reviewed}`;
    wire();
    if (!r.old && !r.oldcon) this.articleBills(body, law, a);
    this.historyPanel(body,law,a,r);
    this.notePlace();
  }
  // Reuse the law shelf's per-law cache. Send only the statute name on explicit expansion.
  articleBills(body, law, a) {
    if (!bills.byAssembly(law.full) || !a.art || law.ahead) return;
    const fold = el('details', 'cs-fold');
    fold.innerHTML = '<summary>이 조문 관련 계류 법안</summary><div class="cs-meta" role="status"></div><div></div>';
    body.appendChild(fold);
    const status = fold.querySelector('[role=status]'), list = fold.lastElementChild;
    let busy = false, done = false, shown = null;
    const render = (d) => {
      if (this.dead || !fold.isConnected || !fold.open || d === shown) return;
      shown = d;
      const rows = bills.touching(d, a.art, a.sub);
      const date = d.at && Number.isFinite(+d.at) ? bills.dateText(new Date(+d.at + 9 * 3600e3).toISOString().slice(0, 10)) + ' 기준' : '';
      const state = d.stale || (d.at && Date.now() - d.at > 6 * 3600e3) ? '저장된 자료' : d.stalled ? '일부 조회 중단' : '';
      const progress = d.missing ? '미확인 ' + d.missing + '건' : '';
      status.textContent = ['열린국회정보', date, state, progress, '주요내용에서 확인한 법안 ' + rows.length + '건'].filter(Boolean).join(' · ');
      list.innerHTML = rows.map((x) => '<p class="cs-out"><a target="_blank" rel="noopener noreferrer" href="' + esc(bills.likms(x)) + '">' + esc(x.gist || x.name) + '</a></p><div class="cs-meta">' +
        [x.no && '의안 ' + x.no, bills.byText(x), bills.dateText(x.date), x.step && bills.stepText(x)].filter(Boolean).map(esc).join(' · ') + '</div>').join('');
      this.notePlace();
    };
    fold.addEventListener('toggle', async () => {
      if (!fold.open || busy || done) return;
      busy = true; shown = null;
      status.textContent = '국회 계류 법안을 확인하고 있습니다…';
      try {
        const d = await bills.pending(law.full, render);
        render(d);
        done = fold.open && !d.missing && !d.stale && !d.stalled;
      } catch (e) {
        status.textContent = '계류 법안을 불러오지 못했습니다. 다시 펼치면 재시도합니다.';
      } finally { busy = false; }
    });
  }
  // The Constitution is a search in the official digest, not a list of
  // statutes under review. Ask for results only on expanding the section.
  wireReviewed(body, law, art, para, sub) {
    const fold = body.querySelector('[data-reviewed]');
    const digest = law === '헌법';
    const full = this.o.reviewedAll || casesMod.byLawAll;
    if (!fold || (digest ? !this.o.onHolding : !full && !this.o.reviewed)) return;
    const view = this.noteView;
    const ref = law + ' ' + artLabel({ art, sub }) + (para ? ' 제' + para + '항' : '');
    const p = fold.querySelector('p');
    const rows = el('span'), status = el('span'), more = el('button', 'btn ghost small');
    more.type = 'button'; more.hidden = true;
    status.setAttribute('role','status');
    p.replaceChildren(rows, status, more);
    const state = view.review ||= { page:0, list:[], total:0, open:false, top:0 };
    const current = () => !this.dead && this.noteView === view && fold.isConnected;
    let pending = false;
    const paint = () => {
      rows.innerHTML = state.list.map((x, i) => digest
        ? '<button type="button" class="case-ln" data-digest="' + i + '">' + esc(x.title || x.path || '결정요지') + '</button>'
        : '<button type="button" class="case-ln" data-case="' + esc(x.no) + '">' + esc(x.no + (x.joined ? '등' : '')) + '</button> ' + esc(x.result || '')
          + (x.date ? ' · ' + esc(x.date) : '') + (x.was ? ' · ' + esc(x.was) : x.oldName ? ' · 구 ' + esc(x.oldName) : '')
      ).join('<br>');
      if (state.list.length) rows.append(el('br'));
      status.textContent = state.limited ? '일부 조회에 실패했습니다. ' : state.cut ? '조회 범위가 제한되어 일부 결정이 빠질 수 있습니다. '
        : !state.list.length ? '조회된 결과가 없습니다.' : '';
      more.hidden = !state.limited && state.list.length >= state.total;
      more.textContent = state.limited ? '다시 조회' : '더 보기 · ' + state.list.length + ' / ' + state.total;
    };
    const load = async () => {
      if (pending || !current()) return;
      pending = true; more.disabled = true;
      const page = state.limited ? 1 : state.page + 1;
      status.textContent = '검색 중… ';
      try {
        let result, limited = false;
        if (digest) result = await casesMod.byHolding(ref, page);
        else {
          try { result = await (full ? full(law, art, para, page, false, sub) : this.o.reviewed(law, art, para, page, sub)); }
          catch (error) {
            if (page !== 1 || !full || !this.o.reviewed) throw error;
            result = await this.o.reviewed(law, art, para, 1, sub);
            limited = true;
          }
        }
        if (!current()) return;
        if (!result?.rows?.length && (page > 1 || result?.total > 0)) throw new Error('Empty result page');
        state.list = page === 1 ? result.rows : state.list.concat(result.rows);
        Object.assign(state, { page, limited, cut:result.cut || result.miss === 'part', total:result.total || state.list.length });
        paint();
        this.notePlace();
      } catch (error) {
        if (!current()) return;
        status.textContent = (unreached(error, '자료를') || '자료를 불러오지 못했습니다.') + ' ';
        more.hidden = false; more.textContent = '다시 시도';
      } finally { more.disabled = false; pending = false; }
    };
    more.addEventListener('click', load);
    rows.addEventListener('click', e => {
      state.top = body.scrollTop;
      const b = e.target.closest('[data-digest]');
      if (b) {
        const x = state.list[Number(b.dataset.digest)];
        if (x) this.o.onHolding(x.seq, x.title, ref);
      }
    });
    fold.addEventListener('toggle', () => {
      state.open = fold.open;
      if (state.open && !state.page) load();
    });
    if (state.page) paint();
    if (state.open) {
      fold.open = true;
      requestAnimationFrame(() => { if (current()) body.scrollTop = state.top; });
    }
  }
  // an article of a law as it read before a 전부개정 (renamed by it — 정치자금에관한법률 → 정치자금법 — or written anew under the
  // same name — 식품위생법 2009): its numbers do not carry over, so today's article of that number is not shown as it. What
  // is shown: what became of it (laws.successor's note), the article as it read then where the mirror keeps that version,
  // and the articles of today's law that took its place (the 신구 대비 map first, then the likeliest by title and words, the
  // citing sentence's words among them), each opened with a tap; and the 헌재 decisions on it under its old name
  async artWhole(v, head, body, r, w, outTo) {
    const lbl = `${artLabel(r)}${r.para ? ` 제${r.para}항` : ''}${r.item ? ` 제${r.item}호` : ''}`;
    head.textContent = `구 ${w.name} ${lbl}`; v.copy = `구 ${w.name} ${lbl}${w.date ? ` (${w.date} 전부개정 전)` : ''}`;
    const words = citeWords(r.ctx, [w.name, r.law]);
    let suc = null;
    try { suc = typeof lawsMod.successor === 'function' ? await lawsMod.successor(w.name, r.art, w.date || '', { words, sub: r.sub }) : null; } catch (e) { suc = null; }
    if (this.noteView !== v) return;
    const band = `<p class="lc-ahead lc-old">${esc((suc && suc.note) || oldBand(r.old, r.by || 'paper'))}</p>`;
    const old = suc && suc.old && suc.old.text ? suc.old : null;
    const located = old && lawsMod.citationPart(old,r);
    const then = old ? `${located ? "" : '<p role="status">해당 항·호를 특정하지 못했습니다.</p>'}<div class="cs-name">그때 조문 · ${artLabel(r)}${old.title ? `(${esc(old.title)})` : ''}</div>${old.d ? `<div class="cs-meta">${esc(dateText(String(old.d).replace(/-/g, '')))} 공포된 조문</div>` : ''}`
      + `<div class="lc-t">${paras(old).map((t, k) => `<p class="${located?.pick === k + 1 ? 'on' : ''}">${linkCases(t)}</p>`).join('')}</div>` : '';
    const until = (suc && suc.day) || w.date;
    if (old) v.copy = `구 ${w.name} ${lbl}${until ? ` (${until} 전부개정 전)` : ''}\n${located?.text || '항·호 미확인'}`;
    const cs = (suc && suc.candidates) || [];
    const why = { map: '신구 대비', title: '제목이 같음', text: '내용이 비슷함', words: '본문 낱말' };
    const succ = cs.length ? `<div class="cs-name">이어받은 현행 조문${cs.some((c) => c.why === 'map') ? '' : '(후보)'}</div><p class="lc-succ">${cs.map((c) => `<button type="button" class="case-ln" data-art="${esc(`${c.law} ${artLabel(c)}`)}">${esc(c.law)} ${artLabel(c)}</button>${c.title ? `(${esc(c.title)})` : ''}${why[c.why] ? ` · ${why[c.why]}` : ''}`).join('<br>')}</p>`
      : `<p class="cs-wait">${navigator.onLine === false ? unreached({ code: 'offline' }, '이어받은 현행 조문을') : '이어받은 현행 조문을 찾지 못했습니다. 국가법령정보센터의 신구법 비교에서 확인하세요.'}</p>`;
    const nowName = (suc && suc.now) || w.now || r.law;
    const links = `<p><a class="btn ghost small" href="${lawGoKr.oldNew ? lawGoKr.oldNew(nowName) : lawGoKr.search(nowName)}" target="_blank" rel="noopener">국가법령정보센터 신구법 비교</a> ${outTo(null)}</p>`;
    // (the decisions on it: asked under the old name and number — a same-name 전부개정's old number is today's too: not asked)
    const fold = w.kind === 'rename' ? `<details class="cs-fold" data-reviewed><summary>이 조문을 심판한 헌재 결정</summary><p></p></details>` : '';
    body.innerHTML = band + then + succ + links + fold;
    if (fold) this.wireReviewed(body, w.name, r.art, r.para, r.sub);
    this.notePlace();
  }
  // near where it was opened: below that point when there is room, else above. The side is chosen once, for the room the
  // box will want (a decision grows when its text arrives), and the edge by the tapped place stays put — the box grows away
  // from it instead of jumping over it.
  historyPanel(body, law, a, ref = {}) {
    if (typeof a.art !== 'number') return;
    const fold = el('details','legal-tool');
    fold.innerHTML = `<summary>날짜별 조문 비교</summary><p>공포일 기준 연혁입니다. 판례 날짜는 비교 기준일입니다. 적용 조문은 개별 시행일과 부칙을 확인해야 합니다.</p>
      <form><input type="date" required aria-label="연혁 기준일"> <button class="btn small ghost">비교</button></form>
      <div role="status"></div><p><a target="_blank" rel="noopener" href="${esc(lawGoKr.oldNew(law.full))}">신구법 비교</a> · <a target="_blank" rel="noopener" href="${esc(lawGoKr.compare3(law.full))}">법률·시행령·시행규칙</a></p>`;
    body.append(fold);
    const input = fold.querySelector('input'), out = fold.querySelector('[role=status]');
    const today = new Date();
    input.max = new Date(+today - today.getTimezoneOffset()*60000).toISOString().slice(0,10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(ref.caseDate || '') && ref.caseDate <= input.max) input.value = ref.caseDate;
    let request = 0;
    input.oninput = () => { request++; out.replaceChildren(); };
    const lookup = async () => {
      if (!input.value || !input.checkValidity()) { input.reportValidity(); return; }
      const day = input.value.replace(/-/g,'');
      const key = ++request;
      out.textContent = '연혁 조회 중…';
      const old = await lawsMod.versionAt(law.full,a.art,day,a.sub || 0).catch(()=>null);
      if (!fold.isConnected || key !== request) return;
      if (!old?.text || !old.d) { out.textContent = '이 날짜의 조문을 확인할 수 없습니다. 아래 신구법 비교에서 확인하세요.'; return; }
      const diff = lawsMod.wordDiff(old.text,a.text);
      const label = old.eff && old.inForce != null ? (old.inForce ? '판본 시행일 ' : '기준일 당시 판본 시행 전 · 판본 시행일 ') + dateText(String(old.eff).replace(/-/g,'')) : '판본 시행일 미확인';
      const asOf = old.asOf && dateText(String(old.asOf).replace(/-/g,''));
      const basis = [asOf ? (old.src === 'mirror' ? '조회 기준일 ' : '자료 기준일 ')+asOf : '', old.cached ? '저장된 자료' : ''].filter(Boolean).join(' · ');
      out.innerHTML = `<p>비교일 ${esc(dateText(day))} · 공포일 ${esc(dateText(String(old.d).replace(/-/g,'')))} · ${esc(label)}</p>${basis ? `<p class="cs-meta">${esc(basis)}</p>` : ''}<details open><summary>당시 공포문</summary><div class="law-diff">${esc(old.text)}</div></details>
        <p>${old.text === a.text ? '위에 표시된 본문과 같습니다.' : '위에 표시된 본문과 대조 · 취소선은 삭제, 밑줄은 추가'}</p>
        ${old.text === a.text ? '' : `<div class="law-diff">${diff.map(([k,t])=> k === '+' ? '<ins>'+esc(t)+'</ins>' : k === '-' ? '<del>'+esc(t)+'</del>' : esc(t)).join('')}</div>`}`;
    };
    fold.querySelector('form').onsubmit = (e) => { e.preventDefault(); lookup(); };
    const dateButton = body.querySelector('[data-history-date]');
    if (dateButton) dateButton.onclick = () => {
      input.value = ref.caseDate;
      fold.open = true;
      body.scrollTop += fold.getBoundingClientRect().top - body.getBoundingClientRect().top;
      lookup();
    };
    this.o.onPrecedents?.(body,law,a);
    if (law.full !== '대한민국헌법' && law.full !== '헌법') this.o.onAdmin?.(body,law,a);
  }
  reasoningPanel(body,d) {
    if (!d || !d.reason) return;
    const fold = el('details','legal-tool');
    fold.innerHTML = '<summary>원문 대조 · 인용 판례</summary>';
    body.prepend(fold);
    fold.ontoggle = () => {
      if (!fold.open || fold.dataset.ready) return;
      fold.dataset.ready = '1';
      const reason = String(d.reason).replace(/\r\n?/g,'\n');
      // Only section headings printed in the original. Do not classify a passage by its conclusion.
      const headings = /^(?:[ \t]*(?:(?:\d{1,2}|[가-하])[.)][ \t]*)?(?:(?:재판관|대법관)[ \t]+[^\n]{1,110}?의[ \t]*)?(?:(?:일부[ \t]*)?(?:반대|별개|보충|다수|법정|합헌|위헌|각하|기각|인용|헌법불합치)[ \t]*의견|범죄사실|공소사실(?:의 요지)?|인정사실|사실관계|법리|판단|원심판단|관련 법리|적용법조|법령의 적용|주문|이유)|【[^\n】]{1,40}】)[ \t]*$/gm;
      const parts = [{name:'원문 첫 부분',at:0}];
      for (const m of reason.matchAll(headings)) {
        if (!reason.slice(parts[parts.length-1].at,m.index).trim()) parts.pop();
        parts.push({name:m[0].trim(),at:m.index});
      }
      const pair = el('div','op-pair');
      const second = parts.findIndex((p,i) => i > 0 && /의견/.test(p.name));
      for (const ix of (parts.length > 1 ? [Math.max(0,second-1),Math.max(1,second)] : [0])) {
        const col = el('section'), sel = el('select'), para = el('p'), copy = el('button','btn ghost small');
        copy.textContent = '선택문 인용'; sel.setAttribute('aria-label',pair.children.length ? '대조할 부분' : '원문 부분');
        parts.forEach((p,i) => sel.add(new Option(p.name,String(i))));
        let excerpt='';
        const show = () => { excerpt=''; const i=sel.selectedIndex; para.textContent=reason.slice(parts[i].at,parts[i+1]?.at).trim(); para.scrollTop=0; };
        sel.selectedIndex=ix; sel.onchange=show; show();
        const remember=()=>{ const s=getSelection(); excerpt=s && para.contains(s.anchorNode) && para.contains(s.focusNode) ? s.toString().trim() : ''; };
        para.onpointerup=remember; para.onkeyup=remember; copy.onpointerdown=remember;
        copy.onclick=()=>{
          if (!excerpt || !para.textContent.includes(excerpt)) return this.o.toast('원문에서 인용할 문장을 먼저 선택하세요.');
          // Constitutional decisions store the bench name in court. Resolve the book at copy time.
          const ref = d.court === true ? { text: courtCite(d) } : citeCopy(d);
          this.copy(excerpt+'\n— '+ref.text+' · '+parts[sel.selectedIndex].name, ref.note);
        };
        col.append(sel,para,copy); pair.append(col);
      }
      fold.append(pair);
      const links = new Map();
      const ownCourt = d.court === true ? lawsMod.courtName(d.courtName) : '';
      for (const row of reason.split('\n')) {
        if (!/\d/.test(row)) continue;
        const label = /^(?:【|\[)?(?:원심판결|원심결정|제1심판결|제1심결정)/.test(row.trim()) ? '심급 표기' : /선례.*변경|판례.*변경|변경.*판례/.test(row) ? '변경 언급' : '원문 인용';
        for (const c of [...scanCases(row).map(x=>({...x,type:'case'})),...scanCourtCases(row).map(x=>({...x,type:'court'}))]) {
          // Two lower courts can use the same docket number.
          if (c.no===d.no && (!ownCourt || !c.court || ownCourt===c.court) && (!c.date || c.date===lawsMod.courtDate(d.date))) continue;
          const target = c.ref || c.no;
          if (!links.has(target)) links.set(target,{...c,label,row,target});
        }
      }
      const year = c => { const n=parseInt(c.no,10);return n<100 ? 1900+n : n; };
      if (links.size) {
        const title=el('b'); title.textContent='사건번호 연도순 · 원문에서 확인'; fold.append(title);
        for (const c of [...links.values()].sort((x,y)=>year(x)-year(y)).slice(0,40)) {
          const line=el('details'), summary=el('summary'), btn=el('button','btn small ghost'), ctx=el('p');
          summary.textContent=c.target+' · '+c.label;
          const i=c.i; // scanner offset survives spaces and abbreviated joined citations
          ctx.textContent=c.row.length<400 ? c.row : c.row.slice(Math.max(0,i-90),i+250);
          btn.dataset[c.type]=c.target; btn.textContent='원문 열기'; line.append(summary,ctx,btn);fold.append(line);
        }
      }
    };
  }
  notePlace() {
    const n = this.$('.rd-note'), { x, y } = this.noteFrom || { x: 0, y: 0 };
    n.hidden = false;
    const W = this.root.clientWidth, H = this.root.clientHeight, wide = n.classList.contains('case');
    const w = Math.min(wide ? 560 : 460, W - 24);
    n.style.width = w + 'px';
    n.style.left = clamp(x - w / 2, 12, W - w - 12) + 'px';
    const below = H - 70 - (y + 18), above = y - 18 - 60;
    const max = Math.round(wide ? Math.min(H * 0.72, 720) : H * 0.5);
    if (Math.max(below, above) < 200) { this.noteSide = 'middle'; n.style.bottom = ''; n.style.top = '60px'; n.style.maxHeight = (H - 130) + 'px'; return; }
    if (!this.noteSide || this.noteSide === 'middle') {
      n.style.maxHeight = max + 'px';
      const need = wide ? Math.min(max, 420) : Math.min(max, n.offsetHeight);
      this.noteSide = below >= need || below >= above ? 'below' : 'above';
    }
    if (this.noteSide === 'below') { n.style.bottom = ''; n.style.top = (y + 18) + 'px'; n.style.maxHeight = Math.min(max, below) + 'px'; }
    else { n.style.top = 'auto'; n.style.bottom = (H - (y - 18)) + 'px'; n.style.maxHeight = Math.min(max, above) + 'px'; }
  }
  hideNote(force=false) {
    if (!force && this.root.classList.contains('legal-side')) return;
    const n = this.$('.rd-note');
    this.root.classList.remove('legal-side'); n.hidden = true;
    if (['footnote','mark','memo'].includes(this.noteView?.kind)) n.classList.remove('foot-view');
    if (this.noteView) { n.onclick = null; n.replaceChildren(); }
    this.noteView = null; this.noteTrail = [];
  }
  showPop(kind, rect, above) {
    const pop = this.$('.rd-pop');
    pop.hidden = false; this.popKind = kind;
    const R = this.root.getBoundingClientRect();
    const W = this.root.clientWidth, w = pop.offsetWidth, h = pop.offsetHeight;
    let left = (rect.left + rect.right) / 2 - R.left - w / 2;
    left = clamp(left, 8, W - w - 8);
    let top = above ? rect.top - R.top - h - 16 : rect.bottom - R.top + 12;
    if (above && top < 56) top = rect.bottom - R.top + 26;   // no room above: below, clear of the handle
    else if (!above && top + h > this.root.clientHeight - 80) top = rect.top - R.top - h - 12;
    const y = clamp(top, 56, Math.max(56, this.root.clientHeight - h - 84));
    pop.style.left = left + 'px'; pop.style.top = y + 'px';
    pop.style.setProperty('--cx', `${clamp((rect.left + rect.right) / 2 - R.left - left, 16, w - 16)}px`);
    pop.classList.toggle('below', y > rect.top - R.top);
    pop.classList.remove('in'); void pop.offsetWidth; pop.classList.add('in');
    this.hideNote();
  }
  hidePop() { const pop = this.$('.rd-pop'); if (pop) { pop.hidden = true; pop.classList.remove('slim', 'in', 'below'); } this.popKind = null; this.openMark = null; this.markPair = null; this.mainQuote = null; this.hideNote(); }
  // note: what the copied text leaves unsaid, said with it ('판례집 상·하 권은 확인하지 못했습니다')
  // A reading note, not an inferred citation. Unverified pagination stays explicitly PDF-relative.
  citationPage(first, last = first) {
    const offset = this.labelOff();
    const printed = Number.isInteger(offset) && first + 1 + offset > 0;
    const page = (n) => n + 1 + (printed ? offset : 0);
    const range = first === last ? String(page(first)) : page(first) + '–' + page(last);
    const where = (printed ? '' : 'PDF ') + range + '쪽';
    return {where, printed};
  }
  passage(text, first, last = first, fallback = '') {
    const {where, printed} = this.citationPage(first, last);
    const source = this.o.sourceLine ? this.o.sourceLine() : '';
    const line = [this.o.citeTitle?.() || this.o.title, source || fallback, where].filter(Boolean).join(' · ');
    return {text:text.trim(), source:line, printed};
  }
  copyQuote(text, first, last = first) {
    if (!text || !text.trim()) return;
    const {source:line, printed} = this.passage(text,first,last);
    this.copy(text.trim() + '\n— ' + line, printed ? '출처 포함' : '출처 포함 · PDF 기준 쪽수');
  }
  copy(text, note = '') {
    const done = () => this.o.toast && this.o.toast(note ? `복사했습니다 · ${note}` : '복사했습니다', note ? 4200 : 2600);
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, () => this.copyFallback(text, done));
    else this.copyFallback(text, done);
  }
  copyFallback(text, done) {
    const t = el('textarea'); t.value = text; t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select();
    let ok = false;
    try { ok = document.execCommand('copy') === true; } catch (e) { ok = false; }
    t.remove();
    if (ok) done(); else this.copyByHand(text);
  }
  copyByHand(text) {   // the browser would not copy (refused, or said false): the words chosen in a small sheet, kept, to copy by hand
    if (this.dead) return;
    const box = el('div', 'rd-jump');
    box.innerHTML = `<div class="jump-card" role="dialog" aria-label="직접 복사"><p>자동으로 복사하지 못했습니다. 아래 글이 선택되어 있으니 직접 복사해 주세요.</p>
      <textarea class="copy-hand" readonly rows="5"></textarea><div class="jump-row copy-row"><button class="go">닫기</button></div></div>`;
    this.root.appendChild(box);
    const ta = box.querySelector('textarea'); ta.value = text;
    const close = () => box.remove();
    box.querySelector('.go').onclick = close;
    box.onclick = (e) => { if (e.target === box) close(); };
    box.onkeydown = (e) => { if (e.key === 'Escape') close(); };
    ta.focus(); ta.select();
  }
}
