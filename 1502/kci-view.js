// 1502 only. Observe the paper list, not the PDF viewer. The comparison
// never sends article identifiers, selections or topic choices to a server.
import {get,put} from './store.js?v=e03872c7f6';
import {matcher,chooseTopics,mount} from './kci-insights.js?v=e03872c7f6';

const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const focusKey='kci:focus:1';
const button=(title,cls,action)=>{
  const b=document.createElement('button');b.type='button';b.className=cls;b.textContent=title;b.onclick=action;return b;
};
function sheet(host,html) {
  const dialog=document.createElement('dialog');
  dialog.className='sheet case-sheet ki-sheet';
  dialog.innerHTML=html;
  const exit=button('×','ib sheet-x',()=>dialog.close());
  exit.setAttribute('aria-label','닫기');
  dialog.prepend(exit);
  dialog.setAttribute('aria-label',dialog.querySelector('h2').textContent);
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  // Removing the containing paper screen also removes its dialog.
  host.append(dialog);dialog.showModal();
  return dialog;
}
const monthKey=x=>x.y+'-'+String(+x.m).padStart(2,'0');
const monthRx=/^\d{4}-(?:0[1-9]|1[012])$/;
async function readMonth(key,index){
  const check=index.checks?.[key],n=index.months[key];
  if(!monthRx.test(key) || !/^[\da-f]{20}$/.test(check||'') || !Number.isInteger(n))return null;
  const valid=rows=>Array.isArray(rows) && rows.length===n && new Set(rows.map(r=>r?.id)).size===n &&
    rows.every(r=>r?.t && /^ART\d{6,12}$/.test(r.id) && monthKey(r)===key);
  const saved=await get('kv','kci:month:2:'+key).catch(()=>null);
  if(saved?.check===check && valid(saved.rows))return saved.rows;
  if(!navigator.onLine)return null;
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),8000);
  try {
    // A public monthly file is the smallest network unit, regardless of
    // whether the selected month contains one hidden item or none.
    const res=await fetch('./kci/law/'+key+'.json?rev='+check,{credentials:'omit',referrerPolicy:'no-referrer',signal:ctrl.signal});
    if(!res.ok)return null;
    const bytes=await res.arrayBuffer(),digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
    if(Array.from(digest.slice(0,10),n=>n.toString(16).padStart(2,'0')).join('')!==check)return null;
    const rows=JSON.parse(new TextDecoder().decode(bytes));
    return valid(rows)?rows:null;
  } finally {clearTimeout(timer);}
}

async function compareHere(host){
  const panel=sheet(host,'<h2>숨김 분석</h2><div class="ki-body"><p role="status">발행월을 확인하고 있습니다…</p></div>');
  const root=panel.querySelector('.ki-body');
  try{
    const [index,flags,pending,local]=await Promise.all(['kci:months:2','kciHidden','kciHiddenQ','kci:extra:1'].map(k=>get('kv',k)));
    if(!panel.isConnected || !panel.open)return;
    if(!index?.months)throw Error('archive');
    const extra=new Map(Array.isArray(local)?local:[]);
    const keys=[...Object.keys(index.months).filter(k=>index.months[k]>0),...extra.keys()];
    const today=new Date(Date.now()+9*3600000).toISOString().slice(0,7);
    const hidden=id=>{
      const a=flags?.[id],b=pending?.[id];
      return (b && (!a||b.at>=a.at)?b:a)?.on===true;
    };
    await mount(root,{keys,today,hidden,esc,cached:!navigator.onLine,load:async key=>{
      const list=index.months[key]>0?await readMonth(key,index):[];
      return list?.concat(extra.get(key)||[]);
    }});
  } catch {
    if(root.isConnected)root.textContent='기기에 저장된 목록을 확인할 수 없습니다. 연결 후 논문 찾기를 다시 열어 주세요.';
  }
}

function filterTopics(section,match){
  const field=section.querySelector('.kci-filter select:last-of-type');
  if(field?.value!=='fav')return;
  const list=section.querySelector('.kci-list');
  if(!list)return;
  list.querySelector('.ki-empty')?.remove();
  let header,shown=0,group=0;
  function finish(){
    if(!header)return;
    header.hidden=!group;
    header.textContent=header.dataset.month+' · 현재 목록에서 관심 주제 '+group+'편';
  }
  for(const el of [...list.children]){
    if(el.classList.contains('kci-month')){
      finish();header=el;group=0;
      header.dataset.month ||= header.textContent.split(' · ')[0];
    }
    const title=el.querySelector('[data-kci] b');
    if(!title)continue;
    const text=Array.from(title.childNodes).filter(n=>n.nodeType===3).map(n=>n.data).join('');
    el.hidden=!!text && !match({t:text});
    if(!el.hidden){shown++;group++;}
  }
  finish();
  if(!shown && list.querySelector('[data-kci]')){
    const tip=document.createElement('p');tip.className='none ki-empty';
    tip.textContent=list.querySelector('.kci-more')?'현재 목록에서 일치하는 제목이 없습니다. 더 보기를 누르거나 법학 전 분야를 선택하세요.':'일치하는 제목이 없습니다. 법학 전 분야에서 확인하세요.';
    list.prepend(tip);
  }
}

async function toolsFor(section) {
  const head=section.querySelector(':scope > .list-h');
  if(!head || head.querySelector('.ki-tools') || !window.HTMLDialogElement?.prototype.showModal)return;
  const tools=document.createElement('div');tools.className='ki-tools';head.append(tools);
  let value;
  try {value=await get('kv',focusKey);}catch{}
  if(!head.isConnected)return;
  filterTopics(section,matcher(value));
  tools.append(button('주제 설정','ki-edit',()=>chooseTopics(value,{
    sheet:html=>sheet(section,html),esc,apply:async(next,panel)=>{
      await put('kv',focusKey,next);
      if(!panel.isConnected || !panel.open)return;
      value=next;panel.close();
      filterTopics(section,matcher(next));
    }
  })),button('숨김 분석','ki-open',()=>compareHere(section)));
}

// Work with the original shortcuts only. A preview or journal search
// never counts as a file, and no bookmark identifier leaves this page.
function favoriteFilter(section){
  const head=section.querySelector(':scope > .list-h');
  if(!head || head.querySelector('.ki-check'))return;
  const list=section.querySelector('.pp-favl');if(!list)return;
  let only=false;
  const update=()=>{
    let n=0;
    for(const row of list.querySelectorAll('.kci-item')){
      const label=row.querySelector('.pp-direct a')?.textContent.trim();
      row.hidden=only && !['KCI 원문','학회 PDF','학회 HWP','PDF','권호 PDF'].includes(label);
      if(!row.hidden)n++;
    }
    b.textContent=only?'모두 표시 · 원문 '+n+'편':'원문 모아보기';
    b.setAttribute('aria-pressed',String(only));
    const tip=list.querySelector('.ki-empty');
    if(only && !n && !tip){
      const message=document.createElement('p');message.className='none ki-empty';
      message.textContent='현재 표시된 즐겨찾기에 확인된 원문 경로가 없습니다.';list.prepend(message);
    } else if(!only || n)tip?.remove();
  };
  const b=button('원문 모아보기','ki-check',()=>{only=!only;update();});
  b.setAttribute('aria-pressed','false');head.append(b);
  const obs=new MutationObserver(changes=>{
    if(only && changes.some(e=>e.target.closest('.pp-direct') ||
      [...e.addedNodes,...e.removedNodes].some(n=>n.matches?.('.kci-item'))))update();
  });
  obs.observe(list,{childList:true,subtree:true});
}

// Attach after the original list is drawn. Never monitor a reader's text layer.
let content,body,home;
const listObserver=new MutationObserver(refresh);
function refresh(){
  if(!home?.isConnected)return;
  const section=home.querySelector('.kci-new'),favorites=home.querySelector('.pp-favs');
  if(section)toolsFor(section);
  if(favorites)favoriteFilter(favorites);
}
function paperScreen(){
  listObserver.disconnect();home=body?.querySelector(':scope > .pp-home');
  if(!home)return;
  for(const s of home.querySelectorAll('.kci-new,.pp-favs'))listObserver.observe(s,{childList:true});
  refresh();
}
const paperObserver=new MutationObserver(paperScreen);
function mainScreen(){
  const next=content?.querySelector(':scope > .pp-body');
  if(next===body)return;
  paperObserver.disconnect();body=next;
  if(body)paperObserver.observe(body,{childList:true});
  paperScreen();
}
const mainObserver=new MutationObserver(mainScreen);
// Different publishers have the same Korean journal name. Restrict links
// to titles and issuers confirmed in the public issue catalogue.
const journals={
  '001290':['미국헌법연구','미국헌법학회','acla'],
  '001436':['세계헌법연구','세계헌법학회한국학회','kaiacl'],
  '001305':['법학연구','한국법학회','koreanlaw'],
  '002101':['법학연구','법학연구원','ils'],
  'SER000001109':['환경법과 정책','비교법학연구소','cls'],
  'SER000010754':['강원법학','비교법학연구소','cls']
};
const norm=str=>String(str||'').replace(/\s/g,'');
function societyOf(issues,id,title,pub){
  if(!Array.isArray(issues) || !/^ART\d{9}$/.test(id))return;
  const matches=issues.filter(x=>x?.ids?.includes?.(id));
  if(matches.length!==1)return;
  const item=matches[0],site=Object.hasOwn(journals,item.sere)&&journals[item.sere];
  if(!site || norm(site[0])!==norm(title) || norm(item.j)!==norm(title) || norm(site[1])!==norm(pub))return;
  const host=site[2],name=host==='ils'?'연세대 법학연구원':host==='cls'?'강원대 비교법학연구소':site[1];
  const entry=host==='koreanlaw'?'AC0000000011':'';
  return {name,host,href:'https://'+host+'.jams.or.kr/co/com/EgovMenu.kci?accnId='+entry+'&s_MenuId=MENU-000000000051000&s_url=%2Fpo%2Fsearch%2FpoArtiSear.kci'};
}
let tables;
async function addSociety(box){
  const journal=box.querySelector('[data-jn]'),links=box.querySelector('.cs-src .cs-links'),anchor=box.querySelector('.cs-kci a');
  if(!journal || !links || !anchor || box.dataset.kiLookup || !navigator.onLine)return;
  const {jn,jp}=journal.dataset;
  if(!Object.values(journals).some(([j])=>norm(j)===norm(jn)))return;
  const id=new URL(anchor.href).searchParams.get('sereArticleSearchBean.artiId');
  if(!/^ART\d{9}$/.test(id))return;
  box.dataset.kiLookup='1';
  try {
    // Fetch public tables only. No title, identifier or user-specific query is sent.
    tables ||= Promise.all(['issues','sources'].map(async name=>{
      const r=await fetch('./kci/'+name+'.json',{credentials:'omit',referrerPolicy:'no-referrer'});
      if(!r.ok)throw Error('unavailable');
      return r.json();
    }));
    const [issues,sources]=await tables;
    if(!links.isConnected)return;
    const match=societyOf(issues,id,jn,jp);if(!match)return;
    const a=document.createElement('a');
    a.className='cs-link';a.href=match.href;a.rel='noopener noreferrer';a.target='_blank';
    a.textContent=match.name+' 검색';
    const record=sources?.jams?.[id];
    if(Array.isArray(record) && record[0]===match.host && /^INS\d{9}$/.test(record[1]) &&
        /^SJ\d{10}$/.test(record[2]) && /^SER\d{9}$/.test(record[3]) && /^\d{1,3}$/.test(record[4])){
      const [host,soceId,artiId,sereId,submCnt,format]=record;
      a.href='https://'+host+'.jams.or.kr/po/volisse/sjPubsArtiPopView.kci?'+new URLSearchParams({soceId,artiId,sereId,submCnt});
      a.textContent=match.name+(format==='pdf'?' · PDF 첨부':format==='hwp'?' · HWP 첨부':' · 논문 상세');
    }
    links.prepend(a);
  } catch {tables=null;}
}

function connect(){
  const paper=document.querySelector('.sheet.paper-sheet');
  if(paper)addSociety(paper);
  if(document.querySelector('.lock-wrap,.gate')){
    document.querySelectorAll('dialog.ki-sheet[open]').forEach(el=>el.close());
  }
  const next=document.querySelector('main.main > .content');
  if(next===content)return;
  mainObserver.disconnect();content=next;
  if(content)mainObserver.observe(content,{childList:true});
  mainScreen();
}
if(location.pathname.startsWith('/1502/')){
  new MutationObserver(connect).observe(document.body,{childList:true});
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)document.querySelectorAll('dialog.ki-sheet[open]').forEach(el=>el.close());
  });
  connect();
}
