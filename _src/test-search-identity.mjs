// Merge the same synthetic search hits in either response order, then inspect the
// data that actually reaches the paper sheet, its links and the copy command.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import { loadShelf } from './lib-module-harness.mjs';

for (const dir of ['site/shelf','../1502','../0608']) {
  const file = name => new URL(dir+'/'+name+'.js',import.meta.url);
  const {newPool,partOf} = await import(file('pfind'));
  const papers = await import(file('papers')), naming = await import(file('naming'));
  // ppKci (app-papers-find.js), kciIssue (app-kci.js) and kciCite (app-paper-sheet.js), as shipped
  const {ppKci,kciCite} = await loadShelf(new URL(dir,import.meta.url),['app-papers-find.js','app-kci.js','app-paper-sheet.js'],{papers,naming,favX:()=>null},
    {expose:['ppKci','kciCite']});

  const title = '권력분립원리와 행정심판', author = '김연구', journal = '공법연구', publisher = '한국공법학회';
  const idx = fields => partOf.idx({id:'ART900000001',t:title,a:[author],journal,publisher,
    y:'2026',v:'54',i:'3',fp:'11',lp:'35',...fields});
  function both(a,b,count,check=()=>{}) {
    for (const pair of [[a,b],[b,a]]) {
      const pool = newPool();
      pair.forEach((p,i)=>pool.add({...p},i));
      assert.equal(pool.recs.length,count);
      check(ppKci(pool.recs.find(r=>r.kci==='ART900000001')));
    }
  }

  test(dir+' same title and author in another journal cannot supply a library or full text link',()=>{
    const other = '헌법학연구', org = '한국헌법학회';
    const library = partOf.nanet({title,authors:[author],journal:other,publisher:org,
      year:'2026',kind:'ARTICLE',page:'https://example.invalid/other'});
    for (const hit of [library]) {
      both(idx(),hit,2,sheet=>{
        assert.equal(sheet.nanet,'');
        assert.deepEqual(sheet.links,[]);
        assert.match(kciCite(sheet),/『공법연구』 제54집 제3호, 한국공법학회, 2026, 11-35면/);
      });
    }
  });
  test(dir+' distinct KCI IDs outrank a shared DOI',()=>{
    const doi = '10.1234/alpha';
    both(idx({doi}),idx({doi,id:'ART900000002'}),2);
    both(idx(),idx({journal:'Public Law'}),1);
  });
  test(dir+' a journal link cannot lead to a different university with the same journal name',async()=>{
    const build=(await loadShelf(new URL(dir,import.meta.url),'app-papers-find.js',{papers,naming,pfind:{jkey:papers.norm}},{expose:['ppJournalOf']})).ppJournalOf;
    const entry=['법학연구','가대학교 법학연구소'], lookup=build([entry]);
    assert.equal(lookup({journal:entry[0],publisher:'나대학교 법학연구소'}),null);
    assert.equal(lookup({journal:entry[0],publisher:'가대학교 법학연구소'}),entry);
    // (a name two universities print, held by its house alone: 법학논집 is 이화's or 청주's)
    const ewha=['법학논집','법학연구소'], of=build([ewha]);
    assert.equal(of({journal:ewha[0],publisher:'청주대학교 법학연구소'}),null);
    assert.equal(of({journal:ewha[0],publisher:'이화여자대학교 법학연구소'}),ewha);
  });
}
