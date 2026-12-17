// Local source notebook. Import on demand, with no requests for a linked document.
const escape = value => String(value ?? '').replace(/[&<>"']/g,
  c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'})[c]);
const stages = ['미검토','확인 완료','재검토'];
const clean = text => String(text ?? '').normalize('NFC').replace(/\s+/g,' ').trim();
const norm = text => clean(text).replace(/\s/g,'').toLowerCase();
const option = (value,label=value) => '<option value="'+escape(value)+'">'+escape(label)+'</option>';
const privateNotice = '이 브라우저에만 저장되며 로그아웃하면 삭제됩니다.';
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

// Only public citation text crosses the clipboard boundary.
export function reviewedCitations(rows) {
  const unique=new Map();
  for (const row of rows) {
    if (row.stage!==1 || typeof row.cite!=='string') continue;
    const cite=clean(row.cite);
    if (!cite || (row.file && cite.includes(row.file))) continue;
    if (!unique.has(cite)) unique.set(cite,cite);
  }
  return [...unique.values()];
}

let lastIssue='';
function link(row) {
  const url=sourceURL(row.url);
  if (row.file) return '<button type="button" data-ev="pdf">PDF 열기</button>';
  if (!url) return '';
  const label=row.kind==='법령'?'법령 확인 ↗':'출처 확인 ↗';
  return '<a href="'+escape(url)+'" target="_blank" rel="noopener noreferrer">'+label+'</a>';
}

export async function openEvidence({room,store,toast,live,source,openPDF}) {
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
    dialog.setAttribute('aria-label',row.rev?'근거 검토':'근거 담기');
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
          toast('‘'+saved.issue+'’에 담았습니다. 연구 메모의 근거함에서 볼 수 있습니다.',4000);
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
    dialog.setAttribute('aria-label','근거함 백업·복원');
    dialog.innerHTML=header('근거함 백업·복원')+`
      <form><small>근거함 전체와 개인 메모만 포함합니다. PDF 파일은 제외됩니다. 암호를 잊으면 복원할 수 없습니다.</small>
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
        const {seal,unseal}=await import('./evidence-backup.js?v=dc59c9b759');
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
    dialog.setAttribute('aria-label','근거함');
    dialog.innerHTML=header('근거함','<button type="button" data-ev="refs">참고문헌</button><button type="button" data-ev="backup">백업·복원</button>')+
      `<div class="ev-filter"><select name="issue" aria-label="쟁점 선택">${option('','전체 쟁점')+topics.map(x=>option(x)).join('')}</select>
      <select name="stage" aria-label="검토 상태">${option('','전체 상태')+stages.map((s,i)=>option(i,s)).join('')}</select>
      <input type="search" name="query" aria-label="근거 검색" placeholder="판례번호·조문·논문·개인 메모 검색" autocomplete="off"></div>
      <div class="ev-summary"><span role="status"></span><button type="button" data-ev="batch" disabled>확인 출처 복사</button><button type="button" data-ev="undo" hidden>삭제 취소</button></div>
      ${message}<div class="ev-results"></div>
      <small>${privateNotice}</small>`;
    field('query').value=query;
    field('issue').value=issue;
    field('stage').value=stage;
    $('[data-ev=undo]').hidden=!removed.length;
    filter();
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
    batch.disabled=!count;
    batch.textContent=issue ? '확인 출처 '+count+'건 복사' : '쟁점 선택 후 일괄 복사';
    $('.ev-results').replaceChildren();
    appendRows(0);
  }
  function appendRows(start) {
    const results=$('.ev-results');
    results.querySelector('[data-ev=more]')?.remove();
    const html=found.slice(start,limit).map((row,i)=>`
      <article data-row="${start+i}"><div class="ev-meta"><b>${escape(row.kind)}</b>
        <span>${escape(row.issue)}</span><em data-stage="${row.stage}">${stages[row.stage]}</em></div>
        <p>${escape(row.cite)}</p>${row.memo?'<details><summary>개인 메모</summary><p>'+escape(row.memo)+'</p></details>':''}
        <div class="ev-actions">${link(row)}
          <button type="button" data-ev="remove">삭제</button>
          <button type="button" data-ev="copy">출처 복사</button>
          <button type="button" data-ev="edit">검토</button>
        </div></article>`).join('') || '<p class="ev-empty">'+(index.length?'조건에 맞는 자료가 없습니다.':'판례·조문·논문·의안이나 연구 메모에서 ‘근거 담기’를 누르세요. 쟁점별로 모아 검토할 수 있습니다.')+'</p>';
    results.insertAdjacentHTML('beforeend',html);
    if (found.length>limit) results.insertAdjacentHTML('beforeend','<button type="button" data-ev="more">더 보기</button>');
  }
  dialog.onchange=e=>{ if (!editing && ['issue','stage'].includes(e.target.name)) filter(); };
  dialog.oncompositionend=dialog.oninput=e=>{
    if (e.target.name!=='query') return;
    clearTimeout(timer);
    if (e.isComposing) return;
    timer=setTimeout(filter,120);
  };
  dialog.onclick=e=>{
    const b=e.target.closest('[data-ev]');
    if (!b || busy) return;
    const action=b.dataset.ev;
    if (action==='close') return leave();
    if (action==='refs') { if (dirty && !confirm('저장하지 않은 변경을 버릴까요?')) return; close(); return import('./labnext.js?v=dc59c9b759').then(m=>m.refsDialog({room,store,toast,live})).catch(()=>toast('참고문헌 내보내기를 열지 못했습니다.')); }   // LABNEXT-HOOK (참고문헌 내보내기)
    if (action==='backup' || action==='restore') return backup(action==='restore');
    if (action==='back') { if (!dirty || confirm('저장하지 않은 변경을 버릴까요?')) list(); return; }
    if (editing) return;
    const row=found[Number(b.closest('article')?.dataset.row)];
    run(async()=>{
      if (action==='batch') {
        // Re-read after IME input and a possible review in a different tab.
        clearTimeout(timer);
        const scope=()=>['issue','stage','query'].map(k=>field(k).value);
        const args=scope();
        if (!args[0]) return status('먼저 쟁점을 선택하세요.',true);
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
          status('확인 완료 출처 '+next.length+'건을 복사했습니다. 중복과 개인 메모는 제외했습니다.');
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
          status('출처를 복사했습니다. 개인 메모는 제외했습니다.');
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
    dialog.setAttribute('aria-label','근거함');
    dialog.innerHTML=header('근거함')+'<p role="alert">자료를 열 수 없습니다. 브라우저 저장 공간을 확인해 주세요.</p>';
  }
}
