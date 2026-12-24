// Local source notebook. Import on demand, with no requests for a linked document.
import { brief, imeWhole, IME_PAUSE } from './naming.js';
import { EVIDENCE_TEXT, placeOf } from './store.js';
const escape = value => String(value ?? '').replace(/[&<>"']/g,
  c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'})[c]);
const stages = ['미검토','확인 완료','재검토'];
const clean = text => String(text ?? '').normalize('NFC').replace(/\s+/g,' ').trim();
const norm = text => clean(text).replace(/\s/g,'').toLowerCase();
const option = (value,label=value) => '<option value="'+escape(value)+'">'+escape(label)+'</option>';
const origins = new Set(['www.law.go.kr','likms.assembly.go.kr','www.kci.go.kr','doi.org']);

export function sourceURL(value) {
  if (!value) return '';
  try {
    const url = new URL(value);
    if (url.protocol==='https:' && !url.username && !url.password && !url.port && origins.has(url.hostname)) return url.href;
  } catch { /* A citation remains usable without a link. */ }
  return '';
}
export function entry(source,issue) {
  const cite = clean(source.cite);
  const topic = clean(issue);
  if (!topic || topic.length>80) throw new Error('쟁점 이름을 80자 이내로 입력하세요.');
  if (!cite || cite.length>3000) throw new Error('인용 정보를 확인하세요. 최대 3,000자까지 저장할 수 있습니다.');
  return {
    issue:topic, kind:source.kind, title:clean(source.title) || cite, cite,
    identity:source.identity || cite, url:sourceURL(source.url),
    file:source.file || '', page:source.page ?? 0, stage:0, memo:String(source.memo ?? '').normalize('NFC').trim()
  };
}
export function indexRows(rows) {
  return rows.sort((a,b)=>b.at-a.at).map(row=>({
    row, terms:norm([row.kind,row.issue,row.title,row.cite,row.memo].join(' '))
  }));
}
export function matchRows(index,issue,stage,query) {
  const terms=clean(query).split(' ').map(norm).filter(Boolean);
  return index.filter(({row,terms:hay})=>(!issue || issue===row.issue)
    && (stage==='' || String(row.stage)===stage) && terms.every(term=>hay.includes(term))).map(x=>x.row);
}

// a memo of no source ('출처 없는 메모' stands in its citation): in no list of citations
export const sourced = row => row.kind!=='메모';
// Only public citation text crosses the clipboard boundary.
export function reviewedCitations(rows) {
  const unique=new Map();
  for (const row of rows) {
    if (row.stage!==1 || !sourced(row) || typeof row.cite!=='string') continue;
    const cite=clean(row.cite);
    if (!cite || (row.file && cite.includes(row.file))) continue;
    if (!unique.has(cite)) unique.set(cite,cite);
  }
  return [...unique.values()];
}

// 근거함 on the room's server (/api/evidence, one document of rows): a round reads it, merges it with this device's rows and
// writes back only over the version it read (its tag). A row is the same on both sides when its rev is; base holds the revs
// both sides had at the last round, so a row missing on one side was deleted there (its rev the agreed one) or is new on
// the other. A row changed on both sides since: what only one side changed (its words, its 검토 상태) is that side's, and no words
// give way to words; of two texts the server's stays, and this device's stands beside it as a row of its own (its identity +
// ' 사본 1'), under every issue it is changed under. Rows go to the server with their own fields only.
const SYNC_FIELDS = ['issue','kind','title','cite','identity','url','file','page','stage','memo','rev','at'];
export const evidenceSyncKey = room => 'evidence-sync:' + room;
const rowId = row => JSON.stringify([row.issue,row.kind,row.identity]);
const revsOf = rows => Object.fromEntries(rows.map(r=>[rowId(r),r.rev]));
// what a row said at the rev both sides had: its 검토 상태 and a mark of its words (the words themselves would be kept twice)
const markOf = text => { let a=0, b=0; for (let i=0;i<text.length;i++) { const c=text.charCodeAt(i); a=Math.imul(a,31)+c|0; b=Math.imul(b,33)^c; } return a+':'+b; };
const saidOf = rows => Object.fromEntries(rows.map(r=>[rowId(r)+r.rev,[r.stage||0,markOf(r.memo||'')]]));
const wire = row => Object.fromEntries(SYNC_FIELDS.filter(k=>row[k]!==undefined).map(k=>[k,row[k]]));
// two changes of one row as one (rev: its new rev when it is neither side's as it stands); null: two texts, both to be kept
function joined(l,r,[stage,mark]=[],rev) {
  const [lm,rm,ls,rs]=[l.memo||'',r.memo||'',l.stage||0,r.stage||0], old=text=>markOf(text)===mark;
  const memo=lm===rm || old(lm) ? rm : old(rm) || !rm ? lm : lm ? null : rm;
  if (memo===null) return null;
  const now=ls===stage ? rs : rs===stage || !((Number(r.at)||0) > (Number(l.at)||0)) ? ls : rs;
  return memo===rm && now===rs ? r : memo===lm && now===ls ? l : {...r,memo,stage:now,rev,at:Math.max(Number(l.at)||0,Number(r.at)||0)};
}
export function mergeEvidence(local, remote, base={}, said={}) {
  const L=new Map(local.map(r=>[rowId(r),r])), R=new Map(remote.map(r=>[rowId(r),r])), out=new Map();
  const names=new Set([...local,...remote].map(r=>r.identity)), copies=new Map(), one=new Map(), rev=crypto.randomUUID();
  const text=l=>JSON.stringify([l.kind,l.identity,l.memo]);   // (one memo under several issues)
  const apart=(l,r,b)=>b!==l.rev && (!r || (l.rev!==r.rev && b!==r.rev));   // (changed here, and not as the server has it)
  for (const [id,l] of L) {
    const r=R.get(id);
    if (!r || !apart(l,r,base[id])) continue;
    one.set(id,joined(l,r,said[id+base[id]],rev));
    if (one.get(id) || copies.has(text(l))) continue;
    const first=l.identity.replace(/ 사본 \d+$/,'').slice(0,2980)+' 사본 ';   // (the server takes 3,000)
    let n=1; while (names.has(first+n)) n++;
    names.add(first+n); copies.set(text(l),first+n);
  }
  for (const id of new Set([...L.keys(),...R.keys()])) {
    const l=L.get(id), r=R.get(id), b=base[id], copy=l && apart(l,r,b) && copies.get(text(l));
    if (copy) {
      const c={...l,identity:copy};
      out.set(rowId(c),c); if (r) out.set(id,r);
    } else if (l && r) out.set(id, one.get(id) || (l.rev===r.rev || b===r.rev ? l : r));
    else if (l) { if (b!==l.rev) out.set(id,l); }   // (gone from the server after this device had it: deleted elsewhere)
    else if (b!==r.rev) out.set(id,r);               // (gone from here after the server had it: deleted here)
  }
  const rows=[...out.values()];
  const revs=m=>JSON.stringify([...m].map(([id,r])=>[id,r.rev]).sort());
  return { rows, local: revs(out)!==revs(L), upload: revs(out)!==revs(R), base: revsOf(rows) };
}
// One round. request(path, body) reads or writes the server's document; active() false: stop without writing anything.
// Returns 'complete', 'stopped' or 'retry' (something changed here meanwhile, or the server's copy moved on).
export async function syncEvidence({room, store, request, active}) {
  if (!active()) return 'stopped';
  // (:new — wiped by 이 기기 초기화 and no whole round since: it has deleted nothing. A window open beside may have written its base
  // here after the rows were gone, and each of them would be deleted on the server)
  const state=(!await store.get('kv',evidenceSyncKey(room)+':new').catch(()=>null) && await store.get('kv',evidenceSyncKey(room)).catch(()=>null)) || {tag:'',base:{}};
  const before=await store.evidenceRows(room);
  const read=await request('');
  if (read.format!=='0128-evidence' || read.version!==1 || read.room!==room || typeof read.tag!=='string') throw new Error('evidence-response');
  if (!active()) return 'stopped';
  const remote=read.rows;
  if (!Array.isArray(remote)) throw new Error('evidence-response');
  // (a row sent before whose answer never came is known to both when the server has it: no edit of another device)
  const base={...state.base};
  for (const r of remote) if (state.sent?.[rowId(r)]===r.rev) base[rowId(r)]=r.rev;
  const merged=mergeEvidence(before,remote,base,state.said), was=new Map(before.map(r=>[rowId(r),r])), changes=[];
  for (const r of merged.rows) { const l=was.get(rowId(r)); was.delete(rowId(r)); if (l?.rev!==r.rev) changes.push([l || {...r,rev:''},r]); }
  for (const l of was.values()) changes.push([l,null]);
  // in one save, and only over this device's rows as they were read (an edit meanwhile — the 근거함 may be open: the next round);
  // with it what both sides have now, and what is about to be sent
  if (await store.replaceEvidence(room,changes,[[evidenceSyncKey(room),{tag:read.tag,base:revsOf(remote),sent:merged.base,said:saidOf([...remote,...merged.rows])}]])) return 'retry';
  if (!merged.upload) return 'complete';
  if (!active()) return 'stopped';
  const sent=await request('',{format:'0128-evidence',version:1,room,tag:read.tag,rows:merged.rows.map(wire)});
  if (sent.room!==room || typeof sent.tag!=='string' || !sent.tag) throw new Error('evidence-response');
  await store.put('kv',evidenceSyncKey(room),{tag:sent.tag,base:merged.base,said:saidOf(merged.rows)});
  return 'complete';
}

let lastIssue='';
// a PDF's own pages, shown beside the row whose citation gives no printed one
export function kindOf(row) {
  if (row.kind!=='PDF' || !row.file || /\d[면쪽]$/.test(row.cite)) return row.kind;
  const from=row.page||0;
  let end=from;
  try { const id=placeOf(row.identity); if (id[0]===row.file && id[1]===from && id[2]>from) end=id[2]; } catch { /* one page */ }
  return 'PDF '+(from+1)+(end>from?'–'+(end+1):'')+'쪽';
}
function link(row) {
  const url=sourceURL(row.url);
  if (row.file) return '<button type="button" data-ev="pdf">PDF 열기</button>';
  if (!url) return '';
  const label=row.kind==='법령'?'법령 확인 ↗':'출처 확인 ↗';
  return '<a href="'+escape(url)+'" target="_blank" rel="noopener noreferrer">'+label+'</a>';
}

export async function openEvidence({room,store,toast,live,source,held,openPDF,openDraft,sync,confirm}) {
  if (!live() || document.querySelector('.ev-dialog')) return;
  const dialog=document.createElement('dialog');
  dialog.className='ev-dialog';
  dialog.setAttribute('aria-label',source?'근거 담기':'근거함');
  dialog.innerHTML='<p role="status">자료를 읽는 중…</p>';
  document.body.append(dialog);
  dialog.showModal();
  let editing=false, dirty=false, busy=false, timer, index=[], found=[], limit=24;
  const removed=[];
  const $=sel=>dialog.querySelector(sel);
  const field=name=>$('[name="'+name+'"]');
  // (taken away in its own close event, which goes by the document only while the window is still in it: the round with the
  // server waits for it — app.js. Closed otherwise it stays: by the lock, which shows it again, or by the browser over a 'no' —
  // Esc or the phone's back pressed once more — when it stands again at once)
  let over=false;
  const close=()=>{
    over=true;
    // (closed by the lock already, while a save was on its way: it does not come back with what was saved)
    if (dialog.open) dialog.close(); else dialog.dispatchEvent(new Event('close'));
    clearTimeout(timer);
  };
  dialog.addEventListener('close',()=>{ if (over) dialog.remove(); else if (!dialog.open && !document.querySelector('.lock-wrap')) dialog.showModal(); });
  const status=(text,bad=false)=>{
    const out=$('.ev-status');
    if (!out) return;
    out.textContent=text;
    out.classList.toggle('ev-warn',bad);
  };
  // (busy while it is asked: nothing else here starts under the question)
  const sure=async(...words)=>{ busy=true; try { return await confirm(...words,true); } finally { busy=false; } };
  const drop=()=>sure('변경 버리기','저장하지 않은 내용을 버립니다. 되돌릴 수 없습니다.','버리기');
  async function leave() {
    if (busy || (dirty && !await drop())) return;
    close();
  }
  dialog.oncancel=e=>{ e.preventDefault(); leave(); };
  // (12.18, the owner) a press outside the window closes it, as 닫기 would; only a press that both starts and ends
  // outside it (dragging a selection out of a field does not)
  let downOut=false;
  const outside=e=>{ if (e.target!==dialog) return false; const r=dialog.getBoundingClientRect();
    return e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom; };
  dialog.addEventListener('pointerdown',e=>{ downOut=outside(e); });
  dialog.addEventListener('click',e=>{ if (downOut&&outside(e)) leave(); downOut=false; });
  dialog.onkeydown=e=>e.stopPropagation();
  const header=(label,tools='')=>'<div class="ev-head"><h2>'+label+'</h2>'+tools+'<button type="button" class="ib" data-ev="close" aria-label="닫기"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>';
  const message='<div class="ev-status" role="status" aria-live="polite"></div>';
  async function run(action) {
    if (busy || !live()) return;
    busy=true;
    dialog.setAttribute('aria-busy','true');
    try { await action(); }
    catch(e) { status(e.name==='Error'?e.message:'저장 공간을 확인하고 다시 시도해 주세요.',true); }
    finally { busy=false; dialog.removeAttribute('aria-busy'); }
  }
  function editor(row,topics) {
    editing=true;
    dirty=false;
    clearTimeout(timer);
    dialog.setAttribute('aria-label',row.rev?'근거 검토':'근거 담기');
    dialog.innerHTML=header(row.rev?'근거 검토':'근거 담기')+
      `<form><div class="ev-original"><strong>${escape(kindOf(row))}</strong>
        <p>${escape(row.cite)}</p>${link(row)}</div>
        <label>쟁점<input name="issue" list="ev-topics" maxlength="80" autocomplete="off" required
          value="${escape(row.issue)}" ${row.rev?'readonly':''}></label>
        <datalist id="ev-topics">${topics.map(x=>option(x)).join('')}</datalist>
        <label>검토 상태<select name="stage">${stages.map((s,i)=>option(i,s)).join('')}</select></label>
        <label>개인 메모<textarea name="memo" rows="3">${escape(row.memo)}</textarea></label>
        ${message}
        <div class="ev-actions">${row.rev?'<button type="button" data-ev="back">목록</button>':''}
        <button class="ev-primary" type="submit">${row.rev?'변경 저장':'근거 담기'}</button></div></form>`;
    field('stage').value=String(row.stage);
    $('form').oninput=()=>{dirty=true;};
    $('form').onsubmit=e=>{
      e.preventDefault();
      run(async()=>{
        const base=row.rev?row:entry(source,field('issue').value);
        const next={...base,stage:Number(field('stage').value),memo:field('memo').value.trim()};
        if (next.memo.length>EVIDENCE_TEXT) throw new Error('글이 너무 깁니다.');
        if (!row.rev && held) for (const r of await store.evidenceRows(room))
          if (r.issue===next.issue && await held(r)) throw new Error(store.EVIDENCE_HELD);
        const saved=await store.changeEvidence(room,next);
        lastIssue=saved.issue;
        dirty=false;
        if (!row.rev) {
          close();
          toast('‘'+saved.issue+'’에 담았습니다.',4000);
        } else {
          index=[...indexRows([saved]),...index.filter(x=>x.row!==row)];
          list();
          status('검토 내용을 저장했습니다.');
        }
      });
    };
    const pdf=$('[data-ev=pdf]');
    if (pdf) pdf.onclick=e=>{e.stopPropagation(); if (!dirty && !busy) { close(); openPDF(row); } else status('수정한 내용을 먼저 저장하세요.',true);};
    // (the issue already there: ready to be put away, and no keyboard over it on a phone)
    (row.rev?field('stage'):row.issue?$('[type=submit]'):field('issue')).focus();
  }
  function backup(restore=false) {
    editing=true;
    clearTimeout(timer);
    dialog.setAttribute('aria-label','근거함 백업·복원');
    dialog.innerHTML=header('근거함 백업·복원')+`
      <form><small>암호를 잊으면 복원할 수 없습니다.</small>
      ${restore?'<label>백업 파일<input type="file" name="backup" accept=".evault" required></label>':''}
      <label>백업 암호<input type="password" name="secret" required autocomplete="new-password" maxlength="200"
        placeholder="${restore?'백업할 때 정한 암호':'새 암호'}"></label>
      ${restore?'':
        '<label>암호 확인<input type="password" name="again" required autocomplete="new-password" maxlength="200"></label>'}
      ${message}
      <div class="ev-actions"><button type="button" data-ev="back">목록</button>
        <button type="button" data-ev="${restore?'backup':'restore'}">${restore?'백업으로':'복원으로'}</button>
        <button class="ev-primary" type="submit">${restore?'복원하기':'암호화 저장'}</button>
      </div></form>`;
    $('form').onsubmit=e=>{
      e.preventDefault();
      run(async()=>{
        const password=field('secret').value;
        if (!restore && password!==field('again').value) throw new Error('입력한 암호가 서로 다릅니다.');
        if (!restore && password.trim().length<8) throw new Error('파일을 보호하기 위해 백업 암호를 8자 이상으로 정하세요.');
        const file=restore && field('backup').files[0];
        status(restore?'백업 파일을 확인하고 있습니다…':'백업 파일을 암호화하고 있습니다…');
        const {seal,unseal}=await import('./evidence-backup.js');
        if (restore) {
          const rows=await unseal(room,file,password);
          if (!live() || !dialog.open) return;
          const count=await store.restoreEvidence(room,rows);
          index=indexRows(await store.evidenceRows(room));
          removed.length=0;
          issue=stage=query='';
          list();
          status(count+'건 추가 · 기존 자료 '+(rows.length-count)+'건 유지');
        } else {
          const data=await seal(room,await store.evidenceRows(room),password);
          if (!live() || !dialog.open) return;
          const a=document.createElement('a'), url=URL.createObjectURL(data);
          a.href=url;
          a.download='근거함-'+store.localDay()+'.evault';
          dialog.append(a);
          a.click();
          a.remove();
          setTimeout(()=>URL.revokeObjectURL(url),60000);
          list();
          status('암호화한 파일을 내려받았습니다. 암호를 별도로 보관하세요.');
        }
      });
    };
  }
  let issue='', stage='', query='';
  function list() {
    editing=false;
    dirty=false;
    const topics=[...new Set(index.map(x=>x.row.issue))];
    if (!topics.includes(issue)) issue='';
    dialog.setAttribute('aria-label','근거함');
    dialog.innerHTML=header('근거함',(openDraft?'<button type="button" data-ev="draft">원고</button>':'')+'<button type="button" data-ev="refs">참고문헌</button><button type="button" data-ev="backup">백업·복원</button>')+
      `<div class="ev-filter"><select name="issue" aria-label="쟁점 선택">${option('','전체 쟁점')+topics.map(x=>option(x)).join('')}</select>
      <select name="stage" aria-label="검토 상태">${option('','전체 상태')+stages.map((s,i)=>option(i,s)).join('')}</select>
      <input type="search" name="query" aria-label="근거 검색" placeholder="판례번호·조문·논문·개인 메모 검색" autocomplete="off"></div>
      <div class="ev-summary"><span role="status"></span><button type="button" data-ev="batch" hidden></button><button type="button" data-ev="undo" hidden>삭제 취소</button></div>
      ${message}<div class="ev-results"></div>`;
    field('query').value=query;
    field('issue').value=issue;
    field('stage').value=stage;
    $('[data-ev=undo]').hidden=!removed.length;
    filter();
  }
  // rows another device changed, brought in while the list is open: what was typed, chosen and scrolled to stays
  async function refresh() {
    while (busy) await new Promise(ok=>setTimeout(ok,200));
    const fresh=indexRows(await store.evidenceRows(room)), revs=list=>JSON.stringify(list.map(x=>[x.row.identity,x.row.issue,x.row.rev]));
    if (!live() || !dialog.isConnected || editing || busy || revs(fresh)===revs(index)) return;
    index=fresh;
    const topics=[...new Set(index.map(x=>x.row.issue))], results=$('.ev-results'), top=results.scrollTop;
    if (!topics.includes(issue)) issue='';
    field('issue').innerHTML=option('','전체 쟁점')+topics.map(x=>option(x)).join('');
    field('issue').value=issue;
    found=matchRows(index,issue,stage,query);
    render();
    results.scrollTop=top;
  }
  function filter() {
    clearTimeout(timer);
    if (editing) return;
    status('');
    issue=field('issue').value;
    stage=field('stage').value;
    query=field('query').value;
    limit=24;
    found=matchRows(index,issue,stage,query);
    render();
  }
  function render() {
    let ready=0;
    for (const row of found) if (row.stage===1) ready++;
    $('.ev-summary span').textContent=found.length+'건 중 '+ready+'건 확인 완료';
    const batch=$('[data-ev=batch]');
    const count=issue && ready ? reviewedCitations(found).length : 0;
    batch.hidden=!issue;
    batch.disabled=!count;
    batch.textContent='확인 출처 '+count+'건 복사';
    $('.ev-results').replaceChildren();
    appendRows(0);
  }
  function appendRows(start) {
    const results=$('.ev-results');
    results.querySelector('[data-ev=more]')?.remove();
    const html=found.slice(start,limit).map((row,i)=>`
      <article data-row="${start+i}"><div class="ev-meta"><b>${escape(kindOf(row))}</b>
        <span>${escape(row.issue)}</span><em data-stage="${row.stage}">${stages[row.stage]}</em></div>
        <p>${escape(row.cite)}</p>${row.memo?'<details><summary>개인 메모</summary><p>'+escape(row.memo)+'</p></details>':''}
        <div class="ev-actions">${link(row)}
          <button type="button" data-ev="remove">삭제</button>
          <button type="button" data-ev="copy">출처 복사</button>
          <button type="button" data-ev="edit">검토</button>
        </div></article>`).join('') || '<p class="ev-empty">'+(index.length?'조건에 맞는 자료가 없습니다.':'담은 자료가 없습니다.')+'</p>';
    results.insertAdjacentHTML('beforeend',html);
    if (found.length>limit) results.insertAdjacentHTML('beforeend','<button type="button" data-ev="more">더 보기</button>');
  }
  dialog.onchange=e=>{ if (!editing && ['issue','stage'].includes(e.target.name)) filter(); };
  const typed=e=>{
    if (e.target.name!=='query') return;
    clearTimeout(timer);
    if (e.isComposing ? !imeWhole(e.target.value) : e.target.value===query) return;
    timer=setTimeout(filter,e.isComposing?IME_PAUSE:120);
  };
  dialog.oninput=typed;
  dialog.addEventListener('compositionend',typed);   // (no on… property: a syllable taken back to nothing is said here only)
  dialog.onclick=async e=>{
    const b=e.target.closest('[data-ev]');
    if (!b || busy) return;
    const action=b.dataset.ev;
    if (action==='close') return leave();
    if (action==='draft') { close(); return openDraft(); }
    if (action==='refs') { close(); return import('./labnext.js').then(m=>m.refsDialog({room,store,toast,live})).catch(()=>toast('참고문헌 내보내기를 열지 못했습니다.')); }   // LABNEXT-HOOK (참고문헌 내보내기)
    if (action==='backup' || action==='restore') return backup(action==='restore');
    if (action==='back') { if (!dirty || await drop()) list(); return; }
    if (editing) return;
    const row=found[Number(b.closest('article')?.dataset.row)];
    if (action==='remove' && !await sure('근거 삭제','‘'+brief(row.cite,40)+'’ 근거'+(row.memo?'와 개인 메모':'')+'를 삭제합니다. 근거함을 닫기 전까지 되돌릴 수 있습니다.','삭제')) return;
    run(async()=>{
      if (action==='batch') {
        // Re-read after IME input and a possible review in a different tab.
        clearTimeout(timer);
        const scope=()=>['issue','stage','query'].map(k=>field(k).value);
        const args=scope();
        const prior=reviewedCitations(matchRows(index,...args));
        const fresh=indexRows(await store.evidenceRows(room));
        if (!live() || !dialog.isConnected) return;
        if (args.some((v,i)=>scope()[i]!==v)) return status('조건이 바뀌었습니다. 다시 눌러 주세요.',true);
        index=fresh;
        const next=reviewedCitations(matchRows(fresh,...args));
        if (JSON.stringify(prior)!==JSON.stringify(next)) {
          list();
          return status('확인 출처가 변경되어 목록을 갱신했습니다. 검토 후 다시 눌러 주세요.',true);
        }
        if (!next.length) { filter(); return status('복사할 확인 완료 출처가 없습니다.',true); }
        try {
          await navigator.clipboard.writeText(next.join('\n'));
          status('확인 완료 출처 '+next.length+'건을 복사했습니다.');
        } catch {
          status('복사하지 못했습니다. 클립보드 권한을 확인하거나 아래 출처를 선택해 복사하세요.',true);
          const area=document.createElement('textarea');
          area.readOnly=true;area.value=next.join('\n');
          area.setAttribute('aria-label','확인 완료 출처 '+next.length+'건');
          area.style.width='100%';$('.ev-status').append(area);area.select();
        }
        return;
      }
      if (action==='copy') {
        try {
          await navigator.clipboard.writeText(row.cite);
          status('출처를 복사했습니다.');
        } catch { status('복사하지 못했습니다. 출처를 직접 선택해 복사해 주세요.',true); }
        return;
      }
      if (action==='edit') return editor(row,[]);
      if (action==='more') { const first=limit; limit+=24;appendRows(first); $('[data-row="'+first+'"] [data-ev=edit]')?.focus();return; }
      if (action==='pdf') {close();openPDF(row);return;}
      if (action==='remove') {
        await store.changeEvidence(room,row,true);
        removed.push({...row,rev:''});
        index=index.filter(x=>x.row!==row);
        $('[data-ev=undo]').hidden=false;
        filter(); $('[data-ev=undo]').focus();
        status('근거를 삭제했습니다.');
      }
      if (action==='undo') {
        const saved=await store.changeEvidence(room,removed.at(-1));
        removed.pop();
        index.unshift(...indexRows([saved]));
        list();
        status('근거를 복원했습니다.');
      }
    });
  };
  try {
    if (source) {
      // the issue the last source went to, unless this one brings its own; the newest first in the list to choose from
      const topics=[...new Set((await store.evidenceRows(room)).sort((a,b)=>b.at-a.at).map(r=>r.issue))];
      const initial=source.issue || (topics.includes(lastIssue)?lastIssue:topics[0] || '');
      editor({...source,issue:initial,stage:0,memo:source.memo || ''},topics);
    } else {
      index=indexRows(await store.evidenceRows(room));
      list();
      // (what this device has is shown at once; what another device added since follows)
      sync(()=>!editing && !busy && dialog.isConnected).then(refresh).catch(()=>{});
    }
  } catch(e) {
    editing=false;
    dialog.setAttribute('aria-label','근거함');
    dialog.innerHTML=header('근거함')+'<p role="alert">자료를 열 수 없습니다. 브라우저 저장 공간을 확인해 주세요.</p>';
  }
}
