// Signing out wipes this device. Marks and shelf changes that have not reached the server must be sent first, and what
// still cannot go must be named before it is lost. The shipped signOutHere (app.js) and store.unsentOf run as they are.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

for (const dir of ['site/shelf', '../1502', '../0608']) {
  const app = readFileSync(new URL(dir + '/app.js', import.meta.url), 'utf8');
  const { unsentOf, wipeLocal, localKeys } = await import(new URL(dir + '/store.js', import.meta.url));
  const code = app.slice(app.indexOf('async function signOutHere()'), app.indexOf('/* ================= start ================= */'));
  function setup({ marks = [], ops = [], answers = [true, true], online = true } = {}) {
    const log = [], asked = [];
    const state = { marks: marks.map((m) => [m.id, { ...m }]), ops: [...ops] };
    const env = {
      confirmBox: async (title, text, ok) => { asked.push({ title, text, ok }); return answers[asked.length - 1]; },
      // (what the real ones do: send what waits when there is a connection)
      syncMarksAll: async () => { log.push('marks'); if (online) for (const row of state.marks) row[1].pending = false; },
      pushState: async () => { log.push('state'); },
      flushOps: async () => { log.push('ops'); if (online) state.ops.length = 0; },
      store: { unsent: async () => unsentOf(state.marks, state.ops), clear: async (s) => { log.push('clear:' + s); }, wipeLocal: () => { log.push('web-storage'); } },
      api: { logout: async () => { log.push('logout'); } },
      location: { reload: () => log.push('reload') },
      clearTimeout: () => log.push('notebook-off'),
    };
    const run = Function(...Object.keys(env), 'let notebookTimer = 1, notebookState = {};' + code + ';return signOutHere')(...Object.values(env));
    return { run, log, asked };
  }
  const WIPE = ['logout', 'clear:files', 'clear:thumbs', 'clear:texts', 'clear:marks', 'clear:kv', 'web-storage', 'reload'];

  test(dir + ' unsentOf counts papers with waiting marks and queued shelf changes', () => {
    assert.deepEqual(unsentOf([['a', { pending: true }], ['b', { pending: false }], ['c', null], ['d', { marks: [] }]], [{ op: 'updateFile' }, { op: 'updateFile' }]), { marks: 1, ops: 2 });
    assert.deepEqual(unsentOf(undefined, undefined), { marks: 0, ops: 0 });
  });
  test(dir + ' with a connection everything is sent, then wiped, with one question', async () => {
    const v = setup({ marks: [{ id: 'a', pending: true }], ops: [{ op: 'updateFile' }] });
    await v.run();
    assert.equal(v.asked.length, 1);
    assert.deepEqual(v.log, ['marks', 'state', 'ops', 'notebook-off', ...WIPE]);
  });
  test(dir + ' declining the first question changes nothing', async () => {
    const v = setup({ answers: [false] });
    await v.run();
    assert.deepEqual(v.log, []);
  });
  test(dir + ' without a connection, unsent marks and changes are named and the sign-out can be put off', async () => {
    const v = setup({ marks: [{ id: 'a', pending: true }, { id: 'b', pending: true }, { id: 'c', pending: false }], ops: [{ op: 'updateFile' }], answers: [true, false], online: false });
    await v.run();
    assert.equal(v.asked.length, 2);
    assert.match(v.asked[1].text, /논문 2편의 표시/); assert.match(v.asked[1].text, /책장 변경 1건/);
    assert.equal(v.asked[1].ok, '그래도 로그아웃');
    assert.deepEqual(v.log, ['marks', 'state', 'ops']);          // nothing wiped, not signed out, memo sync left running
    const go = setup({ marks: [{ id: 'a', pending: true }], answers: [true, true], online: false });
    await go.run();
    assert.match(go.asked[1].text, /논문 1편의 표시/); assert.doesNotMatch(go.asked[1].text, /책장 변경/);
    assert.deepEqual(go.log.slice(3), ['notebook-off', ...WIPE]);
  });
  test(dir + ' signing out also forgets the app\'s localStorage and sessionStorage keys, and only those', () => {
    const fake = (o) => ({ get length() { return Object.keys(o).length; }, key: (i) => Object.keys(o)[i] ?? null, removeItem: (k) => { delete o[k]; } });
    const local = { 'shelf.src': 'cases', 'shelf:col2:abc': '{}', 'shelf:write:draft': 'x', 'shelf:api': 'http://dev', 'r0608:shelf.src': 'law', other: '1', shelfish: '1' };
    const session = { 'shelf:down': '{}', keep: '1' };
    assert.deepEqual(localKeys(fake(local)).sort(), ['shelf.src', 'shelf:col2:abc', 'shelf:write:draft']);
    assert.equal(wipeLocal([() => fake(local), () => fake(session), () => { throw new Error('blocked'); }, () => null]), 4);
    assert.deepEqual(Object.keys(local).sort(), ['other', 'r0608:shelf.src', 'shelf:api', 'shelfish']);
    assert.deepEqual(Object.keys(session), ['keep']);
  });
}
