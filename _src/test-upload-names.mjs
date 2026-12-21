import {test} from 'node:test';
import assert from 'node:assert/strict';
import {loadShelf,loadPart} from './lib-module-harness.mjs';
import * as naming from './site/shelf/naming.js';
import * as biblio from './site/shelf/biblio.js';
import * as papers from './site/shelf/papers.js';
import * as kci from './site/shelf/kci.js';

const dir=new URL('./site/shelf/',import.meta.url);
const title='개정(안)을 통한 국가수사본부의 합리적 역할방안 정립에 관한 논의';
const row={id:'ART002985613',t:title,a:['박호현','이동원'],doi:'10.53066/mlr.2023.22.1.25'};
const joined='박호현·이동원_'+title;
const file={name:'KCI_FI002985613 (1).pdf'};
const read=(authors=null,body='박 호 현 2) 3) 이 동 원')=>({title,authors,ev:{
  page:{title,authors},texts:[title+'\n'+body],printed:{doi:row.doi}
}});
async function setup(rows=[row]) {
  const S={prefs:{}}, calls=[];
  const kciq={
    article:async id=>{calls.push(id);return rows[0]},
    search:async q=>{calls.push(q);return {rows,total:rows.length}}
  };
  const m=await loadShelf(dir,'app-paper-info.js',{naming,biblio,papers,S,LOCAL_KCI:true,kciq,
    kci:{...kci,journals:async()=>[]},research:{mine:async()=>null}});
  return {...m,S,calls,kciq};
}
test('KCI duplicate download names carry the number but no title',async()=>{
  const {confirmOf,calls}=await setup();
  assert.equal(naming.nameParts(file.name).title,'');
  assert.equal((await confirmOf(file,read())).name,joined);
  assert.deepEqual(calls,[row.id]);
});
test('unnamed publisher download needs matching printed authors and one record',async()=>{
  const f={name:'download.pdf'};
  const {confirmOf}=await setup();
  assert.equal((await confirmOf(f,read())).name,joined);
  assert.equal((await confirmOf(f,read(null,'다른 사람'))).name,null);
  assert.equal((await (await setup([row,{...row,id:'ART002985614'}])).confirmOf(f,read())).name,null);
});
test('a repeated but wrong author, title or DOI must not replace a filename',async()=>{
  const r=read(row.a);
  r.ev.texts.push(title+' / 박호현 · 이동원');
  assert.equal(biblio.confirm(r,{}).name,joined);
  for(const x of [{...row,t:title+'의 반론'},{...row,a:['이동원']},{...row,doi:'10.1234/other'}]){
    const c=await (await setup([x])).confirmOf(file,r);
    assert.equal(c.name,null);
    assert.equal(c.suggest.name,null);
  }
  assert.equal((await (await setup()).confirmOf({name:'김철수_'+title+'.pdf'},r)).name,null);
});
test('failed local index, disabled naming and manual locks never force a new name',async()=>{
  const {confirmOf,kciq,calls,S,nameFree}=await setup();
  kciq.article=async()=>{throw Error('offline')};
  assert.equal((await confirmOf(file,read())).name,null);
  assert.equal(nameFree({...file,nameLock:true}),false);
  assert.equal(nameFree({...file,orig:'original.pdf'}),false);
  S.prefs.autoName=false;
  assert.equal(nameFree(file),false);
  assert.equal((await confirmOf({name:'download.pdf'},read())).name,null);
  assert.deepEqual(calls,[]);
});
test('only a full title and its authors identify a manually picked PDF',async()=>{
  const {titleOn,knownConflict}=await loadShelf(dir,'app-upload.js',{naming,papers},{expose:['titleOn','knownConflict']});
  const record={title,authors:row.a,doi:row.doi};
  assert.equal(knownConflict(record,read(row.a)),false);
  assert.ok(knownConflict({...record,title:title+'의 후속 연구'},read(row.a)));
  assert.ok(knownConflict({...record,doi:'10.1234/other'},read(row.a)));
  assert.ok(knownConflict(record,read(['다른저자'])));
  const pg=s=>({items:[{s}]});
  const prefix='선거관리위원회의 독립성과 정치적 중립성에 관한 비교헌법적 연구의 내용과 시사점';
  const wanted=prefix+' - 미국의 사례';
  assert.equal(titleOn([pg(prefix+' - 호주의 사례 박호현')],wanted,['박호현']),false);
  assert.equal(titleOn([pg(wanted+' 국문초록 박호현')],wanted,['박호현']),false);
  assert.equal(titleOn([pg(wanted+' 김철수')],wanted,['박호현']),false);
  assert.equal(titleOn([pg(wanted),pg('박호현')],wanted,['박호현']),false);
  assert.equal(titleOn([pg(wanted+' 박 호 현')],wanted,['박호현']),true);
});
test('bylines separated by detached footnote numbers keep both authors',async()=>{
  const {authorsOf}=await loadPart(dir,'naming.js',{...await import('./site/shelf/cite.js'),...await import('./site/shelf/hanja.js')}, {expose:['authorsOf']});
  assert.deepEqual(authorsOf('박 호 현 2) 3) 이 동 원'),row.a);
  assert.deepEqual(authorsOf('이 윤 용 신 만 중'),['이윤용','신만중']);
  assert.deepEqual(authorsOf('신 이 철 2 )'),['신이철']);
});
