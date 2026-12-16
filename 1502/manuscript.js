// Local writing desk. Nothing leaves the browser until an explicit export.
import { compose, formats, styleOf, fields, escape, plain, formatted, check, references, marker } from './manuscript-model.js?v=617055b587';

function blank() {
  return {id:crypto.randomUUID(),rev:0,title:'',body:'',notes:{},next:1,format:'basic',style:styleOf(formats.basic)};
}
function option(key,name) {
  return '<option value="'+escape(key)+'">'+escape(name)+'</option>';
}
function layout(log) {
  return `<div class="ms-top"><h2>내 원고</h2><select aria-label="내 원고" data-ms="list"></select>
    <button data-do="new">새 원고</button><button data-do="delete">삭제</button></div>
    <div class="ms-state"><span data-ms="status" role="status"></span><span data-ms="count"></span></div>
    <div class="ms-format"><label>학술지 서식 <select data-ms="format"></select></label>
      <button data-do="settings" aria-expanded="false">서식 설정</button>
      <a data-ms="guide" target="_blank" rel="noopener noreferrer" hidden>작성 지침 ↗</a></div>
    <div class="ms-settings" hidden><label>글꼴<input data-font="font" maxlength="48" list="ms-fonts" required></label>
      <datalist id="ms-fonts"><option>신명조</option><option>함초롬바탕</option><option>바탕</option><option>휴먼명조</option></datalist>
      ${fields.map(([key,label,min,max,step])=>`<label>${label}<input type="number" data-font="${key}" min="${min}" max="${max}" step="${step}" required></label>`).join('')}
      <button data-do="saveStyle">내 서식으로 저장</button>
      <small>본문·각주 중심의 서식입니다. 투고 전 최신 지침과 한글에 설치된 글꼴을 확인하세요.</small>
    </div>
    <div class="ms-tools">
      <button data-do="heading" title="현재 줄의 소제목 설정 또는 해제">소제목</button>
      <button data-do="note" title="Ctrl+Alt+F">＋ 각주</button><button data-do="memo">메모 인용</button><button data-do="evidence">근거함</button>
      <button data-do="preview" aria-pressed="false">미리보기</button></div>
    <section class="ms-sources" hidden><input type="search" placeholder="제목·원문·내 메모 검색" aria-label="인용할 메모 검색"><div></div></section>
    <div class="ms-desk"><div class="ms-sheet">
      <input data-ms="title" aria-label="원고 제목" maxlength="300" placeholder="원고 제목">
      <textarea data-ms="body" aria-label="원고 본문" placeholder="여기에서 글을 시작하세요. 문장 끝에 커서를 두고 각주를 눌러 출처를 남길 수 있습니다."></textarea>
    </div><aside><h3>각주 <span data-ms="noteCount"></span></h3>
      <p>본문 표시는 편집용입니다. 미리보기와 내보내기에서 본문 순서대로 번호를 매깁니다.</p>
      <div data-ms="notes"></div></aside></div>
    <article class="ms-preview" hidden></article>
    <div class="ms-bottom"><button data-do="save">저장</button>
      ${log ? '<button data-do="log">로그 비공개 초안</button>' : ''}
      <button data-do="copy">서식 복사</button><button class="ms-primary" data-do="download">한글용 HWPX</button></div>
    <p class="ms-help">복사하면 본문 번호와 글 끝의 각주 목록이 함께 옮겨집니다. 한글에서 편집 가능한 쪽 각주가 필요하면 HWPX를 열어 주세요.</p>
    <p class="ms-error" role="alert"></p>`;
}

// Provide both flavors on one user gesture. A text-only fallback always
// includes every note and is reported as such.
async function copyDocument(doc) {
  const html = formatted(doc), text = plain(doc);
  if (window.ClipboardItem && navigator.clipboard?.write) {
    try {
      const item = new ClipboardItem({'text/html':new Blob([html],{type:'text/html'}),
        'text/plain':new Blob([text],{type:'text/plain'})});
      await navigator.clipboard.write([item]);
      return true;
    } catch { /* Try the browser's copy event. */ }
  }
  let rich=false;
  const handle=e=>{
    if (!e.clipboardData) return;
    e.clipboardData.setData('text/plain',text);
    e.clipboardData.setData('text/html',html);
    e.preventDefault();
    rich=true;
  };
  document.addEventListener('copy',handle);
  try { if (document.execCommand('copy') && rich) return true; }
  catch { /* Plain text is still useful. */ }
  finally { document.removeEventListener('copy',handle); }
  try { await navigator.clipboard.writeText(text); return false; }
  catch { throw new Error('복사가 차단됐습니다. HWPX를 저장해 주세요.'); }
}
async function download(doc) {
  const {hwpx} = await import('./manuscript-hwpx.js?v=617055b587');
  const url=URL.createObjectURL(hwpx(doc)), a=document.createElement('a');
  a.href=url;
  a.download=(doc.title || '연구 원고').replace(/[\\/:*?"<>|\x00-\x1f]/g,'_').slice(0,90)+'.hwpx';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
}

export async function mount(root, {room,store,toast,sources,send,initial,evidence}) {
  const stylesKey='manuscript-styles:'+room;
  let [index,custom] = await Promise.all([store.manuscriptList(room),store.get('kv',stylesKey)]);
  custom ||= [];
  let draft = index.length ? await store.readManuscript(room,index[0].id) : blank();
  if (!draft) throw new Error('원고를 다시 열어 주세요.');
  if (!root.isConnected) return;
  root.innerHTML=layout(!!send);
  const $=q=>root.querySelector(q);
  const field=k=>$('[data-ms="'+k+'"]');
  const body=field('body'), title=field('title'), list=field('list'), format=field('format');
  const status=field('status'), errors=$('.ms-error'), notes=field('notes'), preview=$('.ms-preview');
  const settings=$('.ms-settings'), chooser=$('.ms-sources');
  const fontInputs=[...settings.querySelectorAll('input')];
  const presets=()=>new Map([...Object.entries(formats),...custom.map(s=>[s.id,s])]);
  let timer, updateTimer, dirty=false, saving, switching=false, closed=false, sourceRows=[];
  const error=message=>{errors.textContent=message; if (message && root.isConnected) toast(message,5000);};
  function menu() {
    const rows=index.filter(x=>x.id!==draft.id);
    list.innerHTML=option(draft.id,draft.title || '제목 없는 원고')+
      rows.map(x=>option(x.id,x.title||'제목 없는 원고')).join('');
  }
  function showStyle() {
    const preset=presets().get(draft.format);
    format.innerHTML=[...presets()].map(([id,f])=>option(id,f.name)).join('')+option('custom','직접 설정');
    format.value=preset ? draft.format : 'custom';
    const guide=field('guide');
    guide.hidden=!formats[draft.format]?.url;
    if (!guide.hidden) guide.href=formats[draft.format].url;
    for (const input of fontInputs) input.value=draft.style[input.dataset.font];
  }
  function markDirty() {
    dirty=true;
    status.textContent='작성 중…';
    clearTimeout(timer);
    timer=setTimeout(save,400);
  }
  // Serialize writes. If another keystroke arrives while IndexedDB commits,
  // its newer value goes out with the revision just received.
  async function save() {
    clearTimeout(timer);
    if (saving) return saving;
    saving=(async()=>{
      while (dirty) {
        dirty=false;
        const current=draft;
        const snapshot={...current,notes:{...current.notes}};
        try {
          const result=await store.saveManuscript(room,snapshot);
          index=result.index;
          current.id=result.id;
          current.rev=result.rev;
          if (result.conflict) {
            if (current.title===snapshot.title) current.title=title.value=result.title;
            toast('다른 탭의 수정을 보존하고 지금 원고를 사본으로 저장했습니다.',5000);
          }
          menu();
          status.textContent='이 브라우저에 저장됨';
          errors.textContent='';
        } catch {
          dirty=true;
          error('원고 저장에 실패했습니다. 창을 닫기 전에 HWPX로 저장해 주세요.');
          status.textContent='저장되지 않음';
          return false;
        }
      }
      return true;
    })();
    try { return await saving; } finally { saving=null; }
  }
  function updateNotes(force=false) {
    clearTimeout(updateTimer);
    const hits=[...references(body.value)], linked=new Set(hits.map(m=>m[1]));
    const ids=[...new Set([...linked,...Object.keys(draft.notes)])];
    field('noteCount').textContent=hits.length;
    field('count').textContent=body.value.replace(/〔주[1-9]\d{0,8}〕|^##\s/gm,'').length.toLocaleString('ko-KR')+'자 · 각주 '+hits.length+'개';
    const key=ids.join(',')+'|'+linked.size;
    if (!force && notes.dataset.order===key) return;
    notes.dataset.order=key;
    notes.innerHTML=ids.map(id=>`<div class="ms-note" data-id="${id}">
      <button data-do="${linked.has(id)?'locate':'relink'}">${marker(id)} ${linked.has(id)?'본문 보기':'다시 연결'}</button>
      <button data-do="remove">삭제</button><textarea aria-label="각주 ${id}" placeholder="저자, 논문명, 학술지, 발행연도, 면수">${escape(draft.notes[id]||'')}</textarea></div>`).join('');
  }
  function edit(on) {
    preview.hidden=on;
    $('.ms-desk').hidden=!on;
    const button=$('[data-do=preview]');
    button.textContent=on?'미리보기':'편집으로';
    button.setAttribute('aria-pressed',String(!on));
    for (const b of root.querySelectorAll('.ms-tools button:not([data-do=preview])')) b.disabled=!on;
    if (!on) {
      chooser.hidden=true;
      const doc=compose(draft);
      preview.innerHTML=formatted(doc);
      errors.textContent=doc.issue;
    }
  }
  function display() {
    menu();
    showStyle();
    title.value=draft.title;
    body.value=draft.body;
    body.setSelectionRange(body.value.length,body.value.length);
    status.textContent=draft.rev?'이 브라우저에 저장됨':'이 브라우저에만 자동 저장';
    errors.textContent='';
    chooser.hidden=true;
    edit(true);
    updateNotes(true);
  }
  async function switchTo(action, id) {
    if (switching) return;
    switching=true;
    root.inert=true;
    try {
      if (!await save()) return;
      if (action==='delete') {
        if (!confirm('현재 원고와 각주를 이 브라우저에서 삭제할까요?')) return;
        if (draft.rev) index=(await store.saveManuscript(room,draft,true)).index;
        id=index[0]?.id;
      }
      const next=id ? await store.readManuscript(room,id) : blank();
      if (!next) throw new Error('이 원고를 찾을 수 없습니다.');
      draft=next;
      display();
    } catch(e) { error(e.message); }
    finally { switching=false; root.inert=false; menu(); }
  }
  function replace(value,from=body.selectionEnd,to=from) {
    body.setRangeText(value,from,to,'end');
    draft.body=body.value;
    markDirty();
    updateNotes();
  }
  function addNote(value='',quote='') {
    while (Object.hasOwn(draft.notes,draft.next) || body.value.includes(marker(draft.next))) draft.next++;
    const id=String(draft.next++);
    draft.notes[id]=value;
    replace(quote+marker(id));
    const input=notes.querySelector('[data-id="'+id+'"] textarea');
    input.focus({preventScroll:true});
    input.scrollIntoView({block:'center'});
  }
  function chooseMemo(row) {
    chooser.hidden=true;
    const quote=row.note.quote?.trim();
    addNote(row.citation,quote?'“'+quote+'”':'');
  }
  function searchSources() {
    const query=$('.ms-sources input').value.trim().toLocaleLowerCase('ko');
    const found=[];
    for (const [i,r] of sourceRows.entries()) {
      if (query && !r.search.includes(query)) continue;
      found.push(`<button data-do="insert" data-i="${i}"><b>${escape(r.title)}</b> · ${r.page}<span>${escape((r.note.quote || r.note.body).slice(0,130))}</span></button>`);
      if (found.length===30) break;
    }
    $('.ms-sources div').innerHTML=found.join('') || '<p>일치하는 연구 메모가 없습니다.</p>';
  }
  function changeStyle() {
    const source={...draft.style};
    for (const el of fontInputs) {
      if (!el.checkValidity()) return el.reportValidity();
      source[el.dataset.font]=el.value;
    }
    const style=styleOf(source);
    if (style.font!==source.font.trim()) return error('글꼴 이름을 확인해 주세요.');
    draft.style=style;
    draft.format='custom';
    format.value='custom';
    field('guide').hidden=true;
    markDirty();
    if (!preview.hidden) edit(false);
  }
  async function fromEvidence(template) {
    if (!await save()) throw new Error('현재 원고를 먼저 저장해 주세요.');
    if (!root.isConnected) throw new Error('원고를 다시 열어 주세요.');
    const next={...blank(),...template,format:draft.format,style:{...draft.style}};
    const result=await store.saveManuscript(room,next);
    index=result.index;
    draft={...next,rev:result.rev};
    display();
    body.setSelectionRange(body.value.indexOf('\n')+1,body.value.indexOf('\n')+1);
    root.scrollIntoView({block:'start'});
    toast('기존 원고를 유지하고 새 원고를 만들었습니다.');
  }
  async function act(button) {
    const op=button.dataset.do, id=button.closest('.ms-note')?.dataset.id;
    if (op==='new' || op==='delete') return switchTo(op);
    if (op==='save') { if (!draft.rev) dirty=true; if (await save()) toast('이 브라우저에 저장됐습니다.'); return; }
    if (op==='settings') {
      settings.hidden=!settings.hidden;
      button.setAttribute('aria-expanded',String(!settings.hidden));
      return;
    }
    if (op==='saveStyle') {
      if (fontInputs.some(input=>!input.reportValidity())) return;
      const name=prompt('저장할 학술지 서식 이름')?.trim();
      if (!name) return;
      const saved={...draft.style,name:name.slice(0,60),id:crypto.randomUUID()};
      const next=[saved,...custom.filter(s=>s.name!==saved.name)];
      await store.put('kv',stylesKey,next);
      custom=next;
      draft.format=saved.id;
      showStyle();
      markDirty();
      return;
    }
    if (op==='preview') return edit(!preview.hidden);
    if (op==='heading') {
      const start=body.value.slice(0,body.selectionStart).lastIndexOf('\n')+1;
      if (body.value.startsWith('## ',start)) replace('',start,start+3);
      else replace('## ',start);
      body.focus();
      return;
    }
    if (op==='note') return addNote();
    if (op==='evidence') return evidence(null,{
      live:()=>root.isConnected,
      insert:cite=>addNote(cite),
      create:fromEvidence
    });
    if (op==='memo') {
      chooser.hidden=!chooser.hidden;
      if (chooser.hidden) return;
      $('.ms-sources div').textContent='메모를 찾는 중…';
      sourceRows=await sources();
      searchSources();
      $('.ms-sources input').focus();
      return;
    }
    if (op==='insert') return chooseMemo(sourceRows[Number(button.dataset.i)]);
    if (op==='relink') return replace(marker(id));
    if (op==='locate') {
      const at=body.value.indexOf(marker(id));
      if (at<0) return updateNotes(true);
      body.focus();
      body.setSelectionRange(at,at+marker(id).length);
      return;
    }
    if (op==='remove') {
      if (!confirm('각주와 본문 속 해당 표시를 모두 삭제할까요?')) return;
      delete draft.notes[id];
      body.value=draft.body=body.value.replaceAll(marker(id),'');
      updateNotes(true);
      markDirty();
      return;
    }
    const doc=compose(draft);
    check(doc);
    errors.textContent='';
    if (op==='copy') toast(await copyDocument(doc) ?
      '서식과 각주 목록을 복사했습니다. 한글에서 원본 서식을 유지해 붙여 넣으세요.' : '일반 텍스트와 각주 목록을 복사했습니다.',5000);
    if (op==='download') await download(doc);
    if (op==='log' && send) send({type:'manuscript',title:doc.title,text:plain(doc,true),source:''},button);
  }
  root.onclick=e=>{
    const button=e.target.closest('button[data-do]');
    if (button) act(button).catch(e=>error(e.message || '다시 시도해 주세요.'));
  };
  root.oninput=e=>{
    const input=e.target;
    if (input===body) {
      draft.body=input.value;
      clearTimeout(updateTimer);
      updateTimer=setTimeout(updateNotes,180);
    } else if (input===title) draft.title=input.value;
    else if (notes.contains(input)) draft.notes[input.closest('[data-id]').dataset.id]=input.value;
    else if (chooser.contains(input)) { searchSources(); return; }
    else return;
    markDirty();
  };
  root.onchange=e=>{
    if (e.target===list) switchTo('open',list.value);
    if (settings.contains(e.target)) changeStyle();
    if (e.target!==format) return;
    const preset=presets().get(format.value);
    if (!preset) {
      settings.hidden=false;
      $('[data-do=settings]').setAttribute('aria-expanded','true');
      return;
    }
    draft.format=format.value;
    draft.style=styleOf(preset);
    showStyle();
    markDirty();
    if (!preview.hidden) edit(false);
  };
  root.onkeydown=e=>{
    if (e.isComposing || !(e.metaKey || e.ctrlKey)) return;
    if (e.key.toLowerCase()==='s') { e.preventDefault(); save(); }
    if (e.altKey && e.key.toLowerCase()==='f' && preview.hidden) { e.preventDefault(); addNote(); }
  };
  const flush=()=>{if (dirty) save();};
  const hidden=()=>{if(document.hidden) flush();};
  const leave=e=>{if (dirty || saving) {flush();e.preventDefault();e.returnValue='';}};
  window.addEventListener('beforeunload',leave);
  window.addEventListener('pagehide',flush);
  document.addEventListener('visibilitychange',hidden);
  const watcher=new MutationObserver(()=>{
    if (root.isConnected || closed) return;
    closed=true;
    clearTimeout(updateTimer);
    flush();
    watcher.disconnect();
    window.removeEventListener('beforeunload',leave);
    window.removeEventListener('pagehide',flush);
    document.removeEventListener('visibilitychange',hidden);
  });
  // Watch only the path to the desk, never the typed text or preview.
  for (let p=root.parentElement;p;p=p.parentElement) watcher.observe(p,{childList:true});
  display();
  if (initial) chooseMemo(initial);
}
