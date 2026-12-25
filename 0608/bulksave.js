/* 모두 저장: every paper in a folder and its folders (or in what was picked, or the whole shelf), saved at once.
   - Where the browser lets a page write into a folder the owner picks (Chrome, Edge on a computer), each paper is written
     there as a file, under a folder named after the shelf's, its folders kept as folders. A file already there at the same
     size is left as it is, so saving again goes on where a stopped one ended.
   - Elsewhere (Firefox, Safari, phones) one ZIP (zipkit.js), several above 3.5GB.
   Bytes come from this device's copy when there is one, else from the server, read once and kept nowhere (a whole shelf
   would fill this device's copies). The shelf is taken as it was when saving began: a paper gone meanwhile is reported.
   One job at a time; its panel (as the uploads one) says how far it is and stops it with ✕. */
import * as api from './api.js';
import * as store from './store.js';
import * as zipkit from './zipkit.js';

let A = null;   // what the app lends: S, its tree helpers, its small UI parts (set once by init)
// (each time the shell is drawn: a panel left up when the device was signed out went with the old one, and its room under the
// lists with it)
export function init(app) { A = app; room(); }

const canPick = () => typeof window.showDirectoryPicker === 'function';
const touch = () => matchMedia('(pointer: coarse)').matches;
// a computer (a folder to write into, or a mouse and a wide screen): '모두 저장' says where
export const onPC = () => canPick() || (!A.narrow() && !touch());
const PHONE_WARN = 500 * 1024 * 1024;

/* sel: { folder: id } a folder · {} the whole shelf · { files: [ids], folders: [ids] } what was picked
   → { name, items: [{ path: '하위 폴더/이름.pdf', f }], total } (null: the folder is gone). Paths are safe on Windows and
   macOS, one name per folder, and always in the same order — so a second save finds the first one's files */
export function collect(sel = {}) {
  const live = A.liveFiles(), byId = new Map(live.map((f) => [f.id, f]));
  const inFolder = new Map();
  for (const f of live) { const k = f.folder && A.folderById(f.folder) ? f.folder : null; if (!inFolder.has(k)) inFolder.set(k, []); inFolder.get(k).push(f); }
  const order = (a, b) => a.name.localeCompare(b.name, 'ko', { numeric: true }) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const items = [];
  const put = (f, pre, taken) => items.push({ path: pre + zipkit.unique(taken, zipkit.safeName(f.name)), f });
  const walk = (fid, pre, depth = 0) => {
    const taken = new Set();   // (a folder's files and its folders share its names)
    for (const f of (inFolder.get(fid) || []).slice().sort(order)) put(f, pre, taken);
    if (depth >= 60) return;
    // (in the shelf's order, but named in the order of their names: two folders of one name keep their '(2)' whatever the
    // owner's order is now, so a second save still finds the first one's files)
    const dirs = A.childFolders(fid), as = new Map(dirs.slice().sort((a, b) => a.name.localeCompare(b.name, 'ko') || (a.created || 0) - (b.created || 0) || (a.id < b.id ? -1 : 1)).map((d) => [d.id, zipkit.unique(taken, zipkit.safeName(d.name))]));
    for (const d of dirs) walk(d.id, pre + as.get(d.id) + '/', depth + 1);
  };
  let name;
  if (sel.files || sel.folders) {
    const fids = (sel.folders || []).filter((id) => A.folderById(id));
    const top = fids.filter((id) => !fids.some((o) => o !== id && A.inSubtree(id, o)));   // (a folder inside another picked one goes with it)
    const files = (sel.files || []).map((id) => byId.get(id)).filter((f) => f && !top.some((o) => A.inSubtree(f.folder, o)));
    if (top.length === 1 && !files.length) { name = A.folderById(top[0]).name; walk(top[0], ''); }
    else {
      name = `책장에서 고른 ${top.length + files.length}개`;
      const taken = new Set();
      for (const f of files.sort(order)) put(f, '', taken);
      for (const d of top.map(A.folderById).sort((a, b) => a.name.localeCompare(b.name, 'ko'))) walk(d.id, zipkit.unique(taken, zipkit.safeName(d.name)) + '/');
    }
  } else if (sel.folder) {
    const d = A.folderById(sel.folder);
    if (!d) return null;
    name = d.name; walk(d.id, '');
  } else { name = '책장'; walk(null, ''); }
  return { name, items, total: items.reduce((s, x) => s + (x.f.size || 0), 0) };
}

// the ZIPs a job makes: each under zipkit.LIMIT (planned from the sizes the shelf knows)
function plan(items) {
  const groups = [[]];
  let at = 22;
  for (const it of items) {
    const add = zipkit.overhead(it.path) + (it.f.size || 0);
    if (groups[groups.length - 1].length && (at + add > zipkit.LIMIT || groups[groups.length - 1].length >= zipkit.MAX_ENTRIES)) { groups.push([]); at = 22; }
    groups[groups.length - 1].push(it); at += add;
  }
  return groups;
}

let job = null;
export const busy = () => !!job;
// (a page left while a job runs loses what is not written yet: the browser asks first)
addEventListener('beforeunload', (e) => { if (job) { e.preventDefault(); e.returnValue = ''; } });

/* Called from a tap (a menu's item, a button): the total is said first, and on a computer that can, the folder to save into is
   asked for straight after — before anything is fetched, while the tap still counts (a browser shows its folder picker only
   then). onStart: called once the job is on its way (picking ends then, not when the question is turned down) */
export async function save(sel = {}, onStart) {
  if (job) { A.toast('이미 저장하는 중입니다 · 끝난 뒤 다시 해 주세요'); return; }
  const c = collect(sel);
  if (!c) { A.toast('그 폴더가 더 이상 없습니다'); return; }
  if (!c.items.length) { A.toast(sel.folder ? '이 폴더에는 저장할 파일이 없습니다' : '저장할 파일이 없습니다'); return; }
  const n = c.items.length, here = c.items.filter((x) => A.S.cached.has(x.f.id)).length;
  if (A.noNet() && !here) { A.toast('이 파일들은 아직 이 기기에 없습니다 · ' + A.unreached('저장할 수 있습니다'), 4200); return; }
  const pick = canPick(), phone = !pick && touch();
  const groups = plan(c.items), zipName = zipkit.safeName(c.name, 140) + '.zip';
  if (phone && groups.length > 1) { A.toast(`휴대폰에서는 한 번에 3.5GB까지 저장할 수 있습니다 · 하위 폴더별로 나눠 저장해 주세요 (${A.size(c.total)})`, 6000); return; }
  const whole = !sel.folder && !sel.files && !sel.folders;
  const text = `${n}편 · ${A.size(c.total)}를 저장합니다. `
    + (pick ? `고르신 폴더 안에 ‘${zipkit.safeName(c.name)}’ 폴더를 만들어 하위 폴더까지 그대로 저장합니다. 이미 저장된 같은 파일은 건너뜁니다.`
      : groups.length > 1 ? `3.5GB가 넘어 ZIP 파일 ${groups.length}개로 나눠 저장합니다.` : `‘${zipName}’ 파일 하나로 저장합니다.`)
    + (phone && c.total > PHONE_WARN ? ' 휴대폰에서는 500MB가 넘는 ZIP을 만들다 멈출 수 있습니다. 멈추면 하위 폴더별로 나눠 저장해 주세요.' : '')
    + (A.noNet() && here < n ? ` 인터넷에 연결되어 있지 않아 이 기기에 받아 둔 ${here}편만 저장됩니다.` : '');
  if (!(await A.confirmBox(whole ? '책장 전체 저장' : '모두 저장', text, pick ? '저장할 곳 고르기' : '저장'))) return;
  let dir = null;
  if (pick) {
    try { dir = await window.showDirectoryPicker({ id: 'shelf-save', mode: 'readwrite', startIn: 'downloads' }); }
    catch (e) { if (e && e.name === 'AbortError') return; }   // (no folder for this page — in a frame, refused: one ZIP instead)
  }
  if (job) return;
  if (onStart) onStart();
  run(c, dir, groups);
}

const OFF = { off: true };   // (the server out of reach: the papers not on this device are not asked for again in this job)
async function run(c, dir, groups) {
  const st = job = { c, dir, ctrl: new AbortController(), n: c.items.length, i: 0, it: null, base: 0, cur: 0, t: 0, saved: 0, skipped: 0, failed: 0, gone: 0, off: 0, files: [], stop: '', netDown: false };
  frame(st);
  try { if (dir) await toFolder(st, dir); else await toZips(st, groups); }
  catch (e) {   // (the folder to save in could not be made: refused, or the disk full)
    if (!st.stop && !st.ctrl.signal.aborted) st.stop = e && (e.name === 'NotAllowedError' || e.name === 'SecurityError') ? 'denied' : e && e.name === 'QuotaExceededError' ? 'full' : 'error';
  }
  finally { job = null; finish(st); }
}

// a paper's bytes: this device's copy (one that can be read), else the server's answer (read once, kept nowhere)
async function bytesOf(st, it) {
  const b = await store.get('files', it.f.id).then(async (x) => ((await x?.slice(0, 1).arrayBuffer())?.byteLength ? x : null)).catch(() => null);
  if (b) return { blob: b };
  if (st.netDown) throw OFF;
  return { res: await api.fileStream(it.f.id, st.ctrl.signal) };
}
// what went wrong with one paper: true when the job stops there (stopped, signed out, the disk full or not ours to write)
function fail(st, e) {
  if (st.ctrl.signal.aborted || (e && e.name === 'AbortError')) return true;
  if (e && e.code === 'auth') { st.stop = 'auth'; return true; }
  if (e === OFF || A.offline(e)) { st.netDown = true; st.off++; return false; }
  if (e && e.name === 'QuotaExceededError') { st.stop = 'full'; return true; }
  if (e && (e.name === 'NotAllowedError' || e.name === 'SecurityError')) { st.stop = 'denied'; return true; }
  if (e && (e.code === 'no_file' || e.status === 404)) st.gone++;   // (put away for good on another device meanwhile)
  else st.failed++;   // (a line broken mid-file, a name the disk refused …)
  return false;
}
async function drain(stream, signal, each) {
  const rd = stream.getReader();
  try {
    for (;;) {
      if (signal.aborted) throw new DOMException('stopped', 'AbortError');
      const { done, value } = await rd.read();
      if (done) return;
      each(value);
    }
  } catch (e) { rd.cancel().catch(() => {}); throw e; }
}
const counter = (st) => new TransformStream({ transform(chunk, ctl) { st.cur += chunk.byteLength; tick(st); ctl.enqueue(chunk); } });
const begin = (st, it) => { st.it = it; st.cur = 0; tick(st, true); };
const next = (st, it) => { st.base += it.f.size || 0; st.cur = 0; st.i++; st.it = null; };

async function toFolder(st, root) {
  const signal = st.ctrl.signal, want = zipkit.safeName(st.c.name);
  // (the folder made last time, picked again itself: saved into it, not into a new one inside it)
  const top = root.name.normalize('NFC') === want ? root : await root.getDirectoryHandle(want, { create: true });
  st.where = top.name;
  const dirs = new Map([['', top]]);
  const dirOf = async (segs) => {
    let d = top, at = '';
    for (const s of segs) { at += s + '/'; if (!dirs.has(at)) dirs.set(at, await d.getDirectoryHandle(s, { create: true })); d = dirs.get(at); }
    return d;
  };
  for (const it of st.c.items) {
    if (signal.aborted) break;
    await A.fgWait();   // (a paper being opened, a search: first)
    if (signal.aborted) break;
    begin(st, it);
    try {
      const segs = it.path.split('/'), name = segs.pop(), d = await dirOf(segs);
      let fh = null;
      try { fh = await d.getFileHandle(name); } catch (e) { if (e.name !== 'NotFoundError') throw e; }
      if (fh && (await fh.getFile()).size === it.f.size) { st.skipped++; continue; }
      const src = await bytesOf(st, it);   // (asked for before the file is made: a paper that cannot be had leaves no empty file)
      const made = !fh;
      if (!fh) fh = await d.getFileHandle(name, { create: true });
      const w = await fh.createWritable();   // (written beside, and put in its place only when whole)
      try {
        if (src.blob) { await w.write(src.blob); st.cur = src.blob.size; await w.close(); }
        else await src.res.body.pipeThrough(counter(st)).pipeTo(w, { signal });
      } catch (e) {
        await w.abort().catch(() => {});
        if (made) await d.removeEntry(name).catch(() => {});
        throw e;
      }
      st.saved++;
    } catch (e) { if (fail(st, e)) break; }
    finally { next(st, it); }
  }
}

async function toZips(st, groups) {
  const signal = st.ctrl.signal, base = zipkit.safeName(st.c.name, 140);
  for (let g = 0; g < groups.length && !signal.aborted && !st.stop; g++) {
    const z = new zipkit.ZipWriter(), parts = [];
    for (const it of groups[g]) {
      if (signal.aborted) break;
      await A.fgWait();
      if (signal.aborted) break;
      begin(st, it);
      try {
        const src = await bytesOf(st, it);
        let crc = 0, data = src.blob;
        const each = (b) => { crc = zipkit.crc32(b, crc); st.cur += b.byteLength; tick(st); };
        if (data) await drain(data.stream(), signal, each);
        else { const chunks = []; await drain(src.res.body, signal, (b) => { chunks.push(b); each(b); }); data = new Blob(chunks, { type: 'application/pdf' }); }
        parts.push(z.head(it.path, data.size, crc, it.f.added), data);
      } catch (e) { if (fail(st, e)) break; }
      finally { next(st, it); }
    }
    if (signal.aborted || st.stop || !z.count) continue;
    parts.push(z.end());
    const file = new File(parts, groups.length > 1 ? `${base} (${g + 1}).zip` : `${base}.zip`, { type: 'application/zip' });
    st.saved += z.count;
    // (a phone or tablet: its 저장 button in the panel — a page hands a file over there only straight after a tap. A computer
    // is given it now, and only the last is kept for 다시 받기: a ZIP of papers fetched from the server is held in memory, and
    // the next 3.5GB is not to be made while the ones before it are still held)
    if (touch()) st.files.push(file);
    else { A.saveFile(file); st.files.push(g === groups.length - 1 ? file : { name: file.name }); }
  }
}

/* ---------- the panel: drawn once a job, then only its words and its bar change (setText; never render()) ---------- */
const box = () => document.querySelector('.bulk');
let hideT = 0;
function room() {
  const b = box(), h = b && !b.hidden ? Math.ceil(b.getBoundingClientRect().height) + 18 : 0;
  const v = h ? h + 'px' : '', r = document.documentElement.style;
  if (r.getPropertyValue('--bulk-room') !== v) { if (v) r.setProperty('--bulk-room', v); else r.removeProperty('--bulk-room'); }
}
function close() {
  clearTimeout(hideT);
  const b = box(); if (!b || job) return;
  b.onclick = null; b.hidden = true; room();
}
function frame(st) {
  const b = box(); if (!b) return;
  clearTimeout(hideT);
  A.paint(b, `<div class="up-h"><b class="bk-t"></b><button type="button" class="ib bk-x"></button></div><p class="bk-n"></p><i class="upbar" aria-hidden="true"><b></b></i><p class="bk-r" role="status"></p><div class="bk-acts"></div>`);
  const x = b.querySelector('.bk-x');
  x.innerHTML = A.I.close; x.setAttribute('aria-label', '저장 멈추기'); x.title = '저장 멈추기';
  A.setText(b.querySelector('.bk-r'), ''); b.querySelector('.bk-acts').textContent = '';
  b.classList.remove('done');
  if (b.hidden) b.hidden = false;
  b.onclick = (e) => {
    if (e.target.closest('.bk-x')) { if (job === st) { st.stop = st.stop || 'user'; st.ctrl.abort(); } else close(); return; }
    const s = e.target.closest('[data-bk-save]');
    const f = s && st.files[+s.dataset.bkSave];
    if (f instanceof Blob) A.saveFile(f);
  };
  tick(st, true); room();
}
function tick(st, now) {
  const t = Date.now();
  if (!now && t - st.t < 150) return;   // (bytes come in many small pieces: the words change at most a few times a second)
  st.t = t;
  const b = box(); if (!b || job !== st) return;
  const done = st.base + Math.min(st.cur, st.it && st.it.f.size ? st.it.f.size : st.cur);
  A.setText(b.querySelector('.bk-t'), `저장하는 중 ${Math.min(st.i + 1, st.n)}/${st.n}편 · ${A.size(done)} / ${A.size(st.c.total)}`);
  A.setText(b.querySelector('.bk-n'), st.it ? st.it.path : '');
  const bar = b.querySelector('.upbar b'), w = (st.c.total ? Math.min(100, (100 * done) / st.c.total) : (100 * st.i) / st.n).toFixed(1) + '%';
  if (bar && bar.style.width !== w) bar.style.width = w;
}
function finish(st) {
  const b = box(); if (!b) return;
  const user = st.stop === 'user', stopped = !!st.stop, wait = touch() && st.files.length > 0;
  const bits = [];
  if (st.dir) { if (st.saved) bits.push(`${st.saved}편을 ‘${st.where}’ 폴더에 저장했습니다`); }
  else if (st.files.length) bits.push(st.files.length > 1 ? `ZIP 파일 ${st.files.length}개에 ${st.saved}편을 담았습니다` : `${st.saved}편을 ‘${st.files[0].name}’에 담았습니다`);
  else if (user) bits.push('ZIP 파일은 만들지 않았습니다');
  if (st.skipped) bits.push(`이미 있던 ${st.skipped}편은 건너뛰었습니다`);
  if (st.off) bits.push(`이 기기에 없는 ${st.off}편은 저장하지 못했습니다 · ${A.unreached('다시 저장해 주세요', '저장해 주세요')}`);
  if (st.gone) bits.push(`서버에 없는 ${st.gone}편은 저장하지 못했습니다`);
  if (st.failed) bits.push(`${st.failed}편은 저장하지 못했습니다`);
  if (st.stop === 'auth') bits.push('로그인이 풀려 멈췄습니다 · 다시 로그인한 뒤 저장해 주세요');
  else if (st.stop === 'full') bits.push('저장할 곳의 공간이 모자라 멈췄습니다');
  else if (st.stop === 'denied') bits.push('그 폴더에는 저장할 수 없습니다 · 다른 폴더를 골라 주세요');
  else if (st.stop === 'error') bits.push('저장하다 멈췄습니다 · 다시 해 주세요');
  if (st.dir && (stopped || st.failed || st.off) && st.stop !== 'denied') bits.push('같은 폴더를 골라 다시 저장하면 저장된 파일은 건너뛰고 나머지만 저장합니다');
  if (!bits.length) bits.push('저장한 파일이 없습니다');
  b.classList.add('done');
  A.setText(b.querySelector('.bk-t'), user ? '저장을 멈췄습니다' : stopped ? '저장하지 못하고 멈췄습니다' : wait ? 'ZIP 파일을 만들었습니다' : '저장 끝');
  A.setText(b.querySelector('.bk-n'), '');
  A.setText(b.querySelector('.bk-r'), bits.join(' · '));
  const bar = b.querySelector('.upbar b'); if (bar) bar.style.width = '100%';
  const x = b.querySelector('.bk-x'); x.setAttribute('aria-label', '닫기'); x.title = '닫기';
  const many = st.files.length > 1;
  A.paint(b.querySelector('.bk-acts'), st.files.map((f, i) => !(f instanceof Blob) ? '' : `<button type="button" class="btn small${wait ? ' primary' : ' ghost'}" data-bk-save="${i}" aria-label="${A.esc(f.name)} ${wait ? '저장' : '다시 받기'}">${wait ? '저장' : '다시 받기'}${many ? ` (${i + 1})` : ''}</button>`).join(''));
  room();
  // (all went well and nothing waits for a tap: the panel goes by itself; otherwise it stays to be read, until ✕)
  if (!stopped && !st.failed && !st.gone && !st.off && !wait) hideT = setTimeout(close, 8000);
}
