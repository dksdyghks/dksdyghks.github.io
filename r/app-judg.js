// 책장 (app.js's part): 판결문 of our own, by hand — files put in at 검색 › 판례 or where a judgment was not found, the PDF brought
// back, one taken out. judg.js reads the file, judg-store.js keeps the judgment. Loaded once the library is open (app.js)
import * as judg from './judg-store.js';
import { laws, naming, $, el, esc, noNet, offline, S } from './app.js';
import { courtSheet } from './app-bills.js';
import { dropRow } from './app-law-favs.js';
import { fileOfCase } from './app-paper-info.js';
import { openFile } from './app-reading.js';
import { saveFile } from './app-share.js';
import { closeSheet, confirmBox, hideToast, leaveSheet, sheet, toast } from './app-ui.js';
import { pickPdf, upload } from './app-upload.js';
import { openBytes, thumbnail } from './pdfkit.js';

const LONGER = 1.1;
const refOf = (row) => laws.courtRef({ court: row.court, date: laws.courtDate(row.day), no: row.no });
const asker = (n) => { while (n && !n._again) n = n.parentElement; return n; };   // the card, note or window that asked for a judgment

// one file: { ref, name } put in, { ref, name, there } a judgment that can be read here already, or { why } refused
async function takeIn(file) {
  const { judgmentFile } = await import('./judg.js');
  const got = await judgmentFile(new Uint8Array(await file.arrayBuffer()), file.name);
  if (got.why) return got;
  const { row, d } = got, ref = refOf(row), name = `${row.court} ${row.no} ${row.kind}`;
  const had = await laws.courtCase(ref).catch((e) => { if (offline(e)) throw e; });
  // (of ours a PDF takes the place of a text without one, or of one that had not all of it)
  const better = had?.own && /\.pdf$/i.test(file.name) && (!had.pdf || d.reason.length > had.reason.length * LONGER);
  if (had && !better && (had.own || had.reason)) return { ref, name, there: true };
  await judg.put({ ...got, file });
  return { ref, name };
}
// what a file can do nothing about: the rest of them need not be tried
const stopOf = (e) => (offline(e) ? (noNet() ? '인터넷이 끊겨' : '서버에 닿지 않아') : e?.code === 'full' ? '자리가 없어' : '');

let files = [], told = [], busy = false;   // (those let go meanwhile wait for their turn)
export async function putIn(more) {
  files.push(...more);
  if (busy) return;
  busy = true; told = [];
  const hold = (e) => { e.preventDefault(); e.returnValue = ''; };
  window.addEventListener('beforeunload', hold);
  let stop = '';
  while (told.length < files.length && !stop) {
    const file = files[told.length];
    toast(files.length > 1 ? `판결문 넣는 중 · ${told.length + 1} / ${files.length}` : '판결문 넣는 중', 600e3);
    const r = await takeIn(file).catch((e) => ({ stop: stopOf(e), why: e?.code === 'too_large' ? '파일이 너무 큽니다' : '넣지 못했습니다' }));
    if (r.stop) stop = r.stop; else told.push({ file, ...r });
  }
  window.removeEventListener('beforeunload', hold);
  const left = files.length - told.length;
  files = []; busy = false;
  tell(told, left && `${stop} ${left > 1 || told.length ? left + '건은 ' : ''}넣지 못했습니다`);
}
// at the end one sentence, and by name only what was refused (rest: those not tried)
function tell(all, rest) {
  const put = all.filter((r) => r.ref && !r.there), there = all.filter((r) => r.there), bad = all.filter((r) => r.why);
  if (put.length) askAgain();
  const shelve = () => { closeSheet(); upload(bad.map((r) => r.file), '', null, { tell: true }); };
  if (all.length === 1 && !rest) {
    const [r] = all;
    if (r.why) toast(`${naming.brief(r.file.name)} · ${r.why}`, 10e3, { label: '책장에 올리기', fn: shelve });
    else toast(`${r.name}${r.there ? '은 이미 있습니다' : '을 넣었습니다'}`, 8000, { label: '보기', fn: () => courtSheet(r.ref) });
    return;
  }
  const said = [put.length && `판결 ${put.length}건을 넣었습니다`, there.length && `이미 있음 ${there.length}건`, bad.length && `넣지 못함 ${bad.length}건`, rest].filter(Boolean).join(' · ');
  const names = () => {
    const box = sheet(`<h2>판결문 넣기</h2><p class="sheet-p">${esc(said)}</p><div class="list law-list">${bad.map((r) => `<div class="lrow"><b>${esc(r.file.name)}</b><span>${esc(r.why)}</span></div>`).join('')}</div><div class="row-btns"><button type="button" class="btn ghost to-shelf">책장에 올리기</button></div>`);
    $('.to-shelf', box).onclick = shelve;
  };
  if (!bad.length) toast(said, 8000);
  else if (S.readerId || $('.sheet-wrap')) toast(said, 15e3, { label: '보기', fn: names });   // (something is being read: not laid over it)
  else { hideToast(); names(); }
}
// every place on the screen that has not found its judgment looks again
const askAgain = () => { for (const n of new Set([...document.querySelectorAll('[data-judg-in]')].map(asker))) n?._again(); };
async function bring(btn, id, use) {
  if (btn.disabled) return;
  const word = btn.textContent;
  btn.disabled = true; btn.textContent = '받는 중…';
  let then = '';
  try { then = await use(await judg.pdf(id), word); }
  catch (e) { toast(offline(e) ? (noNet() ? '인터넷에 연결되면 받을 수 있습니다' : '서버에 닿지 않습니다 · 잠시 뒤 다시 해 주세요') : 'PDF를 받지 못했습니다'); }
  btn.disabled = false; btn.textContent = then || word;
}
// the pages a judgment has as pictures alone ('[그림: 원본 PDF 3~7쪽]'), out of its PDF, under the line that names them
async function pages(btn) {
  const had = btn.nextElementSibling;
  if (had) { had.hidden = !had.hidden; return; }
  await bring(btn, btn.dataset.judgPages, async (file, word) => {
    const doc = await openBytes(await file.arrayBuffer()), [from, to = from] = word.match(/\d+/g).map(Number), box = el('span', 'judg-pages');
    for (let n = from; n <= to; n++) box.append(Object.assign(new Image(), { alt: `${n}쪽`, src: URL.createObjectURL(await thumbnail(doc, 1400, n - 1)), onload() { URL.revokeObjectURL(this.src); } }));
    doc.destroy();
    btn.after(box);
  });
}
// put on the shelf as a file is let go on it; one that is there already, opened
async function toShelf(btn) {
  const x = await judg.rowOf(btn.dataset.judgShelf), f = x && fileOfCase({ no: x.no, court: x.court, date: laws.courtDate(x.day) });
  if (f) { leaveSheet(); openFile(f.id); return; }
  await bring(btn, btn.dataset.judgShelf, (file) => new Promise((ok) => upload([file], '', null, { tell: true, done: (there) => ok(there && '책장에서 열기') })));
}
async function takeOut(id) {
  const x = await judg.rowOf(id);
  if (!x || !await confirmBox('판결문 삭제', `‘${x.court} ${x.no}’ 판결문을 삭제합니다. 내 연구실 모두에서 없어지고 되돌릴 수 없습니다.`, '삭제', true)) return;
  try { await judg.remove(id); } catch (e) { toast(offline(e) ? '인터넷에 연결되면 삭제할 수 있습니다' : '삭제하지 못했습니다'); return; }
  closeSheet();
  for (const n of document.querySelectorAll('[data-court-open]')) { const at = asker(n); if (at) at._again(); else if (n.dataset.courtOpen === refOf(x)) dropRow(n); }
  toast('삭제했습니다');
}
let on = false;
export function start() {
  judg.start();
  if (on) return;
  on = true;
  document.addEventListener('click', (e) => {
    const b = e.target.closest?.('[data-judg-in], [data-judg-pdf], [data-judg-shelf], [data-judg-pages], [data-judg-del]');
    if (!b) return;
    if (b.dataset.judgPdf) bring(b, b.dataset.judgPdf, (file) => { saveFile(file); });
    else if (b.dataset.judgShelf) toShelf(b);
    else if (b.dataset.judgPages) pages(b);
    else if (b.dataset.judgDel) takeOut(b.dataset.judgDel);
    else pickPdf(null, true).then((fs) => { if (fs) putIn(fs); });
  });
}
