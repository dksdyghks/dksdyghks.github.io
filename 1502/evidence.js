// Local source notebook. Import on demand, with no requests for a linked document.
import { escape, marker } from './manuscript-model.js?v=617055b587';

const stages = ['미검토','확인 완료','재검토'];
const outlines = {
  '논문 개요':['문제 제기','선행연구와 쟁점','검토','결론'],
  '법률 검토서':['검토 사항','사실관계','관련 법령과 판례','사안의 적용','의견'],
  '사례형 답안':['쟁점','법리','사안의 포섭','결론'],
  '입법 검토보고서':['제안 배경','현행 제도','주요 쟁점','대안과 영향','검토 의견']
};
const clean = text => String(text ?? '').normalize('NFC').replace(/\s+/g,' ').trim();
const norm = text => clean(text).replace(/\s/g,'').toLowerCase();
const option = (value,label=value) => '<option value="'+escape(value)+'">'+escape(label)+'</option>';
const privateNotice = '이 브라우저에만 저장되며 로그아웃하면 삭제됩니다. 개인 메모는 인용에 포함되지 않습니다.';
const origins = new Set(['www.law.go.kr','likms.assembly.go.kr','www.kci.go.kr','doi.org','scienceon.kisti.re.kr']);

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
    file:source.file || '', page:source.page ?? 0, stage:0, memo:''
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

// Do not propagate the private review note, PDF id or a tracking URL.
export function outline(type,issue,rows) {
  if (!Object.hasOwn(outlines,type) || !issue) throw new Error('원고로 만들 쟁점을 선택하세요.');
  const sources = rows.filter(x=>x.issue===issue && x.stage===1);
  if (!sources.length) throw new Error('먼저 출처를 검토하고 확인 완료로 표시하세요.');
  const title=issue+' · '+type;
  const notes={};
  const lines=outlines[type].map(label=>'## '+label+'\n\n');
  lines.push('## 검토 근거');
  for (const [i,row] of sources.entries()) {
    const n=i+1;
    notes[n]=row.cite;
    const title=clean(row.title).replace(/〔주\d+〕/g,'').slice(0,120);
    lines.push(n+'. '+title+marker(n));
  }
  return {title,body:lines.join('\n'),notes,next:sources.length+1};
}

let lastIssue='';
function link(row) {
  const url=sourceURL(row.url);
  if (row.file) return '<button type="button" data-ev="pdf">PDF 열기</button>';
  if (!url) return '';
  const label=row.kind==='법령'?'법령 확인 ↗':'출처 확인 ↗';
  return '<a href="'+escape(url)+'" target="_blank" rel="noopener noreferrer">'+label+'</a>';
}

export async function openEvidence({room,store,toast,live,source,desk,openPDF}) {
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
  const close=()=>{dialog.close();dialog.remove();clearTimeout(timer);};
  const status=(text,bad=false)=>{
    const out=$('.ev-status');
    if (!out) return;
    out.textContent=text;
    out.classList.toggle('ev-warn',bad);
  };
  function leave() {
    if (busy || (dirty && !confirm('저장하지 않은 변경을 버릴까요?'))) return;
    close();
  }
  dialog.oncancel=e=>{ e.preventDefault(); leave(); };
  dialog.onkeydown=e=>e.stopPropagation();
  const header=(label,tools='')=>'<div class="ev-head"><h2>'+label+'</h2>'+tools+'<button type="button" data-ev="close">닫기</button></div>';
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
    dialog.innerHTML=header(row.rev?'근거 검토':'근거 담기')+
      `<form><div class="ev-original"><strong>${escape(row.kind)}</strong>
        <p>${escape(row.cite)}</p>${link(row)}</div>
        <label>쟁점<input name="issue" list="ev-topics" maxlength="80" autocomplete="off" required
          placeholder="예) 행정조사의 한계" value="${escape(row.issue)}" ${row.rev?'readonly':''}></label>
        <datalist id="ev-topics">${topics.map(x=>option(x)).join('')}</datalist>
        <label>검토 상태<select name="stage">${stages.map((s,i)=>option(i,s)).join('')}</select></label>
        <label>개인 메모<textarea name="memo" rows="3" maxlength="2000" placeholder="판단 근거, 반대 견해, 다시 볼 쪽수 등">${escape(row.memo)}</textarea></label>
        <small>${privateNotice}</small>${message}
        <div class="ev-actions">${row.rev?'<button type="button" data-ev="back">목록</button>':''}
        <button class="ev-primary" type="submit">${row.rev?'변경 저장':'근거 담기'}</button></div></form>`;
    field('stage').value=String(row.stage);
    $('form').oninput=()=>{dirty=true;};
    $('form').onsubmit=e=>{
      e.preventDefault();
      run(async()=>{
        const base=row.rev?row:entry(source,field('issue').value);
        const next={...base,stage:Number(field('stage').value),memo:field('memo').value.trim()};
        const saved=await store.changeEvidence(room,next);
        lastIssue=saved.issue;
        dirty=false;
        if (!row.rev) {
          close();
          toast('‘'+saved.issue+'’에 담았습니다. 메모와 원고의 근거함에서 볼 수 있습니다.',4000);
        } else {
          index=[...indexRows([saved]),...index.filter(x=>x.row!==row)];
          list();
          status('검토 내용을 저장했습니다.');
        }
      });
    };
    const pdf=$('[data-ev=pdf]');
    if (pdf) pdf.onclick=e=>{e.stopPropagation(); if (!dirty && !busy) { close(); openPDF(row); } else status('수정한 내용을 먼저 저장하세요.',true);};
    (row.rev?field('stage'):field('issue')).focus();
  }
  function backup(restore=false) {
    editing=true;
    clearTimeout(timer);
    dialog.innerHTML=header('근거함 백업·복원')+`
      <form><small>근거함 전체와 개인 메모만 포함합니다. 원고와 PDF 파일은 제외됩니다. 암호를 잊으면 복원할 수 없습니다.</small>
      ${restore?'<label>백업 파일<input type="file" name="backup" accept=".evault" required></label>':''}
      <label>백업 암호<input type="password" name="secret" required autocomplete="new-password" maxlength="200"
        placeholder="${restore?'백업할 때 정한 암호':'로그인 번호와 다른 긴 암호를 권장합니다'}"></label>
      ${restore?'<small>같은 연구실에서 백업한 자료만 추가합니다. 이미 담긴 자료는 그대로 유지합니다.</small>':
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
        const {seal,unseal}=await import('./evidence-backup.js?v=617055b587');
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
          a.download='근거함-'+new Date().toISOString().slice(0,10)+'.evault';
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
    dialog.innerHTML=header('근거함','<button type="button" data-ev="backup">백업·복원</button>')+
      `<div class="ev-filter"><select name="issue" aria-label="쟁점 선택">${option('','전체 쟁점')+topics.map(x=>option(x)).join('')}</select>
      <select name="stage" aria-label="검토 상태">${option('','전체 상태')+stages.map((s,i)=>option(i,s)).join('')}</select>
      <input type="search" name="query" aria-label="근거 검색" placeholder="판례번호·조문·논문·개인 메모 검색" autocomplete="off"></div>
      <div class="ev-summary"><span role="status"></span><button type="button" data-ev="undo" hidden>삭제 취소</button></div>
      ${message}<div class="ev-results"></div>
      ${desk?'<div class="ev-start"><select name="type" aria-label="새 원고 유형">'+Object.keys(outlines).map(t=>option(t)).join('')+'</select><button class="ev-primary" type="button" data-ev="create">새 원고 만들기</button><small></small></div>':''}
      <small>${privateNotice}</small>`;
    field('query').value=query;
    field('issue').value=issue;
    field('stage').value=stage;
    $('[data-ev=undo]').hidden=!removed.length;
    filter();
  }
  function filter() {
    if (editing) return;
    issue=field('issue').value;
    stage=field('stage').value;
    query=field('query').value;
    limit=24;
    found=matchRows(index,issue,stage,query);
    render();
  }
  function render() {
    const ready=found.filter(x=>x.stage===1).length;
    $('.ev-summary span').textContent=found.length+'건 중 '+ready+'건 확인 완료';
    if (desk) {
      $('[data-ev=create]').disabled=!issue || !ready;
      $('.ev-start small').textContent=!issue?'쟁점을 선택하면 확인한 근거로 새 원고를 만들 수 있습니다.':
        ready?'현재 결과 중 확인한 '+ready+'건만 각주로 넣습니다. 기존 원고는 유지됩니다.':'자료의 검토 상태를 확인 완료로 바꾸면 각주로 넣을 수 있습니다.';
    }
    $('.ev-results').innerHTML=found.slice(0,limit).map((row,i)=>`
      <article data-row="${i}"><div class="ev-meta"><b>${escape(row.kind)}</b>
        <span>${escape(row.issue)}</span><em data-stage="${row.stage}">${stages[row.stage]}</em></div>
        <p>${escape(row.cite)}</p>${row.memo?'<details><summary>개인 메모</summary><p>'+escape(row.memo)+'</p></details>':''}
        <div class="ev-actions">${link(row)}
          <button type="button" data-ev="remove">삭제</button>
          <button type="button" data-ev="edit">검토</button>
          ${desk && row.stage===1?'<button type="button" data-ev="insert" class="ev-primary">각주 삽입</button>':''}
        </div></article>`).join('') || '<p class="ev-empty">'+(index.length?'조건에 맞는 자료가 없습니다.':'판례·조문·논문·의안이나 연구 메모에서 ‘근거 담기’를 누르세요. 쟁점별로 모아 검토할 수 있습니다.')+'</p>';
    if (found.length>limit) $('.ev-results').insertAdjacentHTML('beforeend','<button type="button" data-ev="more">더 보기</button>');
  }
  dialog.onchange=e=>{ if (!editing && ['issue','stage'].includes(e.target.name)) filter(); };
  dialog.oninput=e=>{
    if (e.target.name!=='query') return;
    clearTimeout(timer);
    timer=setTimeout(filter,120);
  };
  async function current(rows) {
    const snapshot=rows.length===1?[await store.evidenceByKey(room,rows[0])]:await store.evidenceRows(room);
    const latest=new Set(snapshot.filter(r=>r?.stage===1).map(r=>r.rev));
    if (!rows.every(r=>latest.has(r.rev))) throw new Error('검토 상태가 바뀌었습니다. 근거함을 다시 열어 주세요.');
    return live() && dialog.open;
  }
  dialog.onclick=e=>{
    const b=e.target.closest('[data-ev]');
    if (!b || busy) return;
    const action=b.dataset.ev;
    if (action==='close') return leave();
    if (action==='backup' || action==='restore') return backup(action==='restore');
    if (action==='back') { if (!dirty || confirm('저장하지 않은 변경을 버릴까요?')) list(); return; }
    if (editing) return;
    const row=found[Number(b.closest('article')?.dataset.row)];
    run(async()=>{
      if (action==='edit') return editor(row,[]);
      if (action==='more') { const first=limit; limit+=24;render(); $('[data-row="'+first+'"] [data-ev=edit]')?.focus();return; }
      if (action==='pdf') {close();openPDF(row);return;}
      if (action==='remove') {
        await store.changeEvidence(room,row,true);
        removed.push({...row,rev:''});
        index=index.filter(x=>x.row!==row);
        $('[data-ev=undo]').hidden=false;
        filter();
        status('근거를 삭제했습니다.');
      }
      if (action==='undo') {
        const saved=await store.changeEvidence(room,removed.at(-1));
        removed.pop();
        index.unshift(...indexRows([saved]));
        list();
        status('근거를 복원했습니다.');
      }
      if (action==='insert' && await current([row])) {close();desk.insert(row.cite);}
      if (action==='create') {
        clearTimeout(timer);
        filter();
        const refs=found.filter(x=>x.stage===1);
        if (!await current(refs)) return;
        const draft=outline(field('type').value,issue,refs);
        await desk.create(draft);
        close();
      }
    });
  };
  try {
    if (source) {
      const topics=await store.evidenceRows(room,true);
      const initial=source.issue || (topics.includes(lastIssue)?lastIssue:'');
      editor({...source,issue:initial,stage:0,memo:''},topics);
    } else {
      index=indexRows(await store.evidenceRows(room));
      list();
    }
  } catch(e) {
    editing=false;
    dialog.innerHTML=header('근거함')+'<p role="alert">자료를 열 수 없습니다. 브라우저 저장 공간을 확인해 주세요.</p>';
  }
}
