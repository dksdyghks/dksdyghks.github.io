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
}
for(const m of html.matchAll(/id="(.*?)"/g))nodes[m[1]]=new Element(m[1]);
const $=id=>nodes[id];
globalThis.document={getElementById:$,createElement:t=>new Element(t),querySelectorAll:()=>[]};
globalThis.window={scrollTo(){},addEventListener(){}}; window.top=window;
globalThis.history={replaceState(){location.hash=''}};
globalThis.location={hash:'#pc=50001.'+'a'.repeat(43),pathname:'/ai/'};
globalThis.confirm=()=>true;
let req=[],fault=false,echo=false,cap=Infinity;
for(const model of ['gpt','claude']){
 const option=html.split('id="'+model+'"')[1].match(/<option value="([^"]+)">([^<]+)/);
 $(model).value=option[1];$(model).selectedOptions=[{textContent:option[2]}];
}
assert.equal($('gpt').value,'gpt-6.3-astra');
assert.equal($('claude').value,'claude-fable-5-2');
$('first').value='Claude';$('total').value='4';
globalThis.fetch=async (url,o)=>{
 if(url.endsWith('/connect'))return Response.json({version:2,session:'b'.repeat(43)});
 assert.equal(url,'http://127.0.0.1:50001/turn');assert.equal(o.headers.Authorization,'Bearer '+'b'.repeat(43));
 const p=JSON.parse(o.body);
 if(req.length>=cap)return Response.json({error:'40회 더 허용'},{status:429});
 req.push(p);
 if(fault&&p.prior.length===2){fault=false;return Response.json({error:'test outage'},{status:502})}
 let who=p.prior.length%2?(p.first==='Claude'?'GPT':'Claude'):p.first;
 return Response.json({who, text:'reply '+p.prior.length+'\n<<<수정문>>>\n'+(echo?p.source.replace('표현','교정'):('최종안 '+p.prior.length)), model:'mock',input:100,output:20});
};
await import('../ai/desk.js');
const next=()=>new Promise(r=>setImmediate(r));
await next();
assert.equal(location.hash,'');assert.equal($('state').textContent,'PC 연결됨');
$('source').value='단락 1';$('begin').click();await next();
assert.equal(req.length,4);assert.deepEqual(req.map(r=>r.prior.length),[0,1,2,3]);assert.equal($('reading').textContent,'최종안 3');
$('diff').click();assert.equal($('reading').children.length,2);
$('original').click();assert.equal($('reading').textContent,'단락 1');
$('back').click();$('total').value='6';$('debate').click();fault=true;$('begin').click();await next();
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
console.log('100k paste, 40-turn pause, neighboring context, selected text and free preview passed.');
