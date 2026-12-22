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
  assert.equal(journalPage('국제법평론',''),null);
  assert.equal(journalPage('없는 학술지','없는 학회'),null);
});
