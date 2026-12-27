// 설정 › 비밀번호 잠금: turning lock mode on from off asks the server (/api/lock). When the server does not answer or refuses,
// the setting must not stay as if it had been saved: put back as it was, the radio put back, and the owner told.
// The shipped settings sheet (app-settings.js, each room) is opened as it is, the server played by the test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPart, fakeBox } from './lib-module-harness.mjs';

const LOCK_OPTS = [['0', '바로'], ['1', '1분'], ['5', '5분'], ['30', '30분'], ['off', '묻지 않음']];
for (const dir of ['site/shelf', '../1502', '../0608']) {
  async function setup({ fail = null, net = true } = {}) {
    const toasts = [], locks = [];
    const { box, $, get } = fakeBox();
    const S = { index: { files: [] }, cached: new Set(), prefs: { lockAfter: 'off' } };
    const env = {
      $, esc: (s) => String(s), S, liveFiles: () => [],
      store: { filesSize: async () => 0, estimate: async () => null, put: async () => {} },
      api: { devices: async () => [], lockOn: async () => { locks.push(1); if (fail) throw fail; return { ok: true, lock: true }; } },
      sheet: () => box, size: () => '', ago: () => '', keepMode: () => 'opened', uiGet: () => ({}), MARKS: [], ownName: () => '',
      errList: () => [], LOCK_OPTS, lockAfter: () => S.prefs.lockAfter, SIZE_OPTS: [], textSize: () => 'm', sizeText: () => {},
      laws: {}, pfind: {}, currentLawRows: () => [], resetSection: () => {},
      toast: (m) => toasts.push(m), offline: (e) => !!e && e.code === 'offline',
      unreached: (then) => (net ? '책장 서버에 닿지 않습니다 · 잠시 뒤 다시 해 주세요' : '인터넷에 연결되면 ' + then),
    };
    const { settings } = await loadPart(new URL(dir, import.meta.url), 'app-settings.js', env);
    await settings();
    const pick = (v) => get('.lk').onchange({ target: { name: 'lockafter', value: v } });
    const radio = (v) => get(`[name="lockafter"][value="${v}"]`);
    const settle = () => new Promise((r) => setTimeout(r, 5));
    return { pick, settle, toasts, locks, S, radio };
  }
  test(`${dir}: turning lock on from off asks the server and says so`, async () => {
    const s = await setup();
    s.pick('5');
    await s.settle();
    assert.equal(s.locks.length, 1);
    assert.equal(s.S.prefs.lockAfter, '5');
    assert.deepEqual(s.toasts, ['이 기기에서 잠금을 켰습니다']);
  });
  test(`${dir}: the server cannot be reached: the setting is put back and the owner is told`, async () => {
    const s = await setup({ fail: Object.assign(new Error('offline'), { code: 'offline' }), net: false });
    s.pick('5');
    await s.settle();
    assert.equal(s.S.prefs.lockAfter, 'off', 'the setting is put back (not left as if saved)');
    assert.equal(s.radio('off').checked, true, 'the radio shows off again');
    assert.deepEqual(s.toasts, ['인터넷에 연결되면 잠금을 켤 수 있습니다']);
  });
  test(`${dir}: the server refuses: said plainly, the setting put back`, async () => {
    const s = await setup({ fail: Object.assign(new Error('500'), { code: 'server' }) });
    s.pick('5');
    await s.settle();
    assert.equal(s.S.prefs.lockAfter, 'off');
    assert.equal(s.radio('off').checked, true);
    assert.deepEqual(s.toasts, ['잠금 설정을 서버에 저장하지 못했습니다 · 다시 해 주세요']);
  });
}
