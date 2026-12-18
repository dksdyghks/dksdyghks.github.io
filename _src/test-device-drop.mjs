// 설정 › 로그인된 기기 › 로그아웃시키기. When the server cannot be reached the other device stays signed in, so the
// owner must be told, and the device must stay in the list. The shipped handler (app.js, each room) runs as it is.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { appText } from './lib-app-source.mjs';

for (const dir of ['site/shelf', '../1502', '../0608']) {
  const app = appText(new URL(dir + '/app.js', import.meta.url));
  const head = "$('.devs', box).onclick = async (e) => {";
  const from = app.indexOf(head);
  const to = app.indexOf('\n    };', from);
  assert.ok(from > 0 && to > from, dir + ': device list handler found');
  const body = app.slice(from + head.length, to);
  function setup({ answer = true, fail = null, net = true } = {}) {
    const toasts = [], dropped = [];
    let removed = false;
    const li = { remove: () => { removed = true; } };
    const button = { dataset: { drop: 'dev1' }, closest: (s) => (s === '[data-drop]' ? button : s === 'li' ? li : null) };
    const env = {
      confirmBox: async () => answer,
      api: { dropDevice: async (id) => { dropped.push(id); if (fail) throw fail; } },
      toast: (m) => toasts.push(m),
      offline: (e) => !!e && e.code === 'offline',
      unreached: (then) => (net ? '책장 서버에 닿지 않습니다 · 잠시 뒤 다시 해 주세요' : '인터넷에 연결되면 ' + then),
    };
    const AsyncFunction = (async () => {}).constructor;
    const run = new AsyncFunction(...Object.keys(env), 'e', body);
    return { tap: () => run(...Object.values(env), { target: button }), toasts, dropped, removed: () => removed };
  }
  test(`${dir}: a device logged out is taken off the list`, async () => {
    const s = setup();
    await s.tap();
    assert.deepEqual(s.dropped, ['dev1']);
    assert.equal(s.removed(), true);
    assert.deepEqual(s.toasts, ['로그아웃시켰습니다']);
  });
  test(`${dir}: offline, the owner is told and the device stays`, async () => {
    const s = setup({ fail: Object.assign(new Error('offline'), { code: 'offline' }), net: false });
    await s.tap();   // (before: the rejection escaped and nothing was said)
    assert.equal(s.removed(), false);
    assert.deepEqual(s.toasts, ['인터넷에 연결되면 로그아웃시킬 수 있습니다']);
  });
  test(`${dir}: a server refusal is said too`, async () => {
    const s = setup({ fail: Object.assign(new Error('500'), { code: 'server' }) });
    await s.tap();
    assert.equal(s.removed(), false);
    assert.deepEqual(s.toasts, ['그 기기를 로그아웃시키지 못했습니다. 다시 해 주세요.']);
  });
  test(`${dir}: cancelled, nothing is sent`, async () => {
    const s = setup({ answer: false });
    await s.tap();
    assert.deepEqual(s.dropped, []);
    assert.deepEqual(s.toasts, []);
  });
}
