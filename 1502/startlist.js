/* 시작하기 — the first-use list at the head of the shelf. Each line is read from what is really on this device (the shelf's
   files, the marks kept, 근거함, 내 원고), never from a counter of taps; when all are done, or the reader puts it away, it is
   gone. The steps follow the work in order: 올리기 → 표시하기 → 근거 담기 → 원고에 각주 → 참고문헌 내보내기. */
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const HIDE_KEY = (room) => 'lab-start-hidden:' + room;
export const DID_KEY = (room) => 'lab-did-export:' + room;

/* facts: { files, marked, evidence, notes, exported } — counts and one flag */
export function steps(f = {}) {
  const n = (v) => (Number.isFinite(v) && v > 0 ? v : 0);
  return [
    { id: 'upload', label: 'PDF 올리기', done: n(f.files) > 0, said: n(f.files) ? `${n(f.files)}편` : '', help: '논문·판결문 PDF를 책장에 올립니다.', act: 'upload', go: '올리기' },
    { id: 'mark', label: '읽으며 표시하기', done: n(f.marked) > 0, said: n(f.marked) ? `${n(f.marked)}편에 표시` : '', help: '문헌을 열어 문장을 길게 눌러 형광펜·밑줄·메모를 남깁니다.', act: n(f.files) ? 'open' : '', go: '문헌 열기' },
    { id: 'evidence', label: '근거 담기', done: n(f.evidence) > 0, said: n(f.evidence) ? `${n(f.evidence)}건` : '', help: '판결·법령·논문 화면의 ‘근거 담기’로 쟁점별로 모읍니다.', act: 'evidence', go: '근거함' },
    { id: 'note', label: '원고에 각주 넣기', done: n(f.notes) > 0, said: n(f.notes) ? `각주 ${n(f.notes)}개` : '', help: '문헌을 연 화면의 ‘원고’에서 글을 쓰고 각주를 넣습니다.', act: n(f.files) ? 'open' : '', go: '문헌 열기' },
    { id: 'export', label: '참고문헌 내보내기', done: !!f.exported, said: '', help: '근거함이나 원고에서 한글·Word·RIS·BibTeX 파일로 내보냅니다.', act: n(f.evidence) ? 'refs' : '', go: '내보내기' },
  ];
}
export const progress = (list) => ({ done: list.filter((s) => s.done).length, total: list.length, next: (list.find((s) => !s.done) || {}).id || '' });

export function html(list) {
  const p = progress(list);
  if (p.done === p.total) return '';
  return `<section class="st" aria-label="시작하기"><div class="st-head"><h2>시작하기</h2><span class="st-count">${p.done} / ${p.total}</span>
      <button type="button" class="st-hide" data-st="hide">접어 두기</button></div>
    <div class="st-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${p.total}" aria-valuenow="${p.done}" aria-label="시작하기 진행"><i style="width:${Math.round(p.done / p.total * 100)}%"></i></div>
    <ol class="st-list">${list.map((s) => `<li class="${s.done ? 'done' : s.id === p.next ? 'next' : ''}"><span class="st-mark" aria-hidden="true">${s.done ? '✓' : ''}</span>
      <div class="st-what"><b>${esc(s.label)}</b><span>${esc(s.done ? (s.said || '했습니다') : s.help)}</span></div>
      ${!s.done && s.act ? `<button type="button" class="st-go" data-st="${esc(s.act)}">${esc(s.go)}</button>` : ''}</li>`).join('')}</ol></section>`;
}

/* read the facts. Every read has its own failure: a store that does not answer counts as nothing known, and the list is then
   not shown at all rather than shown wrong. */
export async function facts(env) {
  const { store, room } = env;
  const files = env.files ? env.files() : [];
  const live = new Set(files.map((f) => f.id));
  let evidence = 0, notes = 0;
  const seen = new Set();
  for (const [id, r] of await store.entries('marks')) if (live.has(id) && r && Array.isArray(r.marks) && r.marks.some((m) => m && !m.del)) seen.add(id);
  for (const m of await store.readingMemoRecords(room)) if (live.has(m.fileId)) seen.add(m.fileId);
  const marked = seen.size;
  evidence = (await store.evidenceRows(room, true)).length;
  // (keys first: kv also holds texts of decisions and 근거함, which are not read for this; and the draft model — with the
  // citation rules it carries — is loaded only when this device keeps a draft at all)
  const drafts = (await store.keys('kv')).filter((k) => typeof k === 'string' && k.startsWith('side-draft:'));
  if (drafts.length) {
    const { prefix, check, count } = await import('./draftmodel.js?v=617055b587');
    const p = prefix(room);
    for (const k of drafts) if (k.startsWith(p)) { const d = check(await store.get('kv', k)); if (d) notes += count(d).notes; }
  }
  let exported = false;
  try { exported = localStorage.getItem(DID_KEY(room)) === '1'; } catch (e) { /* private mode */ }
  return { files: files.length, marked, evidence, notes, exported };
}
