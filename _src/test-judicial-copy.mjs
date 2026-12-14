import {test} from 'node:test';
import assert from 'node:assert/strict';

// A minimal opinion panel. The actual reader and citation formatters run locally.
function panel(t, Reader, decision) {
  function node() {
    return {
      dataset:{}, children:[], setAttribute(){}, add(){},
      contains(n){ return n===this; },
      append(...children){ this.children.push(...children); },
      prepend(child){ this.children.unshift(child); }
    };
  }
  for (const [name, value] of Object.entries({
    document:{createElement:node}, Option:class {},
    getSelection:()=>({anchorNode:para,focusNode:para,toString:()=>para.textContent.split('\n').at(-1)})
  })) {
    const old=Object.getOwnPropertyDescriptor(globalThis,name);
    t.after(()=>old ? Object.defineProperty(globalThis,name,old) : delete globalThis[name]);
    Object.defineProperty(globalThis,name,{value,configurable:true});
  }
  const body=node(), copies=[], notices=[];
  decision.reason ??= '다수의견\n첫 문장\n반대의견\n선택한 문장';
  Reader.prototype.reasoningPanel.call({
    copy(text,note=''){copies.push({text,note});},
    o:{toast:msg=>notices.push(msg)}
  },body,decision);
  const [fold]=body.children;
  fold.open=true;
  fold.ontoggle();
  const [select,para,button]=fold.children[0].children.at(-1).children;
  const copy=()=>{
    button.onpointerdown();
    button.onclick();
    return copies.at(-1);
  };
  return {copy,copies,notices,select,button,links:fold.children.slice(2).map(e=>e.children)};
}

const targets=['site/shelf','../1502','../0608'];
const modules=await Promise.all(targets.map(dir=>import('./'+dir+'/reader.js')));
for (const [i,dir] of targets.entries()) {
  const {Reader}=modules[i];
  test(dir+' opinion excerpts cite the constitutional decision, including joined cases and volume',t=>{
    const decision={court:'전원재판부',date:'2004. 10. 21.',no:'2004헌마554',joined:true,
      src:'판례집',vol:'16',ser:'2',pages:'1~75'};
    const {copy}=panel(t,Reader,decision);
    assert.deepEqual(copy(),{text:'선택한 문장\n— 헌재 2004. 10. 21. 2004헌마554등 · 반대의견',
      note:'판례집 권을 아직 확인하는 중이라 사건번호까지만 복사했습니다'});
    // The book may become known after the side-by-side panel has opened.
    decision.book={vs:'16-2',h:'하',sure:true};
    assert.deepEqual(copy(),{text:'선택한 문장\n— 헌재 2004. 10. 21. 2004헌마554등, 판례집 16-2하, 1 · 반대의견',note:''});
  });
  test(dir+' judicial excerpts keep the court, date and judgment kind',t=>{
    const {copy}=panel(t,Reader,{court:true,courtName:'대법원',date:'2025. 5. 1.',no:'2025두12345',kind:'판결',enbanc:true});
    assert.deepEqual(copy(),{text:'선택한 문장\n— 대법원 2025. 5. 1. 선고 2025두12345 전원합의체 판결 · 반대의견',note:''});
  });
  test(dir+' a repeated sentence cannot be attributed to a different opinion without selecting again',t=>{
    const p=panel(t,Reader,{court:'전원재판부',no:'2024헌마123',reason:'다수의견\n공통 문장\n반대의견\n공통 문장'});
    assert.match(p.copy().text,/반대의견$/);
    p.select.selectedIndex=0;
    p.select.onchange();
    p.button.onclick(); // keyboard activation, no intervening pointerdown
    assert.equal(p.copies.length,1);
    assert.match(p.notices[0],/선택/);
    assert.match(p.copy().text,/다수의견$/);
  });
  test(dir+' references keep distinct courts for an identical docket and merge court aliases',t=>{
    const reason=['부산고등법원 2021누10084 판결','수원고등법원 2021누10084 판결','부산고법 2021누10084 판결'].join('\n');
    const {links}=panel(t,Reader,{court:'전원재판부',no:'2024헌마123',reason});
    assert.deepEqual(links.map(([, ,button])=>button.dataset.court),['부산고등법원 2021누10084','수원고등법원 2021누10084']);
    assert.match(links[0][0].textContent,/부산고등법원/);
    assert.match(links[1][0].textContent,/수원고등법원/);
  });
  test(dir+' an explicit reference to another court survives self-reference filtering',t=>{
    const reason='부산고등법원 2021누10084 판결, 수원고등법원 2021누10084 판결';
    const {links}=panel(t,Reader,{court:true,courtName:'부산고법',no:'2021누10084',reason});
    assert.deepEqual(links.map(([, ,button])=>button.dataset.court),['수원고등법원 2021누10084']);
  });
  test(dir+' context in a long paragraph contains the original spaced case number',t=>{
    const reason='앞 문장. '.repeat(90)+'헌재 2020 헌마 123 결정 및 대법원 2022 두 12345 판결 참조.'+' 뒤 문장.'.repeat(90);
    const {links}=panel(t,Reader,{court:'전원재판부',no:'2024헌마123',reason});
    assert.deepEqual(links.map(([, ,button])=>button.dataset),[{case:'2020헌마123'},{court:'대법원 2022두12345'}]);
    assert.match(links[0][1].textContent,/2020 헌마 123/);
    assert.match(links[1][1].textContent,/2022 두 12345/);
  });
}
