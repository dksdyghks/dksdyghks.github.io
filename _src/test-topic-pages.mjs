import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {matcher} from './site/shelf/kci-insights.js';
import { appText } from './lib-app-source.mjs';
import { loadPart, loadShelf } from './lib-module-harness.mjs';

const read = file => readFileSync(new URL(file,import.meta.url),'utf8');
const papers = (n,m=11) => Array.from({length:n},(_,i)=>({
  id:'ART'+(100000000+m*1000+i), y:2026,m,j:'특허법연구',pub:0,fp:String(i+1),
  t:'선거의 자유 '+i
}));
// Exercise the shipped monthly list (app-kci.js kciNewSec), including its callbacks, without a
// connection, account, stored papers or access to device preferences: those of its collaborators are played here.
async function open(dir, months, options={}) {
  const requested=[], hidden=options.hidden||new Set();
  const month={},field={},more={};
  const sec={isConnected:true,querySelectorAll:()=>[month,field],querySelector:s=>s===':scope > .kci-filter'&&sec.innerHTML.startsWith('<div class="kci-filter">')?filter:null},filter={tools:[],append(...l){this.tools.push(...l)}};
  const settings={match:matcher(options.prefs),attach(_,fn){this.apply=fn}};
  const env={
    ROOM:options.room||'1502', LOCAL_KCI:(options.room||'1502')==='1502', KH:{map:{}}, kciHiddenReady:async()=>{}, kciHidden:id=>hidden.has(id), kciq:{dropped:async()=>options.twice||{}},
    kciIndex:async()=>options.fallback ? null : {months:Object.fromEntries(Object.entries(months).map(([k,v])=>[k,v.length]))},
    kciMonth:async k=>{requested.push(k);return options.failed===k?[]:months[k]},
    kciNew:async()=>options.fallback, navigator:{onLine:!!options.fallback},
    './kci-view.js':options.view||{topicSettings:async()=>{assert.equal(env.ROOM,'1502');return settings}},
    shelfTitles:()=>new Map(), recRow:x=>'<b data-kci="'+x.id+'"></b>', kciRow:x=>'<b data-kci="'+x.id+'"></b>',
    kciJn:x=>x.j, kciPub:()=>'', esc:s=>s,
    $:sel=>sel==='.kci-more'&&sec.innerHTML.includes('kci-more')?Object.assign(more,{disabled:false}):null
  };
  const {kciNewSec,kciTop}=await loadShelf(new URL(dir,import.meta.url),'app-kci.js',{recSwitch:()=>'',...env},{swapDeclared:true});
  await kciNewSec(sec,()=>true);
  return {again:()=>kciNewSec(sec,()=>true),kciTop,sec,filter,requested,settings,more,field,month,ids:()=>Array.from(sec.innerHTML.matchAll(/data-kci="(ART\d+)"/g),m=>m[1])};
}

for(const dir of ['site/shelf','../1502']) {
  test(dir+' filters before paging, includes other journals, and keeps direct hides across topic changes',async()=>{
    const data=papers(43), hidden=new Set([data[0].id]);
    for(const row of data.slice(1,21)){row.pub=1;row.t='특허 출원의 쟁점';}
    const h=await open(dir,{'2026-11':data},{hidden});
    assert.deepEqual(h.requested,['2026-11']);
    assert.deepEqual(h.ids(),data.slice(21,31).map(x=>x.id));   // (ten first, twenty more a press)
    await h.more.onclick();
    assert.deepEqual(h.ids(),data.slice(21).map(x=>x.id));
    h.field.value='all'; await h.field.onchange();
    assert.deepEqual(h.ids(),data.slice(1,11).map(x=>x.id));
    h.settings.match=matcher({labels:[],terms:'선거의 자유 42'}); await h.settings.apply();
    assert.deepEqual(h.ids(),[data[42].id]);
    assert.deepEqual(h.requested,['2026-11']);
    assert.deepEqual([...hidden],[data[0].id]);
  });
  test(dir+' a rare interest reads one month per tap and distinguishes no matches, no records and offline gaps',async()=>{
    const rows=papers(5), older=papers(3,10), early=papers(10,9);
    older[2].t='항공우주법';
    const opts={prefs:{labels:[],terms:'항공우주'},failed:'2026-09'};
    const h=await open(dir,{'2026-11':rows,'2026-10':older,'2026-09':early},opts);
    assert.match(h.sec.innerHTML,/11월에 표시할 관심 논문이 없습니다/);
    assert.match(h.sec.innerHTML,/10월 더 보기/);
    const click=h.more.onclick;await Promise.all([click(),click()]);
    assert.deepEqual(h.requested,['2026-11','2026-10']);
    assert.deepEqual(h.ids(),[older[2].id]);
    await h.more.onclick();
    assert.match(h.sec.innerHTML,/저장되지 않은 발행월/);
    assert.deepEqual(h.ids(),[older[2].id]);
    h.month.value='2026-12';await h.month.onchange();
    assert.match(h.sec.innerHTML,/표시할 수집 논문이 없습니다/);
    assert.doesNotMatch(h.sec.innerHTML,/표시할 관심 논문이 없습니다/);
  });
  test(dir+' 더 보기 goes on past the months with none, a few at a time, and a word of the reader is sought in the abstract too',async()=>{
    const months=Object.fromEntries(Array.from({length:10},(_,i)=>['2026-'+String(11-i).padStart(2,'0'),papers(2,11-i)]));
    months['2026-08'][1].ab='이 글은 항공 우주 산업을 다룬다.';
    const h=await open(dir,months,{prefs:{labels:[],terms:'항공우주'}});
    assert.deepEqual(h.requested,['2026-11']);
    await h.more.onclick();
    assert.deepEqual([h.ids(),h.requested.at(-1)],[[months['2026-08'][1].id],'2026-08']);
    await h.more.onclick();
    assert.equal(h.requested.at(-1),'2026-02');assert.match(h.sec.innerHTML,/2월에 표시할 관심 논문이 없습니다/);
  });
  test(dir+' the list comes back as it was left; from 전체\'s 모두 보기, at the newest of the chosen fields',async()=>{
    const data=papers(12);data[0].pub=1;data[0].t='특허 출원의 쟁점';const h=await open(dir,{'2026-11':data,'2026-10':papers(2,10)}), first=h.ids();
    h.field.value='all';await h.field.onchange();h.month.value='2026-10';await h.month.onchange();const left=h.ids();
    await h.again();assert.deepEqual(h.ids(),left);assert.notDeepEqual(left,first);
    h.kciTop();await h.again();assert.deepEqual(h.ids(),first);
  });
  test(dir+' a paper KCI registered twice stands once, under the number the index keeps',async()=>{
    const [a,b,c]=papers(3), h=await open(dir,{'2026-11':[a,b,c]},{twice:{[a.id]:b.id}});
    assert.deepEqual(h.ids(),[b.id,c.id]);
    assert.match(h.sec.innerHTML,/11월 · 2편/);
  });
  test(dir+' 관심 분야 고치기 stands beside the months, in what the list really draws; what was set aside, and only then, at its window\'s foot',async()=>{
    let aside={};const node=()=>({append(...l){(this.in||=[]).push(...l)}}),win=()=>{const b=node();return {b,querySelector:()=>b}};let box;
    const view=await loadPart(new URL(dir,import.meta.url),'kci-view.js',{get:async(_,k)=>k==='kciHidden'?aside:null,put:async()=>{},matcher,chooseTopics:()=>(box=win()),mount(){},window:{HTMLDialogElement:class{showModal(){}}},document:{createElement:node}});
    const h=await open(dir,{'2026-11':papers(3)},{view});
    assert.deepEqual(h.filter.tools.map(t=>[t.className,t.in.map(b=>b.textContent)]),[['ki-tools',['관심 분야 고치기']]]);
    const foot=async()=>{await h.filter.tools[0].in[0].onclick();return box.b.in?.map(b=>b.textContent)};
    assert.equal(await foot(),undefined);aside={'c:2019헌바1':{on:true,at:1},ART000000002:{on:false,at:2}};assert.equal(await foot(),undefined);aside.ART000000001={on:true,at:1};assert.deepEqual(await foot(),['숨김 분석 ›']);
  });
  test(dir+' fallback data can be paged before retrying the index',async()=>{
    const h=await open(dir,{}, {fallback:papers(25)});
    assert.equal(h.ids().length,10);
    await h.more.onclick();assert.equal(h.ids().length,25);
    assert.match(h.sec.innerHTML,/목록 다시 불러오기/);
  });
}
test('the room without local interests never loads a topic module',async()=>{
  const data=papers(30);data[5].pub=1;
  for(const dir of ['site/shelf','../0608']){
    const h=await open(dir,{'2026-11':data},{room:'0608'});
    assert.deepEqual(h.ids(),[data[5].id]);assert.equal(h.settings.apply,undefined);
  }
});
test('1502 uses the same version of the controls on first load and on return',()=>{
  const html=read('../1502/index.html'),map=JSON.parse(html.match(/<script type="importmap">(.*?)<\/script>/)[1]).imports;
  assert.ok(appText(new URL('../1502/app.js',import.meta.url)).includes("import('./kci-view.js')"));
  assert.ok(html.includes('src="'+map['./kci-view.js'].slice(2)+'"'));
});
