import {test} from 'node:test';
import assert from 'node:assert/strict';

for (const dir of ['site/shelf','../1502','../0608']) {
  const A=await import(new URL(dir+'/analyze.js',import.meta.url));
  const {Reader}=await import(new URL(dir+'/reader.js',import.meta.url));
  async function check(lines,query,expect=1) {
    const items=lines.map((s,n)=>({s,x:60,y:170+n*18,h:12,w:360,f:'Test'}));
    const page={n:0,W:600,H:800,items}, p={tl:{},spans:[],items:page};
    const rd=Object.assign(Object.create(Reader.prototype),{
      A,pages:[],findN(){},resetFind(){},panelOver:()=>true,pageName(){return '1쪽'},$:()=>({hidden:false}),
      pageTexts:async()=>[A.pageText(page)],current:()=>({page:0}),gotoHit(){}
    });
    await rd.find(query);
    const hits=rd.pageHits(p);
    assert.equal(rd.hits.length,expect,query+' count');
    assert.equal(hits.length,expect,query+' targets');
    for(const h of hits) {
      let actual='';
      for(let t=h.a;t<=h.b;t++){
        const k=h.at[2*t],i=h.at[2*t+1];
        if(k>=0) actual+=items[k].s[i];
      }
      assert.equal(actual.replace(/\s/g,''),query.replace(/\s/g,''));
    }
  }
  test(dir+' find a legal reference through invisible PDF breaks and paint the right original glyphs', async()=>{
    await check(['헌재 20\u200b04헌\u00ad마554, 71면.','헌재 2004 헌 마 554 결정.'],'2004헌마554',2);
    await check(['참조. 공직선거법 제8\u20602조의2 제1항.'],'공직선거법 제82조의2');
    await check(['대법원 2020\u200b두','12345 판결'],'2020두12345');
    await check(['헌재 20\u200b04헌마554 결정.'],'2004헌마555',0);
  });
  test(dir+' preserve source hyphens across PDF lines but still close broken words', async()=>{
    for (const id of ['10.1234/law','https://example.org/abc','https://doi.org/10.1234/q']){
      await check(['See '+id+'-','review-','article.'],id+'-review-article');
      await check(['See '+id+'-','review.'],id+'review',0);
    }
    await check(['constitu-','tional'],'constitutional');
    await check(['self-','executing'],'self-executing');
  });
}
