// Exercise the profile selection and the catalogue's normal record parser with synthetic answers.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const who = '김연구', journal = '공법연구', publisher = '한국공법학회';
const people = ['A1','B2'].map((lodID,i) => ({name_ko:who,lodID,orgName_ko:['갑대학교','을대학교'][i]}));
const author = (name,lodAuthorID) => ({name,lodAuthorID});
const na = (title,id,fields={}) => ({lodID:'work-'+title+'-'+id,divFlag:'ARTICLE',title,pubYear:'2026',
  authorList:[author(who,id)],journal:{title:journal},publisher,...fields});
const ix = (t,i,fields={}) => ({id:'ART'+(300000000+i),a:[who],t,journal,publisher,y:'2026',m:'04',...fields});
const rows = r => r.groups.flatMap(g => g.rows);

for (const dir of ['site/shelf','../1502','../0608']) {
  const url = file => new URL(dir+'/'+file+'.js',import.meta.url);
  const source = file => readFileSync(url(file),'utf8').replace(/^import .*$/gm,'').replace(/^export /gm,'');
  const naming = await import(url('naming'));
  const loadPapers = Function('api','naming',source('papers')+';return {search,researcher,norm,clean,tidyTitle,mainTitle,koFirst,journalConflict}');
  const loadWorks = Function('papers','naming','kciq',source('pfind')+';return researcherWorks');
  function fixture(catalog,index) {
    const api = {async nanet(op,p) {
      if (op==='author') return {result:people.filter(c=>!p.lodID || c.lodID===p.lodID)};
      if (op!=='search') return {result:[]};
      const start = (+p.pageNo-1)*20;
      return {result:[{totalCount:catalog.length,searchList:catalog.slice(start,start+20)}]};
    }};
    const papers = loadPapers(api,naming);
    let calls = 0;
    const works = loadWorks(papers,naming,{search:async()=>{calls++;return {rows:index}}});
    return {papers,works,calls:()=>calls};
  }
  test(dir+' selected researcher excludes known namesakes from KCI, unrestricted name search retains them',async()=>{
    const own = '헌법재판의 한계', other = '행정법상 기속행위';
    const {papers,works} = fixture([na(own,'A1'),na(other,'B2')],[ix(own,1),ix(other,2)]);
    const choices = await papers.researcher(who,'',{aff:'갑대학교'});
    assert.deepEqual(choices.others.map(x=>x.id),['A1','B2']);
    for (const choice of choices.others) {
      const picked = await papers.researcher(who,choice.id);
      assert.deepEqual(rows(await works(who,picked.id)).map(x=>x.t),[picked.id==='A1'?own:other]);
    }
    assert.deepEqual(rows(await works(who)).map(x=>x.t).sort(),[own,other].sort());
  });
  test(dir+' later catalogue evidence identifies a KCI-only namesake without rejecting a confirmed work',async()=>{
    const own = '헌법재판의 한계', late = '행정지도의 한계', unknown = '조례의 제정권';
    const catalog = [na(own,'A1'),...Array.from({length:19},(_,i)=>na('다른 연구 '+i,'B2')),na(late,'B2'),na(own,'B2'),na(unknown,'')];
    const {works,calls} = fixture(catalog,[ix(own,1),ix(late,2),ix(unknown,3)]);
    const first = await works(who,'A1'), next = await works(who,'A1',{page:2});
    assert.ok(first.more && !next.more);
    assert.equal(calls(),1);
    const list = rows(first);
    assert.equal(list.length,3);
    for (const r of list) assert.equal(next.isNamesake(r),r.t===late,r.t);
  });
  test(dir+' a later namesake cannot erase work confirmed on an intervening page',async()=>{
    const t = '법치주의의 재해석', evidence = new Map();
    const catalog = Array.from({length:41},(_,i)=>na('별도 연구 '+i,'B2'));
    catalog[20] = na(t,'A1');
    catalog[40] = na(t,'B2');
    const {works} = fixture(catalog,[ix(t,1)]);
    const first = rows(await works(who,'A1',{evidence}))[0];
    await works(who,'A1',{page:2,evidence});
    const third = await works(who,'A1',{page:3,evidence});
    assert.equal(third.isNamesake(first),false);
  });
  test(dir+' identically titled articles in distinct journals remain separate on the profile',async()=>{
    const t = '공법상 당사자소송';
    const {works} = fixture([na(t,'A1')],[ix(t,1,{journal:'헌법학연구'})]);
    assert.deepEqual(rows(await works(who,'A1')).map(r=>r.journal).sort(),[journal,'헌법학연구'].sort());
  });
  test(dir+' ambiguous catalogue evidence preserves KCI records',async()=>{
    const t = '행정처분의 부관';
    for (const [label,catalog,fields] of [
      ['unassigned',[na(t,'')],{}],
      ['conflicting evidence',[na(t,'B2'),na(t,'A1')],{}],
      ['different publisher',[na(t,'B2')],{publisher:'갑대학교 법학연구소'}],
      ['different journal',[na(t,'B2')],{journal:'법학연구'}],
      ['different year',[na(t,'B2')],{y:'2025'}],
      ['missing year',[na(t,'B2',{pubYear:''})],{y:''}],
      ['subtitle',[na(t+' Ⅰ','B2')],{t:t+' Ⅱ'}],
      ['coauthor',[na(t,'B2')],{a:[who,'김공저']}],
      ['Cyrillic',[na(t,'B2',{authorList:[author(who,'B2'),author('Иван','C3')]})],{a:[who,'Елена']}],
      ['Latin accent',[na(t,'B2',{authorList:[author(who,'B2'),author('José','C3')]})],{a:[who,'Jos']}],
      ['same-name coauthors',[na(t,'B2',{authorList:[author(who,'A1'),author(who,'B2')]})],{a:[who,who]}],
    ]) {
      const {works} = fixture(catalog,[ix(t,1,fields)]);
      assert.ok(rows(await works(who,'A1')).some(r=>r.kci==='ART300000001'),label);
    }
  });
}
