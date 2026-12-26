// Signing out wipes this device. Marks and shelf changes that have not reached the server must be sent first, and what
// still cannot go must be named before it is lost. The shipped signOutHere (app.js) and store.unsentOf run as they are.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

for (const dir of ['site/shelf', '../1502', '../0608']) {
  // (signOutHere lives in app.js itself and reads and sets app.js's own notebook state — notebookState, notebookTimer… —
  // which the module keeps to itself: it is run here from its shipped text, with that state played)
  const app = readFileSync(new URL(dir + '/app.js', import.meta.url), 'utf8');
  const { unsentOf, wipeLocal, localKeys } = await import(new URL(dir + '/store.js', import.meta.url));
  const code = app.slice(app.indexOf('let signingOut = false;'), app.indexOf('/* ================= start ================= */'));
  function setup({ marks = [], ops = [], answers = [true, true], online = true, places = 0, drafts = 0, memoSync = false, memoRounds = ['complete'], unreadable = false, hwp = [], uploads = [], inbox = [], queued = 0 } = {}) {
    const log = [], asked = [], toasts = [], gone = [];
    const state = { marks: marks.map((m) => [m.id, { ...m }]), ops: [...ops], places: new Set(Array.from({ length: places }, (_, i) => 'p' + i)) };
    const memo = { rounds: [...memoRounds] };
    const env = {
      confirmBox: async (title, text, ok) => { asked.push({ title, text, ok }); return answers[asked.length - 1]; },
      // (what the real ones do: send what waits when there is a connection)
      syncMarksAll: async () => { log.push('marks'); if (online) for (const row of state.marks) row[1].pending = false; },
      pushState: async () => { log.push('state'); if (online) state.places.clear(); },
      flushOps: async () => { log.push('ops'); if (online) state.ops.length = 0; }, queuesSent: async () => { if (online) queued = 0; return queued; },
      syncDraftsNow: async (now) => { assert.equal(now, true); log.push('drafts'); if (online) drafts = 0; }, draftsLeft: async () => { if (drafts === null) throw new Error('blocked'); return drafts; },
      stateDirty: state.places, S: { uploads: uploads.map((u) => (u.status ? u : { status: u })) }, fileById: (id) => (id === 'gone' ? undefined : { id }),
      store: { unsent: async () => { if (unreadable) throw new Error('blocked'); return unsentOf(state.marks, state.ops); }, wipeLocal: () => { log.push('web-storage'); },
        keys: async (s) => (s === 'kv' ? [...KV, ...hwp.map((id) => 'hwp:draft:' + id)] : []), wipe: async (stay) => { log.push(...KV.filter((k) => !stay.test(k)).map((k) => 'del:' + k)); } },
      api: { logout: async () => { log.push('logout'); } },
      location: { href: 'https://example.invalid/1/#x', reload: () => log.push('reload') }, window: { caches: { delete: async (name) => { gone.push(name); }, open: async () => ({ keys: async () => { if (!inbox) throw new Error('blocked'); return inbox.map((url) => ({ url })); } }) } },
      toast: (m) => toasts.push(m), hideToast: () => toasts.push('-'),
      setTimeout: (fn) => fn(), CONFIG: {}, ROOM: '1502', hasDrafts: () => !!drafts,
    };
    // the 연구 메모 sync (syncNotebook's outcome: 'complete' → 동기화 완료, 'retry' → another round, else not sent)
    const prelude = `const queueEvidence = { stop: () => log.push('evidence-off') }, draftsLater = { stop: () => log.push('drafts-off') }; let notebookTimer = 1, notebookState = ${memoSync ? '{ enabled: true }' : '{}'}, notebookBusy = false, notebookAgain = false; const shared = { notebookStatus: '' };
      const clearTimeout = (t) => log.push('notebook-off'); const keepWords = async () => { log.push('words'); };
      async function syncNotebook() { log.push('memos'); const r = memo.rounds.shift() || 'error';
        if (r === 'retry') notebookAgain = true; shared.notebookStatus = r === 'complete' ? '동기화 완료' : r === 'retry' ? '' : '동기화하지 못했습니다 · 2분 뒤 다시 합니다'; }`;
    const run = Function('log', 'memo', ...Object.keys(env), prelude + code + ';return signOutHere')(log, memo, ...Object.values(env));
    return { run, log, asked, toasts, gone, uploads: env.S };
  }
  // this device's keys in IndexedDB 'kv': a sign-out leaves the memos in both stores, words not stored yet (and where their sync stands), the rest goes
  const KV = ['prefs', 'index', 'memo-late:1502', 'reading-memos:["1502","a"]', 'notebook-sync:1502', 'evidence:v1:["1502","쟁점","판례","x"]', 'evidence-sync:1502', 'lockv', 'side-draft:v1:["1502","d"]', 'side-draft-sync:1502'];
  const WIPE = ['logout', 'notebook-off', 'evidence-off', 'drafts-off', 'del:prefs', 'del:index', 'del:lockv', 'del:side-draft:v1:["1502","d"]', 'del:side-draft-sync:1502', 'web-storage', 'reload'];

  test(dir + ' unsentOf counts papers with waiting marks and queued shelf changes', () => {
    assert.deepEqual(unsentOf([['a', { pending: true }], ['b', { pending: false }], ['c', null], ['d', { marks: [] }]], [{ op: 'updateFile' }, { op: 'updateFile' }]), { marks: 1, ops: 2 });
    assert.deepEqual(unsentOf(undefined, undefined), { marks: 0, ops: 0 });
  });
  test(dir + ' with a connection everything is sent, then wiped, with one question', async () => {
    const v = setup({ marks: [{ id: 'a', pending: true }], ops: [{ op: 'updateFile' }] });
    await v.run();
    assert.deepEqual(v.asked.map((x) => x.text), ['이 기기에 받아 둔 사본을 지웁니다. 올린 파일, 표시, 메모는 그대로입니다.']);
    assert.deepEqual(v.log, ['marks', 'state', 'ops', 'words', 'drafts', ...WIPE]);
    assert.deepEqual(v.gone, ['shelf-inbox:https://example.invalid/1/']);   // (files on their way, kept for the next start)
    assert.equal(v.toasts[0], '로그아웃 전에 서버에 올리지 않은 변경을 올리는 중입니다…');   // (said while it waits on the server)
  });
  test(dir + ' a second tap while the first sign-out is sending does nothing', async () => {
    const v = setup({ marks: [{ id: 'a', pending: true }] });
    const first = v.run(), second = v.run();
    await Promise.all([first, second]);
    // (the second tap's own question may be up already; once it is answered it finds the first one sending, and stops)
    assert.equal(v.log.filter((x) => x === 'marks').length, 1);
    assert.equal(v.log.filter((x) => x === 'logout').length, 1);
  });
  test(dir + ' reading places still waiting are named too; with memo sync on, a round is run to the end first', async () => {
    const v = setup({ places: 2, memoSync: true, memoRounds: ['retry', 'error'], answers: [true, false], online: false });
    await v.run();
    assert.deepEqual(v.log, ['marks', 'state', 'ops', 'words', 'notebook-off', 'memos', 'notebook-off', 'memos', 'drafts']);
    assert.match(v.asked[1].text, /^읽던 위치 2편: 서버에 올라가지 않아 이 기기에만 있습니다/);   // (연구 메모 are not named: they stay here)
    const ok = setup({ memoSync: true, memoRounds: ['complete'] });
    await ok.run();
    assert.equal(ok.asked.length, 1);
    assert.deepEqual(ok.log, ['marks', 'state', 'ops', 'words', 'notebook-off', 'memos', 'drafts', ...WIPE]);
  });
  test(dir + ' when what is left cannot be read, the sign-out asks instead of wiping on a guess', async () => {
    const v = setup({ unreadable: true, answers: [true, false] });
    await v.run();
    assert.equal(v.asked.length, 2);
    assert.match(v.asked[1].text, /확인하지 못했습니다/);
    assert.ok(!v.log.includes('logout'));
  });
  test(dir + ' files shared to the app that cannot be counted are not taken for none: the sign-out asks, and does not throw them away', async () => {
    const no = setup({ inbox: null, answers: [true, false] });
    await no.run();
    assert.match(no.asked[1].text, /확인하지 못했습니다/); assert.ok(!no.log.includes('logout'));
    const go = setup({ inbox: null });
    await go.run();
    assert.deepEqual([go.log.at(-1), go.gone], ['reload', []], 'they wait for the next sign-in');
    const told = setup({ inbox: ['in/a', 'in/b'] });
    await told.run();
    assert.match(told.asked[1].text, /^올리지 못한 파일 2개: .*지금 로그아웃하면 사라집니다/); assert.deepEqual(told.gone, ['shelf-inbox:https://example.invalid/1/'], 'named, and let go by the one who signs out');
  });
  test(dir + ' a 한글 document written in and not saved, a file on its way up and one that waits for 다시 are named before they go', async () => {
    const v = setup({ hwp: ['a', 'gone'], uploads: ['up', 'wait', 'index', 'done', 'error', { status: 'error', bad: true }], answers: [true, false] });   // (one whose file is off the shelf is nothing to go back for)
    await v.run();
    assert.equal(v.asked[1].text, '저장 전 한글 문서 1개, 올리는 중인 파일 2개, 올리지 못한 파일 1개: 서버에 올라가지 않아 이 기기에만 있습니다. 지금 로그아웃하면 사라집니다.');
    assert.ok(!v.log.includes('logout')); assert.equal(v.uploads.uploads.length, 6, 'stayed: they go on');
    const ok = setup({ hwp: ['a'], uploads: ['up'] });
    await ok.run();
    assert.equal(ok.log.at(-1), 'reload'); assert.deepEqual(ok.uploads.uploads, [], 'the browser does not ask once more, with the shelf signed out behind it');
    const held = setup({ uploads: [{ status: 'up', inbox: 'in/a' }], inbox: ['in/a', 'in/b'], answers: [true, false] });   // (b: it failed, and the panel was closed over it)
    await held.run(); assert.match(held.asked[1].text, /^올리는 중인 파일 1개, 올리지 못한 파일 1개:/);
    const both = setup({ hwp: ['a'], marks: [{ id: 'a', pending: true }], answers: [true, false], online: false });
    await both.run();
    assert.match(both.asked[1].text, /^논문 1편의 표시, 저장 전 한글 문서 1개: .* 인터넷에 연결한 뒤 다시 로그아웃해 주세요\.$/);
  });
  test(dir + ' drafts not on the server are named and may be kept; a count that cannot be read asks too', async () => {
    const v = setup({ drafts: 2, answers: [true, false], online: false });
    await v.run();
    assert.equal(v.asked[0].text, '이 기기에 받아 둔 사본과 원고 사본을 지웁니다. 올린 파일, 표시, 메모는 그대로입니다.');
    assert.match(v.asked[1].text, /^원고 2편: 서버에 올라가지 않아/);
    assert.ok(!v.log.includes('logout'));
    const ok = setup({ drafts: 2 });
    await ok.run();
    assert.equal(ok.asked.length, 1);
    const blind = setup({ drafts: null, answers: [true, false], online: false });
    await blind.run();
    assert.match(blind.asked[1].text, /확인하지 못했습니다/);
  });
  test(dir + ' bookmarks and choices not on the server are named too', async () => {
    const v = setup({ queued: 3, answers: [true, false], online: false }); await v.run();
    assert.match(v.asked[1].text, /^즐겨찾기와 설정 변경 3건: 서버에 올라가지 않아/); assert.ok(!v.log.includes('logout'));
    const ok = setup({ queued: 3 }); await ok.run(); assert.equal(ok.asked.length, 1); assert.equal(ok.log.at(-1), 'reload');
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
    assert.deepEqual(v.log, ['marks', 'state', 'ops', 'words', 'drafts']);          // nothing wiped, not signed out, memo sync left running
    const go = setup({ marks: [{ id: 'a', pending: true }], answers: [true, true], online: false });
    await go.run();
    assert.match(go.asked[1].text, /논문 1편의 표시/); assert.doesNotMatch(go.asked[1].text, /책장 변경/);
    assert.deepEqual(go.log.slice(5), WIPE);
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
