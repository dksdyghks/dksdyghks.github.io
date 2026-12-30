import {collect} from './transport.js?v=4';
import {saveProgress,restoreProgress} from './resume.js?v=4';
import {splitReply} from './compare.js?v=2';
import {size,maximum,sections,review,combine,comparePart} from './manuscript.js?v=2';
const $=id=>document.getElementById(id);
const e=(tag,text,cls)=>{const el=document.createElement(tag);if(text!=null)el.textContent=text;if(cls)el.className=cls;return el;};
const click=(id,fn)=>$(id).addEventListener('click',fn);
const field=$('source');
const ticket=/^#pc=(\d{4,5})\.([a-zA-Z0-9_-]{43})$/.exec(location.hash);
if(location.hash) history.replaceState(null,'',location.pathname);
const base=ticket&&+ticket[1]>=1024&&+ticket[1]<=65535?'http://127.0.0.1:'+ticket[1]:'';
let version=5,session='', mode='edit', job=null, controller=null, tab='final';
const editing=()=>mode==='edit';
// The connecting program is a Windows one: elsewhere there is only the example to look at.
document.body.classList.toggle('away',!base&&!/Windows/.test(navigator.userAgent));
const other=x=>x==='Claude'?'GPT':'Claude';
const order=(j,i)=>i%2===0?j.first:other(j.first);
const ex='선거관리위원회의 독립성을 보장하는 것은 매우 중요한 의미를 가진다. 그러나 선거관리위원회의 독립성이 보장된다는 것이 선거관리위원회의 모든 활동에 대하여 외부의 통제가 배제되어야 한다는 것을 의미하는 것은 아니다.';
const issue='선거관리위원회의 독립성과 외부 통제는 어떤 기준으로 조화시킬 수 있는가?';
const draft1='선거관리위원회의 독립성은 보장되어야 한다. 그러나 그 독립성을 이유로 외부의 통제를 전면적으로 배제할 수는 없다.';
const draft2='선거관리위원회의 독립성은 보장되어야 한다. 그러나 그 독립성을 보장한다고 하여 위원회의 모든 활동에 대한 외부의 통제가 배제되어야 한다고 볼 수는 없다.';
const draft3='선거관리위원회의 독립성을 보장하는 일은 중요하다. 다만, 위원회의 독립성을 보장한다고 하여 그 모든 활동에 대한 외부의 통제가 배제되어야 하는 것은 아니다.';
const mock=[
 '첫 문장의 추상적인 표현을 줄이고 둘째 문장에서는 반복되는 기관명을 덜었습니다.\n<<<수정문>>>\n'+draft1,
 '‘중요하다’를 ‘보장되어야 한다’로 바꾸면 평가가 당위로 바뀝니다. ‘모든 활동’이라는 범위도 원문에 남길 이유가 있습니다.',
 '통제의 범위를 다시 명시했습니다. 다만 첫 문장은 간결하게 두었습니다.\n<<<수정문>>>\n'+draft2,
 '첫 문장은 필자의 평가를 살려 ‘중요하다’로 마쳤습니다. 둘째 문장은 앞선 판단의 범위를 한정하므로 ‘다만’으로 이었습니다.\n<<<수정문>>>\n'+draft3
];
const debateExample=[
 '우선 통제가 선거관리의 개별 판단에 영향을 미칠 수 있는지를 기준으로 삼을 필요가 있습니다. 결정을 내리기도 전에 그 내용을 바꾸라고 요구할 수 있다면 독립성을 해칠 우려가 있습니다.',
 '시점만으로는 구별하기 어렵습니다. 사후에 이루어지는 조사도 다음 선거에서의 판단을 위축시킬 수 있습니다. 통제 기관이 요구할 수 있는 조치의 내용도 보아야 합니다.',
 '그 점은 수긍합니다. 그래서 판단의 시점과 함께 그 요구에 따르지 않았을 때 어떤 불이익이 있는지도 살펴야 한다고 봅니다.',
 '통제가 개별 판단에 미치는 실질적인 영향을 살펴야 한다는 점에는 의견이 같습니다. 다만 불이익이 명시되지 않은 경우에 그 영향을 어떻게 확인할지는 여전히 쟁점입니다.'
];
function connection(status='PC 연결'){
 $('state').textContent=session?'PC 연결됨 · v'+version:status;
 $('connect').classList.toggle('linked',!!session);
}
function showLink(s){
 $('connectInfo').textContent=s||(session?'이 탭과 PC가 연결됐습니다. API 키의 유효성은 실제 요청 때 확인합니다.':'키를 입력한 PC 프로그램에서 이 페이지를 열어 주세요.');
 $('link').showModal();
}
async function send(path, payload, key, signal){
 const res=await fetch(base+path,{method:'POST',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store',targetAddressSpace:'loopback',headers:{'Content-Type':'application/json','Authorization':'Bearer '+key},body:JSON.stringify(payload),signal});
 const data=await res.json();
 if(!res.ok){
  if(res.status===401){session='';connection('다시 연결');}
  const error=new Error(data.error||'PC 연결을 확인해 주세요.');
  error.status=res.status;
  error.reason=data.reason;
  error.raiseLimit=data.raiseLimit===true;
  if(version<3&&/^Claude 답변이 끝나지 않았습니다/.test(error.message)){
   error.reason='old-claude';
   error.message='PC 프로그램 v'+version+'에서 Claude가 답변을 마치지 못했습니다. 이 버전은 중단 사유를 알려주지 않습니다. 기록을 저장한 뒤 v5에서 불러오세요.';
  }
  throw error;
 }
 return data;
}
async function pair(){
 if(!base||window.top!==window)return;
 connection('연결 중');$('begin').disabled=true;
 try{
  const data=await send('/connect',{},ticket[2],AbortSignal.timeout(60000));
  if(!/^[a-zA-Z0-9_-]{43}$/.test(data.session))throw new Error('연결 응답을 확인할 수 없습니다.');
  if(!(data.version>1))throw new Error('이 PC 프로그램은 오래되어 쓸 수 없습니다. v5를 받아 실행해 주세요.');
  session=data.session;version=data.version;if(version<3&&$('total').value==='10')$('total').value='4';rounds();connection();options();count();
 }catch(err){connection('다시 연결');showLink(err instanceof TypeError||err.name==='TimeoutError'?'PC 프로그램이 켜져 있는지, 브라우저에서 이 PC와의 연결을 허용했는지 확인하세요.':err.message);}
 finally{$('begin').disabled=false;ticket[2]='';}
}
function options(){
 const first=$('first').value, total=+$('total').value;
 const label=who=>$(who.toLowerCase()).selectedOptions[0].textContent;
 $('retention').hidden=$('claude').value!=='claude-fable-5-2';
 $('upgrade').hidden=version>=5;
 $('upgradeNote').textContent=version<3?'PC 프로그램 v'+version+'은 10회 교정과 응답 중단 사유 확인을 지원하지 않습니다.':'PC 프로그램 v'+version+'로 연결됐습니다. v5에서는 추가 승인 없이 모든 구간을 이어서 처리합니다.';
 rounds();
 plan();
 $('models').replaceChildren(e('i',null,'dot '+(first==='GPT'?'g':'c')),label(first),e('span','→'),e('i',null,'dot '+(first==='GPT'?'c':'g')),label(other(first)));
 return {first,total,gpt:$('gpt').value,claude:$('claude').value};
}
let editRounds='10', debateRounds='4';
function rounds(){
 $('ten').disabled=$('ten').hidden=!editing()||version<3;
 $('roundsInfo').hidden=!editing()||$('total').value!=='10';
}
$('total').addEventListener('change',rounds);
function choose(m){
 if(m!==mode){
  if(editing())editRounds=$('total').value;
  else debateRounds=$('total').value;
  $('total').value=m==='edit'?(version>=3?editRounds:editRounds==='10'?'4':editRounds):debateRounds;
 }
 mode=m;
 rounds();
 for(const item of ['edit','debate'])$(item).setAttribute('aria-pressed',String(m===item));
 $('heading').textContent=editing()?'문체 다듬기':'자유 토론';
 document.title=$('heading').textContent+' · 0128';
 $('lead').textContent=editing()?'GPT와 Claude가 원고를 번갈아 읽고 수정안을 함께 다듬습니다.':'두 모델이 상대방의 논거를 검토하고 남은 쟁점을 정리합니다.';
 field.placeholder=editing()?'다듬을 원고를 붙여 넣으세요.':'두 모델이 논의할 주제를 입력하세요.';
 $('note').placeholder=editing()?'예) 원문의 문단 구성을 유지하고 번역투만 고쳐 주세요.':'예) 반론을 먼저 다루고 필요한 자료를 끝에 정리해 주세요.';
 $('action').textContent=editing()?'다듬기 시작':'토론 시작';
 plan();
}
function plan(){
 const length=size(field.value),total=+$('total').value;
 const parts=length<=maximum?Math.max(1,sections(field.value).length):0;
 const calls=parts*total;
 $('guidance').textContent=editing()?(total===10?'독립 초안 2편 · 교차 검토 · 최종 교정':'공법학 논문 문체 적용'):'입론 · 반론 · 재반론 · 정리';
 $('calls').textContent=calls?'총 '+calls+'회':'';
 $('count').textContent=length.toLocaleString('ko-KR')+' / 100,000';
 $('plan').hidden=parts<=1;
 $('plan').textContent=parts+'개 구간으로 나눠 각 '+total+'회씩 '+(editing()?'교정한 뒤 하나로 합칩니다.':'별도로 토론합니다.')+
  (version<5&&calls>40?' 이 버전은 40회에서 멈출 수 있습니다. 시작 전에 v5로 교체하세요.':'');
}
function count(){
 plan();
 $('inputError').textContent=size(field.value)>maximum?'원문은 최대 100,000자까지 입력할 수 있습니다.':'';
 $('example').hidden=!!field.value;$('clear').hidden=!field.value;
}
// What was typed and what the two have said stay on this device, one record, until they are cleared.
const slot='0128-desk';
let asked=false; // the input screen was gone back to here, and nothing typed in it since
const mine=()=>job&&!job.sample?job:{mode,source:field.value,note:$('note').value,first:$('first').value,total:+$('total').value,replies:[]};
function keep(){
 const j=mine();
 try{
  if(j.source||j.note)localStorage.setItem(slot,saveProgress(j,$('gpt').value,$('claude').value));
  else localStorage.removeItem(slot);
 }catch{}
}
// Whether this tab holds what that record does not: there was no room for it, or another tab wrote its own over it
function unkept(){
 const {source,note,replies}=mine();
 if(!source&&!note)return false;
 try{
  const kept=JSON.parse(localStorage.getItem(slot));
  return kept.source!==source||kept.note.trim()!==note.trim()||kept.replies.length<replies.length;
 }catch{return true;}
}
function reopen(){
 try{
  const kept=JSON.parse(localStorage.getItem(slot));
  if(!kept)return;
  back();fill(kept);
  if(kept.replies.length)show({...kept,parts:sections(kept.source),sample:false});
 }catch{back();}
}
function fill(saved){
 choose(saved.mode);
 for(const id of ['gpt','claude','first','total'])if(Array.from($(id).options).some(o=>o.value===String(saved[id])))$(id).value=String(saved[id]);
 field.value=saved.source;$('note').value=saved.note;
 extra(!!saved.note);options();count();
}
function show(j){
 job=j;
 $('start').hidden=true;$('work').hidden=false;$('discussion').open=true;
 window.scrollTo(0,0);warn('');present();
}
// What to do once the PC is lost
const again=()=>unkept()?'먼저 ‘기록 저장’을 누르세요. PC 프로그램에서 토론실을 다시 연 뒤 ‘기록 불러오기’로 이어갈 수 있습니다.':'PC 프로그램에서 토론실을 다시 열면 여기서부터 이어집니다.';
function extra(open){$('note').hidden=!open;$('add').textContent=open?'− 요청 사항':$('note').value.trim()?'＋ 요청 사항 있음':'＋ 요청 사항';$('add').setAttribute('aria-expanded',String(open));}
function warn(s){$('notice').textContent=s;}
function refreshDraft(){
 const list=job.review;
 job.draft=combine(list);
 const checks=list.flatMap((p,i)=>{
  const flags=p.keep?['원문 선택']:p.flags;
  return flags.length?[(list.length>1?(i+1)+'구간　':'')+flags.join(' · ')]:[];
 });
 $('checks').textContent=checks.length?'저자 확인\n'+checks.join('\n'):'';
}
function showComparison(a,p,i){
 const header=e('div',null,'choice bar'),body=e('div');
 header.append(e('span',job.parts.length>1?(i+1)+'구간':'교정안'),e('span',null,'spacer'));
 const button=e('button',null,'quiet');
 function reflect(){
  button.textContent=p.keep?'수정안 다시 사용':'원문 유지';
  button.setAttribute('aria-pressed',String(p.keep));
  body.classList.toggle('kept',p.keep);
 }
 if(p.valid&&p.source!==p.draft){
  reflect();
  button.addEventListener('click',()=>{p.keep=!p.keep;reflect();refreshDraft();keep();});
  header.append(button);
 }else header.append(e('small',p.valid?'변경 없음':'수정문을 구분할 수 없어 원문 유지'));
 const edits=comparePart(p.source,p.draft);
 for(const [title,omit] of [['원문','ins'],['수정안','del']]){
  const block=e('div');
  for(const [t,s] of edits)if(t!==omit)block.append(e(t,s));
  body.append(e('h3',title,'compare-title'),block);
 }
 a.append(header,body);
}
function view(name){
 tab=name;
 for(const k of ['original','diff','final'])$(k).setAttribute('aria-pressed',String(name===k));
 const a=$('reading');
 if(name==='diff'){
  a.replaceChildren();
  job.review.forEach((p,i)=>showComparison(a,p,i));
 }else a.textContent=name==='final'?job.draft:job.source;
 $('copy').textContent=name==='original'?'원문 복사':'수정문 복사';
}
const stages=['독립 초안 A','독립 초안 B','B안 법적 의미 검토','A안 논증 검토','두 안 통합','반론·논리 점검','논증 보완','문체 검토','인용·각주 대조와 재교정','최종 교정'];
function showInterim(j){
 const parent=$('fallback');
 parent.hidden=true; parent.open=false;$('partial').textContent='';
 if(j.mode!=='edit'||!j.replies.length||j.sample||controller||j.replies.length>=j.parts.length*j.total)return;
 const original=[],pending=[];
 let drafts=0;
 const text=j.parts.map((p,i)=>{
  const turns=j.replies.slice(i*j.total,(i+1)*j.total);
  let draft='';
  for(let k=turns.length-1;k>=0;k--){
   draft=splitReply(turns[k].text).draft;
   if(draft){if(k!==j.total-1)pending.push(i+1);drafts++;break;}
  }
  if(!draft)original.push(i+1);
  return p.prefix+(draft||p.source)+p.suffix;
 }).join('');
 if(!drafts)return;
 $('fallbackInfo').textContent=['완료된 답변에서 가져온 중간본입니다.',pending.length?'검토 중인 구간 '+pending.join(', '):'',original.length?'원문을 유지한 구간 '+original.join(', '):''].filter(Boolean).join(' · ');
 $('partial').textContent=text;$('copyPartial').textContent='중간본 복사';
 parent.hidden=false;
}
function present(){
 const j=job,edit=j.mode==='edit',n=j.replies.length,all=j.total*j.parts.length,finished=n===all;
 const label=i=>edit&&j.total===10?stages[i]:edit?j.total===6&&i===1?'논증 검토':j.total===6&&i===3?'문체·누락 검토':i===0?'초안':i===j.total-1?'최종 교정':i%2?'비평':'재수정':i===0?'입론':i===j.total-1?'정리':i===1?'반론':'재반론';
 const title=edit?'문체 다듬기':'자유 토론';
 const section=i=>j.parts.length===1?'':(Math.floor(i/j.total)+1)+'/'+j.parts.length+'구간 · ';
 $('workTitle').textContent=j.sample?'결과 예시 · '+title:title;
 $('progress').textContent=j.sample?'4회 예시입니다. API를 사용하지 않았습니다.':finished?'총 '+n+'회 발언을 마쳤습니다.':section(n)+(n+1)+' / '+all+'　'+order(j,n)+' · '+label(n%j.total)+(controller?' 작성 중…':' 대기 중');
 const start=finished?all-j.total:n-n%j.total;
 $('track').replaceChildren(...Array.from({length:j.total},(_,k)=>{
  const i=start+k;
  return e('i',null,i<n||controller&&i===n?(order(j,i)==='GPT'?'g':'c')+(i===n?' wait':''):'');
 }));
 const usage=j.replies.reduce((a,r)=>[a[0]+r.input,a[1]+r.output],[0,0]);
 $('usage').textContent=n&&!j.sample?'입력 '+usage[0].toLocaleString()+' · 출력 '+usage[1].toLocaleString()+' 토큰':'';
 $('operate').hidden=j.sample;$('back').disabled=$('fresh').disabled=!!controller;
 $('stop').hidden=!controller;$('retry').hidden=!!controller||finished;
 $('first').disabled=$('total').disabled=!j.sample;
 $('config').disabled=!!controller||!!j.pending;
 $('retry').textContent=j.pending?'결과 다시 확인':j.raiseFor&&j.raiseFor===$('claude').value?'한도 늘려 이어서 진행':'이어서 진행';
 const paused=!controller&&!finished&&!j.sample;
 const allowOpus=paused&&!!session&&!j.pending&&order(j,n)==='Claude'&&
  $('claude').value==='claude-fable-5-2'&&j.canUseOpus;
 const upgrade=paused&&version<5;
 $('recovery').hidden=!(allowOpus||upgrade);
 $('getLatest').hidden=!upgrade;
 $('opusOnce').hidden=!allowOpus;
 showInterim(j);
 $('download').textContent='기록 저장';
 const log=$('turns');
 if(j.displayed===undefined){
  j.displayed=0;
  const a=e('article');
  if(size(j.source)>250){
   const d=e('details',null,'source-fold');
   d.append(e('summary',(edit?'원문':'논제')+' 보기 · '+size(j.source).toLocaleString('ko-KR')+'자'),e('p',j.source));
   a.append(d);
  }else a.append(e('h3',edit?'원문':'논제'),e('p',j.source));
  if(j.note)a.append(e('p','요청 사항　'+j.note));
  log.replaceChildren(a);
  $('record').textContent=edit?'교정 과정':'토론 내용';
  $('result').hidden=true;
 }
 while(j.displayed<n){
  const i=j.displayed++,r=j.replies[i],stage=label(i%j.total);
  const block=e('article'),h=e('h3');
  h.append(e('i',null,'dot '+(r.who==='GPT'?'g':'c')),r.who,e('small',section(i)+stage),e('span',null,'spacer'),e('small',r.model));
  const parsed=edit?splitReply(r.text):{note:r.text,draft:''};
  block.append(h,e('p',parsed.note));
  if(parsed.draft){
   const d=e('details');d.append(e('summary',stage+' 전문'),e('p',parsed.draft));block.append(d);
  }
  log.append(block);
 }
 if(finished&&edit&&!j.review){
  j.review=review(j.parts,j.replies,j.total);
  for(const i of j.keeps??[])j.review[i].keep=true;
  refreshDraft();
  $('result').hidden=false;
  view('final');
  $('discussion').open=false;
 }
}
// Poll only this PC. A progress check never initiates a provider request.
async function requestTurn(payload,who,signal){
 const clock=$('elapsed'),start=Date.now();
 let received=-1,pending=false,done=false,lastCheck=0,recovering=false;
 const tick=()=>{
  const elapsed=Math.floor((Date.now()-start)/1000);
  if(version===3&&who==='Claude'&&!pending&&elapsed-lastCheck>=4){
   pending=true;lastCheck=elapsed;
   send('/status',{},session,AbortSignal.timeout(3500)).then(d=>{
    if(!done&&d.busy&&Number.isInteger(d.received))received=d.received;
   }).catch(()=>{}).finally(()=>{pending=false;});
  }
  const phase=recovering?'PC에서 결과 다시 확인 중 · API 재요청 없음':received<0?'응답 대기 중':received===0?'응답 시작 · 본문 대기 중':'본문 '+received.toLocaleString('ko-KR')+'자 수신 중';
  clock.textContent=Math.floor(elapsed/60)+'분 '+(elapsed%60)+'초 · '+phase;
 };
 clock.hidden=false;tick();
 const timer=setInterval(tick,1000);
 try{
  if(version>=4){
   const key=session;
   return await collect(job,payload,(path,body,timeout)=>send(path,body,key,timeout),signal,
    (n,retry)=>{received=Number.isInteger(n)?n:-1;recovering=retry;tick();});
  }
  return await send('/turn',payload,session,signal);
 }
 finally{done=true;clearInterval(timer);clock.hidden=true;clock.textContent='';}
}
async function proceed(opusOnce=false){
 if(controller||!job||job.sample)return;
 if(!session){showLink();return;}
 const j=job;
 const active=controller=new AbortController();
 warn('');present();
 try{
  while(j.replies.length<j.parts.length*j.total){
   const i=Math.floor(j.replies.length/j.total);
   const {source,before,after}=j.parts[i];
   const prior=j.replies.slice(i*j.total).map(r=>r.text);
   const who=order(j,j.replies.length);
   const claude=opusOnce===true&&who==='Claude'?'claude-opus-5-6':$('claude').value;
   opusOnce=false;
   if(!j.pending)j.requestModel=claude;
   const raise=version>=3&&who==='Claude'&&j.raiseFor===claude;
   const data=await requestTurn({mode:j.mode,first:j.first,total:j.total,source,note:j.note,prior,
    ...(j.parts.length>1?{before,after}:{}),...(raise?{raiseLimit:true}:{}),
    gpt:$('gpt').value,claude},who,active.signal);
   if(active.signal.aborted)throw active.signal.reason;
   if(!data.text||data.who!==order(j,j.replies.length))throw new Error('발언 순서를 확인할 수 없어 멈췄습니다.');
   j.raiseFor='';j.canUseOpus=false;connection();j.replies.push(data);keep();
   if(j.replies.length<j.parts.length*j.total)present();
  }
 }catch(err){
  j.canUseOpus=!active.signal.aborted&&j.requestModel==='claude-fable-5-2'&&(
   ['old-claude','max_tokens','stream','upstream','server_timeout','http_500','http_503','http_529'].includes(err.reason)||
   version===3&&/max_tokens|도중에 끊겼습니다|서버가 혼잡/.test(err.message));
  if(err.raiseLimit===true&&order(j,j.replies.length)==='Claude')j.raiseFor=j.requestModel;
  if(err.raiseLimit===false&&j.raiseFor===j.requestModel)j.raiseFor='';
  if(err instanceof TypeError&&!active.signal.aborted)checkLink();
  warn(active.signal.aborted?'중단했습니다. 이미 보낸 요청에는 비용이 들 수 있습니다.':err instanceof TypeError?'PC가 응답하지 않습니다. '+again():err.message);
 }finally{controller=null;present();}
}
function start(sample){
 if(controller)return;
 const source=sample?(editing()?ex:issue):field.value;
 if(size(source)>maximum){count();return;}
 if(!source.trim()){$('inputError').textContent=editing()?'다듬을 원문을 입력하세요.':'토론할 주제를 입력하세요.';field.focus();return;}
 if(!sample&&!session){showLink('아직 연결되지 않았습니다. '+(unkept()?'원고를 복사한 뒤 PC 프로그램에서 토론실을 열어 주세요.':'PC 프로그램에서 토론실을 열면 이 글이 그대로 이어집니다.'));return;}
 if(!sample&&/sk-[a-zA-Z0-9_-]{16,}/.test(source+$('note').value)){$('inputError').textContent='API 키로 보이는 부분을 지운 뒤 다시 시도하세요.';return;}
 const setup=options();
 const parts=sections(source);
 if(!sample&&setup.total===10&&(version<3||!editing())){showLink('10회 원고 교정에는 PC 프로그램 v5를 사용해 주세요.');return;}
 const j={...setup,mode,source,parts,note:sample?'':$('note').value.trim(),sample,replies:[]};
 if(sample){
  j.total=4;j.first='GPT';
  j.replies=(editing()?mock:debateExample).map((text,i)=>({who:order(j,i),model:'예시',text,input:0,output:0}));
 }
 show(j);$('workTitle').focus();
 if(!sample)proceed();
}
function back(clear){
 if(controller)return;
 if(clear){field.value=$('note').value='';extra(false);count();}
 job=null;$('first').disabled=$('total').disabled=false;
 $('turns').replaceChildren();$('reading').replaceChildren();$('checks').textContent='';
 $('partial').textContent='';$('fallback').hidden=true;$('config').disabled=false;
 $('start').hidden=false;$('work').hidden=true;
}
function leave(clear=false){back(clear);asked=true;keep();window.scrollTo(0,0);field.focus();}
click('add',()=>{extra($('note').hidden);if(!$('note').hidden)$('note').focus();});
click('example',()=>{field.value=editing()?ex:issue;count();keep();field.focus();});
for(const m of ['edit','debate'])click(m,()=>{choose(m);keep();});
async function checkLink(show=false){
 if(!session){if(show)showLink();return;}
 try{
  const info=await send('/status',{},session,AbortSignal.timeout(4500));
  if(!info.ok)throw new Error();
  connection();
  if(show&&!$('link').open)showLink('PC 연결이 확인되었습니다. API 키는 발언을 요청할 때 확인합니다.');
 }catch{
  const msg='PC 연결을 확인할 수 없습니다. '+again();
  $('state').textContent=session?'연결 확인 필요':'다시 연결';
  $('connect').classList.toggle('linked',false);
  if(show&&!$('link').open)showLink(msg);
  if(job&&!job.sample&&!controller&&job.replies.length<job.total*job.parts.length)warn(msg);
 }
}
window.addEventListener('focus',()=>{if(!controller&&!$('link').open)checkLink();});
click('connect',()=>checkLink(true));click('config',()=>$('settings').showModal());click('models',()=>$('settings').showModal());
for(const x of document.querySelectorAll('.close'))x.onclick=()=>x.closest('dialog').close();
$('settings').onclose=()=>{options();keep();};
click('begin',()=>start(false));click('preview',()=>start(true));
click('stop',()=>controller?.abort());click('retry',()=>proceed());
click('opusOnce',()=>{if(job?.canUseOpus&&!job.pending&&!controller)return proceed(true);});
click('copyPartial',async()=>{
 try{await navigator.clipboard.writeText($('partial').textContent);$('copyPartial').textContent='복사 완료';}
 catch{warn('중간본을 선택해 직접 복사하세요.');}
});
click('back',()=>{if(job.sample||!job.replies.length||confirm('토론 기록을 닫고 입력 화면으로 돌아갈까요? 원문은 유지됩니다.'))leave();});
for(const id of ['fresh','clear'])click(id,()=>$('confirm').showModal());
click('yes',()=>{$('confirm').close();leave(true);});
for(const k of ['original','diff','final'])click(k,()=>view(k));
click('copy',async()=>{
 const saved=job,name=tab;
 try{
  await navigator.clipboard.writeText(name==='original'?saved.source:saved.draft);
  if(saved===job&&name===tab)$('copy').textContent='복사 완료';
  setTimeout(()=>{if(saved===job&&name===tab)$('copy').textContent=name==='original'?'원문 복사':'수정문 복사';},1300);
 }catch{warn('클립보드에 접근할 수 없습니다. 본문을 선택해 직접 복사하세요.');}
});
click('restore',()=>{
 if(!session){showLink('PC 프로그램에서 토론실을 연 뒤 기록을 불러오세요.');return;}
 if(version<3){showLink('기록을 복구하려면 PC 프로그램 v5를 사용하세요.');return;}
 $('recordFile').click();
});
$('recordFile').addEventListener('change',async()=>{
 const file=$('recordFile').files[0];$('recordFile').value='';
 if(!file||job)return;
 try{
  if(file.size>24*1024*1024)throw new Error('파일 용량을 확인하세요.');
  const raw=await file.text();
  if(job||controller)return;
  const values=id=>Array.from($(id).options,o=>o.value);
  const saved=restoreProgress(raw,{...options(),note:$('note').value,models:{GPT:values('gpt'),Claude:values('claude')}});
  if(field.value&&field.value!==saved.source&&!confirm('입력 중인 원문을 저장한 기록으로 교체할까요?'))return;
  fill(saved);show(saved);keep();$('workTitle').focus();
  const done=saved.replies.length,remain=saved.total*saved.parts.length-done;
  const legacyNote=saved.old?'이전 기록은 요청 사항과 원문이 구분되지 않습니다. 원문 끝을 확인하세요. 별도 요청이 있었다면 입력 화면에서 같은 요청 사항을 입력한 뒤 다시 불러오세요. 이전 토큰 수는 집계에서 제외됩니다.\n':'';
  warn(legacyNote+'구간별 '+saved.total+'회 중 총 '+done+'회 복원 · 남은 요청 '+remain+'회. 기록을 확인하고 ‘이어서 진행’을 누르세요.');
 }catch(err){$('inputError').textContent=err instanceof SyntaxError||err instanceof TypeError?'올바른 토론실 기록 파일을 선택하세요.':err.message;}
});
click('download',()=>{
 if(!job.sample&&job.replies.length<job.parts.length*job.total){
  const a=e('a');
  const saved=saveProgress(job,$('gpt').value,$('claude').value);
  a.href=URL.createObjectURL(new Blob([saved],{type:'application/json;charset=utf-8'}));
  a.download='0128-이어쓰기.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  $('download').textContent='다시 저장';
  return;
 }
 const lines=[$('workTitle').textContent,job.source,job.note,
  job.draft&&'[선택한 수정문]\n'+job.draft,job.draft&&$('checks').textContent,
  ...job.replies.map((r,i)=>(job.parts.length>1?'['+(Math.floor(i/job.total)+1)+'구간] ':'')+(i+1)+'. '+r.who+' · '+r.model+'\n'+r.text.replace('<<<수정문>>>','[수정문]'))];
 const a=e('a');a.href=URL.createObjectURL(new Blob(['\uFEFF'+lines.filter(Boolean).join('\n\n')],{type:'text/plain;charset=utf-8'}));
 a.download='0128-'+(job.sample?'예시-':'')+(editing()?'교정':'토론')+'.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
});
field.oninput=()=>{asked=false;count();keep();};
$('note').addEventListener('input',()=>{asked=false;keep();});
for(const el of [field,$('note')])el.addEventListener('paste',event=>{
 const text=(event.clipboardData?.getData('text/plain')??'').replace(/\r\n?/g,'\n');
 const proposed=el.value.slice(0,el.selectionStart)+text+el.value.slice(el.selectionEnd);
 const isSource=el===field;
 if(isSource?size(proposed)>maximum:proposed.length>el.maxLength){
  event.preventDefault();
  $('inputError').textContent=isSource?'원문은 최대 100,000자까지 입력할 수 있습니다.':'요청 사항은 700자 이내로 입력하세요. 긴 원고는 위쪽 원문 칸에 넣어 주세요.';
 }
});
window.addEventListener('beforeunload',event=>{if(controller||unkept()){event.preventDefault();event.returnValue=true;}});
if(window.top!==window){document.body.replaceChildren('별도 탭에서 열어 주세요.');}
else{
 choose('edit');options();reopen();pair();
 // A tab left as it was opened goes on with what another tab got of the same words; one with words of its own keeps them
 window.addEventListener('storage',ev=>{if(ev.key===slot&&ev.newValue&&!controller&&!asked&&!unkept())reopen();});
}
