/* labnext — the one door from the app to the features prepared after N1: 그때 조문 (lawtime.js), 인용 관계 지도 (citemap.js),
   내 원고 창 (sidedraft.js), 참고문헌 내보내기 (refs.js · refexport.js · docxkit.js · hwpxkit.js).
   app.js calls it through one small helper — labnext(fn, …) — and nothing here runs until a screen that uses it is shown:
   each feature's module is imported when first needed. A feature that fails leaves the screen as it was.
   env (from app.js): { room, store, laws, cases, toast, copyText, showEvidence, queueDrafts(ms, saved), live(), openFile(id, {page}) } */
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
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
      const T = await import('./lawtime.js');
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

/* ---------- 인용 관계 지도: in a decision's sheet, from what the decision itself says; before it, in a court's judgment, what
   later judgments say of it (later.js) */
export async function caseSheet(env, box, d) {
  if (!box || !d || d.pending || box.querySelector('.cm')) return;
  const body = box.querySelector('.cs-body') || box;
  const x = d.court === true ? await import('./later.js').then((L) => L.show(body, d)).catch(() => null) : null;   // (not reached: nothing said)
  const M = await import('./citemap.js');
  if (!box.isConnected || box.querySelector('.cm')) return;
  const g = M.build(d, { scanCases: env.cases.scanCases, citesIn: env.cases.citesIn, scanCourtCases: env.laws.scanCourtCases }, x ? x.by : []);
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

/* ---------- 내 원고 창: a secondary action in the reader's memo panel */
// the pane open now, and the reader it sits beside: the app draws a new reader for another tab, or for the same paper once
// its upload is done, and takes the old one's host away with the pane in it — the pane then moves to the new reader (what
// is typed is kept: the old reader's end closed and saved it). Closing the reader (the page is no longer 'reading') leaves it put away.
let paneNow = null, paneWatch = null;
// the paper it is open beside, kept for this window: a page read anew gives the pane back with its paper, and 원고 asks for both
const BESIDE = 'shelf.sd-beside';
const beside = (id) => { try { if (id) sessionStorage.setItem(BESIDE, id); else sessionStorage.removeItem(BESIDE); } catch (e) { /* private mode */ } };
const besideNow = () => { try { return sessionStorage.getItem(BESIDE); } catch (e) { return null; } };
export async function draft(env, id) { beside(id); if (!await env.openFile(id)) beside(''); }
const watchReading = () => {
  if (paneWatch || typeof MutationObserver !== 'function') return;
  paneWatch = new MutationObserver(() => {
    if (document.body.classList.contains('reading')) return;
    paneWatch.disconnect(); paneWatch = null; beside('');
    const was = paneNow; paneNow = null;
    if (was && was.pane) { try { was.pane.close(); } catch (e) { /* already gone */ } }
  });
  paneWatch.observe(document.body, { attributes: true, attributeFilter: ['class'] });
};
export function reader(env, rd, info = {}) {
  const acts = rd && rd.root && rd.root.querySelector('.rd-panel');
  if (!acts || acts.querySelector('.sd-open') || (rd.o && rd.o.comparison)) return;
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'btn ghost sd-open'; b.setAttribute('aria-pressed', 'false');
  b.textContent = '논문 보며 글쓰기';
  b.hidden = rd.tab !== 'memos';
  acts.append(b);
  let pane = null, busy = false;
  const open = async () => {
    busy = true; watchReading();   // (from now on: the paper may be left before the pane is there)
    try {
      const SD = await import('./sidedraft.js');
      pane = await SD.open({
        rd, room: env.room, store: env.store, toast: env.toast, live: env.live, sync: env.queueDrafts, fileId: info.id, title: info.title,
        sourceLine: () => (rd.o && rd.o.sourceLine ? rd.o.sourceLine() : ''),
        openFile: (id, page) => env.openFile && env.openFile(id, { page }),
        // (closed by the reader's own end — another reader takes its place, or the reader is closed: kept to carry over)
        onClose: () => { pane = null; b.textContent = '논문 보며 글쓰기'; b.setAttribute('aria-pressed', 'false'); if (!rd.dead) beside(''); if (paneNow && paneNow.rd === rd) paneNow = rd.dead ? { rd, carry: true } : null; },
      });
      if (pane) { b.textContent = '원고 창 닫기'; b.setAttribute('aria-pressed', 'true'); paneNow = { rd, pane }; beside(info.id); }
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
  } else if (info.id && besideNow() === info.id) open();
  else beside('');
}

/* ---------- 참고문헌 내보내기: 근거함's citations as a list of references, or as RIS · BibTeX records */
const RX_HEAD = '<div class="rx-head"><h2>참고문헌 내보내기</h2><button type="button" class="ib" data-rx="close" aria-label="닫기"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>';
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
    let E;
    [rows, R, E] = await Promise.race([Promise.all([env.store.evidenceRows(env.room), import('./refs.js'), import('./evidence.js')]), new Promise((_, no) => setTimeout(() => no(new Error('t')), 8000))]);
    rows = rows.filter(E.sourced);
  } catch (e) {
    dialog.innerHTML = RX_HEAD + '<p class="rx-none">근거함을 읽지 못했습니다. 닫고 다시 열어 주세요.</p>';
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
    dialog.innerHTML = `${RX_HEAD}
      ${rows.length ? `<div class="rx-opts"><label>쟁점<select data-rx="issue"><option value="">전체 (${rows.length}건)</option>${issues.map((x) => `<option${x === issue ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select></label>
        <label class="rx-check"><input type="checkbox" data-rx="cases"${cases ? ' checked' : ''}> 판례·법령도 목록에 넣기</label></div>
      <div class="rx-list" tabindex="0" aria-label="참고문헌 미리 보기">${groups.map((g) => `<h3>${esc(g.name)}</h3><ul>${g.items.map((it) => `<li>${esc(it.text)}</li>`).join('')}</ul>`).join('') || '<p class="rx-none">이 조건에 맞는 문헌이 없습니다.</p>'}</div>
      <p class="rx-note">권호·면수가 빠진 자료는 내보낸 뒤 확인해 주세요.</p>
      <div class="rx-acts"><button type="button" data-rx="hwpx" class="rx-main"${n ? '' : ' disabled'}>한글 (.hwpx)</button><button type="button" data-rx="copy"${n ? '' : ' disabled'}>복사</button>
        <button type="button" data-rx="ris"${n ? '' : ' disabled'}>RIS</button><button type="button" data-rx="bib"${n ? '' : ' disabled'}>BibTeX</button><button type="button" data-rx="docx"${n ? '' : ' disabled'}>Word (.docx)</button></div>`
    : '<p class="rx-none">근거함에 담은 자료가 없습니다.</p>'}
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
    const name = '참고문헌' + (issue ? '-' + issue.replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 40) : '') + '-' + env.store.localDay();
    try {
      if (what === 'copy') { await navigator.clipboard.writeText(R.bibliographyText(recs, { cases })); status.textContent = '복사했습니다.'; }
      else if (what === 'ris' || what === 'bib') {
        const X = await import('./refexport.js'), used = groups.flatMap((g) => g.items.map((it) => it.rec)).filter(Boolean);
        const list = used.length ? used : recs;
        save(new Blob([what === 'ris' ? X.ris(list) : X.bibtex(list)], { type: what === 'ris' ? 'application/x-research-info-systems' : 'application/x-bibtex' }), name + '.' + what);
        status.textContent = (what === 'ris' ? 'RIS' : 'BibTeX') + ' 파일을 만들었습니다.';
      } else {
        const [D, K] = await Promise.all([import('./docmodel.js'), (what === 'docx' ? import('./docxkit.js') : import('./hwpxkit.js'))]);
        save(K[what](D.listDoc('참고문헌', groups)), name + '.' + what);
        status.textContent = what === 'docx' ? 'Word 파일을 만들었습니다.' : '한글 파일을 만들었습니다. 한글에서 열어 확인해 주세요.';
      }
    } catch (err) { status.textContent = '만들지 못했습니다. 다시 시도해 주세요.'; }
  };
}
