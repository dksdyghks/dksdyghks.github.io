// The PC's Chrome extension (_src/chrome): which finished download is the original pressed in the room, and the file's address on the
// disk. Then the worker and the room's script themselves, with a pretend Chrome. (The papers, their pages and people here are invented.)
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {WAIT,answers,fileUrl,isPdf,siteOf} from './chrome/which.js';
const at=Date.parse('2026-01-05T09:00:00Z'), ROOM=1, tick=(ms=0)=>new Promise(r=>setTimeout(r,ms));
const VIEW='https://www.journal.go.kr/view?id=11', FILE='https://file.society.or.kr/down?id=22';
const press=(url,over={})=>({room:ROOM,url,name:'한가람_모의 글.pdf',at,...over});
const item=(url,over={})=>({url,finalUrl:url,referrer:'',startTime:new Date(at+60e3).toISOString(),mime:'application/pdf',filename:'/d/a.pdf',...over});
const tabs={2:{by:ROOM,at:at+40},3:{by:2,at:at+30e3},4:{by:2,at:at+30e3,own:true},5:{by:ROOM,at:at+50e3}};   // 2: the original's; 3: its pop-up; 4: Ctrl+T there; 5: opened from the room later, by hand
test('the site of an address: its last two names, three where the country has a second',()=>{
  const of={'https://www.kci.go.kr/a':'kci.go.kr','https://k-cla.jams.or.kr/b?c=1':'jams.or.kr','https://download.dbpia.co.kr/x':'dbpia.co.kr','https://lawreview.org/':'lawreview.org','https://a.b.lawreview.org/':'lawreview.org','https://law.kr/':'law.kr','blob:https://www.journal.go.kr/0a-1':'journal.go.kr','data:application/pdf;base64,JQ==':'','':''};
  for(const [url,site] of Object.entries(of)) assert.equal(siteOf(url),site,url);
});
test('a path of Windows as an address: spaces, 한글, brackets, percent, # and the like, a drive and a shared folder',()=>{
  for(const path of ['C:\\Users\\홍 길동\\Downloads\\논문 #1 [100%] (가)&;=+,.pdf','D:\\받은 파일\\a~b\'c!.pdf','\\\\nas\\law\\모의 논문.pdf','c:\\a^b`{c}.pdf']){
    const url=new URL(fileUrl(path));assert.equal(url.protocol,'file:');
    assert.equal(decodeURIComponent(url.pathname),decodeURIComponent(pathToFileURL(path,{windows:true}).pathname),path);assert.equal(url.host,pathToFileURL(path,{windows:true}).host);assert.equal(url.search+url.hash,'');
  }
  assert.equal(fileUrl('/home/a b/논문#1.pdf'),'file:///home/a%20b/%EB%85%BC%EB%AC%B8%231.pdf');
});
test('the very address pressed: this paper’s, wherever the person is by then',()=>{
  const p=press(FILE);assert.deepEqual(answers(item(FILE),99,[p],tabs),{press:p,sure:true});
  assert.deepEqual(answers(item(FILE,{finalUrl:'https://cdn.elsewhere.net/f'}),99,[p],tabs),{press:p,sure:true});
  const page=press(VIEW);assert.deepEqual(answers(item('https://cdn.elsewhere.net/f',{referrer:VIEW}),99,[page],tabs),{press:page,sure:false});   // (from the very page pressed: another paper may stand there too)
  assert.deepEqual(answers(item(VIEW,{referrer:VIEW}),2,[page],tabs),{press:page,sure:false});   // (the same, where its form is sent to its own address)
});
test('from the page pressed, its pop-up, or the room again: taken, but the paper’s name is not vouched for',()=>{
  const p=press(VIEW), down=item('https://www.journal.go.kr/download');
  for(const front of [2,3,ROOM]) assert.deepEqual(answers(down,front,[p],tabs),{press:p,sure:false},'tab '+front);
  assert.ok(answers(item('https://dl.journal.go.kr/once/9'),2,[p],tabs));assert.ok(answers(item('blob:https://www.journal.go.kr/9'),2,[p],tabs));
  assert.ok(answers(item('https://cdn.elsewhere.net/f',{referrer:VIEW}),2,[p],tabs));
});
test('left alone: another site’s file, another tab’s, one already answered, one an hour later, one begun before',()=>{
  const p=press(VIEW), down=item('https://www.journal.go.kr/download'), bank=item('https://www.bank.test/statement',{referrer:'https://www.bank.test/'});
  for(const front of [2,3,4,99,ROOM]) assert.equal(answers(bank,front,[p],tabs),null,'the bank’s, tab '+front);
  for(const front of [4,5,99]) assert.equal(answers(down,front,[p],tabs),null,'the same site’s, tab '+front);
  assert.equal(answers(down,2,[{...p,done:true}],tabs),null);assert.equal(answers(item(FILE),2,[press(FILE,{done:true})],tabs),null);
  assert.equal(answers({...down,startTime:new Date(at+36e5).toISOString()},2,[p],tabs),null);assert.ok(WAIT<36e5);
  assert.equal(answers({...down,startTime:new Date(at-60e3).toISOString()},2,[p],tabs),null);assert.equal(answers(down,2,[],tabs),null);
});
test('two pressed: each file goes to its own press',()=>{
  const a=press(VIEW), b=press('https://www.journal.go.kr/view?id=12',{at:at+20e3}), two={2:{by:ROOM,at:at+40},6:{by:ROOM,at:at+20040}}, down=item('https://www.journal.go.kr/download');
  assert.equal(answers(down,2,[a,b],two).press,a);assert.equal(answers(down,6,[a,b],two).press,b);
  const c=press(FILE), d=press(FILE+'3');assert.equal(answers(item(FILE),6,[c,d],two).press,c);
});
test('a PDF is known by its kind or its name',()=>{
  assert.ok(isPdf({mime:'application/pdf',filename:'/d/down'}));assert.ok(isPdf({mime:'application/octet-stream',filename:'/d/A.PDF'}));assert.ok(!isPdf({mime:'application/x-hwp',filename:'/d/a.hwp'}));
});

// the worker with a pretend Chrome: its events are played, what it tells the room is kept
const on=()=>{const f=[];return {addListener:g=>f.push(g),fire:(...x)=>f.map(g=>g(...x))}};
let n=0;
async function worker({file=new Uint8Array(3),allowed=true}={}){
  const E={message:on(),tab:on(),zoom:on(),begun:on(),changed:on()},told=[],front=[],asked=[],items={};let active=2,kept={};
  globalThis.fetch=async url=>{asked.push(url);if(!file)throw new TypeError('Failed to fetch');return {bytes:async()=>Object.assign(file,{toBase64(){return [...this].join()},subarray(a,b){return Object.assign(this.slice(a,b),{toBase64:this.toBase64})}})}};
  globalThis.chrome={storage:{session:{get:async d=>({...d,...structuredClone(kept)}),set:async k=>{kept=structuredClone(k)}}},extension:{isAllowedFileSchemeAccess:async()=>allowed},
    runtime:{id:'x',onMessage:E.message},tabs:{onCreated:E.tab,onZoomChange:E.zoom,query:async()=>[{id:active}],sendMessage:async(room,m)=>{told.push({room,...m})},update:async(id,o)=>(front.push([id,o]),{windowId:7}),create:async o=>front.push(o.url)},
    windows:{update:async(id,o)=>front.push([id,o])},downloads:{onCreated:E.begun,onChanged:E.changed,search:async({id})=>items[id]?[items[id]]:[]}};
  await import('./chrome/sw.js?'+ ++n);
  const room=m=>E.message.fire(m,{tab:{id:ROOM}});
  return {told,front,asked,go:id=>{active=id},back:async()=>{active=ROOM;room({back:true});await tick(20)},shows:(id,mode='manual')=>E.zoom.fire({tabId:id,zoomSettings:{mode}}),settings:of=>room({settings:of}),
    press:async(url,by=2)=>{room({gone:{url,name:'한가람_모의 글.pdf',at:Date.now()}});E.tab.fire({id:by,openerTabId:ROOM,active:true,status:'complete',lastAccessed:Date.now()});await tick(5)},
    down:async(url,over={},wait=20)=>{const id=++n;if(url)items[id]=item(url,{id,startTime:new Date(Date.now()).toISOString(),...over});E.begun.fire({id});await tick(2);E.changed.fire({id,state:{current:'complete'}});await tick(wait)}};
}
test('the file of a paper pressed is read from the disk alone, handed to the room in pieces, and the room comes to the front; once',async()=>{
  const w=await worker({file:new Uint8Array(13e6)});await w.press(FILE);await w.down(FILE,{filename:'/d/모의 논문.pdf'});
  assert.deepEqual(w.asked,['file:///d/%EB%AA%A8%EC%9D%98%20%EB%85%BC%EB%AC%B8.pdf']);
  assert.deepEqual(w.told.map(m=>[m.room,m.file,m.name,m.last]),[[ROOM,'모의 논문.pdf','한가람_모의 글.pdf',false],[ROOM,'모의 논문.pdf','한가람_모의 글.pdf',false],[ROOM,'모의 논문.pdf','한가람_모의 글.pdf',true]]);
  assert.deepEqual(w.front,[[ROOM,{active:true}],[7,{focused:true}]]);
  await w.down(FILE,{},600);assert.equal(w.told.length,3);assert.equal(w.asked.length,1);
});
test('a small file can be here before the word of its press',async()=>{
  const w=await worker(), down=w.down(FILE);await tick(5);await w.press(FILE);await down;await tick(600);assert.equal(w.told.length,1);
});
test('nothing is read of a file nobody pressed for; back in the room, it is told that some other file came',async()=>{
  const w=await worker();await w.down('https://www.bank.test/statement',{},600);await w.press(VIEW);await w.back();assert.deepEqual([w.asked,w.told,w.front],[[],[],[]]);
  w.go(9);await w.down('https://www.bank.test/statement',{},600);assert.deepEqual([w.asked,w.told],[[],[]]);
  await w.back();await w.back();assert.deepEqual(w.told,[{room:ROOM,say:'other'}]);
});
test('Chrome showed the PDF, or may not read it: the room is told which, once',async()=>{
  let w=await worker();await w.press(FILE);w.shows(2,'automatic');w.shows(9);await w.back();assert.deepEqual(w.told,[]);   // (another tab’s viewer)
  w.shows(2);await w.back();await w.back();assert.deepEqual(w.told,[{room:ROOM,say:'shown'}]);
  w.go(3);await w.press(FILE,3);w.shows(3);await w.down(FILE,{filename:'/d/a.pdf'});await w.back();assert.deepEqual(w.told.map(m=>m.say||m.file),['shown','a.pdf']);   // (looked at first, saved then)
  w.settings('shown');w.settings('unread');assert.deepEqual(w.front.slice(-2),['chrome://settings/content/pdfDocuments','chrome://extensions/?id=x']);
  w=await worker({file:null,allowed:false});await w.press(FILE);await w.down(FILE);assert.deepEqual(w.told,[{room:ROOM,say:'unread'}]);
  w=await worker({file:null});await w.press(FILE);await w.down(FILE);assert.deepEqual(w.told,[{room:ROOM,say:'other'}]);   // (moved away meanwhile: the room asks for it)
  w=await worker({file:new Uint8Array(0)});await w.press(FILE);await w.down(FILE);assert.deepEqual(w.told,[{room:ROOM,say:'other'}]);   // (an empty file)
});
test('the page pressed had two files: the first is taken, of the second the room is told',async()=>{
  const w=await worker();await w.press(VIEW);await w.down('https://www.journal.go.kr/rules',{filename:'/d/규정.pdf'});await w.back();assert.deepEqual(w.told.map(m=>m.file),['규정.pdf']);
  w.go(2);await w.down('https://www.journal.go.kr/paper',{},600);await w.back();assert.deepEqual(w.told.slice(1),[{room:ROOM,say:'other'}]);assert.equal(w.asked.length,1);
});
test('a 한글 original that comes when the person is in the room again: told at once; the room’s own file is none',async()=>{
  const w=await worker();await w.press(VIEW);await w.back();
  for(const own of ['blob:https://shelf-1502.pages.dev/9','blob:https://0128.kr/9']){await w.down(own,{},600);assert.deepEqual(w.told,[],own);}
  await w.down('https://www.journal.go.kr/paper',{mime:'application/x-hwp',filename:'/d/a.hwp'},600);assert.deepEqual(w.told,[{room:ROOM,say:'other'}]);
});
test('a download taken off Chrome’s list at once stops nothing: the next paper comes',async()=>{
  const w=await worker();await w.down(null,{},600);await w.press(FILE);await w.down(FILE);assert.equal(w.told.length,1);
});
Uint8Array.fromBase64||=text=>Uint8Array.from(Buffer.from(text,'base64'));   // (Chrome has it, this Node not yet)
test('the room’s script: a file waits until the room is open, a page of another origin says nothing to it',async()=>{
  const heard=on(), sent=[], given=[], L={}, window={addEventListener:(t,f)=>{L[t]=f},postMessage:m=>given.push(m)}, location={origin:'https://shelf-1502.pages.dev'};
  const chrome={runtime:{sendMessage:async m=>{sent.push(m)},onMessage:heard}}, say=(data,over)=>L.message({source:window,origin:location.origin,data,...over}), gone={lab:'gone',url:FILE,name:'n',at};
  new Function('window','location','chrome',readFileSync(new URL('./chrome/room.js',import.meta.url),'utf8'))(window,location,chrome);
  L.focus();say(gone,{origin:'https://elsewhere.net'});say(gone,{source:{}});assert.deepEqual(sent,[]);
  say(gone);L.focus();assert.deepEqual(sent,[{gone:{url:FILE,name:'n',at}},{back:true}]);
  for(const [part,last] of [['JVBE',false],['Ri0x',true]]) heard.fire({id:3,part,last,file:'모의.pdf',name:'n'});
  await tick(5);assert.deepEqual(given,[]);say({lab:'here'});await tick(5);
  const {name,file}=given.find(m=>m.lab==='file');
  assert.deepEqual(given.map(m=>m.lab).sort(),['file','helped']);assert.deepEqual([name,file.name,file.type,await file.text()],['n','모의.pdf','application/pdf','%PDF-1']);
});
test('it may see downloads and files and speak with the rooms, and its worker can reach no site',()=>{
  const dir=new URL('./chrome/',import.meta.url), m=JSON.parse(readFileSync(new URL('manifest.json',dir)));
  assert.deepEqual([m.permissions,m.host_permissions,m.content_scripts.map(c=>c.matches)],[['downloads','storage'],['file:///*'],[['shelf-1502.pages.dev','0128.kr'].flatMap(host=>['1502','r'].map(room=>`https://${host}/${room}/*`))]]);
  assert.match(m.content_security_policy.extension_pages,/default-src 'none'.*connect-src file:$/);
  const has=readdirSync(dir);for(const f of [...Object.values(m.icons),m.background.service_worker,...m.content_scripts.flatMap(c=>c.js)]) assert.ok(has.includes(f),f);
});
