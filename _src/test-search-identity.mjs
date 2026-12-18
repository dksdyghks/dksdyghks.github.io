// Merge the same synthetic search hits in either response order, then inspect the
// data that actually reaches the paper sheet, its links and the copy command.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import { appText } from './lib-app-source.mjs';

for (const dir of ['site/shelf','../1502','../0608']) {
  const file = name => new URL(dir+'/'+name+'.js',import.meta.url);
  const {newPool,partOf} = await import(file('pfind'));
  const papers = await import(file('papers'));
  const app = appText(file('app'));
  const part = (a,b) => app.slice(app.indexOf(a),app.indexOf(b,app.indexOf(a)));
  const {ppKci,kciCite} = Function('papers','favX',[
    part('const ppKci =','// back: where the sheet'),part('const kciIssue =','function kciRow('),
    part('function kciCite(','// where a paper'), 'return {ppKci,kciCite};'
  ].join('\n'))(papers,()=>null);

  const title = '권력분립원리와 행정심판', author = '김연구', journal = '공법연구', publisher = '한국공법학회';
  const idx = fields => partOf.idx({id:'ART900000001',t:title,a:[author],journal,publisher,
    y:'2026',v:'54',i:'3',fp:'11',lp:'35',...fields});
  const so = fields => partOf.so({Title:title,Author:author,JournalName:journal,Publisher:publisher,
    Pubyear:'2026',VolNo1:'54',VolNo2:'3',PageInfo:'11-35',FulltextURL:'https://example.invalid/other.pdf',...fields});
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
    for (const hit of [library,so({JournalName:other,Publisher:org}),so({JournalName:other,Publisher:''})]) {
      both(idx(),hit,2,sheet=>{
        assert.equal(sheet.nanet,'');
        assert.deepEqual(sheet.links,[]);
        assert.match(kciCite(sheet),/『공법연구』 제54집 제3호, 한국공법학회, 2026, 11-35면/);
      });
    }
  });
  test(dir+' conflicting volumes, issues or start pages cannot create a fictional page range',()=>{
    for (const fields of [{VolNo1:'53'},{VolNo2:'2'},{PageInfo:'91-122'}]) {
      both(idx({lp:''}),so(fields),2,sheet=>{
        assert.match(kciCite(sheet),/11면\.$/);
        assert.deepEqual(sheet.links,[]);
      });
    }
  });
  test(dir+' missing author does not attach a late full text to the first of two page ranges',()=>{
    for (const reverse of [false,true]) {
      const pool = newPool();
      const rows = [idx({fp:'403',lp:'411'}),idx({id:'ART900000002',fp:'413',lp:'424'})];
      if (reverse) rows.reverse();
      rows.forEach((p,i)=>pool.add(p,i));
      const target = rows[1];
      pool.add(so({Author:'',PageInfo:target.fp+'-'+target.lp}),2);
      assert.equal(pool.recs.length,2);
      assert.equal(pool.recs.find(r=>r.so)?.kci,target.kci);
    }
  });
  test(dir+' distinct DOIs separate results and distinct KCI IDs outrank a shared DOI',()=>{
    const doi = '10.1234/alpha';
    both(idx({doi}),so({DOI:'10.1234/beta'}),2);
    both(idx({doi}),idx({doi,id:'ART900000002'}),2);
    both(idx({doi}),so({DOI:'https://doi.org/10.1234/ALPHA',JournalName:'Public Law'}),1);
    both(idx(),idx({journal:'Public Law'}),1);
  });
  test(dir+' harmless journal and number variations or absent fields still allow merging',()=>{
    for (const fields of [
      {JournalName:'공법 연구',Publisher:'한국 공법학회',VolNo2:'03',PageInfo:'011-035'},
      {JournalName:'Public Law',Publisher:'Korean Public Law Association'},
      {JournalName:'',Publisher:'',VolNo1:'',VolNo2:'',PageInfo:''}
    ]) both(idx(),so(fields),1,sheet=>assert.equal(sheet.links[0][1],'https://example.invalid/other.pdf'));
  });

  test(dir+' a DOI shared by different IDs needs corroborating title and pages',()=>{
    const doi='10.1000/shared', pool=newPool();
    pool.add(idx({doi}),0);
    pool.add(idx({id:'ART900000002',doi,t:'다른 제목',a:['다른저자']}),1);
    pool.add(so({DOI:doi}),2);
    assert.equal(pool.recs.length,2);
    assert.equal(pool.recs.find(r=>r.so).kci,'ART900000001');
  });
  test(dir+' a journal link cannot lead to a different university with the same journal name',()=>{
    const build=Function('papers','pfind',part('function ppJournalOf','// (a mouse can')+';return ppJournalOf;')(papers,{jkey:papers.norm});
    const entry=['법학연구','가대학교 법학연구소'], lookup=build([entry]);
    assert.equal(lookup({journal:entry[0],publisher:'나대학교 법학연구소'}),null);
    assert.equal(lookup({journal:entry[0],publisher:'가대학교 법학연구소'}),entry);
  });
}
