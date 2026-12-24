// 책장 (app.js's part): 연구 메모's screen and the 근거함's door
import * as api from './api.js';
import * as store from './store.js';
import { imeWhole, IME_PAUSE } from './naming.js';
import { shared, naming, papers, fileById, $, esc, el, S, I, ROOM, lockShown, liveFiles, notebookTimer, notebookBusy, notebookState, notebookInfo, notebookLabel, notifyNotebook, checkNotebook, queueNotebook, toggleNotebook, syncNotebook, syncEvidenceNow } from './app.js';
import { setAttr, labnext } from './app-draw.js';
import { copyText } from './app-tables.js';
import { openFile } from './app-reading.js';
import { printedOf, printedOffsets } from './app-marks.js';
import { saveFile } from './app-share.js';
import { refuted, locked, infoOf, paperLineText, citeLine, citeStem, citeFile, citeName } from './app-paper-info.js';
import { isDoc, noteScroll, toast, sheet, confirmBox, size, stem, shownName } from './app-ui.js';
const memoUi={query:'',topic:'',sort:'recent',limit:40};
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
async function showEvidence(source=null) {
  const live=()=>!lockShown && api.hasToken() && !!$('.app');
  if (!live()) return;
  // a passage's place is in its identity: [file, from page, to page, its first line's box, the memo it is]. One of the pages
  // alone was saved from a memo before: the first on those pages
  const partsOf=row=>{ try { const id=JSON.parse(row.identity||'null'); return Array.isArray(id) && id[0]===row.file ? id : null; } catch { return null; } };
  const memoOf=async(file,id)=>(await store.readingMemoRecords(ROOM)).find(d=>d.fileId===file)?.notes
    .find(n=>id[4] ? n.id===id[4] : !id[3] && n.p===id[1] && n.end===id[2]);
  // that older entry is this very memo: not kept a second time under its new name
  const held=source?.memoId && (async row=>{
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
  // 원고: the writing pane, beside the paper read last (without a connection, of those kept here)
  const read=f=>!isDoc(f) && (navigator.onLine||S.cached.has(f.id)) && S.state.files[f.id]?.at || 0;
  const paper=!source && liveFiles().filter(read).sort((a,b)=>read(b)-read(a))[0];
  const openDraft=paper && (()=>{ noteScroll(); labnext('draft',paper.id); });   // LABNEXT-HOOK (원고)
  try {
    const {openEvidence}=await import('./evidence.js');
    await openEvidence({store,room:ROOM,live,toast,source,held,openPDF,openDraft,sync:syncEvidenceNow});
  } catch {
    toast('근거함을 열지 못했습니다. 연결과 저장 공간을 확인해 주세요.');
  }
}

// A passage of a paper as 근거함 takes it: cited as its footnote would be, the page only where the printed one is known (the
// PDF's own number is no page to cite; the row shows it apart). The sentence and the memo go to 개인 메모, the sentence cut
// first where both are too long for it.
const pinned=(cite,p,end,off)=>off!=null && p+1+off>0 ? cite+', '+(p+1+off)+(end>p?'-'+(end+1+off):'')+'면' : cite;
function pdfSource(f,{p,end=p,rect,quote='',memo='',issue='',id=''},found) {
  const room=2000-memo.length-(memo?4:2), q=quote.length>room ? quote.slice(0,Math.max(0,room-1))+'…' : quote;
  const box=Array.isArray(rect) ? rect.map(x=>Math.round(x*1000)/1000) : null;
  return {kind:'PDF',title:shownName(f),cite:pinned(citeFile(f),p,end,printedOf(f.id,found)),
    file:f.id,page:p,identity:JSON.stringify([f.id,p,end,...(id?[box,id]:box?[box]:[])]),memoId:id,issue,
    memo:[q.length>1&&'“'+q+'”',memo].filter(Boolean).join('\n\n').slice(0,2000)};
}
// A PDF's citation kept in 근거함 or 내 원고, read again by what the shelf knows now. One written the old way ('저자, 제목, 학술지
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
  try { const id=JSON.parse(r.identity||r.from?.ref||'null'); if (id?.[0]===f.id && id[1]===r.page && id[2]>=r.page) end=id[2]; } catch { /* one page */ }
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

function memoRows(docs) {
  const files=new Map(liveFiles().map(f=>[f.id,f]));
  return docs.flatMap(({fileId,notes})=>{
    const file=files.get(fileId);
    const name=file && shownName(file);
    return notes.map(note=>({
      fileId,file,note,available:!!file,
      title:name || note.fileTitle || '제목을 확인할 수 없는 논문'
    }));
  });
}
// the page as the reader names and cites it (citationPage): printed (201쪽) once the paper's numbering is known — the saved
// place's, else the page texts' — for a citation must give the printed page; PDF-relative (PDF 1쪽) only while it is not
function memoPage({note:m,fileId},found) {
  const off=printedOf(fileId,found?.get(fileId)), printed=off!=null&&m.p+1+off>0, n=p=>p+1+(printed?off:0);
  return (printed?'':'PDF ')+n(m.p)+(m.end!==m.p?'–'+n(m.end):'')+'쪽';
}
function memoSource({file,fileId}) {
  const info=file && infoOf(file);
  return info && (locked(file)||!refuted(fileId,info)) ? paperLineText(file) : '';
}
function renderMemoView(c) {
  const existing=c.querySelector(':scope > .mn-view');
  if(existing){if((shared.memoSnapshotDirty||existing._index!==S.index)&&existing._reload)existing._reload();return;}
  const root=el('section','mn-view');
  c.replaceChildren(root);c._html=null;c._first=undefined;setAttr(c,'aria-busy',null);
  root.innerHTML=`<div class="mn-head"><p class="mn-help"><span class="mn-status" role="status">${esc(notebookInfo())}</span> <button type="button" class="link" data-mn="sync" hidden></button> <button type="button" class="link" data-mn="retry-sync" hidden>지금 다시 시도</button></p>
    <div class="mn-transfer"><button class="btn" data-mn="refresh" title="메모 새로 읽기">새로고침</button><button class="btn" data-mn="backup" title="메모와 선택한 원문이 암호화 없이 담깁니다">백업</button><button class="btn" data-mn="restore">가져오기</button></div></div>
    <label class="mn-search">${I.search}<input type="search" aria-label="연구 메모 검색" placeholder="논문 제목·메모·원문·주제 검색" autocomplete="off"></label>
    <div class="mn-filters"><label>연구 주제<select data-mfilt="topic"><option value="">전체</option></select></label><label>정렬<select data-mfilt="sort"><option value="recent">최근 수정</option><option value="paper">논문·쪽 순</option></select></label></div>
    <div class="mn-resultbar" hidden><span class="mn-count" aria-live="polite"></span><button class="btn ghost" data-mn="export" disabled>검색 결과 복사</button></div>
    <div class="mn-results"><p class="none">메모를 불러오는 중…</p></div><button class="btn mn-more" data-mn="more" hidden>더 보기</button>
    <input type="file" accept=".json,application/json" data-mn-file hidden>`;
  const q=$('.mn-search input',root), topic=$('[data-mfilt=topic]',root), sort=$('[data-mfilt=sort]',root), result=$('.mn-results',root), count=$('.mn-count',root), more=$('.mn-more',root);
  q.value=memoUi.query;sort.value=memoUi.sort;
  let search, rows=[], filtered=[], gen=0, loading=false, loaded=false, ime=false, timer, offs=new Map();
  const live=()=>root.isConnected&&S.view.kind==='memos';
  const reduce=()=>{
    if(!live()||!loaded)return;
    filtered=search(memoUi);
    count.parentElement.hidden=!rows.length;
    count.textContent=filtered.length+'개 메모 · '+new Set(filtered.map(r=>r.fileId)).size+'편';
    $('[data-mn=export]',root).disabled=!filtered.length;
    renderPage(0);
  };
  const renderPage=start=>{
    more.hidden=filtered.length<=memoUi.limit;
    if (!more.hidden) more.textContent='더 보기 ('+Math.min(40,filtered.length-memoUi.limit)+'개)';
    const html=filtered.length?filtered.slice(start,memoUi.limit).map((r,offset)=>{
      const i=start+offset;
      const m=r.note, page=memoPage(r,offs), tags=store.memoTopics(m.topics||[]);
      return `<article class="mn-card"><div class="mn-cardtop"><span class="mn-page">${page}</span>${m.conflict?'<span class="mn-conflict">충돌 사본</span>':''}</div>
        <button type="button" class="mn-title" data-mn-open="${i}" ${r.available?'':'disabled'}>${esc(r.title)}${r.available?' <span aria-hidden="true">›</span>':''}</button>
        ${!r.available?'<span class="mn-unavailable">책장에 없는 논문 · 메모는 보존됩니다</span>':''}
        <div class="mn-body">${esc(m.body)}</div>
        ${m.quote?`<div class="mn-quote${r.available?'':' whole'}"><blockquote>${esc(m.quote)}</blockquote></div>`:''}
        ${tags.length?`<div class="mn-tags">${tags.map(x=>`<button type="button" data-mn-topic="${esc(x)}">${esc(x)}</button>`).join('')}</div>`:''}
        <div class="mn-actions"><button data-mn-save="${i}">근거 담기</button><button data-mn-copy="${i}">복사</button><button data-mn-edit="${i}" ${r.available?'':'disabled'}>원문·메모 보기</button></div></article>`;
    }).join(''):`<p class="none">${rows.length?'조건에 맞는 메모가 없습니다.':'메모가 없습니다.'}</p>`;
    if (start) result.insertAdjacentHTML('beforeend',html);
    else result.innerHTML=html;
  };
  const refresh=async()=>{
    if(loading){shared.memoSnapshotDirty=true;return;}
    loading=true;shared.memoSnapshotDirty=false;root._index=S.index;const n=++gen;
    if(!loaded)result.innerHTML='<p class="none">메모를 불러오는 중…</p>';
    try{
      const read=await store.readingMemoRecords(ROOM);
      if(!live()||n!==gen){shared.memoSnapshotDirty=true;return;}
      root._index=S.index;
      rows=memoRows(read);
      // (the printed numbering of papers not opened since it was found: from their page texts, as 내 표시 찾기 does)
      const found=await printedOffsets([...new Set(rows.map(r=>r.fileId))].filter(id=>!Number.isInteger(S.state.files[id]?.o))).catch(()=>new Map());
      if(!live()||n!==gen){shared.memoSnapshotDirty=true;return;}
      offs=found;
      search=store.memoSearch(rows);
      const tags=[...new Map(rows.flatMap(r=>store.memoTopics(r.note.topics||[])).map(x=>[x.toLocaleLowerCase('ko'),x])).values()].sort((a,b)=>a.localeCompare(b,'ko'));
      topic.innerHTML='<option value="">전체</option>'+tags.map(x=>`<option>${esc(x)}</option>`).join('');
      const selected=tags.find(x=>x.toLocaleLowerCase('ko')===memoUi.topic.toLocaleLowerCase('ko'))||'';
      memoUi.topic=topic.value=selected;
      loaded=true;reduce();
    }catch(e){if(live()){result.innerHTML='<p class="none">메모를 불러오지 못했습니다. 새로고침을 눌러 주세요.</p>';count.parentElement.hidden=more.hidden=true;loaded=false;filtered=[];}}
    finally{loading=false;if(shared.memoSnapshotDirty&&live())refresh();}
  };
  root._reload=refresh;checkNotebook();
  const ask=(ms=150)=>{clearTimeout(timer);timer=setTimeout(()=>{if(!live())return;memoUi.query=q.value;memoUi.limit=40;reduce();},ms);};
  q.addEventListener('compositionstart',()=>{ime=true;clearTimeout(timer);});q.addEventListener('compositionend',()=>{ime=false;ask();});
  q.addEventListener('input',e=>{if(!e.isComposing)ask();else if(imeWhole(q.value))ask(IME_PAUSE);else clearTimeout(timer);});q.addEventListener('keydown',e=>{if(e.key==='Escape'&&!e.isComposing){q.value='';ask();}});
  root.addEventListener('change',e=>{const k=e.target.dataset.mfilt;if(k){memoUi[k]=e.target.value;memoUi.limit=40;reduce();}});
  const memoPrint=r=>{
    const m=r.note,p=memoPage(r,offs),src=memoSource(r);
    return [r.file?citeName(r.file):r.title,p,...(src?[src]:[]),...(m.topics?.length?['주제: '+m.topics.join(', ')]:[]),'내 메모: '+m.body,...(m.quote?['원문: '+m.quote]:[])].join('\n');
  };
  const choose=async(r,show)=>{
    if(!r?.available)return;
    if(!liveFiles().some(f=>f.id===r.fileId)){toast('해당 논문이 현재 책장에 없습니다');return;}
    noteScroll();
    const m=r.note,rd=await openFile(r.fileId,{page:m.p,y:m.y,memoRect:m.rect});
    if(rd&&!rd.dead&&S.reader===rd&&show){rd.tab='memos';rd.setPanel(true);}
  };
  const inp=$('[data-mn-file]',root);
  root.onclick=async e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.dataset.mnTopic!==undefined){const t=Array.from(topic.options).find(o=>o.value.toLocaleLowerCase('ko')===b.dataset.mnTopic.toLocaleLowerCase('ko'));if(t){memoUi.topic=topic.value=t.value;memoUi.limit=40;reduce();}return;}
    if(b.dataset.mnOpen!==undefined){choose(filtered[Number(b.dataset.mnOpen)],false);return;}
    if(b.dataset.mnEdit!==undefined){choose(filtered[Number(b.dataset.mnEdit)],true);return;}
    if (b.dataset.mnSave!==undefined) {
      const row=filtered[Number(b.dataset.mnSave)];
      if (!row) return;
      const {file,note}=row, at={p:note.p,end:note.end,rect:note.rect,quote:note.quote,memo:note.body,issue:note.topics?.[0] || '',id:note.id};
      // (a paper no longer on the shelf: known by its title alone)
      return showEvidence(pdfSource(file || {id:row.fileId,name:row.title},at,offs.get(row.fileId)));
    }
    if(b.dataset.mnCopy!==undefined){const r=filtered[Number(b.dataset.mnCopy)];if(r)copyText(memoPrint(r));return;}
    const op=b.dataset.mn;
    if(op==='more'){
      const start=memoUi.limit;
      memoUi.limit+=40;
      renderPage(start);
      const card=result.children[start];
      card?.querySelector('button:not(:disabled)')?.focus({preventScroll:true});
      card?.scrollIntoView({block:'nearest'});
      return;
    }
    if(op==='retry-sync'){
      if(!notebookState?.enabled || notebookBusy)return;
      clearTimeout(notebookTimer);
      if(navigator.onLine===false){shared.notebookStatus='이 기기에 저장 · 연결되면 동기화';notebookLabel();return;}
      syncNotebook();return;
    }
    if(op==='sync'){toggleNotebook();return;}
    if(op==='refresh'){refresh();checkNotebook();queueNotebook(1);}
    if(op==='export' && !ime && q.value!==memoUi.query){
      clearTimeout(timer);memoUi.query=q.value;memoUi.limit=40;reduce();
    }
    if(op==='export'&&!ime&&filtered.length)copyText(filtered.map(memoPrint).join('\n\n────────\n\n'),'연구 메모 '+filtered.length+'개');
    if(op==='restore')inp.click();
    if(op==='backup'){
      try {
        const snapshot=await store.readingMemoRecords(ROOM); if(!live())return;
        const titleMap=new Map(S.index.files.map(f=>[f.id,stem(f.name)]));
        const data={format:'0128-reading-memos',version:1,room:ROOM,created:new Date().toISOString(),
          documents:snapshot.map(d=>({fileId:d.fileId,title:titleMap.get(d.fileId)||d.notes[0]?.fileTitle||'',notes:d.notes}))};
        // Round-trip validation before producing a file; never export other
        // room data or settings. Backup is plain JSON, kept by the user.
        const parts=store.memoBackupParts(data,ROOM);
        if(!parts.length){toast('백업할 메모가 없습니다');return;}
        const base=ROOM+'-연구메모-'+store.localDay();
        const download=i=>saveFile(new File([parts[i]],base+(parts.length>1?'-'+(i+1)+'of'+parts.length:'')+'.json',{type:'application/json'}));
        if(parts.length===1){download(0);return;}
        const list=sheet('<h2>연구 메모 백업</h2>'+
          parts.map((part,i)=>`<button class="btn" data-part="${i}">${i+1} / ${parts.length} 저장 · ${size(part.size)}</button>`).join(' '));
        list.addEventListener('click',e=>{const b=e.target.closest('[data-part]');if(b)download(Number(b.dataset.part));});
      }catch(e){toast('백업 파일을 만들지 못했습니다. 메모를 확인해 주세요',5500);}
    }
  };
  inp.onchange=async()=>{
    const file=inp.files?.[0];inp.value='';if(!file)return;
    try {
      if(file.size>store.MEMO_BACKUP_BYTES){toast('10MB 이하의 연구 메모 백업 파일을 선택해 주세요');return;}
      const data=JSON.parse(await file.text()),parsed=store.parseMemoBackup(data,ROOM);
      const n=parsed.reduce((a,d)=>a+d.notes.length,0);
      if(!n){toast('백업에 메모가 없습니다');return;}
      if(!live()||!await confirmBox('연구 메모 가져오기',n+'개 메모를 추가합니다. 기존 메모는 덮어쓰지 않습니다.','가져오기'))return;
      if(!live())return;
      const r=await store.importMemoBackup(data,ROOM);if(r.added)notifyNotebook();shared.memoSnapshotDirty=true;await refresh();
      toast(r.added+'개 추가 · '+r.skipped+'개 중복 제외'+(r.conflicts?' · '+r.conflicts+'개 충돌 사본 보존':''),5000);
    }catch(e){toast('같은 연구실의 유효한 메모 백업 JSON 파일을 선택해 주세요',5500);}
  };
  refresh();
  queueNotebook(1);   // (this device's memos at once, another's as soon as the round brings them: reloadNotebook)
}


export { pdfSource, showEvidence, renderMemoView };
// LOG1502-BEGIN
export { sendResearchDraft };
// LOG1502-END
