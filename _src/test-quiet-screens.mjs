// What a screen leaves out until it matters: the shelf's size below 90 %, coming months without a 선고, a number said in the heading
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadShelf } from './lib-module-harness.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIRS = [path.join(ROOT, '_src/site/shelf'), ...['1502', '0608', '0224'].map((r) => path.join(ROOT, r))];
const months = (html) => [...html.matchAll(/<span class="cn-mk">([^<]*)<\/span><div class="cn-mv"><div class="cn-days">(?:<span class="cn-none">([^<]*))?/g)].map((m) => [m[1], m[2] || '']);

for (const dir of DIRS) {
  const name = path.basename(dir);
  test(`${name}: 선고 일정 names two bare months on one row, never a month that failed or has 변론`, async () => {
    const day = new Date(Date.now() + 9 * 3600e3), at = (n) => { const d = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth() + n, 1)); return `${d.getUTCFullYear() !== day.getUTCFullYear() ? d.getUTCFullYear() + '년 ' : ''}${d.getUTCMonth() + 1}월`; };
    const bare = { d: { sentence: [], discuss: [] } };
    const show = async (now, next) => {
      let n = 0;
      const m = await loadShelf(dir, 'ccnews.js', { esc: String }, { expose: ['sunView'], replace: { get: async () => { const r = [bare, now, next][n++]; if (!r) throw new Error('down'); return r; } } });
      return months(await m.sunView({ date: null }));
    };
    const NONE = '선고 일정이 아직 없습니다', DOWN = '일정을 불러오지 못했습니다';
    assert.deepEqual(await show(bare, bare), [[`${at(0)} · ${at(1)}`, NONE]]);
    assert.deepEqual(await show(bare, null), [[at(0), NONE], [at(1), DOWN]]);
    assert.deepEqual(await show(bare, { d: { sentence: [], discuss: [{ date: '2026-12-10' }] } }), [[at(0), NONE], [at(1), NONE]]);
  });
  test(`${name}: the line above 비슷한 논문 leaves their number to the heading; other groups keep theirs`, async () => {
    const m = await loadShelf(dir, 'app-papers-find.js', {}, { expose: ['ppGroupLine'] });
    const v = { groupCount: () => 18 };
    assert.equal(m.ppGroupLine(v, 4, '여기부터 비슷한 논문'), '여기부터 비슷한 논문');
    assert.equal(m.ppGroupLine(v, 8, '그 밖의 글'), '그 밖의 글 18편');
  });
  test(`${name}: the menu says the shelf's size only from 90 % full`, async () => {
    const u = { hidden: true, html: '' }, S = { indexKnown: true, index: { files: [] } };
    const m = await loadShelf(dir, 'app-shelf.js', { S, $: () => u, size: (n) => (n / 1024 ** 3).toFixed(1) + 'GB', paint: (e, h) => { e.html = h; } });
    const at = (gb, known = true) => { S.indexKnown = known; S.index.files = [{ size: gb * 1024 ** 3 }]; m.renderUsage(); return u.hidden ? '' : u.html.replace(/<[^>]*>/g, ''); };
    assert.equal(at(8), '');
    assert.equal(at(8.2), '8.2GB / 9GB · 거의 참');
    assert.equal(at(9), '9.0GB / 9GB · 가득 참');
    assert.equal(at(9, false), '');
    assert.equal(at(1), '');
  });
}
