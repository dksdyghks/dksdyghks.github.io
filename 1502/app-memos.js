// 책장 (app.js's part): 근거 담기's door, and how a paper is cited in what is kept
import * as api from './api.js';
import * as store from './store.js';
import { naming, papers, fileById, $, ROOM, lockShown, liveFiles } from './app.js';
import { openFile } from './app-reading.js';
import { printedOf } from './app-marks.js';
import { citeLine, citeStem, citeFile } from './app-paper-info.js';
import { confirmBox, noteScroll, toast, stem, shownName } from './app-ui.js';
// LOG1502-BEGIN
function sendResearchDraft(passage,send,live) {
  if (!location.pathname.startsWith('/1502/') || !live()) return;
  if (!navigator.onLine || !window.BroadcastChannel) return toast('온라인에서 새 탭을 지원하는 브라우저로 열어 주세요.');
  const key = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2,'0')).join('');
  const channel = new BroadcastChannel('research-' + key);
  const stop = () => { clearTimeout(timer); channel.close(); send.disabled = false; };
  const timer = setTimeout(stop, 120000);
  channel.onmessage = ({data}) => {
    if (data === 'ready' && live()) channel.postMessage(passage);
    if (data === 'cancel' || data === 'received') stop();
  };
  const tab = window.open('about:blank','_blank');
  if (!tab) { stop(); return toast('팝업을 허용한 뒤 다시 시도해 주세요.'); }
  tab.opener = null;
  tab.location.replace('/log/#research-' + key);
  send.disabled = true;
}
// LOG1502-END

// Source capture is lazy. Keep PDF parsing, the search list and startup free
// from evidence reads. Only the requested citation and locator are retained.
async function showEvidence(source, box) {   // (box: the sheet or the article it is pressed in — the passage chosen there goes with it, as one chosen in a paper does)
  const sel=box && getSelection(), said=sel?.rangeCount && box.contains(sel.getRangeAt(0).commonAncestorContainer) ? String(sel).trim() : '';
  if (said) source={...source,memo:'“'+said+'”'};
  const live=()=>!lockShown && api.hasToken() && !!$('.app');
  if (!live()) return;
  // a passage's place is in its identity: [file, from page, to page, its first line's box, the memo it is]. One of the pages
  // alone was saved from a memo before: the first on those pages
  const partsOf=row=>{ try { const id=store.placeOf(row.identity); return Array.isArray(id) && id[0]===row.file ? id : null; } catch { return null; } };
  const memoOf=async(file,id)=>(await store.readingMemoRecords(ROOM)).find(d=>d.fileId===file)?.notes
    .find(n=>id[4] ? n.id===id[4] : !id[3] && n.p===id[1] && n.end===id[2]);
  // that older entry is this very memo: not kept a second time under its new name
  const held=source.memoId && (async row=>{
    const id=row.kind==='PDF' && row.file===source.file && partsOf(row);
    return !!id && id.length===3 && (await memoOf(row.file,id))?.id===source.memoId;
  });
  const openPDF=async row=>{
    if (!live() || !liveFiles().some(f=>f.id===row.file)) return toast('이 자료가 현재 책장에 없습니다.');
    let at={page:row.page};
    try {
      const id=partsOf(row), rect=id?.[3];
      if (Array.isArray(rect)) at={page:id[1],y:rect[1],memoRect:rect};
      else if (id) { const m=await memoOf(row.file,id); if (m) at={page:m.p,y:m.y,memoRect:m.rect}; }
    } catch { /* the page alone */ }
    if (!live()) return;
    noteScroll();
    openFile(row.file,at);
  };
  try {
    const {openEvidence}=await import('./evidence.js');
    await openEvidence({store,room:ROOM,live,toast,source,held,openPDF,confirm:confirmBox});
  } catch {
    toast('메모를 열지 못했습니다. 연결과 저장 공간을 확인해 주세요.');
  }
}

// A passage of a paper as 메모 keeps it under an issue: cited as its footnote would be, the page only where the printed one is known (the
// PDF's own number is no page to cite; the row shows it apart). The sentence and the memo are kept whole.
const pinned=(cite,p,end,off)=>off!=null && p+1+off>0 ? cite+', '+(p+1+off)+(end>p?'-'+(end+1+off):'')+'면' : cite;
function pdfSource(f,{p,end=p,rect,quote='',memo='',issue='',id=''},found) {
  const box=Array.isArray(rect) ? rect.map(x=>Math.round(x*1000)/1000) : null;
  return {kind:'PDF',title:shownName(f),cite:pinned(citeFile(f),p,end,printedOf(f.id,found)),
    file:f.id,page:p,identity:JSON.stringify([f.id,p,end,...(id?[box,id]:box?[box]:[])]),memoId:id,issue,
    memo:[quote&&'“'+quote+'”',memo].filter(Boolean).join('\n\n')};
}
// A PDF's citation kept in 메모 or 내 원고, read again by what the shelf knows now. One written the old way ('저자, 제목, 학술지
// · 학회 · 날짜, PDF 3쪽') takes the form of a citation, one written while only the main title was known takes the whole one (two
// titles would make two sources of one paper), and a page follows 인쇄 쪽수. Only a line this app wrote for that very paper is
// touched: its author, title and journal must be known, else it stays as it was kept.
function mendCite(r) {
  const f=r.kind==='PDF' && r.file && fileById(r.file), line=f && citeLine(f);
  if (!line) return r;
  const base=citeFile(f), head=naming.fileCite(citeStem(f),' '), name=stem(f.name), [au]=naming.filedBy(name);   // (author and title, without the line)
  const kept=[name,(au && au+'_')+papers.innerQuotes(f.title || '')];   // (as it was written before: by the file's name, in the record's spelling)
  if (au.length>39) kept.push(...[citeStem(f),...kept].map(s=>naming.filedBy(s)[1]));   // (a long author left out)
  const was=kept.map(s=>naming.fileCite(s,' ')).find(h=>h!==head && String(r.cite||'').startsWith(h+', '));
  if (was) r={...r,cite:head+r.cite.slice(was.length)};
  const issue=String(r.cite||'').replace(/(』 제\d+)권, /,'$1호, ');   // (of a journal since known to go by its issues)
  if (issue!==r.cite && issue.startsWith(base)) r={...r,cite:issue};
  if (!Number.isInteger(r.page)) return r;
  const cite=String(r.cite||'');
  let end=r.page;
  try { const id=store.placeOf(r.identity||r.from?.ref); if (id?.[0]===f.id && id[1]===r.page && id[2]>=r.page) end=id[2]; } catch { /* one page */ }
  const set=Number.isInteger(f.po), now=pinned(base,r.page,end,printedOf(f.id));
  const old=/^(.+), (PDF )?(\d+)(?:–\d+)?쪽$/.exec(cite);
  if (old) {
    if (![r.title,shownName(f)].some(t=>t && (old[1]+', ').startsWith(t.replace(/\s+/g,' ').trim()+', '))) return r;
    return {...r,cite:old[2] || set ? now : pinned(base,r.page,end,old[3]-r.page-1)};   // (a printed page written then is kept)
  }
  const paged=set && cite.startsWith(base+', ') && /^\d+(-\d+)?면$/.test(cite.slice(base.length+2));
  return cite===base || paged ? {...r,cite:now} : r;
}
store.mendEvidence(mendCite);

export { pdfSource, pinned, showEvidence };
// LOG1502-BEGIN
export { sendResearchDraft };
// LOG1502-END
