import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash,randomUUID,randomInt} from 'node:crypto';
import {MockR2,roomCode} from './mock.mjs';
import worker from './worker.js';

test('private notebooks require a room session, reject stale writes and validate before replacing',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'test-notebook-'));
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
  const url='/api/memos',other='/r/0608'+url;
  const auth=await call('/api/login',null,{pin,device:'test'},'POST');
  assert.equal(auth.status,200);
  const token=auth.data.token;
  assert.equal((await call(url)).status,401);
  assert.equal((await call(url+'?check=1',token)).data.ready,true);
  const empty=(await call(url,token)).data;
  assert.equal(empty.room,'1502');
  assert.deepEqual(empty.documents,[]);
  const note={id:'n',rev:'v',p:1,end:1,y:.5,body:'논점',quote:'',category:'생각',topics:[],created:1,updated:1};
  const packet={...empty,documents:[{fileId:'a'.repeat(24),notes:[note]}]};
  const created=await call(url,token,packet);
  assert.equal(created.status,200);
  const tag=created.data.tag;
  assert.ok(tag);
  assert.equal((await call(url,token,empty)).status,409);
  assert.equal((await call(url+'?tag='+encodeURIComponent(tag),token)).data.unchanged,true);
  assert.equal((await call(url,token,{...packet,tag,room:'0608'})).status,400);
  for(const bad of [{body:''},{p:-1},{body:'x'.repeat(4001)},{unknown:'unexpected'},{topics:[null]}]){
    const invalid=structuredClone(packet);
    Object.assign(invalid.documents[0].notes[0],bad);
    assert.equal((await call(url,token,{...invalid,tag})).status,400);
  }
  const bare=await call(url,token,{...packet,tag,documents:[{...packet.documents[0],notes:[{...note,body:'',quote:'대목'}]}]});   // (a passage alone)
  assert.equal(bare.status,200);
  const back=await call(url,token,{...packet,tag:bare.data.tag});
  assert.equal(back.status,200);
  const room=await call('/r/0608/api/setup',null,{pin:'482957',device:'test',code:await roomCode(env,'0608',pin)},'POST');
  assert.equal(room.status,200);
  assert.equal((await call(other,token)).status,401);
  assert.equal((await call(url,room.data.token)).status,401);
  const second=(await call(other,room.data.token)).data;
  assert.equal(second.room,'0608');
  assert.deepEqual(second.documents,[]);
  assert.equal((await call(other,room.data.token,{...packet,room:'0608'})).status,200);
  assert.deepEqual((await call(url,token)).data.documents,packet.documents);
  assert.equal((await call(url,token,{...empty,tag:back.data.tag})).status,200);
  assert.deepEqual((await call(url,token)).data.documents,[]);
  assert.deepEqual((await call(other,room.data.token)).data.documents,packet.documents);
});
