// The detail sheet can ask ScienceON and Crossref separately from the result list.
// All records, links and responses are synthetic. Nothing leaves this process.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPart } from './lib-module-harness.mjs';

const title='공법의 정당성과 민주적 통제', name='김연구';
const a={Title:title,Author:name,JournalName:'헌법학연구',Publisher:'한국헌법학회',Pubyear:'2025',
  VolNo1:'31',VolNo2:'3',PageInfo:'31-45',DOI:'10.1000/s1',FulltextURL:'https://fixture.invalid/a.pdf'};
const b={...a,JournalName:'공법연구',Publisher:'한국공법학회',Pubyear:'2026',
  VolNo1:'54',VolNo2:'1',PageInfo:'171-184',DOI:'10.1000/s2',FulltextURL:'https://fixture.invalid/b.pdf'};
const query=(x,doi='')=>({title,kind:'ARTICLE',authors:[name],journal:x.JournalName,publisher:x.Publisher,year:x.Pubyear,doi});
const cross=doi=>({title:[title],author:[{name}],DOI:doi,page:'171-184',volume:'54',issue:'1',
  issued:{'date-parts':[[2026]]},'container-title':['공법연구']});

for(const dir of ['site/shelf','../1502','../0608']){
  const path=file=>new URL(dir+'/'+file+'.js',import.meta.url);
  const naming=await import(path('naming'));
  // (papers.js as shipped, each fixture loading its own: ScienceON and Crossref answers are played)
  const load=async(api,naming,fetch)=>{const m=await loadPart(new URL(dir+'/',import.meta.url),'papers.js',{api,naming,fetch},{expose:['extra','cite','scienceon']});return {scienceon:m.scienceon,extra:m.extra,cite:m.cite};};
  async function fixture(rows,items=[]){
    let calls=0;
    const api={scienceon:async()=>{calls++;return {rows}}};
    const fetch=async()=>new Response(JSON.stringify({message:{items}}));
    return {...await load(api,naming,fetch),calls:()=>calls};
  }

  test(dir+' ScienceON caches the search without sharing pages or full text across same-title papers',async()=>{
    const f=await fixture([a,b]);
    for(const x of [a,b,a,b]){
      const p=query(x), data=await f.extra(p);
      assert.equal(data?.doi,x.DOI);
      assert.equal(data.full,x.FulltextURL);
      assert.ok(f.cite(p,data).endsWith(x.PageInfo+'면.'));
    }
    assert.equal(f.calls(),1);
  });

  test(dir+' conflicting journal, year or DOI cannot supply ScienceON links',async()=>{
    for(const diff of [{JournalName:a.JournalName},{Pubyear:'2019'},{DOI:a.DOI}]){
      const p=query(b,diff.DOI?b.DOI:'');
      assert.equal(await (await fixture([{...b,...diff}])).scienceon(p),null,JSON.stringify(diff));
    }
  });

  test(dir+' a matching DOI wins over a DOI-less candidate and an ambiguous result stays unresolved',async()=>{
    const loose={...b,DOI:'',PageInfo:a.PageInfo,FulltextURL:a.FulltextURL};
    const f=await fixture([loose,b]);
    assert.equal(await f.scienceon(query(b)),null);
    const selected=await f.scienceon(query(b,'https://doi.org/10.1000/S2'));
    assert.equal(selected?.full,b.FulltextURL);
    assert.equal(selected.pages,b.PageInfo);
    assert.equal(f.calls(),1);
  });

  test(dir+' a missing page range can be supplied by Crossref only without a DOI conflict',async()=>{
    const p=query(b), partial={...b,PageInfo:''};
    const wrong=await (await fixture([partial],[cross(a.DOI)])).extra(p);
    assert.ok(!wrong?.pages);
    const right=await (await fixture([partial],[cross('10.1000/S2')])).extra(p);
    assert.equal(right?.full,b.FulltextURL);
    assert.equal(right.pages,b.PageInfo);
  });

  test(dir+' a different part in the same series cannot supply pages',async()=>{
    const first=title+' - 제1부 -', second=title+' - 제2부 -';
    const f=await fixture([{...b,Title:second}],[{...cross(b.DOI),title:[second]}]);
    assert.equal(await f.extra({...query(b),title:first}),null);
    assert.equal((await f.extra({...query(b),title:second})).pages,b.PageInfo);
  });
  test(dir+' conflicting issue numbers cannot fill missing pages without a shared DOI',async()=>{
    const f=await fixture([{...b,PageInfo:'',DOI:''}],[{...cross(b.DOI),issue:'9'}]);
    assert.equal((await f.extra(query(b))).pages,'');
  });

  test(dir+' same title and issue on different printed pages cannot donate a DOI to the PDF',async()=>{
    const p=query(b), s={...b,DOI:''};
    for (const pages of ['151-170','171–188','pp. 151 ~ 170','211']){
      const data=await (await fixture([s],[{...cross(b.DOI),page:pages}])).extra(p);
      assert.equal(data.full,b.FulltextURL);
      assert.equal(data.pages,b.PageInfo);
      assert.equal(data.doi,'',pages);
    }
    for (const pages of ['171','171-184','171–184','pp. 171 ~ 184','']){
      const data=await (await fixture([s],[{...cross(b.DOI),page:pages}])).extra(p);
      assert.equal(data.doi,b.DOI,pages);
    }
  });
  test(dir+' a malformed catalogue DOI cannot silently borrow an unrelated identifier',async()=>{
    const invalid='10.1000/x;10.1000/y';
    assert.equal(await (await fixture([],[cross(b.DOI)])).extra(query(b,invalid)),null);
    const data=await (await fixture([{...b,DOI:invalid}],[cross(b.DOI)])).extra(query(b));
    assert.equal(data?.doi,'');
  });
}
