import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import { appText } from './lib-app-source.mjs';

for (const dir of ['site/shelf','../1502','../0608']) {
  const file=name=>new URL(dir+'/'+name+'.js',import.meta.url);
  const src=appText(file('app'));
  const part=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)));
  const papers=await import(file('papers'));
  const {newPool,partOf}=await import(file('pfind'));
  const id='ART900000001', t='가상 행정절차의 검토', a=['김연구'], doi='10.1234/Fake(1).';
  const link='https://www.kci.go.kr/kciportal/landing/article.kci?arti_id='+id;
  test(dir+' only a single unambiguous KCI target is eligible for lookup',()=>{
    const {paperId,paperLinkText}=Function(part('function paperId(','function paperFrame(')+';return {paperId,paperLinkText}')();
    for (const q of [link+'&artiId=ART900000002',link+'&arti_id=bad',link+' '+link,link+'#ART900000002',link+'#10.1234%2Fsecond',
      link.replace('www.','abc@www.'),link.replace('https://','')+'&artiId=ART900000002']){
      assert.equal(paperId(q),'',q);
      assert.equal(paperLinkText(q),true,q);
    }
    for (const q of [link,link+'&artiId='+id.toLowerCase(),'<'+link+'>.',link.replace('https://',''), 'KCI_FI900000001.pdf'])
      assert.equal(paperId(q),id,q);
    assert.equal(paperLinkText(t),false);
  });
  test(dir+' repeated DOI cannot transfer another Korean article or part to the PDF',()=>{
    const idx=partOf.idx({id,t:t+' : 제1부',a,doi,y:'2026'});
    for (const [title,count] of [[t+' - 제1부 -',1],[t+' : 제2부',2],['가상 심판절차의 검토',2],['A synthetic translation',1]]) {
      const so=partOf.so({Title:title,Author:a[0],Pubyear:'2026',DOI:'https://doi.org/'+doi+'?src=test',FulltextURL:'https://example.invalid/a.pdf'});
      for(const pair of [[so,idx],[idx,so]]){
        const pool=newPool();pair.forEach((p,n)=>pool.add({...p},n));
        assert.equal(pool.recs.length,count,title);
        assert.equal(!!pool.recs.find(r=>r.kci===id).so,count===1);
      }
    }
  });
  test(dir+' title with a conflicting subtitle cannot open a namesake file',()=>{
    const match=Function('papers','paperArt','hasAuthor','stem','savedKciId',part('function matchingFile(','function shelfTitles(')+';return matchingFile')(papers,()=>'',()=>true,n=>n.slice(0,-4),()=>'');
    const saved={name:a[0]+'_'+t+' - 제1부 -.pdf'},shelf=new Map([[papers.norm(t),saved]]);
    assert.equal(match(shelf,{t:t+' : 제2부',a}),undefined);
    assert.equal(match(shelf,{t:t+' : 제1부',a}),saved);
  });
  test(dir+' resolver tracking and labels do not create duplicate favorites',()=>{
    const {FV,favKeys,favOf,favIndex}=Function('papers',part('const FV =','async function favLoad(')+
      ';return {FV,favKeys,favOf,favIndex}')(papers);
    const saved={doi,t:t+' : 제1부',a};
    FV.map.legacy={on:true,x:saved};
    favIndex();
    assert.equal(favOf({...saved,doi:'https://doi.org/'+doi+'?ref=test'}),'legacy');
    assert.equal(favOf({...saved,t:t+' : 제2부'}),'');
    assert.equal(favOf({...saved,t:'다른 제목의 가상 연구'}),'');
    for(const v of [doi,'DOI：'+doi,'https://doi.org/'+doi+'?src=test#p2']) assert.equal(favKeys({doi:v})[0],'d:'+doi.toLowerCase());
    assert.deepEqual(favKeys({doi:doi+';10.1234/other'}),[]);
  });
  test(dir+' successful DOI query keeps a direct publisher link using the registered punctuation',async()=>{
    const box={isConnected:true}, c={dataset:{}};
    const find=Function('$','kciq','esc','kciRow','shelfTitles',part('async function exactDoi(','function paperFrame(')+
      ';return exactDoi')(q=>q==='.pp-res'?box:null,{doiArticle:async()=>({id,doi})},String,()=>'<b>결과</b>',()=>new Map());
    await find(c,doi+',',()=>true);
    assert.ok(box.innerHTML.includes('href="https://doi.org/'+doi+'"'));
    assert.ok(box.innerHTML.includes('<b>결과</b>'));
  });
  test(dir+' article with only a DOI gets a direct resolver, never a full text badge',()=>{
    const html=Function('papers','paperArt','publisherRoute','kciJn','esc','safeHref',part('function paperShortcut(','function societyButton(')+';return paperShortcut')(papers,()=>'',()=>null,()=>'',String,String);
    const result=html({doi:'https://doi.org/'+doi+'?ref=test'});
    assert.ok(result.includes('href="https://doi.org/'+doi+'"'));
    assert.doesNotMatch(result,/ref=test|공개 원문|PDF|미리보기/);
    assert.equal(html({doi:'10.1234/a;10.1234/b'}),'');
  });
}
