/* labnext — the one door from the app to the features prepared after N1: 그때 조문 (lawtime.js), 인용 관계 지도 (citemap.js),
   내 원고 창 (sidedraft.js), 참고문헌 내보내기 (refs.js · refexport.js · docxkit.js · hwpxkit.js), 시작하기 (startlist.js).
   app.js calls it through one small helper — labnext(fn, …) — and nothing here runs until a screen that uses it is shown:
   each feature's module is imported when first needed. A feature that fails leaves the screen as it was.
   env (from app.js): { room, store, laws, cases, toast, copyText, showEvidence, live(), files(), openFile(id, {page}), upload() } */
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const did = (room) => { try { localStorage.setItem('lab-did-export:' + room, '1'); } catch (e) { /* private mode */ } };
function save(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}

/* ---------- 그때 조문: under a law card's 연혁. Opened by the reader, or at once when the card was opened from a decision
   (the day of the decision is then the day asked: '당시 조문'). */
export async function lawCard(env, box, { law, x, old, live } = {}) {
  const at = box && box.querySelector('.lc-hist-at');
  if (!at || !law || !x || typeof x.art !== 'number' || box.querySelector('.lt-host')) return;
  const host = document.createElement('div');
  host.className = 'lt-host';
  at.after(host);
  const day = old && old.caseDate ? String(old.caseDate) : '';
  const start = async (when) => {
    host.innerHTML = '<p class="lt-wait" role="status">여는 중…</p>';
    try {
      const T = await import('./lawtime.js?v=617055b587');
      if (!host.isConnected) return;
      host.innerHTML = '';
      const inner = document.createElement('div');
      host.append(inner);
      const m = T.mount(inner, { law, x, laws: env.laws, day: T.validDay(when) || '', dayWhat: when ? (old && old.by === 'judgment' ? '선고일' : '결정일') : '', copy: env.copyText, evidence: env.showEvidence, live });
      if (!m) host.remove();
    } catch (e) {
      if (host.isConnected) { host.innerHTML = '<button type="button" class="btn ghost small lt-open">그때 조문 · 신구조문 대비 다시 열기</button>'; host.firstChild.onclick = () => start(when); }
    }
  };
  if (day) return start(day);
  host.innerHTML = '<button type="button" class="btn ghost small lt-open">그때 조문 · 신구조문 대비</button>';
  host.firstChild.onclick = () => start('');
}

/* ---------- 인용 관계 지도: in a decision's sheet, from what the decision itself says */
export async function caseSheet(env, box, d) {
  if (!box || !d || d.pending || box.querySelector('.cm')) return;
  const body = box.querySelector('.cs-body') || box;
  const M = await import('./citemap.js?v=617055b587');
  if (!box.isConnected || box.querySelector('.cm')) return;
  const g = M.build(d, { scanCases: env.cases.scanCases, citesIn: env.cases.citesIn, scanCourtCases: env.laws.scanCourtCases }, []);
  // drawn at the sheet's width (a narrow screen scrolls the map, not the page), and opened with the decision itself in view
  const width = Math.max(560, Math.min(960, Math.round(body.clientWidth || 720)));
  const html = g ? M.sectionHtml(g, { id: 'cm' + Math.random().toString(36).slice(2, 8), width }) : '';
  if (!html) return;   // nothing the decision cites: nothing is drawn
  body.insertAdjacentHTML('beforeend', html);
  const sc = body.querySelector('.cm .cm-scroll'), self = sc && sc.querySelector('.cm-c rect');
  if (sc && self && sc.scrollWidth > sc.clientWidth) {
    const x = Number(self.getAttribute('x')) + Number(self.getAttribute('width')) / 2;
    sc.scrollLeft = Math.max(0, Math.min(sc.scrollWidth - sc.clientWidth, x - sc.clientWidth / 2));
  }
}

/* ---------- 내 원고 창: a button in the reader's head */
// the pane open now, and the reader it sits beside: the app draws a new reader for another tab, or for the same paper once
// its upload is done, and takes the old one's host away with the pane in it — the pane then moves to the new reader (what
// is typed is kept: the old reader's end closed and saved it). Closing the reader (the page is no longer 'reading') leaves it put away.
let paneNow = null, paneWatch = null;
const watchReading = () => {
  if (paneWatch || typeof MutationObserver !== 'function') return;
  paneWatch = new MutationObserver(() => {
    if (document.body.classList.contains('reading')) return;
    paneWatch.disconnect(); paneWatch = null;
    const was = paneNow; paneNow = null;
    if (was && was.pane) { try { was.pane.close(); } catch (e) { /* already gone */ } }
  });
  paneWatch.observe(document.body, { attributes: true, attributeFilter: ['class'] });
};
export function reader(env, rd, info = {}) {
  const acts = rd && rd.root && rd.root.querySelector('.rd-top .rd-acts');
  if (!acts || acts.querySelector('.sd-open') || (rd.o && rd.o.comparison)) return;
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'ib sd-open'; b.setAttribute('aria-label', '내 원고 나란히 열기'); b.setAttribute('aria-pressed', 'false');
  b.innerHTML = '<span>원고</span>';
  acts.prepend(b);
  let pane = null, busy = false;
  const open = async () => {
    busy = true;
    try {
      const SD = await import('./sidedraft.js?v=617055b587');
      pane = await SD.open({
        rd, room: env.room, store: env.store, toast: env.toast, live: env.live, fileId: info.id, title: info.title,
        sourceLine: () => (rd.o && rd.o.sourceLine ? rd.o.sourceLine() : ''),
        openFile: (id, page) => env.openFile && env.openFile(id, { page }),
        // (closed by the reader's own end — another reader takes its place, or the reader is closed: kept to carry over)
        onClose: () => { pane = null; b.setAttribute('aria-pressed', 'false'); if (paneNow && paneNow.rd === rd) paneNow = rd.dead ? { rd, carry: true } : null; },
      });
      if (pane) { b.setAttribute('aria-pressed', 'true'); paneNow = { rd, pane }; watchReading(); }
    } catch (err) { env.toast && env.toast('원고 창을 열지 못했습니다. 다시 시도해 주세요.'); }
    busy = false;
  };
  b.onclick = (e) => {
    e.stopPropagation();
    if (busy) return;
    if (pane) { pane.close(); return; }
    open();
  };
  if (paneNow && paneNow.rd !== rd) {   // (open beside the reader this one took the place of)
    const was = paneNow; paneNow = null;
    if (was.pane) { try { was.pane.close(); } catch (e) { /* already gone */ } }
    open();
  }
}

/* ---------- 참고문헌 내보내기: 근거함's citations as a list of references, or as RIS · BibTeX records */
export async function refsDialog(env) {
  if ((env.live && !env.live()) || document.querySelector('.rx-dialog')) return;
  const dialog = document.createElement('dialog');
  dialog.className = 'rx-dialog';
  dialog.setAttribute('aria-label', '참고문헌 내보내기');
  dialog.innerHTML = '<p role="status">근거함을 읽는 중…</p>';
  document.body.append(dialog);
  dialog.showModal();
  const close = () => { dialog.close(); dialog.remove(); };
  dialog.oncancel = (e) => { e.preventDefault(); close(); };
  dialog.onkeydown = (e) => e.stopPropagation();
  let rows, R;
  try {
    [rows, R] = await Promise.race([Promise.all([env.store.evidenceRows(env.room), import('./refs.js?v=617055b587')]), new Promise((_, no) => setTimeout(() => no(new Error('t')), 8000))]);
  } catch (e) {
    dialog.innerHTML = '<div class="rx-head"><h2>참고문헌 내보내기</h2><button type="button" data-rx="close">닫기</button></div><p class="rx-none">근거함을 읽지 못했습니다. 닫고 다시 열어 주세요.</p>';
    dialog.onclick = (ev) => { if (ev.target.closest('[data-rx="close"]')) close(); };
    return;
  }
  const issues = [...new Set(rows.map((r) => r.issue))].sort((a, b) => a.localeCompare(b, 'ko'));
  let issue = '', cases = true;
  const picked = () => {
    const seen = new Set(), recs = [];
    for (const r of rows) {
      if (issue && r.issue !== issue) continue;
      const rec = R.parse(r.cite, r.kind), k = rec.type === 'misc' ? 'raw:' + r.cite : R.keyOf(rec);
      if (seen.has(k)) continue;
      seen.add(k); recs.push(rec);
    }
    return recs;
  };
  const draw = () => {
    const recs = picked(), groups = R.bibliography(recs, { cases });
    const n = groups.reduce((t, g) => t + g.items.length, 0);
    dialog.innerHTML = `<div class="rx-head"><h2>참고문헌 내보내기</h2><button type="button" data-rx="close">닫기</button></div>
      ${rows.length ? `<div class="rx-opts"><label>쟁점<select data-rx="issue"><option value="">전체 (${rows.length}건)</option>${issues.map((x) => `<option${x === issue ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select></label>
        <label class="rx-check"><input type="checkbox" data-rx="cases"${cases ? ' checked' : ''}> 판례·법령도 목록에 넣기</label></div>
      <div class="rx-list" tabindex="0" aria-label="참고문헌 미리 보기">${groups.map((g) => `<h3>${esc(g.name)}</h3><ul>${g.items.map((it) => `<li>${esc(it.text)}</li>`).join('')}</ul>`).join('') || '<p class="rx-none">이 조건에 맞는 문헌이 없습니다.</p>'}</div>
      <p class="rx-note">근거함에 담긴 인용 문구를 읽어 정리했습니다. 권호·면수가 빠진 자료는 그대로 나오므로 내보낸 뒤 확인해 주세요.</p>
      <div class="rx-acts"><button type="button" data-rx="hwpx" class="rx-main"${n ? '' : ' disabled'}>한글 (.hwpx)</button><button type="button" data-rx="copy"${n ? '' : ' disabled'}>복사</button>
        <button type="button" data-rx="ris"${n ? '' : ' disabled'}>RIS</button><button type="button" data-rx="bib"${n ? '' : ' disabled'}>BibTeX</button><button type="button" data-rx="docx"${n ? '' : ' disabled'}>Word (.docx)</button></div>`
    : '<p class="rx-none">근거함에 담은 자료가 없습니다. 판결·법령·논문 화면의 ‘근거 담기’로 담으면 여기서 목록으로 내보낼 수 있습니다.</p>'}
      <div class="rx-status" role="status" aria-live="polite"></div>`;
  };
  draw();
  dialog.onchange = (e) => {
    if (e.target.dataset.rx === 'issue') { issue = e.target.value; draw(); }
    if (e.target.dataset.rx === 'cases') { cases = e.target.checked; draw(); }
  };
  dialog.onclick = async (e) => {
    const b = e.target.closest('button[data-rx]');
    if (!b) return;
    const what = b.dataset.rx, status = dialog.querySelector('.rx-status');
    if (what === 'close') return close();
    const recs = picked(), groups = R.bibliography(recs, { cases });
    const name = '참고문헌' + (issue ? '-' + issue.replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 40) : '') + '-' + new Date().toISOString().slice(0, 10);
    try {
      if (what === 'copy') { await navigator.clipboard.writeText(R.bibliographyText(recs, { cases })); status.textContent = '복사했습니다.'; }
      else if (what === 'ris' || what === 'bib') {
        const X = await import('./refexport.js?v=617055b587'), used = groups.flatMap((g) => g.items.map((it) => it.rec)).filter(Boolean);
        const list = used.length ? used : recs;
        save(new Blob([what === 'ris' ? X.ris(list) : X.bibtex(list)], { type: what === 'ris' ? 'application/x-research-info-systems' : 'application/x-bibtex' }), name + '.' + what);
        status.textContent = (what === 'ris' ? 'RIS' : 'BibTeX') + ' 파일을 만들었습니다.';
      } else {
        const [D, K] = await Promise.all([import('./docmodel.js?v=617055b587'), (what === 'docx' ? import('./docxkit.js?v=617055b587') : import('./hwpxkit.js?v=617055b587'))]);
        save(K[what](D.listDoc('참고문헌', groups)), name + '.' + what);
        status.textContent = what === 'docx' ? 'Word 파일을 만들었습니다.' : '한글 파일을 만들었습니다. 한글에서 열어 확인해 주세요.';
      }
      did(env.room);
    } catch (err) { status.textContent = '만들지 못했습니다. 다시 시도해 주세요.'; }
  };
}

/* ---------- 시작하기: at the head of the shelf's first screen */
let homeSeq = 0, homeFacts = null, homeLast = null;
export async function home(env, c) {
  if (!c || !env.room) return;
  let hidden = false;
  try { hidden = localStorage.getItem('lab-start-hidden:' + env.room) === '1'; } catch (e) { /* */ }
  const old = c.querySelector(':scope > .st');
  if (hidden) { if (old) old.remove(); return; }
  // (the shelf was redrawn: the list as last known goes back at once, in the same frame, and is corrected below if it changed)
  if (!old && homeLast && homeLast.room === env.room) c.prepend(homeNode(env, homeLast.html));
  const seq = ++homeSeq;
  let ST, f;
  try {
    ST = await import('./startlist.js?v=617055b587');
    // the shelf is redrawn often: the device's stores are read at most once in ten seconds (and at once when the shelf's count changes)
    const n = env.files ? env.files().length : 0;
    if (!homeFacts || homeFacts.room !== env.room || homeFacts.n !== n || Date.now() - homeFacts.at > 10000)
      homeFacts = { room: env.room, n, at: Date.now(), p: Promise.race([ST.facts(env), new Promise((_, no) => setTimeout(() => no(new Error('t')), 6000))]) };
    f = await homeFacts.p;
  } catch (e) { homeFacts = null; return; }   // not known: not shown
  if (seq !== homeSeq || !c.isConnected || (env.live && !env.live())) return;
  const html = ST.html(ST.steps(f)), now = c.querySelector(':scope > .st');
  if (!html) {   // all done: put away for good, and the stores are not read for it again
    if (now) now.remove();
    homeLast = null;
    try { localStorage.setItem('lab-start-hidden:' + env.room, '1'); } catch (e) { /* */ }
    return;
  }
  homeLast = { room: env.room, html };
  if (now && now._html === html) return;
  const node = homeNode(env, html);
  if (now) now.replaceWith(node); else c.prepend(node);
}
function homeNode(env, html) {
  const t = document.createElement('template');
  t.innerHTML = html;
  const node = t.content.firstElementChild;
  node._html = html;
  node.onclick = (e) => {
    const b = e.target.closest('[data-st]');
    if (!b) return;
    const act = b.dataset.st;
    if (act === 'hide') { try { localStorage.setItem('lab-start-hidden:' + env.room, '1'); } catch (err) { /* */ } node.remove(); homeLast = null; env.toast && env.toast('시작하기를 접었습니다. 설정에서 다시 볼 수 있습니다.', 4200); }
    else if (act === 'upload') env.upload && env.upload();
    else if (act === 'open') { const first = env.files && env.files()[0]; if (first && env.openFile) env.openFile(first.id, {}); }
    else if (act === 'evidence') env.showEvidence && env.showEvidence();
    else if (act === 'refs') refsDialog(env);
  };
  return node;
}
/* 설정 → 시작하기 다시 보기: the list comes back on the shelf's first screen (unless every step is done: then it says so) */
export async function startAgain(env) {
  try { localStorage.removeItem('lab-start-hidden:' + env.room); } catch (e) { /* private mode */ }
  homeFacts = null; homeLast = null;
  let done = false;
  try { const ST = await import('./startlist.js?v=617055b587'); const p = ST.progress(ST.steps(await ST.facts(env))); done = p.done === p.total; } catch (e) { /* not known */ }
  const c = document.querySelector('.app .content');
  if (c && !done) await home(env, c);
  env.toast && env.toast(done ? '시작하기의 다섯 단계를 모두 마쳤습니다.' : '책장 첫 화면에 시작하기를 다시 보입니다.');
}
