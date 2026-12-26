// Talking to the 책장 server. Every call carries this device's token; a 401 means the device was signed out.
import * as store from './store.js';

const CONFIG_API = (globalThis.SHELF_CONFIG && globalThis.SHELF_CONFIG.api) || '';
export function base() {
  let o = null;
  try { o = localStorage.getItem('shelf:api'); } catch (e) { /* ignore */ }
  return (o || CONFIG_API).replace(/\/+$/, '');
}

let token = null;
let onSignedOut = () => {};
export function setSignedOutHandler(fn) { onSignedOut = fn; }
// 423: the device is in lock mode and the PIN was not put in for a while (the server's bound): the app asks it again
let onLocked = () => {};
export function setLockedHandler(fn) { onLocked = fn; }
function lockedNow() { try { onLocked(); } catch (e) { /* the app's own */ } }
// what its owner did with this 연구실, which the server says to any question at all, each in its own word: given to someone else,
// closed, or not there. No signing out (the sign-in stays on this device), and nothing more is asked by this page
const FATES = { given: 401, closed: 403, unknown: 404 };
let fate = null, onFate = () => {};
export function setFateHandler(fn) { onFate = fn; }
export const isFate = (e) => !!e && e === fate;
let onSpent = () => {};   // (another 연구실 than 1502 has its share of a day's questions, and has asked them all)
export function setSpentHandler(fn) { onSpent = fn; }
function fated(status, d) {
  if (!d || FATES[d.error] !== status) return null;
  if (!fate) { fate = new ApiError(d.error, status, d); onFate(d.error, d.until); }
  return fate;
}
export async function loadToken() { token = (await store.get('kv', 'token')) || null; return token; }
export function hasToken() { return !!token && !fate; }
const authHeader = () => (token ? { authorization: 'Bearer ' + token } : {});
// the server refused the token a request went out with: sign out once (a late answer to an older token, or a
// second refusal while the sign-in screen is already up, changes nothing)
async function signedOut(sent) {
  if (!sent || token !== sent) return;
  token = null;
  if (await store.get('kv', 'token').catch(() => sent) === sent) await store.del('kv', 'token');   // (another window has signed in anew: its own stays)
  onSignedOut();
}

// (the server's answer comes along as extra: its own `code` and `status` — are kept
// as srcCode and srcStatus, never in place of the server's word for the trouble and the HTTP status)
export class ApiError extends Error {
  constructor(code, status, extra = {}) {
    super(code);
    Object.assign(this, extra);
    if (extra && extra.code !== undefined && extra.code !== code) this.srcCode = extra.code;
    if (extra && extra.status !== undefined && extra.status !== status) this.srcStatus = extra.status;
    this.code = code; this.status = status;
  }
}
const refused = (status, d) => new ApiError(d?.error || 'http_' + status, status, d || {});   // (d: what the server says of it)
// (no answer in time — a server that took the connection and then said nothing — is 'timeout': like 'offline' it means
// "no answer yet", so whatever was to be sent stays pending and is tried again; isTimeout tells the two apart)
export const isOffline = (e) => !!e && (e.code === 'offline' || e.code === 'timeout');
export const isTimeout = (e) => !!e && e.code === 'timeout';
// whether the server answered the last time it was asked: a call that got no answer while the device is online means the
// server (not the internet) is down — the app says which (onReach is told each time this changes)
let reach = true, onReach = () => {};
export const serverDown = () => !reach && (typeof navigator === 'undefined' || navigator.onLine !== false);
export function setReachHandler(fn) { onReach = fn; }
function reached(ok) { if (ok === reach) return; reach = ok; try { onReach(ok); } catch (e) { /* the app's own */ } }

const OPEN = new Set(['/login', '/room', '/setup']);   // asked before signing in (/room, /setup: a 연구실 whose first visitor sets its PIN)
// How long a call waits for the server (ms). A call had no bound at all: a server that accepted the connection and then
// went quiet left the sync loop, a sign-in or a sign-out waiting for ever. The bound covers the wait for the answer's
// headers and, for an answer read here (JSON, raw 'text', the pieces given to `take`), its body; an answer handed on to be read
// by the caller (raw: true or 'stream' — 모두 내려받기, the texts bundle) is bounded to its headers only, and a Blob going
// up (no progress to watch) is not bounded unless the caller says so. LONG is above the server's own longest wait on an
// outside source (58 s: KCI, 법령). Per call: { timeout: ms } — 0 for none.
// Slow connections are not cut off: a JSON body going up gets extra time at a weak phone's pace (SLOW_UP bytes a ms, each
// character counted as three bytes) on top of the wait for the headers, and an answer read here restarts the bound with
// each piece that arrives — only an answer that stops coming ends the call (a big library or marks with pen strokes on a
// slow line would otherwise time out, be asked again and time out again, for ever).
export const TIMEOUT = { LONG: 65000, QUICK: 20000 };
export const SLOW_UP = 8;
// (what is asked while a promise given here is open waits for it: the PIN on its way to the server goes first)
let first = null;
export const after = (p) => { first = p; };
// the same for a caller that reads the answer itself: this device's word to the server in its turn, given up after ms
export async function ask(path, ms, { headers, ...more } = {}) {
  await first;
  return fetch(base() + '/api' + path, { cache: 'no-store', signal: ms && AbortSignal.timeout ? AbortSignal.timeout(ms) : null, ...more, headers: { ...authHeader(), ...headers } });
}
async function call(path, { method = 'GET', body, headers = {}, raw = false, signal, timeout, take } = {}) {
  if (first && path !== '/unlock' && !OPEN.has(path)) await first;
  if (!base()) throw new ApiError('no_server', 0);
  if (fate) throw fate;
  const sent = token;
  if (!sent && !OPEN.has(path)) throw new ApiError('auth', 401);   // not signed in: nothing to ask the server yet
  const ms = timeout === undefined ? (body instanceof Blob ? 0 : TIMEOUT.LONG) : Math.max(0, Number(timeout) || 0);
  const told = body === undefined || body instanceof Blob ? undefined : JSON.stringify(body);
  // one signal for the request: the caller's own (stopped by the caller: AbortError, as before) or the bound (timeout)
  const ctl = new AbortController();
  let late = false, timer = null;
  const stop = () => ctl.abort();
  if (signal) { if (signal.aborted) ctl.abort(); else signal.addEventListener('abort', stop, { once: true }); }
  const arm = (t) => { if (timer) clearTimeout(timer); timer = setTimeout(() => { late = true; ctl.abort(); }, t); };
  if (ms > 0) arm(ms + (told ? Math.ceil(told.length * 3 / SLOW_UP) : 0));
  // an answer's body read here, piece by piece: each piece restarts the bound (old engines without a stream: one bound)
  const read = async (r, take) => {
    const rd = r.body?.getReader(); if (!rd) return;
    for (;;) {
      const { done, value } = await rd.read().catch((e) => { throw e.name === 'AbortError' ? e : new ApiError('offline', 0); });   // (the line broke off)
      if (done) return;
      take(value, r);
      if (ms > 0) arm(ms);
    }
  };
  const bodyText = async (r) => {
    if (typeof r.body?.getReader !== 'function') return r.text();
    const parts = []; await read(r, (v) => parts.push(v));
    return new Blob(parts).text();
  };
  const json = async (r) => {
    try { return JSON.parse(await bodyText(r)); } catch (e) { if (late) throw tooLate(); if (e.name === 'AbortError' || e.code === 'offline') throw e; return null; /* not JSON */ }
  };
  const settle = () => { if (timer) { clearTimeout(timer); timer = null; } };   // (the caller's signal still stops a body being read)
  const tooLate = () => new ApiError('timeout', 0, { timeout: true, ms });
  try {
    return await answer();
  } catch (e) {
    ctl.abort();   // (what is not read to its end takes no more of the line)
    if (late && e && (e.name === 'AbortError' || e.code === 'offline')) throw tooLate();
    throw e;
  } finally {
    settle();
  }
  async function answer() {
  let r;
  const ask = () => fetch(base() + '/api' + path, {
    method, signal: ctl.signal, ...(method === 'GET' ? { cache: 'no-store' } : {}),   // (no-store on a word to the library would have the browser ask leave, OPTIONS, before every one)
    headers: { ...authHeader(), ...(body !== undefined && !(body instanceof Blob) ? { 'content-type': 'application/json' } : {}), ...headers },
    body: body === undefined ? undefined : (body instanceof Blob ? body : told),
  });
  try {
    // (a question, or a PIN, lost once on the way is asked again before the server is said to be out of reach)
    r = await ask().catch(async (e) => { if (raw || ctl.signal.aborted || navigator.onLine === false || !(method === 'GET' || path === '/login' || path === '/unlock')) throw e; await rest(500); return ask(); });
  } catch (e) {
    if (late) throw tooLate();   // (not "server down": the next call may well be answered)
    if (e && e.name === 'AbortError') throw e;
    if (navigator.onLine !== false) reached(false);
    throw new ApiError('offline', 0);
  }
  reached(true);
  if (ms > 0) arm(ms);   // (the upload's extra time was for the way up: from here the answer's own pace counts)
  if (r.status === 423) { lockedNow(); throw new ApiError('app_locked', 423); }
  if (!r.ok) {
    const d = await json(r);
    if (fated(r.status, d)) throw fate;
    // (a wrong PIN to unlock is a 401 too, said as 'pin': not a signing out)
    if (r.status === 401 && !OPEN.has(path) && !(path === '/unlock' && d?.error === 'pin')) { await signedOut(sent); throw new ApiError('auth', 401); }
    if (r.status === 429 && d?.error === 'busy') onSpent();
    throw refused(r.status, raw === true ? null : d);
  }
  // raw: the answer itself; raw 'text': its text; raw 'stream': the answer itself, to be read as it comes (of a refusal, all but the
  // first keep the server's word for it: no_key, kci_refused …)
  if (raw) {
    if (raw === 'text') return await bodyText(r);   // (read within the bound)
    if (take) return await read(r, take);
    settle();   // the caller reads the body: no bound on a long file, only the caller's own signal
    return r;
  }
  return json(r);
  }
}

async function enter(path, pin, device, lock, more) {
  const d = await call(path, { method: 'POST', body: { pin, device, ...(lock ? { lock: true } : {}), ...more }, timeout: TIMEOUT.QUICK });
  token = d.token;
  await store.put('kv', 'token', token);
  await store.put('kv', 'device', d.device);
  return d;
}
export const login = (pin, device, lock = false, link) => enter('/login', pin, device, lock, link ? { link } : {});   // (link: the code of a 기기 추가 링크)
// a 연구실 with no PIN yet: whether it has one, and setting it (the server takes it once, from whoever holds the invitation's code)
export const roomStatus = () => call('/room', { timeout: TIMEOUT.QUICK });
export const setupPin = (pin, device, lock = false, code) => enter('/setup', pin, device, lock, code ? { code } : {});
export const deadInvite = (code) => call('/setup', { method: 'POST', body: { code }, timeout: TIMEOUT.QUICK }).catch((e) => e.code === 'invite');   // (asked without a PIN: refused either way, and in which word tells)
export const newLink = () => call('/link', { method: 'POST', timeout: TIMEOUT.QUICK });   // 기기 추가 링크: { link, until }
// /r/: the 연구실 a number stands for now, { id, at? }; null: none. Asked of the server itself, not of a room
export async function roomOf(no) {
  const r = await fetch(new URL('/api/lab/no/' + no, globalThis.SHELF_CONFIG.server), { cache: 'no-store', signal: AbortSignal.timeout?.(TIMEOUT.QUICK) }), d = await r.json();
  if (r.ok && d.id) return d;
  if (r.status === 404 && d.error === 'unknown') return null;
  throw new ApiError(d.error, r.status);
}
export async function logout(sure) {   // (sure: thrown while the server still holds the sign-in, or does not say)
  // (a server that does not answer must not hold up the sign-out here, and what it wipes: eight seconds, then locally)
  try { await call('/logout', { method: 'POST', timeout: 8000 }); } catch (e) {
    if (sure) { await me(8000).catch(() => {}); if (token) throw e; }   // (done there and its answer lost: the server no longer knows this device)
  }   // (else signed out locally anyway)
  token = null;   // (what is kept of it goes with the rest: app.js leaveDevice)
}
export const me = (timeout = TIMEOUT.QUICK) => call('/me', { timeout });
export const unlock = (pin, lock = true, signal) => call('/unlock', { method: 'POST', body: { pin, lock }, signal, timeout: TIMEOUT.QUICK });
export const lockOn = () => call('/lock', { method: 'POST' });
export const devices = () => call('/devices').then((d) => d.devices);
export const dropDevice = (id) => call('/devices/' + id, { method: 'DELETE' });
export const makeShareKey = (name) => call('/devices/sharekey', { method: 'POST', body: { name } });

export const diagnose = () => call('/diag');   // which outside sources (KCI, 법령, 국회, 공공데이터) answer from where this device is
export const publicData = (path, params) => call('/data/' + path + '?' + new URLSearchParams(params));
export const publicDataText = (path, params) => call('/data/' + path + '?' + new URLSearchParams(params), { raw: true }).then((r) => r.text());   // an answer in XML (법제처)   // 공공데이터포털 (헌재 판례정보 and the like), through the server, which holds the key
export const lawSearch = (params) => call('/law/search?' + new URLSearchParams(params));   // 국가법령정보 OPEN API (법령·판례 목록)
export const nlib = (op, params) => call('/nl/' + op + '?' + new URLSearchParams(params));   // 국립중앙도서관 (소장자료 검색 …)
export const nanet = (op, params) => call('/nanet/' + op + '?' + new URLSearchParams(params));   // 국회도서관 국가학술정보 클라우드 (통합검색 search, 상세보기 view)
// The outside sources the server may not be able to ask yet — its key not set, or the source refusing it (KCI):
// once one says so it is not asked again in this session (its reloads included) for a few hours, and then asked again, so a
// key set meanwhile is found without anything to do. Nothing about keys is ever shown: such a source is simply left out.
const DOWN_KEY = 'shelf:down';
const DOWN_FOR = { no_key: 3 * 3600e3, kci_refused: 3 * 3600e3 };
let down = null;
const downMap = () => { if (!down) { try { down = JSON.parse(sessionStorage.getItem(DOWN_KEY) || '{}') || {}; } catch (e) { down = {}; } } return down; };
export const sourceDown = (name) => {
  return (downMap()[name] || 0) > Date.now();
};
// a refusal (no_key, kci_refused …) of this source: left alone for a while. The word made up here for a source already left
// alone (quiet) is no new refusal: it never moves the time on, or a source asked about now and then would never be asked again
export function markSource(name, e) {
  const ms = e && !e.quiet && DOWN_FOR[e.code];
  if (!ms) return false;
  downMap()[name] = Date.now() + ms;
  try { sessionStorage.setItem(DOWN_KEY, JSON.stringify(down)); } catch (x) { /* this page only */ }
  return true;
}
async function guarded(name, ask, mark = true) {
  if (sourceDown(name)) throw new ApiError('no_key', 503, { quiet: true });
  try { return await ask(); } catch (e) { if (mark) markSource(name, e); throw e; }
}
// KCI's own Open API (논문 검색: articleSearch by title and the like, articleDetail by id) — KCI's XML answer, the key taken out.
// mark: false for a way of asking KCI may not take (by author alone): its refusal is not KCI's refusal of the key
export const kciSearch = (params, { mark = true } = {}) => guarded('kci', () => call('/kci/search?' + new URLSearchParams(params), { raw: 'text' }), mark);
export const kciOai = (params) => call('/kci/oai?' + new URLSearchParams(params), { raw: true }).then((r) => r.text());   // KCI's OAI-PMH through the server (a whole record, with the full abstract)
// a paper's openly-posted PDF, found and fetched by the server: { blob, host }, or (asked with probe: true) { host } when
// one is there — null when none is open
export async function paperPdf(body) {
  // (the server tries up to three indexes and six hosts in turn before its first word: well over a minute at worst)
  const r = await call('/paper/pdf', { method: 'POST', body, raw: true, timeout: 150000 });
  const ct = r.headers.get('content-type') || '';
  if (ct.includes('pdf')) return { blob: await r.blob(), host: r.headers.get('x-pdf-source') || '' };   // (a server from before the probe sends it whole)
  const d = await r.json().catch(() => null);
  return d && d.found ? { host: String(d.host || '') } : null;
}
// 다듬기 도우미 (Claude, through the server, which holds the owner's Anthropic key): what the screen needs (key set?, the
// models, limits, today's count, when the style was learned), the style itself, and one request — its answer streamed
export const writeInfo = () => call('/write');
export const writeStyle = () => call('/write/style');
export const writePrinciples = () => call('/write/principles');
export const putWritePrinciples = (text) => call('/write/principles', { method: 'PUT', body: { text } });
// 본보기 글: the paragraphs, verbatim, sent with every 다듬기 — what is kept ({ at, ownN, modelN, … }) and keeping new ones
export const writeExemplar = () => call('/write/exemplar');
export const putWriteExemplar = (body) => call('/write/exemplar', { method: 'PUT', body });
export const writeAsk = (body, signal) => call('/write', { method: 'POST', body, raw: 'stream', signal });
// the latest answer as the server kept it (for an app that lost the connection), and 멈추기 told to the server
export const writeLast = (id) => call('/write/last?id=' + encodeURIComponent(id));
export const writeStop = (id) => call('/write/stop', { method: 'POST', body: { id } });
export const bills = (law) => call('/bills?' + new URLSearchParams({ law }), { timeout: 120000 });   // 국회 계류 법안 of a law (the server reads more on each call)
export const bill = (no, id) => call('/bills/one?' + new URLSearchParams({ no, id }));   // one bill: 제안이유 및 주요내용, 회의록
// (v: 2 on each paper's add and update: this app writes a name or a line only where two witnesses bear it out, and the server
// keeps a file it has added or read from an older app's guesses — worker.js apply, f.v2)
// (500 at a time, the most the server takes in one go. Lost on a broken line, or refused by the server's own trouble, it is said once
// more, a second later — but not after a newer word on the same paper or folder, a second name say, which it would undo)
const rest = (ms = 1000) => new Promise((ok) => setTimeout(ok, ms)), told = new Map();
export async function ops(list) {
  const about = list.map((o) => o.id || (o.file || o.folder)?.id), mine = {}, newer = () => about.some((id) => told.get(id) !== mine);
  for (const id of about) told.set(id, mine);
  const tell = () => call('/lib/ops', { method: 'POST', body: { ops: list.slice(0, 500).map((o) => (o && (o.op === 'addFile' || o.op === 'updateFile') ? { ...o, v: 2 } : o)) } });
  const r = await tell().catch(async (e) => { if (!(e.code === 'offline' || e.status >= 500 || e.status === 409) || navigator.onLine === false) throw e; await rest(); if (newer()) throw e; return tell(); });
  if (list.length <= 500) return r;
  const more = await ops(list.slice(500)); return { ...more, results: [...r.results, ...more.results] };
}
// the same for papers being put in: what is said while another word is on its way goes in the next one, a second after its answer
// (R2 takes one write a second of the library, and every answer is the whole of it)
const waiting = []; let telling = false;
export const opsTogether = (list) => new Promise((ok, no) => { waiting.push({ list, ok, no }); if (!telling) tellAll(); });
async function tellAll() {
  telling = true;
  while (waiting.length) {
    const all = waiting.splice(0), list = all.flatMap((x) => x.list);
    try {
      const r = await ops(list);
      let at = 0;
      for (const x of all) x.ok({ ...r, results: r.results.slice(at, at += x.list.length) });
    } catch (e) { for (const x of all) x.no(e); }
    await rest();
  }
  telling = false;
}
// 보관고: papers deleted for good, kept 60 days on the server ({ items: [{ id, name, size, purgedAt, expires }], next }), and one
// brought back onto the shelf (409 exists while a paper of the same id is on the shelf or in the trash)
export const attic = (cursor) => call('/attic' + (cursor ? '?' + new URLSearchParams({ cursor }) : ''));
export const atticRestore = (id) => call('/attic/' + id + '/restore', { method: 'POST' });

export const getMarks = (id) => call('/marks/' + id);
export const putMarks = (id, marks) => call('/marks/' + id, { method: 'PUT', body: { marks } });
export const marksOf = (ids) => call('/marks?ids=' + ids.join(',')).then((d) => (d && d.docs) || {});   // up to 40 papers' marks in one answer, by id (an older server gives none: each is then asked for alone)
export const marksTags = () => call('/marks').then((d) => (d && d.tags) || {});   // every paper's marks version, in one answer
export const marksHistory = (id) => call('/marks/' + id + '/history').then((d) => (d && d.list) || []);
export const restoreMarks = (id, ts) => call('/marks/' + id + '/restore', { method: 'POST', body: { ts } });
export const sync = (q, timeout = TIMEOUT.QUICK) => call('/sync?' + new URLSearchParams(q), { timeout });   // (asked every few seconds: a silent server must not stall the loop)
export const putState = (files) => call('/state', { method: 'PUT', body: { files } });
export const getPrefs = () => call('/prefs');
export const putPrefs = (hidden) => call('/prefs', { method: 'PUT', body: { hidden } });
export const putFavs = (fav) => call('/prefs', { method: 'PUT', body: { fav } });   // (the papers bookmarked: the answer has every one)

const fileUrl = (id) => base() + '/api/files/' + id;

// A whole file (or a thumbnail / text) as a Blob. The line broken off or gone quiet on the way, or the server in trouble, it is taken
// up again where it stopped: three times in a row, or (signal: the paper being read) until the caller stops it. take: its pieces handed
// on, with the whole size and how much is here; where it says false the rest is not fetched (what had come of the last one left so is
// kept: asked for again, it goes on from there)
let half = null;
export async function download(path, signal, take) {
  let { parts, got, total, type } = half?.path === path ? half : { parts: [], got: 0, total: 0, type: '' }, miss = 0; half = null;
  parts.reduce((at, p) => { take?.(p, total, at + p.length); return at + p.length; }, 0);
  for (;;) {
    let from = got;
    try {
      await call(path, { raw: true, signal, timeout: TIMEOUT.QUICK, headers: got ? { range: `bytes=${got}-` } : {}, take: (piece, r) => {
        if (from && r.status !== 206) { parts.length = got = from = 0; }   // (not part by part here: from the start)
        if (!got) { total = Number(r.headers.get('content-length')) || 0; type = r.headers.get('content-type') || 'application/octet-stream'; }
        parts.push(piece); got += piece.length; if (r.status === 206) miss = 0;
        if (take?.(piece, total, got) === false) throw new ApiError('left', 0);
      } });
      if (got < total) throw new ApiError('offline', 0);   // (ended early)
      return new Blob(parts, { type });
    } catch (e) {
      const again = got ? total : !miss && (signal || e.code !== 'timeout') && navigator.onLine !== false;   // (none of it here yet: asked for once more)
      if (!again || !(isOffline(e) || e.status >= 500) || (++miss > 3 && !signal)) { if (got < total) half = { path, parts, got, total, type }; throw e; }
    }
    await rest(Math.min(15000, 500 * 2 ** miss));
  }
}
// one part of a file, asked for out of turn (from, up to); lost on the way, asked for once more
export const filePart = (id, from, to, signal) => {
  const ask = () => call('/files/' + id, { raw: true, signal, headers: { range: `bytes=${from}-${to - 1}` } }).then((r) => r.arrayBuffer());
  return ask().catch(() => rest().then(ask));
};
// a file's answer as it comes, its body to be read once (모두 내려받기): never kept among this device's copies, as download's
// callers do — a whole shelf saved to a computer would fill them. A refusal keeps the server's word for it (no_file …)
export const fileStream = (id, signal) => call('/files/' + id, { raw: 'stream', signal });

// Upload with progress (fetch cannot report upload progress, XMLHttpRequest can)
async function xhrPut(url, blob, onProgress, contentType) {
  await first;
  return new Promise((resolve, reject) => {
    const sent = token;
    if (fate) { reject(fate); return; }
    if (!sent) { reject(new ApiError('auth', 401)); return; }
    const x = new XMLHttpRequest();
    x.open('PUT', url);
    x.setRequestHeader('authorization', 'Bearer ' + sent);
    x.setRequestHeader('content-type', contentType);
    x.upload.onprogress = (e) => { if (e.lengthComputable && onProgress) onProgress(e.loaded / e.total); };
    x.onload = () => {
      let d = null; try { d = JSON.parse(x.responseText); } catch (e) { /* ignore */ }
      if (fated(x.status, d)) { reject(fate); return; }
      if (x.status === 401) { signedOut(sent); reject(new ApiError('auth', 401)); return; }
      if (x.status === 423) { lockedNow(); reject(new ApiError('app_locked', 423)); return; }
      if (x.status >= 200 && x.status < 300) resolve(d || {}); else reject(refused(x.status, d));
    };
    // (12.19) an upload that stops moving is ended, not left at 올리는 중 for good: 60 s with no byte sent (or no answer
    // once all were sent) aborts it, and the caller is told as if the connection had dropped
    let last = Date.now();
    const watch = setInterval(() => { if (Date.now() - last > 60000) { clearInterval(watch); x.abort(); } }, 5000);
    const prog = x.upload.onprogress;
    x.upload.onprogress = (e) => { last = Date.now(); prog(e); };
    x.onloadend = () => clearInterval(watch);
    x.onerror = () => reject(new ApiError('offline', 0));
    x.ontimeout = () => reject(new ApiError('offline', 0));
    x.onabort = () => reject(new ApiError('offline', 0));
    x.send(blob);
  });
}

const PART = 50 * 1024 * 1024;
// (again: it was put up before, and may be there although its answer was lost)
export async function uploadFile(id, blob, onProgress, again) {
  if (!base()) throw new ApiError('no_server', 0);
  if (again && await call('/files/' + id, { method: 'HEAD', raw: true, timeout: TIMEOUT.QUICK }).then((r) => Number(r.headers.get('content-length')) === blob.size, () => false)) return {};
  if (blob.size <= 95 * 1024 * 1024) return xhrPut(fileUrl(id), blob, onProgress, 'application/pdf');
  // big files go up in 50 MB parts
  const { uploadId } = await call('/files/' + id + '/mpu', { method: 'POST', body: { size: blob.size } });
  const parts = [];
  try {
    for (let off = 0, n = 1; off < blob.size; off += PART, n++) {
      const part = blob.slice(off, off + PART);
      const done = off;
      const send = () => xhrPut(fileUrl(id) + '/mpu/' + encodeURIComponent(uploadId) + '/' + n, part, (f) => onProgress && onProgress((done + f * part.size) / blob.size), 'application/octet-stream');
      const once = async (e) => { if (!isOffline(e)) throw e; await rest(3000); return send(); };   // (one part again, twice, before all of them)
      const res = await send().catch(once).catch(once);
      parts.push({ partNumber: res.partNumber, etag: res.etag });
    }
    return await call('/files/' + id + '/mpu/' + encodeURIComponent(uploadId) + '/complete', { method: 'POST', body: { parts } });
  } catch (e) {
    call('/files/' + id + '/mpu/' + encodeURIComponent(uploadId), { method: 'DELETE' }).catch(() => {});
    throw e;
  }
}

export const putMeta = (id, kind, blob, type) => xhrPut(base() + '/api/meta/' + id + '/' + kind, blob, null, type);
export const getMeta = (id, kind) => download('/meta/' + id + '/' + kind);

/* ---------------- 8차 계약 (L5 fills the server side in): routes a server may not have yet ----------------
   Each resolves null when the server lacks the route (an older server: 404/405/501), so the app keeps its own way then;
   other trouble (offline, signed out) is thrown as from any call. */
const lacks = (e) => !!e && (e.status === 404 || e.status === 405 || e.status === 501 || e.code === 'not_found');
const orNull = (p) => p.catch((e) => { if (lacks(e)) return null; throw e; });
// every live paper's page texts in a few answers: GET /api/texts/bundle?after=<id>&limit=40. The server sends each paper's
// stored texts as they are kept (gzipped: it never unpacks them — the free plan's CPU would not do), framed:
//   {"id":"…","n":<bytes>}\n<n bytes of gzip> … and last {"next":<id>|null,"none":[…],"count":k}\n   (application/x-shelf-texts)
// — read here as it streams in, each paper unpacked and handed on at once: onItem({ id, text }) (text: the parsed JSON, what
// meta/<id>/text is). A plain NDJSON answer ({id, text} a line, the last {next}) is read too.
// → { count, done } — or null when the server has no such route, or this browser cannot unpack gzip (each paper's text is
// then read alone, as before). opts: after (go on from there), limit (≤40 a call), pages (calls at most), signal
const NL = 10;
async function gunzipBytes(bytes) {
  const head = bytes[0] === 0x1f && bytes[1] === 0x8b;
  const s = head ? await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text() : new TextDecoder().decode(bytes);
  return JSON.parse(s);
}
async function readFrames(r, onItem, signal) {
  const rd = r.body.getReader();
  let buf = new Uint8Array(0), more = null, said = false, count = 0;
  const grow = (chunk) => { const b = new Uint8Array(buf.length + chunk.length); b.set(buf); b.set(chunk, buf.length); buf = b; };
  let want = null, ended = false;   // want: the frame whose bytes are awaited ({ id, n })
  for (;;) {
    // take every whole frame in what has come
    for (;;) {
      // (stopped: nothing more is handed on, not even what has already come — a caller that stopped wants no late papers)
      if (signal && signal.aborted) { try { await rd.cancel(); } catch (e) { /* gone */ } throw new DOMException('aborted', 'AbortError'); }
      if (want) {
        if (buf.length < want.n) break;
        const bytes = buf.subarray(0, want.n); buf = buf.subarray(want.n);
        const id = want.id; want = null;
        let text = null;
        try { text = await gunzipBytes(bytes); } catch (e) { text = null; }   // (one paper unreadable: it is read alone later)
        if (text) { count++; try { onItem && onItem({ id, text }); } catch (e) { /* the caller's own */ } }
        continue;
      }
      const nl = buf.indexOf(NL);
      if (nl < 0) break;
      const line = new TextDecoder().decode(buf.subarray(0, nl)); buf = buf.subarray(nl + 1);
      let d = null; try { d = JSON.parse(line); } catch (e) { d = null; }
      if (!d) continue;
      if (d.id && Number.isFinite(d.n) && d.n >= 0) { want = { id: String(d.id), n: d.n }; continue; }
      if ('next' in d && !('id' in d)) { more = d.next || null; said = true; }
    }
    if (ended) break;
    if (signal && signal.aborted) { try { await rd.cancel(); } catch (e) { /* gone */ } throw new DOMException('aborted', 'AbortError'); }
    const { done, value } = await rd.read();
    if (done) { ended = true; continue; }
    grow(value);
  }
  if (!said) more = r.headers.get('x-next') || null;
  return { more, count };
}
async function readLines(r, onItem, signal) {
  let more = null, said = false, count = 0;
  for (const l of (await r.text()).split('\n')) {
    if (signal && signal.aborted) throw new DOMException('aborted', 'AbortError');
    if (!l.trim()) continue;
    let d; try { d = JSON.parse(l); } catch (e) { continue; }   // (a line cut short: that paper is read alone later)
    if (d && 'next' in d && !('id' in d)) { more = d.next || null; said = true; continue; }
    if (d && d.id && d.text) { count++; try { onItem && onItem(d); } catch (e) { /* the caller's own */ } }
  }
  if (!said) more = r.headers.get('x-next') || null;
  return { more, count };
}
export async function textsBundle(onItem, { after = '', limit = 40, pages = 50, signal } = {}) {
  if (typeof DecompressionStream === 'undefined' || typeof ReadableStream === 'undefined') return null;
  let count = 0, next = after;
  for (let k = 0; k < pages; k++) {
    let r;
    try { r = await call('/texts/bundle?' + new URLSearchParams({ ...(next ? { after: next } : {}), limit: String(Math.max(1, Math.min(40, limit))) }), { raw: true, signal }); }
    catch (e) { if (lacks(e) && !k) return null; throw e; }
    const framed = /x-shelf-texts/.test(r.headers.get('content-type') || '') && r.body;
    const got = framed ? await readFrames(r, onItem, signal) : await readLines(r, onItem, signal);
    count += got.count;
    if (!got.more || got.more === next) return { count, done: true };
    next = got.more;
  }
  return { count, done: false };
}
// 판결문 of our own (/api/judg): the list ({ tag, same } when `tag` is it), null in a room that has none; texts as textsBundle gives them
export const judg = (tag) => orNull(call('/judg?tag=' + tag));
export const judgTexts = async (ids, onItem) => readFrames(await call('/judg/texts?ids=' + ids, { raw: true }), onItem);
export const judgPdf = (id, blob) => xhrPut(base() + '/api/judg/f/' + id, blob, null, 'application/pdf');
export const judgAdd = (blob) => call('/judg', { method: 'POST', body: blob });
export const judgDrop = (id) => call('/judg/' + id, { method: 'DELETE' });
// the mirror's history of a law's file, through the server's six-hour cache: GET /api/lawgit/commits?path=&until= → the
// GitHub commits list (sha, commit.message, commit.author.date … as laws.js reads them); null when the server lacks it
export const lawGitCommits = (path, until = '') => orNull(call('/lawgit/commits?' + new URLSearchParams({ path, ...(until ? { until } : {}) }))
  .then((d) => (Array.isArray(d) ? d : d && Array.isArray(d.commits) ? d.commits : [])));
// 다듬은 기록 kept with the server (the last 20, merged by id): writeHistory() / writeHistory.get() → [{ id, act, at, input,
// out, model, … }] or null when the server lacks it; writeHistory.put(list) → the list as the server keeps it now, or null.
// An entry { id, del: true } in the list deletes that answer on every device (the server remembers it, so another device's
// older list never brings it back). Each answer is kept with its input cut to 4,000 letters (inputCut: true when cut).
// (the list is an array as before; its ids deleted on another device ride along on it, not enumerated: list.gone — a
// device drops those from its own copy, so an answer deleted elsewhere does not live on here)
const withGone = (d) => { const list = Array.isArray(d) ? d : (d && Array.isArray(d.list) ? d.list : []); Object.defineProperty(list, 'gone', { value: d && Array.isArray(d.gone) ? d.gone : [], enumerable: false }); return list; };
const histGet = () => orNull(call('/write/history').then(withGone));
// (sent in parts of < 180 KB — the server takes 200 KB a call — so twenty long answers still go up; the last answer is the list)
const histPut = (list) => orNull((async () => {
  const xs = list || [], all = [...xs.filter((x) => x && !x.del).slice(0, 20), ...xs.filter((x) => x && x.del).slice(0, 50)];
  const parts = [[]]; let size = 0;
  for (const e of all) {
    const n = new Blob([JSON.stringify(e)]).size + 1;
    if (parts[parts.length - 1].length && size + n > 180 * 1024) { parts.push([]); size = 0; }
    parts[parts.length - 1].push(e); size += n;
  }
  let d = null;
  for (const part of parts) d = await call('/write/history', { method: 'PUT', body: { list: part } });
  return withGone(d);
})());
export const writeHistory = Object.assign(() => histGet(), { get: histGet, put: histPut });
