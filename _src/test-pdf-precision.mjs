import {test} from 'node:test';
import assert from 'node:assert/strict';

const item=(s,x,y,w=210,h=12)=>({s,x,y,w,h,f:'fixture'});
const stats={bodySize:12,lineGap:18};
const makePage=items=>({n:0,W:600,H:800,items});
for(const dir of ['site/shelf','../1502','../0608']){
  const A=await import(new URL(dir+'/analyze.js',import.meta.url));
  function read(page){
    const f=A.flow([page],stats);
    const text=f.pages[0].blocks.map(b=>b.lines.flat().map(([k,a,b,sep,flag])=>sep+page.items[k].s.slice(a,b-(flag==='h'?1:0))).join('')).join('\n');
    assert.equal(f.chars,f.placed);
    return text;
  }
  function indexed(page) {
    const text=A.pageText(page,stats);
    const parts=A.pageTextParts(page,stats).map(([i,a,b])=>page.items[i].s.slice(a,b)).join('');
    assert.equal(parts.replace(/\s/g,''),text.replace(/\s/g,''));
    return text;
  }
  test(dir+' compact two-column articles read down each column, not across alternating lines',()=>{
    const page=makePage(Array.from({length:14},(_,n)=>[
      item('Left statutory argument '+n,44,140+18*n),
      item('Right case discussion '+n,319,140+18*n)
    ]).flat());
    const str=indexed(page);
    assert.ok(str.indexOf('Left statutory argument 13')<str.indexOf('Right case discussion 0'));
    assert.equal(str.replace(/\s+/g,' '),read(page).replace(/\s+/g,' '));
    const table=makePage(Array.from({length:14},(_,n)=>[
      item('A'+n,44,140+18*n,33),item('B'+n,319,140+18*n,33)
    ]).flat());
    assert.match(indexed(table),/^A0 B0 A1 B1/);
  });
  test(dir+' duplicate overprinted glyphs are indexed once without losing genuine repetitions or source positions',()=>{
    const lines=Array.from({length:6},(_,i)=>item('행정처분의 법적 근거',40,146+i*18));
    const page=makePage([...lines,...lines.map(it=>({...it,f:'second'}))]);
    const text=indexed(page);
    assert.equal(text.match(/행정처분/g)?.length,6);
    assert.equal(read(page).match(/행정처분/g)?.length,6);
    assert.ok(A.pageTextParts(page,stats).every(([k])=>k<6));
    assert.equal(indexed(makePage([item('제1조',40,146),item('제2조',40,146)])).includes('제2조'),true);
  });
  test(dir+' reference popover, full-text search, copy and reading view retain the same DOI and word breaks',()=>{
    const page=makePage([...Array.from({length:14},(_,i)=>item('본문의 법리와 적용범위',40,146+i*18)),item('12)',251,141,13,7),
      item('12) See 10.1234/law-',40,600,170,9),item('review-',40,613,170,9),item('article.12',40,626,170,9)
    ]);
    const expected='See 10.1234/law-review-article.12';
    assert.equal(A.footnotes(page,stats).notes[0]?.text,expected);
    assert.ok(indexed(page).includes(expected));
    assert.ok(read(page).includes(expected));
    assert.equal(A.cleanCopy('See 10.1234/law-\nreview-\narticle.12'),expected);
    const prose=makePage([item('administrat-',40,140),item('ive law',40,158)]);
    assert.equal(indexed(prose),'administrative law');
    assert.equal(read(prose),'administrative law');
  });
  test(dir+' distinguish full-width folios from footnote and case locators',()=>{
    const pages=fn=>Array.from({length:8},(_,n)=>({n,H:800,W:600,items:[item('공법학의 연구',40,150),item(fn(n),280,766,60,9)]}));
    for (const fn of [n=>'［'+(101+n)+'］',n=>'ｐ．'+(101+n),n=>'Ｐａｇｅ '+(101+n)+' ｏｆ ２００']) {
      assert.equal(A.pageLabels(pages(fn)).offset,100);
    }
    for (const fn of [n=>'사건번호 '+(101+n),n=>'주 '+(101+n),n=>'각주 번호 '+(101+n),n=>'문단 '+(101+n)]){
      assert.equal(A.pageLabels(pages(fn)).confident,false);
    }
    assert.equal(A.pageLabels(pages(n=>n<2?['ⅰ','ⅱ'][n]:String(101+n))).confident,false);
    assert.equal(A.pageLabels(pages(n=>n<2?['ⅰ','ⅱ'][n]:String(n-1))).offset,-2);
  });
}
