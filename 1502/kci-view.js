// 1502 only. Observe the paper list, not the PDF viewer. The comparison
// never sends article identifiers, selections or topic choices to a server.
import {get,put} from './store.js';
import {I} from './app.js';
import {matcher,chooseTopics,mount} from './kci-insights.js';

const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const focusKey='kci:focus:1';
const button=(title,cls,action)=>{
  const b=document.createElement('button');b.type='button';b.className=cls;b.textContent=title;b.onclick=action;return b;
};
function sheet(host,html) {
  const dialog=document.createElement('dialog');
  dialog.className='sheet case-sheet ki-sheet';
  dialog.innerHTML=html;
  const exit=button('','ib sheet-x',()=>dialog.close());
  exit.innerHTML=I.close;exit.setAttribute('aria-label','닫기');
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

// the papers set aside (not the judgments, kept in the same place): what this device knows of them, and what it has not sent yet
async function hiddenIds(){
  const [flags,pending]=await Promise.all(['kciHidden','kciHiddenQ'].map(k=>get('kv',k)));
  return new Set(Object.keys({...flags,...pending}).filter(id=>/^ART/.test(id)).filter(id=>{
    const a=flags?.[id],b=pending?.[id];
    return (b && (!a||b.at>=a.at)?b:a)?.on===true;
  }));
}
async function compareHere(host){
  const panel=sheet(host,'<div class="cs-head"><h2>숨김 분석</h2></div><div class="ki-body"><p role="status">발행월을 확인하고 있습니다…</p></div>');
  const root=panel.querySelector('.ki-body');
  try{
    const [index,ids]=await Promise.all([get('kv','kci:months:2'),hiddenIds()]);
    if(!panel.isConnected || !panel.open)return;
    if(!index?.months)throw Error('archive');
    const keys=Object.keys(index.months).filter(k=>index.months[k]>0);
    const today=new Date(Date.now()+9*3600000).toISOString().slice(0,7);
    await mount(root,{keys,today,hidden:id=>ids.has(id),esc,cached:!navigator.onLine,load:key=>readMonth(key,index)});
  } catch {
    if(root.isConnected)root.textContent='기기에 저장된 목록을 확인할 수 없습니다. 연결 후 논문 검색을 다시 열어 주세요.';
  }
}

// (the words of these two are in every criminal judgment)
const CRIMINAL=['수사·형사절차','범죄·교정·피해자'];
// Apply the local choices to the source records before the first page is
// drawn. No DOM title extraction, and no work on reader or search results.
export async function topicSettings() {
  let value = await get('kv',focusKey);
  const settings = {
    match: matcher(value),
    judged: matcher(value,CRIMINAL),
    attach(section, refresh) {
      const head=section.querySelector(':scope > .kci-filter');
      if(!head || !window.HTMLDialogElement?.prototype.showModal)return;
      const tools=document.createElement('div');tools.className='ki-tools';head.append(tools);
      tools.append(button('관심 분야 고치기','ki-edit',async()=>{
        const box=chooseTopics(value,{
          sheet:html=>sheet(section,html),esc,apply:async(next,panel)=>{
            await put('kv',focusKey,next);
            if(!section.isConnected)return;
            value=next;settings.match=matcher(next);
            if(panel.open)panel.close();
            refresh();
          }
        }),n=(await hiddenIds().catch(()=>new Set())).size;
        if(n)box.querySelector('.ki-body').append(button('숨김 분석 ›','ki-open',()=>compareHere(section)));
      }));
    }
  };
  return settings;
}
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
}
if(location.pathname.startsWith('/1502/')){
  new MutationObserver(connect).observe(document.body,{childList:true});
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)document.querySelectorAll('dialog.ki-sheet[open]').forEach(el=>el.close());
  });
  connect();
}
