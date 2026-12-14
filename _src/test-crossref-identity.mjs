import test from 'node:test';
import assert from 'node:assert/strict';

// Two public discussion papers share their title, journal and year. The
// Crossref responses and DOI strings in these tests are synthetic.
const title='토론문 『공정거래사건 집행 관련 쟁점과 개선방안』에 대하여';
const query=(name,doi='')=>({title,year:'2024',kind:'ARTICLE',journal:'행정법학',authors:name?[name]:[],doi});
const item=(author,doi,page)=>({title:[title],issued:{'date-parts':[[2024]]},author:[author],DOI:doi,page,issue:'26'});
const a=item({name:'이상덕'},'10.1000/discussion-a','413-424');
const b=item({family:'조',given:'순열'},'10.1000/discussion-b','403-411');
const roman=item({family:'Cho',given:'Soon Yeol'},'10.1000/discussion-c','403-411');

for(const dir of ['site/shelf','../1502','../0608']){
  async function fixture(t,items){
    const fetch=t.mock.method(globalThis,'fetch',async url=>{
      const params=new URL(url).searchParams;
      assert.ok(params.get('select').split(',').includes('author'));
      return new Response(JSON.stringify({message:{items}}));
    });
    // Give every fixture its own in-memory cache.
    const papers=await import(new URL(dir+'/papers.js?fixture='+encodeURIComponent(t.name),import.meta.url));
    return {papers,fetch};
  }
  test(dir+' Crossref citations keep same-title authors separate across cached lookups',async t=>{
    const {papers,fetch}=await fixture(t,[a,b]);
    const check=async(name,expected)=>{
      const p=query(name);
      const info=await papers.crossref(p);
      assert.equal(info?.doi,expected.DOI);
      assert.ok(papers.cite(p,info).endsWith(expected.page+'면.'));
    };
    await check('이상덕',a);await check('조순열',b);
    const calls=fetch.mock.callCount();
    await check('조순열',b);await check('이상덕',a);
    assert.equal(fetch.mock.callCount(),calls);
    assert.equal(await papers.crossref(query('')),null);
  });
  test(dir+' Crossref exact DOI distinguishes ambiguous records and conflicting DOIs never supply pages',async t=>{
    const second={...b,author:a.author};
    const {papers}=await fixture(t,[a,second]);
    assert.equal(await papers.crossref(query('이상덕')),null);
    assert.equal((await papers.crossref(query('이상덕','https://doi.org/10.1000/DISCUSSION-B')))?.pages,b.page);
    assert.equal((await papers.crossref(query('이상덕',a.DOI)))?.pages,a.page);
    assert.equal(await papers.crossref(query('이상덕','10.1000/discussion-other')),null);
  });
  test(dir+' lone Crossref record cannot override another Korean author or a known DOI',async t=>{
    const {papers}=await fixture(t,[a]);
    assert.equal(await papers.crossref(query('조순열')),null);
    assert.equal(await papers.crossref(query('이상덕',b.DOI)),null);
    assert.equal((await papers.crossref(query('이상덕')))?.pages,a.page);
  });
  test(dir+' a single romanized author retains the existing Korean-title match',async t=>{
    const {papers}=await fixture(t,[roman]);
    assert.equal((await papers.crossref(query('조순열')))?.pages,roman.page);
  });
}
