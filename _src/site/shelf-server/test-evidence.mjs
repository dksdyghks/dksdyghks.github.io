// 근거함을 방마다 서버에 (/api/evidence): 로그인한 방만, 읽은 판(tag) 위에만 쓰고, 행의 내용을 검사한 뒤에야 바꾼다.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash,randomUUID,randomInt} from 'node:crypto';
import {MockR2,roomCode} from './mock.mjs';
import worker from './worker.js';

test('the evidence box of each room: a session, the version read, and checked rows',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'test-evidence-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const pepper=randomUUID(), pin=String(randomInt(100000,1000000));
  const env={BUCKET:new MockR2(dir),ALLOWED_ORIGINS:'http://localhost',PEPPER:pepper,
    PIN_HASH:createHash('sha256').update(pepper+':'+pin).digest('hex')};
  async function call(path,token,body,method=body?'PUT':'GET'){
    const headers={'content-type':'application/json',origin:'http://localhost'};
    if(token)headers.authorization='Bearer '+token;
    const pending=[];
    const res=await worker.fetch(new Request('http://localhost'+path,{method,headers,body:JSON.stringify(body)}),env,{waitUntil:p=>pending.push(p)});
    await Promise.all(pending);
    return {status:res.status,data:await res.json()};
  }
  const url='/api/evidence',other='/r/0608'+url;
  const token=(await call('/api/login',null,{pin,device:'test'},'POST')).data.token;
  assert.ok(token);
  assert.equal((await call(url)).status,401);
  const empty=(await call(url,token)).data;
  assert.deepEqual([empty.format,empty.version,empty.room,empty.tag,empty.rows],['0128-evidence',1,'1502','',[]]);
  const row={issue:'행정조사의 한계',kind:'판례',title:'대법원 2016두1234',cite:'대법원 2017. 1. 1. 선고 2016두1234 판결',identity:'2016두1234',
    url:'https://www.law.go.kr/x',file:'',page:0,stage:1,memo:'반대 견해 확인',rev:randomUUID(),at:Date.now()};
  const packet={...empty,rows:[row]};
  const created=await call(url,token,packet);
  assert.equal(created.status,200);
  const tag=created.data.tag;
  assert.ok(tag);
  assert.equal((await call(url,token,packet)).status,409);   // (written over a version not read: refused)
  assert.equal((await call(url+'?tag='+encodeURIComponent(tag),token)).data.unchanged,true);
  assert.deepEqual((await call(url,token)).data.rows,[row]);
  for(const bad of [{issue:''},{issue:'x'.repeat(81)},{cite:''},{url:'javascript:alert(1)'},{stage:3},{memo:'x'.repeat(10011)},{rev:'a b'},{at:'now'},{extra:1}]){
    assert.equal((await call(url,token,{...packet,tag,rows:[{...row,...bad}]})).status,400,JSON.stringify(bad));
  }
  assert.equal((await call(url,token,{...packet,tag,rows:[row,{...row,rev:'other'}]})).status,400);   // (one row per issue and source)
  assert.equal((await call(url,token,{...packet,tag,room:'0608'})).status,400);
  // the longest text, a memo of no source and a copy; more than 10 MB in all is refused whole, and what was kept stays
  const more=[{...row,memo:'가'.repeat(10010)},{...row,kind:'메모',cite:'출처 없는 메모',identity:'m1'},{...row,identity:row.identity+' 사본 1'},{...row,issue:'다른 쟁점'}];
  const kept=await call(url,token,{...packet,tag,rows:more});
  assert.equal(kept.status,200);
  assert.equal((await call(url,token,{...packet,tag:kept.data.tag,rows:Array.from({length:400},(_,i)=>({...more[0],identity:'i'+i}))})).status,413);
  assert.deepEqual((await call(url,token)).data.rows,more);
  const back=await call(url,token,{...packet,tag:kept.data.tag});
  assert.equal(back.status,200);
  // a room's own: 1502's session does not open it, and its rows are not 1502's
  const room=await call('/r/0608/api/setup',null,{pin:'482957',device:'test',code:await roomCode(env,'0608',pin)},'POST');
  assert.equal(room.status,200);
  assert.equal((await call(other,token)).status,401);
  assert.equal((await call(url,room.data.token)).status,401);
  const second=(await call(other,room.data.token)).data;
  assert.deepEqual([second.room,second.rows],['0608',[]]);
  assert.equal((await call(other,room.data.token,{...second,rows:[{...row,memo:''}]})).status,200);
  assert.deepEqual((await call(url,token)).data.rows,[row]);
  const none=await call(url,token,{...empty,tag:back.data.tag});
  assert.equal(none.status,200);
  assert.deepEqual((await call(url,token)).data.rows,[]);
  // when it was made: the same through every change, all of it deleted too, and another once it is lost and made anew
  assert.ok(created.data.since); assert.deepEqual([empty.since,none.data.since,(await call(url,token)).data.since],[undefined,created.data.since,created.data.since]);
  await env.BUCKET.delete('evidence/v1.json'); await new Promise(r=>setTimeout(r,2));
  assert.equal((await call(url,token)).data.since,undefined); assert.notEqual((await call(url,token,packet)).data.since,created.data.since);
  assert.equal((await call(other,room.data.token)).data.rows[0].memo,'');
});
