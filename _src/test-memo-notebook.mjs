import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import { appText } from './lib-app-source.mjs';

for(const dir of ['site/shelf','../1502','../0608']){
  const s=await import(new URL(dir+'/store.js',import.meta.url));
  const note=(id,body='논점',topics=[],p=1)=>({id,rev:'r'+id,p,end:p,y:.3,rect:[.1,.3,.4,.02],quote:'원문',body,category:'비판·반론',topics,created:1,updated:2});
  const backup=(room,notes)=>({format:'0128-reading-memos',version:1,room,documents:[{fileId:'paper1',title:'헌법 연구',notes}]});
  test(dir+' normalize and delimit custom research topics without turning them into markup or an unbounded list',()=>{
    assert.deepEqual(s.memoTopics(' 선거관리, 行政法， ＡＩ, AI, 영장주의,\n법률유보, 추가 '),['선거관리','行政法','AI','영장주의','법률유보']);
    assert.deepEqual(s.memoTopics(['A B','AB','a  b',null,1]),['A B','AB']);
    assert.equal(s.memoTopics('a'.repeat(100))[0].length,80);
  });
  test(dir+' prior local notes and new topic notes produce a validated room-only transfer',()=>{
    const old=note('a');delete old.topics;
    const parsed=s.parseMemoBackup(backup('1502',[old,note('b','내 기록',['논점 1'])]),'1502');
    assert.deepEqual(parsed[0].notes.map(m=>m.topics),[[],['논점 1']]);
    assert.equal(parsed[0].notes[0].category,old.category);
    assert.equal(parsed[0].notes[0].fileTitle,'헌법 연구');
    assert.notEqual(s.readingMemoKey('1502','paper1'),s.readingMemoKey('0608','paper1'));
    assert.throws(()=>s.parseMemoBackup(backup('0608',[old]),'1502'));
    for(const bad of [{...old,body:'x'.repeat(4001)},{...old,p:-1},{...old,rect:[-1,0,1,1]},{...old,category:'<script>'},{...old,id:'../token'}]){
      assert.throws(()=>s.parseMemoBackup(backup('1502',[bad]),'1502'));
    }
    assert.throws(()=>s.parseMemoBackup(backup('1502',[old,old]),'1502'));
    assert.throws(()=>s.parseMemoBackup({...backup('1502',[old]),documents:[{fileId:'../token',notes:[old]}]},'1502'));
    const injected=s.parseMemoBackup(backup('1502',[{...old,token:'secret',__proto__:null}]),'1502');
    assert.equal(injected[0].notes[0].token,undefined);
  });
  test(dir+' import never overwrites a local conflicting revision and repeating a transfer is idempotent',()=>{
    const a=note('a','내 수정'),changed={...a,rev:'other',body:'다른 기기 수정'},b=note('b','새 메모');
    let n=0;const id=()=> 'copy'+(++n);
    const one=s.mergeMemoBackup([a],[changed,b],id);
    assert.deepEqual([one.added,one.conflicts,one.skipped],[2,1,0]);
    assert.deepEqual(one.list[0],a);assert.equal(one.list[1].originId,'a');assert.equal(one.list[1].conflict,true);
    const two=s.mergeMemoBackup(one.list,[changed,b],id);
    assert.deepEqual([two.added,two.conflicts,two.skipped],[0,0,2]);assert.deepEqual(two.list,one.list);
  });
  test(dir+' multi-document search includes title, original quote, own argument, and independent topic filters',()=>{
    const rows=[{fileId:'p1',title:'선거관리의 독립성',note:note('a','헌법적 정당성',['선거관리','A B'])},
      {fileId:'p2',title:'행정쟁송',note:{...note('b','영장주의',['AB'],0),category:'핵심',quote:'선거관리 판례'}}];
    assert.deepEqual(s.filterMemoRows(rows,{query:'선거관리'}).map(x=>x.fileId),['p2','p1']);
    assert.deepEqual(s.filterMemoRows(rows,{query:'선거 관리 영장'}).map(x=>x.fileId),['p2']);
    assert.deepEqual(s.filterMemoRows(rows,{query:'핵심'}),[]);
    assert.deepEqual(s.filterMemoRows(rows,{query:'비판·반론'}),[]);
    assert.deepEqual(s.filterMemoRows(rows,{topic:'A B'}).map(x=>x.fileId),['p1']);
    assert.deepEqual(s.filterMemoRows(rows,{query:'원문'}).map(x=>x.fileId),['p1']);
  });
  test(dir+' global notebook has a normal navigation entry and only reads room-scoped memo records',()=>{
    const app=appText(new URL(dir+'/app.js',import.meta.url));
    assert.match(app,/\['memos','memo','메모'\]/);
    assert.match(app,/n\.kind === 'memos' \? '#memos'/);
    const memos=readFileSync(new URL(dir+'/app-memos.js',import.meta.url),'utf8');
    const view=memos.slice(memos.indexOf('function renderMemoView('),memos.indexOf('\nexport {'));
    assert.match(view,/store\.readingMemoRecords\(ROOM\)/);
    assert.match(view,/store\.importMemoBackup\(data,ROOM\)/);
    assert.match(view,/memoRect:m\.rect/);
    assert.doesNotMatch(view,/data-mfilt="category"|mn-kind|m\.category/);
    assert.match(view,/data-mfilt="topic"/);
    assert.match(view,/data-mfilt="sort"/);
    assert.doesNotMatch(view,/api\.|fetch\(|store\.entries\(/);
  });
}
for (const dir of ['site/shelf','../1502','../0608']) {
  const s=await import(new URL(dir+'/store.js',import.meta.url));
  test(dir+' large Korean backups can be restored part by part without missing or repeating a note',async()=>{
    const notes=Array.from({length:950},(_,i)=>({id:'n'+i,rev:'m'+i,p:1,end:1,y:.3,category:'핵심',created:1,updated:1,body:'영장주의'.repeat(1000),quote:''}));
    const data={format:'0128-reading-memos',version:1,room:'1502',documents:[{fileId:'paper1',notes},{fileId:'paper2',notes:notes.slice(0,10)}]};
    const parts=s.memoBackupParts(data,'1502');
    assert.ok(parts.length>=2);
    const actual=[];
    for(const part of parts){
      assert.ok(part.size<=10*1024*1024);
      const parsed=s.parseMemoBackup(JSON.parse(await part.text()),'1502');
      for(const d of parsed)for(const m of d.notes)actual.push([d.fileId,m.id,m.body.length]);
    }
    assert.deepEqual(actual,data.documents.flatMap(d=>d.notes.map(m=>[d.fileId,m.id,m.body.length])));
  });
}
