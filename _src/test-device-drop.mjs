// 설정 › 로그인된 기기 › 로그아웃시키기. When the server cannot be reached the other device stays signed in, so the
// owner must be told, and the device must stay in the list. The shipped settings sheet (app-settings.js, each room) is
// opened as it is, with its sheet and the server played by the test; the list's handler is then pressed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPart, fakeBox } from './lib-module-harness.mjs';

for (const dir of ['site/shelf', '../1502', '../0608']) {
  async function setup({ answer = true, fail = null, net = true } = {}) {
    const toasts = [], dropped = [], sheets = [], copied = [];
    let removed = false;
    const { box, $, get } = fakeBox();
    const env = {
      $, esc: (s) => String(s), S: { index: { files: [] }, cached: new Set(), prefs: {} }, liveFiles: () => [],
      store: { filesSize: async () => 0, estimate: async () => null },
      api: { devices: async () => [{ id: 'dev1', name: '다른 기기', seen: 1 }], dropDevice: async (id) => { dropped.push(id); if (fail) throw fail; }, newLink: async () => { if (fail) throw fail; return { link: 'https://0128.kr/r/?0305#d=abc' }; } },
      copyText: (t) => copied.push(t), sheet: (html) => { sheets.push(html); return box; }, size: () => '', ago: () => '', keepMode: () => 'opened', uiGet: () => ({}), MARKS: [], ownName: () => '',
      errList: () => [], LOCK_OPTS: [], lockAfter: () => '1', SIZE_OPTS: [], textSize: () => 'm', sizeText: () => {}, laws: {}, pfind: {}, currentLawRows: () => [],
      confirmBox: async () => answer, resetSection: () => {},
      toast: (m) => toasts.push(m),
      offline: (e) => !!e && e.code === 'offline',
      unreached: (then) => (net ? '책장 서버에 닿지 않습니다 · 잠시 뒤 다시 해 주세요' : '인터넷에 연결되면 ' + then),
    };
    const { settings } = await loadPart(new URL(dir, import.meta.url), 'app-settings.js', env);
    await settings();
    const list = get('.devs');
    assert.match(list.innerHTML, /data-drop="dev1"/);
    const li = { remove: () => { removed = true; } };
    const button = { dataset: { drop: 'dev1' }, closest: (s) => (s === '[data-drop]' ? button : s === 'li' ? li : null) };
    return { tap: () => list.onclick({ target: button }), toasts, dropped, sheets, copied, press: (q) => get(q).onclick(), removed: () => removed };
  }
  test(`${dir}: a device logged out is taken off the list`, async () => {
    const s = await setup();
    await s.tap();
    assert.deepEqual(s.dropped, ['dev1']);
    assert.equal(s.removed(), true);
    assert.deepEqual(s.toasts, ['로그아웃시켰습니다']);
  });
  test(`${dir}: offline, the owner is told and the device stays`, async () => {
    const s = await setup({ fail: Object.assign(new Error('offline'), { code: 'offline' }), net: false });
    await s.tap();   // (before: the rejection escaped and nothing was said)
    assert.equal(s.removed(), false);
    assert.deepEqual(s.toasts, ['인터넷에 연결되면 로그아웃시킬 수 있습니다']);
  });
  test(`${dir}: a server refusal is said too`, async () => {
    const s = await setup({ fail: Object.assign(new Error('500'), { code: 'server' }) });
    await s.tap();
    assert.equal(s.removed(), false);
    assert.deepEqual(s.toasts, ['그 기기를 로그아웃시키지 못했습니다. 다시 해 주세요.']);
  });
  test(`${dir}: 기기 추가 링크: the link as the server made it, copied by its button; none when the server cannot make one`, async () => {
    const s = await setup(); await s.press('.add-dev');
    assert.match(s.sheets.at(-1), /기기 추가 링크[^]*https:\/\/0128\.kr\/r\/\?0305#d=abc[^]*24시간 안에 한&nbsp;번만/);
    await s.press('.copy-link'); assert.deepEqual(s.copied, ['https://0128.kr/r/?0305#d=abc']);
    const no = await setup({ fail: Object.assign(new Error('offline'), { code: 'offline' }), net: false }); await no.press('.add-dev');
    assert.deepEqual([no.sheets.length, no.toasts], [1, ['인터넷에 연결되면 만들 수 있습니다']]);
  });
  test(`${dir}: cancelled, nothing is sent`, async () => {
    const s = await setup({ answer: false });
    await s.tap();
    assert.deepEqual(s.dropped, []);
    assert.deepEqual(s.toasts, []);
  });
}
