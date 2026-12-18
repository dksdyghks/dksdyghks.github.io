import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import { appText } from './lib-app-source.mjs';

for (const dir of ['site/shelf','../1502','../0608']) {
  const file = name => new URL(dir+'/'+name+'.js',import.meta.url);
  const {newPool,partOf} = await import(file('pfind'));
  const app = appText(file('app'));
  const start = app.indexOf('function ppWho(v)');
  const ppWho = Function('esc',app.slice(start,app.indexOf('// the question is a journal',start))+'\nreturn ppWho;')(String);
  const who = '김연구';
  const record = (id,title) => partOf.nanet({id:'work-'+id+'-'+title,kind:'ARTICLE',title,
    authors:[who],ids:{[who]:id},year:'2026',journal:'공법연구',publisher:'한국공법학회'});
  const card = pool => ppWho({who,f:{pool},srcs:[{id:'kci:au:kim',page:1,total:77}]});

  test(dir+' a later namesake clears the researcher target and personal attribution',()=>{
    for (const [first,other] of [['A1','B2'],['B2','A1']]) {
      const pool = newPool();
      pool.add(record(first,'헌법재판의 기능'),0);
      pool.add(record(first,'기본권의 효력'),1);
      pool.recs[0].affOf = {[who]:'가대학교'};
      assert.ok(card(pool).includes('data-aid="'+first+'"'));
      pool.add(record(other,'행정절차에 관한 연구'),2);
      pool.recs[2].affOf = {[who]:'나대학교'};
      const html = card(pool);
      assert.match(html,/data-who="김연구"/);
      assert.match(html,/data-aid=""/);
      assert.doesNotMatch(html,/가대학교|나대학교|77편/);
    }
  });

  test(dir+' identical titles from two confirmed author IDs keep their own catalogue records',()=>{
    const pool = newPool();
    for (const id of ['A1','B2','A1']) pool.add(record(id,'공법상 계약의 성격'),pool.recs.length);
    assert.deepEqual(pool.recs.map(r=>r.parts.nanet.raw.ids[who]),['A1','B2']);
    assert.match(card(pool),/data-aid=""/);
  });
}
