import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { journalPage } from './site/shelf/journal-pages.js';
test('a journal without KCI originals leads to where its issues stand',()=>{
  assert.equal(journalPage('국제법평론','국제법평론회').service,'교보 스콜라');
  assert.equal(journalPage('계간 저작권','한국저작권위원회').service,'');
  assert.ok(journalPage('항공우주정책 ·법학회지','한국항공우주정책･법학회'));
});
test('a namesake of another or an unnamed publisher gets none',()=>{
  assert.equal(journalPage('법학논총','법학연구소'),null);
  assert.equal(journalPage('국제법평론','').service,'교보 스콜라');
  // no publisher named: only where the index has the name under one (서울법학 and 비교사법 are one journal under two names of its publisher)
  const seen={}; for(const [j,p] of JSON.parse(readFileSync(new URL('../1502/kciq/index.json',import.meta.url))).journals) if(j && p) (seen[j]||=new Set()).add(p);
  for(const [j,ps] of Object.entries(seen)) if(ps.size>1 && !['서울법학','비교사법'].includes(j)) assert.equal(journalPage(j,''),null,j);
  assert.equal(journalPage('없는 학술지','없는 학회'),null);
});
