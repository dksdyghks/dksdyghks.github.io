import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {matcher} from './site/shelf/kci-insights.js';
import { appText } from './lib-app-source.mjs';

const read = file => readFileSync(new URL(file,import.meta.url),'utf8');
const cut = (src,a,b) => src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)+1));
const papers = (n,m=11) => Array.from({length:n},(_,i)=>({
  id:'ART'+(100000000+m*1000+i), y:2026,m,j:'특허법연구',pub:0,fp:String(i+1),
  t:'선거의 자유 '+i
}));
// Exercise the shipped monthly list, including its callbacks, without a
// connection, account, stored papers or access to device preferences.
async function open(dir, months, options={}) {
  const app=read(dir+'/app-kci.js'), requested=[], hidden=options.hidden||new Set();
  const month={},field={},more={},extra=new Map(options.extra||[]);
  const sec={isConnected:true,querySelectorAll:()=>[month,field],querySelector:()=>null};
  const settings={match:matcher(options.prefs),attach(_,fn){this.apply=fn}};
  const env={
    ROOM:options.room||'1502', LOCAL_KCI:(options.room||'1502')==='1502', KH:{map:{}}, kciHiddenReady:async()=>{}, kciHidden:id=>hidden.has(id),
    kciIndex:async()=>options.fallback ? null : {months:Object.fromEntries(Object.entries(months).map(([k,v])=>[k,v.length]))},
    kciExtraReady:async()=>{}, kciMonth:async k=>{requested.push(k);return options.failed===k?[]:months[k]},
    kciNew:async()=>options.fallback, navigator:{onLine:!!options.fallback},
    kciExtras:{state:new Map(),extra,view:{preferred:true,filter:'',want:20}},
    topicModule:async()=>{assert.equal(env.ROOM,'1502');return {topicSettings:async()=>settings}},
    shelfTitles:()=>new Map(), kciRow:x=>'<b data-kci="'+x.id+'"></b>',
    kciJn:x=>x.j, kciPub:()=>'', esc:s=>s,
    $:sel=>sel==='.kci-more'&&sec.innerHTML.includes('kci-more')?Object.assign(more,{disabled:false}):null
  };
  const src=cut(app,'const kciOrder =','const kciMonth =')+cut(app,'const monthName =','\n')+
    cut(app,'const kciMonthKey =','const kciExtras =')+cut(app,'async function kciNewSec','\nexport {');
  const run=Function(...Object.keys(env),src.replace(/import\('\.\/kci-view\.js[^']*'\)/,'topicModule()')+';return kciNewSec')(...Object.values(env));
  await run(sec,()=>true);
  return {sec,requested,settings,more,field,month,ids:()=>Array.from(sec.innerHTML.matchAll(/data-kci="(ART\d+)"/g),m=>m[1])};
}

for(const dir of ['site/shelf','../1502']) {
  test(dir+' filters before paging, includes other journals, and keeps direct hides across topic changes',async()=>{
    const data=papers(43), hidden=new Set([data[0].id]);
    for(const row of data.slice(1,21)){row.pub=1;row.t='특허 출원의 쟁점';}
    const h=await open(dir,{'2026-11':data},{hidden,extra:[['2026-12',[]],['2026-11',[data[42]]]]});
    assert.deepEqual(h.requested,['2026-11']);
    assert.deepEqual(h.ids(),data.slice(21,41).map(x=>x.id));
    await h.more.onclick();
    assert.deepEqual(h.ids(),data.slice(21).map(x=>x.id));
    h.field.value='all'; await h.field.onchange();
    assert.deepEqual(h.ids(),data.slice(1,21).map(x=>x.id));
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
  test(dir+' fallback data can be paged before retrying the index',async()=>{
    const h=await open(dir,{}, {fallback:papers(25)});
    assert.equal(h.ids().length,20);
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
