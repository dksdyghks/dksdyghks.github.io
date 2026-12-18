import { test } from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import { appText } from './lib-app-source.mjs';

const read = path => readFileSync(new URL(path, import.meta.url),'utf8');
const part = (s,a,b) => s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a)+1));
const fixture = Array.from({length:43},(_,n)=>({
  id:'ART'+String(100000001+n), t:'행정소송의 쟁점 '+n, a:['김연구'], j:n===1?'헌법학연구':'공법연구',
  p:'학회', y:'2026', m:'10', c:n, pub:1
}));
for (const [dir,room] of [['site/shelf','1502'],['site/shelf','0608'],['../1502','1502'],['../0608','0608']]) {
  test(dir+' '+room+' explicit search, multiple pages, filters and return preserve hidden preferences',async()=>{
    const src=appText(new URL(dir+'/app.js',import.meta.url));
    const hidden=new Set([fixture[0].id,fixture[19].id,fixture[42].id]);
    const before=[...hidden];
    const filter=part(src,'const ppHidden =','function ppPick');
    const results=part(src,'async function paperResults','const kciJournalUrl =');
    const used=results.match(/v\.avail\((\w+)\)/)[1];
    const fn=Function('ROOM','LOCAL_KCI','kciHidden',filter+';return {exclude:'+used+',related:ppHidden}')(room,room==='1502',id=>hidden.has(id));
    const {exclude,related}=fn;
    // All counts, journal facets, redisplay and pagination use the same rule.
    for(const m of results.matchAll(/\b(ppHidden|ppSearchHidden)\b/g)) assert.equal(m[1],used);
    assert.ok(related({kci:fixture[0].id}));
    const monthly=Function(part(src,'const kciOrder =','const kciMonth =')+part(src,'function kciMergeMonth','function kciPageComplete')+';return kciMergeMonth')();
    for(const preferred of [true,false]){
      const list=monthly(fixture,[],preferred,id=>hidden.has(id));
      assert.equal(list.length,40);
      assert.ok(list.every(row=>!hidden.has(row.id)));
    }
    const logic=read(dir+'/pfind.js').replace(/^import .*$/gm,'').replace(/^export /gm,'');
    const clean=s=>String(s||'');
    const p=Function('papers','naming','kciq','terms',logic+';return {Feed,view,partOf,journalCounts}')(
      {norm:clean,clean,mainTitle:clean,tidyTitle:clean,koFirst:x=>x},{personName:clean,hangulize:clean},
      {words:s=>s.split(' '),bare:clean},{expand:()=>[],isLegalTerm:()=>false});
    const f=new p.Feed('행정소송','ARTICLE');
    for(const row of fixture)f.pool.add(p.partOf.idx({...row,journal:row.j,publisher:row.p}),f.seq++);
    const duplicate={...p.partOf.idx({...fixture[0],journal:fixture[0].j}),src:'kci'};
    f.pool.add(duplicate,f.seq++);
    const n=room==='1502'?43:40;
    assert.equal(p.journalCounts(f,exclude).get('공법연구').n,n-1);
    for(const sort of ['new','rel','cited']){
      const v=p.view(f,sort,'',[]);
      for(const s of v.srcs){s.more=false;s.state='ok';}
      const out=v.next(20,exclude);
      while(v.hasMore(exclude))out.push(...await v.more(20,exclude,0));
      assert.equal(out.length,n);
      assert.equal(v.count(exclude).n,n);
      assert.equal(new Set(out.map(x=>x.kci)).size,n);
      assert.equal(out.filter(row=>hidden.has(row.kci)).length,room==='1502'?3:0);
      assert.deepEqual(v.shown.filter(r=>!exclude(r)),out);
    }
    const journal=p.view(f,'rel','공법연구',[]);
    assert.equal(journal.left(exclude).length,n-1);
    assert.deepEqual([...hidden],before);
  });
}
