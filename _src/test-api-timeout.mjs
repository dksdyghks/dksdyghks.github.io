// api.call: every request to the 책장 server is bounded in time. The shipped api.js runs as is (its storage is a test double);
// fetch is played by the test with fake time. No network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadModule } from './lib-module-harness.mjs';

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
      c.head = (status = 200, body = '{}', { hangBody = false, type = 'application/json' } = {}) => {
        const gone = () => { const e = new Error('aborted'); e.name = 'AbortError'; return e; };
        const read = () => hangBody ? new Promise((_, rej) => { if (c.aborted) rej(gone()); else c.bodyFail = rej; }) : Promise.resolve(body);
        resolve({ ok: status >= 200 && status < 300, status, headers: { get: (k) => (k === 'content-type' ? type : null) }, body: {},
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
      const s = v.state(v.api.library());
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
        await v.advance(v.api.TIMEOUT.QUICK - 1); assert.equal(s.done, false);
        await v.advance(1); assert.equal(s.error?.code, 'timeout');
      }
      const s = v.state(v.api.logout());
      await v.advance(8000); assert.ok(s.done); assert.equal(s.error, undefined);
      assert.equal(v.api.hasToken(), false); assert.equal(v.kv.has('token'), false);   // signed out on this device all the same
    } finally { v.restore(); }
  });

  test(dir + ' an answer in time clears the bound; a body read here is bounded, a body handed to the caller is not', async () => {
    const v = await setup();
    try {
      // answered in time: no timer left behind
      let s = v.state(v.api.library()); await v.advance(100); v.calls.at(-1).head(200, '{"files":[]}'); await v.advance(0);
      assert.deepEqual(s.value, { files: [] }); assert.equal(v.timers.size, 0);
      // headers in time, JSON body never finishes: still a timeout
      s = v.state(v.api.library()); await v.advance(100); v.calls.at(-1).head(200, '', { hangBody: true });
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
      s = v.state(v.api.library()); await v.advance(1); v.calls.at(-1).head(500, '{"error":"boom"}'); await v.advance(0);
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

  test(dir + ' no connection at all is still "offline" and marks the server unreached; a refused token still signs out once', async () => {
    const v = await setup();
    try {
      let reach = null, out = 0; v.api.setReachHandler((ok) => { reach = ok; }); v.api.setSignedOutHandler(() => { out++; });
      const real = globalThis.fetch; globalThis.fetch = () => Promise.reject(new TypeError('Failed to fetch'));
      let s = v.state(v.api.library()); await v.advance(0);
      assert.equal(s.error.code, 'offline'); assert.equal(v.api.isTimeout(s.error), false); assert.equal(reach, false); assert.equal(v.timers.size, 0);
      globalThis.fetch = real;
      s = v.state(v.api.library()); await v.advance(1); v.calls.at(-1).head(401, '{}'); await v.advance(0);
      assert.equal(s.error.code, 'auth'); assert.equal(out, 1); assert.equal(reach, true);
    } finally { v.restore(); }
  });
}
