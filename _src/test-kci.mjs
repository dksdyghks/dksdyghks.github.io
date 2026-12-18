import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const read=q=>readFileSync(new URL(q,import.meta.url),'utf8');
const json=q=>JSON.parse(read('../1502/kci/'+q+'.json'));
const idx=json('law/index'), records=Object.keys(idx.months).flatMap(k=>json('law/'+k));
const source=appText(new URL('site/shelf/app.js',import.meta.url));
const cut=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)+1));
const {merge,law,scope} = Function('pfind',cut('const kciOrder =','const kciMonth =')+cut('const kciMonthKey =','const kciExtras =')+cut('function ppScope','function ppTrouble')+';return {merge:kciMergeMonth,law:kciLawRow,scope:ppScope}')({NAMES:{nanet:'국회도서관'}});
test('every dated article is counted once and introductory months contain more than one journal',()=>{
  assert.equal(records.length,new Set(records.map(x=>x.id)).size);
  assert.ok(records.every(r=>(r.a||[]).every(a=>!/(?:orcid\.org|\d{4}-\d{4}-\d{4}-[\dX]{4}|†)/i.test(a))));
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
    return Function('store','fetch','navigator',code+';return {search,journals,article,issues}')(store,fetch,{onLine:true});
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
  test(room+' direct ID and case-number searches reject adjacent IDs and date-like strings',async()=>{
    const {search,article}=load();
    assert.equal((await article('ART003414947')).journal,'행정법연구');
    assert.equal(await article('ART003414947x'),null);
    assert.equal(await article('ART999999999'),null);
    const a=await search('2020헌마1743'),b=await search('２０２０ 헌 마 １７４３');
    assert.ok(a.total>0);assert.deepEqual(b.rows,a.rows);
    assert.equal((await search('2020헌마17430')).total,0);
    for(const [num,id] of [['2024모730','ART003395286'],['2025 도4422','ART003395286'],['2013다202120','ART002073488'],['2011두13729','ART002073488']]){
      assert.ok((await search(num)).rows.some(row=>row.id===id),num);
    }
    const refs=JSON.parse(read('../1502/kciq/fast/refs.json')).data;
    assert.ok(!Object.keys(refs).some(k=>/^\d+(?:년|조|월|일)/.test(k)));
  });
  test(room+' each verified issue shows its exact KCI table of contents and paper count',async()=>{
    const {issues}=load(),cache=new Map();
    for(const issue of json('issues')){
      const first=records.find(x=>x.id===issue.ids[0]);
      const key=issue.j+'\u0001'+first.p;
      if(!cache.has(key))cache.set(key,await issues(key));
      const item=cache.get(key).issues.find(x=>x.key===[issue.v,issue.i,issue.y].join('|'));
      assert.equal(item?.n,issue.ids.length,key);
      const url=new URL(item.kciUrl);
      assert.equal(url.origin,'https://www.kci.go.kr');
      assert.equal(url.searchParams.get('sereId'),issue.sere);
      assert.equal(url.searchParams.get('volIsseId'),issue.vol);
    }
  });
  test(room+' ignores cross-release rows and retries after a transient mismatch',async()=>{
    let count=0; const {search}=load(u=>u.pathname.endsWith('m0.json')&&!count++);
    const recovered=await search('',{size:1});
    assert.equal(count,2);
    assert.deepEqual(recovered,await load().search('',{size:1}));
    assert.deepEqual(await search('',{size:1}),recovered);
    assert.equal(count,2);
    let attempts=0;
    const stuck=load(u=>u.pathname.endsWith('m0.json') && ++attempts);
    await assert.rejects(stuck.search('',{size:1}),{changed:true});
    assert.equal(attempts,2);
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

test('pasted KCI addresses only accept a paper identifier, never a look-alike domain or query text',()=>{
  const paperId=Function(cut('function paperId(','async function exactPaper(')+';return paperId')();
  for(const q of ['KCI_FI003414947.pdf','ART003414947','https://www.kci.go.kr/kciportal/landing/article.kci?arti_id=ART003414947','https://www.kci.go.kr/kciportal/ci/sereArticleSearch/ciSereArtiView.kci?sereArticleSearchBean.artiId=ART003414947&extra=unrelated'])
    assert.equal(paperId(q),'ART003414947');
  for(const q of ['https://www.kci.go.kr.example.org/?artiId=ART003414947','ART003414947X','file:///a?artiId=ART003414947'])assert.equal(paperId(q),'');
});
test('a partial, duplicate, off-month or repeated KCI page cannot move the cursor',()=>{
  const complete=Function(cut('const kciMonthKey =','const kciExtras =')+';return kciPageComplete')();
  const rows=Array.from({length:100},(_,i)=>({id:'ART'+(900000000+i),y:'2026',m:'11'}));
  const ok=(list,total=115,st={page:1})=>complete({rows:list,total},'2026-11',st);
  assert.ok(ok(rows));assert.ok(ok([],0));assert.ok(!ok(rows.slice(0,90)));
  assert.ok(!ok([...rows.slice(1),rows[1]]));assert.ok(!ok([{...rows[0],m:'10'},...rows.slice(1)]));
  assert.ok(!ok(rows.slice(-15),115,{page:2,seen:new Set(rows.map(x=>x.id))}));
  assert.ok(ok(rows.slice(-15),115,{page:2}));
});
test('case lookup rejects neighbouring digits, merges catalogues, reports partial outages and retries',async()=>{
  const js=read('site/shelf/pfind.js').replace(/^import .*$/gm,'').replace(/^export /gm,'');
  const clean=x=>String(x||''),papers={clean,mainTitle:clean,tidyTitle:clean,norm:clean};
  const {ASK,caseResults}=Function('papers','api','naming','kciq','terms',js+';return {ASK,caseResults}')(papers,{},{personName:clean,hangulize:clean},{},{});
  let count=0;
  const hit={kci:'ART123456789',t:'2020 헌마 1743 결정 평석',a:['가'],y:2026};
  ASK.idx=async()=>{count++;return {rows:[{...hit,src:'idx'},{t:'2020헌마17430 결정',src:'idx'}],total:2}};
  ASK.kci=async()=>({rows:[{...hit,src:'kci'}],total:1});
  ASK.so=async()=>({rows:[{t:'절차',ab:'12020헌마1743',src:'so'}],total:1});
  ASK.nanet=async()=>{throw Error('offline')};
  const first=await caseResults('2020 헌마1743',{shelf:()=>true});
  assert.equal(first.rows.length,1);assert.equal(first.failed,1);assert.ok(first.rows[0].onShelf);
  ASK.nanet=async()=>({rows:[],total:0});
  assert.equal((await caseResults('2020헌마1743')).failed,0);assert.equal(count,2);
  assert.equal((await caseResults('비공개 텍스트')).rows.length,0);assert.equal(count,2);
});
for (const room of ['1502','0608']) {
  test(room+' monthly archive survives offline reload and rejects corrupt or older snapshots',async()=>{
    const app=appText(new URL('../'+room+'/app.js',import.meta.url));
    const logic=app.slice(app.indexOf('const kciUrl = (path)'),app.indexOf('const monthName ='))+
      app.slice(app.indexOf('const kciMonthKey ='),app.indexOf('const kciFields ='));
    const kv=new Map(),store={get:async(_,k)=>kv.get(k),put:async(_,k,v)=>kv.set(k,v)};
    const index=json('law/index'),month='2026-11';
    let hits=0,network=true,malformed=false;
    const fetch=async u=>{
      if (!network)throw Error('offline');
      assert.ok(u.pathname.startsWith('/1502/kci/law/'));
      if (u.pathname.endsWith('/index.json'))return {ok:true,json:async()=>structuredClone(index)};
      hits++;
      const data=read('..'+u.pathname);
      assert.equal(u.searchParams.get('rev'),index.checks[month]);
      return {ok:true,arrayBuffer:async()=>new TextEncoder().encode(malformed?data.replace('ART','AXT'):data).buffer};
    };
    const load=()=>Function('store','fetch','location','navigator',logic+';return {kciMonth,kciIndex}')(store,fetch,{href:'https://0128.kr/'+room+'/'},{onLine:network});
    let api=load(),idx=await api.kciIndex();
    malformed=true;
    assert.equal((await api.kciMonth(month,idx)).length,0);
    malformed=false;
    const [one,two]=await Promise.all([api.kciMonth(month,idx),api.kciMonth(month,idx)]);
    assert.equal(hits,2);assert.equal(one.length,index.months[month]);assert.equal(one,two);
    network=false;api=load();idx=await api.kciIndex();
    assert.equal(idx.cached,true);assert.deepEqual(await api.kciMonth(month,idx),one);
    assert.deepEqual(await api.kciMonth('2026-10',idx),[]);
    idx.checks[month]='0123456789abcdeffedc';
    assert.deepEqual(await api.kciMonth(month,idx),[]);
    network=true;api=load();idx=await api.kciIndex();
    assert.equal((await api.kciMonth(month,idx)).length,one.length);assert.equal(hits,2);
  });
}

import * as cases from './site/shelf/cases.js';
import * as laws from './site/shelf/laws.js';
import { appText } from './lib-app-source.mjs';
for(const room of ['1502','0608']){
 const app=appText(new URL('../'+room+'/app.js',import.meta.url));
 const pick=(a,b)=>app.slice(app.indexOf(a),app.indexOf(b,app.indexOf(a)));
 const render=Function('cases','laws',pick('const unbidi','const safeHref')+pick('function paperCaseText','const paperOrigins')+';return paperCaseText')(cases,laws);
 test(room+' paper detail links complete decisions and court citations without modifying the text',()=>{
   const title='김나루 & <연구> (２０２３ 헌라 ５) 및 대법원 2022. 5. 13. 선고 2017도3884 판결';
   const linked=render(title);
   assert.match(linked,/data-paper-ref="2023헌라5" data-judicial="case"/);
   assert.match(linked,/data-paper-ref="대법원 2022-05-13 2017도3884" data-judicial="court"/);
   assert.equal(linked.replace(/<[^>]+>/g,''),title.replace('&','&amp;').replace('<연구>','&lt;연구&gt;'));
   assert.match(render('부산고등법원 2019나53658 판결'),/data-paper-ref="부산고등법원 2019나53658"/);
   assert.equal((render('2020헌마1743·1744 결정').match(/data-paper-ref/g)||[]).length,1);
   for (const bad of ['12020헌마1743','2020헌마17435','2020헌마0','대법원 2199도1111 판결','법원 12017도3884 판결','대법원 2020도12345678 판결','제2024호 3쪽','2026. 5. 31.']) {
     assert.equal(render(bad),bad);
   }
   assert.ok(records.some(r=>r.id==='ART003326842' && render(r.t).includes('data-paper-ref="2023헌라5"')));
   assert.match(app,/p\.innerHTML = paperCaseText\(r.ab\)/);
   assert.ok(app.includes('paperCaseText(abs)'));
 });
 test(room+' every linked number can retrieve its source paper from the fast index',()=>{
   const ids=JSON.parse(read('../1502/kciq/fast/articles.json')).data;
   const refs=JSON.parse(read('../1502/kciq/fast/refs.json')).data;
   let checked=0;
   for (const r of records) for (const value of [r.t,r.ab]) {
     for(const m of render(value).matchAll(/data-paper-ref="([^"]+)"/g)){
       const no=m[1].split(' ').pop();
       assert.ok(refs[no]?.some(([ix])=>ids[r.id]===ix),r.id+' '+no);
       checked++;
     }
   }
   assert.ok(checked>=200);
 });
 test(room+' paper navigation keeps a bounded return path with no text in history or URLs',()=>{
   let trigger, calls=[],history={state:{nav:{kind:'papers'},sheet:true},replaceState(r){this.state=r;}};
   let n=0;
   const wire=Function('S','rid','history','caseSheet','courtSheet','reopenSheet',pick('const paperOrigins','const kciRequests')+';return {wirePaperCases,paperOrigins,returnFromCitation}')({},()=>String(++n),history,(...a)=>calls.push(a),(...a)=>calls.push(a),r=>{calls.push(r);return true});
   const box={addEventListener:(_,fn)=>trigger=fn,scrollTop:320,isConnected:true};
   wire.wirePaperCases(box,()=> 'private article metadata');
   const click=()=>trigger({target:{closest:()=>({dataset:{paperRef:'2023헌라5',judicial:'case'}})},stopPropagation(){}});
   assert.equal(calls.length,0);click();
   assert.deepEqual(calls[0],['2023헌라5',[{kind:'paper',key:'1',scroll:320}]]);
   assert.equal(JSON.stringify(history.state).includes('private'),false);
   wire.returnFromCitation(calls[0][1],()=>assert.fail());
   assert.equal(calls[1].scroll,320);
   for(let i=0;i<10;i++)click();
   assert.equal(wire.paperOrigins.size,8);
   assert.equal(wire.paperOrigins.has('1'),false);
   box.isConnected=false;click();assert.equal(n,11);
 });
 test(room+' preloaded modules have exactly the URLs imported by this build; reader and search come after the PIN',()=>{
    const head=read('../'+room+'/index.html');
    const map=JSON.parse(head.match(/<script type="importmap">(.*?)<\/script>/)?.[1]||'{}').imports||{};
    const url=head.split('href="store.js?v=')[1].split('"')[0];
    assert.ok(app.includes("from './store.js'"));
    assert.equal(map['./store.js'],'./store.js?v='+url);
    // (the lock screen fetches only the entry and its static imports: the rest is imported once the PIN is typed)
    assert.deepEqual([...head.matchAll(/rel="modulepreload" href="([\w.-]+)\?/g)].map(m=>m[1]).sort(),['app.js','notebook-sync.js','store.js']);
    for(const name of ['pfind','reader']) {
      assert.ok(!app.includes("from './"+name+".js"),name+' is not a static import');
      assert.ok(app.includes("import('./"+name+".js')"));
      assert.match(map['./'+name+'.js']||'',new RegExp('^\\./'+name+'\\.js\\?v=[a-f0-9]{10}$'));
    }
 });
}
