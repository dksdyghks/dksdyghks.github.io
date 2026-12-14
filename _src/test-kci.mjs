import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const read=q=>readFileSync(new URL(q,import.meta.url),'utf8');
const json=q=>JSON.parse(read('../1502/kci/'+q+'.json'));
const idx=json('law/index'), records=Object.keys(idx.months).flatMap(k=>json('law/'+k));
const source=read('site/shelf/app.js');
const cut=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)+1));
const {merge,law,scope} = Function('pfind',cut('const kciOrder =','const kciMonth =')+cut('const kciMonthKey =','const kciExtras =')+cut('function ppScope','function ppTrouble')+';return {merge:kciMergeMonth,law:kciLawRow,scope:ppScope}')({NAMES:{nanet:'국회도서관'}});
test('every dated article is counted once and introductory months contain more than one journal',()=>{
  assert.equal(records.length,new Set(records.map(x=>x.id)).size);
  for (const [key,n] of Object.entries(idx.months)) assert.equal(json('law/'+key).length,n);
  const nov = json('law/2026-11');
  for(const j of ['저스티스','행정법연구','토지공법연구']) assert.ok(nov.some(x=>x.j===j));
  assert.ok(nov.some(x=>x.id==='ART003414947' && x.j==='행정법연구' && x.fp==='31'));
});
test('month filters retain preference and hidden choices without double-counting direct hits',()=>{
  const sep=json('law/2026-09');
  const all=merge(sep,sep,false,()=>false);
  assert.equal(all.length,sep.length);
  assert.ok(merge(sep,[],true,()=>false).length<all.length);
  assert.equal(merge(sep,[],false,id=>id===sep[0].id).length,all.length-1);
  const m={id:'ART003414947',t:'연구',journal:'행정법연구',y:2026,m:11};
  assert.ok(law(m,'2026-11'));assert.equal(law(m,'2026-10'),null);
  assert.equal(law({...m,t:'방법 연구',journal:'식물연구',cat:'생물학'},'2026-11'),null);
});
test('API zero, failure and partial local matches have distinct labels',()=>{
  const v=state=>({state:k=>k==='kci'?{state,total:0}:k==='idx'?{state:'ok'}:null,srcs:[]});
  assert.match(scope(v('err'),new Set(['idx'])),/수집분.*실패/);
  assert.match(scope(v('ok'),new Set()),/직접 조회 0건/);
});
test('KCI XML preserves IDs, author and month and fails closed for invalid records',()=>{
 const q=read('site/shelf/pfind.js');
 const parse=Function(q.slice(q.indexOf('const reEsc'),q.indexOf('/* ---------- each source')).replace(/export /g,'')+';return kciParse')();
 const wrap=(n,inside)=>'<MetaData><outputData><result><total>'+n+'</total></result>'+inside+'</outputData></MetaData>';
 assert.equal(parse(wrap(0,'')).total,0);
 assert.throws(()=>parse(wrap(1,'')));
 assert.throws(()=>parse(wrap(3,'<record>invalid</record>')));
 assert.throws(()=>parse('<MetaData><outputData><result><resultMsg>error</resultMsg></result></outputData></MetaData>'),{code:'kci_refused'});
 const data=parse(wrap(1,'<record><journalInfo><journal-name>행정법연구</journal-name><pub-year>2026</pub-year><pub-mon>11</pub-mon></journalInfo><articleInfo article-id="ART003414947"><title-group><article-title lang="original">연구</article-title></title-group><author-group><author>안동인(소속)</author></author-group></articleInfo></record>'));
 assert.equal(data.rows[0].id,'ART003414947');assert.deepEqual(data.rows[0].a,['안동인']);assert.equal(data.rows[0].m,'11');
});
for (const room of ['1502','0608']) {
  function load(fail) {
    const url = new URL('../'+room+'/kciq.js',import.meta.url);
    const cache=new Map(),store={get:async(_,key)=>cache.get(key),put:async(_,key,data)=>cache.set(key,data),keys:async()=>[]};
    const code=read('../'+room+'/kciq.js').replace(/^import .*$/gm,'').replaceAll('import.meta.url',JSON.stringify(url.href)).replace(/^export /gm,'');
    const fetch=async u=>{
      assert.ok(u.pathname.includes('/1502/kciq/fast/'));
      const data=JSON.parse(readFileSync(fileURLToPath(u),'utf8'));
      if(fail?.(u)) data.v='outdated';
      return {ok:true,json:async()=>data};
    };
    return Function('store','fetch','navigator',code+';return {search,journals}')(store,fetch,{onLine:true});
  }
  test(room+' uses the shipped index for every archive ID, including missing journals and search terms',async()=>{
    const {search,journals}=load();
    const all=await search('',{size:records.length+1});
    assert.deepEqual(new Set(all.rows.map(x=>x.id)),new Set(records.map(x=>x.id)));
    const r=await search('처분의 일부취소');
    assert.ok(r.rows.some(x=>x.id==='ART003414947'));
    const js=await journals();
    for (const j of ['헌법학연구','행정법연구','형사법연구']) {
      const key=js.findIndex(a=>a[0]===j); assert.ok(key>=0);
      const result=await search('',{journal:key,y0:2026,y1:2026,size:80});
      assert.equal(result.rows.length,records.filter(x=>x.y==='2026'&&x.j===j).length);
    }
    assert.equal((await search('',{journal:'없는자료'})).total,0);
  });
  test(room+' ignores cross-release rows and retries after a transient mismatch',async()=>{
    let count=0; const {search}=load(u=>u.pathname.endsWith('m0.json')&&!count++);
    await assert.rejects(search('',{size:1}));
    assert.ok((await search('',{size:1})).rows[0].t);
  });
}
test('a sparse KCI title response gets one independent keyword query and merges duplicate article IDs',async()=>{
 const js=read('site/shelf/pfind.js').replace(/^import .*$/gm,'').replace(/^export /gm,'');
 const calls=[];
 const article=id=>'<record><journalInfo><journal-name>공법연구</journal-name></journalInfo><articleInfo article-id="'+id+'"><article-title lang="original">쟁점과 법률 '+id+'</article-title></articleInfo></record>';
 const api={kciSearch:async p=>{
   calls.push(p);
   const ids=p.keyword?['ART001234567','ART001234568']:['ART001234567'];
   return '<MetaData><outputData><result><total>'+ids.length+'</total></result>'+ids.map(article).join('')+'</outputData></MetaData>';
 }};
 const clean=x=>String(x||''),papers={clean,mainTitle:clean,tidyTitle:clean,norm:clean};
 const {Feed}=Function('papers','api','naming','kciq','terms',js+';return {Feed}')(papers,api,{personName:clean,hangulize:clean},{words:s=>s.split(' ')},{});
 const f=new Feed('공권력','ARTICLE'), s=f.source('kci:rel','kci',{sort:'rel'});
 f.cur={ids:['kci:rel'],add(id,k,o){this.ids.push(id);f.source(id,k,o)}};
 await f.pull(s);await Promise.all([...f.srcs.values()].map(x=>x.p));
 assert.equal(calls.length,2);assert.equal(calls[0].title,'공권력');assert.equal(calls[1].keyword,'공권력');assert.ok(!calls[1].title);
 assert.equal(f.pool.recs.length,2);
});
test('detail API is used only after an unavailable OAI abstract and rejects a different article ID',async()=>{
 const data=new Map(),store={get:async(k,id)=>data.get(id),put:async(k,id,v)=>data.set(id,v)};
 let calls=0;
 const api={kciSearch:async({id})=>{calls++;return {rows:[{id:id==='ART1234567'?id:'ART7654321',ab:'원문 초록'}]}}};
 const fn=Function('kci','pfind','api','store',cut('const kciRequests','function kciSheet')+';return supplementKci')({oaiRecord:async o=>o==='a'?{ab:'초록'}:null},{kciParse:d=>d},api,store);
 const get=()=>fn({id:'ART1234567',o:'missing'});
 assert.equal((await fn({id:'ART1234567',o:'a'})).ab,'초록');assert.equal(calls,0);
 await Promise.all([get(),get()]);assert.equal((await get()).ab,'원문 초록');assert.equal(calls,1);
 assert.equal(await fn({id:'ART1234568'}),null);
});
