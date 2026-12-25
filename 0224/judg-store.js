// 판결문 of our own: judgments the owner had as files and no open source gives, kept once on the server (/api/judg) for the owner's
// rooms. Here on the device lie the list and, brought a few at a time while the app is idle, every text: so the search, a number
// pressed in a paper and the judgment itself need no line. In any other room the server knows no such address, and nothing is kept
import * as api from './api.js';
import * as laws from './laws.js';
import * as precq from './precq.js';
import * as store from './store.js';
import { articlesOf } from './fresh.js';
import { gzipJSON, sha256id } from './pdfkit.js';

// judg:list { tag, rows }; judg:t:<id>:<at> a judgment as laws.courtCase gives it; judg:w:<id>:<at> its words as the search asks them
// (at: when the server took it, so one put again is brought anew)
const LIST = 'judg:list', NONE = { tag: '', rows: [] }, MANY = 20, WAIT = 700;
const keyOf = (what, x) => `judg:${what}:${x.id}:${x.at}`;
const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));
const idle = () => new Promise((ok) => (window.requestIdleCallback ? requestIdleCallback(ok, { timeout: 5000 }) : setTimeout(ok, 500)));
const squeezed = (t) => precq.words(t).join('');

let list = null, docs = null, asked = 0, asking = null, told = false, soon = null;
const here = async () => (list ||= (await store.get('kv', LIST).catch(() => null)) || NONE);
// (none here yet, on a new device: what was just asked for is waited for, WAIT at most)
const listed = async () => { if (!(await here()).tag && !told) await soon; return here(); };
async function ask() {
  const now = await api.judg((await here()).tag);
  told = true;
  if (!api.hasToken() || now?.same) return;
  if (!now) { await forget(); return; }
  list = { tag: now.tag, rows: now.rows }; docs = null;
  await store.put('kv', LIST, list);
}
async function forget() {
  const keys = (await store.keys('kv')).filter((k) => String(k).startsWith('judg:'));
  list = NONE; docs = null;
  if (keys.length) await store.delAll('kv', keys);
}
async function keep(x, d) {
  const said = [[x.name, d.points, d.summary].map(squeezed), squeezed(d.reason)];
  for (const [what, it] of [['t', d], ['w', said]]) if (api.hasToken()) await store.put('kv', keyOf(what, x), it);   // (signed out meanwhile: nothing stays)
}
async function bring(rows) {
  const got = [];
  await api.judgTexts(rows.map((x) => x.id), ({ id, text }) => got.push([rows.find((x) => x.id === id), text]));
  return got;
}
// the texts not here yet, and those of judgments taken away or put again let go
async function fill() {
  const { rows } = await listed(), of = new Map(rows.flatMap((x) => ['t', 'w'].map((k) => [keyOf(k, x), x])));
  const keys = (await store.keys('kv')).filter((k) => /^judg:[tw]:/.test(k)), have = new Set(keys);
  await store.delAll('kv', keys.filter((k) => !of.has(k)));
  const missing = rows.filter((x) => !have.has(keyOf('w', x)));
  for (let i = 0; i < missing.length; i += MANY) {
    await idle();
    if (!navigator.onLine || navigator.connection?.saveData) break;
    for (const [x, d] of await bring(missing.slice(i, i + MANY))) await keep(x, d);
    docs = null;
  }
}
const alone = (f) => (navigator.locks ? navigator.locks.request('judg', f) : f());   // (another tab's work is done when this one looks)
// the list as the server has it now, then in the background the texts; what does not come now (no line) comes the next time
export function sync() {
  asked = Date.now();
  if (!asking) {
    asking = ask().then(() => { alone(fill).catch(() => {}); }).catch(() => {}).finally(() => { asking = null; });
    soon = Promise.race([asking, pause(WAIT)]);
  }
  return asking;
}

export const rowOf = async (id) => (await listed()).rows.find((x) => x.id === id);
const rowsOf = async (no) => (await listed()).rows.filter((x) => x.no === no || x.also.includes(no));
async function textOf(id) {
  const x = await rowOf(id);
  let d = x && await store.get('kv', keyOf('t', x)).catch(() => null);
  if (x && !d) {   // (not here yet: at once)
    d = (await bring([x]))[0]?.[1];
    if (d) keep(x, d).catch(() => {});
  }
  if (!d) throw Object.assign(new Error('judg'), { code: 'unavailable' });
  return { ...d, own: id, pdf: x.pdf };
}
// (one array while nothing has changed: precq.js reads it anew only then)
async function docsOf() {
  await listed();
  return (docs ||= Promise.all([here(), store.entries('kv', 'judg:w:').catch(() => [])]).then(([{ rows }, kept]) => {
    const words = new Map(kept);
    return rows.map((x) => {
      const [held, body] = words.get(keyOf('w', x)) || [[squeezed(x.name), '', ''], ''];
      return { own: x.id, no: x.no, nos: x.no + (x.also.length ? ' 등' : ''), court: x.court, day: x.day, name: x.name, cat: '', eb: x.eb, points: '', summary: '', refs: x.refs, held, body };
    });
  }));
}

let started = false;
export function start() {   // (once the library is open, so never on 0128.kr/search)
  if (started) return;
  started = true;
  laws.takeOwn({ rows: rowsOf, text: textOf, open: () => !!list?.tag });
  precq.takeOwn(Object.assign(docsOf, { anew: sync }));
  sync();
  setInterval(sync, 3600e3);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - asked > 60e3) sync(); });
}

// a judgment as judg.js reads its file, as the server takes it → { id, row, z: its text, gzipped }
export async function packed({ row: r, d }) {
  const row = { court: laws.courtName(r.court), day: r.day.replace(/-/g, ''), no: r.no, also: r.nos.filter((n) => n !== r.no), name: r.name, kind: r.kind, eb: r.enbanc ? 1 : 0 };
  const id = await sha256id(new TextEncoder().encode([row.court, row.day, row.no].join('|')));
  return { id, row: { ...row, refs: await articlesOf(d.laws || d.reason) }, z: await gzipJSON(d) };
}
const renewed = async () => { await asking; await sync(); };
// one put in with its PDF (file; of a 한글 file the text alone is kept) → its row as the server keeps it. The PDF goes first, so what is
// in the list has all its parts; put again, it takes the place of the one before
export async function put(item) {
  const { id, row, z } = await packed(item);
  if ((await item.file?.slice(0, 1024).text())?.includes('%PDF-')) await api.judgPdf(id, item.file);
  const { rows: [x] } = await api.judgAdd(new Blob([JSON.stringify({ row, n: z.size }) + '\n', z]));
  await keep(x, item.d);
  await renewed();
  return x;
}
export async function remove(id) {
  await api.judgDrop(id);
  await renewed();
}
// its PDF, named as it is cited: '대법원 2030두101.pdf'
export async function pdf(id) {
  const x = await rowOf(id), blob = await api.download('/judg/f/' + id);
  return new File([blob], `${x.court} ${x.no}.pdf`, { type: 'application/pdf' });
}
