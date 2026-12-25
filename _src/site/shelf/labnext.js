/* labnext — the one door from the app to the features fetched when needed: 그때 조문 (lawtime.js), 인용 관계 지도 (citemap.js),
   내 원고 창 (sidedraft.js), 참고문헌 내보내기 (refs.js · refexport.js · docxkit.js · hwpxkit.js), 메모의 한글 파일 (docmodel.js · hwpxkit.js).
   app-draw.js calls it through one small helper — labnext(fn, …) — and nothing here runs until a screen that uses it is shown:
   each feature's module is imported when first needed. A feature that fails leaves the screen as it was.
   env: { room, store, laws, cases, toast, copyText, showEvidence, queueDrafts(ms, saved), narrow(), draftStands(host, close),
   confirm(…), live(), openFile(id, {page}) } */
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export function save(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
export async function saveRefs(what, recs, name) {
  const X = await import('./refexport.js');
  save(what === 'ris' ? new Blob([X.ris(recs)], { type: 'application/x-research-info-systems' }) : new Blob([X.bibtex(recs)], { type: 'application/x-bibtex' }), name);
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

/* ---------- in a decision's sheet, what it cites, drawn (인용 관계 지도) and listed (citemap.js); before it, in a court's judgment,
   what later judgments say of it (later.js), which the map has too */
const across = new Map();   // (how far a phone's map was moved, by the decision: back from one of its boxes it stands there again)
export async function caseSheet(env, box, d) {
  if (!box || !d || d.pending || box.querySelector('.cs-out-to, .cm')) return;
  const body = box.querySelector('.cs-body') || box, court = d.court === true, kind = court && d.kind !== '결정' ? '판결' : '결정';
  const x = court ? await import('./later.js').then((L) => L.show(body, d)).catch(() => null) : null;   // (not reached: nothing said)
  const M = await import('./citemap.js');
  if (!box.isConnected || box.querySelector('.cs-out-to, .cm')) return;
  const cites = M.citesOf(d, { scanCases: env.cases.scanCases, citesIn: env.cases.citesIn, scanCourtCases: env.laws.scanCourtCases });
  const html = M.mapHtml(M.mapOf(d, cites, x?.by), kind, body.clientWidth) + M.citesHtml(cites, kind);
  const next = body.querySelector('.cs-shelf, .cs-about');
  if (next) next.insertAdjacentHTML('beforebegin', html); else body.insertAdjacentHTML('beforeend', html);
  const sc = body.querySelector('.cm-scroll');   // (wider than a phone: the decision shown comes to its middle)
  if (!sc) return;
  const a = sc.querySelector('.cm-self').getBoundingClientRect(), b = sc.getBoundingClientRect();
  sc.scrollLeft = across.get(d.no) ?? a.left + a.width / 2 - b.left - b.width / 2;
  sc.onscroll = () => across.set(d.no, sc.scrollLeft);
}

/* ---------- 원고: the writing pane, beside a paper or without one */
// the pane open now ({ rd, pane }) and what it stands beside: a reader, or a stand of the app itself (no paper; app-draw.js
// draftStands). The app draws a new reader for another tab, or for the same paper once its upload is done, and takes the old
// one's host away with the pane in it — the pane then moves to the new reader (what is typed is kept: the old reader's end
// closed and saved it). Closing the reader (the page is no longer 'reading') leaves it put away, unless it stood there before
let paneNow = null, paneWatch = null, stood = false;
// the paper it is open beside, kept for this window: a page read anew gives the pane back with its paper
const BESIDE = 'shelf.sd-beside';
const beside = (id) => { try { if (id) sessionStorage.setItem(BESIDE, id); else sessionStorage.removeItem(BESIDE); } catch (e) { /* private mode */ } };
const besideNow = () => { try { return sessionStorage.getItem(BESIDE); } catch (e) { return null; } };
const putAway = () => { const was = paneNow; paneNow = null; try { was?.pane?.close(); } catch (e) { /* already gone */ } };
async function openPane(env, rd, info, onClose) {
  try {
    const pane = await (await import('./sidedraft.js')).open({
      rd, room: env.room, store: env.store, toast: env.toast, live: env.live, sync: env.queueDrafts, cards: env.cards, fileId: info.id, title: info.title,
      sourceLine: () => rd.o?.sourceLine?.() || '', openFile: (id, page) => env.openFile?.(id, { page }), onClose });
    if (pane) paneNow = { rd, pane };
    return pane;
  } catch (err) { env.toast?.('원고 창을 열지 못했습니다. 다시 시도해 주세요.'); return null; }
}
// 원고 from the menu (pressed again, a PC's goes away), or at a footnote of a draft (at: { id, link })
let standing = false;
export async function writing(env, at) {
  const here = paneNow?.rd.stand && paneNow.pane;
  if (here && !at) return env.narrow() || here.close();
  if (here) return here.reveal(at.id, at.link);
  if (standing) return;
  standing = true;
  const host = document.createElement('div');
  host.className = 'sd-stand';
  const rd = { stand: true, host, root: host, o: { confirm: env.confirm, backCloses: env.backCloses, menu: env.menu } };
  const gone = () => { env.draftStands(host); if (paneNow?.rd === rd) paneNow = null; };
  env.draftStands(host, () => rd.endCompare?.());
  const pane = await openPane(env, rd, {}, gone);
  standing = false;
  if (!pane) gone(); else if (at) pane.reveal(at.id, at.link);
}
const watchReading = (env) => {
  if (paneWatch || typeof MutationObserver !== 'function') return;
  paneWatch = new MutationObserver(() => {
    if (document.body.classList.contains('reading')) return;
    paneWatch.disconnect(); paneWatch = null; beside('');
    putAway();
    if (stood) { stood = false; writing(env); }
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
    busy = true; watchReading(env);   // (from now on: the paper may be left before the pane is there)
    // (closed by the reader's own end — another reader takes its place, or the reader is closed: kept to carry over)
    pane = await openPane(env, rd, info, () => { pane = null; b.textContent = '논문 보며 글쓰기'; b.setAttribute('aria-pressed', 'false'); if (!rd.dead) { beside(''); stood = false; } if (paneNow && paneNow.rd === rd) paneNow = rd.dead ? { rd, carry: true } : null; });
    if (pane) { b.textContent = '원고 창 닫기'; b.setAttribute('aria-pressed', 'true'); beside(info.id); }
    busy = false;
  };
  b.onclick = (e) => {
    e.stopPropagation();
    if (busy) return;
    if (pane) { pane.close(); return; }
    open();
  };
  if (paneNow && paneNow.rd !== rd) {   // (open beside the reader this one took the place of, or without a paper: a phone then shows the paper alone)
    const stand = paneNow.rd.stand;
    putAway();
    if (stand) { stood = true; watchReading(env); }
    if (!stand || !env.narrow()) open();
  } else if (info.id && besideNow() === info.id) open();
  else beside('');
}

/* ---------- 참고문헌 내보내기: the citations of what 메모 shows (rows: { issue, cite, kind }) as a list of references, or as RIS · BibTeX records */
const RX_HEAD = '<div class="rx-head"><h2>참고문헌 내보내기</h2><button type="button" class="ib" data-rx="close" aria-label="닫기"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>';
function refsSheet({ rows, issues, issue, cases, groups }) {
  const n = groups.reduce((t, g) => t + g.items.length, 0);
  return `${RX_HEAD}
    ${rows.length ? `<div class="rx-opts"><label>쟁점<select data-rx="issue"><option value="">전체</option>${issues.map((x) => `<option${x === issue ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select></label>
      <label class="rx-check"><input type="checkbox" data-rx="cases"${cases ? ' checked' : ''}> 판례·법령도 목록에 넣기</label></div>
    <div class="rx-list" tabindex="0" aria-label="참고문헌 미리 보기">${groups.map((g) => `<h3>${esc(g.name)}</h3><ul>${g.items.map((it) => `<li>${esc(it.text)}</li>`).join('')}</ul>`).join('') || '<p class="rx-none">이 조건에 맞는 문헌이 없습니다.</p>'}</div>
    <p class="rx-note">권호·면수가 빠진 자료는 내보낸 뒤 확인해 주세요.</p>
    <div class="rx-acts"><button type="button" data-rx="hwpx" class="rx-main"${n ? '' : ' disabled'}>한글 (.hwpx)</button><button type="button" data-rx="copy"${n ? '' : ' disabled'}>복사</button>
      <button type="button" data-rx="ris"${n ? '' : ' disabled'}>RIS</button><button type="button" data-rx="bib"${n ? '' : ' disabled'}>BibTeX</button><button type="button" data-rx="docx"${n ? '' : ' disabled'}>Word (.docx)</button></div>`
  : '<p class="rx-none">출처가 있는 메모가 없습니다.</p>'}
    <div class="rx-status" role="status" aria-live="polite"></div>`;
}
// say(text): what came of it, in the window's last line
async function exportRefs(what, { R, recs, cases, name, say }) {
  const groups = R.bibliography(recs, { cases });
  try {
    if (what === 'copy') { await navigator.clipboard.writeText(R.bibliographyText(recs, { cases })); say('복사했습니다.'); }
    else if (what === 'ris' || what === 'bib') {
      const used = groups.flatMap((g) => g.items.map((it) => it.rec)).filter(Boolean);
      await saveRefs(what, used.length ? used : recs, name + '.' + what);
      say((what === 'ris' ? 'RIS' : 'BibTeX') + ' 파일을 만들었습니다.');
    } else {
      const [D, K] = await Promise.all([import('./docmodel.js'), (what === 'docx' ? import('./docxkit.js') : import('./hwpxkit.js'))]);
      save(K[what](D.listDoc('참고문헌', groups)), name + '.' + what);
      say(what === 'docx' ? 'Word 파일을 만들었습니다.' : '한글 파일을 만들었습니다. 한글에서 열어 확인해 주세요.');
    }
  } catch (err) { say('만들지 못했습니다. 다시 시도해 주세요.'); }
}
export async function refsDialog(env, rows) {
  if ((env.live && !env.live()) || document.querySelector('.rx-dialog')) return true;
  const R = await import('./refs.js'), dialog = document.createElement('dialog');
  dialog.className = 'rx-dialog';
  dialog.setAttribute('aria-label', '참고문헌 내보내기');
  document.body.append(dialog);
  dialog.showModal();
  const close = () => { dialog.close(); dialog.remove(); };
  dialog.oncancel = (e) => { e.preventDefault(); close(); };
  dialog.onkeydown = (e) => e.stopPropagation();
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
  const draw = () => { dialog.innerHTML = refsSheet({ rows, issues, issue, cases, groups: R.bibliography(picked(), { cases }) }); };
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
    await exportRefs(what, { R, recs: picked(), cases, name: '참고문헌' + (issue ? '-' + issue.replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 40) : '') + '-' + env.store.localDay(), say: (x) => { status.textContent = x; } });
  };
  return true;
}

/* ---------- 메모 → 한글: the cards in sight (app-memo-view.js hwpxList) as an .hwpx, each source a footnote, as the card has it (a page
   known only in the PDF is said to be that). Every one is written in full: the passages are carried from here into another
   text, where 앞의 글(주 3) would point at the wrong note. → true once it is made */
export async function memoFile(env, groups, only) {
  const [D, K, R, M, Z] = await Promise.all([import('./docmodel.js'), import('./hwpxkit.js'), import('./refs.js'), import('./memos.js'), import('./zipkit.js')]);
  const source = (c) => R.footnote(c.cite || c.title, c.kind, c.kind === 'PDF' ? c.where : '');
  const item = (c) => ({ quote: c.quote, words: [c.body, c.apart].filter(Boolean).join('\n'), note: M.sourced(c) ? source(c) : '' });
  const doc = D.memoDoc(only || '메모', groups.map((g) => ({ name: g.name === only ? '' : g.name, items: g.cards.map(item) })));
  await hand(env, K.hwpx(doc), (only ? Z.safeName(only, 130) + '-' : '') + '메모.hwpx');
  return true;
}
// a phone or a tablet: its own window to send the file on or keep it. Shut there, no more is said; where the file is not taken
// (Android knows no .hwpx, and says so only when asked to send one) and with a mouse, a download
async function hand(env, blob, name) {
  const files = [new File([blob], name, { type: blob.type })];
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files })) {
    const sent = await navigator.share({ files }).then(() => true, (e) => e.name === 'AbortError');
    if (sent) return;
  }
  save(blob, name);
  env.toast('한글 파일을 만들었습니다');
}
