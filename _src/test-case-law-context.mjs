import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import { appText } from './lib-app-source.mjs';

// Local fixtures only: no authentication or law API requests. The two reference dates
// are public, real decisions; their link text here is deliberately short.
const fixtures=[
  {court:true,courtName:'대법원',name:'공직선거법위반',no:'2022도8655',kind:'판결',date:'2024. 7. 11.',
   expected:'2024-07-11',by:'judgment',old:'2023. 8. 30. 개정 전',
   points:'공직선거법 제93조 제1항',summary:'구 공직선거법(2023. 8. 30. 개정되기 전의 것) 제93조 제1항',
   laws:'공직선거법 제93조 제1항, 형법 제1조'},
  {court:'전원재판부',name:'공직선거법 제93조 등 위헌확인',no:'2008헌마738',date:'2011. 3. 31.',
   expected:'2011-03-31',by:'decision',old:'2010. 1. 25. 개정 전',
   order:'공직선거법 제93조 제1항',summary:'구 공직선거법(2010. 1. 25. 개정되기 전의 것) 제93조 제1항',
   laws:'공직선거법 제93조 제1항, 헌법 제21조'}
];
const dataArts=s=>[...s.matchAll(/<span class="case-ln"[^>]+data-art="[^"]+"[^>]*>/g)].map(m=>
  Object.fromEntries([...m[0].matchAll(/data-([\w-]+)="([^"]*)"/g)].map(([,k,v])=>[k,v])));
const fold=part=> {
  const p={dataset:{},innerHTML:''};
  return {node:{dataset:{part},open:false,querySelector:()=>p,addEventListener(type,fn){this[type]=fn;}},p};
};
const targets=['site/shelf','../1502','../0608'];
for (const dir of targets) {
  const cases=await import('./'+dir+'/cases.js');
  const app=appText(new URL('./'+dir+'/app.js',import.meta.url));
  // Reuse the app's exact DOM->navigation data conversion, without starting its account UI.
  const oldOf=Function('cases',app.slice(app.indexOf('const oldOf ='),app.indexOf('// a holding of the digest, by its heading and its own title',app.indexOf('const oldOf =')))+'\nreturn oldOf;')(cases);
  for (const d of fixtures) test(dir+' '+d.no+' retains source date separately from law version in open and folded text',()=>{
    const body=d.court===true?cases.judgmentView(d):cases.caseView(d);
    const links=dataArts(body);
    assert.ok(links.length>=3);
    assert.deepEqual(links[0],{art:'공직선거법 제93조 제1항',by:d.by,'case-date':d.expected});
    assert.deepEqual(links[1],{art:'공직선거법 제93조 제1항',old:d.old,by:d.by,'case-date':d.expected});
    const {node,p}=fold('laws');
    cases.wireCase({querySelectorAll:()=>[node],addEventListener(){}},d);
    assert.equal(p.innerHTML,'');
    node.open=true; node.toggle();
    assert.ok(dataArts(p.innerHTML).every(x=>x.by===d.by&&x['case-date']===d.expected));
    const ctx=oldOf({dataset:{by:links[0].by,caseDate:links[0]['case-date']}});
    assert.deepEqual(ctx,{old:'',by:d.by,caseDate:d.expected});
    assert.deepEqual(oldOf({dataset:{old:links[1].old,by:links[1].by,caseDate:links[1]['case-date']}}),{...ctx,old:d.old});
    assert.match(cases.caseLawNote(ctx.by,ctx.caseDate),/참고일.*확정할 수 없습니다/);
  });
  test(dir+' missing and invalid dates cannot be replaced by dates in the text',()=>{
    const text='2023. 8. 30. 공직선거법 제93조 제1항';
    for(const date of ['', '2023. 2. 29.', '2024-02-30', '2024-99-01', '2023. 8. 30. 선고', '2024-07-11" onclick="x']){
      assert.equal(cases.caseLawDay(date),'');
      const row=dataArts(cases.linkCases(text,'judgment',null,date))[0];
      assert.equal(row.by,'judgment');
      assert.equal(row['case-date'],undefined);
    }
    assert.equal(cases.caseLawDay('2024. 2. 29.'),'2024-02-29');
    assert.equal(cases.caseLawDay('2024-07-11'),'2024-07-11');
    assert.equal(oldOf({dataset:{}}),null);
    assert.equal(cases.caseLawNote('paper','2024-07-11'),'');
    assert.deepEqual(dataArts(cases.linkCases(text,'paper',null,'2024-07-11')),[{art:'공직선거법 제93조 제1항'}]);
  });
  test(dir+' old law note does not assert application or mislabel a pending amendment',()=>{
    assert.match(cases.oldBand('2023. 8. 30. 개정 전','judgment'),/판결문이 인용한.*현행 조회용 조문/);
    assert.doesNotMatch(cases.oldBand('2023. 8. 30. 개정 전','judgment'),/적용한/);
    assert.match(cases.oldBand('구','decision',false,'upcoming'),/시행 예정 조문/);
    assert.doesNotMatch(cases.oldBand('구','decision',false,'upcoming'),/아래는 현행/);
  });
  test(dir+' context-only app card shows a reference date but never guesses a historical law',async()=>{
    const text=app.slice(app.indexOf('async function articleCard('),app.indexOf('/* An article of a law as it read before'));
    const law={full:'공직선거법',arts:[{art:93,sub:0,text:'현행 조문 내용'}]};
    const card={innerHTML:'',classList:{contains:()=>true}};
    let note;
    const nodes={};
    const $=sel=>nodes[sel]??={};
    const laws={
      lawText:async()=>law, findArt:(l,a)=>l.arts.find(x=>x.art===a), artLabel:a=>'제'+a.art+'조',
      paras:a=>[a.text], oldLaw:()=>null, lawGoKr:{article:()=>'/public',oldNew:()=>'/public-history'},
      dateText:v=>v, comingDay:()=> '2026. 12. 16.'
    };
    const args={laws,cases,esc:s=>String(s),$,renamedNote:()=>'',linkByl(){},copyText(){},watchBtn(){},
      watchOf:()=>false,watchToggle(){},histSec(){return Promise.resolve();},oldHist(_,n){note=n;},
      pendingNote:()=>'',aheadNote:()=>'<p>시행 예정</p>',lawLinkCard:()=>'',lawErr:()=>''};
    const articleCard=Function(...Object.keys(args),text+'\nreturn articleCard;')(...Object.values(args));
    const ctx={old:'',by:'judgment',caseDate:'2024-07-11'};
    await articleCard(card,{law:law.full,art:93},()=>true,ctx);
    assert.match(card.innerHTML,/2024\. 7\. 11\. \(참고일\).*확정할 수 없습니다/);
    assert.match(card.innerHTML,/아래는 현행 조회용 조문/);
    assert.match(card.innerHTML,/연혁 보기/);
    assert.doesNotMatch(card.innerHTML,/구법 조문입니다/);
    assert.equal(note,''); // not the case's date: open the list only, do not auto-select a historical version.
    law.ahead=true;
    await articleCard(card,{law:law.full,art:93},()=>true,ctx);
    assert.match(card.innerHTML,/아래는 시행 예정 조문/);
    assert.doesNotMatch(card.innerHTML,/아래는 현행 조회용 조문/);
    await articleCard(card,{law:law.full,art:99},()=>true,ctx);
    assert.match(card.innerHTML,/조문을 찾지 못했습니다/);
    assert.match(card.innerHTML,/국가법령정보센터 신구법 비교/);
    assert.doesNotMatch(card.innerHTML,/구법 조문입니다/);
  });
}
