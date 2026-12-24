import test from 'node:test';
import assert from 'node:assert/strict';
import { loadShelf } from './lib-module-harness.mjs';

// The catalogue row, the paper's sheet (app-paper-sheet.js) and the reader's related papers (app-reading.js) as shipped,
// with the shelf's own stem (app-ui.js) and hasAuthor (app-paper-info.js);
// the shelf's files are played here.
for (const dir of ['site/shelf','../1502','../0608']) {
  const path=file=>new URL(dir+'/'+file,import.meta.url);
  const [papers,naming,kci]=await Promise.all(['papers','naming','kci'].map(name=>import(path(name+'.js'))));
  let files=[], body='';
  const box={classList:{add(){}},addEventListener(){},isConnected:true};
  const parts=await loadShelf(new URL(dir,import.meta.url),['app-paper-sheet.js','app-reading.js','app-ui.js','app-paper-info.js'],{
    papers:{...papers,detail:()=>new Promise(()=>{})},naming,kci,liveFiles:()=>files,S:{},esc:s=>s,I:{},
    titleHtml:(t,marks='')=>t+marks,kciJn:()=>'',kciPub:()=>'',kciIssue:()=>'',kciWhen:()=>'',sheet:()=>box,$:(sel)=>sel==='.cs-body'?{set innerHTML(h){body=h;}}:{},favOf:()=>'',favKey:()=>'',favXn:()=>({})},
    {expose:['paperRow','relatedPapers']});
  const render=(list,p)=>{
    files=list;body='';
    const row=parts.paperRow(p,parts.shelfTitles());
    parts.paperSheet(p);
    return [row.includes('pp-mine'),body.match(/data-open-file="([^"]+)"/)?.[1]];
  };
  const title='토론문 『공정거래사건 집행 관련 쟁점과 개선방안』에 대하여';
  const file=(id,who)=>({id,name:(who?who+'_':'')+title+'.pdf'});
  const right=file('a','이상덕'),other=file('b','조순열');
  const check=(files,authors,id)=>{   // (the row's 내 책장 mark, and the sheet's 열기)
    const p={id:'NANET1',kind:'ARTICLE',authors,title};
    assert.deepEqual(render(files,p),[!!id,id]);
  };
  test(dir+' court and reader suggestions keep distinct papers with the same title separate',()=>{
    const find=(list,r,current)=>{
      files=list;
      const shelf=parts.shelfTitles(), view={keep:()=>true,lv:()=>0,cmp:()=>0};
      return [parts.matchingFile(shelf,r)?.id,parts.relatedPapers([r],view,shelf,current,()=>false).map(x=>x.mine?.id)];
    };
    const search=(list,current,kciId)=>find(list,{t:title,a:['이상덕'],kci:kciId},current);
    assert.deepEqual(search([other],'b'),[undefined,[undefined]]);
    assert.deepEqual(search([right,other],'b'),[undefined,[undefined]]);
    assert.deepEqual(search([right],'a'),['a',[]]);
    assert.deepEqual(search([right],'other'),['a',['a']]);
    const tagged={...right,orig:'KCI_FI003071202.pdf'};
    assert.deepEqual(search([tagged,other],'b','ART003071202'),['a',['a']]);
    assert.deepEqual(search([tagged],'b','ART003071201'),[undefined,[undefined]]);
  });
  test(dir+' catalogue rows and sheets never link a namesake by another author or a duplicate',()=>{
    check([other],['이상덕']);
    check([right,other],['이상덕']);
    check([other,right],['이상덕']);
    check([right,other],[]);
  });
  test(dir+' unique catalogue matches allow coauthors and missing author metadata',()=>{
    check([right],['이상덕'],'a');
    check([right],['공동저자','이상덕'],'a');
    check([right],[],'a');
    check([file('plain','')],['이상덕'],'plain');
    check([],[]);
  });
  test(dir+' a paper is known on the shelf where the catalogue sets no space before the dash of its subtitle',()=>{
    const found=(name,t,who='이상덕')=>{ files=[{id:'a',name}]; return parts.matchingFile(parts.shelfTitles(),{t,a:[who]})?.id; };
    const main='계약 취소의 처분성 인정에 관한 비판적 고찰', whole=main+'- 대법원 2017. 6. 15. 선고 2014두46843 판결 -';
    assert.equal(found('이상덕_'+main+'.pdf',whole),'a');
    assert.equal(found('이상덕_'+main+' - 대법원 2017. 6. 15. 선고 2014두46843 판결.pdf',whole),'a');
    assert.equal(found('이상덕_'+main+' - 다른 판결을 중심으로.pdf',whole),undefined);
    assert.equal(found('조순열_'+main+'.pdf',whole),undefined);
    assert.equal(found('이상덕_직장 내에서의 수사.pdf','직장 내에서의 수사-기소 분리'),undefined);
  });
}
