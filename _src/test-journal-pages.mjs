import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { journalPage } from './site/shelf/journal-pages.js';
test('a journal without KCI originals leads to where its issues stand',()=>{
  assert.equal(journalPage('국제법평론','국제법평론회').service,'교보 스콜라');
  assert.equal(journalPage('계간 저작권','한국저작권위원회').service,'');
  assert.ok(journalPage('항공우주정책 ·법학회지','한국항공우주정책･법학회'));
  // the pages the owner saw give the originals to anyone, 2026-12-22
  for(const [j,p,host] of [['상사법연구','한국상사법학회','www.korcla.net'],['노동법연구','서울대학교노동법연구회','snull.me'],['영남법학','법학연구소','yulaw.jams.or.kr'],
    ['의정연구','한국의회발전연구회','kjls.jams.or.kr'],['노동법논총','한국비교노동법학회','kscll.org'],['환경법연구','한국환경법학회','www.ela.or.kr']]){
    const page=journalPage(j,p); assert.ok(page.free,j); assert.equal(new URL(page.url).hostname,host);
  }
});
test('a namesake of another or an unnamed publisher gets none',()=>{
  assert.equal(journalPage('법학논총','법학연구소'),null);
  assert.equal(journalPage('국제법평론','').service,'교보 스콜라');
  // no publisher named: only where the index has the name under one (서울법학 is one journal under two names of its publisher)
  const seen={}; for(const [j,p] of JSON.parse(readFileSync(new URL('../1502/kciq/index.json',import.meta.url))).journals) if(j && p) (seen[j]||=new Set()).add(p);
  for(const [j,ps] of Object.entries(seen)) if(ps.size>1 && j!=='서울법학') assert.equal(journalPage(j,''),null,j);
  assert.equal(journalPage('없는 학술지','없는 학회'),null);
});
