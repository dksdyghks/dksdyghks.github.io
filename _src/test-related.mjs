import { plainCss } from './plain-css.mjs';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import { appText } from './lib-app-source.mjs';
import { loadShelf } from './lib-module-harness.mjs';
const load=dir=>appText(new URL(dir+'/app.js',import.meta.url));
const section=s=>s.slice(s.indexOf('function relatedMatcher'),s.indexOf('function relatedSheet'));
const code=section(load('site/shelf'));
// The reader's related papers (app-reading.js) as shipped; its paper descriptions (infoOf) and file stems are played here.
const reading=(dir,env={})=>loadShelf(new URL(dir,import.meta.url),'app-reading.js',
 {infoOf:f=>f.paper,stem:s=>s.replace(/\.pdf$/,''),...env},{expose:['relatedMatcher','relatedPapers']});
const {relatedMatcher}=await reading('site/shelf');
for(const room of ['0608','1502'])test(room+' keeps its own research-to-Log permission and matching logic',()=>{
 const s=load('../'+room);
 assert.equal(section(s).split('function relatedPapers')[0],code.split('function relatedPapers')[0]);
 if(room==='1502')assert.equal(section(s),code);
 assert.equal(s.includes('로그 초안으로'),room==='1502');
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
for(const dir of ['site/shelf','../1502','../0608'])test(dir+' late API results respect ranking, default exclusions and the eight-paper limit',async()=>{
 const {relatedPapers}=await reading(dir,{ppHidden:r=>r.hidden,matchingFile:(shelf,r)=>shelf.get(r.t)});
 const pool=Array.from({length:10},(_,i)=>({t:String(i),rank:i+1})), shelf=new Map([['self',{id:'a'}]]);
 const v={keep:r=>!r.ignore,lv:r=>r.other?1:0,cmp:(a,b)=>a.rank-b.rank};
 const top=()=>relatedPapers(pool,v,shelf,'a').map(x=>x.r.t);
 assert.equal(top().length,8);assert.equal(top()[7],'7');
 pool.push({t:'late',rank:0},{t:'self',rank:-1},{hidden:true,rank:-1},{ignore:true,rank:-2},{other:true,rank:-2});
 assert.deepEqual(top(),['late','0','1','2','3','4','5','6']);
});

for(const [dir,room] of [['site/shelf','1502'],['site/shelf','0608'],['../1502','1502'],['../0608','0608']]){
 test(dir+' '+room+' reader submit and return follow explicit paper search without changing hidden preferences',async()=>{
  const app=load(dir),sheet=citeParts(app,'function relatedSheet(','async function openFile(');
  const code=citeParts(app,'const ppHidden =','function ppPick(')+section(app)+sheet.slice(sheet.indexOf('  const search = () => {'),sheet.lastIndexOf('}'));
  const hidden=new Set(['ART900000999']),q='선거관리위원회';
  const row={kci:'ART900000999',t:'선거관리위원회의 독립성',a:['김연구'],journal:'공법연구',y:'2026'};
  const reader={},feed={pool:{recs:[row],byId:new Set(['k:'+row.kci]),add(r){this.recs.push(r);this.byId.add('k:'+r.kci)}},hear:new Set()},form={},list={children:[],insertBefore(b){this.children.push(b)}};
  const env={ROOM:room,LOCAL_KCI:room==='1502',kciHidden:id=>hidden.has(id),inp:{value:q,blur(){}},clean:s=>s,disconnect:()=>{},
   pfind:{partOf:{idx:x=>({...x,kci:x.id})},feed:()=>feed,view:()=>({srcs:[{state:'ok'}],keep:()=>true,lv:()=>0,cmp:()=>0,start(){}})},
   kciq:{words:q=>[q],bare:x=>x},papers:{norm:s=>s},
   nearby:()=>{},shelfTitles:()=>new Map(),matchingFile:()=>null,mark:'',readableMark:()=>env.mark,
   box:{isConnected:true},results:{},rd:reader,S:{reader,readerId:'other'},esc:s=>s,ppScope:()=>'',elsewhereRow:q=>`<a>${q}</a>`,
   $:key=>key==='form'?form:key==='.list'?list:{},el:()=>({dataset:{}})};
  let links;env.paperLinks=()=>new Promise(r=>links=r);
  const open=Function(...Object.keys(env),'again',code);
  open(...Object.values(env),false);
  assert.equal(list.children.length,0);
  form.onsubmit({preventDefault(){}});
  function check(){
   assert.equal(list.children.length,room==='1502'?1:0);
   if(room==='1502'){
    assert.match(list.children[0].innerHTML,/선거관리위원회의 독립성/);
    assert.doesNotMatch(list.children[0].innerHTML,/숨김|관심 없음|kci-x/);
   }
   assert.deepEqual([...hidden],[row.kci]);
   assert.ok(env.results.innerHTML.endsWith(`<a>${q}</a>`),'the same words asked elsewhere, under the list');
  }
  check();await Promise.resolve();check();
  if(room==='1502'){   // (the publishers' catalogue comes last: the rows on screen take its mark, in the same buttons)
   const b=list.children[0];assert.doesNotMatch(b.innerHTML,/pp-open/);
   env.mark=' <em class="pp-open">PDF</em>';links();await Promise.resolve();
   assert.equal(list.children[0],b);assert.match(b.innerHTML,/pp-open/);env.mark='';
  }
  list.children=[];open(...Object.values(env),true);check();await Promise.resolve();check();
  list.children=[]; feed.pool.recs=[];
  open(...Object.values(env),false); form.onsubmit({preventDefault(){}});
  assert.equal(list.children.length,0);assert.match(env.results.innerHTML,/<a>/);
  // ("no other paper" is a word of every source asked, never of one that could not be)
  for(const [states,said] of [[['ok','ok'],true],[['ok','busy'],false],[['ok','err'],false],[['ok','off'],false]]){
   const status={textContent:'',append(){}},env2={...env,$:key=>key==='[role=status]'?status:env.$(key),el:()=>({}),pfind:{...env.pfind,refused:()=>false,view:()=>({srcs:states.map(state=>({state})),keep:()=>true,lv:()=>0,cmp:()=>0,start(){}})}};
   open(...Object.values(env2),false);form.onsubmit({preventDefault(){}});assert.equal(/다른 일치 논문 없음/.test(status.textContent),said,String(states));
  }
 });
}

test('a superseded local query yields early, including inside one very long document',async()=>{
 let now=0,read=0,paused=false;
 const {relatedMatcher:make}=await reading('site/shelf',{infoOf:()=>null,stem:x=>x,performance:{now:()=>now+=6},setTimeout:resolve=>{paused=true;resolve()}});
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

// Exercise the real text scanner with deterministic pages and an interruptible clock.
function citeParts(s,start,end){
 const a=s.indexOf(start),b=s.indexOf(end,a+1);
 assert.ok(a>=0&&b>a,start);return s.slice(a,b);
}
const cites=s=>citeParts(s,'function citedPassage','// the shelf\'s own papers that name this case');
const scan=s=>citeParts(s,'async function pageHits','/* A new device');
const src=load('site/shelf');
for(const room of ['0608','1502'])test(room+' ships the same citation scanner, comparison and style sheet',()=>{
 const app=load('../'+room);
 assert.equal(cites(app),cites(src));assert.equal(scan(app),scan(src));
 assert.ok(app.includes('onCiting: (kind,no)'));
 assert.ok(readFileSync(new URL('../'+room+'/reader-cite.js',import.meta.url),'utf8').includes('this.o.onCiting(v.kind,v.no)'));   // (the reader's citation box)
 assert.equal(plainCss(readFileSync(new URL('../'+room+'/app.css',import.meta.url),'utf8')),readFileSync(new URL('site/shelf/app.css',import.meta.url),'utf8'));
});
// The citation scanner (app-search.js pageHits) and the cited-case panel (app-bills.js) as shipped; the shelf's papers are played.
async function citeHarness(papers,extra={}){
 const env={naming:{HAS_HAN:/[一-龥]/,hangulize:s=>s,soft:s=>s,searchForm:s=>s},
  liveFiles:()=>papers,texted:new Set(papers.map(x=>x.id)),textOf:async f=>f.text,printedOf:(_,o)=>o,...extra};
 return loadShelf(new URL('site/shelf',import.meta.url),['app-search.js','app-bills.js'],env,{expose:['citedPair','citedPanel']});
}
const paper=(id,...pages)=>({id,name:id+'.pdf',text:{pages,labels:{confident:true,offset:15}}});
const samplePapers=[paper('가','판례 2022 헌마 12 등\n참조','개정 전 2022헌마12','2022헌마12'),
 paper('나','쟁점','관련 2022헌마12','2022헌마12 결정'),paper('다','2022헌마12'),
 paper('라','12022헌마12','2022헌마123','2022헌마 123')];
async function examples(h){
 const updates=[];
 await h.pageHits(['2022헌마12'],()=>true,(rs,done,all)=>{if(done===all)updates.push(rs)},null,true);
 assert.equal(updates.length,1);return updates[0];
}
for(const dir of ['site/shelf','../1502','../0608'])test(dir+' 관련 자료 lists the shelf by its titles when the marks cannot be read',async()=>{
 const nodes={},part=k=>nodes[k]??={value:'',innerHTML:'',addEventListener(){},replaceChildren(){this.innerHTML=''},focus(){},blur(){}},reader={};
 const {relatedSheet}=await loadShelf(new URL(dir,import.meta.url),'app-reading.js',{S:{reader,readerId:'x'},sheet:()=>({classList:{add(){}},isConnected:true}),$:part,esc:String,document:{body:{}},MutationObserver:class{observe(){}disconnect(){}},
  allMarks:async()=>{throw new Error('unread')},liveFiles:()=>[{id:'a',name:'관습헌법의 성립.pdf'},{id:'b',name:'다른 글.pdf'}],infoOf:()=>null,stem:s=>s.replace(/\.pdf$/,''),shownName:f=>f.name,paperLine:()=>'',cases:{caseQuery:()=>null},laws:{courtQuery:()=>null,articleQuery:()=>null},citedCase:()=>null},{expose:['relatedSheet']});
 relatedSheet('관습헌법');for(let i=0;i<5;i++)await new Promise(setImmediate);
 assert.deepEqual([...part('.rel-local').innerHTML.matchAll(/<b>(.+?)<\/b>/g)].map(m=>m[1]),['관습헌법의 성립.pdf']);
});
test('case numbers are bounded on both ends and preserve the source, spacing, offset and PDF index',async()=>{
 const h=await citeHarness(samplePapers);
 const rs=await examples(h);
 assert.deepEqual(rs.map(r=>r.n),[3,2,1]);
 assert.equal(rs[0].passages[0].w,'2022 헌마 12');
 assert.equal(rs[0].passages[0].b,' 등 참조');
 assert.equal(rs[1].passages[0].page,1);
 assert.equal(rs[1].o,15);
 const s=h.citedPassage('가'.repeat(400)+'2022헌마12'+'나'.repeat(400),2,400,408);
 assert.equal(s.a.length,191);assert.equal(s.b.length,191);assert.equal(s.w,'2022헌마12');
});
test('comparison requires distinct papers and keeps the two citation positions independent',async()=>{
 const h=await citeHarness(samplePapers),rs=await examples(h);
 assert.equal(h.citedPair([rs[0],rs[0]]),null);
 const pair=h.citedPair(rs);
 pair.turn(0,1);pair.turn(1,1);pair.turn(1,1);pair.pick(0,1);
 assert.equal(pair.current(0).s.page,1);
 assert.equal(pair.current(1).s.page,2);
 pair.pick(0,2);assert.equal(pair.current(0).r.f.id,'다');assert.equal(pair.current(0).index,0);
 assert.equal(pair.current(1).index,1);
});
test('citation collection is bounded, text search stays unchanged and a closed sheet stops a long scan',async()=>{
 const many=paper('긴 논문',...Array(110).fill('2022헌마12'));
 const [r]=await examples(await citeHarness([many]));
 assert.equal(r.n,110);assert.equal(r.snips.length,3);assert.equal(r.passages.length,40);
 let result;
 await (await citeHarness([many])).pageHits(['2022헌마12'],()=>true,rs=>{result=rs});
 assert.equal(result[0].passages,null);
 let time=0,active=true,count=0;
 const h=await citeHarness([many],{performance:{now(){return time+=8}},setTimeout(cb){active=false;cb()}});
 await h.pageHits(['2022헌마12'],()=>active,()=>count++,null,true);
 assert.equal(active,false);assert.equal(count,1);
});
test('opening both originals uses the chosen source pages and a superseding reader cancels the second PDF',async()=>{
 const calls=[],reader={},S={reader};
 class Option{constructor(text,value){this.text=text;this.value=value}}
 const panes=[];
 const node=()=>({children:[],setAttribute(k,v){this[k]=v},scrollTop:0,clientHeight:100,offsetHeight:16,getBoundingClientRect:()=>({top:40}),
   append(...els){this.children.push(...els)},querySelector(key){return this[key]}});
 const el=(tag,cls)=>{
   const n=node();
   if(cls==='cp-pane'){
     n.select={options:[],add(o){this.options.push(o)}};n.b=node();n['.cp-nav span']=node();
     n['.cp-text']=node();n['.cp-text'].mark=node();
     n.buttons=[node(),node(),node()];n.querySelectorAll=()=>n.buttons;panes.push(n);
   }
   return n;
 };
 const h=await citeHarness(samplePapers,{el,Option,S,$:(q,r)=>r.querySelector(q),esc:s=>s,stem:n=>n,
  printedPage:(p,o)=>(p+1+o)+'쪽',nameHtml:f=>f.name,shownName:f=>f.name,fileById:()=>true,leaveSheet(){},
  openFile:async(id,at)=>{calls.push([id,at.page,at.query]);return reader},compareFile:(id,p)=>calls.push([id,p])});
 let details;h.citedPanel({insertBefore(n){details=n},querySelector(){}},await examples(h),'2022헌마12');
 assert.equal(panes.length,0);
 details.open=true;details.ontoggle();
 assert.equal(panes.length,2);assert.ok(panes[0].select.options[1].disabled);
 panes[0].buttons[1].onclick();panes[1].buttons[1].onclick();
 assert.match(panes[1].buttons[2].textContent,/18쪽 · PDF 3쪽/);
 const both=details.children.at(-1);await both.onclick();
 assert.deepEqual(calls,[['가',1,'2022헌마12'],['나',2]]);
 S.reader={};panes[0].select.value='2';panes[0].select.onchange();
 assert.ok(panes[1].select.options[2].disabled);assert.equal(panes[1].select.options[0].disabled,false);
 await both.onclick();
 assert.equal(calls.length,3);assert.deepEqual(calls[2],['다',0,'2022헌마12']);
});
