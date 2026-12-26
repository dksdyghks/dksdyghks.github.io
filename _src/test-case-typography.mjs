import {test} from 'node:test';
import assert from 'node:assert/strict';

for (const dir of ['site/shelf','../1502','../0608']) {
  const {scanCases,caseQuery,caseShape,citesIn,linkCases}=await import(new URL(dir+'/cases.js',import.meta.url));
  const hits=s=>scanCases(s).map(({i,len,no})=>[no,s.slice(i,i+len)]);
  test(dir+' copied Constitutional Court references preserve exact printed spans',()=>{
    const printed='２００４  헌\n 마\u200b５５４';
    const source='헌법재판소 ２００４．１０．２１． 선고 '+printed+'·５６６（병합）， 판례집 １６－２하， １．';
    const text='📖 ﬀ '+source;
    assert.deepEqual(hits(text),[['2004헌마554',printed],['2004헌마566','５６６']]);
    assert.equal(caseQuery(source),'2004헌마554');
    assert.deepEqual(citesIn(text),[{no:'2004헌마554',date:'2004. 10. 21.',day:'20041021',joined:true,nos:['2004헌마566'],book:{vs:'16-2',h:'하',p:1}}]);
    const html=linkCases(text);
    assert.equal(html.replace(/<[^>]+>/g,''),text);
    assert.ok(html.includes('data-case="2004헌마554">'+printed+'</span>'));
    assert.equal(caseQuery('헌재 ２００４헌마５５４ 결정， ７１면 참조。'),'2004헌마554');
  });
  test(dir+' a line may end at each ㆍ of a list, Safari too; a law named with one is still asked for by its name',()=>{
    const text='출생지ㆍ신분ㆍ직업은 「아동ㆍ청소년의 성보호에 관한 법률」 제2조에 따른다.', html=linkCases(text);
    assert.equal(html.replace(/<[^>]+>/g,''),text); assert.equal(html.split('ㆍ<wbr>').length,4);
    assert.match(html,/data-art="아동ㆍ청소년의 성보호에 관한 법률 제2조"/);
  });
  test(dir+' mixed-width pages, longer numbers and spaced second dockets do not become other decisions',()=>{
    for (const tail of ['7１면','７１－７９쪽','7１, ８５면','２０0５． ２． ３．']) {
      assert.deepEqual(hits('2004헌마554, '+tail),[['2004헌마554','2004헌마554']]);
    }
    const two='92헌마174, 93 헌 마 186';
    assert.deepEqual(hits(two),[['92헌마174','92헌마174'],['93헌마186','93 헌 마 186']]);
    assert.equal(caseQuery(two),null);
    assert.equal(caseQuery('2004헌마554, 판례집 16-2하, 1; 2005헌마1'),null);
    for (const s of ['１2004헌마554','2004헌마554５５','８７헌가１','２００４헌마０']) assert.deepEqual(hits(s),[]);
    assert.equal(caseShape('２００４헌마５５４５５'),'2004헌마55455');
  });
}
