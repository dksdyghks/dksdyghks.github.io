import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import { loadPart } from './lib-module-harness.mjs';
import { device, indexOf, published } from './lib-kciq.mjs';

// Three daily refreshes of a small index, made by kci_index.py itself: day 2 and 3 as they follow from the day before, and
// each day's papers numbered anew ('whole'). What a device finds must not depend on which.
const root=mkdtempSync(path.join(tmpdir(),'kciq-'));
after(()=>rmSync(root,{recursive:true,force:true}));
const W='헌법 재판 선거 운동 기간 행정 소송 처분 취소 기본권 제한 원칙 형사 절차 증거 능력 계약 해제 손해 배상'.split(' ');
const paper=n=>({id:'ART'+String(n).padStart(9,'0'),t:`${W[n%20]}${W[(n*7+3)%20]}의 ${W[(n*3+1)%20]} ${n%9?'':'2024헌마'+n}`.trim(),a:[W[n%5]+'갑'],
  j:n%3?'헌법학연구':'공법 연구',p:'학회',y:String(2020+n%6),m:String(1+n*5%12),v:'1',i:String(n%4+1),fp:String(n),lp:String(n+9),c:n*7%30,
  ab:`${W[(n*11)%20]} ${W[(n*13+2)%20]}에 관한 글${n%8?'':' (헌법 제'+n+'조)'}`,...(n%4?{}:{doi:'10.1234/p.'+n})});
const range=(a,b)=>Array.from({length:b-a},(_,i)=>paper(a+i));
const days=[range(0,50),
  [...range(1,56).filter(p=>p.id!=='ART000000020').map(p=>Number(p.id.slice(3))%17 ? p : {...p,t:p.t+' 정오',c:99})],
  [...range(1,75).map(p=>Number(p.id.slice(3))%13 ? p : {...p,ab:'국민 투표'})]];
execFileSync('python3',['-B','-c',`
import json,sys,shutil
sys.path.insert(0,sys.argv[1]); import kci_index as k
k.TAIL,k.BLOCK,k.STOP_FLOOR=20,8,1000
for i,docs in enumerate(json.load(sys.stdin)):
    docs.sort(key=lambda r:(-int(r['y'])*13-int(r['m']),r['id']))
    if i: shutil.copytree('%s/%d'%(sys.argv[2],i-1),'%s/%d'%(sys.argv[2],i))
    for d in ('%d','whole%d'): k.publish(docs,sys.argv[2]+'/'+d%i,lambda j:{})
`,new URL('site/shelf/_tools',import.meta.url).pathname,root],{input:JSON.stringify(days)});
const filesOf=day=>name=>{const f=path.join(root,String(day),name);return existsSync(f)?readFileSync(f):undefined;};
const manifest=day=>JSON.parse(filesOf(day)('index.json'));

for (const dir of ['site/shelf','../0608']) {
  const open=d=>loadPart(new URL(dir+'/',import.meta.url),['kciq.js','paperonly.js'],d.env);
  const asks=['','헌법','선거 운동','행정소송의 취소','국민 투표','정오','공법연구','2024헌마18','헌법 제16조','"재판" -선거','10.1234/p.52','10.1234/p.8'];
  const answers=async c=>{
    const out=[];
    for(const q of asks) for(const o of [{},{sort:'cited'},{sort:'new',y0:2021,y1:2024},{journal:'헌법학연구\u0001학회'}]) {
      const {rows,total,jFacet,journals,left,n}=await c.search(q,{size:200,facets:true,...o});
      out.push([q,o,total,n,left,rows,jFacet.map(([i,k])=>[...journals[i],k]).sort()]);
    }
    for(const {id} of days[2]) out.push(await c.article(id));
    out.push(await c.journals(),await c.issues('공법 연구\u0001학회'));
    return out;
  };
  test(dir+' a device kept from day to day finds what a new one finds',async()=>{
    const d=device();
    for(const day of [0,1,2]){
      d.network.files=filesOf(day);
      const got=await answers(await open(d));
      assert.deepEqual(got,await answers(await open(device(filesOf('whole'+day)))),'day '+day);
      assert.ok(got.filter(x=>x?.[2]>0).length>20);
      d.network.onLine=false;
      assert.deepEqual(await answers(await open(d)),got,'offline, day '+day);
      d.network.onLine=true;
    }
  });
  test(dir+' the day after, only the manifest, the order and the new rows are fetched',async()=>{
    const d=device(filesOf(0));
    await answers(await open(d));
    assert.deepEqual([manifest(0).base,manifest(1).base,manifest(1).slots,manifest(2).base],[50,50,58,manifest(2).slots]);
    d.network.files=filesOf(1);
    d.saved.set('kq:law-0123456789abcdef:p0','a file of the layout before');
    d.requests.length=0;
    await answers(await open(d));
    assert.deepEqual(d.requests.sort(),['index.json','m/6.tsv','m/7.tsv','order.bin']);
    await new Promise(ok=>setTimeout(ok,20));
    assert.ok([...d.saved.keys()].filter(k=>k.startsWith('kq:')).every(k=>k==='kq:index' || manifest(1).files[k.split(':')[1]]===k.split(':')[2]));
  });
  test(dir+' a file the host stumbles over once is asked for again, and the answer is whole',async()=>{
    const d=device(), first=new Set();
    d.network.files=name=>{ if(name==='index.json' || first.has(name)) return filesOf(0)(name); first.add(name); return null; };
    assert.deepEqual(await (await open(d)).search('헌법'),await (await open(device(filesOf(0)))).search('헌법'));
    assert.ok(first.size>2);
  });
  test(dir+' files of two releases never mix: the index last opened answers until the new one is whole',async()=>{
    for(const stale of ['order.bin','m/6.tsv']){   // (a cache on the way still has the day before)
      const d=device(filesOf(0)), first=await answers(await open(d));
      d.network.files=name=>filesOf(name===stale?0:1)(name);
      assert.deepEqual(await answers(await open(d)),first);
      const fresh=await open(device(d.network.files));
      await assert.rejects(fresh.search('헌법'),{code:'unavailable',changed:true});
    }
    // An index taken up whose shards are not yet the site's: no answer rather than a wrong one, then the right one.
    const old=device(), c=await open(old);
    let late=true;
    old.network.files=name=>filesOf(late && name.startsWith('p/')?0:2)(name);
    await assert.rejects(c.search('헌법'),{code:'unavailable',changed:true});
    assert.equal(old.requests.filter(x=>x==='index.json').length,2);
    late=false;
    assert.deepEqual(await c.search('헌법'),await (await open(device(filesOf(2)))).search('헌법'));
    // An app left open while the site moves on: the whole question is asked again of the new index.
    const day0=device(filesOf(0)), app=await open(day0);
    await app.search('');
    day0.network.files=filesOf(2);
    assert.deepEqual(await app.search('손해 배상'),await (await open(device(filesOf(2)))).search('손해 배상'));
  });
}
test('a sentence in a row newer than the shards is searched as the shards would hold it',async()=>{
  const row=(id,title,ab,kw)=>['ART'+id,'',0,'202601',1,1,1,2,0,'','','김 갑·이을',title,ab,...(kw?[kw]:[])];
  const {search}=await loadPart(new URL('site/shelf/',import.meta.url),['kciq.js','paperonly.js'],device(indexOf([
    row('000000001','선거와 운동','기간'),row('000000002','ＳＮＳ 선거운동','2024 헌마 12, 2023년 12월'),row('000000003','無題','','선거운동, 기간')])).env);
  const ids=async q=>(await search(q)).rows.map(r=>[Number(r.id.slice(3)),r.at]);
  assert.deepEqual(await ids('선거운동'),[[2,'title'],[3,'abstract']]);   // (not across the space of '선거와 운동')
  assert.deepEqual(await ids('sns 선거'),[[2,'title']]);
  assert.deepEqual(await ids('기간'),[[1,'abstract'],[3,'abstract']]);
  assert.deepEqual(await ids('2024헌마12'),[[2,'abstract']]);
  assert.deepEqual(await ids('2024헌마1'),[]);
  assert.deepEqual(await ids('2023년12'),[]);
});
test('the index is whole: every file is there with the hash its manifest gives',async()=>{
  const {files}=JSON.parse(published('index.json')), {createHash}=await import('node:crypto');
  for(const [name,hash] of Object.entries(files)) assert.equal(createHash('sha256').update(published(name)).digest('hex').slice(0,10),hash,name);
});
test('a journal opened while the index cannot be opened says so and offers another try',async()=>{
  const node=()=>({innerHTML:'',isConnected:true,classList:{remove(){}},querySelector:()=>null,appendChild(x){this.last=x;}});
  const list=node(), cov=node(), told=node(), cols=node(), c=node(); let asked;
  const refused=()=>Promise.reject(Object.assign(new Error('kciq'),{code:'unavailable'}));
  const {journalView}=await loadPart(new URL('site/shelf/',import.meta.url),'app-papers-find.js',{
    history:{state:null},S:{pjv:'공법연구\u0001학회'},esc:String,el:()=>({}),kci:{},kciq:{ready:refused,journals:refused,issues:refused,search:refused},
    setAsked:(_,name)=>{asked=name;},paintSteps(){},
    $:sel=>sel==='.pp-jlist'?list:sel==='.pp-jcov'?cov:told},{expose:['journalView']});
  await journalView(Object.assign(cols,{querySelectorAll:()=>[]}),c,()=>true);
  assert.equal(asked,'공법연구');   // (the journal's name stands where a question does)
  assert.match(list.innerHTML,/목록을 불러오지 못했습니다/);
  assert.equal(list.last.textContent,'다시 불러오기');
});
