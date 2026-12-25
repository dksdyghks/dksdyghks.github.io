import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { journalPage } from './site/shelf/journal-pages.js';
test('a journal without KCI originals leads to where its issues stand',()=>{
  assert.equal(journalPage('국제법평론','국제법평론회').service,'교보 스콜라');
  assert.equal(journalPage('계간 저작권','한국저작권위원회').service,'교보 스콜라');
  assert.ok(journalPage('재산･법연구','한국재산⋅법학회'));   // (however a dot is written)
  // the pages the owner saw give the originals to anyone, 2026-12-22
  for(const [j,p,host] of [['상사법연구','한국상사법학회','www.korcla.net'],['노동법연구','서울대학교노동법연구회','snull.me'],['재산법연구','한국재산법학회','propertylaw.jams.or.kr'],
    ['노동법논총','한국비교노동법학회','kscll.org'],['환경법연구','한국환경법학회','journal.kstudy.com'],
    ['민사법학','한국민사법학회','journal.kstudy.com'],['한국의료법학회지','한국의료법학회','journal.kstudy.com'],['저스티스','한국법학원','www.dbpia.co.kr'],['디지털금융법연구','사)디지털금융법포럼','www.dflf.or.kr']]){
    const page=journalPage(j,p); assert.ok(page.free,j); assert.equal(new URL(page.url).hostname,host);
  }
  // (한국학술정보 writes the journal's number into its list's address in letters)
  for(const [j,p,n] of [['민사법학','한국민사법학회',3710],['환경법연구','한국환경법학회',3331],['한국의료법학회지','한국의료법학회',1130]])
    assert.match(atob(new URL(journalPage(j,p).url).searchParams.get('code')),new RegExp('^clientKey%3D'+n+'%26'),j);
});
test('a school whose repository opens papers in a reader of its own is a place to look, and not called free',()=>{
  for(const [j,p] of [['법학논집','법학연구소'],['이화젠더법학','젠더법학연구소']]){ const page=journalPage(j,p); assert.equal(new URL(page.url).hostname,'dcollection.ewha.ac.kr'); assert.ok(!page.free,j); }
});
test('a society that lists each issue with its contents opens at the issue of the paper, and never as the paper itself',()=>{
  const at=v=>journalPage('변호사','서울지방변호사회',v), posts=['56','57','58'].map(v=>at(v).url);
  assert.equal(new Set(posts).size,3); for(const url of posts) assert.match(url,/^https:\/\/www\.seoulbar\.or\.kr\/.*\d{5}/);
  for(const v of [undefined,'','99']) assert.equal(at(v).url,journalPage('변호사','서울지방변호사회').url);
  assert.ok(!posts.includes(at('99').url)); assert.ok(!at('57').free);
});
test('a namesake of another or an unnamed publisher gets none',()=>{
  assert.equal(journalPage('법학논총','법학연구소'),null);
  assert.equal(journalPage('국제법평론','').service,'교보 스콜라');
  // no publisher named: only where the index has the name under one (서울법학 is one journal under two names of its publisher)
  const seen={}; for(const [j,p] of JSON.parse(readFileSync(new URL('../1502/kciq/index.json',import.meta.url))).journals) if(j && p) (seen[j]||=new Set()).add(p);
  for(const [j,ps] of Object.entries(seen)) if(ps.size>1 && j!=='서울법학') assert.equal(journalPage(j,''),null,j);
  assert.equal(journalPage('없는 학술지','없는 학회'),null);
  assert.equal(journalPage('민사판례연구','민사판례연구회'),null);   // (KCI's record names a site that is no more)
});
