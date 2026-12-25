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
      const saved = [], said = [], box = (value = '') => ({ value, parentElement: {} }), form = { elements: { secret: box(), again: box() } }, main = {};
      const { backupSheet } = await loadPart(new URL(dir + '/', import.meta.url), 'app-memo-files.js', { ROOM: '1502', localDay, size: String, sheet: () => ({}), closeSheet() {}, toast: (t) => said.push(t), saveFile: (blob, name) => saved.push(name) > 0, sealedBackup: async () => new Blob(['x']),
        backupParts: async () => Array.from({ length: n }, () => new Blob(['{}'])), $: (q) => (q === 'form' ? form : q === '[type=submit]' ? main : {}) });
      await backupSheet(); form.elements.secret.value = form.elements.again.value = secret;
      if (n > 1) form.onclick({ target: { closest: () => ({ dataset: { part: '1' } }) } }); else await form.onsubmit({ preventDefault() {} });
      assert.deepEqual([saved, said], [[name], ['내려받았습니다']]);
    }
  });
  test(dir + ' 참고문헌 names its file with that day', async (t) => {
    mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-23T16:30:00Z') }); t.after(() => mock.timers.reset());   // 01:30 on the 24th in Korea
    const names = [], status = {}, shut = [], dialog = { setAttribute() {}, showModal() {}, close: () => shut.push(status.textContent), remove() {}, querySelector: () => status }; let saved = true; const saveFile = (blob, name) => { names.push(name); return saved; };
    const { refsDialog } = await loadPart(new URL(dir + '/', import.meta.url), 'labnext.js', { setTimeout: () => 0, document: { querySelector: () => null, createElement: () => dialog, body: { append() {} } } });
    await refsDialog({ room: 'r', store: { localDay }, saveFile }, [{ issue: '', kind: '논문', cite: '홍가상, “가상의 논문”, 『가상법학』 제1권 제1호, 2020, 1면.' }]);
    assert.doesNotMatch(dialog.innerHTML, /빠진/);
    const press = (rx) => { status.textContent = ''; return dialog.onclick({ target: { closest: () => ({ dataset: { rx } }) } }); };
    await press('ris'); assert.deepEqual([names, status.textContent, shut], [['참고문헌-2026-12-24.ris'], '내려받았습니다', []]);
    saved = false; for (const rx of ['ris', 'hwpx', 'docx']) await press(rx); assert.deepEqual([names.length, shut], [4, ['', '', '']], 'gone to a share sheet: nothing is claimed, and the window is out of the way of the word on it');
    await refsDialog({ room: 'r', store: { localDay } }, [{ issue: '', kind: '논문', cite: '홍가상, “가상의 논문”, 『가상법학』 제1권 제1호, 2020.' }]); const short = () => +(/권호나 면수가 빠진 논문이 (\d)편 있습니다<\/p>[^]*role="status"><\/div>/.exec(dialog.innerHTML)?.[1] || 0), told = async (...cites) => { await refsDialog({ room: 'r', store: { localDay } }, cites.map((cite) => ({ issue: '', kind: '논문', cite }))); return short(); };
    assert.equal(short(), 1);   // (apart from the line that says what came of a press)
    assert.deepEqual([await told('홍가상, “제목만 아는 논문”'), await told('홍가상, “가”, 가상법학, 2022', '홍가상, “나”, 『가상법학』 제1호, 2022'), await told('홍가상, “책의 한 장”, 가상 논문집, 2022, 10-30면')], [1, 2, 0]);
    await refsDialog({ room: 'r', store: { localDay } }, []); assert.match(dialog.innerHTML, /출처가 있는 메모가 없습니다/);
  });
}
