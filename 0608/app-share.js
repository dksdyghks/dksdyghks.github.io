// 책장 (app.js's part): 공유하기 and 인쇄
import { pdfkit, $, esc, el, noNet, offline } from './app.js';
import { getBytes } from './app-reading.js';
import { loadMarks } from './app-marks.js';
import { isIOS } from './app-settings.js';
import { isDoc, toast, hideToast, sheet, closeSheet, MI, stem, shownName } from './app-ui.js';
/* ---------- 공유하기: the PDF with this paper's marks written in, or the original — sent (메일·메시지·AirDrop: the device's
   own share sheet), saved as a file, or printed. The PDF is made as soon as the sheet opens, so a tap on 보내기 reaches the
   share sheet at once (a browser lets a page share only straight after a tap). ---------- */
async function makePdf(f, withMarks) {
  const blob = await getBytes(f);
  let out = new Uint8Array(await blob.arrayBuffer()), note = '';
  if (withMarks) {
    const list = (await loadMarks(f.id)).filter((m) => !m.del);
    if (list.length) {
      const { buildAnnotatedPdf } = await import('./annot.js');   // (not come: 'PDF를 만들지 못했습니다' — that is no locked file)
      try { out = await buildAnnotatedPdf(out, list); }
      catch (e) {
        // a locked file cannot take annotations: draw its pages with the marks into a new PDF instead
        try { out = await pdfkit.flattenWithMarks(out, list); note = '잠긴 PDF라 쪽을 그림으로 바꿔 표시와 함께 만들었습니다'; }
        catch (e2) { note = '표시를 넣지 못해 원본으로 드립니다'; }
      }
    }
  }
  const base = stem(f.name.endsWith('.pdf') ? f.name : f.name + '.pdf');
  return { file: new File([out], base + (withMarks && !note.startsWith('표시를 넣지') ? ' (표시)' : '') + '.pdf', { type: 'application/pdf' }), note };
}
const canShare = (file) => { try { return !!navigator.canShare?.({ files: [file] }); } catch (e) { return false; } };
// every file the app hands over: a download, → true. On an iPhone or iPad its share sheet (a download may leave the app on the
// file's own page); what was done there is not told, so nothing is said of it
function saveFile(blob, name = blob.name) {
  const file = new File([blob], name, { type: blob.type });
  if (isIOS() && canShare(file)) {
    // (made too long after the tap: the file is kept for one more)
    const send = () => navigator.share({ files: [file] }).catch((e) => { if (e.name === 'NotAllowedError') toast('파일이 준비됐습니다', 30000, { label: '보내기', fn: send }); });
    send(); return false;
  }
  const url = URL.createObjectURL(file), a = el('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return true;
}
async function shareSheet(f, print) {   // (print: 인쇄 pressed at once, Ctrl+P)
  if (isDoc(f)) {   // a 한글 file: as it is
    try { if (saveFile(new Blob([await getBytes(f)], { type: 'application/octet-stream' }), f.name)) toast('내보냈습니다'); }
    catch (e) { toast(offline(e) ? '이 파일은 아직 이 기기에 없습니다. 인터넷에 연결되면 할 수 있습니다.' : '파일을 만들지 못했습니다'); }
    return;
  }
  const marks = (await loadMarks(f.id).catch(() => [])).filter((m) => !m.del).length;
  const send = canShare(new File([new Uint8Array(4)], 'x.pdf', { type: 'application/pdf' })), touch = matchMedia('(pointer: coarse)').matches;
  // 저장하기 and 인쇄 through the share sheet only on an iPhone or iPad, whose share sheet has 파일에 저장 and 프린트; an Android one
  // offers apps, not a printer (and its browser cannot show a PDF), so there the pages are printed from this page (printPages)
  const ios = send && isIOS();
  let want = marks ? 'marks' : 'orig';
  const made = {};   // the PDFs made so far: { marks: Promise, orig: Promise }
  const prep = (v) => (made[v] ||= makePdf(f, v === 'marks'));
  const box = sheet(`<h2>공유하기</h2><p class="sh-t">${esc(shownName(f))}</p>
    ${marks ? `<div class="pp-sort sh-seg" role="group" aria-label="보낼 파일"><button type="button" data-v="marks">표시 넣은 PDF</button><button type="button" data-v="orig">원본</button></div>` : ''}
    <div class="sh-acts">
      ${send ? `<button type="button" class="sh-a" data-a="send"><i class="mi">${MI.send}</i><span><b>보내기</b></span></button>` : ''}
      <button type="button" class="sh-a" data-a="save"><i class="mi">${MI.orig}</i><span><b>저장하기</b></span></button>
      <button type="button" class="sh-a" data-a="print"><i class="mi">${MI.print}</i><span><b>인쇄</b></span></button>
    </div>`);
  const paint = () => box.querySelectorAll('.sh-seg [data-v]').forEach((b) => b.classList.toggle('on', b.dataset.v === want));
  paint();
  prep(want).catch(() => {});
  const seg = box.querySelector('.sh-seg');
  if (seg) seg.onclick = (e) => { const b = e.target.closest('[data-v]'); if (!b) return; want = b.dataset.v; paint(); prep(want).catch(() => {}); };
  box.querySelector('.sh-acts').onclick = async (e) => {
    const b = e.target.closest('[data-a]'); if (!b || box.dataset.busy) return;
    const act = b.dataset.a, v = want;
    // printing on a computer opens the PDF in a window: it is opened during the tap, so it is not blocked
    const win = act === 'print' && !touch ? window.open('', '_blank') : null;
    let got;
    try {
      const p = prep(v);
      got = await Promise.race([p, new Promise((r) => setTimeout(r, 40))]);
      if (!got) { box.dataset.busy = '1'; b.classList.add('busy'); got = await p; }
    } catch (err) {
      if (win) win.close();
      delete made[v];
      toast(offline(err) ? (noNet() ? '이 파일은 아직 이 기기에 없습니다. 인터넷에 연결되면 할 수 있습니다.' : '이 파일은 아직 이 기기에 없고, 서버에 닿지 않습니다 · 잠시 뒤 다시 해 주세요') : 'PDF를 만들지 못했습니다');
      return;
    } finally { delete box.dataset.busy; b.classList.remove('busy'); }
    const { file, note } = got;
    if (act === 'send' || (ios && (act === 'save' || touch))) {
      // (an iPhone or iPad would keep a title as a second file beside the PDF)
      try { await navigator.share({ files: [file], ...(ios ? {} : { title: shownName(f) }) }); closeSheet(); if (note) toast(note, 5000); }
      catch (err) { if (err && err.name === 'NotAllowedError') toast('PDF가 준비됐습니다. 한 번 더 눌러 주세요'); }
      return;
    }
    if (act === 'save') { saveFile(file); closeSheet(); toast(note || '저장했습니다', note ? 5000 : 2600); return; }
    if (touch) { closeSheet(); printPages(file, note); return; }   // print, on a phone or tablet (Android): from this page
    const url = URL.createObjectURL(file);   // print, on a computer: the PDF in its own window, with the browser's 인쇄
    if (win) win.location = url; else window.open(url, '_blank');
    closeSheet(); if (note) toast(note, 5000);
  };
  if (print) box.querySelector('[data-a="print"]').click();
}

// 인쇄 on a phone or tablet whose share sheet has no printer (Android): each page is drawn as a picture (marks included: they
// are printable annotations) into a part of this page that only shows in print, and the browser's own 인쇄 opens on it (a
// printer, or 'PDF로 저장'). The pictures stay until the next 인쇄 or a few minutes after the print screen closes: a phone's
// browser may lay the pages out for the printer after print() has already returned
let printJob = null;
function dropPrint() {
  const box = $('.print-pages'); if (box) { box.querySelectorAll('img').forEach((i) => URL.revokeObjectURL(i.src)); box.remove(); }
  const st = $('style[data-print-pages]'); if (st) st.remove();
  document.documentElement.classList.remove('printing');
}
async function printPages(file, note) {
  if (printJob) { toast('인쇄할 쪽을 준비하고 있습니다'); return; }
  printJob = { at: Date.now() }; clearTimeout(printPages.t); dropPrint();
  const box = el('div', 'print-pages'); box.setAttribute('aria-hidden', 'true');
  let doc = null;
  try {
    toast('인쇄할 쪽을 준비하는 중…', 30000);
    const pdfjs = await pdfkit.lib();
    doc = await pdfkit.openBytes(new Uint8Array(await file.arrayBuffer()));
    const N = doc.numPages, dpi = N > 80 ? 120 : N > 30 ? 150 : 200;   // (sharp text, without a long book filling the phone's memory)
    for (let n = 1; n <= N; n++) {
      if (N > 2) toast(`인쇄할 쪽을 준비하는 중… ${n}/${N}`, 30000);
      const pg = await doc.getPage(n), vp = pg.getViewport({ scale: dpi / 72 });
      const c = document.createElement('canvas'); c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
      const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
      await pg.render({ canvasContext: ctx, viewport: vp, intent: 'print', annotationMode: pdfjs.AnnotationMode.ENABLE }).promise;
      const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.9));
      c.width = c.height = 0; pg.cleanup();
      if (!blob) throw new Error('no picture');
      const img = el('img'); img.alt = ''; img.src = URL.createObjectURL(blob); box.appendChild(img);
    }
  } catch (e) {
    box.querySelectorAll('img').forEach((i) => URL.revokeObjectURL(i.src));
    printJob = null; toast(e && e.name === 'PasswordException' ? '암호가 걸린 PDF는 여기서 인쇄할 수 없습니다 · 저장하기로 받아 인쇄해 주세요' : '인쇄할 쪽을 만들지 못했습니다 · 저장하기로 받아 인쇄해 주세요', 5000);
    return;
  } finally { if (doc) doc.destroy().catch(() => {}); }
  document.head.appendChild(el('style', null, '@page { margin: 0; }')).dataset.printPages = '';
  document.body.appendChild(box); document.documentElement.classList.add('printing');
  await Promise.all([...box.querySelectorAll('img')].map((i) => i.decode().catch(() => {})));
  hideToast(); printJob = null;
  addEventListener('afterprint', () => { clearTimeout(printPages.t); printPages.t = setTimeout(dropPrint, 300000); }, { once: true });
  window.print();
  if (note) toast(note, 5000);
}

export { saveFile, shareSheet };
