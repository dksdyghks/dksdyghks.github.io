// 내 원고를 방마다 서버에 (/api/drafts): 로그인한 방만, 읽은 판(tag) 위에만 쓰고, 지운 글은 지웠다는 표시를 남긴다.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash,randomUUID,randomInt} from 'node:crypto';
import {MockR2,roomCode} from './mock.mjs';
import worker from './worker.js';

test('the drafts of each room: a session, the version read, checked words, and a deletion that stays',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'test-drafts-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const pepper=randomUUID(), pin=String(randomInt(100000,1000000));
  const env={BUCKET:new MockR2(dir),ALLOWED_ORIGINS:'http://localhost',PEPPER:pepper,
    PIN_HASH:createHash('sha256').update(pepper+':'+pin).digest('hex')};
  async function call(path,token,body,method=body?'PUT':'GET'){
    const headers={'content-type':'application/json',origin:'http://localhost'};
    if(token)headers.authorization='Bearer '+token;
    const res=await worker.fetch(new Request('http://localhost'+path,{method,headers,body:JSON.stringify(body)}),env,{waitUntil(){}});
    return {status:res.status,data:await res.json()};
  }
  const url='/api/drafts';
  const token=(await call('/api/login',null,{pin,device:'test'},'POST')).data.token;
  assert.equal((await call(url)).status,401);
  assert.equal((await call(url+'/a')).status,401);
  assert.deepEqual((await call(url,token)).data,{format:'0128-drafts',version:1,room:'1502',drafts:[]});
  assert.equal((await call(url+'/a',token)).status,404);

  const id=randomUUID(), rev=randomUUID();
  const link={id:'l1',at:3,cite:'홍길동, "제목", 『공법연구』 제51집 제3호, 한국공법학회, 2023',kind:'PDF',pin:'12면',quote:'',from:{type:'file',file:'x',page:0,ref:''}};
  const draft={v:1,id,title:'초고',blocks:[{id:'b1',kind:'heading',text:'',links:[]},{id:'b2',kind:'body',text:'첫 문단',links:[link]}],rev,at:Date.now()};
  const packet={format:'0128-drafts',version:1,room:'1502',tag:'',rev,draft};
  const made=await call(url+'/'+id,token,packet);
  assert.equal(made.status,200);
  const tag=made.data.tag;
  assert.deepEqual((await call(url,token)).data.drafts,[{id,tag,rev}]);
  const back=(await call(url+'/'+id,token)).data;
  assert.deepEqual([back.tag,back.rev,back.draft],[tag,rev,draft]);
  assert.equal((await call(url+'/'+id,token,packet)).status,409);   // (written over a version not read: refused)

  const other=(patch)=>call(url+'/'+id,token,{...packet,tag,...patch});
  for(const bad of [{room:'0608'},{format:'x'},{rev:'a b'},{rev:'x'.repeat(81)},{rev:'other'},{draft:undefined},{gone:true},
    {draft:{...draft,extra:1}},{draft:{...draft,id:'other'}},{draft:{...draft,title:'x'.repeat(121)}},{draft:{...draft,blocks:[]}},
    {draft:{...draft,blocks:[{...draft.blocks[0],kind:'script'}]}},{draft:{...draft,blocks:[{...draft.blocks[0],text:'x'.repeat(20001)}]}},
    {draft:{...draft,blocks:[{...draft.blocks[1],links:[{...link,at:99}]}]}},{draft:{...draft,blocks:[{...draft.blocks[1],links:[{...link,cite:''}]}]}}])
    assert.equal((await other(bad)).status,400,JSON.stringify(bad).slice(0,80));
  assert.equal((await call(url+'/a%2Fb',token,packet)).status,400);
  assert.equal((await call(url+'/'+id+'/x',token)).status,404);
  assert.deepEqual((await call(url+'/'+id,token)).data.draft,draft);   // (nothing refused was kept)
  assert.equal((await call(url+'/big',token,{...packet,draft:{...draft,id:'big',blocks:Array.from({length:200},(_,i)=>({id:'b'+i,kind:'body',text:'가'.repeat(20000),links:[]}))}})).status,413);

  // deleted: its place stays taken, so the same draft sent late as a new one is refused
  const gone=await call(url+'/'+id,token,{format:'0128-drafts',version:1,room:'1502',tag,rev,gone:true});
  assert.equal(gone.status,200);
  assert.deepEqual((await call(url,token)).data.drafts,[{id,tag:gone.data.tag,rev,gone:true}]);
  assert.equal((await call(url+'/'+id,token,packet)).status,409);

  // a room's own: 1502's session does not open it, and its drafts are not 1502's
  const room=await call('/r/0608/api/setup',null,{pin:'482957',device:'test',code:await roomCode(env,'0608',pin)},'POST');
  assert.equal((await call('/r/0608'+url,token)).status,401);
  assert.deepEqual((await call('/r/0608'+url,room.data.token)).data,{format:'0128-drafts',version:1,room:'0608',drafts:[]});
  assert.equal((await call('/r/0608'+url+'/'+id,room.data.token,{...packet,room:'0608'})).status,200);
  assert.equal((await call(url,token)).data.drafts[0].gone,true);
});
