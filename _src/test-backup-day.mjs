// A backup file is named after the day it was made on this device, not the day in UTC.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { appText } from './lib-app-source.mjs';
import { loadPart } from './lib-module-harness.mjs';
process.env.TZ = 'Asia/Seoul';
for (const dir of ['site/shelf', '../1502', '../0608']) {
  const { localDay } = await import(new URL(dir + '/store.js', import.meta.url));
  const read = (n) => readFileSync(new URL(dir + '/' + n, import.meta.url), 'utf8');
  test(dir + ' the day in Korea between midnight and 9 a.m. is today, not yesterday', () => {
    assert.equal(localDay(new Date('2026-12-17T15:30:00Z')), '2026-12-18');   // 00:30 on the 18th in Korea
    assert.equal(localDay(new Date('2026-12-17T14:59:59Z')), '2026-12-17');
    assert.equal(localDay(new Date('2026-12-31T15:00:00Z')), '2027-01-01');
    assert.equal(localDay(new Date('2027-03-04T23:59:59+09:00')), '2027-03-04');
    assert.match(localDay(), /^\d{4}-\d\d-\d\d$/);
  });
  test(dir + ' the 근거함 and 연구 메모 backups are named with that day', () => {
    assert.match(read('evidence.js'), /a\.download='근거함-'\+store\.localDay\(\)\+'\.evault'/);
    assert.match(appText(new URL(dir + '/app.js', import.meta.url)), /ROOM\+'-연구메모-'\+store\.localDay\(\)/);
    for (const file of ['evidence.js', 'evidence-backup.js', 'app.js']) {
      // no saved file's name is built from the UTC day
      assert.doesNotMatch(read(file), /(?:download|base|name)\s*=[^;\n]*toISOString\(\)\.slice\(0, ?10\)/, file);
    }
  });
  test(dir + ' 참고문헌 내보내기 names its file with that day', async (t) => {
    mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-23T16:30:00Z') }); t.after(() => mock.timers.reset());   // 01:30 on the 24th in Korea
    const names = [], status = {}, dialog = { setAttribute() {}, showModal() {}, querySelector: () => status }, a = { click: () => names.push(a.download), remove() {} };
    const { refsDialog } = await loadPart(new URL(dir + '/', import.meta.url), 'labnext.js', { setTimeout: () => 0, URL: { createObjectURL: () => '', revokeObjectURL() {} },
      document: { querySelector: () => null, createElement: (n) => (n === 'a' ? a : dialog), body: { append() {} } } });
    await refsDialog({ room: 'r', store: { localDay, evidenceRows: async () => [{ issue: '', kind: '논문', cite: '홍가상, “가상의 논문”, 『가상법학』 제1권 제1호, 2020, 1면.' }] } });
    await dialog.onclick({ target: { closest: () => ({ dataset: { rx: 'ris' } }) } });
    assert.deepEqual(names, ['참고문헌-2026-12-24.ris']);
    await refsDialog({ room: 'r', store: { localDay, evidenceRows: async () => [{ issue: '', kind: '메모', cite: '출처 없는 메모' }] } });
    assert.doesNotMatch(dialog.innerHTML, /출처 없는 메모/); assert.match(dialog.innerHTML, /담은 자료가 없습니다/);
  });
}
