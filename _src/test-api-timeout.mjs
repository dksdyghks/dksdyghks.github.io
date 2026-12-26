// api.call: every request to the 책장 server is bounded in time. The shipped api.js runs as is (its storage is a test double);
// fetch is played by the test with fake time. No network.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { loadModule, loadPart, shippedLoad } from './lib-module-harness.mjs';

for (const dir of ['site/shelf', '../1502', '../0608']) {
  async function setup() {
    const kv = new Map([['token', 'T']]);
    const store = { get: async (_, k) => kv.get(k), put: async (_, k, v) => { kv.set(k, v); }, del: async (_, k) => { kv.delete(k); } };
    const timers = new Map(); let now = 0, seq = 0;
    const real = { setTimeout: globalThis.setTimeout, clearTimeout: globalThis.clearTimeout, fetch: globalThis.fetch, navigator: Object.getOwnPropertyDescriptor(globalThis, 'navigator') };
    globalThis.setTimeout = (fn, ms) => { timers.set(++seq, { fn, at: now + (ms || 0) }); return seq; };
    globalThis.clearTimeout = (id) => { timers.delete(id); };
    Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true });
    globalThis.SHELF_CONFIG = { api: 'https://server.invalid' };
    const calls = [];
    // each request is answered by the test: answer(i).head(status, body) sends headers; the body is then sent or left hanging
    globalThis.fetch = (url, init = {}) => new Promise((resolve, reject) => {
      const c = { url: String(url), init, aborted: false };
      const fail = () => { c.aborted = true; const e = new Error('aborted'); e.name = 'AbortError'; reject(e); c.bodyFail?.(e); };
      if (init.signal) { if (init.signal.aborted) return fail(); init.signal.addEventListener('abort', fail); }
      c.head = (status = 200, body = '{}', { hangBody = false, type = 'application/json', stream = null } = {}) => {
        const gone = () => { const e = new Error('aborted'); e.name = 'AbortError'; return e; };
        const read = () => hangBody ? new Promise((_, rej) => { if (c.aborted) rej(gone()); else c.bodyFail = rej; }) : Promise.resolve(body);
        resolve({ ok: status >= 200 && status < 300, status, headers: { get: (k) => (k === 'content-type' ? type : null) }, body: stream ? { getReader: () => stream.reader } : {},
          json: async () => JSON.parse(await read()), text: () => read(), blob: async () => ({ size: (await read()).length }) });
      };
      calls.push(c);
    });
    const api = await loadModule(new URL(dir + '/api.js', import.meta.url), { store });
    await api.loadToken();
    const advance = async (ms) => {
      const until = now + ms;
      for (;;) {
        const next = [...timers].sort((a, b) => a[1].at - b[1].at)[0];
        if (!next || next[1].at > until) break;
        timers.delete(next[0]); now = next[1].at; next[1].fn();
        await new Promise((r) => real.setTimeout(r, 0));
      }
      now = until; await new Promise((r) => real.setTimeout(r, 0));
    };
    const restore = () => { globalThis.setTimeout = real.setTimeout; globalThis.clearTimeout = real.clearTimeout; globalThis.fetch = real.fetch;
      if (real.navigator) Object.defineProperty(globalThis, 'navigator', real.navigator); delete globalThis.SHELF_CONFIG; };
    const state = (p) => { const s = { done: false }; p.then((v) => { s.done = true; s.value = v; }, (e) => { s.done = true; s.error = e; }); return s; };
    return { api, calls, advance, restore, state, timers, kv };
  }

  test(dir + ' a silent server ends a call with a timeout that reads as "no answer yet", not as a sign-out or a dead server', async () => {
    const v = await setup();
    try {
      let reach = null; v.api.setReachHandler((ok) => { reach = ok; });
      let out = 0; v.api.setSignedOutHandler(() => { out++; });
      const s = v.state(v.api.diagnose());
      await v.advance(v.api.TIMEOUT.LONG - 1); assert.equal(s.done, false);
      await v.advance(1); assert.ok(s.done);
      assert.equal(s.error.code, 'timeout'); assert.equal(s.error.status, 0); assert.equal(s.error.ms, v.api.TIMEOUT.LONG);
      assert.ok(v.api.isOffline(s.error) && v.api.isTimeout(s.error));
      assert.ok(v.calls[0].aborted);                      // the request itself is given up, not left open
      assert.equal(reach, null); assert.equal(v.api.serverDown(), false);
      assert.equal(out, 0); assert.ok(v.api.hasToken());
      assert.equal(v.api.isTimeout(new v.api.ApiError('offline', 0)), false);
    } finally { v.restore(); }
  });

  test(dir + ' the calls a person or the sync loop waits on are bounded sooner, and sign-out never waits on the server', async () => {
    const v = await setup();
    try {
      for (const ask of [() => v.api.sync({ lib: '' }), () => v.api.me(), () => v.api.unlock('000000'), () => v.api.roomStatus(), () => v.api.login('000000', 'd')]) {
        const s = v.state(ask());
        // (a body going up adds its time at a slow line's pace: a few ms for a PIN)
        const sent = v.calls.at(-1).init.body, bound = v.api.TIMEOUT.QUICK + (sent ? Math.ceil(sent.length * 3 / v.api.SLOW_UP) : 0);
        assert.ok(bound < v.api.TIMEOUT.QUICK + 100);
        await v.advance(bound - 1); assert.equal(s.done, false);
        await v.advance(1); assert.equal(s.error?.code, 'timeout');
      }
      const s = v.state(v.api.logout());
      await v.advance(8000); assert.ok(s.done); assert.equal(s.error, undefined);
      assert.equal(v.api.hasToken(), false);   // signed out on this device all the same (what is kept of it: test-reset.mjs)
    } finally { v.restore(); }
  });

  test(dir + ' a sign-out that must be sure (이 기기 초기화): done at the server and its answer lost, it counts as done; refused, the device stays signed in', async () => {
    for (const [says, me, held] of [[null, 401, false], [401, null, false], [500, 200, true], [null, null, true]]) {   // (null: no answer)
      const v = await setup();
      try {
        const s = v.state(v.api.logout(true));
        for (const status of [says, me]) { if (status) v.calls.at(-1).head(status, '{}'); await v.advance(status ? 0 : 8000); await v.advance(0); }
        assert.ok(s.done, `${says} ${me}`);
        assert.deepEqual([!!s.error, v.api.hasToken(), v.kv.has('token')], [held, held, held], `${says} ${me}`);
      } finally { v.restore(); }
    }
  });

  test(dir + ' an answer in time clears the bound; a body read here is bounded, a body handed to the caller is not', async () => {
    const v = await setup();
    try {
      // answered in time: no timer left behind
      let s = v.state(v.api.diagnose()); await v.advance(100); v.calls.at(-1).head(200, '{"files":[]}'); await v.advance(0);
      assert.deepEqual(s.value, { files: [] }); assert.equal(v.timers.size, 0);
      // headers in time, JSON body never finishes: still a timeout
      s = v.state(v.api.diagnose()); await v.advance(100); v.calls.at(-1).head(200, '', { hangBody: true });
      await v.advance(v.api.TIMEOUT.LONG); assert.equal(s.error?.code, 'timeout');
      // raw 'text' (KCI) is read here too
      s = v.state(v.api.kciOai({ a: 1 })); await v.advance(100); v.calls.at(-1).head(200, '<x/>'); await v.advance(0); assert.equal(s.value, '<x/>');
      // a file coming down: the body is the caller's, however long it takes
      const got = v.state(v.api.fileStream('abc')); await v.advance(50); v.calls.at(-1).head(200, '', { hangBody: true }); await v.advance(0);
      assert.ok(got.done && !got.error); assert.equal(v.timers.size, 0);
      const body = v.state(got.value.text()); await v.advance(10 * 60e3);
      assert.equal(body.done, false); assert.equal(v.calls.at(-1).aborted, false);
      // … but its headers are bounded
      s = v.state(v.api.fileStream('abc')); await v.advance(v.api.TIMEOUT.LONG); assert.equal(s.error?.code, 'timeout');
      // a server's own refusal is still the server's word
      s = v.state(v.api.diagnose()); await v.advance(1); v.calls.at(-1).head(500, '{"error":"boom"}'); await v.advance(0);
      assert.equal(s.error.code, 'boom'); assert.equal(s.error.status, 500); assert.equal(v.api.isOffline(s.error), false);
    } finally { v.restore(); }
  });

  test(dir + ' the caller\'s own stop stays an AbortError, also while a file is being read; a per-call bound of 0 means none', async () => {
    const v = await setup();
    try {
      const ctl = new AbortController();
      let s = v.state(v.api.unlock('000000', true, ctl.signal)); await v.advance(5); ctl.abort(); await v.advance(0);
      assert.equal(s.error.name, 'AbortError'); assert.notEqual(s.error.code, 'timeout'); assert.equal(v.timers.size, 0);
      const c2 = new AbortController();
      const got = v.state(v.api.fileStream('abc', c2.signal)); await v.advance(5); v.calls.at(-1).head(200, '', { hangBody: true }); await v.advance(0);
      const body = v.state(got.value.text()); await v.advance(90e3); c2.abort(); await v.advance(0);
      assert.equal(body.error.name, 'AbortError');
      // already stopped before the call: nothing waits
      const c3 = new AbortController(); c3.abort();
      s = v.state(v.api.unlock('000000', true, c3.signal)); await v.advance(0); assert.equal(s.error.name, 'AbortError');
      // the slow open-access lookup has its own longer bound
      s = v.state(v.api.paperPdf({ doi: '10.1/x' })); await v.advance(v.api.TIMEOUT.LONG + 1); assert.equal(s.done, false);
      await v.advance(150000); assert.equal(s.error?.code, 'timeout');
    } finally { v.restore(); }
  });

  test(dir + ' a slow line is not cut off: a long answer keeps the call while pieces keep coming, a big upload gets time to go up', async () => {
    const v = await setup();
    try {
      // an answer whose body comes as a stream, a piece whenever the test sends one
      const streamed = (c) => {
        const pieces = [], waiting = [];
        let ended = false;
        const reader = { read: () => new Promise((ok, no) => {
          if (c.aborted) { const e = new Error('aborted'); e.name = 'AbortError'; return no(e); }
          if (pieces.length) return ok({ done: false, value: pieces.shift() });
          if (ended) return ok({ done: true });
          waiting.push({ ok, no }); c.bodyFail = (e) => { for (const w of waiting.splice(0)) w.no(e); };
        }) };
        const send = (text) => { const value = new TextEncoder().encode(text); const w = waiting.shift(); if (w) w.ok({ done: false, value }); else pieces.push(value); };
        const end = () => { ended = true; const w = waiting.shift(); if (w) w.ok({ done: true }); };
        return { reader, send, end };
      };
      // the sync loop's call (bounded at QUICK): a library in pieces that takes four times QUICK in all
      let s = v.state(v.api.sync({ lib: '' }));
      await v.advance(10);
      let c = v.calls.at(-1), st = streamed(c);
      c.head(200, '', { stream: st }); await v.advance(0);
      for (const piece of ['{"lib":{"files":[', '{"id":"a"},', '{"id":"b"},', '{"id":"c"}', ']}}']) {
        await v.advance(v.api.TIMEOUT.QUICK - 1000); assert.equal(s.done, false, 'cut off while pieces keep coming');
        st.send(piece); await v.advance(0);
      }
      st.end(); await v.advance(0);
      assert.deepEqual(s.value, { lib: { files: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] } });
      assert.equal(v.timers.size, 0);
      // … and one that stops coming still ends, QUICK after its last piece
      s = v.state(v.api.sync({ lib: '' })); await v.advance(10);
      c = v.calls.at(-1); st = streamed(c); c.head(200, '', { stream: st }); await v.advance(0);
      st.send('{"lib":'); await v.advance(0); await v.advance(v.api.TIMEOUT.QUICK - 1); assert.equal(s.done, false);
      await v.advance(1); assert.equal(s.error?.code, 'timeout'); assert.ok(c.aborted);
      // a big JSON upload (marks with many pen strokes): the wait for the answer includes the time to send it at SLOW_UP
      const marks = [{ id: 'm', pen: 'x'.repeat(400000) }];
      const extra = Math.ceil(JSON.stringify({ marks }).length * 3 / v.api.SLOW_UP);
      assert.ok(extra > 100000);
      s = v.state(v.api.putMarks('p1', marks));
      await v.advance(v.api.TIMEOUT.LONG + extra - 1); assert.equal(s.done, false, 'a big upload on a slow line is not cut off');
      v.calls.at(-1).head(200, '{"tag":"t"}'); await v.advance(0); assert.deepEqual(s.value, { tag: 't' });
      s = v.state(v.api.putMarks('p1', marks));
      await v.advance(v.api.TIMEOUT.LONG + extra); assert.equal(s.error?.code, 'timeout');
      // a small one keeps the plain bound
      s = v.state(v.api.putMarks('p1', [])); await v.advance(v.api.TIMEOUT.LONG + 10); assert.equal(s.error?.code, 'timeout');
    } finally { v.restore(); }
  });

  test(dir + ' more changes at once than the server takes in one go: all of them reach it, in their order, and each has its answer', async () => {
    const v = await setup(), real = globalThis.fetch;
    try {
      const took = []; let rev = 0;
      globalThis.fetch = async (url, init) => { const got = JSON.parse(init.body).ops.slice(0, 500); took.push(...got.map((o) => o.id)); const body = { index: { rev: ++rev }, results: got.map((o) => ({ ok: o.id !== 'p1200' })) };   // (as worker.js applyOps)
        return { ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => body, text: async () => JSON.stringify(body) }; };
      const list = Array.from({ length: 1201 }, (_, i) => ({ op: 'trashFile', id: 'p' + i })), r = await v.api.ops(list);
      assert.deepEqual(took, list.map((o) => o.id)); assert.equal(r.results.length, 1201); assert.equal(r.results.findIndex((x) => !x.ok), 1200); assert.equal(r.index.rev, rev);
      took.length = 0; assert.equal((await v.api.ops(list.slice(0, 500))).results.length, 500); assert.equal(rev, 4, 'no request more than it needs');
    } finally { globalThis.fetch = real; v.restore(); }
  });
  test(dir + ' papers put in at once: what is said while a word is on its way goes in the next, a second after its answer, and each is given its own', async () => {
    const v = await setup();
    try {
      const say = (...ids) => v.state(v.api.opsTogether(ids.map((id) => ({ op: 'updateFile', id, set: {} })))), went = (c) => JSON.parse(c.init.body).ops.map((o) => o.id);
      const answer = async (i) => { v.calls[i].head(200, JSON.stringify({ index: { rev: i }, results: went(v.calls[i]).map((id) => ({ ok: id !== 'x', id })) })); await v.advance(0); };
      const a = say('a'), b = say('b', 'x'), c = say('c'); await v.advance(0);
      assert.deepEqual(v.calls.map(went), [['a']]); await v.advance(3000); assert.equal(v.calls.length, 1, 'one at a time, however long it takes');
      await answer(0); assert.equal(a.value.index.rev, 0); await v.advance(999); assert.equal(v.calls.length, 1); await v.advance(1);
      assert.deepEqual(went(v.calls[1]), ['b', 'x', 'c']); await answer(1);
      assert.deepEqual([b.value.results.map((r) => [r.id, r.ok]), c.value.results.map((r) => r.id)], [[['b', true], ['x', false]], ['c']]);
      // the server's own trouble: said once more; any other refusal, or a second one, is told to all it carried, and the next goes on
      await v.advance(1000); const d = say('d'); await v.advance(0); v.calls[2].head(500, '{}'); await v.advance(0); await v.advance(999); assert.deepEqual([v.calls.length, d.done], [3, false]);
      await v.advance(1); await answer(3); assert.equal(d.value.results[0].id, 'd');
      await v.advance(1000); const e = say('e'), f = say('f'); await v.advance(0); v.calls[4].head(423, '{}'); await v.advance(0); await v.advance(1000); assert.equal(e.error.code, 'app_locked');
      v.calls[5].head(500, '{}'); await v.advance(0); await v.advance(1000); v.calls[6].head(500, '{}'); await v.advance(0); assert.deepEqual([went(v.calls[6]), f.error.status, v.calls.length], [['f'], 500, 7]);
      // a word by hand never waits for them
      const g = say('g'); say('h'); v.state(v.api.ops([{ op: 'trashFile', id: 'z' }])); await v.advance(0); assert.deepEqual(went(v.calls.at(-1)), ['z']); assert.equal(g.done, false);
    } finally { v.restore(); }
  });
  test(dir + ' no connection at all is still "offline" and marks the server unreached; a refused token still signs out once', async () => {
    const v = await setup();
    try {
      let reach = null, out = 0; v.api.setReachHandler((ok) => { reach = ok; }); v.api.setSignedOutHandler(() => { out++; });
      const real = globalThis.fetch; let lost = 1; globalThis.fetch = (...a) => (lost-- > 0 ? Promise.reject(new TypeError('Failed to fetch')) : real(...a));
      // (one question, or one PIN, lost on the way is asked again and nothing is said of the server; a change is not sent twice by itself)
      const on = async () => { await v.advance(0); await v.advance(500); };
      let s = v.state(v.api.diagnose()); await on(); v.calls.at(-1).head(200, '{"ok":1}'); await v.advance(0); assert.deepEqual([s.value, reach], [{ ok: 1 }, null]);
      lost = 1; s = v.state(v.api.login('123456', 'a')); await on(); v.calls.at(-1).head(401, '{"error":"pin"}'); await v.advance(0); assert.deepEqual([s.error.code, reach], ['pin', null]);
      const n = v.calls.length; lost = 1; s = v.state(v.api.lockOn()); await on(); assert.deepEqual([s.error.code, reach, v.calls.length], ['offline', false, n]);
      lost = 9; s = v.state(v.api.diagnose()); await on();
      assert.equal(s.error.code, 'offline'); assert.equal(v.api.isTimeout(s.error), false); assert.equal(reach, false); assert.equal(v.timers.size, 0);
      globalThis.fetch = real;
      s = v.state(v.api.diagnose()); await v.advance(1); v.calls.at(-1).head(401, '{}'); await v.advance(0);
      assert.equal(s.error.code, 'auth'); assert.equal(out, 1); assert.equal(reach, true);
    } finally { v.restore(); }
  });

  // the server and its line in real time (the waits cut short): each request is answered by the test, its body in pieces, an Error among them the line breaking
  async function line(answer) {
    const v = await setup(), asked = [], reply = (init, status, pieces, headers = {}) => ({ ok: status < 300, status, headers: { get: (k) => headers[k] ?? null }, json: async () => ({}), body: { getReader: () => ({ read: async () => { const value = pieces.shift(); if (value instanceof Error) throw value; if (value === 'silence') return new Promise((_, no) => init.signal.addEventListener('abort', () => no(Object.assign(new Error('aborted'), { name: 'AbortError' })))); return value ? { value } : { done: true }; } }) } });
    globalThis.fetch = async (url, init) => { asked.push([init.method, String(url).replace(/^.*\/api/, ''), init.headers.range]); const r = answer(asked.length, init); if (r instanceof Error) throw r; return reply(init, ...r); };
    return { ...v, asked, pump: async (s) => { for (let i = 0; i < 400 && !s.done; i++) await v.advance(1000); return s; } };
  }
  const bits = (...n) => new Uint8Array(n), cutOff = () => new TypeError('network error');
  test(dir + ' a file whose line breaks off on the way is taken up where it stopped, and handed on once; what never comes is given up', async () => {
    let v = await line((n) => (n === 1 ? [200, [bits(1, 2), cutOff()], { 'content-length': '5' }] : n === 2 ? cutOff() : [206, [bits(3), bits(4, 5)], { 'content-length': '3' }]));
    try {
      const got = [], s = await v.pump(v.state(v.api.download('/files/a', undefined, (p, total) => got.push([...p, total]))));
      assert.deepEqual([...new Uint8Array(await s.value.arrayBuffer())], [1, 2, 3, 4, 5]); assert.deepEqual(got, [[1, 2, 5], [3, 5], [4, 5, 5]]); assert.deepEqual(v.asked.map((q) => q[2]), [undefined, 'bytes=2-', 'bytes=2-']);
    } finally { v.restore(); }
    v = await line((n) => (n === 1 ? [200, [bits(1, 2), cutOff()], { 'content-length': '3' }] : n === 2 ? [503, []] : [206, [bits(3)], { 'content-length': '1' }]));
    try { const s = await v.pump(v.state(v.api.download('/files/a'))); assert.deepEqual([...new Uint8Array(await s.value.arrayBuffer())], [1, 2, 3], 'the server busy for a moment, half way'); } finally { v.restore(); }
    // (a place that gives no parts: from the start again; one that ends early without a word)
    v = await line((n) => (n === 1 ? [200, [bits(1, 2)], { 'content-length': '3' }] : [200, [bits(1, 2, 3)], { 'content-length': '3' }]));
    try { const s = await v.pump(v.state(v.api.getMeta('a', 'text'))); assert.deepEqual([...new Uint8Array(await s.value.arrayBuffer())], [1, 2, 3]); } finally { v.restore(); }
    v = await line((n) => (n === 1 ? [200, [bits(1)], { 'content-length': '3' }] : cutOff()));
    try { const s = await v.pump(v.state(v.api.download('/files/a'))); assert.ok(v.api.isOffline(s.error)); assert.equal(v.asked.length, 4); } finally { v.restore(); }
    // (left on the way, by its reader or by the background: asked for again, it goes on from what is here, and its new reader has it from the start)
    v = await line((n) => (n === 1 ? [200, [bits(1), bits(2), bits(3)], { 'content-length': '3' }] : [206, [bits(3)], { 'content-length': '1' }]));
    try {
      await v.pump(v.state(v.api.download('/files/a', null, (p, total, n) => n < 2))); const got = [], s = await v.pump(v.state(v.api.download('/files/a', null, (p, total, n) => { got.push([...p, n]); })));
      assert.deepEqual([[...new Uint8Array(await s.value.arrayBuffer())], got, v.asked.map((q) => q[2])], [[1, 2, 3], [[1, 1], [2, 2], [3, 3]], [undefined, 'bytes=2-']]);
      await v.pump(v.state(v.api.download('/files/a'))); assert.equal(v.asked.at(-1)[2], undefined, 'whole: nothing of it is held');
    } finally { v.restore(); }
    // (no longer wanted: where the one it is told to says no, it ends there and is not taken up again)
    v = await line((n) => (n === 1 ? [200, [bits(1), bits(2), bits(3)], { 'content-length': '3' }] : cutOff()));
    try { const got = [], s = await v.pump(v.state(v.api.download('/files/a', new AbortController().signal, (p) => { got.push(...p); return got.length < 2; }))); assert.deepEqual([s.error.code, got, v.asked.length], ['left', [1, 2], 1]); } finally { v.restore(); }
  });
  test(dir + ' a paper asked for as the line goes, or the server is busy, for a moment is asked for once more before it is said not to open', async () => {
    for (const first of [() => cutOff(), () => [503, []]]) {
      let v = await line((n) => (n === 1 ? first() : [200, [bits(1, 2)], { 'content-length': '2' }]));
      try { const s = await v.pump(v.state(v.api.download('/files/a'))); assert.deepEqual([[...new Uint8Array(await s.value.arrayBuffer())], v.asked.length], [[1, 2], 2]); } finally { v.restore(); }
      v = await line(first); try { const s = await v.pump(v.state(v.api.download('/files/a'))); assert.ok(s.error); assert.equal(v.asked.length, 2, 'once, and no more'); } finally { v.restore(); }
    }
    let v = await line(() => [404, []]); try { const s = await v.pump(v.state(v.api.download('/files/a'))); assert.deepEqual([s.error.status, v.asked.length], [404, 1]); } finally { v.restore(); }
    // (the paper being opened, the line lost for twenty seconds before any of it came: it opens once the line is back)
    v = await line((n) => [200, n === 1 ? ['silence'] : [bits(1, 2)], { 'content-length': '2' }]);
    try { const s = await v.pump(v.state(v.api.download('/files/a', new AbortController().signal))); assert.deepEqual([...new Uint8Array(await s.value.arrayBuffer())], [1, 2]); } finally { v.restore(); }
  });
  test(dir + ' a part of a file asked for out of turn and lost is asked for once more', async () => {
    const v = await line((n) => (n === 1 ? cutOff() : [206, []])), fetched = globalThis.fetch; globalThis.fetch = async (...a) => Object.assign(await fetched(...a), { arrayBuffer: async () => 'part' });
    try { const s = await v.pump(v.state(v.api.filePart('a', 4, 9))); assert.deepEqual([s.value, v.asked.map((q) => q[2])], ['part', ['bytes=4-8', 'bytes=4-8']]); } finally { v.restore(); }
  });
  test(dir + ' a paper\'s words whose answer goes quiet half way do not hold the search for good', async () => {
    const v = await line(() => [200, [bits(1), 'silence'], { 'content-length': '3' }]);
    try { const s = await v.pump(v.state(v.api.getMeta('a', 'text'))); assert.ok(v.api.isOffline(s.error)); assert.equal(v.asked.length, 4); } finally { v.restore(); }
  });
  test(dir + ' a change of the shelf whose answer was lost is said once more; a refusal is not', async () => {
    const yes = [200, [new TextEncoder().encode('{"index":{},"results":[{"ok":true}]}')]];
    for (const [first, n] of [[cutOff(), 2], [[500, []], 2], [[409, []], 2], [[400, []], 1]]) {
      const v = await line((k) => (k === 1 ? first : [yes[0], [...yes[1]]]));
      try { const s = await v.pump(v.state(v.api.ops([{ op: 'addFolder', folder: { id: 'f' } }]))); assert.deepEqual([v.asked.length, !!s.error], [n, n === 1]); } finally { v.restore(); }
    }
  });
  test(dir + ' a name given anew while the one before was lost on its way is not written over by it; one the server may be busy with is never said twice', async () => {
    const v = await setup(), name = (id, n) => v.state(v.api.ops([{ op: 'updateFile', id, set: { name: n } }])), went = () => v.calls.map((c) => c.init.method + JSON.parse(c.init.body).ops[0].set.name), yes = (c) => c.head(200, '{"index":{},"results":[{"ok":true}]}');
    try {
      const a = name('p', '가'); await v.advance(0); v.calls[0].head(500, '{}'); await v.advance(500); const b = name('p', '나'); await v.advance(0); yes(v.calls[1]); await v.advance(5000);
      assert.deepEqual([went(), a.error?.status, b.done], [['POST가', 'POST나'], 500, true]);
      name('p', '다'); await v.advance(0); v.calls[2].head(500, '{}'); const q = name('q', '라'); await v.advance(0); yes(v.calls[3]); await v.advance(1000); assert.deepEqual([went().slice(2), q.done], [['POST다', 'POST라', 'POST다'], true], 'another paper is no matter');
      const c = name('p', '마'); await v.advance(v.api.TIMEOUT.LONG * 3); assert.equal(c.error.code, 'timeout'); assert.equal(went().filter((x) => x === 'POST마').length, 1);
    } finally { v.restore(); }
  });
  test(dir + ' a file put up again is not sent when the server has all of it already', async () => {
    for (const [size, sends] of [['4', 0], ['3', 1]]) {
      const v = await line(() => [200, [], { 'content-length': size }]); let sent = 0; const was = globalThis.XMLHttpRequest;
      globalThis.XMLHttpRequest = class { upload = {}; status = 200; responseText = '{}'; open() {} setRequestHeader() {} send() { sent++; queueMicrotask(() => { this.onload(); this.onloadend?.(); }); } };
      const every = globalThis.setInterval; globalThis.setInterval = () => 0;
      try { const s = await v.pump(v.state(v.api.uploadFile('a', new Blob(['1234']), null, true))); assert.deepEqual([s.error, sent, v.asked[0][0]], [undefined, sends, 'HEAD']); } finally { globalThis.XMLHttpRequest = was; globalThis.setInterval = every; v.restore(); }
    }
  });
  test(dir + ' a big file whose one part failed sends that part again, not the whole file', async () => {
    const v = await line((n) => [200, [new TextEncoder().encode(n === 1 ? '{"uploadId":"u"}' : '{}')]]), parts = [], was = globalThis.XMLHttpRequest, every = globalThis.setInterval; globalThis.setInterval = () => 0;
    globalThis.XMLHttpRequest = class { upload = {}; status = 200; responseText = '{}'; open(m, url) { this.n = url.split('/').pop(); } setRequestHeader() {} send() { parts.push(this.n); queueMicrotask(() => (parts.length === 2 ? this.onerror() : this.onload())); } };
    try { const s = await v.pump(v.state(v.api.uploadFile('a', { size: 120 * 1024 ** 2, slice: (a, b) => ({ size: b - a }) }))); assert.deepEqual([s.error, parts, v.asked.map((q) => q[0])], [undefined, ['1', '2', '2', '3'], ['POST', 'POST']]); } finally { globalThis.XMLHttpRequest = was; globalThis.setInterval = every; v.restore(); }
  });
  test(dir + ' refused with an old token after another window has signed in anew: the new one stays', async () => {
    const v = await line(() => [401, []]);
    try { v.kv.set('token', 'NEW'); const s = await v.pump(v.state(v.api.diagnose())); assert.equal(s.error.code, 'auth'); assert.equal(v.kv.get('token'), 'NEW'); } finally { v.restore(); }
  });
}

// a part of an index (precq.js openIndex, store.js load) over a line played by the test: when each request's pieces come (ms after it
// was asked; 'lost' ends it, none: it never answers)
test('a part of an index is waited for while a piece of any still comes, and asked for again when the line lost it or fell quiet', async (t) => {
  mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1e6 }); t.after(() => mock.timers.reset());
  const run = async (lines, names = ['a']) => {
    const asked = [], navigator = { onLine: true }, bodies = new Map(names.map((n) => [n, [...lines[n]]]));
    const fetch = async (u, { signal }) => {
      const name = String(u).split('/').pop().split('?')[0]; if (name === 'v.json') return new Response('{"n":1,"v":"1"}');
      asked.push(name); if (bodies.get(name)[0] === 503) return new Response('', { status: bodies.get(name).shift() });
      const [times = [], end] = [bodies.get(name).shift()].flatMap((x) => (Array.isArray(x) ? [x.filter(Number.isFinite), x.at(-1)] : []));
      return new Response(new ReadableStream({ start(ctl) {
        signal.addEventListener('abort', () => { try { ctl.error(new Error('let go')); } catch (e) { /* ended */ } });
        times.forEach((ms, i) => setTimeout(() => { try { ctl.enqueue(new TextEncoder().encode('ab')); if (i === times.length - 1) (end === 'lost' ? ctl.error(new Error('lost')) : ctl.close()); } catch (e) { /* let go */ } }, ms));
      } }));
    };
    const AbortSignal = { timeout: (ms) => { const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal; } };
    const store = { get: async () => null, put: async () => {}, keys: async () => [], del: async () => {}, load: await shippedLoad({ fetch, navigator }) };
    const { openIndex } = await loadPart(new URL('site/shelf', import.meta.url), 'precq.js', { store, laws: {}, terms: {}, navigator, AbortSignal, fetch });
    const ix = openIndex(new URL('https://home.invalid/x/'), 'x', async () => {}), v = await ix.version(), got = {};
    let ms = 0, first;   // (first: when a is in)
    for (const n of names) ix.part(v, n, (r) => r.text()).then((text) => { got[n] = text; }, () => { got[n] = 'not reached'; }).then(() => { if (n === 'a') first = ms + 500; });
    for (; Object.keys(got).length < names.length && ms < 200e3; ms += 500) { mock.timers.tick(500); for (let i = 0; i < 30; i++) await null; await new Promise((ok) => setImmediate(ok)); }
    return [names.map((n) => got[n]), asked.length, Math.round(first / 1e4)];
  };
  assert.deepEqual(await run({ a: [[0, 15e3, 30e3, 45e3]] }), [['abababab'], 1, 5], 'slow, and all of it comes');
  assert.deepEqual(await run({ a: [[1000, 'lost'], [0]] }), [['ab'], 2, 0], 'lost on the way');
  assert.deepEqual(await run({ a: [[1000, 'lost'], [1000, 'lost'], [1000, 'lost']] }), [['not reached'], 3, 1]);
  assert.deepEqual(await run({ a: [503, [0]] }), [['ab'], 2, 0], 'the host stumbled');
  assert.deepEqual(await run({ a: [[50e3]], b: [[0, 15e3, 30e3, 45e3, 60e3]] }, ['a', 'b']), [['ab', 'ababababab'], 2, 5], 'one line carries them all');
  const long = [Array.from({ length: 13 }, (_, i) => i * 15e3)];
  assert.deepEqual(await run({ a: [[], [0]], b: long }, ['a', 'b']), [['ab', 'ab'.repeat(13)], 3, 6], 'one that is dead beside one that comes for minutes: asked for again');
  assert.deepEqual(await run({ a: [[70e3], [110e3]], b: long }, ['a', 'b']), [['ab', 'ab'.repeat(13)], 3, 17], '… once: a line so slow still carries it');
  assert.deepEqual(await run({ a: [[], []] }), [['not reached'], 2, 4], 'quiet twice');
});
