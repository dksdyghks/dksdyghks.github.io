import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../ai/index.html',import.meta.url),'utf8'), nodes={};
class Element {
 constructor(tag){this.tag=tag;this.value='';this.textContent='';this.classList={toggle(){}};this.children=[];}
 setAttribute(k,v){this[k]=v}
 addEventListener(k,f){this[k]=f}
 append(...args){this.children.push(...args)}
 replaceChildren(...args){this.children=args}
 querySelectorAll(){return []}
 focus(){}
 showModal(){this.open=true}
 close(){this.open=false}
}
for(const m of html.matchAll(/id="(.*?)"/g))nodes[m[1]]=new Element(m[1]);
const $=id=>nodes[id];
globalThis.document={body:new Element('body'),getElementById:$,createElement:t=>new Element(t),querySelectorAll:()=>[]};
const heard={};
globalThis.window={scrollTo(){},addEventListener(k,f){heard[k]=f}}; window.top=window;
globalThis.history={replaceState(){location.hash=''}};
globalThis.location={hash:'#pc=50001.'+'a'.repeat(43),pathname:'/ai/'};
globalThis.confirm=()=>true;
let truncate=false,req=[],fault=false,echo=false,cap=Infinity;
for(const model of ['gpt','claude']){
 const option=html.split('id="'+model+'"')[1].match(/<option value="([^"]+)">([^<]+)/);
 $(model).value=option[1];$(model).selectedOptions=[{textContent:option[2]}];
}
assert.equal($('gpt').value,'gpt-6.3-astra');
assert.equal($('claude').value,'claude-fable-5-2');
$('first').value='Claude';$('total').value='4';
globalThis.fetch=async (url,o)=>{
 if(url.endsWith('/connect'))return Response.json({version:3,session:'b'.repeat(43)});
 assert.equal(url,'http://127.0.0.1:50001/turn');assert.equal(o.headers.Authorization,'Bearer '+'b'.repeat(43));
 const p=JSON.parse(o.body);
 if(req.length>=cap)return Response.json({error:'40회 더 허용'},{status:429});
 req.push(p);
 if(truncate&&p.prior.length===1){truncate=false;return Response.json({error:'max_tokens',raiseLimit:true},{status:502})}
 if(fault&&p.prior.length===2){fault=false;return Response.json({error:'test outage'},{status:502})}
 let who=p.prior.length%2?(p.first==='Claude'?'GPT':'Claude'):p.first;
 return Response.json({who, text:'reply '+p.prior.length+'\n<<<수정문>>>\n'+(echo?p.source.replace('표현','교정'):('최종안 '+p.prior.length)), model:'mock',input:100,output:20});
};
await import('../ai/desk.js');
const next=()=>new Promise(r=>setImmediate(r));
await next();
assert.equal(location.hash,'');assert.equal($('state').textContent,'PC 연결됨 · v3');
$('source').value='단락 1';$('begin').click();await next();
assert.equal(req.length,4);assert.deepEqual(req.map(r=>r.prior.length),[0,1,2,3]);assert.equal($('reading').textContent,'최종안 3');
$('diff').click();assert.equal($('reading').children.length,2);
$('original').click();assert.equal($('reading').textContent,'단락 1');
$('back').click();$('debate').click();$('total').value='6';fault=true;$('begin').click();await next();
assert.equal($('notice').textContent,'test outage');assert.equal($('retry').hidden,false);
await $('retry').click();assert.equal($('result').hidden,true);
assert.deepEqual(req.slice(4).map(r=>r.prior.length),[0,1,2,2,3,4,5]);
$('back').click();$('begin').click();$('stop').click();await next();
assert.equal(req.length,12);assert.match($('notice').textContent,/중단/);
console.log('UI contract with simulated local connection passed. 4 turns, 6 turns, review, retry, abort.');

$('back').click();$('edit').click();$('first').value='GPT';$('total').value='4';
const source=$('source');
function paste(text){
 let blocked=false;
 source.selectionStart=0;source.selectionEnd=source.value.length;
 source.paste({clipboardData:{getData:()=>text},preventDefault:()=>blocked=true});
 if(!blocked){source.value=text;source.oninput();}
 return !blocked;
}
assert.ok(paste('가'.repeat(4001)));
assert.ok(paste('가'.repeat(8000)));
assert.equal($('calls').textContent,'총 4회');
assert.ok(paste('📖'.repeat(8001)));
assert.equal($('calls').textContent,'총 8회');
assert.equal($('count').textContent,'8,001 / 100,000');
const full='표현'+'가'.repeat(99998);
assert.ok(paste(full));
assert.ok(!paste(full+'나'));
assert.equal(source.value,full);
assert.equal($('calls').textContent,'총 52회');
echo=true;req=[];cap=40;
$('begin').click();await next();
assert.equal(req.length,40);
assert.match($('notice').textContent,/40회/);
assert.ok(!$('retry').hidden);
cap=Infinity;await $('retry').click();
assert.equal(req.length,52);
for(const [i,r] of req.entries()){
 assert.equal(r.prior.length,i%4);
 assert.equal(r.gpt,'gpt-6.3-astra');
 assert.equal(r.claude,'claude-fable-5-2');
 assert.ok(r.source.length<=8000);
 assert.ok(r.before.length<=500&&r.after.length<=500);
}
assert.equal(req.filter((r,i)=>i%4===0).map(r=>r.source).join(''),full);
assert.equal($('reading').textContent,full.replace('표현','교정'));
$('diff').click();
$('reading').children[0].children.at(-1).click();
$('final').click();assert.equal($('reading').textContent,full);
$('back').click();$('preview').click();assert.equal(req.length,52);
console.log('100k paste, legacy v3 40-turn pause, neighboring context, selected text and free preview passed.');

$('back').click();
assert.match(html,/id="ten" value="10" selected/);
$('total').value='10';
$('debate').click();assert.equal($('total').value,'6');
$('edit').click();assert.equal($('total').value,'10');
req=[];truncate=true;
assert.ok(paste('표현'+ '가'.repeat(8000)));
assert.equal($('calls').textContent,'총 20회');
$('begin').click();await next();
assert.equal(req.length,2);
assert.equal($('notice').textContent,'max_tokens');
assert.equal($('elapsed').hidden,true);
assert.ok(!$('retry').hidden);
await $('retry').click();
assert.equal(req.length,21);
assert.equal(req[2].raiseLimit,true);
assert.equal(req.filter(r=>r.raiseLimit).length,1);
req.splice(1,1);
assert.deepEqual(req.map(r=>r.prior.length),Array.from({length:20},(_,i)=>i%10));
assert.equal($('reading').textContent,'교정'+'가'.repeat(8000));
assert.equal($('retry').hidden,true);
console.log('10-turn default, 2 sections, explicit max_tokens retry without duplicating completed turns passed.');

// v2 saves text, v3 exports only the fields necessary to restore a job.
// Loading a file must never send any text until explicitly resumed.
const {saveProgress,restoreProgress}=await import('../ai/resume.js');
const gpt='gpt-6.3-astra',claude='claude-fable-5-2';
const settings={total:10,note:'',gpt,claude,models:{GPT:[gpt],Claude:[claude]}};
for(const [id,values] of [['first',['GPT','Claude']],['total',['10','4','6']],['gpt',[gpt]],['claude',[claude]]])$(id).options=values.map(value=>({value}));
const old='\uFEFF문체 다듬기\n\n원문\n\n1. GPT · '+gpt+'\n설명\n[수정문]\n초안';
const recovered=restoreProgress(old,settings);
assert.equal(recovered.total,4);
assert.equal(recovered.replies[0].text,'설명\n<<<수정문>>>\n초안');
assert.equal(restoreProgress(old.replace('원문','원문\n\n각주 유지'),{...settings,total:6,note:'각주 유지'}).source,'원문');
const json=saveProgress({...recovered,total:10,session:'not-exported',token:'private-token'},gpt,claude);
assert.ok(!json.includes('not-exported')&&!json.includes('private-token'));
for(const invalid of ['{}',json.replace('gpt-6.3-astra','other'),json.replace('원문','sk-abcdefghijklmnopqrst'),json.replace('"who": "GPT"','"who": "Claude"')]){
 assert.throws(()=>restoreProgress(invalid,settings));
}
for(const [content,total] of [[old,4],[json,10]]){
 $('back').click();req=[];
 $('recordFile').files=[{text:async()=>content,size:content.length}];
 await $('recordFile').change();
 assert.equal(req.length,0);
 assert.match($('notice').textContent,/1회 복원/);
 await $('retry').click();
 assert.equal(req.length,total-1);
 assert.equal(req[0].prior[0],recovered.replies[0].text);
 assert.equal(req.at(-1).prior.length,total-1);
}
console.log('Old TXT and new JSON recovered without automatic calls or replay of completed turns.');

// Reproduce a v2 error verbatim and a v4 interruption with a partial manuscript.
for(const version of [2,4]){
 const history=[];
 location.hash='#pc=50001.'+'d'.repeat(43);
 $('source').value='원문';
 $('first').value='GPT';$('total').value='10';$('claude').value='claude-fable-5-2';
 let current,failed=false;
 globalThis.fetch=async(url,o)=>{
  const path=new URL(url).pathname,body=JSON.parse(o.body);
  if(path==='/connect')return Response.json({version,session:'a'.repeat(43)});
  if(path==='/turn'||path==='/start'){
   current=path==='/start'?body.turn:body;
   history.push(current);
   if(path==='/start')return Response.json({pending:true},{status:202});
  }
  const i=current.prior.length;
  if(i===1&&!failed){
   failed=true;
   return Response.json(version===2?{error:'Claude 답변이 끝나지 않았습니다. 이 발언을 다시 시도하거나 설정에서 모델을 바꿔 보세요.'}:{reason:'max_tokens',raiseLimit:true,error:'max_tokens'},{status:502});
  }
  const who=i%2?'Claude':'GPT';
  return Response.json({who,model:i%2?current.claude:current.gpt,text:'검토\n<<<수정문>>>\n교정'+i,input:2,output:1});
 };
 await import('../ai/desk.js?test='+version);
 await next();
 assert.equal($('state').textContent,'PC 연결됨 · v'+version);
 assert.equal($('upgrade').hidden,false);
 $('begin').click();await next();
 assert.equal(history.length,2);
 assert.equal($('partial').textContent,'교정0');
 assert.equal($('fallback').hidden,false);
 assert.equal($('opusOnce').hidden,false);
 if(version===2)assert.match($('notice').textContent,/프로그램 v2/);
 await $('opusOnce').click();
 assert.equal(history[2].claude,'claude-opus-5-6');
 assert.equal(history[4].claude,'claude-fable-5-2');
 assert.equal(history.length,version===2?5:11);
 assert.equal($('fallback').hidden,true);
 assert.equal($('reading').textContent,version===2?'교정3':'교정9');
}
console.log('v2 and v4 UI, last completed draft and one-turn Opus recovery verified.');

// A single v5 connection can finish a full manuscript and resume older records.
location.hash='#pc=50001.'+'e'.repeat(43);
$('source').value='';$('first').value='GPT';$('total').value='10';
$('gpt').value=gpt;$('claude').value=claude;
const submitted=new Map(),results=[];
globalThis.fetch=async(url,o)=>{
 const path=new URL(url).pathname,body=JSON.parse(o.body);
 if(path==='/connect')return Response.json({version:5,session:'f'.repeat(43)});
 assert.equal(o.headers.Authorization,'Bearer '+'f'.repeat(43));
 if(path==='/start'){
  assert.ok(!submitted.has(body.id));
  submitted.set(body.id,body.turn);
  return Response.json({pending:true},{status:202});
 }
 assert.equal(path,'/result');
 const turn=submitted.get(body.id),isGPT=turn.prior.length%2===0;
 const answer={who:isGPT?'GPT':'Claude',model:isGPT?turn.gpt:turn.claude,
  text:'검토\n<<<수정문>>>\n'+turn.source.replace('표현','교정'),input:2,output:1};
 results.push(answer);
 return Response.json(answer);
};
await import('../ai/desk.js?test=5');
await next();
assert.equal($('state').textContent,'PC 연결됨 · v5');
assert.equal($('upgrade').hidden,true);
assert.ok(paste(full));
assert.equal($('calls').textContent,'총 130회');
assert.doesNotMatch($('plan').textContent,/40회|허용|승인/);
globalThis.confirm=()=>{throw new Error('unexpected confirmation')};
$('begin').click();await next();
assert.equal(submitted.size,130);
assert.equal(results.length,130);
assert.equal(results.filter(r=>r.who==='Claude').length,65);
assert.equal(results.filter(r=>r.who==='GPT').length,65);
assert.deepEqual([...submitted.values()].map(r=>r.prior.length),Array.from({length:130},(_,i)=>i%10));
assert.equal($('reading').textContent,full.replace('표현','교정'));
assert.equal($('usage').textContent,'입력 260 · 출력 130 토큰');
assert.equal($('retry').hidden,true);
assert.equal($('notice').textContent,'');
const progress=saveProgress({source:full,note:'',mode:'edit',total:10,first:'GPT',replies:results.slice(0,40)},gpt,claude);
globalThis.confirm=()=>true;
$('back').click();
$('recordFile').files=[{text:async()=>progress,size:progress.length}];
await $('recordFile').change();
assert.match($('notice').textContent,/40회 복원 · 남은 요청 90회/);
assert.equal(submitted.size,130);
await $('retry').click();
assert.equal(submitted.size,220);
assert.equal($('reading').textContent,full.replace('표현','교정'));
assert.equal($('retry').hidden,true);
console.log('v5 completed 130 turns without approval, then resumed 40 saved turns with 90 new requests.');

// The page closed at any moment and opened again (PC program: a new tab) goes on from there; 지우기 leaves nothing; a device that cannot keep it asks before closing.
const drawer=new Map();let room=Infinity;
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>drawer.get(k)??null,removeItem:k=>drawer.delete(k),
 setItem(k,v){if(v.length>room)throw new Error('QuotaExceededError');drawer.set(k,v);}}});
const leaving=()=>{let asked=false;heard.beforeunload({preventDefault(){asked=true}});return asked;};
const visit=async(name,pc=true)=>{for(const id of ['source','note','reading','notice'])$(id).value=$(id).textContent='';
 location.hash=pc?'#pc=50001.'+'g'.repeat(43):'';await import('../ai/desk.js?test='+name);await next();};
$('back').click();
await visit('typed',false);
assert.ok(paste('표현 하나'));$('note').value='각주 유지';$('note').input();
assert.equal(leaving(),false);
await visit('typed-again');
assert.deepEqual([$('source').value,$('note').value,$('work').hidden],['표현 하나','각주 유지',true]);
const sent=submitted.size, stock=globalThis.fetch;
globalThis.fetch=async(url,o)=>url.endsWith('/start')&&submitted.size===sent+3?Response.json({error:'멈춤'},{status:502}):stock(url,o);
$('begin').click();await next();
assert.equal($('notice').textContent,'멈춤');assert.equal(leaving(),false);
globalThis.fetch=stock;
await visit('halfway');
assert.equal(submitted.size,sent+3);assert.equal($('work').hidden,false);assert.equal($('retry').hidden,false);
await $('retry').click();
assert.equal(submitted.size,sent+10);assert.equal($('reading').textContent,'교정 하나');assert.equal(leaving(),false);
$('diff').click();$('reading').children[0].children.at(-1).click();
await visit('finished',false);
assert.equal(submitted.size,sent+10);assert.equal($('retry').hidden,true);assert.equal($('reading').textContent,'표현 하나');
assert.ok(![...drawer.values()].join('').includes('g'.repeat(43)));
$('fresh').click();$('yes').click();
assert.equal(drawer.size,0);assert.equal($('source').value,'');
room=50;assert.ok(paste('가'.repeat(100)));assert.equal(leaving(),true);
$('clear').click();$('yes').click();assert.equal(leaving(),false);
assert.ok(paste('가'.repeat(100)));await visit('no room',false);
assert.ok(paste('가'.repeat(100)));$('begin').click();assert.match($('connectInfo').textContent,/원고를 복사한 뒤/);
room=Infinity;assert.ok(paste('표현 둘'));$('begin').click();assert.match($('connectInfo').textContent,/그대로 이어집니다/);
drawer.set('0128-desk','{"mode":');await visit('torn');
assert.equal($('state').textContent,'PC 연결됨 · v5');assert.equal($('start').hidden,false);
console.log('What was typed, half done, finished and chosen is there again after the page was closed, and cleared by hand.');

// Two tabs, one record. What the other tab writes never takes away what this one holds; it only carries on a tab with the same words.
const other=(source,n)=>{const at=drawer.get('0128-desk')??null;
 drawer.set('0128-desk',saveProgress({source,note:'',mode:'edit',total:10,first:'GPT',replies:results.slice(0,n)},gpt,claude));
 heard.storage({key:'0128-desk',oldValue:at,newValue:drawer.get('0128-desk')});};
drawer.clear();await visit('two',false);
other('표현 하나',2);assert.equal($('work').hidden,false);
$('fresh').click();$('yes').click();
other('표현 하나',3);assert.equal($('start').hidden,false);
assert.ok(paste('다음 원고'));other('표현 하나',4);
assert.deepEqual([$('source').value,$('start').hidden,leaving()],['다음 원고',false,true]);
$('source').oninput();assert.equal(leaving(),false);
other('다음 원고',10);assert.equal($('reading').textContent,results[9].text.split('\n').at(-1));
drawer.delete('0128-desk');heard.storage({key:'0128-desk',newValue:null});
assert.deepEqual([$('work').hidden,leaving()],[false,true]);
$('back').click();other('다음 원고',5);
assert.equal($('start').hidden,false);
console.log('A manuscript typed in one tab and a result shown in another stay through what the other tab writes.');

// The first program of all cut manuscripts another way: its record could not be gone on with
globalThis.fetch=async()=>Response.json({session:'h'.repeat(43)});
await visit('v1');
assert.equal($('state').textContent,'다시 연결');assert.match($('connectInfo').textContent,/v5를 받아/);
