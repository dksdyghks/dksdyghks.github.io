// A backup file is named after the day it was made on this device, not the day in UTC.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { loadPart } from './lib-module-harness.mjs';
process.env.TZ = 'Asia/Seoul';
for (const dir of ['site/shelf', '../1502', '../0608']) {
  const { localDay } = await import(new URL(dir + '/store.js', import.meta.url));
  test(dir + ' the day in Korea between midnight and 9 a.m. is today, not yesterday', () => {
    assert.equal(localDay(new Date('2026-12-17T15:30:00Z')), '2026-12-18');   // 00:30 on the 18th in Korea
    assert.equal(localDay(new Date('2026-12-17T14:59:59Z')), '2026-12-17');
    assert.equal(localDay(new Date('2026-12-31T15:00:00Z')), '2027-01-01');
    assert.equal(localDay(new Date('2027-03-04T23:59:59+09:00')), '2027-03-04');
    assert.match(localDay(), /^\d{4}-\d\d-\d\d$/);
  });
  test(dir + ' the 메모 backup is named with that day, one file or many, sealed or not', async (t) => {
    mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-23T16:30:00Z') }); t.after(() => mock.timers.reset());
    for (const [n, secret, name] of [[1, '', '메모-1502-2026-12-24.json'], [1, 'fixture-only', '메모-1502-2026-12-24.evault'], [2, '', '메모-1502-2026-12-24-2of2.json']]) {
      const saved = [], box = (value = '') => ({ value, parentElement: {} }), form = { elements: { secret: box(), again: box() } }, main = {};
      const { backupSheet } = await loadPart(new URL(dir + '/', import.meta.url), 'app-memo-files.js', { ROOM: '1502', localDay, size: String, sheet: () => ({}), closeSheet() {}, saveFile: (f) => saved.push(f.name), sealedBackup: async () => new Blob(['x']),
        backupParts: async () => Array.from({ length: n }, () => new Blob(['{}'])), $: (q) => (q === 'form' ? form : q === '[type=submit]' ? main : {}) });
      await backupSheet(); form.elements.secret.value = form.elements.again.value = secret;
      if (n > 1) form.onclick({ target: { closest: () => ({ dataset: { part: '1' } }) } }); else await form.onsubmit({ preventDefault() {} });
      assert.deepEqual(saved, [name]);
    }
  });
  test(dir + ' 참고문헌 내보내기 names its file with that day', async (t) => {
    mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-23T16:30:00Z') }); t.after(() => mock.timers.reset());   // 01:30 on the 24th in Korea
    const names = [], status = {}, dialog = { setAttribute() {}, showModal() {}, querySelector: () => status }, a = { click: () => names.push(a.download), remove() {} };
    const { refsDialog } = await loadPart(new URL(dir + '/', import.meta.url), 'labnext.js', { setTimeout: () => 0, URL: { createObjectURL: () => '', revokeObjectURL() {} },
      document: { querySelector: () => null, createElement: (n) => (n === 'a' ? a : dialog), body: { append() {} } } });
    await refsDialog({ room: 'r', store: { localDay } }, [{ issue: '', kind: '논문', cite: '홍가상, “가상의 논문”, 『가상법학』 제1권 제1호, 2020, 1면.' }]);
    await dialog.onclick({ target: { closest: () => ({ dataset: { rx: 'ris' } }) } });
    assert.deepEqual(names, ['참고문헌-2026-12-24.ris']);
    await refsDialog({ room: 'r', store: { localDay } }, []); assert.match(dialog.innerHTML, /출처가 있는 메모가 없습니다/);
  });
}
