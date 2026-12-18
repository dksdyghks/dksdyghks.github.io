import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

for (const dir of ['site/shelf','../1502','../0608']) {
  const mod = name => import(new URL(dir+'/'+name+'.js',import.meta.url));
  const C = await mod('cases'), L = await mod('laws'), A = await mod('analyze'), {Reader} = await mod('reader');
  test(dir+' date formats identify the same constitutional decision and reporter',()=>{
    const expected={no:'2004헌마554',date:'2004. 10. 21.',day:'20041021',joined:false,book:{vs:'16-2',h:'하',p:1}};
    for(const date of ['2004. 10. 21.','2004.10.21','2004-10-21','２００４．１０．２１．','2004. 10. 21.자','2004-10-21 선고']){
      for(const dash of ['-','–','—','−']) {
        const citation='헌법재판소 '+date+' 2004헌마554 결정, 판례집 16'+dash+'2(하), 1';
        assert.equal(C.caseQuery(citation),'2004헌마554',citation);
        assert.deepEqual(C.citesIn(citation),[expected],citation);
      }
    }
    for(const date of ['2004-02-30','2004. 2. 30','2003-10-21','2004. 10. 211','2004-13-21']){
      const text='헌재 '+date+' 2004헌마554 결정';
      assert.equal(C.caseQuery(text),null,text);
      assert.deepEqual(C.citesIn(text),[],text);
    }
    assert.equal(C.caseQuery('헌재 2004-10-21 2004헌마554, 2005헌마1'),null);
    assert.deepEqual(C.citesIn('헌재 2004-10-21 2004헌마554·2005헌마1(병합)'),[]);
  });
  test(dir+' exact civil and administrative decision search rejects an impossible filing chronology',()=>{
    for(const text of ['대법원 2019-04-11 선고 2020두1234 판결','수원고법 2022. 1. 14. 선고 2023누10084 판결']){
      assert.equal(L.courtQuery(text),null,text);
      assert.deepEqual(L.scanCourtCases(text),[],text);
      assert.doesNotMatch(C.linkCases(text),/data-court=/,text);
    }
    const ok='대법원 2020-04-11 선고 2020두1234 판결';
    assert.equal(L.courtQuery(ok).date,'2020-04-11');
    assert.equal(L.scanCourtCases(ok)[0].ref,'대법원 2020-04-11 2020두1234');
    assert.equal(L.courtQuery('대법원 1999. 4. 11. 선고 99다123 판결').no,'99다123');
  });
  test(dir+' copied East Asian footnote markers retain exact law and decision identities',()=>{
    for(const prefix of ['〔12〕','【１２】','〔 12 〕']){
      assert.equal(C.caseQuery(prefix+' 헌재 2004-10-21 2004헌마554 결정'),'2004헌마554');
      assert.equal(L.courtQuery(prefix+' 수원고법 2022-01-14 선고 2021누10084 판결').no,'2021누10084');
      assert.deepEqual(L.articleQuery(prefix+' 「행정소송법」 제23조 제2항 참조.'),L.articleQuery('행정소송법 제23조 제2항'));
    }
    for(const prefix of ['〔12】','【2023】','〔2023〕']){
      assert.equal(C.caseQuery(prefix+' 헌재 2004헌마554'),null);
      assert.equal(L.articleQuery(prefix+' 헌법 제37조'),null);
    }
  });
  test(dir+' bracketed PDF notes remain tappable and searchable with original glyphs',()=>{
    for(const marker of ['〔12〕','【１２】']){
      const item=(s,x,y,h,w)=>({s,x,y,h,w,f:'Test'});
      const body=Array.from({length:14},(_,n)=>item('기본권의 보장과 행정입법',50,140+22*n,14,180));
      const note=marker+' 행정소송법 제23조 제2항 참조.';
      const page={n:0,W:550,H:800,items:[...body,item(marker,231,134,8,18),item(note,50,705,10,220),item('— 108 —',240,775,10,50)]};
      const stats=A.docStats([page]), rd=Object.assign(Object.create(Reader.prototype),{A,stats});
      const found=rd.localFoot({items:page},235,132,2);
      assert.equal(found?.text,'행정소송법 제23조 제2항 참조.',marker);
      assert.match(A.pageText(page,stats),/행정소송법 제23조 제2항/);
      assert.ok(A.pageText(page,stats).includes(marker));
      assert.equal(A.pageTextParts(page,stats).map(([k,a,b])=>page.items[k].s.slice(a,b)).join('').replace(/\s/g,''), A.pageText(page,stats).replace(/\s/g,''));
      assert.deepEqual(A.flow([page],stats).pages[0].blocks.filter(b=>b.t==='note').map(b=>b.no),[12]);
    }
  });
  if(dir!=='site/shelf') test(dir+' all changed modules have fresh versioned and offline import paths',()=>{
    const read=name=>readFileSync(new URL(dir+'/'+name,import.meta.url));
    const html=read('index.html').toString(), str=html.match(/type="importmap">([^<]+)<\/script>/)[1];
    const digest=x=>createHash('sha256').update(x).digest('hex').slice(0,10);
    const imports=JSON.parse(str).imports;
    for(const file of ['cases.js','laws.js','analyze.js']){
      const entry=Object.values(imports).find(v=>v.startsWith('./'+file+'?v='));
      assert.equal(entry,'./'+file+'?v='+digest(read(file)));
      // (not preloaded by the lock screen: imported once the PIN is typed, and installed for offline use from sw.js's list)
      assert.ok(!html.includes('href="'+entry.slice(2)+'"'));
      assert.match(read('sw.js').toString(),new RegExp("const MODULES = \\[.*'"+file.replace('.','\\.')+"'"));
    }
    assert.ok(html.includes('&modules='+digest(html.match(/data-v="([a-f0-9]{10})"/)[1]+str)));
  });
}
