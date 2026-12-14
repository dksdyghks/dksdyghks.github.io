import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const load=dir=>readFileSync(new URL(dir+'/app.js',import.meta.url),'utf8');
const section=s=>s.slice(s.indexOf('function relatedMatcher'),s.indexOf('function relatedSheet'));
const code=section(load('site/shelf'));
const {relatedMatcher,relatedPapers}=Function('infoOf','stem','ppHidden','papers',code+';return {relatedMatcher,relatedPapers}')(
 f=>f.paper,s=>s.replace(/\.pdf$/,''),r=>r.hidden,{norm:x=>x,mainTitle:x=>x});
for(const room of ['0608','1502'])test(room+' keeps its own research-to-Log permission and matching logic',()=>{
 const s=load('../'+room);assert.ok(code===section(s));assert.equal(s.includes('로그 초안으로'),room==='1502');
});
const marks=new Map([['a',[{text:'권한의 범위와 남용',p:1},{text:'행정청의 권한 남용을 제한',p:19}]],
 ['b',[{text:'권한',p:0},{text:'남용',p:4}]],['c',[{text:'대법원 2020두1234',p:0}]],['x',[{text:'2020 두 123',p:2}]]]);
const files=['a','b','c','x'].map(id=>({name:'file'+id+'.pdf',id}));
files[2].paper={journal:'공법연구',issue:'제46권',date:'2024'};
test('exact highlighted phrase outranks loose terms, retains its page and excludes current document',async()=>{
 const find=relatedMatcher(),hits=await find('권한 남용',files,marks,'x');
 assert.equal(hits.length,1);assert.equal(hits[0].m.p,19);
 assert.deepEqual(await find('권한 남용',files,marks,'a'),[]);
 assert.equal((await find('남용 권한',files,marks,'x'))[0].m.p,1);
});
test('Korean whitespace, journal and date, case number boundaries and empty searches',async()=>{
 const find=relatedMatcher();
 for(const q of ['공법 연구','공법연구 2024','2024 공법연구'.normalize('NFD')])assert.equal((await find(q,files,marks,'x'))[0]?.f.id,'c');
 for(const q of ['2020두123','2020 두 123'])assert.deepEqual((await find(q,files,marks,'a')).map(x=>x.f.id),['x']);
 assert.deepEqual(await find('  ',files,marks,'a'),[]);
});
test('a higher-ranked late API result displaces the eighth item, excludes hidden and current papers',()=>{
 const pool=Array.from({length:10},(_,i)=>({t:String(i),rank:i+1})), shelf=new Map([['self',{id:'a'}]]);
 const v={keep:r=>!r.ignore,lv:r=>r.other?1:0,cmp:(a,b)=>a.rank-b.rank};
 const top=()=>relatedPapers(pool,v,shelf,'a').map(x=>x.r.t);
 assert.equal(top().length,8);assert.equal(top()[7],'7');
 pool.push({t:'late',rank:0},{t:'self',rank:-1},{hidden:true,rank:-1},{ignore:true,rank:-2},{other:true,rank:-2});
 assert.deepEqual(top(),['late','0','1','2','3','4','5','6']);
});

test('a superseded local query yields early, including inside one very long document',async()=>{
 let now=0,read=0,paused=false;
 const make=Function('infoOf','stem','performance','globalThis','setTimeout',code+';return relatedMatcher')(
   ()=>null,x=>x,{now:()=>now+=6},{},resolve=>{paused=true;resolve()});
 const long=Array.from({length:1000},()=>({get text(){read++;return '문장'}}));
 const hits=await make()('없는 검색어',files,new Map([['a',long]]),'x',()=>!paused);
 assert.ok(paused);assert.ok(read>0&&read<200);assert.deepEqual(hits,[]);
});
test('a new sheet reuses normalized passages but never a previous version of changed text',async()=>{
 const mark={text:'입법 재량'},m=new Map([['a',[mark]]]);
 assert.equal((await relatedMatcher()('입법',files,m,'x')).length,1);
 mark.text='행정 재량';
 assert.equal((await relatedMatcher()('입법',files,m,'x')).length,0);
 assert.equal((await relatedMatcher()('행정',files,m,'x'))[0].m,mark);
});
