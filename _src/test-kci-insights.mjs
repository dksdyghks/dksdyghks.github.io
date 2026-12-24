import { plainCss } from './plain-css.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {joinMonths,period,compare,mount,preferences,matcher} from './site/shelf/kci-insights.js';
import { loadPart } from './lib-module-harness.mjs';
const read=f=>readFileSync(new URL(f,import.meta.url),'utf8');
const row=(i,t,extra={})=>({id:'ART'+String(i).padStart(9,'0'),y:2026,m:6,j:'법학연구',p:'법학회',t,...extra});
const month=(rows,ids=[])=>joinMonths([['2026-06',rows]],id=>ids.includes(id));
test('the default range includes six previous months, the current month if available, and no future or undated rows',()=>{
  const span=period(['2026-00','2026-05','2026-11','2026-07','2026-06','2026-07','2027-01','bad'],'2026-12');
  assert.deepEqual(span,{months:['2026-05','2026-06','2026-07','2026-11'],from:'2026-06',to:'2026-11'});
  const jan=period(['2025-06','2025-07','2026-01'],'2026-01');
  assert.equal(jan.from,'2025-07');assert.equal(jan.to,'2026-01');
  assert.deepEqual(period([],'2026-12').months,[]);
});
test('the full journal range includes filtered titles and device additions, excludes undone, off-month and duplicate records',()=>{
  const common=row(10,'동일 제목'),hidden=row(11,'동일 제목',{pub:0}),extra=row(12,'추가 논문',{j:'',journal:'공법연구'});
  const rows=[common,hidden,common,extra,{...hidden,m:2,id:'ART000000300'},{...common,id:'bad'}];
  const before=JSON.stringify(rows);
  const on={[common.id]:false,[hidden.id]:true,[extra.id]:true};
  const result=compare(joinMonths([['2026-06',rows]],id=>on[id]));
  assert.equal(result.total,3);assert.equal(result.h,2);
  assert.equal(result.hidden[1].j,'공법연구');
  assert.equal(JSON.stringify(rows),before);
  assert.ok(result.hidden.every(x=>!('id' in x)));
});
test('group contrast uses the remainder, including titles without a topic, and excludes tiny groups from leading claims',()=>{
  const docs=Array.from({length:20},(_,i)=>row(i,i<6?'선거법과 기본권':i<8?'형법':'기타 논고'));
  const r=compare(month(docs,docs.slice(0,8).map(x=>x.id)));
  const v=r.groups[0].find(x=>x.label.includes('선거'));
  assert.equal(v.k,6);assert.equal(v.n,6);assert.equal(v.rest,2/14);
  assert.equal(r.total,20);assert.equal(r.h,8);
  assert.deepEqual(r.rank(r.groups[0]).high.map(x=>x.k),[6,6]);
  const inverse=compare(month(docs,docs.slice(8).map(x=>x.id)));
  assert.equal(inverse.rank(inverse.groups[0]).low.length,2);
  for(const ids of [[],docs.map(x=>x.id)]){
    const flat=compare(month(docs,ids));
    assert.deepEqual(flat.rank(flat.groups.flat()),{high:[],low:[]});
  }
});
test('a word counts at most once per title, journal homonyms are split by publisher and overlapping methods stay distinct',()=>{
  const docs=Array.from({length:10},(_,i)=>row(i,'선거법과 선거법의 미국 입법 비교',{p:i<5?'연구소':'학회'}));
  const r=compare(month(docs,docs.slice(0,5).map(x=>x.id)));
  assert.equal(r.groups[2].find(x=>x.label==='선거법').n,10);
  assert.ok(r.groups[1].some(x=>x.label.includes('외국법')));
  assert.ok(r.groups[1].some(x=>x.label.includes('입법')));
  assert.equal(r.groups[3].length,2);
  assert.equal(r.rank(r.groups[3]).high[0].label,'법학연구 · 연구소');
  assert.equal(r.groups[2].find(x=>x.label==='선거법').rest,null);
});
test('a missing month prevents a partial result and a closed sheet cannot be updated',async()=>{
  const from={value:'2026-06'},to={value:'2026-07'},out={},root={isConnected:true,querySelectorAll:()=>[from,to],querySelector:()=>out};
  const button={};out.querySelector=()=>button;
  const options={keys:[from.value,to.value],today:to.value,load:async k=>k===from.value?[row(1,'선거')]:[],hidden:()=>true};
  await mount(root,options);assert.match(out.innerHTML,/보류/);assert.doesNotMatch(out.innerHTML,/%/);
  assert.equal(typeof button.onclick,'function');
  root.isConnected=false;await button.onclick();assert.doesNotMatch(out.innerHTML,/보류/);
});
test('the insights module has no network, storage, external sharing or mutation of preferences',()=>{
  const src=read('site/shelf/kci-insights.js');
  assert.doesNotMatch(src,/\b(?:fetch|XMLHttpRequest|WebSocket|localStorage|sessionStorage|indexedDB|navigator|kciSetHidden|api|store|document\.cookie|location|clipboard|sendBeacon|import)\b/);
  const all=JSON.parse(read('../1502/kci/law/index.json')).months;
  const selected=Object.keys(all).filter(k=>k>='2026-06'&&k<='2026-11');
  const set=selected.map(k=>[k,JSON.parse(read('../1502/kci/law/'+k+'.json'))]);
  const rows=joinMonths(set,()=>false);
  assert.equal(rows.length,selected.reduce((n,k)=>n+all[k],0));
  assert.equal(compare(rows).h,0);
});
test('1502 topic filter uses titles across all journals, with editable literal terms and no inherited selections',()=>{
  const normal=matcher(null);
  assert.ok(normal(row(1,'선거 관리와 개헌',{pub:0})));
  assert.ok(normal(row(2,'공무원의 적극행정')));
  assert.ok(normal(row(3,'디지털 포렌식과 영장주의')));
  assert.ok(!normal(row(4,'특허 출원의 법적 요건',{j:'헌법학연구'})));
  const custom=matcher({labels:[],terms:'  특허 출원, C++ , c++ '});
  assert.ok(custom(row(4,'특허출원의 법적 요건')));
  assert.ok(custom(row(4,'C++')));
  assert.ok(!custom(row(3,'선거 관리')));
  const said=ab=>custom(row(3,'선거 관리',{ab}));   // (in the abstract, as written)
  assert.deepEqual(['이 글은 특허  출원을 본다','C++ 코드','이 특허출원인','그 기특허 및 출원','C'].map(said),[true,true,true,false,false]);
  const ai=matcher({labels:[],terms:'AI'}); assert.deepEqual([ai(row(3,'소송',{ab:'AI법을'})),ai(row(3,'소송',{ab:'he said'}))],[true,false]);
  assert.deepEqual(preferences({labels:['unknown']}),preferences());
});
test('only 1502 ships the topic controls and the versioned comparison module',()=>{
  const html=read('../1502/index.html'),files=JSON.parse(read('../1502/release.json')).files;
  const js=read('../1502/kci-view.js');
  const at=html.match(/src="(kci-view\.js\?v=\w+)"/)[1];
  assert.ok(at in files);
  assert.ok(js.includes("from './kci-insights.js'"));
  assert.ok(js.includes("from './store.js'"));
  assert.ok(Object.keys(files).some(k=>k.startsWith('kci-insights.js?v=')));
  assert.equal(read('../1502/kci-insights.js'),read('site/shelf/kci-insights.js'));
  assert.equal(plainCss(read('../1502/kci-view.css')),read('site/shelf/kci-view.css'));
  assert.equal(js.replace(/\?v=[a-z0-9]+/g,''),read('site/shelf/kci-view.js'));
  for(const file of ['index.html','app.js','sw.js'])assert.doesNotMatch(read('../0608/'+file),/kci-insights|kci-view|kci:focus|숨김 분석/);
  const local=js.slice(0,js.indexOf('const journals='));
  assert.equal(local.match(/\bfetch\(/g)?.length,1);
  assert.ok(js.includes("fetch('./kci/law/'+key+'.json?rev='+check,{credentials:'omit',referrerPolicy:'no-referrer'"));
  assert.equal(js.match(/\bput\(/g)?.length,1);
  assert.ok(js.includes("put('kv',focusKey,next)"));
  assert.doesNotMatch(local,/api\.|sendBeacon|https?:|XMLHttpRequest|WebSocket/);
});
test('a valid saved month stays offline, and an invalid month cannot make a request',async()=>{
  const idx=JSON.parse(read('../1502/kci/law/index.json')), k='2026-11';
  const data=JSON.parse(read('../1502/kci/law/'+k+'.json'));
  const cache={rows:data,check:idx.checks[k]};
  // (kci-view.js as shipped: the device's store and the network are played)
  const {readMonth:query}=await loadPart(new URL('site/shelf/',import.meta.url),'kci-view.js',
    {get:async()=>cache,put:async()=>{},navigator:{onLine:false},fetch:()=>assert.fail('network')},{expose:['readMonth']});
  assert.equal((await query(k,idx)).length,idx.months[k]);
  assert.equal(await query('../' + k,idx),null);
  cache.rows=data.slice(1);
  assert.equal(await query(k,idx),null);
});
test('public society lookup distinguishes homonymous journals and ambiguous matches',async()=>{
  const {societyOf:find}=await loadPart(new URL('site/shelf/',import.meta.url),'kci-view.js',{},{expose:['societyOf']});
  const id='ART003361447', a={sere:'002101',ids:[id],j:'법학연구'}, b={...a,sere:'001305'};
  assert.equal(find([a],id,a.j,'법학연구원').host,'ils');
  assert.equal(find([b],id,a.j,'한국법학회').host,'koreanlaw');
  assert.equal(find([a],id,a.j,'법학연구소'),undefined);
  assert.equal(find([a,b],id,a.j,'법학연구원'),undefined);
  assert.equal(find([a],id,a.j,'한국법학회'),undefined);
  assert.equal(find([{...a,sere:'__proto__'}],id,a.j,'법학연구원'),undefined);
  assert.equal(find([a],id+'1',a.j,'법학연구원'),undefined);
});
