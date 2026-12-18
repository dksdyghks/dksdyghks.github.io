// 책장 — a private PDF library and reader for one owner, on every device.
// The library lives on the owner's server (Cloudflare R2 behind a small Worker); this device keeps copies of what was
// opened, so files open at once and without a connection. Marks and reading positions are saved here first and sent on.
import { runNotebookSync } from './notebook-sync.js?v=617055b587';
import * as api from './api.js?v=617055b587';
import * as store from './store.js?v=fd639ce25e';
// The lock screen and the sign-in need only this file and the three above. The rest of the app's modules are fetched when
// the PIN is typed (loadRest, at its first digit) and taken in before the shelf is drawn (startLibrary waits for them), so a
// device that opens locked fetches and compiles far less before the PIN. 다듬기's module (write.js) comes only while 다듬기
// is turned on (WRITE_ON): its saved drafts stay where they are either way.
let pdfkit, A, Reader, gradeSVG, penDraw, readOrder, isMark, migratePrefs, naming, cases, laws, papers, research, biblio, bills, kci, moleg, rules, precq, kciq, pfind, ccnews, verify, bulk, write;
let restP = null;
function loadRest() {
  restP = restP || Promise.all([
    import('./pdfkit.js?v=617055b587'),
    import('./analyze.js?v=617055b587'),
    import('./reader.js?v=fd639ce25e'),
    import('./naming.js?v=617055b587'),
    import('./cases.js?v=617055b587'),
    import('./laws.js?v=617055b587'),
    import('./papers.js?v=617055b587'),
    import('./research.js?v=617055b587'),
    import('./biblio.js?v=617055b587'),
    import('./bills.js?v=617055b587'),
    import('./kci.js?v=617055b587'),
    import('./moleg.js?v=617055b587'),
    import('./rules.js?v=617055b587'),
    import('./precq.js?v=617055b587'),
    import('./kciq.js?v=fd639ce25e'),
    import('./pfind.js?v=fd639ce25e'),
    import('./ccnews.js?v=617055b587'),
    import('./verify.js?v=617055b587'),
    import('./bulksave.js?v=617055b587'),
    WRITE_ON ? import('./write.js?v=617055b587') : null,
  ]).then((m) => {
    pdfkit = m[0];
    A = m[1];
    ({ Reader, gradeSVG, penDraw, readOrder, isMark, migratePrefs } = m[2]);
    naming = m[3];
    cases = m[4];
    laws = m[5];
    papers = m[6];
    research = m[7];
    biblio = m[8];
    bills = m[9];
    kci = m[10];
    moleg = m[11];
    rules = m[12];
    precq = m[13];
    kciq = m[14];
    pfind = m[15];
    ccnews = m[16];
    verify = m[17];
    bulk = m[18];
    write = m[19];
  }).catch((e) => { restP = null; throw e; });
  return restP;
}

const $ = (s, r = document) => r.querySelector(s);
// the characters that turn the direction of the text around (a file named '\u202Efdp.exe' shows as 'exe.pdf'): never shown
const unbidi = (s) => String(s ?? '').replace(/[\u202A-\u202E\u2066-\u2069]/g, '');
const esc = (s) => unbidi(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeHref = (u) => (/^https?:\/\//i.test(String(u || '')) ? esc(u) : '#');   // an address from outside: http(s) only, escaped
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const VERSION = (document.documentElement.dataset.v || 'dev');
// 오류 기록: what escaped the app on this device (a page error, a promise no one waited for), the last ERR_MAX of them, with
// the time, the place (file:line) and the version. Kept in this browser only ('shelf:errs': gone with the rest at sign-out),
// never sent anywhere; 설정 › 오류 기록 shows them and copies them as text. (Errors a part of the app catches on purpose —
// no connection, a server not answering — never reach here.)
const ERR_KEY = 'shelf:errs', ERR_MAX = 50;
const errList = () => { try { const l = JSON.parse(localStorage.getItem(ERR_KEY) || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return []; } };
function errNote(kind, err, file, line, col) {
  try {
    const msg = String((err && (err.stack ? String(err.message || err) : err.message)) || err || '').slice(0, 300) || '(내용 없음)';
    let at = String(file || '');
    if (!at && err && err.stack) at = (/(https?:\/\/[^\s)]+?):(\d+):(\d+)/.exec(String(err.stack)) || [])[0] || '';
    if (at && !file && /:(\d+):(\d+)$/.test(at)) { const m = /^(.*):(\d+):(\d+)$/.exec(at); at = m[1]; line = +m[2]; col = +m[3]; }
    if (at && !at.startsWith(location.origin)) return;   // (a browser extension's script: not this app's)
    at = at ? at.replace(/^.*\//, '').replace(/\?.*$/, '') + (line ? ':' + line + (col ? ':' + col : '') : '') : '';
    const l = errList(), last = l[l.length - 1];
    if (last && last.m === msg && last.at === at && last.k === kind) { last.n = (last.n || 1) + 1; last.t = Date.now(); }
    else l.push({ t: Date.now(), k: kind, m: msg, at, v: VERSION });
    localStorage.setItem(ERR_KEY, JSON.stringify(l.slice(-ERR_MAX)));
  } catch (e) { /* storage full or blocked: not kept */ }
}
window.addEventListener('error', (e) => {
  if (!e || (e.message && /^ResizeObserver loop/.test(e.message))) return;   // (the browser's note on a skipped layout: harmless)
  if (!e.error && !e.message) return;   // (a missing image or script: the load error of an element, not the app's)
  errNote('오류', e.error || e.message, e.filename, e.lineno, e.colno);
});
window.addEventListener('unhandledrejection', (e) => errNote('처리되지 않은 약속', e && e.reason));
// no answer, said as it is (the same words everywhere): this device has no internet — '인터넷에 연결되면 …' — or it has, and
// the 책장 server did not answer — '책장 서버에 닿지 않습니다 · 잠시 뒤 다시 …' (the line at the top says the same)
const noNet = () => navigator.onLine === false;
const unreached = (then, again = '해 주세요') => (noNet() ? `인터넷에 연결되면 ${then}` : `책장 서버에 닿지 않습니다 · 잠시 뒤 다시 ${again}`);
const offline = (e) => !!e && (e.code === 'offline' || api.isOffline(e));

const S = {
  index: { folders: [], files: [] },
  state: { files: {} },
  view: { kind: 'home', folder: null },
  tabs: [],          // papers open as tabs on this device: { id, page, y, zoom, at }
  sort: 'added', q: '', select: null, prefs: {},
  lq: '', cq: '',    // what 법령 (lq) and 판례 (cq) were asked: two screens, each with its own question
  uploads: [], reader: null, readerId: null,
  cached: new Set(),
  info: {},          // where each paper was published: id -> { journal, society, issue, date } or null
};

const I = {
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  home: '<svg viewBox="0 0 24 24"><path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1z"/></svg>',
  memo: '<svg viewBox="0 0 24 24"><path d="M5 4h14v12l-5 5H5zM14 21v-5h5M8 9h8M8 13h5"/></svg>',
  clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/></svg>',
  tabs: '<svg viewBox="0 0 24 24"><rect x="3.5" y="7" width="13" height="13" rx="2"/><path d="M7.5 4h11a2 2 0 0 1 2 2v11"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
  gear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  folder: '<svg viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
  newfolder: '<svg viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M12 11v5M9.5 13.5h5"/></svg>',
  more: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>',
  search: '<svg viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L20 20"/></svg>',
  menu: '<svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
  up: '<svg viewBox="0 0 24 24"><path d="M12 19V5M6 11l6-6 6 6"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7"/></svg>',
  sort: '<svg viewBox="0 0 24 24"><path d="M7 4v16M3 16l4 4 4-4M17 20V4M13 8l4-4 4 4"/></svg>',
  select: '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8.5 12.5l2.5 2.5 4.5-5"/></svg>',
  close: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
  papers: '<svg viewBox="0 0 24 24"><path d="M13 3H6.5A1.5 1.5 0 0 0 5 4.5v15A1.5 1.5 0 0 0 6.5 21H11"/><path d="M13 3l5 5v3"/><path d="M13 3v5h5"/><circle cx="15.5" cy="16" r="3.2"/><path d="M17.9 18.4L20.5 21"/></svg>',
  // 판례: a gavel · 법령: a bound code with its lines
  gavel: '<svg viewBox="0 0 24 24"><path d="M9.5 7.5l5-5 7 7-5 5z"/><path d="M13 11l-8.5 8.5"/><path d="M13.5 21h7.5"/></svg>',
  code: '<svg viewBox="0 0 24 24"><path d="M5 19.5v-15A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5a1.5 1.5 0 0 0 1.5 1.5H19"/><path d="M9 7.5h6M9 11h6"/></svg>',
  cloud: '<svg viewBox="0 0 24 24"><path d="M7 18a4.5 4.5 0 0 1-.6-9 6 6 0 0 1 11.3 1.6A3.8 3.8 0 0 1 17 18z"/></svg>',
  device: '<svg viewBox="0 0 24 24"><path d="M7 18a4.5 4.5 0 0 1-.6-9 6 6 0 0 1 11.3 1.6A3.8 3.8 0 0 1 17 18z"/><path d="M9.5 13.5l2 2 3.5-4"/></svg>',
  pdf: '<svg viewBox="0 0 24 24"><path d="M6 3h9l4 4v13a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z"/><path d="M14 3v5h5"/></svg>',
  eyeOff: '<svg viewBox="0 0 24 24"><path d="M3.5 12s3.1-5.5 8.5-5.5c1.6 0 3 .5 4.2 1.2M20.5 12s-3.1 5.5-8.5 5.5c-1.6 0-3-.5-4.2-1.2"/><path d="M9.9 14.1a3 3 0 0 1 4.2-4.2"/><path d="M4.5 19.5l15-15"/></svg>',
  // 즐겨찾기: a bookmark (★ is the shelf's own marks), filled when kept
  bookmark: '<svg viewBox="0 0 24 24"><path d="M7 3.5h10a1 1 0 0 1 1 1v16l-6-4.3-6 4.3v-16a1 1 0 0 1 1-1z"/></svg>',
  eye: '<svg viewBox="0 0 24 24"><path d="M3 12s3.3-6 9-6 9 6 9 6-3.3 6-9 6-9-6-9-6z"/><circle cx="12" cy="12" r="2.8"/></svg>',
  bell: '<svg viewBox="0 0 24 24"><path d="M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 1.5H5z"/><path d="M10 20.5a2 2 0 0 0 4 0"/></svg>',
  // 다듬기: a fountain pen's nib (its slit and breather hole) drawing a proofreader's wavy mark under a line — the owner's
  // own text set right, not written for them (no sparkle); the pencil stays for 이름 바꾸기
  polish: '<svg viewBox="0 0 24 24"><path d="M13.2 15.6L8.9 11.2l4.2-7.7 5.6 5.6z"/><path d="M13.2 15.6l2.6-3.6"/><circle cx="14.6" cy="10.3" r="1.25"/><path d="M3 20.4q1.6-1.7 3.2 0t3.2 0 3.2 0 3.2 0 3.2 0"/></svg>',
};

// the five menus, in this order everywhere (the rail, the iPad's top bar, the phone's bar at the foot): four kinds of sources,
// then the one that works on the owner's own text. (다듬기's view is still 'write' inside: saved state and #write links live on)
// the app's name: the 연구실 and its number (config.js), e.g. '연구실 1502호'
const ROOM = String((globalThis.SHELF_CONFIG && globalThis.SHELF_CONFIG.room) || '').replace(/[^0-9A-Za-z-]/g, '').slice(0, 8);
// (config.js may name it outright — room '0608' is 연구실 608호 — and say that its first visitor sets its PIN: firstPin)
const CONFIG_NAME = String((globalThis.SHELF_CONFIG && globalThis.SHELF_CONFIG.name) || '').slice(0, 30);
const APP_NAME = CONFIG_NAME || (ROOM ? `연구실 ${ROOM}호` : '연구실');
const FIRST_PIN = !!(globalThis.SHELF_CONFIG && globalThis.SHELF_CONFIG.firstPin);
// (kci: this room has 1502호's own KCI view — its topics, the full-text filter of 즐겨찾기, papers set aside still found by a
// search)
const LOCAL_KCI = !!(globalThis.SHELF_CONFIG && globalThis.SHELF_CONFIG.kci);
// 다듬기 is put away (the owner's word, 2026. 12. 8.): its tab, its #write link and the reader's '다듬기' button are gone; its code
// and the history kept on the server stay, so WRITE_ON brings it all back
const WRITE_ON = false;
const VIEWS = [['home', 'home', '책장'], ['papers', 'papers', '논문'], ['cases', 'gavel', '판례'], ['law', 'code', '법령'], ['memos','memo','메모'], ...(WRITE_ON ? [['write', 'polish', '다듬기']] : [])];
// 자료 검색: 논문 · 판례 · 법령 under one menu at a phone's foot (책장 · 자료 검색), each screen as it was with a switch over
// its search box (논문 | 판례 | 법령) that takes what is typed along; a wider screen keeps the three menus side by side.
// The menu opens the one last used (kept in this browser), 논문 the first time.
const SRC = [['papers', '논문'], ['cases', '판례'], ['law', '법령']];
const isSrc = (k) => k === 'papers' || k === 'cases' || k === 'law';
const TABS = [['home', 'home', '책장'], ['find', 'search', '자료 검색'], ['memos','memo','메모'], ...(WRITE_ON ? [['write', 'polish', '다듬기']] : [])];
let srcLast = (() => { try { const k = localStorage.getItem('shelf.src'); return isSrc(k) ? k : 'papers'; } catch (e) { return 'papers'; } })();
const noteSrc = (k) => { if (!isSrc(k) || k === srcLast) return; srcLast = k; try { localStorage.setItem('shelf.src', k); } catch (e) { /* this visit only */ } };
const srcSwitch = (mode) => `<div class="src-sw" role="group" aria-label="자료 종류">${SRC.map(([k, t]) => `<button type="button" data-src="${k}"${k === mode ? ' class="on" aria-current="true"' : ''}>${t}</button>`).join('')}</div>`;

// Signing out wipes what this device keeps. What has not reached the server yet is sent first (marks, reading places, shelf
// changes, and the 연구 메모 when their sync is on); whatever still could not go (no connection, a server not answering) is
// named before it is lost, and the sign-out can be put off. One sign-out at a time: a second tap while the first is sending
// does nothing.
let signingOut = false;
// the 연구 메모 sync, when it is on here: one round to the end (a round already running is waited for). true: nothing left.
async function notebookSettled() {
  if (!notebookState?.enabled) return true;
  for (let n = 0; n < 3; n++) {
    for (let w = 0; notebookBusy && w < 200; w++) await new Promise((ok) => setTimeout(ok, 200));
    if (notebookBusy) return false;
    clearTimeout(notebookTimer);
    notebookAgain = false; notebookStatus = '';
    await syncNotebook();
    if (!notebookAgain) return notebookStatus === '동기화 완료';
  }
  return false;
}
// what is still only here, in words ('' when nothing is); left === null: the count itself could not be read
function unsentWords(left, places) {
  if (!left) return '';
  return [left.marks ? `논문 ${left.marks}편의 표시` : '', places ? `읽던 위치 ${places}편` : '', left.ops ? `책장 변경 ${left.ops}건` : ''].filter(Boolean).join(', ');
}
// what a sign-out leaves on this device: the 연구 메모 and the 근거함, with where their sync stands (they are kept on the
// room's server too, and come back with the next sign-in here — the owner's choice, 2026-12)
const KEPT_AT_SIGNOUT = /^(?:reading-memos|notebook-sync|evidence:v1|evidence-sync):/;
async function signOutHere() {
  if (signingOut) return;
  if (!(await confirmBox('로그아웃', '이 기기에서 로그아웃하면 받아 둔 파일과 표시 사본 등 이 기기의 연구실 데이터가 지워집니다. 연구 메모와 근거함은 이 기기와 연구실 서버에 남습니다.', '로그아웃', true))) return;
  if (signingOut) return;
  signingOut = true;
  try {
    toast('로그아웃 전에 서버에 올리지 않은 변경을 올리는 중입니다…', 120000);
    await syncMarksAll(); await pushState(); await flushOps();
    await notebookSettled();   // (연구 메모: sent first when they can be; what is not stays here all the same)
    const left = await store.unsent().catch(() => null);
    hideToast();
    const what = unsentWords(left, stateDirty.size);
    if (!left || what) {
      const text = left ? `${what}: 서버에 올라가지 않아 이 기기에만 있습니다. 지금 로그아웃하면 사라집니다. 인터넷에 연결한 뒤 다시 로그아웃하면 먼저 올려 둡니다.`
        : '서버에 올리지 못한 변경이 있는지 확인하지 못했습니다. 지금 로그아웃하면 이 기기에만 있던 변경은 사라질 수 있습니다.';
      if (!(await confirmBox('아직 올리지 못한 변경', text, '그래도 로그아웃', true))) return;
    }
    clearTimeout(notebookTimer);notebookState=null;
    await api.logout();
    clearTimeout(evidenceTimer);
    for (const s of ['files', 'thumbs', 'texts', 'marks']) await store.clear(s).catch(() => {});
    const kv = await store.keys('kv').catch(() => null);
    if (kv) await Promise.all(kv.filter((k) => !KEPT_AT_SIGNOUT.test(String(k))).map((k) => store.del('kv', k).catch(() => {})));
    else await store.clear('kv').catch(() => {});   // (the keys could not be read: everything, as before)
    store.wipeLocal();
    location.reload();
  } finally { signingOut = false; }
}

/* ================= start ================= */
// the first screen is up (sign-in, the shelf, or a notice): index.html's watchdog stands down (it offers a fresh load after 12 s)
const booted = () => { try { if (window.__shelfUp) window.__shelfUp(); } catch (e) { /* no watchdog */ } };
function bootFail(e) { console.error(e); booted(); if (lockClose) lockClose(); document.body.innerHTML = `<div class="gate"><div class="gate-card"><h1 class="brand-big">${esc(APP_NAME)}</h1><p class="gate-s">문제가 생겼습니다. 다시 열어 주세요.</p></div></div>`; }
async function boot() {
  document.documentElement.classList.toggle('touch', matchMedia('(pointer: coarse)').matches);
  api.setSignedOutHandler(() => showLogin('다른 곳에서 이 기기를 로그아웃했습니다. 비밀번호를 다시 넣어 주세요.'));
  // (the server answers again: what waited for it goes now — the library's changes, the marks, the reading places — not only
  // at the next switch back to the app)
  api.setReachHandler((ok) => { renderOffline(); if (ok && syncOn) { flushOps(); syncMarksAll(); pushState(); } });
  S.prefs = (await store.get('kv', 'prefs').catch(() => null)) || {};
  await api.loadToken();
  if (!api.base()) { showSetup(); return; }
  if (!api.hasToken()) { if (FIRST_PIN) await firstGate(); else showLogin(); return; }
  wireLock();
  if (lockAfter() !== 'off') { showLock({ onOpen: () => { libStarting = true; startLibrary().catch(bootFail).finally(() => { libStarting = false; }); } }); return; }
  await startLibrary();
}

function deviceName() {
  const u = navigator.userAgent;
  if (/iPad/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1)) return '아이패드';
  if (/iPhone/.test(u)) return '아이폰';
  if (/Android/.test(u)) return /Mobile/.test(u) ? '안드로이드 폰' : '안드로이드 태블릿';
  if (/Macintosh/.test(u)) return '맥';
  if (/Windows/.test(u)) return '윈도우 PC';
  return '컴퓨터';
}

function showSetup() {
  booted();
  document.body.innerHTML = `<div class="gate"><div class="gate-card"><h1 class="brand-big">${esc(APP_NAME)}</h1><p class="gate-s">책장 서버를 준비하고 있습니다.<br>준비가 끝나면 이 화면에서 바로 쓸 수 있습니다.</p></div></div>`;
}

/* ================= a 연구실 whose first visitor sets its PIN (config firstPin) =================
   Before the PIN is set, the server says so (/room: only whether one is set) and the first screen is 비밀번호 정하기: six
   digits, then the same six again; the server takes it only while none is set (two first visitors at once: one wins, the
   other is told and goes to the PIN screen). With no answer from the server, the PIN screen as usual. */
async function firstGate(message) {
  let set = true;
  try { set = (await api.roomStatus()).pin !== false; } catch (e) { /* no answer: the PIN screen, as usual */ }
  if (set) showLogin(message); else showPinSetup();
}
function showPinSetup() {
  clearTimeout(notebookTimer);notebookState=null;notebookReady=false;
  syncOn = false; clearTimeout(pullT); pullT = null;
  if (lockClose) lockClose(); lockSync = false; heldPin = null;
  booted();
  let pin = '', first = '', busy = false;
  document.body.innerHTML = `<div class="gate"><div class="gate-card" role="dialog" aria-label="${esc(APP_NAME)} 비밀번호 정하기">
    <h1 class="brand-big">${esc(APP_NAME)}</h1>
    <h2 class="gate-k">비밀번호 정하기</h2>
    <p class="gate-s" role="status">비밀번호로 쓸 숫자 6자리를 넣어 주세요</p>
    <div class="dots" aria-hidden="true">${'<i></i>'.repeat(6)}</div>
    <div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button data-d="${n}">${n}</button>`).join('')}<span></span><button data-d="0">0</button><button data-d="del" aria-label="지우기">←</button></div>
    <p class="gate-note gate-keep">이 비밀번호는 여기서 다시 찾을 수 없습니다. 잊지 않도록 안전한 곳에 적어 두세요.</p></div></div>`;
  const msg = $('.gate-s'), card = $('.gate-card');
  const draw = () => document.querySelectorAll('.dots i').forEach((d, i) => d.classList.toggle('on', i < pin.length));
  const say = (text, bad) => {
    msg.textContent = text;
    msg.classList.toggle('err', !!bad);
    if (bad) { msg.setAttribute('role', 'alert'); card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake'); } else msg.setAttribute('role', 'status');
  };
  const again = (text) => { pin = ''; first = ''; busy = false; draw(); say(text, true); };
  const press = async (k) => {
    if (busy) return;
    loadRest().catch(() => {});   // (the shelf's modules, fetched while the PIN is typed)
    if (k === 'del') pin = pin.slice(0, -1); else if (pin.length < 6) pin += k;
    if (msg.classList.contains('err') && pin.length === 1) msg.classList.remove('err');
    draw();
    if (pin.length < 6) return;
    if (!first) { first = pin; pin = ''; setTimeout(draw, 160); say('확인을 위해 한 번 더 넣어 주세요'); return; }
    if (pin !== first) { again('두 번 넣은 번호가 다릅니다 · 처음부터 다시 넣어 주세요'); return; }
    busy = true; say('정하는 중…');
    try {
      await api.setupPin(pin, deviceName(), lockAfter() !== 'off');
      keepVerifier(pin).catch(() => {});
      wireLock();
      await startLibrary();
    } catch (e) {
      if (e.code === 'weak_pin') again('누구나 짐작할 수 있는 번호입니다 · 다른 6자리로 정해 주세요');
      else if (e.code === 'bad_pin') again('숫자 6자리로 정해 주세요');
      else if (e.code === 'pin_set') { busy = false; showLogin('방금 다른 곳에서 비밀번호가 정해졌습니다. 그 비밀번호를 넣어 주세요.'); }
      else if (api.isOffline(e)) again(navigator.onLine ? '책장 서버에 아직 연결할 수 없습니다 · 잠시 뒤에 다시 해 주세요' : '인터넷에 연결되어 있지 않습니다');
      else again('지금은 정할 수 없습니다 · 잠시 뒤에 다시 해 주세요');
    }
  };
  $('.pad').onclick = (e) => { const b = e.target.closest('[data-d]'); if (b) press(b.dataset.d); };
  document.onkeydown = (e) => { if (/^\d$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('del'); };
}

/* ================= sign-in ================= */
function showLogin(message) {
  clearTimeout(notebookTimer);notebookState=null;notebookReady=false;
  syncOn = false; clearTimeout(pullT); pullT = null;   // nothing goes to the server until the PIN is in
  if (lockClose) lockClose(); lockSync = false; heldPin = null; if (message) dropVerifier();   // (signed out from elsewhere: nothing of the PIN stays)
  if (S.reader) { S.reader.destroy(); S.reader = null; }
  booted();
  let pin = '', busy = false;
  document.body.innerHTML = `<div class="gate"><div class="gate-card" role="dialog" aria-label="${esc(APP_NAME)} 로그인">
    <h1 class="brand-big">${esc(APP_NAME)}</h1>
    <p class="gate-s">${esc(message || '비밀번호 6자리를 넣어 주세요')}</p>
    <div class="dots" aria-hidden="true">${'<i></i>'.repeat(6)}</div>
    <div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button data-d="${n}">${n}</button>`).join('')}<span></span><button data-d="0">0</button><button data-d="del" aria-label="지우기">←</button></div>
    <p class="gate-note gate-keep">앱을 열 때마다 비밀번호를 묻습니다 · 설정에서 바꿀 수 있습니다</p></div></div>`;
  const msg = $('.gate-s'), card = $('.gate-card');
  const draw = () => document.querySelectorAll('.dots i').forEach((d, i) => d.classList.toggle('on', i < pin.length));
  const press = async (k) => {
    if (busy) return;
    loadRest().catch(() => {});   // (the shelf's modules, fetched while the PIN is typed)
    if (k === 'del') pin = pin.slice(0, -1); else if (pin.length < 6) pin += k;
    if (msg.classList.contains('err') && pin.length === 1) { msg.classList.remove('err'); msg.removeAttribute('role'); }   // (typing again: the line goes back to its hint colour, its words stay)
    draw();
    if (pin.length < 6) return;
    busy = true; msg.classList.remove('err'); msg.textContent = '확인하는 중…';
    try {
      await api.login(pin, deviceName(), lockAfter() !== 'off');
      keepVerifier(pin).catch(() => {});
      wireLock();
      await startLibrary();
    } catch (e) {
      pin = ''; draw(); busy = false;
      card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake');
      const wait = () => { const m = Math.max(1, Math.ceil(((e.until || Date.now()) - Date.now()) / 60000)); return m >= 60 ? '1시간' : m + '분'; };
      msg.classList.add('err'); msg.setAttribute('role', 'alert');   // (said in the danger colour, with the shake — not as the grey hint)
      if (e.code === 'pin') msg.textContent = `비밀번호가 다릅니다${e.left != null ? ` · ${e.left}번 남음` : ''}`;
      else if (e.code === 'locked' && e.slow) msg.textContent = '시도가 많습니다 · 1분 뒤 다시 넣어 주세요';
      else if (e.code === 'locked') msg.textContent = `여러 번 틀렸습니다 · ${wait()} 뒤 다시 넣어 주세요`;
      else if (e.code === 'no_pin' && FIRST_PIN) { showPinSetup(); return; }   // (no PIN set yet: the first visitor sets it)
      else if (api.isOffline(e)) msg.textContent = navigator.onLine ? '책장 서버에 아직 연결할 수 없습니다. 잠시 뒤에 다시 해 주세요.' : '인터넷에 연결되어 있지 않습니다';
      else msg.textContent = '지금은 로그인할 수 없습니다. 잠시 뒤에 다시 해 주세요.';
    }
  };
  $('.pad').onclick = (e) => { const b = e.target.closest('[data-d]'); if (b) press(b.dataset.d); };
  document.onkeydown = (e) => { if (/^\d$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('del'); };
}

/* ================= 열 때마다 비밀번호 (this device) =================
   The PIN is asked when the app is opened, and when it comes back after a while away (설정: 바로 · 1분 · 5분 · 30분 · 묻지 않음).
   The server checks it (/api/unlock, under the sign-in limits) and keeps the device out without it past 12 hours. With no
   connection the PIN is checked against a salted PBKDF2 digest kept on this device at the last check made online (only
   what is kept here can be read then), and sent to the server, from memory only, once the connection is back.
   (The digest is kept only while the lock is on; it goes when the lock is turned off or the device is signed out, and
   after LOCAL_TRIES wrong PINs offline — then the device opens only online again. A six-digit PIN cannot be made safe
   against someone who copies the device's storage and tries every PIN on it: that is the price of opening offline.) */
const LOCK_OPTS = [['0', '바로'], ['1', '1분'], ['5', '5분'], ['30', '30분'], ['off', '묻지 않음']];
const lockAfter = () => { const v = S.prefs && S.prefs.lockAfter; return LOCK_OPTS.some(([k]) => k === v) ? v : '1'; };
let lockShown = false, hiddenAt = 0, heldPin = null, lockWired = false, lockSync = false, lockClose = null, libStarting = false, heldSend = null, heldRetry = 0;
const PBKDF2_IT = 310000, LOCAL_TRIES = 5;
const dropVerifier = () => store.del('kv', 'lockv').catch(() => {});
async function pinDigest(pin, salt, it = PBKDF2_IT) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const b = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: it }, k, 256);
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
async function keepVerifier(pin) {
  if (lockAfter() === 'off') { await dropVerifier(); await store.put('kv', 'lockvGone', Date.now()).catch(() => {}); return; }
  const salt = crypto.getRandomValues(new Uint8Array(16));
  await store.put('kv', 'lockv', { salt: [...salt], it: PBKDF2_IT, h: await pinDigest(pin, salt), miss: 0 });
  await store.del('kv', 'lockvGone').catch(() => {});
}
async function checkLocal(pin) {   // true / false, or null when nothing is kept here yet
  const v = await store.get('kv', 'lockv').catch(() => null);
  if (!v || !Array.isArray(v.salt) || typeof v.h !== 'string') return null;
  const ok = (await pinDigest(pin, new Uint8Array(v.salt), v.it || PBKDF2_IT)) === v.h;
  if (ok) { if (v.miss) await store.put('kv', 'lockv', { ...v, miss: 0 }).catch(() => {}); return true; }
  const miss = (v.miss || 0) + 1;
  if (miss >= LOCAL_TRIES) { await dropVerifier(); await store.put('kv', 'lockvGone', Date.now()).catch(() => {}); return 'gone'; }
  await store.put('kv', 'lockv', { ...v, miss }).catch(() => {});
  return false;
}
// a PIN taken offline goes to the server as soon as it answers again (then it is forgotten)
function sendHeldPin() {
  if (!heldPin || !navigator.onLine || Date.now() < heldRetry) return Promise.resolve();
  if (!heldSend) heldSend = sendHeld().finally(() => { heldSend = null; });   // (one at a time: several 423s at once send it once)
  return heldSend;
}
async function sendHeld() {
  const pin = heldPin;
  try { await api.unlock(pin, lockAfter() !== 'off'); if (heldPin === pin) heldPin = null; keepVerifier(pin).catch(() => {}); }
  catch (e) {
    if (isOfflineErr(e) || e.code === 'auth') return;   // (no answer yet: again when the connection is back; signed out: the sign-in is up)
    if (e.code === 'locked') { heldRetry = Math.max(Date.now() + 60e3, e.until || 0); return; }   // (tries refused for a while — someone else's wrong ones from this address: kept, sent after)
    if (heldPin === pin) heldPin = null;
    showLock({ message: e.code === 'pin' ? '비밀번호를 다시 넣어 주세요' : '비밀번호를 한 번 더 넣어 주세요' });
  }
}
const isOfflineErr = (e) => !e || e.name === 'AbortError' || api.isOffline(e) || (e.status >= 500 && e.status < 600) || e.status === 404;   // (404: a server not yet updated)
function wireLock() {
  if (lockWired) return;
  lockWired = true;
  api.setLockedHandler(() => { if (heldPin) sendHeldPin(); else showLock({ message: '오래 열어 두어 다시 잠갔습니다' }); });
  window.addEventListener('online', () => sendHeldPin());
  const away = () => { if (!hiddenAt) hiddenAt = Date.now(); if (lockAfter() === '0' && api.hasToken() && !libStarting && !document.querySelector('.gate:not(.boot):not(.lock-gate)')) showLock(); };
  const back = () => {
    const was = hiddenAt; hiddenAt = 0;
    const a = lockAfter();
    if (!was || a === 'off' || a === '0' || !api.hasToken() || libStarting || document.querySelector('.gate:not(.boot):not(.lock-gate)')) return;
    if (Date.now() - was >= Number(a) * 60e3) showLock();
  };
  // (registered before the shelf's own: a return that locks is seen first, so nothing is asked of the server meanwhile)
  document.addEventListener('visibilitychange', () => { if (document.hidden) away(); else back(); });
  window.addEventListener('pagehide', away);
  window.addEventListener('pageshow', (e) => { if (e.persisted) back(); });
}
// the lock: over whatever is open (a paper stays where it was); opts.onOpen runs once it is opened (at the start: the shelf)
function showLock(opts = {}) {
  if (lockShown && !document.querySelector('.lock-wrap') && lockClose) lockClose();   // (gone with a redraw of the whole page: shown again)
  if (lockShown) { const m = document.querySelector('.lock-gate .gate-s'); if (m && opts.message && !m.classList.contains('err')) m.textContent = opts.message; return; }
  lockShown = true; booted();
  const evidenceDialog = document.querySelector('.ev-dialog[open]');
  evidenceDialog?.close();
  if (syncOn) { lockSync = true; syncOn = false; clearTimeout(pullT); pullT = null; }
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  let pin = '', busy = false;
  const w = el('div', 'lock-wrap', `<div class="gate lock-gate"><div class="gate-card" role="dialog" aria-modal="true" aria-label="${esc(APP_NAME)} 잠금">
    <h1 class="brand-big">${esc(APP_NAME)}</h1>
    <p class="gate-s">${esc(opts.message || '비밀번호 6자리를 넣어 주세요')}</p>
    <div class="dots" aria-hidden="true">${'<i></i>'.repeat(6)}</div>
    <div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button data-d="${n}">${n}</button>`).join('')}<span></span><button data-d="0">0</button><button data-d="del" aria-label="지우기">←</button></div>
    </div></div>`);
  // (what is under it can be neither reached nor selected: Tab, ⌘A ⌘C, a screen reader)
  const under = [...document.body.children].filter((x) => !x.inert);
  under.forEach((x) => { x.inert = true; });
  document.body.appendChild(w);
  const msg = $('.gate-s', w), card = $('.gate-card', w);
  const draw = () => w.querySelectorAll('.dots i').forEach((d, i) => d.classList.toggle('on', i < pin.length));
  const fail = (text) => {
    pin = ''; draw(); busy = false;
    card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake');
    msg.classList.add('err'); msg.setAttribute('role', 'alert'); msg.textContent = text;
  };
  lockClose = () => { lockShown = false; lockClose = null; window.removeEventListener('keydown', keys, true); w.remove(); under.forEach((x) => { x.inert = false; }); if (evidenceDialog?.isConnected) evidenceDialog.showModal(); };
  const open = () => {
    hiddenAt = 0;
    lockClose();
    queueNotebook(800);
    if (lockSync) { lockSync = false; syncOn = true; lastTouch = Date.now(); pullLoop(); flushOps(); pull(); }
    if (opts.onOpen) opts.onOpen();
  };
  const press = async (k) => {
    if (busy) return;
    loadRest().catch(() => {});   // (the shelf's modules, fetched while the PIN is typed)
    if (k === 'del') pin = pin.slice(0, -1); else if (pin.length < 6) pin += k;
    if (msg.classList.contains('err') && pin.length === 1) { msg.classList.remove('err'); msg.removeAttribute('role'); }
    draw();
    if (pin.length < 6) return;
    busy = true; msg.classList.remove('err'); msg.textContent = '확인하는 중…';
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 6000);
    try {
      await api.unlock(pin, lockAfter() !== 'off', ctl.signal);
      heldPin = null; keepVerifier(pin).catch(() => {});
      open(); return;
    } catch (e) {
      if (e.code === 'auth') { if (lockClose) lockClose(); return; }   // (signed out meanwhile: the sign-in screen is up)
      const wait = () => { const m = Math.max(1, Math.ceil(((e.until || Date.now()) - Date.now()) / 60000)); return m >= 60 ? '1시간' : m + '분'; };
      if (e.code === 'pin') { fail(`비밀번호가 다릅니다${e.left != null ? ` · ${e.left}번 남음` : ''}`); return; }
      // (tries refused for a while at this address: the digest kept here, if any — its own five tries — else wait)
      if (e.code === 'locked') {
        if ((await checkLocal(pin).catch(() => null)) === true) { heldPin = pin; heldRetry = Math.max(Date.now() + 60e3, e.until || 0); open(); return; }
        fail(e.slow ? '시도가 많습니다 · 1분 뒤 다시 넣어 주세요' : `여러 번 틀렸습니다 · ${wait()} 뒤 다시 넣어 주세요`); return;
      }
      // no answer (offline, the server down, too slow): the digest kept here
      if (!isOfflineErr(e)) { fail('지금은 확인할 수 없습니다 · 잠시 뒤 다시 넣어 주세요'); return; }
      const had = await store.get('kv', 'lockv').catch(() => null);
      const l = await checkLocal(pin).catch(() => null);
      if (l === true) { heldPin = pin; open(); return; }
      if (l === false) { fail('비밀번호가 다릅니다'); return; }
      if (l === 'gone') { fail('여러 번 틀렸습니다 · 이제 인터넷에 연결되어야 열 수 있습니다'); return; }
      // nothing kept here: a device signed in before the lock came (2026-12) has no digest yet — it opens as it did before
      // the lock, and the PIN goes to the server once it answers (a wrong one locks it again then); after a digest was
      // dropped for wrong PINs (had: a mark of it is kept), only online
      if (!had && !(await store.get('kv', 'lockvGone').catch(() => null))) { heldPin = pin; open(); return; }
      fail(navigator.onLine ? '책장 서버에 연결할 수 없습니다 · 잠시 뒤 다시 넣어 주세요' : '인터넷에 연결되어 있지 않습니다 · 인터넷에 연결되어야 열 수 있습니다');
    } finally { clearTimeout(timer); }
  };
  $('.pad', w).onclick = (e) => { const b = e.target.closest('[data-d]'); if (b) press(b.dataset.d); };
  const keys = (e) => { e.stopPropagation(); if (e.metaKey || e.ctrlKey || e.altKey) { if (/^[acfpsx]$/i.test(e.key)) e.preventDefault(); return; } e.preventDefault(); if (/^\d$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('del'); };
  window.addEventListener('keydown', keys, true);
}
// 설정: 잠금 끄기 asks the PIN (the server turns the mode off only with it); anything else is this device's own setting
function lockOffSheet(done) {
  let pin = '', busy = false;
  const box = sheet(`<h2>잠금 끄기</h2><p class="sheet-p">이 기기에서 더는 비밀번호를 묻지 않습니다. 확인을 위해 비밀번호를 넣어 주세요.</p>
    <p class="gate-s lk-msg"></p><div class="dots lk-dots" aria-hidden="true">${'<i></i>'.repeat(6)}</div>
    <div class="pad lk-pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button data-d="${n}">${n}</button>`).join('')}<span></span><button data-d="0">0</button><button data-d="del" aria-label="지우기">←</button></div>`);
  const msg = $('.lk-msg', box);
  const draw = () => box.querySelectorAll('.lk-dots i').forEach((d, i) => d.classList.toggle('on', i < pin.length));
  let ok = false;
  const press = async (k) => {
    if (busy) return;
    if (k === 'del') pin = pin.slice(0, -1); else if (pin.length < 6) pin += k;
    draw(); if (pin.length < 6) return;
    busy = true; msg.classList.remove('err'); msg.textContent = '확인하는 중…';
    try { await api.unlock(pin, false); ok = true; heldPin = null; await dropVerifier(); store.put('kv', 'lockvGone', Date.now()).catch(() => {}); closeSheet(); }
    catch (e) {
      pin = ''; draw(); busy = false; msg.classList.add('err');
      msg.textContent = e.code === 'pin' ? `비밀번호가 다릅니다${e.left != null ? ` · ${e.left}번 남음` : ''}` : e.code === 'locked' ? '여러 번 틀렸습니다 · 잠시 뒤 다시 해 주세요' : '인터넷에 연결되어 있어야 끌 수 있습니다';
    }
  };
  $('.lk-pad', box).onclick = (e) => { const b = e.target.closest('[data-d]'); if (b) press(b.dataset.d); };
  const wrap = box.closest('.sheet-wrap');
  new MutationObserver((_, o) => { if (!wrap.isConnected) { o.disconnect(); done(ok); } }).observe(document.body, { childList: true });
}

/* ================= library ================= */
async function startLibrary() {
  document.onkeydown = null;
  await loadRest();
  { const up = migratePrefs(S.prefs); if (up) { S.prefs = up; store.put('kv', 'prefs', S.prefs).catch(() => {}); } }   // (once: 여백 맞춤 on by default — reader.js)
  store.persist();
  const kept = await store.get('kv', 'index').catch(() => null);
  S.index = kept || S.index;
  S.indexKnown = !!kept; S.indexSrc = kept ? 'store' : '';   // (a new device: the shelf is not known until the server says)
  if (kept) noteLastN();
  S.state = (await store.get('kv', 'state')) || S.state;
  restorePositions();
  S.cached = new Set(await store.keys('files').catch(() => []));
  S.info = (await store.get('kv', 'paperInfo2').catch(() => null)) || {};   // (2: this engine's lines; an older engine's, kept as paperInfo, are not taken again)
  texted = new Set((await store.keys('texts').catch(() => [])).map(String));
  infoAsked = (await store.get('kv', 'paperInfoAsked').catch(() => null)) || {};
  citedY = (await store.get('kv', 'citedYears').catch(() => null)) || {};
  await loadTabs();
  await uiLoad();
  await favLoad();   // (논문's first screen lists the bookmarks from its first drawing)
  renderShell();
  notebookInit();
  queueEvidence(4000);
  laws.lawIndex();   // the names of every filed law, so a citation in a paper links to its law from the first page read
  render();
  booted();
  await refresh(true);
  flushOps();   // changes kept while offline (or signed out: a device signed in again) go out now
  syncMarksAll();
  pushState();
  if (!wired) {   // once per page, even after signing in again
    wired = true;
    window.addEventListener('online', async () => { if (!syncOn) return; queueNotebook(500); await flushOps(); refresh(); syncMarksAll(); pushState(); renderOffline(); });
    window.addEventListener('offline', () => { if (syncOn) renderOffline(); });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden || !syncOn) return;
      queueNotebook(800);lastTouch = Date.now(); if (!pullT) pullLoop();
      flushOps(); syncMarksAll(); pushState(); pull();
      if (Date.now() - (UI.pulled || 0) > 10 * 60e3) { UI.pulled = Date.now(); uiPull(); }
    });
    window.addEventListener('popstate', onPop);
  }
  if (lockShown) lockSync = true;   // (a lock came up while the shelf was opening: its sync starts when the lock is opened)
  else { syncOn = true; lastTouch = Date.now(); pullLoop(); }
  setTimeout(uiPull, 2500);   // (the marks' names and the articles watched, as the other devices left them)
  watchSoon(12000);            // (the articles watched: counted again once a day, idle, no paper open)
  citedLoad(); setTimeout(() => { const go = () => citedScan().catch(() => {}); if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 8000 }); else go(); }, 15000);
  setTimeout(() => fetchAllMarks(), 4000);
  ocrSoon(6000);
  setTimeout(() => fillPaperInfo(), 9000);
  setTimeout(seedPapers, 7000);
  setTimeout(async () => {   // once a day: which outside sources answer from here (the server keeps the answer, for fixing what is blocked)
    if (Date.now() - ((await store.get('kv', 'diagAt').catch(() => 0)) || 0) < 864e5 || !navigator.onLine) return;
    store.put('kv', 'diagAt', Date.now()); api.diagnose().catch(() => {});
  }, 20000);
  const m = /#r=([0-9a-f]{24})/.exec(location.hash);
  if (m && fileById(m[1])) openFile(m[1], { replace: true, resume: true });
  else {
    const h = /^#(law|cases|papers)(?:=(.*))?$/.exec(location.hash), f = /^#f=(.+)$/.exec(location.hash);
    let openNo = '';   // (#cases=2007헌마1001&open=2007헌마1001: the decision's sheet open over its screen)
    if (h) {
      let raw = h[2] || '';
      const om = /&open=([^&]*)$/.exec(raw); if (om) { openNo = unhash(om[1]); raw = raw.slice(0, om.index); }
      const v = unhash(raw);
      S.view = { kind: h[1], folder: null };
      if (h[1] === 'papers') S.pq = v;
      else if (h[1] === 'cases') S.cq = v;
      else if (caseLike(v)) { S.view.kind = 'cases'; S.cq = v; }   // a link from when 판례 and 법령 were one screen: a case is 판례's
      else S.lq = v;
      render();
    }
    else if (f && folderById(f[1])) { S.view = { kind: 'home', folder: f[1] }; render(); }
    else if (location.hash === '#memos') { S.view = { kind: 'memos', folder: null }; render(); }
    else if (location.hash === '#trash') { S.view = { kind: 'trash', folder: null }; render(); }
    else if (WRITE_ON && (location.hash === '#write' || location.hash === '#polish')) { S.view = { kind: 'write', folder: null }; render(); }   // (#polish: 다듬기 by its name)
    history.replaceState({ nav: navNow(), depth: 0 }, '', location.pathname + location.search + (navHash(navNow()) === '#' ? '' : navHash(navNow())));
    lastDepth = 0;
    if (openNo) { if (cases.caseQuery(openNo)) caseSheet(cases.caseQuery(openNo)); else if (laws.courtQuery(openNo)) courtSheet(openNo); }
  }
}

const syncTags = { lib: '', state: '', marks: '', marksId: '' };
let pullT = null, pulling = false, syncOn = false, wired = false;
let lastTouch = Date.now();
function pullLoop() {
  clearTimeout(pullT); pullT = null;
  if (!syncOn) return;
  const idle = Date.now() - lastTouch;
  if (idle > 15 * 60e3) return;   // asleep until someone touches the screen again
  pullT = setTimeout(async () => { await pull(); pullLoop(); }, idle > 3 * 60e3 ? 30000 : S.readerId ? 3000 : 8000);
}
function touched() {
  const asleep = !pullT;
  lastTouch = Date.now();
  if (asleep && syncOn && !document.hidden) { pull(); pullLoop(); }
}
['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach((ev) => document.addEventListener(ev, touched, { passive: true, capture: true }));
async function pull() {
  if (!syncOn || pulling || document.hidden || !navigator.onLine) return;
  pulling = true;
  try {
    const id = S.readerId || '';
    const r = await api.sync({ lib: syncTags.lib, state: syncTags.state, marks: id, mtag: id && id === syncTags.marksId ? syncTags.marks : '' });
    if (r.lib) {
      S.index = r.lib; applyPending(await store.get('kv', 'pendingOps')); await store.put('kv', 'index', S.index);
      S.indexKnown = true; S.indexSrc = 'server';
      if (S.reader) {
        renderUsage(); readerSync(); const f = fileById(S.readerId);
        noteGone();
        if (f && f.ocr && !S.reader.ocr) { const rd = S.reader; Promise.all([ocrData(f), textOf(f).catch(() => null)]).then(([d, t]) => { if (d) whenReaderIdle(rd, () => rd.setOcr(d.pages, t)); }).catch(() => {}); }
      } else renderBg();
      setTimeout(prefetch, 800); setTimeout(preparePending, 300); if (liveFiles().some(needsOcr)) ocrSoon();
    }
    if (r.libTag) syncTags.lib = r.libTag;
    if (r.state) { mergeState(r.state); await store.put('kv', 'state', S.state); if (!S.reader) renderBg(); }
    if (r.stateTag) syncTags.state = r.stateTag;
    if (id && r.marks && S.readerId === id) await takeMarks(id, r.marks.marks || [], r.marksTag);
    if (id && r.marksTag && S.readerId === id) { syncTags.marks = r.marksTag; syncTags.marksId = id; }
  } catch (e) { /* offline or busy: the next round */ } finally { pulling = false; }
}
// the paper being read went to the trash on another device (the library came from the server: pull, refresh, flushOps) —
// said once, with 되살리기; reading goes on. This device's own changes (doOps) are taken in quietly.
const isGone = (f) => !!f && (!!f.trashed || folderTrashed(f.folder));
let readerGone = false;
function noteGone(quiet) {
  if (!S.reader) return;
  const f = fileById(S.readerId), gone = isGone(f);
  if (gone && !readerGone && !quiet) toast('다른 기기에서 이 논문을 휴지통으로 옮겼습니다', 10000, f.trashed ? { label: '되살리기', fn: () => doOps([{ op: 'restoreFile', id: f.id }], '되살렸습니다') } : undefined);
  readerGone = gone;
}
// the open paper's ★△✕ (and its tabs' titles) as the shelf now has them: after a pull, a flush of what was kept offline, a
// change made here or on another device (drawn only when they differ)
let readerTabsSig = '';
function readerSync() {
  if (!S.reader) return;
  const f = fileById(S.readerId);
  if (f && (f.stars || 0) !== (S.reader.stars || 0)) S.reader.setStars(f.stars || 0);
  const ti = tabInfo(), sig = JSON.stringify(ti);
  if (sig !== readerTabsSig) { readerTabsSig = sig; S.reader.setTabs(ti); }
}
// marks from another device, merged with this device's own (nothing is dropped: each mark keeps its newest version)
function whenReaderIdle(rd, fn) {
  if (rd.dead || S.reader !== rd) return;
  if (rd.drag || rd.press || rd.two) { setTimeout(() => whenReaderIdle(rd, fn), 160); return; }
  fn();
}
async function takeMarks(id, remote, tag) {
  const rec = await store.updateMarks(id, old => ({
    ...old, marks: mergeMarks(remote, old?.marks || []),
    pending: !!old?.pending, tag: tag || old?.tag || ''
  }));
  marksCache = null;
  const rd = S.reader;
  if (rd && S.readerId === id) whenReaderIdle(rd, () => {
    const merged = mergeMarks(rec.marks, rd.allMarks);
    const active = new Set(rd.allMarks);
    if (merged.some(m => !active.has(m))) rd.setRemoteMarks(merged);
  });
  return rec;
}

let preparing = false;
async function preparePending() {
  if (preparing || !navigator.onLine || document.hidden) return;
  if (!liveFiles().some((f) => f.pending)) return;
  preparing = true;
  try {
    for (const f0 of liveFiles().filter((f) => f.pending)) {
      if (!navigator.onLine || document.hidden) break;
      const f = fileById(f0.id); if (!f || !f.pending) continue;
      const set = { pending: false };
      let doc = null;
      try { doc = await pdfkit.openBytes(await (await getBytes(f)).arrayBuffer()); }
      catch (e) { if (api.isOffline(e)) break; }   // a PDF that will not open: stop trying, it stays as it came
      if (doc) {
        set.pages = doc.numPages;
        let first = null, c = null;
        try {
          const p1 = (await pdfkit.pageItems(doc, 0)).page;
          const p2 = doc.numPages > 1 ? (await pdfkit.pageItems(doc, 1)).page : null;
          first = await nameFromBand(doc, p1, p2, naming.withFileName(naming.readFirstPages(p1, p2, await morePages(doc), await kci.names()), f.orig || f.name), f.orig || f.name);
          readings.set(f.id, first);
          // (named only when the name is sure — two witnesses; else it keeps its name and the catalogues are asked next: libraryInfo)
          c = await confirmOf(f, first);
          if (c && c.name && nameFree(f)) set.name = c.name + '.pdf';
        } catch (e) { /* keeps its name */ }
        try { const th = await pdfkit.thumbnail(doc); await api.putMeta(f.id, 'thumb', th, 'image/jpeg'); await store.put('thumbs', f.id, th); set.thumb = true; } catch (e) { /* no picture */ }
        try {
          const t = stampPaper(await pdfkit.textIndex(doc, A), paperOf(c && c.line)); notePaper(f.id, t);
          await api.putMeta(f.id, 'text', await pdfkit.gzipJSON(t), 'application/gzip'); await store.put('texts', f.id, t); set.text = true;
          const scan = (await pdfkit.picturePages(doc, t.pages).catch(() => [])).length; if (scan) set.scan = scan;
        } catch (e) { /* not searchable */ }
        doc.destroy();
      }
      try {
        const r = await api.ops([{ op: 'updateFile', id: f.id, set }]);
        S.index = r.index; applyPending(await store.get('kv', 'pendingOps')); await store.put('kv', 'index', S.index); syncTags.lib = '';
        if (set.scan) ocrSoon(1500);
        if (doc) { await confirmLater(f.id); libSoon(); }
        if (S.reader) { renderUsage(); readerSync(); } else renderBg();
      } catch (e) { break; }
    }
  } finally { preparing = false; }
}

async function loadTabs() { S.lastPair = await store.get('kv','lastPair').catch(()=>null); try { S.tabs = (await store.get('kv', 'tabs')) || []; } catch (e) { S.tabs = []; } }

async function refresh(first) {
  try {
    const [idx, st] = await Promise.all([api.library(), api.getState()]);
    S.index = idx; applyPending(await store.get('kv', 'pendingOps')); await store.put('kv', 'index', S.index); noteGone();
    const was = S.indexKnown; S.indexKnown = true; S.indexSrc = 'server'; noteLastN();
    mergeState(st); await store.put('kv', 'state', S.state);
    if (S.reader) { renderUsage(); readerSync(); } else if (!was) render(); else renderBg();
    setTimeout(prefetch, 1500); setTimeout(preparePending, 600);
  } catch (e) {
    if (first && !api.isOffline(e) && e.code !== 'auth') toast('책장을 불러오지 못했습니다. 잠시 뒤에 다시 시도합니다.');
    // (no answer on a device that had no shelf yet: the grey rows give way to a line that says so — not to '비어 있습니다')
    if (!S.indexKnown) { S.indexKnown = true; if (!S.reader) render(); }
  }
  renderOffline();
}

function mergeState(st) {
  for (const [id, v] of Object.entries((st && st.files) || {})) {
    const cur = S.state.files[id];
    if (!cur || v.at > cur.at) {
      S.state.files[id] = v;
      if (stateDirty.delete(id)) S.state.pending = [...stateDirty];
    }
  }
}

const liveFiles = () => S.index.files.filter((f) => !f.trashed && !folderTrashed(f.folder));
function folderTrashed(id) {
  let f = folderById(id), guard = 0;
  while (f && guard++ < 100) { if (f.trashed) return true; f = folderById(f.parent); }
  return false;
}
const fileById = (id) => S.index.files.find((f) => f.id === id);
const folderById = (id) => (id ? S.index.folders.find((f) => f.id === id) : null);
const childFolders = (id) => S.index.folders.filter((f) => (f.parent ?? null) === (id ?? null) && !f.trashed).sort((a, b) => a.name.localeCompare(b.name, 'ko'));
function folderPath(id) { const out = []; let f = folderById(id), g = 0; while (f && g++ < 50) { out.unshift(f); f = folderById(f.parent); } return out; }

/* ---------- choices kept across devices: the marks' names (A18), the articles watched (A19) ----------
   Kept here at once (kv 'uiPrefs') and sent with the server's prefs as { ui: { key: { at, v } } } — the newest word for each
   key wins on every device. A server that does not keep ui yet answers without it: the choice stays on this device and is
   sent again later (never in a loop: once a start, and when a choice changes). */
const UI = { v: {}, at: {}, q: {}, t: 0, on: new Map() };
async function uiLoad() {
  const k = await store.get('kv', 'uiPrefs').catch(() => null);
  if (k && typeof k === 'object') { UI.v = k.v || {}; UI.at = k.at || {}; UI.q = k.q || {}; }
}
const uiSave = () => store.put('kv', 'uiPrefs', { v: UI.v, at: UI.at, q: UI.q }).catch(() => {});
const uiGet = (k, d) => (UI.v[k] !== undefined ? UI.v[k] : d);
function uiSet(k, v, quiet) {
  UI.v[k] = v; UI.at[k] = Date.now(); UI.q[k] = 1; uiSave();
  clearTimeout(UI.t); UI.t = setTimeout(uiPush, 900);
  if (!quiet) for (const fn of UI.on.get(k) || []) { try { fn(v); } catch (e) { /* its own */ } }
}
const uiWhen = (k, fn) => { UI.on.set(k, [...(UI.on.get(k) || []), fn]); };
function uiMerge(ui) {
  if (!ui || typeof ui !== 'object') return;
  const changed = [];
  for (const [k, x] of Object.entries(ui)) {
    if (!x || !Number.isFinite(x.at) || (UI.at[k] && x.at <= UI.at[k])) continue;
    UI.v[k] = x.v; UI.at[k] = x.at; delete UI.q[k]; changed.push(k);
  }
  if (!changed.length) return;
  uiSave();
  for (const k of changed) for (const fn of UI.on.get(k) || []) { try { fn(UI.v[k]); } catch (e) { /* its own */ } }
}
async function uiPush() {
  const ks = Object.keys(UI.q);
  if (!ks.length || !navigator.onLine || !api.base() || !api.hasToken()) return;
  const ui = {}; for (const k of ks) ui[k] = { at: UI.at[k], v: UI.v[k] };
  try {
    const r = await fetch(api.base() + '/api/prefs', { method: 'PUT', cache: 'no-store', headers: { 'content-type': 'application/json', ...api.authHeader() }, body: JSON.stringify({ hidden: {}, ui }) });
    if (!r.ok) return;
    const d = await r.json().catch(() => null);
    if (d && d.ui && typeof d.ui === 'object') {   // (kept there: what was sent is sent no more)
      for (const k of ks) if (d.ui[k] && d.ui[k].at >= UI.at[k]) delete UI.q[k];
      uiSave(); uiMerge(d.ui);
    }
  } catch (e) { /* sent with the next change, or the next start */ }
}
async function uiPull() {
  if (!navigator.onLine || !api.hasToken()) return;
  try { const r = await api.getPrefs(); if (r && r.ui) uiMerge(r.ui); if (r && r.hidden) kciMerge(r.hidden); if (r && r.fav) favMerge(r.fav); } catch (e) { /* this device's word stands */ }
  if (Object.keys(UI.q).length) uiPush();
  if (Object.keys(FV.q).length) favPush();
}

/* ---------- the marks' names (★ 인용 후보 · ★★ 중요 · ★★★ 핵심 · △ 보류 · ✕ 안 씀), the owner's own words, set in 설정 ---------- */
const MARKS = [[1, '★'], [2, '★★'], [3, '★★★'], [-3, '✓'], [-2, '△'], [-1, '✕']];
const MARK_DEF = { 1: '인용 후보', 2: '중요', 3: '핵심', '-3': '끝남', '-2': '보류', '-1': '안 씀' };   // ✓: done with (a talk given), set by hand
const markName = (g) => { const v = (uiGet('markNames', {}) || {})[g]; return (typeof v === 'string' && v.trim()) ? v.trim().slice(0, 12) : MARK_DEF[g]; };
// 책장 by mark: 전체 · ★ (any star) · △ · ✕ — the shelf's papers with that mark, from this folder down, as one list (kept per device)
const MF = 'shelf.markFilter';
const MFS = { star: { glyph: '★', test: (f) => f.stars > 0, name: () => `${markName(1)} 이상` }, ok: { glyph: '✓', test: (f) => f.stars === -3, name: () => markName(-3) }, tri: { glyph: '△', test: (f) => f.stars === -2, name: () => markName(-2) }, x: { glyph: '✕', test: (f) => f.stars === -1, name: () => markName(-1) } };
let markFilter = (() => { try { const v = localStorage.getItem(MF) || ''; return MFS[v] ? v : ''; } catch (e) { return ''; } })();
const anyMarked = () => liveFiles().some((f) => f.stars);
const mfOn = () => (markFilter && S.view.kind === 'home' && !S.q && anyMarked() ? MFS[markFilter] : null);
function setMarkFilter(v) {
  markFilter = MFS[v] ? v : '';
  try { if (markFilter) localStorage.setItem(MF, markFilter); else localStorage.removeItem(MF); } catch (e) { /* this time only */ }
  S.select = null; render();
  const c = $('.content'); if (c) c.scrollTop = 0;
}
const inSubtree = (fid, root) => { if (!root) return true; let f = folderById(fid), g = 0; while (f && g++ < 60) { if (f.id === root) return true; f = folderById(f.parent); } return false; };
function mfHtml() {
  const on = markFilter, live = liveFiles();
  const counts = new Map(Object.entries(MFS).map(([k, m]) => [k, live.filter(m.test).length]));
  const n = (k) => counts.get(k);
  return `<div class="pp-sort mk-f" role="group" aria-label="표지로 거르기" style="margin:-1px 0 -1px auto"><button type="button" data-mf="" class="${on ? '' : 'on'}" aria-pressed="${on ? 'false' : 'true'}">전체</button>${Object.entries(MFS).map(([k, m]) => (n(k) ? `<button type="button" data-mf="${k}" class="${on === k ? 'on' : ''}" aria-pressed="${on === k ? 'true' : 'false'}" title="${esc(m.name())} · ${n(k)}편">${m.glyph}<small style="margin-left:3px;font-weight:500">${n(k)}</small></button>` : '')).join('')}</div>`;
}

uiWhen('markNames', () => { if ($('.app') && !S.reader) renderBg(); });

/* ---------- 조문 지켜보기 (A19) ----------
   An article watched (its card's 지켜보기): how many 헌재 decisions, court judgments and pending bills it had when last seen,
   and how many now — counted again once a day while the app stands idle and no paper is open (three asks an article at most:
   cases.byLawAll, precq.citingAll, the bills), never while one is read. 법령's first screen says what is new ('새 결정 1 ·
   새 법안 2'); opening the article takes it as seen. Kept with the server like the marks' names (ui 'watch'). */
const WATCH_MAX = 30, WATCH_DAY = 20 * 3600e3;
const watchKey = (a) => `${laws.lawId ? laws.lawId(a.law) : String(a.law).replace(/\s+/g, '')}|${a.art}|${a.sub || 0}|${a.para || 0}`;
const watchList = () => { const l = uiGet('watch', []); return Array.isArray(l) ? l.filter((w) => w && w.k && w.law && typeof w.art === 'number') : []; };
const watchOf = (a) => watchList().find((w) => w.k === watchKey(a)) || null;
const watchLabel = (a) => `${shortLaw(a.law)} ${laws.artLabel(a)}${a.para ? ` 제${a.para}항` : ''}`;
const watchNews = (w) => {
  const d = (k) => (w.now && w.seen && Number.isFinite(w.now[k]) && Number.isFinite(w.seen[k]) ? Math.max(0, w.now[k] - w.seen[k]) : 0);
  return [['hj', '새 결정'], ['ct', '새 판결'], ['bl', '새 법안']].map(([k, t]) => (d(k) ? `${t} ${d(k)}` : '')).filter(Boolean).join(' · ');
};
function watchSave(list) { uiSet('watch', list.slice(0, WATCH_MAX)); }
// how many there are now (asked as 판례 and the article's page ask them: kept answers, no second ask on the same day)
async function watchCounts(a) {
  const own = !!laws.LAWS[a.law], ref = `${a.law} ${laws.artLabel(a)}${a.para ? ` 제${a.para}항` : ''}`;
  const name = laws.oldLaw(a.law) ? a.law : a.law === '헌법' ? '헌법' : await laws.lawOf(a.law).then((x) => (x && x.name) || a.law, () => a.law);
  const tot = (p) => p.then((r) => (r && Number.isFinite(r.total) ? r.total : null), () => null);
  const [hj, ct, bl] = await Promise.all([
    tot(own ? cases.byHolding(ref, 1) : typeof cases.byLawAll === 'function' ? cases.byLawAll(name, a.art, a.para, 1) : cases.byLaw(name, a.art, a.para, 1)),
    tot(typeof precq.citingAll === 'function' ? precq.citingAll(name, a.art, a.sub, 1) : precq.citing(name, a.art, a.sub, 1)),
    bills.byAssembly(name) ? bills.pending(name).then((d) => (d ? bills.touching(d, a.art, a.sub).length : null), () => null) : Promise.resolve(null),
  ]);
  return { hj, ct, bl };
}
const keepNum = (x, y) => (Number.isFinite(x) ? x : y);
async function watchToggle(a, btn) {
  const k = watchKey(a), list = watchList(), was = list.find((w) => w.k === k);
  if (was) {
    watchSave(list.filter((w) => w.k !== k)); watchBtn(btn, false);
    toast('지켜보기를 그만두었습니다', 5000, { label: '되돌리기', fn: () => { watchSave([was, ...watchList().filter((w) => w.k !== k)]); watchBtn(btn, true); paintWatch(); } });
    paintWatch(); return;
  }
  const w = { k, law: a.law, art: a.art, sub: a.sub || 0, para: a.para || 0, label: watchLabel(a), seen: null, now: null, chk: 0, at: Date.now() };
  watchSave([w, ...list]); watchBtn(btn, true); paintWatch();
  toast('이 조문을 지켜봅니다 · 새 결정·판결·법안이 나오면 법령 첫 화면에 표시합니다', 4200);
  const c = await watchCounts(a).catch(() => null);
  if (c) watchSeen(a, c);
}
function watchSeen(a, c) {   // opened (or just watched): what there is now is what was seen
  const k = watchKey(a), list = watchList(), w = list.find((x) => x.k === k); if (!w) return;
  const now = { hj: keepNum(c && c.hj, w.now && w.now.hj), ct: keepNum(c && c.ct, w.now && w.now.ct), bl: keepNum(c && c.bl, w.now && w.now.bl) };
  if (JSON.stringify(now) === JSON.stringify(w.now) && JSON.stringify(now) === JSON.stringify(w.seen)) return;
  watchSave(list.map((x) => (x.k === k ? { ...x, now, seen: { ...now }, chk: Date.now() } : x)));
  paintWatch();
}
const watchBtn = (b, on) => { if (!b) return; b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.classList.toggle('on', on); b.innerHTML = `${on ? I.eye : I.bell}<span>${on ? '지켜보는 중' : '지켜보기'}</span>`; };
// once a day, idle, no paper open: each watched article counted again (one at a time, a pause between)
let watchBusy = false;
async function watchCheck() {
  if (!laws || watchBusy || S.reader || S.readerId || document.hidden || !navigator.onLine) return;   // (!laws: still locked, the app's modules not in yet)
  const due = watchList().filter((w) => Date.now() - (w.chk || 0) > WATCH_DAY);
  if (!due.length) return;
  watchBusy = true;
  try {
    for (const w of due.slice(0, 6)) {
      if (S.reader || S.readerId || document.hidden) break;   // (a paper opened meanwhile: the rest wait for the next idle time)
      const c = await watchCounts(w).catch(() => null);
      if (!c) continue;
      const list = watchList(), x = list.find((y) => y.k === w.k); if (!x) continue;
      const now = { hj: keepNum(c.hj, x.now && x.now.hj), ct: keepNum(c.ct, x.now && x.now.ct), bl: keepNum(c.bl, x.now && x.now.bl) };
      watchSave(list.map((y) => (y.k === w.k ? { ...y, now, seen: y.seen || { ...now }, chk: Date.now() } : y)));
      paintWatch();
      await new Promise((ok) => setTimeout(ok, 1500));
    }
  } finally { watchBusy = false; }
}
function watchSoon(ms) { clearTimeout(watchSoon.t); watchSoon.t = setTimeout(() => { const go = () => watchCheck(); if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 4000 }); else go(); }, ms); }
setInterval(() => watchSoon(1000), 60 * 60e3);
uiWhen('watch', () => paintWatch());
// 법령's first screen: the articles watched, what is new on each (only this line is drawn again when the counts change)
function watchRowHtml() {
  const list = watchList();
  if (!list.length) return '';
  const chip = (w) => { const news = watchNews(w); return `<button type="button" data-lq="${esc(`${w.law} ${laws.artLabel(w)}${w.para ? ` 제${w.para}항` : ''}`)}"${news ? ' class="lw-new"' : ''}><span>${esc(w.label || watchLabel(w))}</span>${news ? `<small><b>${esc(news)}</b></small>` : '<small>새 소식 없음</small>'}</button>`; };
  return `<h2 class="sec-h">지켜보는 조문</h2><div class="lh"><div class="lh-row"><span class="lh-k">${list.length}개</span><div class="lh-v">${list.map(chip).join('')}</div></div></div>`;
}
function paintWatch() { for (const at of document.querySelectorAll('.lw-watch')) paint(at, watchRowHtml()); }

/* ---------- 내 책장이 많이 인용한 결정 (A21) ----------
   Once a day, in idle moments, the page texts kept on this device are read for 헌재 case numbers (cases.scanCases, as the
   reader links them) and each counted once a paper: the eight cited by the most papers, kept (kv 'citedTop'), are a row on
   판례's first screen. Nothing is drawn while it reads; a list that is new when 판례's first screen is up waits for its next
   drawing (the screen is not pushed down under the reader). */
let citedTop = null, citedBusy = false;
async function citedLoad() { if (!citedTop) citedTop = (await store.get('kv', 'citedTop').catch(() => null)) || { at: 0, list: [] }; return citedTop; }
async function citedScan() {
  await citedLoad();
  if (citedBusy || Date.now() - (citedTop.at || 0) < 864e5 || S.reader || document.hidden) return;
  citedBusy = true;
  try {
    const n = new Map();
    const files = liveFiles().filter((f) => f.text && texted.has(f.id));
    if (files.length < 3) return;
    for (const f of files) {
      if (S.reader) return;   // (a paper opened: the rest another time)
      await new Promise((ok) => (window.requestIdleCallback ? requestIdleCallback(ok, { timeout: 800 }) : setTimeout(ok, 30)));
      const t = await store.get('texts', f.id).catch(() => null);
      if (!t || !t.pages) continue;
      const nos = new Set();
      for (const pg of t.pages) { if (!pg || !/\d헌[가-힣]/.test(pg)) continue; for (const c of cases.scanCases(pg)) nos.add(c.no); }
      for (const no of nos) n.set(no, (n.get(no) || 0) + 1);
    }
    const list = [...n.entries()].filter(([, k]) => k >= 2).sort((a, b) => b[1] - a[1] || b[0].localeCompare(a[0])).slice(0, 8).map(([no, k]) => ({ no, n: k }));
    // (a device still fetching the texts: what it has is shown, and read again at the next start until nearly all are here)
    const all = liveFiles().filter((f) => f.text).length;
    citedTop = { at: files.length >= all * 0.8 ? Date.now() : 0, list, of: files.length };
    store.put('kv', 'citedTop', citedTop).catch(() => {});
  } finally { citedBusy = false; }
}
function citedRowHtml() {
  const l = citedTop && citedTop.list;
  if (!l || !l.length) return '';
  return lhRow('내 책장이 많이 인용한 결정', l.map((x) => `<button type="button" data-case-open="${esc(x.no)}"><span>${esc(x.no)}</span><small>${x.n}편</small></button>`).join(''));
}

function renderShell() {
  document.body.innerHTML = `
  <div class="app">
    <aside class="rail">
      <div class="brand"><span class="brand-mark"></span><b>${esc(APP_NAME)}</b><button type="button" class="ib rail-fold" aria-label="메뉴 접기" title="메뉴 접기">${FOLD_ICO}</button></div>
      <button class="btn primary up-btn">${I.up}<span>PDF 올리기</span></button>
      <nav class="views" aria-label="메뉴">${VIEWS.map(([k, ico, t]) => `
        <button data-view="${k}">${I[ico]}<span>${t}</span>${k === 'home' ? '<em class="nv-c" aria-hidden="true"></em>' : ''}</button>`).join('')}
        <button type="button" data-evidence>${EVID_ICO}<span>근거함</span></button>
      </nav>
      <div class="tree-h">폴더</div>
      <div class="tree"></div>
      <div class="rail-foot">
        <div class="usage"><div class="usage-t"></div><div class="usage-bar"><i></i></div><div class="usage-d"></div></div>
        <button type="button" class="install-btn" ${isApp() ? 'hidden' : ''}>${INSTALL_ICO}<span>앱으로 설치</span></button>
        <div class="foot-row"><button class="settings-btn">${I.gear}<span>설정</span></button><button class="trash-btn" aria-label="휴지통">${I.trash}<span>휴지통</span></button></div>
      </div>
    </aside>
    <div class="scrim"></div>
    <main class="main">
      <header class="bar">
        <button class="ib menu-btn" aria-label="폴더 · 휴지통 · 설정">${I.menu}</button>
        <nav class="crumbs" aria-label="지금 보는 곳"></nav>
        <nav class="topnav" aria-label="메뉴">${VIEWS.map(([k, ico, t]) => `<button data-view="${k}">${I[ico]}<span>${t}</span></button>`).join('')}</nav>
        <button class="tabs-btn" hidden></button>
      </header>
      <div class="toolrow"><div class="tools"></div><label class="find">${I.search}<input type="search" placeholder="제목과 본문에서 찾기" enterkeyhint="search" autocomplete="off"></label></div>
      <div class="offline" hidden>인터넷에 연결되어 있지 않습니다 · 이 기기에 받아 둔 파일만 열 수 있습니다</div>
      <section class="content"></section>
    </main>
    <nav class="tabbar" aria-label="메뉴">${TABS.map(([k, ico, t]) => `<button type="button" data-view="${k}">${I[ico]}<span>${t}</span></button>`).join('')}<button type="button" data-evidence>${EVID_ICO}<span>근거함</span></button></nav>
    <div class="uploads" hidden></div>
    <div class="bulk" hidden></div>
    <div class="toast" hidden></div>
    <input type="file" class="file-in" accept="application/pdf,.pdf" multiple hidden>
    <input type="file" class="dir-in" webkitdirectory multiple hidden>
  </div>`;
  const app = $('.app');
  $('.up-btn').onclick = () => uploadBox();
  $('.file-in').onchange = (e) => { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) upload(fs); closeRail(); };
  $('.dir-in').onchange = (e) => { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) upload(fs); else toast('그 폴더에 PDF가 없습니다'); closeRail(); };
  // a menu (책장 · 논문 · 판례 · 법령 · 다듬기, or 휴지통): each comes back scrolled where it was left
  const goView = (kind) => { if(kind==='memos')memoSnapshotDirty=true; noteScroll(); clearTimeout(S.qT); clearTimeout(S.sugT); S.view = { kind, folder: null }; S.q = ''; $('.find input').value = ''; S.select = null; render(); closeRail(); nav(); scrollBackTo(secScroll.get(secKey()) || 0); };
  // (근거함 is a window over whatever is shown, not a screen: the same one 연구 메모's 근거함 button opens)
  $('.views').onclick = $('.topnav').onclick = $('.tabbar').onclick = (e) => { if (e.target.closest('[data-evidence]')) { closeRail(); showEvidence(); return; } const b = e.target.closest('[data-view]'); if (b) goView(b.dataset.view === 'find' ? srcLast : b.dataset.view); };
  $('.tree').onclick = (e) => { const b = e.target.closest('[data-folder]'); if (!b) return; noteScroll(); S.view = { kind: 'home', folder: b.dataset.folder }; S.q = ''; $('.find input').value = ''; S.select = null; render(); closeRail(); nav(); scrollBackTo(secScroll.get(secKey()) || 0); };
  $('.settings-btn').onclick = () => { closeRail(); settings(); };
  $('.install-btn').onclick = () => { closeRail(); installApp(); };
  $('.tabs-btn').onclick = (e) => tabsPanel(e.currentTarget);
  $('.trash-btn').onclick = () => goView('trash');
  $('.menu-btn').onclick = () => app.classList.toggle('rail-open');
  // the rail folded to its icons (.rail-mini, app.css): the owner's choice on a wide screen (kept on this device); between a
  // phone and that it is folded already, and the same button brings it out over the page, as ≡ does on a phone
  try { if (localStorage.getItem('shelf.railFold') === '1') app.classList.add('rail-folded'); } catch (e) {}
  $('.rail .rail-fold').onclick = () => {
    if (railWide.matches) { const on = !app.classList.contains('rail-folded'); app.classList.toggle('rail-folded', on); try { localStorage.setItem('shelf.railFold', on ? '1' : '0'); } catch (e) {} }
    else app.classList.toggle('rail-open');
  };
  new MutationObserver(railSync).observe(app, { attributes: true, attributeFilter: ['class'] });
  railSync();
  $('.scrim').onclick = closeRail;
  const fin = $('.find input');
  // 찾기 asks once the typing has stood 200 ms — never for a syllable still being put together (선ㄱ), and never again for
  // what is asked already (a space after it, a letter typed and taken back). A Mac's, an iPad's or an iPhone's Korean
  // keyboard keeps the last syllable open until the next key: 선거 left standing (whole syllables, no bare ㄱ) is asked
  // after a longer pause, as it was before
  let finIme = false;
  const finAsk = (ms = 200) => { clearTimeout(S.qT); S.qT = setTimeout(() => { if (finIme && !imeWhole(fin.value)) return; const v = fin.value.trim(); if (v === S.q) return; S.q = v; render(); }, ms); };
  fin.addEventListener('compositionstart', () => { finIme = true; clearTimeout(S.qT); });
  fin.addEventListener('compositionend', () => { finIme = false; finAsk(); });
  fin.addEventListener('blur', () => { if (finIme) { finIme = false; finAsk(); } });
  fin.addEventListener('input', (e) => { if (e.isComposing || finIme) { if (imeWhole(fin.value)) finAsk(IME_PAUSE); else clearTimeout(S.qT); return; } finAsk(); });
  fin.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !e.isComposing && e.keyCode !== 229) { clearTimeout(S.qT); fin.value = ''; if (S.q) { S.q = ''; render(); } } });
  $('.content').addEventListener('click', onContentClick);
  $('.content').addEventListener('keydown', (e) => {   // a paper's (or folder's) name, reached with Tab: Enter or Space opens it
    const m = e.target.closest && (e.target.closest('.row .sub-chk[role="button"]') || e.target.closest('.row .meta[role="button"]'));   // (and 확인 필요 its sheet)
    if (!m || m !== e.target || (e.key !== 'Enter' && e.key !== ' ') || e.isComposing) return;
    e.preventDefault(); m.click();
  });
  $('.crumbs').onclick = (e) => { const b = e.target.closest('[data-folder]'); if (b) { noteScroll(); S.view = { kind: 'home', folder: b.dataset.folder || null }; S.select = null; render(); nav(); scrollBackTo(secScroll.get(secKey()) || 0); } };
  $('.tools').onclick = onTools;
  bulk.init({ S, liveFiles, childFolders, folderById, inSubtree, narrow, noNet, unreached, offline, fgWait, toast, confirmBox, saveFile, size, paint, setText, esc, I });   // (모두 저장)
  // drop PDFs anywhere on the library to upload them into the folder being shown
  const main = $('.main');
  main.addEventListener('dragover', (e) => { if ([...(e.dataTransfer?.types || [])].includes('Files')) { e.preventDefault(); main.classList.add('drop'); } });
  main.addEventListener('dragleave', (e) => { if (e.target === main || !main.contains(e.relatedTarget)) main.classList.remove('drop'); });
  main.addEventListener('drop', (e) => { e.preventDefault(); main.classList.remove('drop'); filesFromDrop(e.dataTransfer).then((fs) => { if (fs.length) upload(fs); }); });
  let lp = null;   // a long press on a row starts selecting
  $('.content').addEventListener('pointerdown', (e) => { const row = e.target.closest('.row[data-file], .row[data-fid]'); if (!row || e.pointerType === 'mouse') return; lp = setTimeout(() => { lp = null; pressedAt = Date.now(); startSelect(row.dataset.file ? { file: row.dataset.file } : { folder: row.dataset.fid }); }, 550); });
  for (const t of ['pointerup', 'pointercancel', 'pointermove']) $('.content').addEventListener(t, (e) => { if (lp && (t !== 'pointermove' || Math.abs(e.movementY) > 3)) { clearTimeout(lp); lp = null; } });
  $('.content').addEventListener('contextmenu', (e) => { const row = e.target.closest('.row[data-file], .row[data-fid]'); if (!row) return; e.preventDefault(); row.dataset.file ? fileMenu(row.dataset.file, e.clientX, e.clientY) : folderMenu(row.dataset.fid, e.clientX, e.clientY); });
}
const railWide = matchMedia('(min-width: 1181px)'), railMid = matchMedia('(min-width: 700px) and (max-width: 1180px)');
function railSync() {
  const app = $('.app'), b = app && $('.rail .rail-fold', app); if (!b) return;
  const mini = railWide.matches ? app.classList.contains('rail-folded') : railMid.matches && !app.classList.contains('rail-open');
  if (app.classList.contains('rail-mini') !== mini) app.classList.toggle('rail-mini', mini);
  const t = mini ? '메뉴 펴기' : '메뉴 접기';
  setAttr(b, 'aria-label', t); setAttr(b, 'title', t); setAttr(b, 'aria-expanded', String(!mini));
}
for (const mq of [railWide, railMid]) mq.addEventListener && mq.addEventListener('change', () => { closeRail(); railSync(); });
const FOLD_ICO = '<svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="14" rx="2.5"/><path d="M9.5 5v14"/></svg>';
const EVID_ICO = '<svg viewBox="0 0 24 24"><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9"/></svg>';
function closeRail() { const a = $('.app'); if (a) a.classList.remove('rail-open'); }
// a word being typed in Hangul whose syllables are whole (선거 — not 선ㄱ, a bare jamo): fit to be asked while its last
// syllable is still open (a Mac's, an iPad's, an iPhone's Korean keyboard keeps it open until the next key)
const imeWhole = (v) => !!String(v || '').trim() && !/[\u1100-\u11FF\u3131-\u318E\uA960-\uA97F\uD7B0-\uD7FF]/.test(v);
const IME_PAUSE = 600;

// no internet, or the internet but no answer from the 책장 server (down, or its daily limit): each said as it is
function renderOffline() {
  const o = $('.offline'); if (!o) return;
  const down = navigator.onLine && api.serverDown();
  o.hidden = navigator.onLine && !down;
  o.textContent = down ? '책장 서버에 연결할 수 없습니다 · 이 기기에 받아 둔 논문은 읽을 수 있습니다' : '인터넷에 연결되어 있지 않습니다 · 이 기기에 받아 둔 파일만 열 수 있습니다';
}

/* ---------- the stable-drawing contract ----------
   1. Only what changed is drawn: every region goes through paint (the same HTML again changes nothing), every list through
      patchList (a row whose HTML is the same stays the very node it was: its cover is not decoded again, the focus in it
      stays, a finger on it keeps its tap).
   2. A redraw nobody asked for (another device's change, a paper's line filled in, a paper kept on this device) is one per
      frame at most, and waits while a finger or the mouse is down on the list or a Hangul syllable is being put together —
      it comes just after. */
let pressing = false, bgWaiting = false, bgRaf = 0, imeOn = false;
function renderBg() {
  if (pressing || imeOn) { bgWaiting = true; return; }
  if (bgRaf) return;
  bgRaf = requestAnimationFrame(() => {
    bgRaf = 0;
    if (pressing || imeOn) { bgWaiting = true; return; }
    if (!S.reader) render();
  });
}
const bgAfter = (ms) => { if (!bgWaiting) return; bgWaiting = false; setTimeout(() => { if (!S.reader) renderBg(); }, ms); };
document.addEventListener('pointerdown', (e) => { if (e.target && e.target.closest && e.target.closest('.content, .toolrow, .bar, .rail, .tabbar')) pressing = true; }, { capture: true, passive: true });
['pointerup', 'pointercancel'].forEach((ev) => document.addEventListener(ev, () => {
  if (!pressing) return;
  pressing = false;
  bgAfter(350);   // after the tap's own click
}, { capture: true, passive: true }));
// (a press whose end this page never hears — the window left mid-press for another app, a system sheet, a call — is over)
const pressLost = () => { if (!pressing) return; pressing = false; bgAfter(60); };
window.addEventListener('blur', pressLost);
document.addEventListener('visibilitychange', () => { if (document.hidden) pressLost(); });
// (a word still being put together — 선ㄱ on the way to 선거 — is not a question yet, and nothing is drawn under it)
document.addEventListener('compositionstart', () => { imeOn = true; }, true);
document.addEventListener('compositionend', () => { imeOn = false; bgAfter(60); }, true);
document.addEventListener('focusout', () => { if (imeOn) { imeOn = false; bgAfter(60); } }, true);
// a region drawn again exactly as it is stays as it is (nothing replaced under a finger, no flicker of its pictures)
function paint(c, html) {
  if (c._html === html && c._first !== undefined && c._first === c.firstElementChild && (!c._first || c._first.isConnected)) return false;
  c.innerHTML = html; c._html = html; c._first = c.firstElementChild;
  return true;
}
const setText = (e, t) => { if (e && e.textContent !== t) e.textContent = t; };
const setAttr = (e, k, v) => { if (!e) return; if (v == null) { if (e.hasAttribute(k)) e.removeAttribute(k); } else if (e.getAttribute(k) !== v) e.setAttribute(k, v); };
const tpl = document.createElement('template');
const nodeOf = (html) => { tpl.innerHTML = html.trim(); const n = tpl.content.firstElementChild; tpl.innerHTML = ''; return n; };
// what has the focus, said so that the same control can be found again in a row drawn anew
function focusKey(row) {
  const a = document.activeElement;
  if (!a || !row.contains(a)) return null;
  for (const k of ['menu', 'fmenu', 'open', 'ck', 'restore', 'purge', 'caseOpen', 'courtOpen', 'holding', 'pr', 'kci']) if (a.dataset && a.dataset[k] !== undefined) return `[data-${k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())}="${CSS.escape(a.dataset[k])}"]`;
  if (a.classList.contains('meta')) return '.meta';
  return a === row ? ':scope' : null;
}
/* A keyed list: items in order, each with its key and its HTML. A row whose key and HTML are as drawn is kept as it is (only
   moved when the order changed); a row with new HTML is replaced in its place; a new key is put in; what is gone goes. The
   focus inside a replaced row goes to the same control in the new one. Returns how many rows were written. */
function patchList(list, items, keyFn, htmlFn) {
  const old = new Map();
  for (const ch of [...list.children]) { if (ch._key != null && !old.has(ch._key)) old.set(ch._key, ch); else ch.remove(); }
  let prev = null, wrote = 0;
  for (const it of items) {
    const k = keyFn(it), h = htmlFn(it);
    let n = old.get(k);
    if (n) old.delete(k);
    if (n && n._html !== h) {
      const fk = focusKey(n), m = nodeOf(h);
      n.replaceWith(m); n = m; wrote++;
      if (fk) { const t = fk === ':scope' ? n : n.querySelector(fk); if (t && t.focus) t.focus({ preventScroll: true }); }
    } else if (!n) { n = nodeOf(h); wrote++; }
    if (!n) continue;
    n._key = k; n._html = h;
    const want = prev ? prev.nextSibling : list.firstChild;
    if (n !== want) list.insertBefore(n, want);
    prev = n;
  }
  for (const n of old.values()) { n.remove(); wrote++; }
  return wrote;
}
// a phone (below 700 px): the menus as a bar at the foot, the shelf's tools as two icons beside its search
const phoneMq = matchMedia('(max-width: 699px)');
const narrow = () => phoneMq.matches;
phoneMq.addEventListener && phoneMq.addEventListener('change', () => { if ($('.app') && !S.reader) render(); });
function render() {
  if (!$('.app')) return;
  if (S.view.kind === 'recent') S.view = { kind: 'home', folder: null };
  for (const b of document.querySelectorAll('.views [data-view], .topnav [data-view]')) {
    const on = !S.q && b.dataset.view === S.view.kind && !(S.view.kind === 'home' && S.view.folder);
    if (b.classList.contains('on') !== on) b.classList.toggle('on', on);
    setAttr(b, 'aria-current', on ? 'page' : null);   // (said to a screen reader too)
  }
  // the bar at a phone's foot: 책장 is on in its folders and its search too (they are the shelf's)
  noteSrc(S.view.kind);
  for (const b of document.querySelectorAll('.tabbar [data-view]')) {
    const on = b.dataset.view === S.view.kind || (b.dataset.view === 'find' && isSrc(S.view.kind));
    if (b.classList.contains('on') !== on) b.classList.toggle('on', on);
    setAttr(b, 'aria-current', on ? 'page' : null);
  }
  const app = $('.app');
  setText($('.views .nv-c'), String(liveFiles().length || ''));
  setAttr(app, 'data-view', S.view.kind);
  if (app.classList.contains('phone') !== narrow()) app.classList.toggle('phone', narrow());
  const tb = $('.trash-btn'), tOn = !S.q && S.view.kind === 'trash';
  if (tb.classList.contains('on') !== tOn) tb.classList.toggle('on', tOn);
  renderTree(); renderUsage(); renderCrumbs(); renderTools(); renderTabsBtn();
  const c = $('.content');
  if (c._staged && !lawView()) {   // (판례 or 법령 on its way, and another screen asked for: it is given up)
    for (const x of c._staged) x.remove();
    c._staged = null; setAttr(c, 'aria-busy', null);
    for (const x of c.querySelectorAll(':scope > .is-stale')) x.classList.remove('is-stale');
  }
  if (c.classList.contains('picking') !== !!S.select) c.classList.toggle('picking', !!S.select);
  syncFind();
  if (S.view.kind === 'memos') { renderMemoView(c); return; }
  if (S.q) { renderSearch(c); return; }
  if (lawView()) { const b = c.querySelector(':scope > .law-body:not(.pp-body):not(.is-stale):not([hidden])') || c.querySelector(':scope > .law-body:not(.pp-body):not(.is-stale)'); if (!b || b.dataset.law !== lawQ().trim() || b.dataset.mode !== S.view.kind || !b.querySelector('.law-home, .law-res')) renderLaw(c); return; }   // asked of servers: drawn again only for a new question
  if (S.view.kind === 'papers') { const b = c.querySelector(':scope > .pp-body'); if (!b || b.dataset.ppkey !== paperKey() || !b.querySelector('.pp-home, .pp-res, .pp-kci, .pp-jv')) renderPapers(c); return; }
  if (S.view.kind === 'write') { write.show(c, { files: liveFiles, textOf, toast, openFrom }); return; }   // (drawn once: kept as typed while the app redraws)
  if (S.view.kind === 'trash') { renderTrash(c); atticPaint(c); atticLoad(); }
  else renderFolder(c, S.view.folder);
  lazyThumbs();
  if (S.view.kind === 'home' && !S.view.folder && S.indexKnown) labStart(c);   // LABNEXT-HOOK 1/7 (시작하기)
}
/* LABNEXT-HOOK 0/7 — the one door to labnext.js (그때 조문 · 인용 관계 지도 · 내 원고 창 · 참고문헌 내보내기 · 시작하기): loaded when first used */
const labnext = (fn, ...a) => import('./labnext.js?v=617055b587').then((m) => m[fn] && m[fn]({ room: ROOM, store, laws, cases, toast, copyText, showEvidence, files: liveFiles, upload: uploadBox,
  openFile: (id, at) => openFile(id, at || {}), live: () => !lockShown && api.hasToken() && !!$('.app') }, ...a)).catch(() => {});
// (시작하기 never weighs on the way in: nothing is loaded for it when it is put away, and the first time only once the shelf has been drawn)
let labStartT = 0, labStartOn = false;
function labStart(c) {
  try { if (localStorage.getItem('lab-start-hidden:' + ROOM) === '1') return; } catch (e) { return; }
  if (labStartOn) { labnext('home', c); return; }
  clearTimeout(labStartT);
  labStartT = setTimeout(() => { const now = $('.content'); if (!now || S.view.kind !== 'home' || S.view.folder || S.q || S.reader) return; labStartOn = true; labnext('home', now); }, 1500);
}

/* ---------- 연구 메모: read only the current room's local notebook ---------- */
// Cross-tab notifications carry no note text. The receiving tab rereads
// IndexedDB. The remote protocol runs unless this device turned it off.
let notebookBus=null, notebookTimer, notebookBusy=false, notebookAgain=false, notebookState=null, notebookStatus='', notebookReady=false;
const notebookAddr=()=>String(globalThis.SHELF_CONFIG?.api||'').replace(/\/+$/,'');
const notebookAllowed=()=>!!ROOM&&!!notebookAddr()&&api.hasToken()&&!lockShown&&!!$('.app')&&api.base()===notebookAddr()&&navigator.onLine!==false;
const notebookInfo=()=> notebookState?.enabled ? (notebookStatus||'동기화 대기 중') : '이 브라우저에만 저장';
function notebookLabel(){
  const label=$('.mn-status'),btn=$('[data-mn="sync"]');
  if(label)label.textContent=notebookInfo();
  const retry=$('[data-mn="retry-sync"]');
  if(retry){
    retry.hidden=!notebookState?.enabled || notebookStatus==='동기화 완료';
    retry.disabled=notebookBusy;
    retry.textContent=notebookBusy?'동기화 중…':'지금 다시 시도';
  }
  for(const span of document.querySelectorAll('[data-notebook-status]'))span.textContent=notebookInfo();
  if(btn){btn.hidden=!notebookReady&&!notebookState?.enabled;btn.textContent=notebookState?.enabled?'동기화 끄기':'동기화 켜기';}
}
function reloadNotebook(){
  memoSnapshotDirty=true;
  if(S.view.kind==='memos'&&!S.readerId) $('.mn-view')?._reload?.();
  const rd=S.reader;
  if(rd&&!rd.dead){
    const read=()=>{if(rd.dead)return;rd.memoReady=false;if(rd.tab==='memos'&&!rd.$('.rd-panel').hidden)rd.loadMemos();};
    if(rd.memoLoading)rd.memoLoading.then(read);else read();
  }
}
function notifyNotebook(kind='change'){
  try{notebookBus?.postMessage(kind);}catch{}
  if(kind==='change')queueNotebook(900);
}
async function notebookRequest(path='',data){
  if(!notebookAllowed())throw new Error('offline');
  const ctrl=new AbortController(), timer=setTimeout(()=>ctrl.abort(),30000);
  try{
    const response=await fetch(notebookAddr()+'/api/memos'+path,{method:data?'PUT':'GET',cache:'no-store',redirect:'error',signal:ctrl.signal,
      headers:{...api.authHeader(),...(data?{'content-type':'application/json'}:{})},...(data?{body:JSON.stringify(data)}:{})});
    if(!response.ok)throw Object.assign(new Error('notebook request'),{status:response.status});
    const r=await response.json();
    if(r?.format!=='0128-reading-memos'||r.room!==ROOM||r.version!==1)throw new Error('notebook version');
    return r;
  }finally{clearTimeout(timer);}
}
async function checkNotebook(){
  if(!notebookReady&&notebookAllowed()){
    try{notebookReady=(await notebookRequest('?check=1')).ready===true;}catch{}
  }
  notebookLabel();
}
async function notebookInit(){
  if(!notebookBus&&typeof BroadcastChannel==='function'){
    try{
      notebookBus=new BroadcastChannel('reading-notebook-'+ROOM);
      notebookBus.onmessage=async e=>{
        if(!api.hasToken()||!$('.app'))return;
        if(e.data==='settings'){
          notebookState=await store.get('kv',store.notebookKey(ROOM)).catch(()=>null);
          notebookStatus='';notebookLabel();queueNotebook(1000);
        }else if(e.data==='change'||e.data==='merged'){
          reloadNotebook();
          if(e.data==='change')queueNotebook(1200);
        }
      };
    }catch{}
  }
  notebookState=await store.get('kv',store.notebookKey(ROOM)).catch(()=>null);
  // the 연구 메모 go to the room's server unless this device has turned that off (동기화 끄기): a device that never chose
  // starts with it on (the owner's choice, 2026-12)
  if(!notebookState&&api.hasToken()){
    const state={enabled:true,epoch:rid(18),tag:'',base:[]};
    try{await store.put('kv',store.notebookKey(ROOM),state);notebookState=state;notifyNotebook('settings');}catch{}
  }
  notebookStatus='';notebookLabel();queueNotebook(2500);
}
function queueNotebook(delay){
  if(!notebookState?.enabled)return;
  clearTimeout(notebookTimer);
  if(delay<5000){
    notebookStatus=navigator.onLine===false?'이 기기에 저장 · 연결되면 동기화':'동기화 대기 중';
    notebookLabel();
  }
  if(notebookBusy){notebookAgain=true;return;}
  notebookTimer=setTimeout(syncNotebook,delay);
}
async function toggleNotebook(){
  const key=store.notebookKey(ROOM);
  const on=!notebookState?.enabled;
  if(on&&!notebookReady)return;
  if(!await confirmBox(on?'이 기기에서 메모 동기화 켜기':'이 기기에서 메모 동기화 끄기',
    on?'기존 메모와 선택한 원문, 논문 제목을 이 연구실 서버로 보냅니다. 같은 연구실에서 동기화를 켠 기기끼리 수정과 삭제도 공유합니다. 다른 수정본은 사본으로 남깁니다.':'이 기기의 자동 전송을 중지합니다. 서버와 이 기기에 저장된 메모는 유지됩니다.',on?'켜기':'끄기'))return;
  if(!api.hasToken()||lockShown)return;
  try{
    const state={enabled:on,epoch:rid(18),tag:'',base:[]};
    await store.put('kv',key,state);notebookState=state;notebookStatus='';clearTimeout(notebookTimer);
    notebookLabel();notifyNotebook('settings');if(on)queueNotebook(1);
  }catch{toast('동기화 설정을 저장하지 못했습니다');}
}
async function syncNotebook(){
  if(!notebookState?.enabled||notebookBusy)return;
  if(!notebookAllowed()||document.hidden){
    notebookStatus='이 기기에 저장 · 동기화 대기 중';notebookLabel();return;
  }
  notebookBusy=true;notebookAgain=false;notebookLabel();
  const epoch = notebookState.epoch;
  let wait = 120000;
  try {
    const result = await runNotebookSync({
      room: ROOM, epoch, store, request: notebookRequest,
      active: () => notebookAllowed() && !document.hidden && notebookState?.enabled && notebookState.epoch === epoch,
      makeId: () => 'm' + rid(28),
      onMerge(conflicts) {
        reloadNotebook();
        notifyNotebook('merged');
        if (conflicts) toast('동시에 수정한 메모 ' + conflicts + '개를 사본으로 보존했습니다', 6000);
      }
    });
    if (result.status === 'retry') notebookAgain = true;
    if (result.status === 'complete') notebookStatus = '동기화 완료';
    if (result.status === 'stopped' && notebookState?.epoch === epoch) {
      notebookState = await store.get('kv', store.notebookKey(ROOM));
      notebookStatus = '동기화 대기 중';
    }
  }catch(e){
    if(e.status===409)wait=3500;
    notebookStatus=e.status===413?'동기화 용량 초과 · 백업 필요':
      e.status===409?'다른 기기에서 변경됨 · 잠시 후 재시도':'동기화 미완료 · 2분 후 재시도';
  }finally{
    notebookBusy=false;notebookLabel();
    if(notebookState?.enabled&&api.hasToken()){
      if(notebookAgain)queueNotebook(1600);
      else notebookTimer=setTimeout(syncNotebook,wait);
    }
  }
}

const memoUi={query:'',topic:'',sort:'recent',limit:40};
// LOG1502-BEGIN
function sendResearchDraft(passage,send,live) {
  if (!location.pathname.startsWith('/1502/') || !live()) return;
  if (!navigator.onLine || !window.BroadcastChannel) return toast('온라인에서 새 탭을 지원하는 브라우저로 열어 주세요.');
  const key = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2,'0')).join('');
  const channel = new BroadcastChannel('research-' + key);
  const stop = () => { clearTimeout(timer); channel.close(); send.disabled = false; };
  const timer = setTimeout(stop, 120000);
  channel.onmessage = ({data}) => {
    if (data === 'ready' && live()) channel.postMessage(passage);
    if (data === 'cancel' || data === 'received') stop();
  };
  const tab = window.open('about:blank','_blank');
  if (!tab) { stop(); return toast('팝업을 허용한 뒤 다시 시도해 주세요.'); }
  tab.opener = null;
  tab.location.replace('/log/#research-' + key);
  send.disabled = true;
}
// LOG1502-END

// Source capture is lazy. Keep PDF parsing, the search list and startup free
// from evidence reads. Only the requested citation and locator are retained.
async function showEvidence(source=null) {
  const live=()=>!lockShown && api.hasToken() && !!$('.app');
  if (!live()) return;
  const openPDF=row=>{
    if (!live() || !liveFiles().some(f=>f.id===row.file)) return toast('이 자료가 현재 책장에 없습니다.');
    noteScroll();
    openFile(row.file,{page:row.page});
  };
  try {
    const {openEvidence}=await import('./evidence.js?v=617055b587');
    await openEvidence({store,room:ROOM,live,toast,source,openPDF});
  } catch {
    toast('근거함을 열지 못했습니다. 연결과 저장 공간을 확인해 주세요.');
  }
}
// 근거함 on the room's server too (evidence.js syncEvidence): a round a few seconds after the shelf opens, after the 근거함
// is closed, when the app comes back or the connection does, and every 5 minutes; never while it is open or locked.
let evidenceTimer=0, evidenceBusy=false;
function queueEvidence(delay){ clearTimeout(evidenceTimer); if(api.hasToken()) evidenceTimer=setTimeout(syncEvidenceNow,delay); }
async function evidenceRequest(path='',data){
  if(!notebookAllowed())throw new Error('offline');
  const ctrl=new AbortController(), timer=setTimeout(()=>ctrl.abort(),30000);
  try{
    const response=await fetch(notebookAddr()+'/api/evidence'+path,{method:data?'PUT':'GET',cache:'no-store',redirect:'error',signal:ctrl.signal,
      headers:{...api.authHeader(),...(data?{'content-type':'application/json'}:{})},...(data?{body:JSON.stringify(data)}:{})});
    if(!response.ok)throw Object.assign(new Error('evidence request'),{status:response.status});
    return await response.json();
  }finally{clearTimeout(timer);}
}
async function syncEvidenceNow(){
  const live=()=>notebookAllowed()&&!document.hidden&&!document.querySelector('.ev-dialog');
  if(evidenceBusy||!api.hasToken())return;
  if(!live()){queueEvidence(300000);return;}
  evidenceBusy=true;
  let wait=300000;
  try{
    const {syncEvidence}=await import('./evidence.js?v=617055b587');
    if((await syncEvidence({room:ROOM,store,request:evidenceRequest,active:live}))==='retry')wait=3000;
  }catch(e){
    // (409: written meanwhile elsewhere — again soon; 404: a server without the 근거함 yet — again in a while)
    wait=e&&e.status===409?3500:e&&e.status===404?1800000:300000;
  }finally{evidenceBusy=false;queueEvidence(wait);}
}
document.addEventListener('close',(e)=>{ if(e.target?.classList?.contains('ev-dialog'))queueEvidence(800); },true);
document.addEventListener('visibilitychange',()=>{ if(!document.hidden&&$('.app'))queueEvidence(2000); });
window.addEventListener('online',()=>{ if($('.app'))queueEvidence(2000); });

function memoRows(docs) {
  const files=new Map(liveFiles().map(f=>[f.id,f]));
  return docs.flatMap(({fileId,notes})=>{
    const file=files.get(fileId);
    const name=file && stem(file.name);
    return notes.map(note=>({
      fileId,file,note,available:!!file,
      title:name || note.fileTitle || '제목을 확인할 수 없는 논문'
    }));
  });
}
function memoPage(m) {
  return 'PDF '+(m.p+1)+(m.end!==m.p?'–'+(m.end+1):'')+'쪽';
}
function memoSource({file,fileId}) {
  const info=file && infoOf(file);
  return info && (locked(file)||!refuted(fileId,info)) ? paperLineText(file) : '';
}
let memoSnapshotDirty=true;
function renderMemoView(c) {
  const existing=c.querySelector(':scope > .mn-view');
  if(existing){if((memoSnapshotDirty||existing._index!==S.index)&&existing._reload)existing._reload();return;}
  const root=el('section','mn-view');
  c.replaceChildren(root);c._html=null;c._first=undefined;setAttr(c,'aria-busy',null);
  root.innerHTML=`<div class="mn-head"><h2>연구 메모</h2><div class="mn-transfer"><button class="btn ghost" data-mn="evidence">근거함</button><button class="btn ghost" data-mn="refresh" title="메모 새로 읽기">새로고침</button><button class="btn" data-mn="backup">백업</button><button class="btn" data-mn="restore">가져오기</button></div></div>
    <p class="mn-help"><span class="mn-status" role="status">${esc(notebookInfo())}</span> <button type="button" class="link" data-mn="sync" hidden></button> <button type="button" class="link" data-mn="retry-sync" hidden>지금 다시 시도</button></p>
    <p class="mn-help">백업 파일에는 메모와 선택한 원문이 암호화 없이 포함됩니다.</p>
    <label class="mn-search">${I.search}<input type="search" aria-label="연구 메모 검색" placeholder="논문 제목·메모·원문·주제 검색" autocomplete="off"></label>
    <div class="mn-filters"><label>연구 주제<select data-mfilt="topic"><option value="">전체</option></select></label><label>정렬<select data-mfilt="sort"><option value="recent">최근 수정</option><option value="paper">논문·쪽 순</option></select></label></div>
    <div class="mn-resultbar"><span class="mn-count" aria-live="polite"></span><button class="btn ghost" data-mn="export" disabled>검색 결과 복사</button></div>
    <div class="mn-results"><p class="none">메모를 불러오는 중…</p></div><button class="btn mn-more" data-mn="more" hidden>더 보기</button>
    <input type="file" accept=".json,application/json" data-mn-file hidden>`;
  const q=$('.mn-search input',root), topic=$('[data-mfilt=topic]',root), sort=$('[data-mfilt=sort]',root), result=$('.mn-results',root), count=$('.mn-count',root), more=$('.mn-more',root);
  q.value=memoUi.query;sort.value=memoUi.sort;
  let search, rows=[], filtered=[], gen=0, loading=false, loaded=false, ime=false, timer;
  const live=()=>root.isConnected&&S.view.kind==='memos';
  const reduce=()=>{
    if(!live()||!loaded)return;
    filtered=search(memoUi);
    count.textContent=filtered.length+'개 메모 · '+new Set(filtered.map(r=>r.fileId)).size+'편';
    $('[data-mn=export]',root).disabled=!filtered.length;
    renderPage(0);
  };
  const renderPage=start=>{
    more.hidden=filtered.length<=memoUi.limit;
    if (!more.hidden) more.textContent='더 보기 ('+Math.min(40,filtered.length-memoUi.limit)+'개)';
    const html=filtered.length?filtered.slice(start,memoUi.limit).map((r,offset)=>{
      const i=start+offset;
      const m=r.note, page=memoPage(m), tags=store.memoTopics(m.topics||[]);
      return `<article class="mn-card"><div class="mn-cardtop"><span class="mn-page">${page}</span>${m.conflict?'<span class="mn-conflict">충돌 사본</span>':''}</div>
        <button type="button" class="mn-title" data-mn-open="${i}" ${r.available?'':'disabled'}>${esc(r.title)}${r.available?' <span aria-hidden="true">›</span>':''}</button>
        ${!r.available?'<span class="mn-unavailable">책장에 없는 논문 · 메모는 보존됩니다</span>':''}
        <div class="mn-body">${esc(m.body)}</div>
        ${m.quote?`<details class="mn-quote"><summary>선택한 원문</summary><blockquote>${esc(m.quote)}</blockquote></details>`:''}
        ${tags.length?`<div class="mn-tags">${tags.map(x=>`<button type="button" data-mn-topic="${esc(x)}">${esc(x)}</button>`).join('')}</div>`:''}
        <div class="mn-actions"><button data-mn-save="${i}">근거 담기</button><button data-mn-copy="${i}">복사</button><button data-mn-edit="${i}" ${r.available?'':'disabled'}>원문·메모 보기</button></div></article>`;
    }).join(''):`<p class="none">${rows.length?'조건에 맞는 메모가 없습니다.':'논문을 읽으며 저장한 메모가 이곳에 모입니다.'}</p>`;
    if (start) result.insertAdjacentHTML('beforeend',html);
    else result.innerHTML=html;
  };
  const refresh=async()=>{
    if(loading){memoSnapshotDirty=true;return;}
    loading=true;memoSnapshotDirty=false;root._index=S.index;const n=++gen;
    if(!loaded)result.innerHTML='<p class="none">메모를 불러오는 중…</p>';
    try{
      const read=await store.readingMemoRecords(ROOM);
      if(!live()||n!==gen){memoSnapshotDirty=true;return;}
      root._index=S.index;
      rows=memoRows(read);
      search=store.memoSearch(rows);
      const tags=[...new Map(rows.flatMap(r=>store.memoTopics(r.note.topics||[])).map(x=>[x.toLocaleLowerCase('ko'),x])).values()].sort((a,b)=>a.localeCompare(b,'ko'));
      topic.innerHTML='<option value="">전체</option>'+tags.map(x=>`<option>${esc(x)}</option>`).join('');
      const selected=tags.find(x=>x.toLocaleLowerCase('ko')===memoUi.topic.toLocaleLowerCase('ko'))||'';
      memoUi.topic=topic.value=selected;
      loaded=true;reduce();
    }catch(e){if(live()){result.innerHTML='<p class="none">메모를 불러오지 못했습니다. 새로고침을 눌러 주세요.</p>';count.textContent='';more.hidden=true;loaded=false;filtered=[];$('[data-mn=export]',root).disabled=true;}}
    finally{loading=false;if(memoSnapshotDirty&&live())refresh();}
  };
  root._reload=refresh;checkNotebook();
  const ask=()=>{clearTimeout(timer);timer=setTimeout(()=>{if(ime||!live())return;memoUi.query=q.value;memoUi.limit=40;reduce();},150);};
  q.addEventListener('compositionstart',()=>{ime=true;clearTimeout(timer);});q.addEventListener('compositionend',()=>{ime=false;ask();});
  q.addEventListener('input',e=>{if(!e.isComposing)ask();});q.addEventListener('keydown',e=>{if(e.key==='Escape'&&!e.isComposing){q.value='';ask();}});
  root.addEventListener('change',e=>{const k=e.target.dataset.mfilt;if(k){memoUi[k]=e.target.value;memoUi.limit=40;reduce();}});
  const memoPrint=r=>{
    const m=r.note,p=memoPage(m),src=memoSource(r);
    return [r.title,p,...(src?[src]:[]),...(m.topics?.length?['주제: '+m.topics.join(', ')]:[]),'내 메모: '+m.body,...(m.quote?['원문: '+m.quote]:[])].join('\n');
  };
  const choose=async(r,show)=>{
    if(!r?.available)return;
    if(!liveFiles().some(f=>f.id===r.fileId)){toast('해당 논문이 현재 책장에 없습니다');return;}
    noteScroll();
    const m=r.note,rd=await openFile(r.fileId,{page:m.p,y:m.y,memoRect:m.rect});
    if(rd&&!rd.dead&&S.reader===rd&&show){rd.tab='memos';rd.setPanel(true);}
  };
  const inp=$('[data-mn-file]',root);
  root.onclick=async e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.dataset.mnTopic!==undefined){const t=Array.from(topic.options).find(o=>o.value.toLocaleLowerCase('ko')===b.dataset.mnTopic.toLocaleLowerCase('ko'));if(t){memoUi.topic=topic.value=t.value;memoUi.limit=40;reduce();}return;}
    if(b.dataset.mnOpen!==undefined){choose(filtered[Number(b.dataset.mnOpen)],false);return;}
    if(b.dataset.mnEdit!==undefined){choose(filtered[Number(b.dataset.mnEdit)],true);return;}
    if (b.dataset.mn==='evidence') return showEvidence();
    if (b.dataset.mnSave!==undefined) {
      const row=filtered[Number(b.dataset.mnSave)];
      if (!row) return;
      const {title,note}=row;
      const citation=[title,memoSource(row),memoPage(note)].filter(Boolean).join(', ');
      return showEvidence({kind:'PDF',title,cite:citation,file:row.fileId,page:note.p,
        identity:JSON.stringify([row.fileId,note.p,note.end]),issue:note.topics?.[0] || ''});
    }
    if(b.dataset.mnCopy!==undefined){const r=filtered[Number(b.dataset.mnCopy)];if(r)copyText(memoPrint(r));return;}
    const op=b.dataset.mn;
    if(op==='more'){
      const start=memoUi.limit;
      memoUi.limit+=40;
      renderPage(start);
      const card=result.children[start];
      card?.querySelector('button:not(:disabled)')?.focus({preventScroll:true});
      card?.scrollIntoView({block:'nearest'});
      return;
    }
    if(op==='retry-sync'){
      if(!notebookState?.enabled || notebookBusy)return;
      clearTimeout(notebookTimer);
      if(navigator.onLine===false){notebookStatus='이 기기에 저장 · 연결되면 동기화';notebookLabel();return;}
      syncNotebook();return;
    }
    if(op==='sync'){toggleNotebook();return;}
    if(op==='refresh'){refresh();checkNotebook();queueNotebook(1);}
    if(op==='export' && !ime && q.value!==memoUi.query){
      clearTimeout(timer);memoUi.query=q.value;memoUi.limit=40;reduce();
    }
    if(op==='export'&&!ime&&filtered.length)copyText(filtered.map(memoPrint).join('\n\n────────\n\n'),'연구 메모 '+filtered.length+'개');
    if(op==='restore')inp.click();
    if(op==='backup'){
      try {
        const snapshot=await store.readingMemoRecords(ROOM); if(!live())return;
        const titleMap=new Map(S.index.files.map(f=>[f.id,stem(f.name)]));
        const data={format:'0128-reading-memos',version:1,room:ROOM,created:new Date().toISOString(),
          documents:snapshot.map(d=>({fileId:d.fileId,title:titleMap.get(d.fileId)||d.notes[0]?.fileTitle||'',notes:d.notes}))};
        // Round-trip validation before producing a file; never export other
        // room data or settings. Backup is plain JSON, kept by the user.
        const parts=store.memoBackupParts(data,ROOM);
        if(!parts.length){toast('백업할 메모가 없습니다');return;}
        const base=ROOM+'-연구메모-'+store.localDay();
        const download=i=>saveFile(new File([parts[i]],base+(parts.length>1?'-'+(i+1)+'of'+parts.length:'')+'.json',{type:'application/json'}));
        if(parts.length===1){download(0);return;}
        const list=sheet('<h2>연구 메모 백업</h2><p>모든 파일을 각각 저장하고, 옮길 기기에서 하나씩 가져오세요.</p>'+
          parts.map((part,i)=>`<button class="btn" data-part="${i}">${i+1} / ${parts.length} 저장 · ${size(part.size)}</button>`).join(' '));
        list.addEventListener('click',e=>{const b=e.target.closest('[data-part]');if(b)download(Number(b.dataset.part));});
      }catch(e){toast('백업 파일을 만들지 못했습니다. 메모를 확인해 주세요',5500);}
    }
  };
  inp.onchange=async()=>{
    const file=inp.files?.[0];inp.value='';if(!file)return;
    try {
      if(file.size>store.MEMO_BACKUP_BYTES){toast('10MB 이하의 연구 메모 백업 파일을 선택해 주세요');return;}
      const data=JSON.parse(await file.text()),parsed=store.parseMemoBackup(data,ROOM);
      const n=parsed.reduce((a,d)=>a+d.notes.length,0);
      if(!n){toast('백업에 메모가 없습니다');return;}
      if(!live()||!await confirmBox('연구 메모 가져오기',n+'개 메모를 이 연구실에 추가합니다. 기존 메모를 덮어쓰지 않으며 다른 수정본은 사본으로 보존합니다.','가져오기'))return;
      if(!live())return;
      const r=await store.importMemoBackup(data,ROOM);if(r.added)notifyNotebook();memoSnapshotDirty=true;await refresh();
      toast(r.added+'개 추가 · '+r.skipped+'개 중복 제외'+(r.conflicts?' · '+r.conflicts+'개 충돌 사본 보존':''),5000);
    }catch(e){toast('같은 연구실의 유효한 메모 백업 JSON 파일을 선택해 주세요',5500);}
  };
  refresh();
}


function renderTabsBtn() {
  pruneTabs();
  const b = $('.tabs-btn'); if (!b) return;
  if (b.hidden !== !S.tabs.length) b.hidden = !S.tabs.length;
  if (!S.tabs.length) { if (b._html) { b._html = ''; b.innerHTML = ''; } return; }
  const front = S.tabs.slice().sort((x, y) => y.at - x.at).slice(0, 3);
  const html = `<span class="tb-covers">${front.map((t) => { const f = fileById(t.id); return `<span class="thumb" data-thumb="${f && f.thumb ? f.id : ''}"></span>`; }).join('')}</span><span class="tb-t">열린 문서</span><em>${S.tabs.length}</em>`;
  setAttr(b, 'aria-label', `열린 문서 ${S.tabs.length}개`);
  if (b._html !== html) { b._html = html; b.innerHTML = html; }
}
// the papers open as tabs; only the one in front is drawn, the others keep just their place
const MAX_TABS = 8;
const CAP = 9 * 1024 ** 3;   // the server takes PDFs only up to this, so the shelf never leaves R2's free tier
function pruneTabs() {
  const before = S.tabs.length;
  S.tabs = S.tabs.filter((t) => { const f = fileById(t.id); return f && !f.trashed && !folderTrashed(f.folder); });
  if (S.tabs.length !== before) saveTabs();
}
function saveTabs() { store.put('kv', 'tabs', S.tabs).catch(() => {}); }
function tabInfo() { return S.tabs.map((t) => ({ id: t.id, title: stem((fileById(t.id) || { name: '' }).name) })); }
function rememberTab() {
  if (!S.reader || !S.readerId) return;
  const t = S.tabs.find((x) => x.id === S.readerId); if (!t) return;
  const c = S.reader.localPlace(); t.page = c.page; t.y = c.y; t.zoom = S.reader.zoom; t.at = Date.now();
  if (c.x == null) delete t.x; else t.x = c.x;
  saveTabs();
}
function addTab(id) {
  let t = S.tabs.find((x) => x.id === id);
  if (!t) {
    t = { id, page: null, y: 0, zoom: 1, at: Date.now() };
    S.tabs.push(t);
    while (S.tabs.length > MAX_TABS) { const old = S.tabs.filter((x) => x.id !== id).sort((a, b) => a.at - b.at)[0]; S.tabs = S.tabs.filter((x) => x !== old); }
  }
  t.at = Date.now();
  saveTabs();
  return t;
}
// the tabs in the order the owner dragged them to (kept on this device as the tabs are; the least recently used still goes first
// when there are too many — by when it was last looked at, not by where it stands)
function moveTabs(ids) {
  const by = new Map(S.tabs.map((t) => [t.id, t]));
  const next = ids.map((id) => by.get(id)).filter(Boolean);
  for (const t of S.tabs) if (!next.includes(t)) next.push(t);
  S.tabs = next; saveTabs();
  readerTabsSig = JSON.stringify(tabInfo());
}
function switchTab(id) { if (id && id !== S.readerId) openFile(id, { tab: true, replace: true }); }
function closeTab(id) {
  const i = S.tabs.findIndex((x) => x.id === id);
  if (i < 0) { if (id === S.readerId) history.back(); return; }
  S.tabs.splice(i, 1); saveTabs();
  if (id !== S.readerId) { if (S.reader) S.reader.setTabs(tabInfo()); return; }
  const next = S.tabs[i] || S.tabs[i - 1];
  if (next) openFile(next.id, { tab: true, replace: true, noRemember: true });
  else history.back();   // the last tab: back to the shelf
}
// the papers left open, newest first: a tap goes back to one, × closes it, 모두 닫기 closes them all (undone from the toast)
function tabsSheet() { tabsPanel(null); }
function tabsPanel(anchor) {
  document.querySelectorAll('.menu-wrap').forEach((m) => m.remove());
  const list = S.tabs.slice().sort((x, y) => y.at - x.at);
  if (!list.length) return;
  const where = (t) => {
    const f = fileById(t.id), st = S.state.files[t.id];
    const pg = t.page != null ? t.page : st && !st.done ? st.page : null;
    return [t.id === S.readerId ? '지금 보는 문서' : '', f && f.pages && pg != null ? pageOf({ page: pg, o: st && st.o }, f.pages) : ''].filter(Boolean).join(' · ');
  };
  const sheetLike = !anchor || (innerWidth < 600 && matchMedia('(pointer: coarse)').matches);
  const w = el('div', 'menu-wrap tabs-wrap' + (sheetLike ? ' as-sheet' : ''), `<div class="menu tabs-pop" role="dialog" aria-label="열린 문서" tabindex="-1">
    <div class="tp-h"><b>열린 문서</b><span class="tp-n">${list.length}</span><button type="button" class="tp-all">모두 닫기</button></div>
    <ul class="tp-list">${list.map((t) => { const f = fileById(t.id); return `<li class="${t.id === S.readerId ? 'on' : ''}"><button type="button" class="tp-go" data-go="${t.id}"><span class="thumb" data-thumb="${f && f.thumb ? f.id : ''}">${coverMark(f && f.stars)}</span><span class="tp-m"><b>${f ? nameHtml(f) : ''}</b><small>${esc(where(t))}</small></span></button>${S.reader && t.id!==S.readerId ? `<button type="button" class="tp-compare" data-compare="${t.id}">비교</button>` : ''}<button type="button" class="ib tp-x" data-x="${t.id}" aria-label="닫기" title="닫기">${I.close}</button></li>`; }).join('')}</ul></div>`);
  document.body.appendChild(w);
  const m = $('.menu', w);
  if (!sheetLike) {
    const r = anchor.getBoundingClientRect(), mw = m.offsetWidth;
    const left = Math.max(8, Math.min(innerWidth - mw - 8, r.right - mw));
    m.style.left = left + 'px'; m.style.top = (r.bottom + 6) + 'px';
    m.style.transformOrigin = `${Math.round(Math.min(mw, Math.max(0, r.right - left)))}px 0`;
  }
  lazyThumbs();
  requestAnimationFrame(() => w.classList.add('in'));
  const close = () => { document.removeEventListener('keydown', onKey, true); w.classList.remove('in'); w.classList.add('out'); setTimeout(() => w.remove(), 140); };
  const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); close(); } };
  document.addEventListener('keydown', onKey, true);
  m.focus({ preventScroll: true });
  w.addEventListener('click', (e) => {
    if (!e.target.closest('.menu')) { close(); return; }
    const cmp=e.target.closest('[data-compare]');
    if (cmp) { close(); compareFile(cmp.dataset.compare); return; }
    if (e.target.closest('.tp-all')) { close(); closeAllTabs(); return; }
    const x = e.target.closest('[data-x]');
    if (x) {
      const li = x.closest('li'); li.classList.add('going');
      setTimeout(() => { li.remove(); const n = m.querySelectorAll('.tp-list li').length; $('.tp-n', m).textContent = n; if (!n) close(); }, 160);
      closeTab(x.dataset.x);
      if (!S.reader) render();
      return;
    }
    const g = e.target.closest('[data-go]');
    if (g) { close(); if (S.reader) switchTab(g.dataset.go); else openFile(g.dataset.go, { tab: true }); }
  });
}
function closeAllTabs() {
  const before = S.tabs.map((t) => ({ ...t }));
  if (!before.length) return;
  if (S.reader) rememberTab();
  const kept = S.tabs.map((t) => ({ ...t }));
  S.tabs = []; saveTabs();
  if (S.readerId) history.back(); else render();
  toast(`열린 문서 ${kept.length}개를 닫았습니다`, 6000, { label: '되돌리기', fn: () => { S.tabs = kept; saveTabs(); if (S.reader) S.reader.setTabs(tabInfo()); render(); } });
}

function renderTree() {
  const box = $('.tree');
  const walk = (parent, depth) => childFolders(parent).map((f) => `<button data-folder="${f.id}" class="${S.view.kind === 'home' && S.view.folder === f.id && !S.q ? 'on' : ''}" style="--d:${depth}">${I.folder}<span>${esc(f.name)}</span></button>` + (depth < 3 ? walk(f.id, depth + 1) : '')).join('');
  const html = walk(null, 0);
  // (before the shelf is known — a new device's first moments — nothing is said: '폴더가 없습니다' would be a guess)
  paint(box, html || (S.indexKnown ? '<p class="tree-empty">폴더가 없습니다</p>' : ''));
}

function renderUsage() {
  const used = S.index.files.reduce((s, f) => s + (f.size || 0), 0), free = CAP;
  setText($('.usage-t'), S.indexKnown ? `${size(used)} / 9GB` + (used >= CAP ? ' · 가득 참' : used >= CAP * 0.9 ? ' · 거의 참' : '') : '');
  const bar = $('.usage-bar i'), w = Math.min(100, 100 * used / free) + '%';
  if (bar.style.width !== w) bar.style.width = w;
  const live = liveFiles(), n = live.length, have = live.filter((f) => S.cached.has(f.id)).length;
  setText($('.usage-d'), n ? (have >= n ? `이 기기에 모두 있음 · ${n}편` : `이 기기에 ${have} / ${n}편`) : '');
}

function renderCrumbs() {
  const c = $('.crumbs');
  const one = S.q ? '찾기' : lawView() ? (S.view.kind === 'cases' ? '판례' : '법령') : S.view.kind === 'papers' ? '논문' : S.view.kind === 'write' ? '다듬기' : S.view.kind === 'memos' ? '메모' : S.view.kind === 'trash' ? '휴지통' : '';
  if (one) { paint(c, `<b>${one}</b>`); return; }
  const path = folderPath(S.view.folder);
  const html = path.length ? [`<button data-folder="">책장</button>`, ...path.map((f, i) => i === path.length - 1 ? `<b>${esc(f.name)}</b>` : `<button data-folder="${f.id}">${esc(f.name)}</button>`)].join('<span class="sl">›</span>') : '<b>책장</b>';
  if (paint(c, html) && path.length) c.scrollLeft = c.scrollWidth;   // (too long for the bar: the open folder is the part kept in sight)
}

const SORTS = [['added', '최근 올린 순'], ['opened', '최근 읽은 순'], ['published', '발간일 순'], ['stars', '★ 순'], ['name', '이름순']];
const sortLabel = () => (SORTS.find((x) => x[0] === S.sort) || SORTS[0])[1];
function renderTools() {
  const t = $('.tools');
  if (S.select) {
    const n = S.select.files.size + S.select.folders.size;
    // (the same buttons, type and height as the bar has when nothing is picked: only what they do changes)
    paint(t, `<span class="sel-n" aria-live="polite"><b>${n}</b><span>개 선택</span></span><button class="btn" data-t="move" ${n ? '' : 'disabled'}>${MI.move}<span>옮기기</span></button><button class="btn" data-t="save" ${n ? '' : 'disabled'}>${MI.save}<span>저장</span></button><button class="btn" data-t="trash" ${n ? '' : 'disabled'}>${I.trash}<span>휴지통으로</span></button><span class="sp"></span><button class="btn ghost" data-t="endsel">${I.close}<span>선택 끝</span></button>`);
    return;
  }
  if (S.view.kind === 'trash' && !S.q) {
    const any = S.index.files.some((f) => f.trashed) || S.index.folders.some((f) => f.trashed);
    paint(t, `<span class="hint">휴지통의 파일은 7일 동안 보관된 뒤 자동으로 지워집니다</span>${any ? '<button class="btn danger" data-t="empty">휴지통 비우기</button>' : ''}`);
    return;
  }
  if (lawView() || S.view.kind === 'memos') { paint(t, ''); return; }
  // a phone: one line — the search, then the order (an icon that says which) and ＋ (새 폴더 · 올리기 · 여러 개 고르기); the
  // same during a search, so the search box never jumps up when the first search runs
  if (narrow() && S.view.kind === 'home') {
    paint(t, `<button type="button" class="btn ghost tool-sort" data-t="sort" aria-label="정렬: ${sortLabel()}" title="${sortLabel()}">${I.sort}</button><button type="button" class="btn ghost tool-add" data-t="add" aria-label="새 폴더 · 올리기" title="새 폴더 · 올리기">${I.plus}</button>`);
    return;
  }
  if (S.q) { paint(t, ''); return; }
  // 모두 저장: this folder's papers and its folders' (at the top, the whole shelf — its size asked about first)
  const all = S.view.kind === 'home' ? (S.view.folder ? '모두 저장' : '책장 전체 저장') : '';
  paint(t, `<button class="btn" data-t="newfolder">${I.newfolder}<span>새 폴더</span></button><button class="btn" data-t="upload">${I.up}<span>올리기</span></button>${all ? `<button class="btn" data-t="saveall" aria-label="${all}" title="${S.view.folder ? '이 폴더와 하위 폴더의 파일을 모두 저장' : '책장의 파일을 모두 저장'}">${MI.save}<span>${all}</span></button>` : ''}<span class="sp"></span><button class="btn ghost" data-t="sort">${I.sort}<span>${sortLabel()}</span></button>`);
}

function sorted(files) {
  const opened = (f) => (S.state.files[f.id] && S.state.files[f.id].at) || 0;
  const pub = (f) => (infoOf(f) || {}).date || '';
  const by = { added: (a, b) => b.added - a.added, published: (a, b) => (pub(b) > pub(a) ? 1 : pub(b) < pub(a) ? -1 : b.added - a.added), name: (a, b) => a.name.localeCompare(b.name, 'ko', { numeric: true }), opened: (a, b) => opened(b) - opened(a) || b.added - a.added, stars: (a, b) => gradeRank(b.stars) - gradeRank(a.stars) || b.added - a.added }[S.sort];
  return files.slice().sort(by);
}

// the shelf's list: its heading and its rows, each row kept as it is while it reads the same (patchList). A new device whose
// shelf is not known yet shows grey rows where the papers will be (as many as last time), never '아직 올린 PDF가 없습니다'
const LASTN = 'shelf.lastN';
const lastN = () => { try { const n = Number(localStorage.getItem(LASTN)); return n > 0 ? Math.min(n, 14) : 8; } catch (e) { return 8; } };
function noteLastN() { try { localStorage.setItem(LASTN, String(liveFiles().filter((f) => !f.folder).length + childFolders(null).length)); } catch (e) { /* this time only */ } }
// A single disclosure, only on the root shelf. Read excerpts lazily, and
// never include marks from papers that have been moved to the trash.
function readingWidget(container, show) {
  if (!container) return;
  container.hidden = !show;
  if (!show) { container.open = false; container.replaceChildren(); return; }
  const files = new Map(liveFiles().map(f=>[f.id,f]));
  const pos = S.state.files || {}, pair = S.lastPair;
  const both = pair?.a?.id && pair?.b?.id && pair.a.id !== pair.b.id && files.has(pair.a.id) && files.has(pair.b.id);
  let id;
  for (const k of files.keys()) if (pos[k]?.at && !pos[k].done && (!id || pos[k].at>pos[id].at)) id=k;
  const title = id => stem(files.get(id).name);
  if (!id && !both && ![...files.keys()].some(k=>pos[k]?.at)) { container.hidden=true; return; }
  const summary = el('summary');
  summary.textContent = '이어 읽기';
  if (both) {
    const hint=el('small');hint.textContent=' 두 편 함께 열기';summary.append(hint);
  }
  const links = el('div','resume-links');
  container.replaceChildren(summary,links);
  const add = (label,description,run) => {
    const b = el('button'); b.type='button';
    const small = el('small'); small.textContent=label;
    const name = el('span'); name.textContent=description;
    b.append(small,name); b.onclick=run; links.append(b);
  };
  let version=0;
  const populate = async () => {
    if (!container.open || links.childElementCount) return;
    const ticket=++version;
    // A comparison keeps its own two places. Don't let it hide later solo reading
    // of either paper. Ignore sub-percent differences from fitting the same page.
    const paired = both && [pair.a,pair.b].find(item=>item.id===id);
    const recent = pos[id];
    if (id && (!paired || recent.page!==paired.page ||
        (Number.isFinite(recent.y) && Number.isFinite(paired.y) && Math.abs(recent.y-paired.y)>=.01))) {
      const page = recent.page||0, label = pageLabel(id,page);
      const pdf = paired && Number.isInteger(recent.o) && recent.o!==0 ? ' (PDF '+(page+1)+'쪽)' : '';
      add('최근 논문 · '+label+pdf,title(id),()=>openFile(id));
    }
    if (both) {
      const group=el('div','resume-pair');
      for (const item of [pair.a,pair.b]) {
        const line=el('button');line.type='button';
        const t=el('span');t.textContent=title(item.id);
        const num=el('small');num.textContent=((Number(item.page)||0)+1)+(files.get(item.id).pages?' / '+files.get(item.id).pages:'쪽');
        line.append(t,num);
        line.onclick=()=>openFile(item.id,{page:item.page,y:item.y,zoom:item.zoom,...(Number.isFinite(item.x)?{x:item.x}:{}),resume:true});
        group.append(line);
      }
      const reopen=el('button','resume-both','두 편 함께 열기 ↗');reopen.type='button';
      group.append(reopen);
      if (paired) links.append(group); else links.prepend(group);
      reopen.onclick=async()=>{
        if (![pair.a,pair.b].every(p=>liveFiles().some(f=>f.id===p.id))) return;
        const rd = await openFile(pair.a.id,{page:pair.a.page,y:pair.a.y,zoom:pair.a.zoom,...(Number.isFinite(pair.a.x)?{x:pair.a.x}:{}),resume:true});
        if (rd && !rd.dead && S.reader===rd) await compareFile(pair.b.id,pair.b.page,pair.b,pair.a);
      };
    }
    let last;
    for (const [key,marks] of await allMarks()) {
      if (!files.has(key)) continue;
      for (const m of marks) if (m.text && Number(m.t)>0 && (!last || +m.t>+last.m.t)) last={key,m};
    }
    if (!links.isConnected || !container.open || version!==ticket) return;
    if (last) {
      const {key,m} = last;
      add('최근 표시 · '+title(key)+' · '+pageLabel(key,m.p),m.text,()=>openFile(key,{page:m.p,mark:m.id}));
      links.lastElementChild.classList.add('resume-mark');
    } else if (!links.childElementCount) { links.textContent='이 기기에 저장된 표시가 없습니다.'; }
  };
  container.ontoggle = () => { if (!container.open) {version++;links.replaceChildren();} else populate(); };
  if (container.open) populate();
}

function libFrame(c) {
  const f = c._lib;
  if (f && f.head.parentNode === c && f.list.parentNode === c && c.firstElementChild === f.head && f.list.nextElementSibling === null) return f;
  c.innerHTML = '<div class="list-h"></div><details class="resume-read" hidden></details><div class="list"></div>';
  c._html = null; c._first = undefined;
  return (c._lib = { head: c.firstElementChild, resume:c.firstElementChild.nextElementSibling, list: c.lastElementChild });
}
function renderFolder(c, folder) {
  const folders = childFolders(folder), live = liveFiles();
  const files = sorted(live.filter((f) => (f.folder ?? null) === (folder ?? null)));
  if (!folders.length && !files.length && !S.indexKnown && !folder) {   // (the shelf not known yet: its shape, in grey)
    const fr = libFrame(c);
    paint(fr.head, listHeadInner('전체').replace('data-selall', 'disabled aria-hidden="true" tabindex="-1"'));   // (its place, not yet its use)
    fr.head.hidden = narrow() && !S.select;
    patchList(fr.list, Array.from({ length: lastN() }, (_, i) => i), (i) => 'sk:' + i, () => '<div class="sk-row" aria-hidden="true"></div>');
    if (!fr.list.classList.contains('sk-list')) fr.list.classList.add('sk-list');
    setAttr(c, 'aria-busy', 'true');
    return;
  }
  setAttr(c, 'aria-busy', null);
  if (c._lib && c._lib.list.classList.contains('sk-list')) c._lib.list.classList.remove('sk-list');
  if (!folders.length && !files.length) {
    const binned = !folder && (S.index.files.some((f) => f.trashed) || S.index.folders.some((f) => f.trashed));   // (all of it put in the trash: said where it is)
    // (a shelf the server has not told of — no answer on a new device — is not called empty)
    const unknown = !folder && S.indexSrc !== 'server' && S.indexSrc !== 'store';
    const html = `<div class="empty-big">${I.pdf}<p>${folder ? '이 폴더는 비어 있습니다' : binned ? '책장이 비어 있습니다' : unknown ? '책장을 아직 불러오지 못했습니다' : '아직 올린 PDF가 없습니다'}</p>${unknown ? `<p class="sub">${navigator.onLine ? '책장 서버에 닿으면 바로 보여 드립니다.' : '인터넷에 연결되면 바로 보여 드립니다.'}</p>` : `${binned ? '<p class="sub">버린 파일은 <button class="link" data-go-trash>휴지통</button>에서 7일 동안 되살릴 수 있습니다.</p>' : ''}<p class="sub">PDF를 여기로 끌어다 놓거나 <button class="link" data-t="upload">올리기</button>를 누르세요.</p>`}</div>`;
    paint(c, html); return;
  }
  const fr = libFrame(c);
  // 책장 by mark (★ · △ · ✕): the papers with it from this folder down, one list, each with its folder's name
  const mf = mfOn();
  readingWidget(fr.resume,!folder && !mf && !S.select);
  if (mf) {
    const hits = sorted(live.filter((f) => mf.test(f) && inSubtree(f.folder, folder)));
    const label = `${mf.glyph} ${mf.name()} · ${hits.length}편`;
    paint(fr.head, narrow() && !S.select ? `<h2 class="sec-h">${esc(label)}</h2><button type="button" class="link mk-all" data-mf="">모두 보기</button>` : listHeadInner(label));
    if (fr.head.hidden) fr.head.hidden = false;
    patchList(fr.list, hits.length ? hits.map((f) => ({ f })) : [{ none: 1 }], (x) => (x.f ? 'f:' + x.f.id : 'mf:none'), (x) => (x.f ? fileRow(x.f, '', true) : `<p class="none">${esc(mf.name())} 표지를 단 논문이 ${folder ? '이 폴더에 ' : ''}없습니다</p>`));
    return;
  }
  paint(fr.head, listHeadInner(folder ? `${folders.length + files.length}개` : files.length ? '전체' : '폴더'));
  // (a phone keeps its first rows high: the heading and 전체 선택 show only while picking)
  const hideHead = narrow() && !S.select;
  if (fr.head.hidden !== hideHead) fr.head.hidden = hideHead;
  patchShelfRows(fr.list, folders, files, live);
}

const boxes = () => !S.q && S.view.kind !== 'trash';   // rows carry a checkbox here
const allPicked = () => { const all = shownItems(); return !!S.select && all.files.length + all.folders.length > 0 && all.files.every((id) => S.select.files.has(id)) && all.folders.every((id) => S.select.folders.has(id)); };
function listHeadInner(label) {   // the list's heading, with 전체 선택 at its right (it picks what this list shows); 책장's marks to sort by beside it
  const mf = S.view.kind === 'home' && !S.q && S.indexKnown && !narrow() && anyMarked() ? mfHtml() : '';
  return `<h2 class="sec-h">${esc(label)}</h2>${mf}${boxes() ? `<button type="button" class="sec-act" data-selall>${allPicked() ? '선택 해제' : '전체 선택'}</button>` : ''}`;
}
function listHead(label) { return `<div class="list-h">${listHeadInner(label)}</div>`; }
function pickAll() {   // everything in this list, or nothing if it already was
  const all = shownItems();
  if (allPicked()) S.select = null;
  else { S.select = S.select || { files: new Set(), folders: new Set() }; all.files.forEach((id) => S.select.files.add(id)); all.folders.forEach((id) => S.select.folders.add(id)); }
  render();
}
const ckBox = (on) => `<button type="button" class="ck" data-ck aria-label="선택" aria-pressed="${on ? 'true' : 'false'}">${I.check}</button>`;
function patchShelfRows(list, folders, files, live) {
  // Count direct children once per draw. A search still shows the full size of each matching folder.
  const counts = new Map();
  if (folders.length) {
    const add = id => counts.set(id, (counts.get(id) || 0) + 1);
    for (const f of live) add(f.folder);
    for (const d of S.index.folders) if (!d.trashed) add(d.parent);
  }
  patchList(list, [...folders.map((d) => ({ d })), ...files.map((f) => ({ f }))], (x) => (x.d ? 'd:' + x.d.id : 'f:' + x.f.id), (x) => (x.d ? folderRow(x.d, counts.get(x.d.id) || 0) : fileRow(x.f)));
}
function folderRow(f, n) {
  const sel = S.select && S.select.folders.has(f.id);
  return `<div class="row folder ${sel ? 'sel' : ''}" data-fid="${f.id}"><span class="ficon">${I.folder}${boxes() ? ckBox(sel) : ''}</span><span class="meta"${S.view.kind === 'trash' ? '' : ' role="button" tabindex="0"'}><b>${esc(f.name)}</b><span class="sub">${n ? n + '개' : '비어 있음'}</span></span>${S.select ? '' : `<button class="ib more" data-fmenu="${f.id}" aria-label="폴더 메뉴">${I.more}</button>`}</div>`;
}

function fileRow(f, extra = '', showFolder = !!S.q) {
  const s = S.state.files[f.id];
  const sel = S.select && S.select.files.has(f.id);
  const where = showFolder && f.folder ? esc((folderById(f.folder) || {}).name || '') : '';
  return `<div class="row file ${sel ? 'sel' : ''} ${f.stars === -1 ? 'dim' : ''}" data-file="${f.id}">
    <span class="thumb" data-thumb="${f.thumb ? f.id : ''}">${coverMark(f.stars, drawNow(f))}${readBar(f, s)}${boxes() ? ckBox(sel) : ''}</span>
    <span class="meta"${S.view.kind === 'trash' ? '' : ' role="button" tabindex="0"'}><b>${nameHtml(f)}</b><span class="sub">${f.stars === -3 ? `<span class="mk-done">${gradeSVG(-3)}${esc(markName(-3))}</span>` : ''}${subBits(f, where)}<span class="ocr-p">${isScan(f) ? (OCR.id === f.id ? ` · 글자 읽는 중 ${OCR.done}/${OCR.total}쪽` : needsOcr(f) ? ' · 스캔본' : '') : ''}</span></span>${extra}</span>
    <span class="here ${S.cached.has(f.id) ? 'on' : ''}" title="${S.cached.has(f.id) ? '이 기기에 받아 둠' : ''}">${S.cached.has(f.id) ? I.device : ''}</span>
    ${S.select || S.view.kind === 'trash' ? '' : `<button type="button" class="ib pub-edit" data-edit-pub="${f.id}" aria-label="${esc(stem(f.name))} 학술지 정보 수정" title="학술지 정보 수정">${MI.rename}</button>`}
    ${S.select ? '' : `<button class="ib more" data-menu="${f.id}" aria-label="파일 메뉴">${I.more}</button>`}</div>`;
}

// the line under a paper's name, in pieces: the journal (and a folder's name) give way with … on a narrow screen, the date never
// does (.row .sub is a flex row; each piece carries its own ' · ' before it)
function subBits(f, where) {
  const b = paperBits(f), out = [], chk = S.view.kind !== 'trash' && !!offerOf(f);
  if (b && chk) b.p = '';   // (' · 권호 확인 필요' says no more than the '확인 필요' at the end)
  const put = (c, h) => out.push(`<span class="${c}">${out.length ? ' · ' : ''}${h}</span>`);
  if (b && b.j) put('sub-cut', b.j);
  if (b && b.d) put('sub-keep', b.d + b.p);
  else if (b && b.p) out.push(`<span class="sub-keep">${b.p}</span>`);   // (' · 권호 확인 필요' carries its own dot)
  if (!(b && (b.j || b.d)) && f.pages) put('sub-keep', f.pages + '쪽');
  if (where) put('sub-cut', where);
  if (f.pending) put('sub-keep', '정리하는 중');
  // (a name or a line only one witness gave: a small word at the end, the date still in view — none for a confirmed paper)
  if (chk) out.push(`<span class="sub-chk" data-chk="${f.id}" role="button" tabindex="0" title="정보 확인">확인 필요</span>`);
  return out.join('');
}

// how far a paper has been read: a thin line along the foot of its cover (none before the first page is left, or once read through)
function readBar(f, s) {
  if (!s || s.done || !f.pages || f.pages < 2 || !(s.page > 0)) return '';
  const p = Math.min(100, Math.max(4, Math.round(100 * (s.page + 1) / f.pages)));
  return `<i class="th-read" style="--p:${p}%" title="${s.page + 1} / ${f.pages}쪽까지 읽음"></i>`;
}
function gradeRank(v) { return v > 0 ? v : v === -3 ? 0.75 : v === -2 ? 0.5 : v === -1 ? -1 : 0; }   // ★★★ ★★ ★ ✓ △ (none) ✕
function coverMark(v, draw = false) { return v ? `<i class="cover-mark" data-g="${v}" aria-label="${v > 0 ? '별 ' + v + '개' : v === -3 ? '체크' : v === -2 ? '세모' : '엑스'}">${draw ? penDraw(v) : gradeSVG(v)}</i>` : ''; }
// the mark just given is drawn by the pen on its cover in the list, once (the next drawing of the list puts it in place)
let justRated = null;
const drawNow = (f) => { if (!justRated || justRated.id !== f.id) return false; const fresh = Date.now() - justRated.at < 1500; justRated = null; return fresh; };

function shownItems() {   // what the list in view shows (전체 선택 picks these)
  const mf = mfOn();
  if (mf) return { files: liveFiles().filter((f) => mf.test(f) && inSubtree(f.folder, S.view.folder)).map((f) => f.id), folders: [] };
  if (S.view.kind === 'home') return { files: liveFiles().filter((f) => (f.folder ?? null) === (S.view.folder ?? null)).map((f) => f.id), folders: childFolders(S.view.folder).map((f) => f.id) };
  return { files: [], folders: [] };
}
function renderTrash(c) {
  const fs = S.index.folders.filter((f) => f.trashed), files = S.index.files.filter((f) => f.trashed || folderTrashed(f.folder));
  const topFiles = files.filter((f) => f.trashed && !folderTrashed(f.folder));
  if (!fs.length && !topFiles.length) { paint(c, `<div class="empty-big">${I.trash}<p>휴지통이 비어 있습니다</p></div>`); return; }
  paint(c, '<div class="list">' +
    fs.map((f) => `<div class="row folder"><span class="ficon">${I.folder}</span><span class="meta"><b>${esc(f.name)}</b><span class="sub"><span class="sub-cut">${date(f.trashed)}에 버림</span><span class="sub-keep"> · ${keepLeft(f.trashed)}</span></span></span><button class="btn small" data-restore-folder="${f.id}">되살리기</button><button class="btn small danger ghost" data-purge-folder="${f.id}">영구 삭제</button></div>`).join('') +
    topFiles.map((f) => `<div class="row file"><span class="thumb" data-thumb="${f.thumb ? f.id : ''}"></span><span class="meta"><b>${nameHtml(f)}</b><span class="sub"><span class="sub-cut">${size(f.size)} · ${date(f.trashed)}에 버림</span><span class="sub-keep"> · ${keepLeft(f.trashed)}</span></span></span><button class="btn small" data-restore="${f.id}">되살리기</button><button class="btn small danger ghost" data-purge="${f.id}">영구 삭제</button></div>`).join('') + '</div>');
}

/* ---------- 보관고: papers deleted for good wait 60 days on the server (under the trash, quietly; none: nothing at all) ----------
   The list is kept here and drawn with the trash at once; it is asked again when the trash is opened (at most once a minute)
   and after a deletion, and its section (at the foot, so nothing above it moves) is drawn again only when it changed. */
let attic = null, atticAt = 0, atticP = null;
function atticLoad(force) {
  if (atticP) return atticP;
  if (!syncOn || noNet() || (!force && Date.now() - atticAt < 60e3)) return Promise.resolve(attic);
  atticP = (async () => {
    const items = []; let cursor = null, n = 0;
    try { do { const d = await api.attic(cursor); items.push(...((d && d.items) || [])); cursor = d && d.next; } while (cursor && ++n < 20); }
    catch (e) { return attic; }
    atticAt = Date.now();
    const was = JSON.stringify(attic); attic = items;
    if (JSON.stringify(items) !== was && S.view.kind === 'trash' && !S.q) atticPaint($('.content'));
    return attic;
  })().finally(() => { atticP = null; });
  return atticP;
}
function atticLeft(exp) { const d = Math.ceil((exp - Date.now()) / 86400e3); return d > 1 ? `${d}일 남음` : '곧 지워짐'; }
const atticRow = (x) => `<div class="row file attic-row"><span class="meta"><b>${nameHtml(x)}</b><span class="sub"><span class="sub-cut">${size(x.size)} · ${date(x.purgedAt)}에 지움</span><span class="sub-keep"> · ${atticLeft(x.expires)}</span></span></span><button class="btn small" data-attic-back="${x.id}">되살리기</button></div>`;
function atticPaint(c) {
  if (!c || S.view.kind !== 'trash' || S.q) return;
  let sec = c.querySelector(':scope > .attic');
  if (!attic || !attic.length) { if (sec) sec.remove(); return; }
  if (!sec) { sec = el('section', 'attic'); c.appendChild(sec); }
  paint(sec, `<h2 class="sec-h">보관고 · 60일 <small>휴지통에서 지운 파일</small></h2><div class="list">${attic.map(atticRow).join('')}</div>`);
}
// one back onto the shelf (its old folder if it is still there): the shelf then comes as any change does (pull)
const atticBusy = new Set();
async function atticBack(id) {
  if (noNet()) { toast(unreached('할 수 있습니다')); return; }
  if (atticBusy.has(id)) return;
  atticBusy.add(id);
  try {
    await api.atticRestore(id);
    attic = (attic || []).filter((x) => x.id !== id); atticPaint($('.content'));
    for (let i = 0; i < 30 && pulling; i++) await new Promise((r) => setTimeout(r, 100));
    await pull();
    toast('책장에 되살렸습니다');
  } catch (e) {
    if (e && e.code === 'exists') toast('같은 파일이 책장이나 휴지통에 있어 되살리지 않았습니다', 5000);
    else if (e && e.code === 'not_found') { toast('이미 되살렸거나 보관 기간이 지났습니다', 4000); atticLoad(true); }
    else toast(offline(e) ? unreached('할 수 있습니다') : '되살리지 못했습니다. 다시 해 주세요.', 4200);
  } finally { atticBusy.delete(id); }
}

/* ---------- search: names at once, then the text of every page ---------- */
// 찾기 compares text as a reader reads it: spaces and case ignored, and hanja read in Hangul (憲法裁判所 is found by 헌법재판소,
// 理論 by 이론; a query in hanja finds the Hangul too). flat: the compared letters; map: each one's place in the text itself.
function findForm(t) {
  t = String(t || '');
  const han = naming.HAS_HAN.test(t), src = han ? naming.searchForm(t) : t;
  let flat = ''; const map = [];
  for (let i = 0; i < t.length; i++) if (!/\s/.test(t[i])) { flat += src[i].toLowerCase(); map.push(i); }
  return { flat, map, han };
}
function findKey(q) {   // the query in both forms: as typed (hanja read), and as compared with text that has hanja
  const plain = naming.hangulize(String(q || '').replace(/\s+/g, '')).toLowerCase();
  return { plain, soft: naming.soft(plain) };
}
const keyFor = (k, f) => (f.han ? k.soft : k.plain);
/* 찾기 is drawn once for each question (and each change in the papers that have texts): a redraw for anything else — a ★ given
   on another device, a paper's line filled in, the shelf's sync — leaves its answers where they are and only sets right the
   rows that changed. A new question keeps the last answer on screen, dimmed, until the new one has something to show (or a
   moment has passed). While the pages are read, papers are added at the foot as they are found; they are put in order of how
   often the words are found once every paper has been read — rows do not jump about while one reads them. */
let searchGen = 0;
const textSig = () => liveFiles().filter((f) => f.text).map((f) => f.id + (f.ocr || '')).join(',');
function renderSearch(c) {
  const q = S.q, key = q.replace(/\s+/g, '').toLowerCase(), k2 = findKey(q);
  const sig = k2.plain + '\u0001' + textSig();
  const old = c._sv && c._sv.root.parentNode === c && !c._sv.dead ? c._sv : null;
  if (old && old.sig === sig) { old.patch(); return; }
  const gen = ++searchGen;
  const root = el('div', 'find-res');
  const live = () => searchGen === gen && !!S.q && root.isConnected;
  // a decision's or judgment's number, or an article: that first (the decision, the judgment, the article's text), then the
  // papers that cite it
  const caseNo = cases.caseQuery(q), courtNo = !caseNo && laws.courtQuery(q), artQ = !caseNo && !courtNo && laws.articleQuery(q);
  root.innerHTML = `${caseNo ? '<div class="case-sec"></div>' : courtNo ? '<div class="court-sec"></div>' : artQ ? '<div class="art-sec slot-art"></div>' : ''}<h2 class="sec-h">이름</h2><div class="list name-hits"></div><p class="none name-none" hidden>이름이 맞는 파일이 없습니다</p>
    <div class="mark-sec" hidden><h2 class="sec-h">내 표시 <span class="sec-n mark-n"></span></h2><div class="list mark-list"></div></div>
    <h2 class="sec-h">본문 <span class="sec-n text-n"></span></h2><div class="list text-hits"></div>
    <div class="law-list"><button type="button" class="more text-more" hidden></button></div><p class="none text-none" hidden></p>`;
  const batch = 80, more = $('.text-more', root);
  const sv = { sig, gen, root, hits: null, marks: null, committed: false,
    query: k2.plain, limit: old?.query === k2.plain ? old.limit : batch };
  const nameList = $('.name-hits', root), box = $('.text-hits', root), n = $('.text-n', root), none = $('.text-none', root);
  const named = (name) => { const f = findForm(name); return f.flat.includes(keyFor(k2, f)); };
  const names = () => {
    const activeFiles = liveFiles();
    sv.fileCount = activeFiles.length;
    const nameHits = sorted(activeFiles.filter((f) => named(f.name))), folderHits = S.index.folders.filter((f) => !f.trashed && !folderTrashed(f.id) && named(f.name));
    patchShelfRows(nameList, folderHits, nameHits, activeFiles);
    const any = !!(nameHits.length || folderHits.length);
    if ($('.name-none', root).hidden !== any) $('.name-none', root).hidden = any;
  };
  const drawHits = () => {
    if (!sv.hits) return;
    const { results, done, all, unread } = sv.hits;
    patchList(box, results.slice(0, sv.limit), (r) => r.f.id, (r) => fileRow(r.f, snipsHtml(r, q)));
    more.hidden = results.length <= sv.limit;
    if (!more.hidden) setText(more, `더 보기 · ${sv.limit} / ${results.length}편`);
    const missed = Math.max(0, sv.fileCount - all) + unread;
    const nt = done < all || results.length ? '' : !missed ? '본문에서 찾지 못했습니다' :
      missed < sv.fileCount ? '확인한 본문에서 찾지 못했습니다' : '검색할 본문을 읽지 못했습니다';
    setText(none, nt); if (none.hidden !== !nt) none.hidden = !nt;
    setText(n, done < all ? `찾는 중 ${done}/${all}` : [results.length && `${results.length}개 파일`, missed && `${missed}편 미확인`].filter(Boolean).join(' · '));
  };
  more.onclick = () => {
    if (!live() || more.hidden || !sv.committed) return;
    const first = sv.limit, focused = document.activeElement === more;
    sv.limit += batch;
    drawHits(); lazyThumbs();
    if (focused) box.children[first]?.querySelector('.meta')?.focus({ preventScroll: true });
  };
  const drawMarks = () => {
    if (!sv.marks) return;
    const { hits, offs } = sv.marks, total = hits.reduce((t, r) => t + r.snips.length, 0), sec = $('.mark-sec', root);
    if (sec.hidden !== !total) sec.hidden = !total;
    setText($('.mark-n', root), total ? `${total}개` : '');
    patchList($('.mark-list', root), hits, (r) => r.f.id, (r) => fileRow(r.f, `<span class="snips">${r.snips.slice(0, 6).map((x) => `<button class="snip mark-snip" data-open="${r.f.id}" data-page="${x.m.p}" data-mark="${esc(x.m.id)}"><em>${pageLabel(r.f.id, x.m.p, offs.get(r.f.id))}</em><i class="${x.m.kind === 'ul' ? 'uw' : 'sw'}" style="--c:${esc(x.m.color)}"></i>${x.pre ? '…' : ''}${esc(x.a)}<mark>${esc(x.w)}</mark>${esc(x.b)}${x.post ? '…' : ''}</button>`).join('')}${r.snips.length > 6 ? `<span class="snip-more">외 ${r.snips.length - 6}곳</span>` : ''}</span>`));
  };
  sv.patch = () => { names(); drawMarks(); drawHits(); lazyThumbs(); };
  // the new answer takes the old one's place in one frame, once every paper is read (or 350 ms have passed)
  const commit = () => {
    if (sv.committed || searchGen !== gen || !S.q) return;
    sv.committed = true;
    for (const x of [...c.children]) if (x !== root) x.remove();
    if (root.hidden) root.hidden = false;
    setAttr(c, 'aria-busy', null);
    lazyThumbs();
  };
  names();
  c._sv = sv; c._html = null; c._first = undefined;
  if (old) {
    old.dead = true; old.root.classList.add('is-stale'); setAttr(c, 'aria-busy', 'true');
    root.hidden = true; c.appendChild(root);
    setTimeout(commit, 350);
  } else { c.replaceChildren(root); commit(); }
  if (caseNo) caseCard($('.case-sec', root), caseNo, live);
  else if (courtNo) courtCard($('.court-sec', root), courtNo, live);
  else if (artQ) articleCard($('.art-sec', root), artQ, live);
  if (key.length < 2) { none.textContent = '두 글자 이상 넣으면 표시와 본문에서도 찾습니다'; none.hidden = false; commit(); return; }
  // my own marks: what I already found worth marking
  const fillMarks = async () => {
    const hits = await markHits(key);
    const offs = await printedOffsets(hits.map((r) => r.f.id));
    if (!live()) return;
    sv.marks = { hits, offs }; drawMarks(); lazyThumbs();
  };
  fillMarks();
  fetchAllMarks().then((changed) => { if (changed && searchGen === gen && S.q) fillMarks(); });
  // (an article: where the papers cite it, however they write it — articleFinder)
  pageHits([key], live, (results, done, all, unread) => {
    sv.hits = { results, done, all, unread };
    // (every paper read — a moment when their texts are on this device — or the 350 ms are up: the first few found a frame
    // before the rest are never shown on their own, else the old answer would drop to them and the screen grow back)
    if (!sv.committed && done === all) commit();
    drawHits(); lazyThumbs();
  }, artQ || null);
}
// (a place an article was found in, as the page writes it — ｢행정기본법｣ 제27조 — is what the paper opens looking for)
const snipsHtml = (r, q) => `<span class="snips">${r.snips.map((s) => `<button class="snip" data-open="${r.f.id}" data-page="${s.page}" data-q="${esc(s.q || q)}"><em>${r.o == null ? (s.page + 1) + '쪽' : printedPage(s.page, r.o)}</em>…${esc(s.a)}<mark>${esc(s.w)}</mark>${esc(s.b)}…</button>`).join('')}</span>`;
/* An article asked (행정기본법 제27조): the places a page cites it, however it is written — the law's name in 「」, ｢｣ or 『』
   or bare, spaced or not, with middle dots or without, by its own name or the one lawyers use (국가계약법 ↔ 국가를 당사자로 하는
   계약에 관한 법률), a version note between ("(… 개정되기 전의 것)"), 상 after it — and the places the citation reader
   (laws.scanArticles) finds besides: an article in a list after the name ("행정기본법 제26조, 제27조"), "같은 법 제27조". Not
   제27조의2 for 제27조, nor 제27조 제2항 when 제1항 is asked, nor a longer name that ends with it (임대주택법 is not 주택법).
   Each place once: [start, end] in the page. null for what is no numbered article (헌법 전문 is found as words). */
const CIRCLES = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳';
const ART_SKIP = /[\s「」｢｣『』·ㆍ・･‧∙⋅]/;
function articleFinder(art) {
  if (!art || typeof art.art !== 'number') return null;
  const names = laws.lawAliases(art.law).sort((a, b) => b.length - a.length), id = laws.lawId(art.law);
  const tail = `제${art.art}조${art.sub ? '의' + art.sub : ''}`;
  const re = new RegExp(`(?:${names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?:\\([^()]{0,90}\\))?(?:상의|상|의)?${tail}`, 'g');
  const digits = String(art.art);
  return (txt) => {
    if (!txt || !txt.includes(digits)) return [];   // (most pages: the number is not there at all)
    // (a name in hanja, 行政基本法, read in Hangul — one letter for one — but not softened as 찾기's words are: the names asked are as laws write them)
    const h = naming.HAS_HAN.test(txt) && !/[\uD800-\uDFFF]/.test(txt) ? naming.hangulize(txt) : txt, src = h.length === txt.length ? h : txt;
    let flat = ''; const map = [];
    for (let i = 0; i < txt.length; i++) if (!ART_SKIP.test(txt[i])) { flat += src[i]; map.push(i); }
    if (!flat.includes(tail) || !(names.some((n) => flat.includes(n)) || /같은법|동법/.test(flat))) return [];
    // (the citation reader's reading of the page: its own finds, and those it reads as another country's law — a bare
    // "(형사소송법 제199조)" in a section on Japan's — which a name and a number alone must not bring back)
    const parsed = laws.scanArticlesAll(src), abroad = parsed.filter((x) => x.foreign);
    const hits = [];
    let m; re.lastIndex = 0;
    while ((m = re.exec(flat))) {
      const after = flat.slice(m.index + m[0].length, m.index + m[0].length + 6);
      if (!art.sub && /^의\d/.test(after)) continue;   // (제27조의2 is another article)
      if (art.sub && /^\d/.test(after)) continue;       // (… and 제27조의23 is not 제27조의2)
      const p = art.para && /^(?:제(\d{1,3})항|([①-⑳]))/.exec(after);
      if (p && (p[1] ? Number(p[1]) : CIRCLES.indexOf(p[2]) + 1) !== art.para) continue;   // (another 항 of it)
      const a = map[m.index], b = map[m.index + m[0].length - 1] + 1;
      if (a > 0 && /[가-힣]/.test(txt[a - 1])) {   // glued to the word before: part of another name, unless that word is 구 or 현행
        let q = a; while (q > 0 && /[가-힣]/.test(txt[q - 1])) q--;
        if (!/^(?:구|현행|신|개정)$/.test(txt.slice(q, a))) continue;
      }
      if (abroad.some((x) => x.i < b && a < x.i + x.len)) continue;
      hits.push([a, b]);
    }
    for (const x of parsed) if (!x.foreign && x.art === art.art && x.sub === art.sub && (!art.para || !x.para || x.para === art.para) && laws.lawId(x.law) === id) hits.push([x.i, x.i + x.len]);
    hits.sort((x, y) => x[0] - y[0]);
    const out = [];
    for (const h of hits) { const l = out[out.length - 1]; if (l && h[0] < l[1]) l[1] = Math.max(l[1], h[1]); else out.push(h.slice()); }
    return out;
  };
}
// every paper's page texts searched for the words (spaces and case ignored); the papers by how often, a few places each.
// A word that ends in a number does not match a longer number (헌법 제1조 is not 제10조, 2004헌마55 is not 2004헌마554).
// art: an article asked (laws.articleQuery) — its citations are looked for instead, as articleFinder reads them
async function pageHits(keys, live, onUpdate, art = null, citations = false) {
  const ks = keys.map(findKey), find = articleFinder(art);
  if (find) await Promise.race([laws.lawIndex(), new Promise((ok) => setTimeout(ok, 2500))]);   // (every law's name, for the citation reader)
  const withText = liveFiles().filter((f) => f.text);
  // the papers whose texts are on this device first (their hits show at once), then the ones fetched — a new device takes them
  // all in a few answers (bundleTexts) rather than one request a paper
  const results = [], queue = withText.filter((f) => texted.has(f.id)).concat(withText.filter((f) => !texted.has(f.id)).sort((x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0)));   // (those still to come, in the order the bundle sends them)
  if (queue.some((f) => !texted.has(f.id))) bundleTexts();
  let done = 0, unread = 0, nextPaint = 0, announcedHit = false;
  // (while the pages are read the papers stay in the order they were found; in order of how often, once all are read)
  const update = (end) => { if (live()) onUpdate(end ? results.sort((a, b) => b.n - a.n) : results, done, withText.length, unread); };
  update();
  // Share one time budget across the six I/O workers so a long shelf scan
  // leaves time for pen input and ends promptly when the sheet closes.
  let deadline = performance.now() + 10;
  const worker = async () => {
    while (queue.length && live()) {
      const f = queue.shift();
      fgUntil = Math.max(fgUntil, Date.now() + 1500);   // the background waits while 찾기 fetches
      if (bundling && !texted.has(f.id)) await bundleFor(f.id);   // (coming in the bundle: read from this device once it is here)
      if (!live()) break;
      const t = await textOf(f).catch(() => null);
      if (!Array.isArray(t?.pages) || !t.pages.some(Boolean) || (f.ocr && t.ocr !== f.ocr)) unread++;
      if (Array.isArray(t?.pages)) {
        const snips = [], passages = citations ? [] : null; let count = 0;
        for (let page=0;page<t.pages.length;page++) {
          if (page % 8 === 0 && performance.now() >= deadline) {
            await new Promise(resolve => setTimeout(resolve,0));
            deadline = performance.now() + 10;
          }
          if (page % 8 === 0 && !live()) return;
          const txt = t.pages[page];
          if (!txt || (citations && !txt.includes(ks[0].plain[0]))) continue;
          if (find) {
            for (const [a, b] of find(txt)) { count++; if (snips.length < 3) snips.push({ page, a: txt.slice(Math.max(0, a - 30), a), w: txt.slice(a, b), b: txt.slice(b, b + 40), q: txt.slice(a, b).replace(/\s+/g, ' ') }); }
            continue;
          }
          const ff = findForm(txt), flat = ff.flat, map = ff.map;
          for (const key of ks.map((k) => keyFor(k, ff))) {
            const digitEnd = /\d$/.test(key);
            let i = flat.indexOf(key);
            while (i >= 0) {
              if (!(citations && /\d/.test(txt[map[i]-1] || '')) && !(digitEnd && /\d/.test(txt[map[i + key.length - 1] + 1] || ''))) {   // the next letter in the page itself (a space between two numbers is a boundary)
                count++;
                if (snips.length < 3) { const a = map[i], b = map[i + key.length - 1] + 1; snips.push({ page, a: txt.slice(Math.max(0, a - 30), a), w: txt.slice(a, b), b: txt.slice(b, b + 40) }); }
                if (passages && passages.length < 40) passages.push(citedPassage(txt,page,map[i],map[i + key.length - 1] + 1));
              }
              i = flat.indexOf(key, i + key.length);
            }
          }
        }
        if (count) results.push({ f, n: count, snips, passages, o: t.labels && t.labels.confident && t.labels.offset != null ? t.labels.offset : null });
      }
      done++;
      // Show the first match immediately. Group later progress updates so a
      // fast local scan doesn't rebuild dozens of rows every four papers.
      if (done < withText.length && ((!announcedHit && results.length) || performance.now() >= nextPaint)) {
        announcedHit ||= results.length > 0;
        update();
        nextPaint = performance.now() + 60;
      }
    }
  };
  await Promise.all([worker(), worker(), worker(), worker(), worker(), worker()]);   // six at a time: a new device fetches every paper's texts
  update(true);
}
/* A new device's page texts in a few answers (the server's bundle: forty papers an answer) instead of one request a paper —
   찾기 and the background fetch share the one run. A server without the bundle (an older one) answers null: each paper's
   texts are then read alone, as before. */
const BUNDLE_MIN = 6;
let bundling = null, bundleNo = false;
function bundleTexts() {
  if (bundling) return bundling;
  if (bundleNo || !navigator.onLine || typeof api.textsBundle !== 'function') return Promise.resolve(false);
  const want = new Map(liveFiles().filter((f) => f.text && !texted.has(f.id)).map((f) => [f.id, f]));
  if (want.size < BUNDLE_MIN) return Promise.resolve(false);
  const puts = [];
  // (an answer that stops coming — nothing for BUNDLE_STALL — is let go: the papers not yet here are then read alone)
  const stop = new AbortController();
  let stall = 0;
  const watch = () => { clearTimeout(stall); stall = setTimeout(() => stop.abort(), BUNDLE_STALL); };
  watch();
  bundling = (async () => {
    const r = await api.textsBundle((d) => {
      watch();
      const f = want.get(d.id), t = d && d.text;
      if (!f || !t || !Array.isArray(t.pages) || (f.ocr && t.ocr !== f.ocr) || texted.has(d.id)) return;
      puts.push(store.put('texts', d.id, t).then(() => { texted.add(d.id); notePaper(d.id, t); bundleTock(); }, () => {}));
    }, { signal: stop.signal });
    await Promise.all(puts);
    if (r === null) bundleNo = true;
    return !!r;
  })().catch(() => false).finally(() => { clearTimeout(stall); bundling = null; bundleTock(); });
  return bundling;
}
// 찾기 waiting for one paper's texts from the bundle: until they are here (each paper is read as soon as its texts come, so
// the count moves as the bundle comes in), the bundle is over, or nothing has come for a while — then it is read alone
const BUNDLE_STALL = 20000, BUNDLE_WAIT = 8000;   // (the bundle let go after 20 s of nothing; 찾기 stops waiting for it after 8)
let bundleTick = null, bundleTock = () => {};
const nextTick = () => (bundleTick ||= new Promise((ok) => { bundleTock = () => { bundleTick = null; bundleTock = () => {}; ok(); }; }));
async function bundleFor(id) {
  while (bundling && !texted.has(id)) {
    let t = 0;
    const late = await Promise.race([nextTick().then(() => false), new Promise((ok) => { t = setTimeout(() => ok(true), BUNDLE_WAIT); })]);
    clearTimeout(t);
    if (late) return;
  }
}

/* ---------- 헌재 결정: a card in 찾기, and the decision in a sheet ---------- */
async function caseCard(box, no, live, typed = '') {
  const head = '<h2 class="sec-h">헌재 결정</h2>';
  // (a citation typed or pasted with its day — 헌재 2006. 3. 30. 2005헌마19 — whose day is not the court's: said, under the card)
  const tm = /(\d{4})\s*\.\s*(\d{1,2})\s*\.\s*(\d{1,2})\s*\.?/.exec(String(typed || '').split(/\d{2,4}\s*헌/)[0] || '');
  const said = tm ? `${tm[1]}. ${Number(tm[2])}. ${Number(tm[3])}.` : '';
  const dayNote = (d) => (said && d && d.date && d.date !== said ? `<p class="none cs-day">입력한 날짜(${esc(said)})와 다릅니다 · 선고일 ${esc(d.date)}</p>` : '');
  // (cited in full — 헌재 2014. 12. 19. 2013헌다1, 판례집 26-2하, 1 — once its 판례집 book is read; marked until then: citeHtml)
  const card = (d) => `${head}<button type="button" class="case-card" data-case-open="${esc(no)}"><b>${esc(d.name || no)}</b><span>${cases.citeHtml(d)}${d.result ? ' · ' + esc(d.result) : ''}</span>${d.order || d.points ? `<em>${esc(String(d.order || d.points).split('\n')[0])}</em>` : ''}</button>${dayNote(d)}`;
  box.innerHTML = head + '<p class="none">헌법재판소 판례정보에서 찾는 중…</p>';
  try {
    const d = await cases.decision(no, (pre) => { if (live()) box.innerHTML = card(pre); });
    if (!live()) return;
    if (d) { box.innerHTML = card(d); cases.book(d).then(() => { if (live() && box.isConnected) box.innerHTML = card(d); }, () => {}); }
    // not in the court's data: what is known of it, and the sheet with the ways to read it elsewhere
    else box.innerHTML = head + `<button type="button" class="case-card" data-case-open="${esc(no)}"><b>헌재 ${esc(no)}</b><span>${esc(cases.missingLine(no))}</span><em>국가법령정보센터·헌재 판례검색에서 보기 ›</em></button>`;
  } catch (e) {
    if (live()) box.innerHTML = head + `<p class="none">${offline(e) ? unreached('결정을 찾아 보여 드립니다', '찾아 보세요') : '지금은 헌법재판소 판례정보에 닿지 않습니다'}</p>`;
  }
}
/* ---------- 판례 and 법령: two screens, each with its own search ----------
   판례 (kind 'cases'): 헌재 결정 and the courts' judgments, by case number, words, an article (the cases on it) or a law's name;
   and, for words or a law's name, 법제처's 법령해석례.
   법령 (kind 'law'): every law's articles, by its name or an article — the text, how an article came to read so (연혁), the
   coming amendments, the bills before the Assembly, 법제처's interpretations of the article, the shelf's papers that cite it —
   and, one tap away, its cases in 판례; for words or a law's name, the 행정규칙 and 자치법규 by their names too. A case number
   asked of 법령 goes, on Enter, to 판례, which answers it.
   Each first screen is the owner's research: the provisions the homepage lists (research.json), the cases a paper is about,
   and the laws of each field. */
let lawRecent = null, caseRecent = null;
const lawView = (k = S.view.kind) => k === 'law' || k === 'cases';
const lawQ = () => (S.view.kind === 'cases' ? S.cq : S.lq) || '';
const setLawQ = (v) => { if (S.view.kind === 'cases') S.cq = v; else { S.lq = v; S.lold = null; } };   // (typed: no citation's old text behind it)
// a citation pasted from a paper or a footnote ('대법원 2006. 3. 16. 선고 2006두330 판결', '헌재 2004. 10. 21. 2004헌마554등
// 결정'): the one case it names (several different numbers are words to look for, not one case)
// Offer one shortcut only when every citation identifies the same decision.
const one = (xs) => xs.length && xs.every(x => x.no === xs[0].no && x.court === xs[0].court && x.date === xs[0].date) ? xs[0] : null;
const citedCase = (q) => {
  const decisions = cases.scanCases(q), judgments = laws.scanCourtCases(q);
  if (decisions.length && judgments.length) return null;
  const c = one(decisions), k = one(judgments);
  return c ? { cno:c.no } : k ? { court:{ no:k.no, court:k.court || '', ...(k.date?{date:k.date}:{}) } } : null;
};
const caseLike = (q) => !!(cases.caseQuery(q) || laws.courtQuery(q) || (!laws.articleQuery(q) && citedCase(q)));
// a question that reads as a law (its name, an article) rather than a case or plain words
const lawish = (q) => !caseLike(q) && !!(laws.articleQuery(q) || laws.lawKey(q) || /(?:법|법률|령|규칙|규정)$/.test(String(q || '').replace(/\s+/g, '')));
// the screen that answers what the other could not: a case number asked of 법령 → 판례 (판례 answers everything it is asked)
const otherKind = (kind, q) => (q && kind === 'law' && caseLike(q) ? 'cases' : '');
const unhash = (s) => { try { return decodeURIComponent(s); } catch (e) { return s; } };
// 판례 and 법령 have their own search, wide at the top of the page (the shelf's small box in the toolbar is put away here)
function syncFind() {
  // (while 판례 or 법령 is made beside the screen shown, that screen keeps its own frame: changed when the new one is put in)
  const c = $('.content'); if (c && c._staged) return;
  const main = $('.main'), on = lawView() || S.view.kind === 'papers' || S.view.kind === 'write' || S.view.kind === 'memos';
  if (on && lawView() && c && c.children.length && !c.querySelector(':scope > .law-top:not(.pp-top):not([hidden]):not(.is-stale)')) return;   // (not on screen yet: swap sets it)
  if (main && main.classList.contains('law-mode') !== on) main.classList.toggle('law-mode', on);
}
/* ---------- 논문 찾기: 국회도서관 국가학술정보 (학술논문·학위논문·단행본) ----------
   Asked through the shelf's server (which holds the key). A paper already on this shelf is marked; a paper opens a sheet with its
   abstract, contents and keywords, and the ways to its full text (국회전자도서관) and to other catalogues (RISS, 구글 학술검색). */
const ppRows = new Map();   // the papers on screen, for their sheets
const paperKey = () => [(S.pq || '').trim(), S.pjv || '', S.pj || '', S.ks || 'rel', S.pk ?? 'ARTICLE', S.ps || ''].join('|');
function searchExamples(kind) {
  const [label, help, words, attr] = {
    papers: ['논문 찾기', '주제어나 저자를 검색하거나 각주의 DOI를 붙여 넣으세요. 제목을 누르면 초록과 원문 링크가 열립니다.', ['공직선거법', '영장주의', '적극행정'], 'pq'],
    cases: ['판례 찾기', '사건번호로 결정을 열거나 조문으로 관련 판례를 찾아보세요.', ['2013헌다1', '공직선거법 제250조', '집회의 자유'], 'cq'],
    law: ['법령 찾기', '법령명 뒤에 조문 번호를 붙이면 해당 조문으로 바로 이동합니다.', ['헌법 제11조', '공직선거법 제250조', '행정기본법'], 'lq']
  }[kind];
  return `<section class="src-guide" aria-label="${label} 예시"><strong>${label}</strong><p>${help}</p><div>${words.map((w) => `<button type="button" data-${attr}="${w}">${w}</button>`).join('')}</div></section>`;
}
// Treat only an exact article ID, KCI download filename or KCI URL as
// an identifier. Never pass query strings from a pasted address to libraries.
function paperId(input) {
  let q=String(input||'').trim();
  if (q.length>2048) return '';
  const close=({'<':'>','(':')','[':']','「':'」','“':'”','"':'"'})[q[0]];
  if (close) {
    q=q.replace(/[.,;。，]+$/,'');
    if (!q.endsWith(close)) return '';
    q=q.slice(1,-1).trim();
  }
  const m=/^(?:ART(\d{9})|KCI_FI(\d{9})(?:\.pdf)?)$/i.exec(q);
  if (m) return 'ART'+(m[1]||m[2]);
  if (!/^(?:https?:\/\/)?(?:www\.)?kci\.go\.kr\//i.test(q) || /[\s\\]/.test(q)) return '';
  try {
    const url=new URL(/^https?:/i.test(q)?q:'https://'+q);
    // A copied URL can carry the same field twice, or two different
    // parameter names. Never choose the first of conflicting references.
    const another=/ART\d{9}|KCI_FI\d{9}|https?:\/\/|10\.\d{4,9}\//i;
    if (another.test(decodeURIComponent(url.hash))) return '';
    let id='';
    for (const [key,value] of url.searchParams) {
      if (!/^(?:sereArticleSearchBean\.artiId|artiId|arti_id)$/i.test(key)) {
        if (another.test(value)) return '';
        continue;
      }
      if (!/^ART\d{9}$/i.test(value) || (id && id!==value.toUpperCase())) return '';
      id=value.toUpperCase();
    }
    return id;
  } catch { return ''; }
}
async function exactPaper(c,id,live) {
  c.dataset.kq='';
  c.innerHTML='<section class="pp-res"><p class="none" role="status">KCI 논문 확인 중…</p></section>';
  const box=$('.pp-res',c);
  const current=()=>live() && box.isConnected;
  let row=await kciq.article(id).catch(()=>null), failed=false;
  if (!current()) return;
  if (!row) {
    await kciExtraReady();
    for (const rows of kciExtras.extra.values()) {
      row=rows.find(x=>x.id===id);
      if (row) break;
    }
  }
  if (!row && current()) {
    try {
      const saved=await store.get('kv','kci:lookup:'+id).catch(()=>null);
      if (saved?.row?.id===id && Date.now()-saved.at<7*86400000) row=saved.row;
      else {
        const result=pfind.kciParse(await api.kciSearch({id},{mark:false}));
        row=result.rows.find(r=>r.id===id);
        if (result.total && !row) failed=true;
        if (row) {
          const {raw,...brief}=row;
          store.put('kv','kci:lookup:'+id,{at:Date.now(),row:brief}).catch(()=>{});
        }
      }
    } catch { failed=true; }
  }
  if (!current()) return;
  const msg=failed ? 'KCI에서 논문 정보를 확인하지 못했습니다.' : '해당 번호로 등록된 논문을 찾지 못했습니다.';
  box.innerHTML='<div class="list-h"><h2 class="sec-h">KCI · '+esc(id)+'</h2></div><div class="list law-list">'+
    (row ? kciRow(row,shelfTitles(),{snip:true,jtap:true,exactId:true}) : '<p class="none" role="status">'+msg+'</p>'+
      (failed ? '<button type="button" class="more">다시 조회</button>' : '') +
      '<a class="more" href="https://www.kci.go.kr/kciportal/ci/sereArticleSearch/ciSereArtiView.kci?sereArticleSearchBean.artiId='+encodeURIComponent(id)+'" target="_blank" rel="noopener">KCI에서 확인 ↗</a>')+'</div>';
  const retry=$('button.more',box);
  if (retry) retry.onclick=()=>{ if (current()) exactPaper(c,id,live); };
}
// Keep DOI searches local. Only the reader can choose to open the resolver.
async function exactDoi(c,doi,live) {
  c.dataset.kq='';
  c.innerHTML='<section class="pp-res"><p class="none" role="status">DOI로 논문 확인 중…</p></section>';
  const box=$('.pp-res',c);
  const current=()=>live() && box.isConnected;
  let row, failed, ambiguous, changed;
  try { row=await kciq.doiArticle(doi); }
  catch (e) { ambiguous=e.code==='ambiguous'; changed=e.changed; failed=!ambiguous && !changed; }
  if (!current()) return;
  const msg=changed ? '색인이 갱신됐습니다. 연구실을 다시 열어 주세요.'
    : failed ? '논문 색인을 불러오지 못했습니다. 연결 상태를 확인해 주세요.'
    : ambiguous ? '같은 DOI가 여러 논문에 등록되어 있습니다. 제목으로 검색해 주세요.'
    : '공개 색인에 없는 DOI입니다. 발행처에서 확인하거나 제목으로 검색해 주세요.';
  const hint=!row && /[.,;:。]$/.test(doi) ? ' 링크가 열리지 않으면 끝의 문장부호를 확인해 주세요.' : '';
  // Use the matched identifier (a trailing citation mark may have been
  // removed) and keep the publisher one tap away even on a preview hit.
  const url='https://doi.org/'+(row?.doi || doi).split('/').map(encodeURIComponent).join('/');
  box.innerHTML='<div class="list-h"><h2 class="sec-h">DOI · '+esc(row?.doi || doi)+'</h2></div><div class="list law-list">'+
    (row ? kciRow(row,shelfTitles(),{snip:true,jtap:true,exactId:true}) : '<p class="none" role="status">'+msg+hint+'</p>'+
      (failed ? '<button type="button" class="more">다시 조회</button>' : ''))+
    '<a class="more" href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">DOI 페이지에서 확인 ↗</a></div>';
  const retry=$('button.more',box);
  if (retry) retry.onclick=()=>{ if (current()) exactDoi(c,doi,live); };
}
// Malformed links and mixed citations should not be sent as keyword queries.
const paperLinkText = q => /https?:\/\/|\bkci\.go\.kr\/|(?:^|[\s([<「“‘"'【])(?:doi\s*[:：]|(?:dx\.)?doi\.org\/|10\.\d{4,9}\/)/i.test(q);
function paperFrame(c) {
  if (c.querySelector(':scope > .pp-top')) return;
  c.innerHTML = `<div class="law-top pp-top">${srcSwitch('papers')}<div class="law-find"><button type="button" class="ib nav-back" aria-label="뒤로" title="뒤로" hidden>${I.back}</button><input type="search" placeholder="제목 · 저자 · DOI · KCI" enterkeyhint="search" autocomplete="off" aria-label="논문 찾기"><button class="lf-ico" type="button" aria-label="검색">검색</button></div></div><div class="law-body pp-body"></div>`;
  const inp = $('.law-find input', c);
  inp.value = S.pq || '';
  const ask = (how = 'push') => {
    clearTimeout(S.pqT);
    if (!inp.isConnected) return;   // (this box was put away: 판례 or 법령 opened over it)
    if (S.view.kind !== 'papers') {   // (the box still shown, dimmed, while the screen asked for comes: what is asked in it goes there)
      if (how !== 'typing' && isSrc(S.view.kind) && inp.closest('.is-stale')) srcGo(S.view.kind, paperLinkText(inp.value) ? '' : inp.value);
      return;
    }
    // (typing that leaves the question as it is on screen — a space after it, a letter typed and taken back — asks nothing
    // and leaves the list as it is: it is not drawn again in another order)
    if (how === 'typing' && inp.value.trim() === (S.pq || '').trim() && !S.pjv) return;
    const art = paperId(inp.value) || kciq.doiInput(inp.value);
    if (art && inp.value.trim() !== art) inp.value = art;
    noteScroll(); S.pq = art || inp.value.trim(); S.pjv = ''; S.pj = ''; ppHow = how; renderPapers(c); ppHow = ''; nav(how);
  };
  $('.lf-ico', c).onclick = () => { if (!inp.value.trim()) { inp.focus(); return; } ask(); inp.blur(); };
  let composing = false;
  inp.addEventListener('compositionstart', () => { composing = true; clearTimeout(S.pqT); });
  inp.addEventListener('compositionend', () => { composing = false; inp.dispatchEvent(new Event('input')); });
  inp.addEventListener('input', (e) => {
    ppTyped = Date.now(); clearTimeout(S.pqT);
    if (composing || e.isComposing) return;
    if (e.inputType === 'insertFromPaste' && (paperId(inp.value) || kciq.doiInput(inp.value))) { ask('typing'); return; }
    S.pqT = setTimeout(() => ask('typing'), inp.value.trim() ? 380 : 0);
  });
  inp.addEventListener('keydown', (e) => { if (e.key === 'Escape') { inp.value = ''; ask('typing'); } if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); ask(); inp.blur(); } });
  if (matchMedia('(hover: hover) and (pointer: fine)').matches && !S.pq) setTimeout(() => inp.focus(), 0);
  $('.nav-back', c).onclick = () => history.back();
  // (against the screen asked for, not this frame's own: on the dimmed frame left while another comes, its own kind takes it back)
  $('.src-sw', c).onclick = (e) => { const b = e.target.closest('[data-src]'); if (b && b.dataset.src !== S.view.kind) { clearTimeout(S.pqT); inp.blur(); srcGo(b.dataset.src, paperLinkText(inp.value) ? '' : inp.value, b); } };
  paintBack();
}
let ppSeq = 0;   // each drawing of 논문 찾기 (an older one still waiting for its answer gives way to the newer)
async function renderPapers(cIn) {
  paperLinks();
  const q = (S.pq || '').trim(), key = paperKey(), seq = ++ppSeq;
  paperFrame(cIn);
  downNote(cIn, 'papers');
  const inp = $('.law-find input', cIn);
  if (inp && inp.value.trim() !== q && document.activeElement !== inp) inp.value = q;
  const c = $('.pp-body', cIn);
  c.dataset.ppkey = key;
  const live = () => S.view.kind === 'papers' && !S.q && paperKey() === key && seq === ppSeq;
  if (S.pjv) { journalView(c, live); return; }
  if (!q) {
    if (!live()) return;
    // (what the box searches, said once under it: every year, not only the recent KCI papers listed below)
    c.innerHTML = `<div class="pp-home">${searchExamples('papers')}<h2 class="sec-h">내 논문</h2><div class="law-ex"><button type="button" data-pq="${esc(research.ME)}"><span>${esc(research.ME)}</span><small>내가 쓴 글 · 연구자 정보</small></button></div>
      <section class="pp-favs" hidden></section><section class="kci-new" hidden></section></div>`;
    favSec($('.pp-favs', c));   // (drawn now from this device's bookmarks: the KCI list under it comes later and never pushes it)
    store.del('kv', 'paperRecent').catch(() => {});
    kciNewSec($('.kci-new', c), live);
    return;
  }
  const art=paperId(q);
  if (art) return exactPaper(c,art,live);
  const doi=kciq.doiInput(q);
  if (doi) return exactDoi(c,doi,live);
  if (paperLinkText(q)) {
    c.dataset.kq='';
    c.innerHTML='<p class="none">DOI, KCI 논문 주소 또는 논문 제목으로 검색해 주세요.</p>';
    return;
  }
  // the words are looked for everywhere at once: 국회도서관, KCI, ScienceON and this device's KCI index, as one list
  paperResults(cIn, c, q, live);
}
/* 논문 찾기's answer: every source the server reaches asked together (pfind.js) and made one list of papers — each paper once,
   with what any source knows of it — under one short line naming the sources that answered (all years, not only the KCI
   papers gathered here). The list is drawn once the quick sources have answered or PP_WAIT has passed, and no row moves after
   that unless asked: a paper a slower source adds to one already drawn is drawn again in its place (KCI's 권호, 피인용 …); papers
   it brings that this page would show are announced on the line above the list ('KCI에서 관련 높은 논문 2편이 더 왔습니다 ·
   보기'), and drawn, in order, only when that is tapped; the rest wait for 더 보기. Drawing each answer as it came would put
   the best papers first, but would move the rows one is reading or about to tap — and what is below the list with them;
   waiting for the slowest would leave the screen empty when one source is slow. The row of journals is made once too. */
const PP_WAIT = 410;    // how long the first drawing waits for the slower sources
const PP_STAND = 620;   // while typing, how long the words must stand after the last letter before the servers are asked
let ppHow = '';          // how the question was asked: 'push' (Enter), 'typing', or '' (going back, a sort, a journal …)
let ppTyped = 0;         // when the last letter was typed in the box
const PP_SORTS = [['rel', '관련도'], ['new', '최신'], ['cited', '피인용']];
const ppSortsHtml = (sort, cites) => PP_SORTS.filter(([k]) => k !== 'cited' || cites || sort === 'cited').map(([k, t]) => `<button type="button" data-ks="${k}" class="${k === sort ? 'on' : ''}">${t}</button>`).join('');
const ppKindsHtml = (kind) => papers.KINDS.map(([k, t]) => `<button type="button" data-pk="${k}" class="${k === kind ? 'on' : ''}">${t}</button>`).join('');
const ppHidden = (r) => !!(r.kci && kciHidden(r.kci));   // 관심 없음 (KCI papers set aside), on every device
// An explicit search in 1502 includes papers set aside on the home feed.
// A submitted reader search follows the same rule as the paper search box.
const ppSearchHidden = LOCAL_KCI ? () => false : ppHidden;
// an order, a kind or a journal chosen above the list: shown at once, the answer follows — the same while the first answer
// is still awaited (the frame drawn then has these buttons too)
function ppPick(t, cIn) {
  const res = t.closest('.pp-res');
  const pick = (sel, b) => { if (res) for (const x of res.querySelectorAll(sel)) x.classList.toggle('on', x === b); };
  const sort = ['new', 'cited'].includes(S.ks) ? S.ks : 'rel', kind = S.pk ?? 'ARTICLE';
  const go = () => { noteScroll(); renderPapers(cIn); nav('typing'); };
  const ks = t.closest('[data-ks]'); if (ks) { if (ks.dataset.ks !== sort) { pick('[data-ks]', ks); S.ks = ks.dataset.ks; go(); } return true; }
  const pk = t.closest('[data-pk]'); if (pk) { if (pk.dataset.pk !== kind) { pick('[data-pk]', pk); S.pk = pk.dataset.pk; S.pj = ''; go(); } return true; }
  const jp = t.closest('[data-jpick]'); if (jp) { if (pfind.jkey(jp.dataset.jpick) !== pfind.jkey(S.pj || '')) { pick('[data-jpick]', jp); S.pj = jp.dataset.jpick; go(); } return true; }
  return false;
}
async function paperResults(cIn, c, q, live) {
  const how = ppHow, kind = S.pk ?? 'ARTICLE', sort = ['new', 'cited'].includes(S.ks) ? S.ks : 'rel';
  // what is there stays, faded, until the answer is drawn (a new question too: never a frame of an empty list between two)
  const was = c.querySelector(':scope > .pp-res');
  if (was) {
    was.classList.add('pp-stale', 'is-stale');
    if (c.dataset.kq !== q) { c.dataset.kq = ''; for (const x of c.children) x.classList.add('is-stale'); }
  }
  else {
    c.dataset.kq = '';
    c.innerHTML = `<section class="pp-res pp-kci"><div class="pp-kh"><h2 class="sec-h">논문 <span class="sec-n"></span></h2><div class="pp-sort" role="group" aria-label="순서">${ppSortsHtml(sort, false)}</div></div>
      <p class="pp-scope"><span class="pp-src">찾는 중…</span></p><div class="pp-opts" role="group" aria-label="자료 종류">${ppKindsHtml(kind)}</div><div class="list law-list kci-list pp-klist"><p class="none">찾는 중…</p></div></section>`;
    $(':scope > .pp-res', c).onclick = (e) => { ppPick(e.target, cIn); };
  }
  kci.journals().then(pfind.setJournals, () => {});   // (KCI's journals: a journal it lists is never taken for a magazine)
  // still typing: the servers are asked only once the words have stood PP_STAND since the last letter (Enter asks at once),
  // and only if the box still says them
  if (how === 'typing' && navigator.onLine) {
    for (;;) { const wait = ppTyped + PP_STAND - Date.now(); if (wait <= 0) break; await new Promise((ok) => setTimeout(ok, wait)); if (!live()) return; }
    const inp = $('.law-find input', cIn); if (inp && inp.value.trim() !== q) return;
  }
  // Start direct searches as soon as device preferences are ready.
  const directory = kciq.journals().catch(() => []);
  kciHiddenReady().catch(()=>{});
  const [jl] = await Promise.all([S.pj ? directory : Promise.race([directory, new Promise((ok) => setTimeout(() => ok([]), 120))]), KH.local, kciExtraReady()]);
  if (!live()) return;
  pfind.setPeople(ppPeople());   // (a name among the words is taken for a person's when the app knows it for one)
  const f = pfind.feed(q, kind), v = pfind.view(f, sort, S.pj || '', jl);
  kciAddSaved(f,q);
  if (how === 'push' || how === 'typing') { v.reset(); if (!v.j) f.facet = null; }   // asked anew: drawn anew (going back shows it as it was left)
  v.start();
  fgUntil = Math.max(fgUntil, Date.now() + 4000);   // (the shelf's own lookups in the background wait while this is answered)
  await v.settle(PP_WAIT, 1, 850);
  // nothing holds every word ('김대인 공법상 계약'): is a word someone's name? if so, their papers on the rest, waited for too
  if (live()) {
    const probe = v.probe();
    if (!v.shown.length && !v.avail(ppSearchHidden).length && await Promise.race([probe, new Promise((ok) => setTimeout(() => ok(false), 320))]) && live()) await v.settle(220, 1, 440);
  }
  if (live()) ppPaint(cIn, c, q, f, v, jl, live);
}
// the people this app knows by name: the owner, and the authors its shelf's papers are named by (저자_제목: 홍길동·김철수_…)
function ppPeople() {
  const out = new Set([research.ME]);
  for (const f of liveFiles()) {
    if (!hasAuthor(f.name)) continue;
    for (const p of stem(f.name).split('_')[0].split(/[\s·ㆍ,]+/)) { const n = p !== '외' && naming.personName(p); if (n) out.add(n); }
  }
  return [...out];
}
// the index's journals by name, for a tap on a paper's journal (its own list, by issue): only when the name tells which one
function ppJournalOf(jl) {
  const m = new Map();
  for (const j of jl || []) { const k = pfind.jkey(j[0]); if (k) m.set(k, [...(m.get(k) || []), j]); }
  return (r) => {
    const l = m.get(pfind.jkey(r.journal));
    if (!l) return null;
    if (l.length === 1) {
      // A sole local issue list need not be this university's namesake journal.
      const university = name => papers.norm(name || '').match(/^(.+?)대학교/)?.[1];
      const a = university(r.publisher), b = university(l[0][1]);
      return a && b && a !== b ? null : l[0];
    }
    const p = papers.norm(r.publisher), hit = p ? l.filter((j) => papers.norm(j[1]) === p) : [];
    return hit.length === 1 ? hit[0] : null;
  };
}
// (a mouse can point at a journal's name in a row; on a touch screen the name is plain text, and the paper's sheet has the
// button to the journal's list — a tap meant for the paper never lands on a name 15 px tall)
const finePointer = () => matchMedia('(hover: hover) and (pointer: fine)').matches;
function paperExcerpt(text, query) {
  const words = String(query).split(/\s+/).filter((x) => x.length > 1).slice(0, 6);
  const lower = text.toLowerCase();
  const positions = words.map((w) => lower.indexOf(w.toLowerCase())).filter((i) => i >= 0);
  const start = positions.length ? Math.max(0, Math.min(...positions) - 23) : 0;
  const part = text.slice(start, start + 118);
  const hit = positions.length ? Math.min(...positions) - start : -1;
  const word = hit < 0 ? '' : words.find((w) => part.toLowerCase().startsWith(w.toLowerCase(), hit));
  const html = !word ? esc(part) : esc(part.slice(0, hit)) + '<mark>' + esc(part.slice(hit, hit + word.length)) + '</mark>' + esc(part.slice(hit + word.length));
  return (start ? '…' : '') + html + (text.length > start + 118 ? '…' : '');
}
function ppRow(r, shelf, jOf, kind) {
  const mine = matchingFile(shelf,r);
  const who = r.a.length > 3 ? r.a.slice(0, 3).join('·') + ' 외' : r.a.join('·');
  const x = { journal: r.journal, v: r.v, i: r.i, y: r.y, m: r.m }, iss = kciIssue(x), when = kciWhen(x);
  const art = !r.kind || r.kind === 'ARTICLE', jj = art && r.journal && finePointer() ? jOf(r) : null;
  const jn = !art || !r.journal ? '' : jj ? `<i class="pp-jn" role="link" tabindex="0" data-jn="${esc(jj[0])}" data-jp="${esc(jj[1] || '')}">${esc(r.journal)}</i>` : esc(r.journal);
  const where = art ? [jn + (iss ? (jn ? ' ' : '') + esc(iss) : '')] : [kind === '' ? esc(r.kindName || '') : '', esc(r.publisher || '')];
  const meta = [who ? esc(who) : '', ...where, when ? esc(when) : ''].filter(Boolean).join(' · ');
  // (KCI 등재 · 등재후보 only where an answer said so of the journal: a bare 'KCI' would read as that standing, and it only
  // meant that KCI's record had come back)
  const grade = art ? pfind.gradeOf(r) : '', mag = art && pfind.venue(r) === 1;
  const badges = `${grade ? ` <em class="pp-kcib">${esc(grade)}</em>` : ''}${mag ? ' <em class="pp-mag">잡지</em>' : ''}${mine ? ' <em class="pp-mine">내 책장</em>' : ''}${r.c ? ` <em class="pp-cited">피인용 ${r.c}</em>` : ''}`;
  const ab = r.ab ? `<span class="pp-ab">${paperExcerpt(r.ab, S.pq)}</span>` : '';
  // (즐겨찾기 beside the row, worked out here: a row drawn again — repaint — keeps it as it stands)
  const fx = favX(r), fk = favOf(fx), key = fk || favKey(fx);
  return `<div class="kci-item${key ? '' : ' no-x'}" data-row="${r.n}"><button type="button" class="lrow pp-row" data-pr="${r.n}"><b>${esc(r.t)}${badges}</b>${r.reading ? `<span class="pp-read">${esc(r.reading)}</span>` : ''}<span>${meta}</span>${ab}</button>${paperShortcut(r,mine)}${key ? favBtn(key, !!fk) : ''}</div>`;
}
// Identify the partial archive independently of the title API, even
// when other sources filled the first screen before the latter answered.
function ppScope(v, onScreen) {
  const ok = b => v.state(b)?.state === 'ok';
  const a = ['nanet','so'].filter(b => ok(b) && (!onScreen.size || onScreen.has(b))).map(b => pfind.NAMES[b]);
  const k = v.state('kci'), wait = v.srcs.some(s=>s.state==='busy');
  if (ok('idx') && (!onScreen.size || onScreen.has('idx'))) a.push('법학 수집분');
  if (ok('kci')) {
    const direct=v.srcs.filter(s=>s.base==='kci');
    const found=direct.some(s=>s.state==='ok' && s.total>0);
    const partial=direct.some(s=>s.state==='err' && s.opts?.keyword);
    a.push(partial?'KCI 제목만 조회':found||wait||k.total>0?'KCI 직접 조회':'KCI 직접 조회 0건');
  }
  else if (k?.state==='err') a.push(k.err?.code==='busy'?'KCI 한도 도달':k.err?.code==='kci_refused'?'KCI 요청 거절':k.err?.code==='no_key'?'KCI 연결 제한':'KCI 조회 실패');
  if (wait) a.push('더 찾는 중');
  return a.join(' · ') || '자료원에 연결하지 못했습니다';
}
function ppTrouble(v) {
  const na = v.state('nanet'), e = na && na.state === 'err' ? na.err : null;
  if (!navigator.onLine || (e && api.isOffline(e))) {
    const ok = (b) => { const s = v.state(b); return !!s && s.state === 'ok'; };
    const why = navigator.onLine ? '책장 서버에 닿지 않' : '인터넷에 연결되지 않';
    return { offline: true, text: ['nanet', 'kci', 'so'].some(ok) ? `${why}습니다 · 앞서 찾아 둔 것만 보여 드립니다` : ok('idx') ? `${why}아 이 기기에 받아 둔 KCI 최근 법학 논문에서만 찾았습니다` : unreached('찾을 수 있습니다', '찾아 보세요') };
  }
  const kc = v.state('kci');
  if (kc?.state === 'err') return {text:'KCI 직접 조회가 완료되지 않았습니다. 연결된 자료원에서만 찾은 결과입니다.'};
  if (e && e.code === 'busy') return { text: '오늘은 국회도서관의 이용량이 다 차서 국회도서관 없이 찾았습니다 · 자정이 지나면 다시 함께 찾습니다' };
  if (e && !pfind.refused(e)) return { text: '지금은 국회도서관에 닿지 않아 국회도서관 없이 찾았습니다 · 잠시 뒤 다시 찾아 보세요' };
  return null;
}
// the question is a person (a paper here was written by someone of exactly that name, pfind's view.who): a card to the
// researcher's page, with where they are and how many papers KCI holds by them once KCI has said
function ppWho(v) {
  const who = v.who;
  if (!who) return '';
  const card = ppWhoInfo(v);
  return `<div class="pp-wholine"><button type="button" class="pp-who pp-card" data-who="${esc(who)}" data-aid="${esc(card.id)}"><b>${esc(who)}</b><span class="pp-cardm">${esc(card.meta)}</span><span class="pp-cardgo">연구자 정보 ›</span></button></div>`;
}
function ppWhoInfo(v) {
  const ids = new Set(), affiliations = new Set();
  for (const r of v.f.pool.recs) {
    const id = r.parts.nanet?.raw?.ids?.[v.who], aff = r.affOf?.[v.who];
    if (id) ids.add(id);
    if (aff) affiliations.add(aff);
  }
  // When a later source reveals namesakes, use the existing author picker.
  if (ids.size > 1) return { id: '', meta: '동명이인 · 연구자 선택' };
  if (affiliations.size > 1) return { id: '', meta: '' };
  const au = v.srcs.find((s) => /^kci:au:/.test(s.id) && s.page > 0);
  const meta = [[...affiliations][0], au?.total ? 'KCI 논문 ' + au.total.toLocaleString() + '편' : ''].filter(Boolean).join(' · ');
  return { id: [...ids][0] || '', meta };
}
// the question is a journal's very name (one this device's index knows, and only one of that name): a card to its own list,
// issue by issue, above its papers
function ppJournalCard(q, jl, v) {
  const k = papers.norm(q);
  if (v.j || v.who || k.length < 2) return '';
  const hit = (jl || []).filter((j) => pfind.jkey(j[0]) === k);
  if (hit.length !== 1) return '';
  const [name, pub] = hit[0];
  return `<div class="pp-wholine"><button type="button" class="pp-card pp-jcard" data-jn="${esc(name)}" data-jp="${esc(pub || '')}"><b>${esc(name)}</b><span class="pp-cardm">${esc(pub || '')}</span><span class="pp-cardgo">호별로 보기 ›</span></button></div>`;
}
// a paper opens the richest sheet there is: KCI's when its KCI id is known, else 국회도서관's, else ScienceON's record as one
// (with what the others know of it: 국회도서관's keywords and its record's page, each author's affiliation as KCI gave it)
const ppKci = (r) => ({ id: r.kci || '', o: r.o || '', t: r.t, a: r.a || [], journal: r.journal || '', publisher: r.publisher || '', y: r.y || '', m: r.m || '', v: r.v || '', i: r.i || '', fp: r.fp || '', lp: r.lp || '',
  open: !!(r.open && r.kci), c: r.c || 0, doi: r.doi || '', ab: r.ab || '', affs: r.affs || [], affOf: r.affOf || null, kw: r.kw || [],
  nanet: (r.parts.nanet && r.parts.nanet.raw && r.parts.nanet.raw.page) || '',
  links: r.so ? [r.so.full && ['ScienceON 원문', r.so.full], r.so.page && ['ScienceON', r.so.page]].filter(Boolean) : [], fx: favX(r) });
// back: where the sheet was opened from (a researcher's page) — its ‹ goes there again
function openPaper(r, back) {
  const na = r.parts.nanet && r.parts.nanet.raw;
  if (!r.kci && na) { ppRows.set(na.id + ':' + na.kind, na); paperSheet(na, back, favX(r)); return; }
  kciSheet(ppKci(r), back);
}
function ppPaint(cIn, c, q, f, v, jl, live) {
  if (c.dataset.kq !== q) {   // 내 책장에서 and 다른 곳에서: once per question (a sort, a kind or a journal leaves them as they are)
    c.dataset.kq = q;
    // (the list is drawn now; the last question's 내 책장에서 and 국회입법조사처 stay, faded, until this question's are ready —
    // read from the stored texts, a moment — so the screen never drops to the list alone and grows back under the reader)
    const oldTail = [...c.children].filter((x) => !x.matches('.pp-res'));
    const fresh = document.createRange().createContextualFragment(`<section class="pp-res pp-kci"></section><section class="pp-mine-sec"></section><section class="nr-sec" hidden></section>${elsewhereRow(q)}`);
    const nres = fresh.firstElementChild, mine = $('.pp-mine-sec', fresh), nr = $('.nr-sec', fresh);
    const oldRes = c.querySelector(':scope > .pp-res');
    if (oldRes) oldRes.replaceWith(nres); else c.prepend(nres);
    const tail = [...fresh.childNodes];
    let swapped = false;
    const swap = () => {
      if (swapped) return; swapped = true;
      if (!nres.isConnected) return;
      for (const x of oldTail) x.remove();
      nres.after(...tail);
      lazyThumbs();
    };
    if (!oldTail.length) swap();
    // 국회입법조사처's reports whose titles hold the words (nars.js, loaded on first use; nothing found: nothing shown)
    pfind.narsSection(nr, q, { upload, toast, live, mine: (t) => shelfTitles().has(papers.norm(papers.mainTitle(t))) });
    let read = null;
    if (q.replace(/\s+/g, '').length >= 2) read = mineSec(mine, [q.replace(/\s+/g, '')], q, live, null, '편 본문에', null, true);
    if (!swapped) {
      const t0 = Date.now();
      // (ready: every stored text read — a moment; a device still fetching texts swaps at 1.2 s and the section fills in place)
      const look = () => { if (swapped || !live()) return; if (!read || Date.now() - t0 > 1200) swap(); else requestAnimationFrame(look); };
      if (read) read.then(swap, swap);
      requestAnimationFrame(look);
    }
  }
  const res = $(':scope > .pp-res', c), token = {};
  if (res._unhear) res._unhear();
  res._token = token;
  res.classList.remove('pp-stale', 'is-stale');
  const kind = v.f.kind, sort = v.sort, art = kind === 'ARTICLE' || kind === '';
  if (!f.facet && !v.j) f.facet = pfind.journalsOf(f, ppSearchHidden);
  const facet = !art ? [] : f.facet && f.facet.length ? f.facet.slice(0, 8) : v.j ? [{ name: v.jname, n: 0 }] : [];
  const rows = v.shown.filter((r) => !ppSearchHidden(r));
  if (rows.length < pfind.PAGE) rows.push(...v.next(pfind.PAGE - rows.length, ppSearchHidden));
  const jOf = ppJournalOf(jl), trouble = ppTrouble(v);
  const waiting = () => v.srcs.some((s) => s.state === 'busy');
  const drawn = new Map();   // the papers on screen, each with what it knew when drawn (one that learns more is drawn again)
  const onScreen = () => { const s = new Set(); for (const r of drawn.keys()) for (const b of r.srcs) s.add(b); return s; };
  const atPaint = new Set(v.srcs.filter((s) => s.state === 'ok').map((s) => s.id)), lateFrom = new Set();
  let lastG = null, late = null, busy = false;
  // rows in the view's order, a line above each group after the first (잡지 · 기사 3편 …)
  const rowsHtml = (list) => {
    const shelf = shelfTitles();
    return list.map((r) => {
      const g = v.g(r), prev = lastG === null ? '' : v.label(lastG);
      let lab = v.label(g);
      if (!lab && prev) lab = v.who ? `${v.who}의 글` : '논문';   // (back to the first group after a later one, as a late answer may bring)
      drawn.set(r, {ver:r.ver, grade:pfind.gradeOf(r)}); lastG = g;
      return (lab && lab !== prev ? `<div class="pp-div">${esc(ppGroupLine(v, g, lab))}</div>` : '') + ppRow(r, shelf, jOf, kind);
    }).join('');
  };
  // ('1편 · 비슷한 논문 29편 · 그 밖의 글 1편': the question's own papers, the widened ones and the rest, said apart — v.countLine)
  const countText = () => { const k = v.count(ppSearchHidden); return k.n ? (typeof v.countLine === 'function' ? v.countLine(ppSearchHidden) : `${k.n.toLocaleString()}편${k.more ? ' 이상' : ''}`) : waiting() ? '' : v.srcs.some(s=>s.state==='err') ? '일부 미확인' : '0편'; };
  const nameLine = () => { const nn = typeof v.nameNote === 'function' ? v.nameNote() : null; return nn ? `<p class="pp-split pp-nn">${esc(nn.text)} · <button type="button" class="law-eg" data-unsplit>${esc(nn.again)}</button></p>` : ''; };
  // (a person's papers are read newest first, a few pages at a time: while there are older ones, nothing found is not 'none')
  const empty = () => (!v.srcs.some((s) => s.state === 'ok') && !waiting() ? '조회하지 못했습니다. 검색을 눌러 다시 시도하세요.' : trouble ? trouble.text : v.who && v.topic ? (v.hasMore(ppSearchHidden) ? `${v.who}의 최근 글 가운데에는 ‘${v.topic}’에 관한 글이 없습니다 · 예전 글은 아래에서 더 찾아 보세요`
    : `${v.who}의 글 가운데 ‘${v.topic}’에 관한 글을 찾지 못했습니다 · 연구자 정보에서 모든 글을 볼 수 있습니다`)
    : v.srcs.some((s) => s.common) && !v.srcs.some((s) => s.total) ? '너무 흔한 낱말입니다 · 더 또렷한 말로 찾아 보세요' : '찾지 못했습니다 · 낱말을 줄이거나 다른 말로 찾아 보세요');
  // nothing found, and a word of the question could be a person's name not yet known for one: offered as that person's papers
  // on the rest ('김대인의 글에서 공법상 계약 찾기')
  const hintHtml = () => { const h = !trouble && v.hint(); return h ? `<p class="pp-split"><button type="button" class="law-eg" data-split="${esc(h.who)}">${esc(h.who)}의 글에서 ${esc(h.topic)} 찾기</button></p>` : ''; };
  const shownN = () => v.shown.filter((r) => !ppSearchHidden(r)).length;
  // (no count to give — a person's papers on a topic are picked from their list as it is read — is no '0 / 0')
  const moreText = () => { const n = Math.max(v.count(ppSearchHidden).n, shownN()); return !shownN() && v.who && v.topic ? `${v.who}의 예전 글에서 더 찾기` : n ? `더 보기 · ${shownN().toLocaleString()} / ${n.toLocaleString()}` : '더 보기'; };
  const moreHtml = () => (v.hasMore(ppSearchHidden) ? `<button type="button" class="more">${esc(moreText())}</button>` : '');
  // none holding every word, the similar papers of a widened question shown: said above them — a person's papers on a topic,
  // none of theirs on it, as the empty screen says it; a name not yet known for a person's, with the offer of their papers
  const noneAbove = () => (v.count(ppSearchHidden).exact ? '' : v.who && v.topic ? empty() : !trouble && v.hint() ? '모든 낱말이 든 논문은 찾지 못했습니다' : '');
  const aboveHtml = () => { const t = waiting() ? '' : noneAbove(); return t ? `<p class="none">${esc(t)}</p>${hintHtml()}` : ''; };
  const listHtml = rows.length ? aboveHtml() + rowsHtml(rows) : `<p class="none">${esc(waiting() ? '찾는 중…' : empty())}</p>${waiting() ? '' : hintHtml()}`;
  const none = !rows.length && !waiting();   // (nothing found: no orders to choose among)
  res.innerHTML = `<div class="pp-kh"><h2 class="sec-h">논문 <span class="sec-n">${countText()}</span></h2><div class="pp-sort" role="group" aria-label="순서"${none ? ' hidden' : ''}>${ppSortsHtml(sort, v.hasCites())}</div></div>
    <p class="pp-scope"><span class="pp-src">${esc(ppScope(v, onScreen()))}</span></p>
    <div class="pp-opts" role="group" aria-label="자료 종류">${ppKindsHtml(kind)}</div>
    ${facet.length ? `<div class="pp-facet"><button type="button" class="pp-fc ${v.j ? '' : 'on'}" data-jpick="">전체</button>${facet.map((j) => `<button type="button" class="pp-fc ${pfind.jkey(j.name) === v.j ? 'on' : ''}" data-jpick="${esc(j.name)}">${esc(j.name)}${j.n ? ` <em>${j.n}</em>` : ''}</button>`).join('')}</div>` : ''}
    ${trouble && rows.length ? `<p class="pp-note">${esc(trouble.text)}</p>` : ''}${ppWho(v)}${nameLine()}${ppJournalCard(q, jl, v)}
    <div class="list law-list kci-list pp-klist">${listHtml}${moreHtml()}</div>
    <div class="pp-foot"></div>`;
  const list = $('.pp-klist', res);
  // (a tall screen sees what is under the list — 내 책장에서, 다른 곳에서 — while the answers are on their way: the list keeps
  // the rest of the screen until it has a page of papers, so those come in above the fold instead of pushing it down. The
  // room is kept under a short final list until the next question: given back, it would pull up what is under it)
  const hold = () => {
    if (!waiting()) { list.style.minHeight = ''; return; }
    if (!list.isConnected || list.querySelectorAll('.lrow').length >= pfind.PAGE) return;
    const want = Math.round(innerHeight - list.getBoundingClientRect().top + 24);
    if (want > list.offsetHeight) list.style.minHeight = want + 'px';
  };
  hold();
  // the row of journals scrolls sideways: it fades at the right edge while there are more to the right
  const fc = $('.pp-facet', res);
  if (fc) { const fz = () => fc.classList.toggle('pp-fade', fc.scrollLeft + fc.clientWidth < fc.scrollWidth - 2); fc.addEventListener('scroll', fz, { passive: true }); requestAnimationFrame(fz); }
  // the line above the list: the sources whose papers are on screen — or, when papers came late that this page would show,
  // how many and from where, with 보기 (one line either way: what is below it does not move)
  const scope = () => {
    const sc = $('.pp-scope', res); if (!sc) return;
    sc.innerHTML = late ? `<span class="pp-src">${esc(late)}</span><button type="button" class="pp-lateb">보기</button>` : `<span class="pp-src">${esc(ppScope(v, onScreen()))}</span>`;
  };
  const refresh = () => {   // what may change in place without moving a row: the count, the orders, the line above, the journals' numbers, 더 보기
    const n = $('.pp-kh .sec-n', res); if (n) n.textContent = countText();
    const sg = $('.pp-sort', res);
    if (sg) {
      sg.hidden = !list.querySelector('.lrow') && !waiting();
      if (v.hasCites() && !sg.querySelector('[data-ks="cited"]')) sg.insertAdjacentHTML('beforeend', '<button type="button" data-ks="cited">피인용</button>');   // (citation counts came late)
    }
    scope();
    if (facet.length) {
      const m = pfind.journalCounts(f, ppSearchHidden);
      for (const b of res.querySelectorAll('.pp-fc[data-jpick]')) { const e = b.querySelector('em'), x = m.get(pfind.jkey(b.dataset.jpick)); if (e && x && x.n > Number(e.textContent)) e.textContent = x.n; }
    }
    const wm = $('.pp-who', res);
    if (wm) {
      const card = ppWhoInfo(v);
      wm.dataset.aid = card.id;
      wm.querySelector('.pp-cardm').textContent = card.meta;
    }
    if (busy) return;
    // (a 더 보기 that comes only now is put below the rows while that place is out of sight: else it would push down what is
    // under the list as one reads it — the line above says what came, and 보기 draws it with its 더 보기)
    const old = list.querySelector(':scope > .more'), has = v.hasMore(ppSearchHidden);
    if (old && has) old.textContent = moreText(); else if (old) old.remove(); else if (has && (!list.querySelector('.lrow') || !endSeen())) list.insertAdjacentHTML('beforeend', moreHtml());
  };
  const endSeen = () => list.getBoundingClientRect().bottom <= innerHeight;
  const append = (add) => {
    if (!add.length) return;
    const nn = list.querySelector(':scope > .none'); if (nn) { const t = waiting() ? '' : noneAbove(); if (t) nn.textContent = t; else nn.remove(); }
    // (the offer of a person's papers stays while none hold every word: the similar papers a widened question found come
    // under it — '오정민의 글에서 공법상 계약 찾기' is still the way to what was meant)
    const sp = list.querySelector(':scope > .pp-split'); if (sp && (v.count(ppSearchHidden).exact || !v.hint())) sp.remove();
    const at = list.querySelector(':scope > .more');
    const html = rowsHtml(add);
    if (at) at.insertAdjacentHTML('beforebegin', html); else list.insertAdjacentHTML('beforeend', html);
  };
  // a paper on screen that a later answer told more of (KCI's 권호, month, 피인용, its title as KCI writes it): drawn again in
  // its place
  const repaint = () => {
    const shelf = shelfTitles();
    for (const [r, prior] of drawn) {
      // Another result may confirm or contradict this journal's inferred standing.
      const grade = pfind.gradeOf(r);
      if (r.ver === prior.ver && grade === prior.grade) continue;
      drawn.set(r, {ver:r.ver, grade});
      const el = list.querySelector(`:scope > .kci-item[data-row="${r.n}"]`);
      if (el) el.outerHTML = ppRow(r, shelf, jOf, kind);
    }
  };
  // papers that came after the drawing and that a drawing made now would put on this page (above its last row, or filling
  // a short page): told on the line above, drawn in order only when 보기 is tapped
  const lateNote = () => {
    late = null;
    const have = [...drawn.keys()].filter((r) => !ppSearchHidden(r)), last = have[have.length - 1];
    if (busy || !last) return;
    const next = v.peek(pfind.PAGE, ppSearchHidden);
    const above = next.filter((r) => v.cmp(r, last) < 0), fill = have.length < pfind.PAGE ? next.slice(0, pfind.PAGE - have.length) : [];
    const add = new Set([...above, ...fill]);
    if (!add.size) {   // (papers for after this page, and no 더 보기 under it that could be put there unseen)
      const rest = v.left(ppSearchHidden).length;
      if (rest && !list.querySelector(':scope > .more') && endSeen()) late = `논문 ${rest.toLocaleString()}편이 더 왔습니다`;
      return;
    }
    const from = ['kci', 'so', 'nanet', 'idx'].filter((b) => lateFrom.has(b) && [...add].some((r) => r.srcs.has(b))).map((b) => (b === 'idx' ? 'KCI 최근 법학 논문' : pfind.NAMES[b]));
    const what = above.length ? { rel: '관련 높은 ', new: '더 최근 ', cited: '더 많이 인용된 ' }[sort] : '';
    late = `${from.length ? from.join(' · ') + '에서 ' : ''}${what}논문 ${add.size}편이 더 왔습니다`;
  };
  const hear = (s) => {
    if (res._token !== token || !res.isConnected || !live()) { f.hear.delete(hear); return; }
    if (!v.ids.includes(s.id)) return;
    if (s.state === 'ok' && !atPaint.has(s.id)) lateFrom.add(s.base);
    if (busy) return;   // (더 보기 is under way: what came is drawn with it)
    repaint();
    if (!list.querySelector('.lrow')) {   // nothing on screen yet: the first papers are simply drawn
      const add = v.next(pfind.PAGE, ppSearchHidden);
      if (add.length) append(add);
      else {
        const nn = list.querySelector(':scope > .none');
        if (nn && !waiting()) {
          const t = ppTrouble(v); nn.textContent = t ? t.text : empty();
          const sp = list.querySelector(':scope > .pp-split'); if (sp) sp.remove();
          if (!t) nn.insertAdjacentHTML('afterend', hintHtml());
          if (v.who && !res.querySelector('.pp-wholine')) list.insertAdjacentHTML('beforebegin', ppWho(v));   // (a name found on the way: its card)
        }
      }
    } else {
      // a short page (the quick sources had few, the library answered later): what came is added under the rows there, so
      // the page fills — nothing above moves; papers that rank above the rows shown are still told on the line above
      const have = [...drawn.keys()].filter((r) => !ppSearchHidden(r)).length;
      if (have < pfind.PAGE) { const add = v.next(pfind.PAGE - have, ppSearchHidden); if (add.length) append(add); }
      lateNote();
    }
    // a note on what could not be asked, the person's card: below the list, and only while that is out of sight
    const foot = $('.pp-foot', res), t = ppTrouble(v), unseen = foot && foot.getBoundingClientRect().top > innerHeight;
    if (unseen && t && list.querySelector('.lrow') && !res.querySelector('.pp-note') && !foot.textContent) foot.innerHTML = `<p class="pp-note">${esc(t.text)}</p>`;
    if (unseen && !res.querySelector('.pp-who')) { const w = ppWho(v); if (w) foot.insertAdjacentHTML('beforeend', w); }
    refresh();
    hold();
  };
  f.hear.add(hear);
  res._unhear = () => f.hear.delete(hear);
  res.onclick = async (e) => {
    const t = e.target;
    if (ppPick(t, cIn)) return;
    const fb = t.closest('[data-fav]');
    if (fb) { const it = fb.closest('[data-row]'), r = it && f.pool.recs[Number(it.dataset.row)]; if (r) favPress(fb, favX(r)); return; }   // (its row stays as it is)
    if (t.closest('.pp-lateb')) { late = null; v.reset(); ppPaint(cIn, c, q, f, v, jl, live); return; }   // (the late papers in their places: drawn anew)
    const us = t.closest('[data-unsplit]');
    if (us && typeof v.unsplit === 'function') {   // a word read as a person's name, taken back: the words alone, widened, drawn anew once answered
      us.disabled = true; us.textContent = '찾는 중…';
      v.unsplit(); v.start();
      await v.settle(PP_WAIT);
      if (res._token === token && live()) { v.reset(); ppPaint(cIn, c, q, f, v, jl, live); }
      return;
    }
    const sp = t.closest('[data-split]');
    if (sp) {   // the offer taken: that person's papers on the rest, asked now and drawn anew once they have answered
      sp.disabled = true; sp.textContent = '찾는 중…';
      v.force(sp.dataset.split);
      await v.settle(PP_WAIT);
      if (res._token === token && live()) { v.reset(); ppPaint(cIn, c, q, f, v, jl, live); }
      return;
    }
    const jc = t.closest('.pp-jcard'); if (jc) { openJournal(jc.dataset.jn, jc.dataset.jp); return; }
    if (t.closest('.pp-jn')) return;   // (a journal's name: its own list, opened by the content's click)
    const mb = t.closest('.pp-klist > .more');
    if (mb) {
      if (busy) return;
      busy = true; mb.textContent = '불러오는 중…';
      const add = await v.more(pfind.PAGE, ppSearchHidden);
      busy = false;
      if (res._token !== token || !live()) return;
      repaint(); append(add); lateNote(); refresh();
      if (!add.length && v.failed) {   // (a page that could not be had: said, and asked again on the next tap)
        const msg = navigator.onLine ? '불러오지 못했습니다 · 다시 누르기' : '인터넷에 연결되면 더 볼 수 있습니다 · 다시 누르기';
        const b = list.querySelector(':scope > .more');
        if (b) b.textContent = msg; else list.insertAdjacentHTML('beforeend', `<button type="button" class="more">${esc(msg)}</button>`);
      }
      return;
    }
    const pr = t.closest('[data-pr]');
    if (pr && Date.now() - pressedAt >= 800) { const r = f.pool.recs[Number(pr.dataset.pr)]; if (r) openPaper(r); }
  };
}
// the line above a group: '잡지 · 기사 3편', '피인용 정보 없음 (국회도서관 · ScienceON)' …
function ppGroupLine(v, g, lab) {
  if (g >> 2) return `${lab} ${v.groupCount(g, ppSearchHidden).toLocaleString()}편`;
  if (v.sort === 'cited' && (g & 1)) {
    const from = ['nanet', 'so'].filter((b) => v.srcs.some((s) => s.base === b && s.state === 'ok')).map((b) => pfind.NAMES[b]);
    return lab + (from.length ? ` (${from.join(' · ')})` : '');
  }
  return lab;
}
/* a journal's papers, newest issue first (reached by tapping a journal's name), under a head for each issue — '제23권 제3호 ·
   2026. 10. · 13편' — and, above them, how much of the journal the shelf's index holds: '책장이 모은 호 2개 (2024. 2. – 2026. 10.)'
   with the way to the rest at KCI. Where two issues shown are not one after the other, a quiet line says the issues between
   are not gathered yet (kciq.issues: gapAfter) — never read as a journal that published nothing. The heads, the line on what
   is held and the first rows come in one frame. */
const kciJournalUrl = (name) => `https://www.kci.go.kr/kciportal/po/search/poTotalSearList.kci?sereArticleSearchBean.keyword=${encodeURIComponent(name)}`;
async function journalView(c, live) {
  const [name, pub] = String(S.pjv).split('\u0001');
  const journalKey=S.pjv;
  const direct=kci.journalOf(name,pub).catch(()=>null);
  await kciq.ready();
  if (!live()) return;
  if (!c.querySelector('.pp-jv')) c.innerHTML = `<section class="pp-jv"><div class="list-h pp-jvh"><h2 class="sec-h">${esc(name)}${pub ? ` <span class="sec-n">${esc(pub)}</span>` : ''}</h2></div><p class="law-note pp-jcov">&nbsp;</p><div class="list law-list kci-list pp-jlist"><p class="none">불러오는 중…</p></div></section>`;
  const list = $('.pp-jlist', c), cov = $('.pp-jcov', c);
  const iss = typeof kciq.issues === 'function' ? await kciq.issues(journalKey).catch(() => null) : null;
  if (!live()) return;
  const byKey = new Map(((iss && iss.issues) || []).map((g, i) => [g.key, { ...g, i }]));
  const keyOf = (x) => (typeof kciq.issueKey === 'function' ? kciq.issueKey(x) : [x.v || '', x.i || '', x.y || ''].join('|'));
  const headOf = (g, x) => [g ? kciIssue({ journal: name, v: g.vol, i: g.no }) : kciIssue({ ...x, journal: name }), g ? g.date : kciWhen(x), g && g.n ? `${g.n}편` : ''].filter(Boolean).join(' · ') || '권호 미상';
  let address=kciJournalUrl(name);
  direct.then(j=>{
    if (j && /^(?:SER)?\d{6,12}$/.test(j.s)) address='https://www.kci.go.kr/kciportal/po/search/poArtiSearList.kci?sereId='+encodeURIComponent(j.s);
    if (live()) for (const link of c.querySelectorAll('a.pp-kcilink')) link.href=address;
  });
  const link = () => `<a class="pp-kcilink" href="${esc(address)}" target="_blank" rel="noopener">KCI에서 보기</a>`;
  let page = 1, busy = false, lastKey = null;
  const seenKeys = new Set();
  const draw = async (append) => {
    const next=append?page+1:1;
    const r = await kciq.search('', { sort: 'new', journal: journalKey, page:next, size:24 }).catch(() => null);
    if (!live() || !list.isConnected) return;
    if (!r) {
      if (!append) { list.innerHTML = '<p class="none">목록을 불러오지 못했습니다</p>'; cov.innerHTML=link(); }
      let retry=list.querySelector('button.more');
      if (!retry) { retry=el('button','more'); retry.type='button'; list.appendChild(retry); }
      retry.textContent='다시 불러오기';
      retry.onclick=async()=>{ if(busy || !live())return; busy=true;try{ await draw(append); }finally{busy=false;} };
      return;
    }
    page=next;
    const kciLink=link();
    if (!append) {
      list.innerHTML = '';
      if (!$('.pp-jvh .sec-cnt', c)) $('.pp-jvh', c).insertAdjacentHTML('beforeend', `<span class="sec-cnt">${r.total.toLocaleString()}편</span>`);
      const n = iss ? iss.issues.length : 0;
      cov.innerHTML = n ? `책장이 모은 호 ${n}개${iss.from && iss.to ? ` (${esc(iss.from === iss.to ? iss.to : `${iss.from} – ${iss.to}`)})` : ''} · 빠진 호는 ${kciLink}` : `책장의 KCI 색인에 있는 논문입니다 · 다른 호는 ${kciLink}`;
    }
    const old = list.querySelector('.more'); if (old) old.remove();
    const shelf = shelfTitles();
    let html = '';
    for (const x of r.rows) {
      const k = keyOf(x);
      if (k !== lastKey && !seenKeys.has(k)) {
        const g = byKey.get(k), pg = lastKey != null ? byKey.get(lastKey) : null;
        // (the issue before it in the list is not the one before it in the journal: the issues between are not here)
        if (pg && pg.gapAfter && g && g.i === pg.i + 1) html += `<p class="none pp-gap">이 사이 호는 아직 모으지 못했습니다 · ${kciLink}</p>`;
        html += `<div class="kci-month pp-iss" data-iss="${esc(k)}">${esc(headOf(g, x))}${g?.kciUrl ? ' · <a href="'+esc(g.kciUrl)+'" target="_blank" rel="noopener" aria-label="'+esc(name+' '+headOf(g,x)+' KCI 목차 확인')+'">KCI 목차 대조 완료 ↗</a>' : ''}</div>`;
        seenKeys.add(k);
      }
      lastKey = k;
      html += kciRow(x, shelf, { snip: false, jtap: false });
    }
    list.insertAdjacentHTML('beforeend', html);
    if (!r.total) list.innerHTML='<p class="none">아직 이 학술지에서 수집한 논문이 없습니다</p>';
    const shown = list.querySelectorAll('.lrow').length;
    if (shown < r.total && r.rows.length) {
      list.insertAdjacentHTML('beforeend', `<button type="button" class="more">더 보기 · ${shown.toLocaleString()} / ${r.total.toLocaleString()}</button>`);
      list.lastElementChild.onclick = async (e) => { if (busy) return; busy = true; e.currentTarget.textContent = '불러오는 중…'; try { await draw(true); } finally { busy=false; } };
    }
  };
  await draw(false);
}
function openJournal(name, pub) {   // to a journal's own list of papers, by issue
  noteScroll();
  S.pjv = name + '\u0001' + (pub || '');
  const cIn = ($('.pp-body') && $('.pp-body').parentElement) || $('.content');
  if (cIn) { renderPapers(cIn); nav(); }
}
/* KCI law papers. Month files are partial and dated by publication. */
const kciUrl = (path) => new URL('./kci/' + path, location.href);
let kciIdxP = null, kciNewP = null, kciIdxAt = 0;
async function kciJson(path, check='') {
  const ctl=new AbortController(), timer=setTimeout(()=>ctl.abort(),6500);
  try {
    const url=kciUrl(path);
    if (check) url.searchParams.set('rev',check);
    const r=await fetch(url,{cache:'no-cache',signal:ctl.signal});
    if (!r.ok) throw Error('missing archive');
    if (!check) return await r.json();
    const buf=await r.arrayBuffer();
    const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',buf));
    const signature=Array.from(hash.subarray(0,10),b=>b.toString(16).padStart(2,'0')).join('');
    if (signature!==check) throw Error('archive changed');
    return JSON.parse(new TextDecoder().decode(buf));
  } finally { clearTimeout(timer); }
}
function kciIndex() {
  if (kciIdxP && Date.now()-kciIdxAt < 300000) return kciIdxP;
  kciIdxAt=Date.now();
  const valid=d=>d?.months && Object.keys(d.months).length &&
    Object.entries(d.months).every(([k,n])=>/^\d{4}-\d\d$/.test(k) && Number.isInteger(n) && n>=0);
  const request=(async()=>{
    const key='kci:months:2';
    const previous=store.get('kv',key).catch(()=>null);
    if (navigator.onLine!==false) {
      try {
        const d=await kciJson('law/index.json');
        if (valid(d)) { store.put('kv',key,d).catch(()=>{}); return d; }
      } catch {}
    }
    const old=await previous;
    return valid(old)?{...old,cached:true}:null;
  })();
  kciIdxP=request;
  request.then(d=>{ if ((!d || d.cached) && kciIdxP===request) kciIdxP=null; });
  return request;
}
const kciNew = () => (kciNewP ||= fetch(kciUrl('new.json'), { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : [])).then((d) => (Array.isArray(d) ? d : [])).catch(() => { kciNewP = null; return []; }));
const kciMonthP = new Map();
// a month's papers, a journal's together (its newest issue first, each issue in page order)
const kciOrder = (a, b) => (a.j || '').localeCompare(b.j || '', 'ko') || (Number(b.v) || 0) - (Number(a.v) || 0) || (Number(b.i) || 0) - (Number(a.i) || 0) || (Number(a.fp) || 0) - (Number(b.fp) || 0);
const kciMonth = (key,idx) => {
  const check=idx?.checks?.[key] || '', expected=idx?.months?.[key];
  if (!/^\d{4}-\d\d$/.test(key) || (check && !/^[a-f0-9]{20}$/.test(check))) return Promise.resolve([]);
  const rev=key+':'+check;
  const valid=rows=>Array.isArray(rows) && rows.length===expected && new Set(rows.map(x=>x?.id)).size===rows.length &&
    rows.every(x=>x?.t && /^ART\d{6,12}$/.test(x.id) && kciMonthKey(x)===key);
  if (!kciMonthP.has(rev)) {
    const task=(async()=>{
      const id='kci:month:2:'+key;
      const prior=check && await store.get('kv',id).catch(()=>null);
      if (prior && prior.check===check && valid(prior.rows)) return prior.rows;
      if (navigator.onLine===false) throw Error('month not yet read');
      const rows=await kciJson('law/'+key+'.json',check);
      if (!valid(rows)) throw Error('incomplete archive');
      if (check) store.put('kv',id,{check,rows}).catch(()=>{});
      return rows;
    })();
    kciMonthP.set(rev,task.catch(()=>{kciMonthP.delete(rev);return [];}));
    while (kciMonthP.size>12) kciMonthP.delete(kciMonthP.keys().next().value);
  }
  return kciMonthP.get(rev);
};
const monthName = (key) => (key.endsWith('-00') ? `${key.slice(0, 4)}년` : `${key.slice(0, 4)}년 ${Number(key.slice(5))}월`);

/* the KCI papers set aside (관심 없음): kept on this device at once and with the server, so every device leaves them out —
   { ART…: { at, on } }, set aside or brought back, the newest word wins */
const KH = { map: {}, q: {}, t: 0, ready: null, local: null, at: 0 };
function kciHiddenReady() {   // (asked of the server again when the list is drawn ten minutes or more after the last time)
  if (KH.ready && Date.now() - KH.at < 10 * 60e3) return KH.ready;
  KH.at = Date.now();
  return (KH.ready = (async () => {
    await (KH.local ||= (async()=>{
      KH.map = (await store.get('kv', 'kciHidden').catch(() => null)) || {};
      KH.q = (await store.get('kv', 'kciHiddenQ').catch(() => null)) || {};
      for (const [k, v] of Object.entries(KH.q)) if (!KH.map[k] || v.at >= KH.map[k].at) KH.map[k] = v;   // (a word not sent yet)
    })());
    if (navigator.onLine) {
      try { const r = await Promise.race([api.getPrefs(), new Promise((_, no) => setTimeout(() => no(new Error('slow')), 2500))]); kciMerge(r && r.hidden); if (r && r.ui) uiMerge(r.ui); if (r && r.fav) favMerge(r.fav); } catch (e) { /* this device's word stands until the server answers */ }
    }
    if (Object.keys(KH.q).length) kciPush();
    if (Object.keys(FV.q).length) favPush();
  })());
}
function kciMerge(h) {
  if (!h || typeof h !== 'object') return;
  for (const [k, v] of Object.entries(h)) if (v && Number.isFinite(v.at) && (!KH.map[k] || v.at > KH.map[k].at)) KH.map[k] = { at: v.at, on: !!v.on };
  store.put('kv', 'kciHidden', KH.map).catch(() => {});
}
const kciHidden = (id) => !!(KH.map[id] && KH.map[id].on);
function kciSetHidden(ids, on) {
  const at = Date.now();
  for (const id of ids) { KH.map[id] = { at, on }; KH.q[id] = { at, on }; }
  store.put('kv', 'kciHidden', KH.map).catch(() => {});
  store.put('kv', 'kciHiddenQ', KH.q).catch(() => {});
  clearTimeout(KH.t); KH.t = setTimeout(kciPush, 800);
}
async function kciPush() {
  const q = { ...KH.q };
  if (!Object.keys(q).length || !navigator.onLine) return;
  try {
    const r = await api.putPrefs(q);
    for (const k of Object.keys(q)) if (KH.q[k] && KH.q[k].at === q[k].at) delete KH.q[k];
    store.put('kv', 'kciHiddenQ', KH.q).catch(() => {});
    kciMerge(r && r.hidden);
  } catch (e) { /* kept: sent with the next change, or the next time the list is drawn */ }
}
window.addEventListener('online', () => { if (Object.keys(KH.q).length) kciPush(); });
/* ---------- 논문 즐겨찾기: papers bookmarked from 논문 찾기 and the papers' sheets, on every device ----------
   { key: { at, on, x } }, kept here at once (kv 'paperFav'; the words not sent yet, 'paperFavQ') and with the server's prefs as
   fav — as 관심 없음 is (KH): per paper the newest word wins, and a removal stays (on:false, no x) so it reaches the other
   devices. x is enough of the paper to list it on 논문's first screen and open its sheet again with no search.
   A paper's key is the first of its ids there is — KCI's (k:ART…), 국회도서관's (n:id:kind), its DOI (d:…), its title and year
   (t:…|2024|first author, or t:…|2024 with none) — and a paper counts as bookmarked when any of its ids is one a bookmark has: the same paper may come back from
   another source the next time. (A bookmark, not ★: ★ is the shelf's own marks.) */
const FV = { map: {}, q: {}, saving: new Map(), t: 0, alias: new Map(), all: false };
const FAV_SHOW = 5, FAV_GONE = 180 * 86400e3;
const cutS = (v, n) => (v == null ? '' : String(v)).slice(0, n);
const cutL = (l, k) => (Array.isArray(l) ? l : []).filter(Boolean).slice(0, k).map((s) => cutS(s, 60));
function favKeys(x) {
  const out = [];
  if (/^ART\d{6,12}$/.test(x.kci || '')) out.push('k:' + x.kci);
  if (x.na && x.na.id && x.na.kind) out.push(('n:' + `${x.na.id}:${x.na.kind}`.replace(/\s+/g, '')).slice(0, 202));
  const doi = x.doi && papers.doiKey(x.doi);
  if (doi && doi.length<=200) out.push('d:' + doi);
  const t = papers.norm(papers.mainTitle(x.t || '')).slice(0, 120), au = papers.norm((x.a && x.a[0]) || '').slice(0, 40);
  // (with its first author first: two papers of one title and year — '권두언', 2024 — are kept apart, and one's button is
  // never the other's; the bare title and year after it still finds a bookmark kept under it, or a row with no author)
  if (t.length >= 2) { if (au) out.push(`t:${t}|${cutS(x.y, 4)}|${au}`); out.push(`t:${t}|${cutS(x.y, 4)}`); }
  return out;
}
const favKey = (x) => favKeys(x)[0] || '';
// what is kept of a paper with its bookmark (the server keeps no more): from a row of 논문 찾기 (pfind's record) …
function favX(r) {
  const na = r.parts && r.parts.nanet && r.parts.nanet.raw;
  return { t: cutS(r.t, 300), a: cutL(r.a, 6), kind: r.kind || '', kindName: r.kindName || '', journal: cutS(r.journal, 200), publisher: cutS(r.publisher, 200),
    y: cutS(r.y, 8), m: cutS(r.m, 4), v: cutS(r.v, 20), i: cutS(r.i, 20), fp: cutS(r.fp, 12), lp: cutS(r.lp, 12), kci: r.kci || '', o: cutS(r.o, 60), doi: cutS(r.doi, 200), open: !!(r.open && r.kci),
    na: na && na.id ? { id: na.id, kind: na.kind || '', page: na.page || '' } : null, so: r.so && (r.so.full || r.so.page) ? { full: r.so.full || '', page: r.so.page || '' } : null,
    kw: cutL(r.kw, 12), ab: cutS(r.ab, 300) };
}
// … from a KCI sheet's paper (kciRow's: the index's short names j and p) …
const favXk = (x) => x.fx || { t: cutS(x.t, 300), a: cutL(x.a, 6), kind: 'ARTICLE', journal: cutS(kciJn(x), 200), publisher: cutS(kciPub(x), 200), y: cutS(x.y, 8), m: cutS(x.m, 4), v: cutS(x.v, 20), i: cutS(x.i, 20),
  fp: cutS(x.fp, 12), lp: cutS(x.lp, 12), kci: /^ART\d+$/.test(x.id || '') ? x.id : '', o: cutS(x.o, 60), doi: cutS(x.doi, 200), open: !!x.open, na: x.nanet ? { id: '', kind: '', page: x.nanet } : null, kw: cutL(x.kw, 12), ab: cutS(x.ab, 300) };
// … from 국회도서관's record (papers.js's row)
const favXn = (p) => ({ t: cutS(p.title, 300), a: cutL(p.authors, 6), kind: p.kind || '', kindName: p.kindName || '', journal: p.kind === 'ARTICLE' ? cutS(p.journal, 200) : '', publisher: cutS(p.publisher, 200),
  y: cutS(p.year, 8), na: { id: p.id, kind: p.kind, page: p.page || '' }, kw: cutL(p.keywords, 12) });
function favIndex() {   // every id of every paper kept → its bookmark's key
  FV.alias.clear();
  for (const [k, e] of Object.entries(FV.map)) if (e.on && e.x) { FV.alias.set(k, k); for (const a of favKeys(e.x)) if (!FV.alias.has(a)) FV.alias.set(a, k); }
}
// the bookmarks this paper has (one, as a rule; two when two devices kept it under two of its ids before they met)
function favMains(x) {
  const out = new Set(), au = (y) => papers.norm((y && y.a && y.a[0]) || '');
  const keys = favKeys(x);
  for (const k of keys) {
    const m = FV.alias.get(k); if (!m) continue;
    const saved = FV.map[m].x;
    // Two KCI records remain separate even if a catalogue reused a DOI.
    if (x.kci && saved.kci && x.kci !== saved.kci) continue;
    if (k[0] === 't' || k[0] === 'd') {
      if (x.kind && saved.kind && x.kind !== saved.kind) continue;
      const left=papers.norm(x.t), right=papers.norm(saved.t);
      if (left!==right && /[가-힣]/.test(left) && /[가-힣]/.test(right)) {
        const main=papers.norm(papers.mainTitle(x.t));
        if (main!==papers.norm(papers.mainTitle(saved.t)) || (left!==main && right!==main)) continue;
      }
    }
    if (k[0] === 't') {
      if (au(x) && au(saved) && au(x) !== au(saved)) continue;
      // Use a title across catalogues only when their identifiers do not conflict.
      const other = favKeys(saved);
      if (keys.some(id => (id[0] === 'n' || id[0] === 'd') &&
          other.some(y => y[0] === id[0] && y !== id))) continue;
    }
    out.add(m);
  }
  return [...out];
}
const favOf = (x) => favMains(x)[0] || '';
async function favLoad() {
  FV.map = (await store.get('kv', 'paperFav').catch(() => null)) || {};
  FV.q = (await store.get('kv', 'paperFavQ').catch(() => null)) || {};
  for (const [k, v] of Object.entries(FV.q)) if (!FV.map[k] || v.at >= FV.map[k].at) FV.map[k] = v;   // (a word not sent yet)
  for (const [k, v] of Object.entries(FV.map)) if (!v.on && v.at < Date.now() - FAV_GONE && !FV.q[k]) delete FV.map[k];   // (as the server forgets them)
  favIndex();
}
function favMerge(h, sent) {
  if (!h || typeof h !== 'object') return;
  const changes = Object.create(null);
  for (const [k, v] of Object.entries(h)) {
    if (!v || !Number.isFinite(v.at) || (FV.map[k] && v.at <= FV.map[k].at) || (v.on && !(v.x && v.x.t))) continue;
    FV.map[k] = v.on ? { at: v.at, on: true, x: v.x } : { at: v.at, on: false };
    changes[k] = FV.map[k];
  }
  const changed = Object.keys(changes).length > 0;
  if (changed || sent) store.updateFavorites(changes,{sent}).catch(() => {});
  if (changed) { favIndex(); favShow(true); }
}
function favSet(k, on, x) {
  const at = Math.max(Date.now(),(FV.map[k]?.at || 0) + 1), e = on ? { at, on: true, x: { ...x, since: x.since || at } } : { at, on: false };   // (since: its place in the list, kept through 되돌리기)
  // Only committed actions enter the outgoing queue. Rapid undo shares the
  // most recent durable state, even if several consecutive writes fail.
  const slot = FV.saving.get(k) || { committed:FV.map[k] };
  slot.latest = e; FV.saving.set(k,slot);
  FV.map[k] = e;
  favIndex();
  return store.updateFavorites({[k]:e},{local:true}).then(() => {
    slot.committed = e; FV.q[k] = e;
    if (slot.latest === e) FV.saving.delete(k);
    clearTimeout(FV.t); FV.t = setTimeout(favPush, 800);
    return FV.map[k] === e;
  }, () => {
    if (slot.latest !== e) return false;
    FV.saving.delete(k);
    if (FV.map[k] === e) {
      if (slot.committed) FV.map[k] = slot.committed; else delete FV.map[k];
      favIndex(); favShow();
      toast('즐겨찾기 변경을 저장하지 못했습니다. 저장 공간과 다른 탭의 변경 사항을 확인해 주세요.', 6000);
    }
    return false;
  });
}
async function favPush() {
  const ks = Object.keys(FV.q).slice(0, 100);   // (a long queue — a device long offline — goes in parts under the server's limit)
  if (!ks.length || !navigator.onLine || !api.hasToken()) return;
  const q = {}; for (const k of ks) q[k] = FV.q[k];
  try {
    const r = await api.putFavs(q);
    if (!r || !r.fav) return;   // (a server that does not keep them yet: they stay here, sent again later — never in a loop)
    for (const k of ks) if (FV.q[k] === q[k]) delete FV.q[k];
    favMerge(r.fav, q);
    if (ks.length === 100 && Object.keys(FV.q).length) favPush();
  } catch (e) { /* kept: sent with the next change, or the next time 논문 is drawn */ }
}
window.addEventListener('online', () => { if (Object.keys(FV.q).length) favPush(); });
// bookmark a paper, or take its bookmark away (all of them, when it has two)
function favToggle(x) {
  const ms = favMains(x);
  if (ms.length) {
    const e = FV.map[ms[0]], was = { ...e.x, since: e.x.since || e.at };   // (되돌리기 puts it back in its place)
    for (const k of ms) favSet(k, false);
    return { on: false, key: ms[0], x: was };
  }
  const k = favKey(x); if (!k) return null;
  if (FV.map[k]?.on) { toast('같은 제목의 다른 논문이 있어 추가하지 않았습니다.'); return null; }
  const saved = favSet(k, true, x);
  if (x.kci && kciHidden(x.kci)) saved.then(ok => { if (ok) kciSetHidden([x.kci], false); });   // (a paper set aside as 관심 없음, bookmarked: no longer set aside)
  return { on: true, key: k, x, saved };
}
// its button, wherever a paper is (a row of 논문 찾기, the list on 논문's first screen, a paper's sheet): one name, pressed or not
const favTitle = (on) => (on ? '즐겨찾기에서 빼기' : '즐겨찾기에 넣기');
const favBtn = (k, on, cls = '', label = '') => `<button type="button" class="pp-fav${cls}" data-fav="${esc(k)}" aria-pressed="${on ? 'true' : 'false'}" aria-label="즐겨찾기" title="${favTitle(on)}">${I.bookmark}${label}</button>`;
function favShow(quiet) {   // every such button on screen as its bookmark stands now (none drawn again), and the first screen's list
  for (const b of document.querySelectorAll('[data-fav]')) {
    // (a bare title and year — t:…|2024, a row with no author or a bookmark kept so before — is pressed only as its own
    // bookmark: through the alias it may be another author's paper of that title, which favMains would not take)
    const k = b.dataset.fav, m = FV.alias.get(k), on = !!m && (k[0] !== 't' || m === k || k.split('|').length > 2);
    if (b.getAttribute('aria-pressed') !== String(on)) { b.setAttribute('aria-pressed', String(on)); b.title = favTitle(on); }
  }
  favHomePaint(quiet);
}
function favPress(btn, x) {
  const r = favToggle(x); if (!r) return;
  btn.dataset.fav = r.key;
  favShow();
  if (r.on) r.saved.then(ok => { if (ok) toast('즐겨찾기에 넣었습니다'); });
  else toast('즐겨찾기 해제', 5000, { label: '되돌리기', fn: () => { favSet(r.key, true, r.x); favShow(); } });
}
// 논문's first screen: the papers bookmarked, the last one first — five, then 모두 보기 in place. Drawn with the screen from what
// this device holds (what is under it never moves down when the server answers); drawn again only when that changes, and a
// change from the server (quiet) only where it moves nothing in sight
const favList = () => Object.entries(FV.map).filter(([, e]) => e.on && e.x).map(([k, e]) => ({ k, x: e.x, at: e.x.since || e.at })).sort((a, b) => b.at - a.at || (a.k < b.k ? 1 : -1));   // (the same order on every device)
function favRow({ k, x }, shelf) {
  const mine = matchingFile(shelf,x);
  const art = !x.kind || x.kind === 'ARTICLE';
  const where = art ? [x.journal || '', kciIssue(x)].filter(Boolean).join(' ') : [x.kindName || '', x.publisher || ''].filter(Boolean).join(' · ');
  const meta = [kciWho(x), where, kciWhen(x)].filter(Boolean).map(esc).join(' · ');
  return `<div class="kci-item" data-fk="${esc(k)}"><button type="button" class="lrow pp-row" data-fav-open="${esc(k)}"><b>${esc(x.t)}${mine ? ' <em class="pp-mine">내 책장</em>' : ''}</b><span>${meta}</span></button>${art && (x.kci || (LOCAL_KCI && mine)) ? paperShortcut(x,mine) : ""}${favBtn(k, true)}</div>`;
}
// Classify each saved article by its actual route before taking the first
// page. A journal search, a landing page or a KCI preview has no file.
function favReadable(x, shelf) {
  if (x.kind && x.kind !== 'ARTICLE') return false;
  if (matchingFile(shelf, x)) return true;
  if (!paperArt(x)) return false;
  if (kciAvailable(x)) return true;
  const r = publisherRoute(x);
  return !!r && (r.type === 'pdf' || r.type === 'issue' ||
    (r.type === 'article' && (r.format === 'pdf' || r.format === 'hwp')));
}
function favsHtml(list = favList(), sec = {}) {
  if (!list.length) return '';
  const shelf = shelfTitles(), filter = LOCAL_KCI, only = filter && sec._fullText;
  const rows = only ? list.filter(e => favReadable(e.x, shelf)) : list;
  const expanded = only ? sec._fullAll : FV.all;
  const show = expanded ? rows : rows.slice(0, FAV_SHOW);
  const toggle = filter ? `<button type="button" class="ki-check" aria-pressed="${only ? 'true' : 'false'}">${only ? '모두 표시 · 원문 '+rows.length.toLocaleString()+'편' : '원문 모아보기'}</button>` : '';
  const more = rows.length > show.length ? `<button type="button" class="more pp-favall">모두 보기 · ${rows.length.toLocaleString()}편</button>` : '';
  const empty = publicLinks.jams ? '즐겨찾기에 확인된 원문이 없습니다.' : '학회와 KCI 원문 목록을 아직 확인하지 못했습니다.';
  const body = show.length ? show.map(e => favRow(e, shelf)).join('') : `<p class="none ki-empty" role="status">${empty}</p>`;
  return `<div class="list-h"><h2 class="sec-h">즐겨찾기 <span class="sec-n">${list.length.toLocaleString()}편</span></h2>${toggle}</div><div class="list law-list kci-list pp-favl">${body}${more}</div>`;
}
function favHomePaint(quiet) {
  const sec = document.querySelector('.pp-home > .pp-favs');
  if (!sec || sec._busy) return;
  const h = favsHtml(favList(), sec);
  if (sec._h === h) return;
  // (bookmarks from another device, or an answer come after the KCI list is up: drawn at once while nothing is under the list
  // yet, or when it is scrolled past — the list kept in its place; in sight, they wait for the next visit — or a tap on it)
  const under = sec.nextElementSibling, c = sec.closest('.content');
  let y = null;
  if (quiet && under && !under.hidden && c) {
    y = under.getBoundingClientRect().top;
    if (y > c.getBoundingClientRect().top) return;
  }
  const wasToggle = sec.contains(document.activeElement) && document.activeElement.matches('.ki-check');
  sec._h = h; sec.innerHTML = h; sec.hidden = !h;
  if (wasToggle) sec.querySelector('.ki-check')?.focus({preventScroll:true});
  // (measured after: a browser that keeps the place itself (scroll anchoring) has already moved it, and nothing is added)
  if (y !== null) { const d = under.getBoundingClientRect().top - y; if (d) c.scrollTop += d; }
}
function favSec(sec) {
  sec._h = sec.innerHTML = favsHtml();
  sec.hidden = !sec._h;
  sec.onclick = async (e) => {
    const t = e.target;
    if (LOCAL_KCI && t.closest('.ki-check')) {
      sec._fullText = !sec._fullText;
      favHomePaint();
      return;
    }
    const all = t.closest('.pp-favall');
    if (all) {   // the rest under the five, in place (the five stay as they are)
      if (sec._fullText) {
        sec._fullAll = true;
        favHomePaint();
        sec.querySelectorAll('.pp-favl > .kci-item .lrow')[FAV_SHOW]?.focus({preventScroll:true});
        return;
      }
      const list = favList(), shelf = shelfTitles(), stale = sec._h !== favsHtml(list);
      FV.all = true;
      if (stale) { favHomePaint(); return; }   // (bookmarks from the server left for later: all of them drawn now, at the tap)
      all.insertAdjacentHTML('beforebegin', list.slice(FAV_SHOW).map((x) => favRow(x, shelf)).join(''));
      const first = all.previousElementSibling && sec.querySelectorAll('.pp-favl > .kci-item')[FAV_SHOW];
      all.remove(); sec._h = favsHtml(list);
      if (first) $('.lrow', first).focus({ preventScroll: true });
      return;
    }
    const fb = t.closest('[data-fav]');
    if (fb) {   // taken away: the row folds, and 되돌리기 puts it back in its place
      const e0 = FV.map[fb.dataset.fav]; if (!e0 || !e0.on) { favHomePaint(); return; }   // (taken away on another device: the list as it stands)
      const r = favToggle(e0.x); if (!r) return;
      const item = fb.closest('.kci-item'), fold = item && !matchMedia('(prefers-reduced-motion: reduce)').matches;
      const at = [...sec.querySelectorAll('.pp-favl > .kci-item')].indexOf(item), had = document.activeElement === fb;
      if (fold) sec._busy = (sec._busy || 0) + 1;   // (two taken away at once: the list waits for both folds)
      favShow();   // (any other button of the paper; this list waits for the fold)
      toast('즐겨찾기 해제', 5000, { label: '되돌리기', fn: () => { favSet(r.key, true, r.x); favShow(); } });
      if (fold) {
        item.style.height = item.offsetHeight + 'px'; void item.offsetHeight;
        item.classList.add('gone'); item.style.height = '0px';
        await new Promise((ok) => setTimeout(ok, 230));
        sec._busy--;
        sec._h = null;   // Undo during the fold can restore the same HTML while the row is still collapsed.
      }
      favHomePaint();
      if (had) { const its = sec.querySelectorAll('.pp-favl > .kci-item .pp-fav'), n = its[Math.min(at, its.length - 1)]; if (n) n.focus({ preventScroll: true }); }   // (the keyboard stays in the list)
      return;
    }
    const o = t.closest('[data-fav-open]');
    if (o && Date.now() - pressedAt >= 800) { const e0 = FV.map[o.dataset.favOpen]; if (e0 && e0.on) favOpen(o.dataset.favOpen); else favHomePaint(); }
  };
}
// a bookmarked paper opens the sheet it opened from 논문 찾기: KCI's when its KCI id is known, else 국회도서관's, else one made
// of what was kept (its DOI's page, ScienceON's) — each filling in from its source when online, and as kept when not
function favOpen(k) {
  const e = FV.map[k], x = e && e.x && { ...e.x, since: e.x.since || e.at }; if (!x) return;   // (taken away and put back in the sheet: its place kept)
  if (!x.kci && x.na && x.na.id) {
    const row = { id: x.na.id, kind: x.na.kind, kindName: x.kindName || '', title: x.t, reading: '', authors: x.a || [], ids: {}, keywords: x.kw || [], journal: x.journal || '', publisher: x.publisher || '', year: x.y || '', page: x.na.page || '' };
    ppRows.set(row.id + ':' + row.kind, row);
    paperSheet(row, null, x);
    return;
  }
  const so = x.so || null;
  kciSheet({ id: x.kci || '', o: x.o || '', t: x.t, a: x.a || [], journal: x.journal || '', publisher: x.publisher || '', y: x.y || '', m: x.m || '', v: x.v || '', i: x.i || '', fp: x.fp || '', lp: x.lp || '',
    open: !!x.open, c: 0, doi: x.doi || '', ab: x.ab || '', affs: [], affOf: null, kw: x.kw || [], nanet: (x.na && x.na.page) || '',
    links: so ? [so.full && ['ScienceON 원문', so.full], so.page && ['ScienceON', so.page]].filter(Boolean) : [], fx: x });
}
const kciRows = new Map();
// (권, 집 or 호 as the journal numbers itself — 『공법연구』 제50집 제3호: papers.issueText — the same on the row, the sheet and the copy)
const kciIssue = (x) => (typeof papers.issueText === 'function' ? papers.issueText({ journal: x.journal || x.j || '', v: x.v, i: x.i }) : x.v && x.i ? `제${x.v}권 제${x.i}호` : x.i ? `제${x.i}호` : x.v ? `제${x.v}권` : '');
const kciWho = (x) => ((x.a || []).length > 3 ? x.a.slice(0, 3).join('·') + ' 외' : (x.a || []).join('·'));
const kciWhen = (x) => (x.y ? `${x.y}.${x.m ? ` ${Number(x.m)}.` : ''}` : '');
const kciJn = (x) => x.journal || x.j || '';
const kciPub = (x) => x.publisher || x.p || '';
function kciRow(x, shelf, opts = {}) {
  kciRows.set(x.id, x);
  const mine = opts.exactId ? shelf.articles?.get(x.id) : matchingFile(shelf,x);
  const j = kciJn(x), iss = kciIssue(x), when = kciWhen(x), who = kciWho(x), cites = x.c || 0;
  const jn = opts.jtap && j ? `<i class="pp-jn" role="link" tabindex="0" data-jn="${esc(j)}" data-jp="${esc(kciPub(x))}">${esc(j)}</i>` : esc(j);
  const meta = [who ? esc(who) : '', j ? `${jn}${iss ? ' ' + esc(iss) : ''}` : esc(iss), when ? esc(when) : ''].filter(Boolean).join(' · ');
  const badges = `${mine ? ' <em class="pp-mine">내 책장</em>' : ''}${cites ? ` <em class="pp-cited">피인용 ${cites}</em>` : ''}`;
  const ab = opts.snip && x.ab ? `<span class="pp-ab">${esc(x.ab.length > 118 ? x.ab.slice(0, 117) + '…' : x.ab)}</span>` : '';
  // (관심 없음: an eye shut — set aside, not deleted; ✕ means 닫기 everywhere else)
  const xBtn = opts.x ? `<button type="button" class="kci-x" data-kci-x="${esc(x.id)}" aria-label="관심 없음 · 숨기기" title="관심 없음 · 숨기기">${I.eyeOff}</button>` : '';
  return `<div class="kci-item${opts.x ? '' : ' no-x'}"><button type="button" class="lrow pp-row" data-kci="${esc(x.id)}"><b>${esc(x.t)}${badges}</b><span>${meta}</span>${ab}</button>${paperShortcut(x,mine)}${xBtn}</div>`;
}
// OAI is a change feed, not an issue catalogue. Keep archive coverage separate
// from searches of article titles by publication month.
const kciMonthKey = x => x.y + '-' + String(+x.m || 0).padStart(2, '0');
const kciFields = ['헌법', '행정', '형사', '법', '판결', '선거', '권리', '처분', '수사', '규제', '책임', '재판'];
// Identical journal preferences for the archive and the KCI API.
const kciPreferred = journal => {
  const j = String(journal||'').replace(/\s+/g,'');
  return /헌법|행정|공법|입법|국가법|지방자치|자치|인권|통일|북한|사회보장|사회법|환경법|환경과|토지공법|토지법|경제규제|규제와|법제|법과정책|법정책|선거|정치|의정|민주|법철학|법사학|법과\s*사회|법이론|형사|형법|교정|矯正|범죄|피해자|소년|보호관찰|노동|항공우주|부동산법학|법학연구|법학논|법학일반|기타법학|비교법연구|비교공법|외법논집|저스티스|법조|국제법학회|법학교육|기초법/.test(j) || !/조세|세무|지방세논|관세|민사|재산법|가족법|친족|상속|부동산경영|부동산연구|감정평가|상사|상법|기업법|경영법|회사|금융법|증권|보험법|회생|도산|경쟁법|법경제|선진상사|지식재산|산업재산|저작권|특허|지적재산|엔터테인먼트|스포츠|문화미디어|정보법|콘텐츠|과학기술|의생명|의료|보건|약사|소비자|동물법|건설법무|건설법|해사|선박|국제거래|국제사법|국제경제|통상법|비교사법/.test(j);
};
function kciLawRow(x, key) {
  if (!/^ART\d{6,12}$/.test(x.id) || !x.t || kciMonthKey(x) !== key) return null;
  const cat = String(x.cat || '').replace(/\s/g,''), j = x.journal || '';
  if (!/(법학|헌법|형법|형사법|공법|민법|사법학|행정법|소송법|상법|국제법|법이론|법철학|노동법)/.test(cat) &&
      !/(법학|헌법|형법|법연구|형사|공법|행정법|판례|저스티스|^법조$|법제|사법연구|^사법$)/.test(j)) return null;
  const { raw, ...row } = x;
  return { ...row, j, p:x.publisher || '', pub:kciPreferred(j) ? 1 : 0 };
}
function kciMergeMonth(local, extra, preferred, hidden, match) {
  const unique = new Map();
  for (const x of [...local, ...extra]) {
    if (!x?.id || hidden(x.id)) continue;
    const old = unique.get(x.id);
    if (!old) unique.set(x.id, x);
    else if (x.ab?.length > (old.ab?.length || 0)) unique.set(x.id, {...old, ab:x.ab});
  }
  const groups = new Map();
  // A matching title can be published outside the usual journals.
  const ordered = [...unique.values()].filter(x=>!preferred || (match ? match(x) : x.pub!==0)).sort(kciOrder);
  // Interleave journals within a month so one long issue cannot hide all
  // other publications. Preserve the page order of each individual issue.
  const rank = new Map();
  for (const x of ordered) {
    const k = JSON.stringify([x.j||x.journal,x.p||x.publisher]);
    const n = groups.get(k) || 0; groups.set(k,n+1); rank.set(x.id,n);
  }
  return ordered.sort((a,b)=>rank.get(a.id)-rank.get(b.id));
}
// A partial, repeated or off-month page must not advance the cursor.
// Valid rows from it remain visible while the page is retried.
function kciPageComplete(r, at, st) {
  const expected = Math.min(100,Math.max(0,r.total-(st.page-1)*100));
  const ids = r.rows.map(x=>x.id);
  return (expected>0 || (!r.total && st.page===1)) && ids.length===expected &&
    new Set(ids).size===expected && r.rows.every(x=>/^ART\d{6,12}$/.test(x.id) && kciMonthKey(x)===at && !st.seen?.has(x.id));
}
const kciExtras = {extra:new Map(),state:new Map(),view:{preferred:true,filter:'',want:20}};
let kciReadyP;
function kciExtraReady() {
  return kciReadyP ||= store.get('kv','kci:extra:1').then(entries=>{
    for (const [key,rows] of Array.isArray(entries) ? entries : []) {
      if (!/^\d{4}-\d\d$/.test(key) || !Array.isArray(rows)) continue;
      kciExtras.extra.set(key,rows.map(x=>kciLawRow(x,key)).filter(Boolean));
    }
  }).catch(()=>{});
}
function kciAddSaved(f,q) {
  if (f.kind && f.kind!=='ARTICLE') return;
  const words=kciq.words(q).map(kciq.bare).map(papers.norm).filter(Boolean);
  if (!words.length) return;
  for (const rows of kciExtras.extra.values()) for (const x of rows) {
    if (f.pool.byId.has('k:'+x.id)) continue;
    const text=papers.norm([x.t,x.j,x.p,...(x.a || []),...(x.kw||[]),x.ab].join(' '));
    if (words.every(w=>text.includes(w))) f.pool.add(pfind.partOf.idx(x),f.seq++);
  }
}
async function kciNewSec(sec, live) {
  if (!sec) return;
  const synced=kciHiddenReady().catch(()=>{});
  let topics = null;
  // LOCAL-KCI-BEGIN
  topics = LOCAL_KCI ? import('./kci-view.js?v=fd639ce25e').then(m=>m.topicSettings()).catch(()=>null) : null;
  // LOCAL-KCI-END
  const [idx, focus] = await Promise.all([kciIndex(), topics, KH.local, kciExtraReady()]);
  const alive = () => live() && sec.isConnected;
  if (!alive()) return;
  const today = new Date(Date.now() + 9 * 3600000);
  const recent = Array.from({length: 24}, (_,i) => new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth()-i, 1)).toISOString().slice(0,7));
  const months = Object.keys(idx?.months || {}).filter(k => /^\d{4}-\d\d$/.test(k) && idx.months[k] > 0).sort().reverse();
  const choices = [...new Set([...recent, ...months])].sort().reverse();
  const fallback = months.length || !navigator.onLine ? [] : await kciNew();
  if (!alive()) return;
  let {preferred,filter,want,span=1} = kciExtras.view;
  const noTopics = LOCAL_KCI && !focus;
  if (noTopics) preferred = false;
  if (!choices.includes(filter)) filter = '';
  let generation = 0, waiting = false;
  const {extra,state} = kciExtras, loaded = new Map();
  const listOf = () => filter ? [filter] : [...new Set([...months,...[...extra.keys()].filter(k=>extra.get(k)?.length),...fallback.map(kciMonthKey)])].sort().reverse();
  const rows = key => kciMergeMonth(loaded.get(key)||[], extra.get(key)||[],preferred,kciHidden,focus?.match);
  const current = () => filter || recent[0];
  const expanded = key => state.get(key) || {term:0, page:1, msg:''};
  async function draw() {
    if (!alive()) return;
    if (!noTopics) kciExtras.view={preferred,filter,want,span};
    const gen = ++generation, keys = listOf(), visible = [], seen = new Set(), byMonth = new Map();
    const focused = preferred && focus;
    let more = false, failed = false, older = '';
    for (const key of keys) {
      // A rare term must never cause a silent scan of the entire archive.
      if (focused && byMonth.size >= span) { older = key; more = true; break; }
      if (visible.length >= want) { more = true; break; }
      if (!loaded.has(key)) {
        const local = !months.length ? fallback.filter(x=>kciMonthKey(x)===key) : months.includes(key) ? await kciMonth(key,idx) : [];
        if (gen !== generation || !alive()) return;
        if (!local.length && idx?.months?.[key]) { failed = true; break; }
        loaded.set(key,local);
      }
      const candidates = rows(key);
      byMonth.set(key,candidates);
      for (const x of candidates) {
        if (seen.has(x.id)) continue;
        if (visible.length >= want) { more = true; break; }
        seen.add(x.id); visible.push({key,x});
      }
      if (more) break;
    }
    if (!alive() || gen !== generation) return;
    // Finishing a background lookup must not discard a topic edit or analysis.
    const dialog = sec.querySelector('dialog[open]');
    if (dialog) {
      dialog.addEventListener('close', () => { if (gen === generation) draw(); }, {once:true});
      return;
    }
    const shelf = shelfTitles(), at = current(), st = expanded(at);
    const options = choices.map(k => '<option value="'+k+'"'+(k===filter?' selected':'')+'>'+monthName(k)+'</option>').join('');
    const options2 = (noTopics?'':'<option value="fav">관심 분야</option>')+'<option value="all"'+(preferred?'':' selected')+'>법학 전 분야</option>';
    let html = '', last = '';
    for (const {key,x} of visible) {
      if (key !== last) {
        const a = byMonth.get(key);
        const full=preferred && !focused ? kciMergeMonth(loaded.get(key)||[],extra.get(key)||[],false,kciHidden) : a;
        const count=focused ? '관심 주제 '+a.length+'편' : a.length<full.length ? '관심 '+a.length+'편 / 수집 '+full.length+'편' : a.length+'편';
        html += '<div class="kci-month">'+monthName(key)+' · '+new Set(a.map(x=>[kciJn(x),kciPub(x)].join('|'))).size+'종 · '+count+'</div>'; last = key;
      }
      html += kciRow(x, shelf, {x:true,jtap:true});
    }
    const through = /^\d{4}-\d\d-\d\d$/.test(idx?.through) ? ' · '+idx.through+' 수집 기준' : '';
    const status = waiting ? 'KCI 제목 조회 중…' : failed ? (navigator.onLine?'발행월 목록을 불러오지 못했습니다.':'이 기기에 저장되지 않은 발행월입니다. 연결 후 다시 열어 주세요.') :
      noTopics ? '주제 설정을 불러오지 못해 법학 전 분야를 표시합니다.' :
      idx?.cached ? '기기에 저장된 수집분'+through : st.msg || (extra.get(at)?.length ? '수집분과 이 기기에서 추가 조회한 논문 · 발행량 일부' : '');
    const act = !navigator.onLine || st.term >= kciFields.length ? '' : '<button type="button" class="law-eg kci-live"'+(waiting?' disabled':'')+'>'+(!filter?Number(at.slice(5))+'월 ':'')+(st.term||st.page>1?'KCI 더 찾기':'KCI 추가 조회')+'</button>';
    const lastKey = [...byMonth.keys()].at(-1);
    const noMatch = focused && lastKey && !byMonth.get(lastKey).length &&
      (loaded.get(lastKey)?.length || extra.get(lastKey)?.length);
    const note = noMatch && html && !failed ? ' · '+monthName(lastKey)+'에 표시할 관심 논문이 없습니다' : '';
    const empty = failed ? '목록을 불러오지 못했습니다' : noMatch ?
      monthName(lastKey)+(byMonth.size>1?'까지':'에')+' 표시할 관심 논문이 없습니다. 법학 전 분야에서도 확인할 수 있습니다.' :
      '이 기간에 표시할 수집 논문이 없습니다';
    const moreLabel = failed || (!idx && !more) ? '목록 다시 불러오기' : older ? monthName(older)+' 더 보기' : '더 보기';
    sec.hidden = false;
    sec.innerHTML = '<div class="list-h"><h2 class="sec-h">KCI 법학 논문</h2></div>'+
      '<div class="kci-filter"><select aria-label="발행월"><option value="">최근 발행순</option>'+options+'</select><select aria-label="학술지 범위">'+options2+'</select>'+act+'</div>'+
      '<p class="kci-foot" role="status">'+esc((status || (idx?'수집된 논문만 표시'+through:'수집 목록 연결 제한 · 월별 추가 조회 가능'))+note)+'</p>'+
      '<div class="list law-list kci-list">'+(html || '<p class="none">'+esc(empty)+'</p>')+
      (more||failed||!idx?'<button type="button" class="more kci-more">'+esc(moreLabel)+'</button>':'')+'</div>';
    const [month,field] = sec.querySelectorAll('select');
    const restart = () => { want = 20; span = 1; return draw(); };
    month.onchange = () => { filter = month.value; return restart(); };
    field.onchange = () => { preferred = field.value === 'fav'; return restart(); };
    focus?.attach(sec, () => { preferred = true; return restart(); });
    const mb = $('.kci-more',sec);
    if (mb) mb.onclick = () => {
      if (mb.disabled || gen !== generation || !alive()) return;
      mb.disabled = true;
      if (!idx && !more) { generation++; kciIdxP = null; kciNewP = null; return kciNewSec(sec,live); }
      if (!failed) { want = visible.length + 20; if (older) span++; }
      return draw();
    };
    const lookup = $('.kci-live',sec);
    if (lookup) lookup.onclick = async () => {
      if (waiting || !alive()) return;
      filter = at; waiting = true; want = Math.max(want,20); draw();
      const saved = new Map((extra.get(at)||[]).map(x=>[x.id,x]));
      const query = at.replace('-','');
      let problem = '';
      try {
        // Bound each tap, retain the cursor for a long result, and never
        // infer the field from a match on the single character 법.
        for (let n=0; n<3 && st.term<kciFields.length && alive() && current()===at; n++) {
          const params = {title:kciFields[st.term], dateFrom:query,dateTo:query,displayCount:'100',page:String(st.page),sortNm:'pubiYr',sortDir:'desc'};
          const r = pfind.kciParse(await api.kciSearch(params,{mark:false}));
          if (!alive()) return;
          if (r.total && (!r.rows.length || r.rows.every(x=>!x.id || !x.y || !x.m))) throw new Error('incomplete');
          for (const row of r.rows) {
            const x = kciLawRow(row,at);
            if (x && !saved.has(x.id)) { saved.set(x.id,x); }
          }
          if (!kciPageComplete(r,at,st)) throw Object.assign(Error('partial'),{code:'partial'});
          if (st.page * 100 >= r.total || st.page >= 1000) { st.term++; st.page=1; st.seen=null; }
          else {
            st.seen ||= new Set();
            for (const row of r.rows) st.seen.add(row.id);
            st.page++;
          }
        }
      } catch(e) { problem = e.code==='partial'?'일부 응답 누락 · 같은 페이지 다시 조회 가능':e.code==='busy'?'KCI 이용 한도 도달':e.code==='no_key'?'KCI 연결 설정 확인 필요':e.code==='kci_refused'?'KCI 요청 거절':'KCI 연결 또는 응답 오류'; }
      finally {
        waiting = false;
        extra.set(at,[...saved.values()]);
        if (saved.size) {
          const entries = [...extra].filter(([,list])=>list.length).slice(-12).map(([k,list])=>[k,list.slice(0,600).map(x=>({...x,ab:(x.ab||'').slice(0,320)}))]);
          store.put('kv','kci:extra:1',entries).catch(()=>{});
        }
        const ids = new Set((loaded.get(at)||[]).map(x=>x.id));
        const added = [...saved.keys()].filter(id=>!ids.has(id)).length;
        st.msg = [problem, !problem||added?'제목 검색으로 '+added+'편 추가':'', '일부 수집분'].filter(Boolean).join(' · ');
        state.set(at,st);
        if (alive()) draw();
      }
    };
  }
  // If another device just hid a paper, update this list after sync.
  const snapshot=JSON.stringify(KH.map);
  synced.then(()=>{ if (alive() && JSON.stringify(KH.map)!==snapshot) draw(); });
  let batch = [], batchTill = 0;
  sec.onclick = e => {
    const b = e.target.closest('[data-kci-x]');
    if (!b || !sec.contains(b)) return;
    const id = b.dataset.kciX;
    if (kciHidden(id)) return;
    kciSetHidden([id], true);
    if (Date.now() > batchTill) batch = [];
    batch.push(id); const ids = batch.slice(); batchTill = Date.now() + 5000;
    toast(ids.length > 1 ? ids.length+'편을 숨겼습니다' : '숨겼습니다',5000,{label:'되돌리기',fn:()=>{kciSetHidden(ids,false);batch=[];batchTill=0;if(alive())draw();}});
    draw();
  };
  await draw();
}

// one KCI paper: who wrote it and from where, the abstract (its whole text fetched from KCI on open), the citation ready to
// copy, and the ways to the full text — KCI's page (its PDF where 원문 공개), the journal's own list, 국회도서관
const kciPg = (x) => (x.fp ? `${x.fp}${x.lp ? '–' + x.lp : ''}면` : '');   // (in 면, as the copied citation writes it: kciCite)
function kciCite(x) {   // 저자, "제목", 『학술지』 제N권 제N호, 발행기관, 연도, 시작-끝면.
  const au = (x.a || []).join('·');
  const ji = [kciJn(x), kciIssue(x)].filter(Boolean).join(' ');
  const pg = x.fp ? `${x.fp}${x.lp ? '-' + x.lp : ''}면` : '';
  return `${au ? au + ', ' : ''}"${x.t}"${ji ? `, 『${kciJn(x)}』${kciIssue(x) ? ' ' + kciIssue(x) : ''}` : ''}${kciPub(x) ? ', ' + kciPub(x) : ''}${x.y ? ', ' + x.y : ''}${pg ? ', ' + pg : ''}.`;
}
// where a paper's original can be read: the pages that hold it (KCI's own download when it is 원문 공개, a public repository
// for the few journals that have one, the publisher's page by DOI) — and, apart, the catalogues where it can be looked for.
// (KCI serves its downloads only to a reader's own browser: the app opens the page; it never pretends to be a browser.)
// Public routes only. A society record may contain HWP or no attachment at all.
// Never infer a downloadable file from its journal or from a KCI "open" bit.
const societySites = {
  '헌법학연구':['한국헌법학회','k-cla'],
  '공법연구':['한국공법학회','','https://www.kpla.or.kr/article-search'],
  '공법학연구':['한국비교공법학회','kcpla'],
  '행정판례연구':['한국행정판례연구회','kpacsa'],
  '행정법연구':['행정법이론실무학회','kalpa'],
  '민주법학':['민주주의법학연구회','delsa'],
  '형사법연구':['한국형사법학회','kcla'],
  '형사정책연구':['한국형사법무정책연구원','','https://kicj.re.kr/board.es?bid=0003&mid=a10103010000'],
  '법학논고':['법학연구원','','https://www.knulaw.org/archive/list_issue'],
  '법제':['법제처','','https://www.moleg.go.kr/menu.es?mid=a10402020000'],
  '헌법재판연구':['헌법재판연구원','','https://ri.ccourt.go.kr/site/cri/ex/bbs/List.do?cbIdx=1508']
};
const journalPdfs = {'토지공법연구':'toji','법이론실무연구':'kltp','동아법학':'dongalaw'};
const paperArt = x => /^ART\d{9}$/.test(x.kci || x.id) ? (x.kci || x.id) : '';
const kciRecordUrl = id => 'https://www.kci.go.kr/kciportal/ci/sereArticleSearch/ciSereArtiView.kci?sereArticleSearchBean.artiId='+id;
let publicLinks = {}, linkRequest, linkTime = 0;
// Public publisher links are keyed by the paper's KCI ID. Never construct a
// file from KCI pagination alone. Even the first page can differ by one.
function officialRoute(j, record) {
  if (!Array.isArray(record) || record.length!==3) return;
  const [source,key,part]=record;
  if (![key,part].every(v=>typeof v==='string' && /^[1-9]\d{0,6}$/.test(v))) return;
  if (j==='법학논고' && source==='knu' && key.length<=3 && part.length<=4)
    return {type:'pdf',directFirst:true,label:'법학논고 PDF',url:`https://www.knulaw.org/download/download_pdf?pid=lj-${key}-0-${part}`};
  if (j==='법제' && source==='moleg' && key.length===6 && part==='1')
    return {type:'pdf',citationVariant:true,label:'법제처 PDF',url:`https://www.moleg.go.kr/boardDownload.es?bid=mpblegpst&list_key=${key}&seq=1`};
  if (j==='형사정책연구' && source==='kicj' && key.length===5 && part.length<=2) {
    const host=key==='18478'?'kicj.re.kr':'www.kicj.re.kr';
    return {type:'pdf',label:'형사정책연구 PDF',url:`https://${host}/boardDownload.es?bid=0003&list_no=${key}&seq=${part}`};
  }
  if (j==='헌법재판연구' && source==='cri' && key==='13' && part==='1')
    return {type:'issue',label:'제13권 제1호 전체 PDF',url:'https://ri.ccourt.go.kr/common/board/Download.do?bcIdx=4266764&cbIdx=1508&streFileNm=5e9517e1-1b40-4080-af3a-0c2b3b2c757c.pdf'};
}
function publisherRoute(x, data=publicLinks, now=Date.now()) {
  const j=String(kciJn(x)).replace(/\s/g,''), pub=String(kciPub(x)).replace(/\s/g,''), id=paperArt(x);
  const pdf=data.pdf?.[id], site=Object.hasOwn(societySites,j) && societySites[j];
  if (id && Array.isArray(pdf) && Object.hasOwn(journalPdfs,j) && pdf[0]===journalPdfs[j] &&
      Math.abs(now-Date.parse(pdf[1])) < 35*86400000)
    return {url:`https://journal.kci.go.kr/${pdf[0]}/archive/articlePdf?artiId=${id}`,type:'pdf',directFirst:true,label:'학술지 PDF'};
  if (!site || (pub && pub!==site[0])) return;
  const post=data.kpla?.[id];
  if (id && j==='공법연구' && typeof post==='string' && /^[1-9]\d{6,8}$/.test(post))
    return {type:'article',format:'pdf',label:'한국공법학회 · PDF 첨부',url:'https://www.kpla.or.kr/publication/?bmode=view&idx='+post};
  const direct=id && officialRoute(j,data.official?.[id]);
  if (direct) return direct;
  const [name,host,url]=site, d=data.jams?.[id];
  if (id && host && Array.isArray(d) && d[0]===host && /^INS\d{9}$/.test(d[1]) && /^SJ\d{10}$/.test(d[2]) &&
      /^SER\d{9}$/.test(d[3]) && /^\d{1,3}$/.test(d[4])) {
    return {url:`https://${host}.jams.or.kr/po/volisse/sjPubsArtiPopView.kci?soceId=${d[1]}&artiId=${d[2]}&sereId=${d[3]}&submCnt=${d[4]}`,
      type:'article',label:name+(d[5]==='pdf'?' · PDF':d[5]==='hwp'?' · HWP':' · 원문 확인'),format:d[5]};
  }
  return {type:'search',label:name+' 검색',url:url || `https://${host}.jams.or.kr/co/com/EgovMenu.kci?s_url=/po/search/poArtiSear.kci&s_MenuId=MENU-000000000051000`};
}
// Issue imports without orte-open-yn are unknown. Use only an exact match
// from the official catalogue, the KCI API, or this session's detail lookup.
const confirmedKci=new Set();
// A verified preview is more specific than a stale open flag. Only
// the same article's verified download can supersede it in the catalogue.
const accessDate=value=>/^\d{4}-\d\d-\d\d$/.test(value)?value:'';
function kciPreview(id) {
  const preview=accessDate(publicLinks.kciPreview?.[id]);
  return !!preview && preview>=accessDate(publicLinks.kci?.[id]);
}
function kciAvailable(x) {
  const id=paperArt(x);
  return !!id && !kciPreview(id) && (x.open===true || confirmedKci.has(id) || !!accessDate(publicLinks.kci?.[id]));
}
function kciRoute(id,open) {
  if (!id) return;
  const preview=!open && kciPreview(id);
  const text=open?'KCI 원문 내려받기':preview?'KCI 원문 미리보기':'';
  return {type:'kci',open,preview,label:open?'KCI 공개 원문 · 원문 내려받기':preview?text:'KCI에서 원문 제공 여부 확인',
    url:kciRecordUrl(id)+(text?'#:~:text='+encodeURIComponent(text):'')};
}
function quickRoute(x,route) {
  // A verified, individual edition with stable print pagination can be read
  // without a catalogue hop. Keep KCI preferred over alternate pagination,
  // less reliable attachments, a whole issue, HWP and searches.
  if (route?.type==='pdf' && route.directFirst) return route;
  if (kciAvailable(x)) return kciRoute(paperArt(x),true);
  if (route) return route.type==='search'?null:route;
  return kciRoute(paperArt(x),false);
}
function refreshShortcuts(id) {
  for (const slot of document.querySelectorAll('.pp-direct[data-article]')) {
    const d=slot.dataset;
    if (id && d.article!==id) continue;
    const x={id:d.article,j:d.journal,p:d.pub,open:d.opened==='1'};
    const route=publisherRoute(x),target=quickRoute(x,route);
    const html=target?sourceButton(target):route?.type==='search' && d.searchTitle?societySearch(route,d.searchTitle):'';
    // A refreshed catalogue can withdraw a previous file link. Do not leave
    // the stale link visible; equally, preserve focus on an unchanged link.
    if (slot.innerHTML!==html) {
      // DOM serialisation can normalise equivalent character references.
      // Compare parsed markup before replacing a focused fallback link.
      const t=slot.ownerDocument?.createElement('template');
      if (t) { t.innerHTML=html; if (t.innerHTML===slot.innerHTML) continue; }
      slot.innerHTML=html;
    }
  }
  // A late result can belong to a row outside the first five, including
  // one omitted from the DOM while the full-text filter is active.
  if (document.querySelector?.('.pp-home > .pp-favs')?._fullText) favHomePaint();
}
function paperLinks() {
  if (linkRequest && Date.now()-linkTime<3600000) return linkRequest;
  linkTime=Date.now();
  return linkRequest=fetch(new URL('./kci/sources.json',import.meta.url),{cache:'no-cache',credentials:'omit'})
    .then(r=>r.ok?r.json():null).then(d=>{
      if (!d || !d.jams || !d.pdf) throw Error('catalogue');
      publicLinks=d;
      refreshShortcuts();
    }).catch(()=>{linkTime=Date.now()-3540000;});
}
function sourceButton(route) {
  const label=route.type==='pdf'?'PDF':route.type==='issue'?'권호 PDF':route.format==='hwp'?'학회 HWP':route.format==='pdf'?'학회 PDF':route.type==='article'?'학회 상세':route.open?'KCI 원문':route.preview?'KCI 미리보기':'KCI 확인';
  const description=route.preview?'KCI 미리보기 · 논문 전문이 아님':route.type==='pdf' && route.directFirst?route.label+' · 직접 내려받기':
    route.type==='article' && (route.format==='pdf' || route.format==='hwp')?route.label+' · 첨부 페이지':route.label;
  return `<a href="${safeHref(route.url)}" target="_blank" rel="noopener noreferrer" title="${esc(description)}" aria-label="${esc(description)}">${label}</a>`;
}
function societySearch(route,title) {
  return `<a href="${safeHref(route.url)}" target="_blank" rel="noopener noreferrer" aria-label="제목 복사 · ${esc(route.label)}" title="제목 복사 · ${esc(route.label)}" data-find-title="${esc(title)}">학회 검색</a>`;
}
function paperShortcut(x,mine) {
  if (mine) return `<button class="pp-direct" type="button" data-open="${esc(mine.id)}" aria-label="내 책장 파일 열기">열기</button>`;
  const id=paperArt(x), j=kciJn(x), route=publisherRoute(x);
  if (!route && !id) {
    const doi=x.doi && papers.catalogueDoi(x.doi);
    return doi ? `<span class="pp-direct"><a href="${safeHref(doi)}" target="_blank" rel="noopener noreferrer" aria-label="DOI 페이지 열기 · 구독이 필요할 수 있음">DOI ↗</a></span>` : '';
  }
  const target=quickRoute(x,route);
  // Keep the title even while the direct route exists: it is the safe
  // fallback if a later public catalogue refresh withdraws that route.
  const title=x.t ? papers.mainTitle(x.t) : '';
  const find=!target && route?.type==='search' && title ? societySearch(route,title) : '';
  return `<span class="pp-direct" data-opened="${x.open===true?'1':''}" data-article="${id}" data-journal="${esc(j)}" data-pub="${esc(kciPub(x))}"${title?' data-search-title="'+esc(title)+'"':''}>${target?sourceButton(target):find}</span>`;
}
function societyButton(x) {
  const route=publisherRoute(x);
  if (!route) return '';
  const search=route.type==='search',primary=!search && quickRoute(x,route)===route;
  return `<a class="btn ${primary?'':'ghost '}small" href="${safeHref(route.url)}" target="_blank" rel="noopener noreferrer"${search?' data-title-copy':''}>${search?'제목 복사 · ':''}${esc(route.label)}</a>`;
}
function paperFileError(file,id,head) {
  const named=kci.artiIdOf((file.name || '').replace(/kci_fi/i,'KCI_FI'));
  if (id && named && named!==id) return '선택한 파일의 KCI 번호가 다릅니다. 논문을 확인해 주세요.';
  if (!/%PDF-\d\.\d/.test(head)) return 'PDF 파일을 선택해 주세요. 한글 파일은 PDF로 저장한 뒤 넣을 수 있습니다.';
  return '';
}
function paperActions(box,x,mine) {
  const at=$('.cs-get-at',box), source=$('.cs-society',box), kciAt=$('.cs-kci',box), status=$('.cs-probe',at);
  const id=paperArt(x), putBtn=$('.cs-put input',box);
  const selectBtn=$('.cs-select',box), issueBtn=$('.cs-select-issue',box), issueInput=$('.cs-put input[data-issue]',box);
  const live=()=>box.isConnected && at.isConnected;
  let ready=false;
  const available=route=>kciAvailable(x) || route?.type==='pdf' || route?.type==='issue' || route?.format==='pdf' || route?.format==='hwp';
  const showSource=()=>{
    const route=publisherRoute(x),open=kciAvailable(x);
    const entry=kciRoute(id,open),primary=open && quickRoute(x,route)?.type==='kci';
    // A publisher route may arrive after the KCI URL; update the button's
    // emphasis even when its destination stays the same.
    const key=entry && entry.url+'|'+primary;
    if (entry && kciAt.dataset.kciAvailability!==key) {
      kciAt.dataset.kciAvailability=key;
      kciAt.innerHTML=`<a class="btn ${primary?'':'ghost '}small" href="${safeHref(entry.url)}" target="_blank" rel="noopener noreferrer">${open?'KCI 공개 원문':entry.preview?'KCI 미리보기':'KCI 확인'}</a>`;
    }
    if ((open && !ready) || (available(route) && /^(자동으로|공개 PDF (조회 실패|확인 중))/.test(status.textContent||''))) status.textContent='';
    // Repeated detail callbacks must not replace an unchanged (possibly focused) link.
    const markup=societyButton(x);
    if (source.dataset.route!==markup) { source.dataset.route=markup;source.innerHTML=markup; }
    const hint=$('.cs-source-note',box);
    const first=/^[1-9]\d{0,3}$/.test(x.fp)?` 이 논문은 인쇄면 ${x.fp}쪽부터입니다.`:'';
    const notes=[];
    if (open && !mine && quickRoute(x,route)?.type==='kci') notes.push('KCI에서 ‘원문 내려받기’를 누른 뒤, 받은 PDF를 선택하세요.');
    if (route?.type==='pdf' && open && quickRoute(x,route)===route) notes.push('발행처 PDF가 열리지 않으면 KCI 원문을 이용하세요.');
    if (route?.citationVariant) notes.push('발행처 PDF의 인쇄면은 KCI 서지와 다를 수 있습니다. 인용 쪽수는 원문에서 확인하세요.');
    if (entry?.preview) notes.push('KCI 미리보기는 논문 전문이 아닙니다.');
    if (route?.type==='issue') notes.push(`발행처의 전체 PDF는 한 권 전체입니다.${first}`);
    else if (route?.type==='search' && !open) notes.push('발행처에서 제목으로 찾아보세요. 최신호는 늦게 올라올 수 있습니다.');
    else if (route?.format==='hwp') notes.push('학회 원문은 HWP입니다. PDF로 저장한 후 책장에 넣을 수 있습니다.');
    else if (route?.format==='pdf') notes.push('학회 상세 페이지에서 첨부 PDF를 내려받으세요.');
    hint.textContent=notes.join(' ');
    hint.hidden=!hint.textContent;
    const whole=route?.type==='issue';
    if (issueBtn) issueBtn.hidden=!whole;
    if (selectBtn) selectBtn.textContent=whole?'논문 PDF 책장에 넣기':'받은 PDF 책장에 넣기';
  };
  showSource();
  paperLinks().then(()=>{if(live()) showSource();});
  source.onclick=e=>{if(e.target.closest('[data-title-copy]')) copyText(papers.mainTitle(x.t),'학회 검색창에 붙여넣으세요');};
  const name=unbidi(((x.a?.[0]?x.a[0]+'_':'')+papers.mainTitle(x.t)).replace(/[\\/:*?"<>|]/g,' ')).slice(0,120)+'.pdf';
  let busy=false, generation=0, tried='';
  async function take(blob,save,wholeIssue=false) {
    const bytes=new Uint8Array(await blob.slice(0,1024).arrayBuffer());
    if (!live()) return;
    const problem=paperFileError(blob,wholeIssue?'':id,new TextDecoder('latin1').decode(bytes));
    if (problem) { toast(problem);return; }
    if (wholeIssue) {upload([blob]);closeSheet();return;}
    if (save) {
      const a=el('a');a.download=name;a.href=URL.createObjectURL(blob);
      document.body.appendChild(a);a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(a.href),60000);
    } else {
      const original=id && kci.artiIdOf((blob.name||'').replace(/kci_fi/i,'KCI_FI'))===id?'KCI_FI'+id.slice(3)+'.pdf':'';
      upload([new File([blob],name,{type:'application/pdf'})],original);closeSheet();
    }
  }
  putBtn.onchange=async()=>{
    const f=putBtn.files?.[0];putBtn.value='';
    if(!f || busy)return;
    busy=true;
    try {await take(f,false);} catch {toast('파일을 읽지 못했습니다. 다시 선택해 주세요.');}
    finally {busy=false;}
  };
  if (issueBtn && issueInput) {
    issueBtn.onclick=()=>{if(publisherRoute(x)?.type==='issue')issueInput.click();};
    issueInput.onchange=async()=>{
      const f=issueInput.files?.[0];issueInput.value='';
      if(!f || busy || publisherRoute(x)?.type!=='issue')return;
      busy=true;
      try {await take(f,false,true);} catch {toast('파일을 읽지 못했습니다. 다시 선택해 주세요.');}
      finally {busy=false;}
    };
  }
  const updateKci=r=>{
    if (!live() || r?.open!==true || !id || kciPreview(id) || (r.id && r.id!==id)) return;
    x.open=true;
    if (!confirmedKci.has(id)) {
      confirmedKci.add(id);
      refreshShortcuts(id);
    }
    showSource();
  };
  if (mine) {
    const b=el('button','btn small','책장에서 열기');b.type='button';
    b.onclick=()=>{closeSheet();openFile(mine.id);};at.replaceChildren(b);
    return updateKci;
  }
  function probe() {
    if (!live() || busy || ready) return;
    // Only send the identifier to the existing lookup, never URL parameters.
    const href=papers.catalogueDoi?.(x.doi);
    const raw=href ? decodeURIComponent(href.slice('https://doi.org/'.length)) : '';
    const doi=/[?#]/.test(raw) ? '' : raw, key=doi||'title';
    if (tried===key) return;
    tried=key;
    const ticket=++generation;
    const want={doi,title:papers.mainTitle(x.t),authors:x.a || [],art:id,journal:kciJn(x),year:x.y || ''};
    status.textContent=available(publisherRoute(x))?'':'공개 PDF 확인 중…';
    api.paperPdf({...want,probe:true}).then(r=>{
      if (!live() || ticket!==generation) return;
      if (!r) { status.textContent=available(publisherRoute(x))?'':'자동으로 받을 수 있는 PDF를 찾지 못했습니다.';return; }
      ready=true;
      at.innerHTML=`<div class="cs-open"><button type="button" class="btn small" data-pdf="save">PDF 받기</button><button type="button" class="btn ghost small" data-pdf="shelf">PDF 책장에 넣기</button></div>`;
      if (r.host) {status.textContent=r.host.replace(/^www\./,'');at.append(status);}
      at.onclick=async e=>{
        const b=e.target.closest('[data-pdf]');if(!b || busy)return;
        busy=true;const before=b.textContent;b.textContent='받는 중…';b.disabled=true;
        try {
          const result=r.blob?r:await api.paperPdf(want);
          if (result?.blob) await take(result.blob,b.dataset.pdf==='save');
          else if (live()) toast('지금은 PDF를 받지 못했습니다. 다른 원문 경로를 이용해 주세요.');
        } catch {if(live())toast('원문을 받지 못했습니다. 다시 시도해 주세요.');}
        finally {busy=false;b.disabled=false;b.textContent=before;}
      };
    },()=>{
      if (!live() || ticket!==generation) return;
      if (available(publisherRoute(x))) {status.textContent='';return;}
      status.textContent='공개 PDF 조회 실패 · ';
      const retry=el('button','link','다시 확인');retry.type='button';
      retry.onclick=()=>{tried='';probe();};status.append(retry);
    });
  }
  probe();
  return r=>{
    if (!r || !live() || (r.id && r.id!==id)) return;
    updateKci(r);
    if (r.doi && !papers.catalogueDoi?.(x.doi)) { x.doi=r.doi;probe(); }
  };
}


function paperSources(x) {
  const t = (x.t || '').trim(), j = kciJn(x);
  const kciUrl = `https://www.kci.go.kr/kciportal/ci/sereArticleSearch/ciSereArtiView.kci?sereArticleSearchBean.artiId=${encodeURIComponent(x.id)}`;
  const q = encodeURIComponent(t), out = [];
  // (a KCI-free paper's download is the button above)
  // (a publisher's list of all its issues is not a way to the paper: only pages that lead to this one are offered)
  if (/서울대|서울대학교/.test(j) && /법학/.test(j)) out.push({ label: 'S-Space', note: '서울대 공개 · 제목으로', url: `https://s-space.snu.ac.kr/simple-search?query=${q}` });
  const doi = papers.catalogueDoi?.(x.doi);
  if (doi) out.push({ label: 'DOI 페이지', note: '구독일 수 있음', url: doi });
  if (!paperArt(x) && /^ART\d+$/.test(x.id || '')) out.push({ label: 'KCI 논문 정보', url: kciUrl });
  if (/^https:\/\/[^\s"'<>]+$/.test(x.nanet || '')) out.push({ label: '국회전자도서관', url: x.nanet });   // (국회도서관 knows it too: its record)
  for (const [label, url] of x.links || []) if (/^https:\/\//.test(url)) out.push({ label, url });   // (a paper known from ScienceON: its own pages)
  return out;
}
// the catalogues that may hold it, searched by its title (each says it is a search)
const paperSearches = (x) => {
  const q = encodeURIComponent((x.t || '').trim());
  const scholar = papers.elsewhere({title:x.t}).find(([,u])=>u.startsWith('https://scholar.google.com/'));
  return [scholar, ['국회도서관', `https://dl.nanet.go.kr/search/searchInnerList.do?queryText=${q}`], ['RISS', `https://www.riss.kr/search/Search.do?isDetailSearch=N&searchGubun=true&viewYn=OP&colName=re_a_kor&query=${q}`]].filter(Boolean);
};
// a paper's keywords: those in Korean first, then — on a quieter line of their own, in the order the source gave them — those
// in other languages (Wahlgerechtigkeit, Überhitzung des Wahlkampfs …), so a word and its pair are not shuffled together
function kwHtml(list) {
  const kws = [...new Set((list || []).map((k) => String(k || '').trim()).filter(Boolean))].slice(0, 24);
  if (!kws.length) return '';
  const ko = kws.filter((k) => /[가-힣]/.test(k)), other = kws.filter((k) => !/[가-힣]/.test(k));
  const chips = (xs) => xs.map((k) => `<button type="button" data-kw="${esc(k)}">${esc(k)}</button>`).join('');
  return `<div class="cs-sec"><h4>주제어</h4>${ko.length ? `<div class="law-ex pp-kw">${chips(ko.slice(0, 18))}</div>` : ''}${other.length ? `<div class="law-ex pp-kw pp-kw-x" lang="${/[äöüßÄÖÜ]/.test(other.join('')) ? 'de' : 'en'}">${chips(other.slice(0, 12))}</div>` : ''}</div>`;
}
// Only explicit case numbers in public bibliographic records. Never make a request
// on detection. Match an equal-length digit copy so a link keeps the printed spelling.
function paperCaseText(value) {
  const raw=unbidi(value), t=raw.replace(/[０-９]/g,c=>String.fromCharCode(c.charCodeAt(0)-0xfee0));
  if (!/\d{2}/.test(t)) return esc(raw);
  const courtText=t.replace(/(\d)일(?=(?:19|20)\d{2}[가-힣]{1,3}\d)/g,'$1 ');
  const refs=[...cases.scanCases(t).map(r=>({...r,kind:'case',target:r.no})),
    ...laws.scanCourtCases(courtText).map(r=>({...r,kind:'court',target:r.ref}))].sort((a,b)=>a.i-b.i);
  let out='',end=0;
  for (const r of refs) {
    const i=r.i, stop=i+r.len, digits=t.slice(i,stop).replace(/\s/g,'');
    // An unqualified continuation number might be a page or year. Never
    // turn a substring of a longer number into a different case.
    if (i<end || /\d/.test(t[i-1]||'') || /\d/.test(t[stop]||'') ||
        !/^\d{2,4}[가-힣]{1,3}\d+$/.test(digits) || /[가-힣]0/.test(digits)) continue;
    if (r.kind==='court') {
      const year=Number(/^\d+/.exec(digits)[0]);
      if (year>new Date().getFullYear() && !(year>=4281 && year<=4294)) continue;
    }
    const label=(r.kind==='case'?'헌법재판소 결정 ':'법원 판례 ')+r.target+' 보기';
    out+=esc(raw.slice(end,i))+'<span class="case-ln" role="button" tabindex="0" data-paper-ref="'+esc(r.target)+'" data-judicial="'+r.kind+'" aria-label="'+esc(label)+'">'+esc(raw.slice(i,stop))+'</span>';
    end=stop;
  }
  return out+esc(raw.slice(end));
}
// Keep a short memory-only return path. No article title, abstract or callbacks
// in the address or history. A normal back swipe and the arrow use the same place.
const paperOrigins=new Map();
function wirePaperCases(box, restore) {
  box.addEventListener('click',e=>{
    const t=e.target.closest('[data-paper-ref]');
    if (!t || !box.isConnected) return;
    e.stopPropagation();
    const key=rid(14), from={kind:'paper',key,scroll:box.scrollTop}, st=history.state;
    paperOrigins.set(key,restore);
    if (paperOrigins.size>8) paperOrigins.delete(paperOrigins.keys().next().value);
    if (!S.readerId && st?.nav && st.sheet) history.replaceState({...st,rec:from},'');
    if (t.dataset.judicial==='case') caseSheet(t.dataset.paperRef,[from]);
    else courtSheet(t.dataset.paperRef,[from]);
  });
}
function returnFromCitation(trail, fallback) {
  const last=trail[trail.length-1];
  if (last && typeof last==='object' && last.kind) {
    if (!reopenSheet({...last,trail:trail.slice(0,-1)})) closeSheet();
  } else fallback();
}
const kciRequests = new Map();
async function supplementKci(x,hasFullText=x.open) {
  if (x.o) {
    const via = await kci.oaiRecord(x.o).catch(()=>null);
    if (via?.ab) return via;
  }
  if (!/^ART\d{6,12}$/.test(x.id) || (hasFullText && x.ab && x.ab.length>320 && !x.ab.endsWith('…'))) return null;
  if (kciRequests.has(x.id)) return kciRequests.get(x.id);
  const key='kci:detail:'+x.id;
  const task=(async()=>{
    const cached=await store.get('kv',key).catch(()=>null);
    if (cached?.row?.id===x.id && Date.now()-cached.at < 7*86400000) return cached.row;
    const d=pfind.kciParse(await api.kciSearch({id:x.id},{mark:false}));
    const row=d.rows.find(r=>r.id===x.id);
    if (!row) return null;
    const out={id:row.id,ab:row.ab,affs:row.affs,kw:row.kw,doi:row.doi,open:row.open===true,cites:row.c};
    store.put('kv',key,{at:Date.now(),row:out}).catch(()=>{});
    return out;
  })();
  kciRequests.set(x.id,task);
  try { return await task; } finally { kciRequests.delete(x.id); }
}
function kciSheet(x, back) {
  const j = kciJn(x), pub = kciPub(x), fx = favXk(x), fk = favKey(fx);
  const mine=matchingFile(shelfTitles(),x);
  const sources = paperSources(x), sourceLink = (s) => `<a class="cs-link" href="${safeHref(s.url)}" target="_blank" rel="noopener">${esc(s.label)}${s.note ? ` <em>${esc(s.note)}</em>` : ''}</a>`;
  // Pick once, before painting. A late catalogue update must not move a link under a finger.
  const searches = paperSearches(x);
  const full = sources.find(s=>s.label==='ScienceON 원문');
  const scholar = searches.find(([,url])=>url.startsWith('https://scholar.google.com/'));
  const shortcut = full || (paperArt(x) && !mine && !kciAvailable(x) && scholar ? {label:scholar[0],url:scholar[1]} : null);
  const access = shortcut ? `<a class="btn ghost small" href="${safeHref(shortcut.url)}" target="_blank" rel="noopener noreferrer">${esc(shortcut.label)}</a>` : '';
  // (each author with where they are, as KCI gave it; only when KCI gave none so tied does the list of affiliations stand apart)
  const affOf = x.affOf || {}, tied = (x.a || []).some((a) => affOf[a]);
  const box = sheet(`<div class="cs-head">${back ? `<button class="ib cs-back" aria-label="뒤로">${I.back}</button>` : ''}<h2>${paperCaseText(x.t)}</h2></div><div class="cs-body">
    ${(x.a || []).length ? `<div class="pp-by">${x.a.map((a) => `<button type="button" class="pp-au" data-pq="${esc(a)}" title="${esc(a)}의 글 찾기">${esc(a)}${affOf[a] ? ` <small class="pp-aff">${esc(affOf[a])}</small>` : ''}</button>`).join('')}</div>` : ''}
    <p class="pp-meta">${j ? `<button type="button" class="pp-jn cs-jn" data-jn="${esc(j)}" data-jp="${esc(pub)}">${esc(j)}</button>` : ''}${esc([kciIssue(x), pub, kciWhen(x), kciPg(x), x.c ? `피인용 ${x.c}` : ''].filter(Boolean).join(' · '))}</p>
    <div class="cs-access">
      <div class="cs-open"><span class="cs-kci"></span><span class="cs-society"></span>${access}
      <button type="button" class="btn ghost small cs-select">받은 PDF 책장에 넣기</button><button type="button" class="btn ghost small cs-select-issue" hidden>권호 전체 넣기</button><span class="cs-put"><input type="file" accept="application/pdf,.pdf" hidden><input type="file" data-issue accept="application/pdf,.pdf" hidden></span></div>
      <p class="cs-probe cs-source-note" hidden></p>
      <div class="cs-get-at"><p class="cs-probe" role="status"></p></div></div>
    ${x.ab ? `<div class="cs-sec cs-abs"><h4>초록</h4><p class="cs-ab">${paperCaseText(x.ab)}</p></div>` : '<div class="cs-sec cs-abs" hidden><h4>초록</h4><p class="cs-ab"></p></div>'}
    <div class="cs-aff"${!tied && x.affs && x.affs.length ? '' : ' hidden'}>${esc((x.affs || []).join(' · '))}</div>
    ${kwHtml(x.kw)}
    <div class="cs-sec cs-src"><h4>다른 원문 경로</h4><div class="cs-links">${sources.filter(s=>s!==full).map(sourceLink).join('')}</div><p class="cs-search">찾아보기 ${searches.filter(([,u])=>u!==shortcut?.url).map(([t, u]) => `<a href="${safeHref(u)}" target="_blank" rel="noopener">${esc(t)}</a>`).join(' · ')}</p></div>
  </div><div class="row-btns"><button type="button" class="btn ghost cs-copy">인용 복사</button><button type="button" class="btn ghost ev-add">근거 담기</button>${fk ? favBtn(favOf(fx) || fk, !!favOf(fx), ' btn ghost pp-favb', '<span>즐겨찾기</span>') : ''}</div>`);
  box.classList.add('case-sheet', 'paper-sheet');
  wirePaperCases(box,()=>kciSheet(x,back));
  $('.cs-copy', box).onclick = () => copyText(kciCite(x));
  $('.ev-add',box).onclick=()=>showEvidence({kind:'논문',title:x.t || x.title,cite:kciCite(x),url:paperArt(x)?kciRecordUrl(paperArt(x)):''});
  const fb = $('.pp-favb', box); if (fb) fb.onclick = () => favPress(fb, fx);
  $('.cs-select',box).onclick=()=>$('.cs-put input',box).click();
  const updateSource=paperActions(box,x,mine);
  box.addEventListener('click', (e) => {
    if (back && e.target.closest('.cs-back')) { back(); return; }
    const au = e.target.closest('.pp-au[data-pq]'); if (au) { closeSheet(); paperGo(au.dataset.pq); return; }
    const k = e.target.closest('[data-kw]'); if (k) { closeSheet(); paperGo(k.dataset.kw); return; }
    const jn = e.target.closest('.cs-jn'); if (jn) { closeSheet(); openJournal(jn.dataset.jn, jn.dataset.jp); }
  });
  // the whole record from KCI: the full abstract and the authors' affiliations replace the stored start
  supplementKci(x,kciAvailable(x)).then((r) => {
    if (!r || !box.isConnected || (r.id && r.id !== x.id)) return;
    if (r.ab && r.ab.length > (x.ab || '').length) { const a = $('.cs-abs', box), p = $('.cs-ab', box); a.hidden = false; p.innerHTML = paperCaseText(r.ab); x.ab = r.ab; }
    if (r.affs && r.affs.length && !tied) { const af = $('.cs-aff', box); af.hidden = false; af.textContent = r.affs.join(' · '); }
    if (r.kw?.length && !x.kw?.length) {
      x.kw = r.kw;
      $('.cs-aff',box).insertAdjacentHTML('afterend',kwHtml(r.kw));
    }
    if (r.cites != null) x.c = r.cites;
    // A detail lookup can supply a DOI after the initial links are drawn.
    // Let the PDF probe see it first, then append without replacing focused links.
    const href = !papers.catalogueDoi?.(x.doi) && papers.catalogueDoi?.(r.doi);
    const doi = href ? decodeURIComponent(href.slice('https://doi.org/'.length)) : '';
    updateSource?.({...r, doi: /[?#]/.test(doi) ? '' : doi});
    if (doi) {
      x.doi = /[?#]/.test(doi) ? href : doi;
      const link = {label:'DOI 페이지', note:'구독일 수 있음', url:href};
      if (link && !sources.some(s => s.url === link.url)) $('.cs-src .cs-links',box).insertAdjacentHTML('beforeend',sourceLink(link));
    }
  }).catch(() => {});
}
function paperGo(q) {   // to 논문 찾기, asking q
  noteScroll(); S.pjv=''; S.pj=''; S.pk='ARTICLE';
  S.view = { kind: 'papers', folder: null }; S.q = ''; S.pq = q;
  const fi = $('.find input'); if (fi) fi.value = '';
  render(); closeRail();
  const c = $('.content'); if (c) c.scrollTop = 0; window.scrollTo(0, 0);
  nav();
}
// the same words asked of the other places a paper is found, each in a new tab (구글 학술검색 reads the papers' text too)
function elsewhereRow(q) {
  const u = encodeURIComponent(q);
  const go = [['구글 학술검색', `https://scholar.google.com/scholar?hl=ko&q=${u}`], ['RISS', `https://www.riss.kr/search/Search.do?isDetailSearch=N&searchGubun=true&viewYn=OP&query=${u}`],
    ['KCI', `https://www.kci.go.kr/kciportal/po/search/poTotalSearList.kci?sereArticleSearchBean.keyword=${u}`], ['DBpia', `https://www.dbpia.co.kr/search/topSearch?searchOption=all&query=${u}`]];
  return `<div class="pp-else"><span>다른 곳에서</span>${go.map(([t, href]) => `<a href="${href}" target="_blank" rel="noopener">${t}</a>`).join('')}</div>`;
}
function savedKciId(f) {
  return kci.artiIdOf(f.orig) || kci.artiIdOf(f.name);
}
function matchingFile(shelf,x) {
  const id=paperArt(x);
  if (id && shelf.articles?.has(id)) return shelf.articles.get(id) || undefined;
  const k=papers.norm(papers.mainTitle(x.t));
  const f=k && !shelf.duplicates?.has(k) && shelf.get(k);
  if (!f || (id && savedKciId(f) && savedKciId(f)!==id)) return;
  const name=stem(f.name);
  const cut=hasAuthor(f.name)?name.indexOf('_'):-1;
  if (cut>0 && x.a?.length && !x.a.some(a=>papers.norm(name.slice(0,cut))===papers.norm(a))) return;
  const title=name.slice(cut+1);
  // A main-title hit alone cannot distinguish separate parts of a series.
  const saved=papers.norm(title);
  if (saved!==k) {
    const wanted=papers.norm(x.t);
    if (wanted!==k && saved!==wanted) return;
  }
  return f;
}
function shelfTitles() {   // the papers on this shelf by title (without the subtitle), to mark what is here already
  const m = new Map();
  m.duplicates=new Set();
  m.articles=new Map();
  for (const f of liveFiles()) {
    const art=savedKciId(f);
    if (art) m.articles.set(art,m.articles.has(art)?null:f);
    const nm=stem(f.name), cut=hasAuthor(f.name)?nm.indexOf('_'):-1;
    const k=papers.norm(papers.mainTitle(cut>0?nm.slice(cut+1):nm));
    if(m.has(k))m.duplicates.add(k);
    m.set(k,f);
  }
  return m;
}
function paperRow(x, shelf) {
  const mine = matchingFile(shelf, {t:x.title, a:x.authors});
  const who = x.authors.length > 3 ? x.authors.slice(0, 3).join('·') + ' 외' : x.authors.join('·');
  const meta = [who, x.kind === 'ARTICLE' ? x.journal : '', x.publisher, x.year, (S.pk ?? 'ARTICLE') === '' ? x.kindName : ''].filter(Boolean);
  return `<button type="button" class="lrow pp-row" data-paper="${esc(x.id + ':' + x.kind)}"><b>${esc(x.title)}${mine ? ' <em class="pp-mine">내 책장</em>' : ''}</b>${x.reading ? `<span class="pp-read">${esc(x.reading)}</span>` : ''}<span>${meta.map(esc).join(' · ')}</span></button>`;
}
function paperSheet(row, back, fx = favXn(row)) {
  // (즐겨찾기 by the title: the body is drawn again as the details come, the head is not)
  const fk = favOf(fx) || favKey(fx);
  const box = sheet(`<div class="cs-head">${back ? `<button class="ib cs-back" aria-label="뒤로">${I.back}</button>` : ''}<h2></h2>${fk ? favBtn(fk, !!favOf(fx), ' cs-fav') : ''}</div><div class="cs-body"></div>`);
  box.classList.add('case-sheet', 'paper-sheet');
  const h = $('h2', box), body = $('.cs-body', box);
  let shown = row, so = null;
  const draw = (p, wait) => {
    if (!box.isConnected) return;
    shown = p;
    const mine = matchingFile(shelfTitles(), {t:p.title, a:p.authors});
    // (권 or 집 as the journal numbers itself — 『공법연구』 제50집 — and pages in 면, as the citation below writes them: papers.js)
    const vol = so ? (typeof papers.sheetIssue === 'function' ? papers.sheetIssue(p, so) : [so.volume ? `제${so.volume}권` : '', so.issue ? `제${so.issue}호` : ''].filter(Boolean).join(' ')) : '';
    const pagesT = typeof papers.sheetPages === 'function' ? papers.sheetPages(so) : so && so.pages ? so.pages + '쪽' : '';
    const where = p.kind === 'THESIS' ? [p.school || p.publisher, p.degree ? p.degree + '학위논문' : '학위논문', p.major].filter(Boolean).join(' ') : [p.kind === 'ARTICLE' ? [p.journal, vol].filter(Boolean).join(' ') : '', p.publisher].filter(Boolean).join(' · ');
    const abs = p.abstract || (so && so.abstract) || '';
    const links = papers.elsewhere({ ...p, doi: p.doi || (so && so.doi) || '' });
    if (so && so.page) links.push(['ScienceON', so.page]);
    const co = p.kind ? (typeof papers.citeOf === 'function' ? papers.citeOf(p, so) : { text: papers.cite(p, so), partial: false }) : null, cite = co ? co.text : '';
    // (the title as the lists and the citation write it: ' :부제' as ' - 부제 -')
    h.innerHTML = paperCaseText(typeof papers.tidyTitle === 'function' ? papers.tidyTitle(p.title) : p.title);
    body.innerHTML = `${p.reading ? `<p class="pp-read">${esc(p.reading)}</p>` : ''}
      ${p.authors.length ? `<div class="pp-by">${p.authors.map((a, i) => `<button type="button" class="pp-au" data-author="${esc(a)}" data-aid="${esc((p.ids || {})[a] || '')}" data-aff="${esc(((p.affOf || {})[a]) || (p.authors.length === 1 && p.affs && p.affs[0]) || '')}" title="${esc(a)} 연구자 정보">${esc(a)}</button>`).join('')}</div>` : ''}
      <p class="pp-meta">${esc([where, p.when || p.year, pagesT].filter(Boolean).join(' · '))}</p>
      ${p.advisor ? `<p class="pp-meta">지도교수 ${esc(p.advisor)}</p>` : ''}
      ${mine ? `<p class="pp-here">내 책장에 있습니다 <button type="button" class="btn ghost small" data-open-file="${mine.id}">열기</button></p>` : ''}
      ${abs ? `<div class="cs-sec"><h4>초록</h4><p>${paperCaseText(abs)}</p></div>` : ''}
      ${p.toc ? `<details class="cs-fold"><summary>목차</summary><p>${esc(p.toc)}</p></details>` : ''}
      ${kwHtml(p.keywords)}
      ${cite ? `<div class="cs-sec pp-cite"><h4>인용</h4><p>${esc(cite)}</p>${co.partial && !wait ? '<p class="law-note pp-partial">권호 미상 · 원문에서 권·호를 확인한 뒤 쓰세요</p>' : ''}<button type="button" class="btn ghost small" data-cite>인용 복사</button><button type="button" class="btn ghost small" data-ev-paper>근거 담기</button></div>` : ''}
      ${wait ? '<p class="cs-wait">자세한 정보를 불러오는 중…</p>' : ''}
      <div class="cs-out pp-out">${societyButton({journal:p.journal,publisher:p.publisher})}${links.map(([t, u]) => `<a class="btn ghost small" href="${esc(u)}" target="_blank" rel="noopener">${esc(t)}</a>`).join('')}</div>
      ${p.uci || p.isbn ? `<p class="pp-id">${esc([p.uci ? 'UCI ' + p.uci : '', p.isbn ? 'ISBN ' + p.isbn : ''].filter(Boolean).join(' · '))}</p>` : ''}`;
  };
  draw(row, true);
  papers.detail(row).then((d) => d || row, () => row).then((d) => {
    draw(d, d.kind === 'ARTICLE');
    if (d.kind !== 'ARTICLE') return;
    // Keep the original link in place when the remaining metadata arrives.
    const showFull = url => {
      if (!url || !box.isConnected || $('.pp-science-full',box)) return;
      body.insertAdjacentHTML('beforebegin', `<div class="cs-open pp-science-full"><a class="btn small" href="${safeHref(url)}" target="_blank" rel="noopener noreferrer">ScienceON 원문</a></div>`);
    };
    papers.extra(d,showFull).then((x) => { so = x; showFull(x?.full); draw(d, false); }, () => draw(d, false));   // 권호·쪽·DOI (ScienceON, Crossref), 초록·원문 (ScienceON)
  });
  wirePaperCases(box,()=>paperSheet(shown,back,fx));
  box.addEventListener('click',e=>{if(e.target.closest('[data-title-copy]'))copyText(papers.mainTitle(row.title),'학회 검색창에 붙여넣으세요');});
  const again = () => paperSheet(row, back, fx);
  box.addEventListener('click', (e) => {
    if (e.target.closest('.cs-back')) { back(); return; }
    const fb = e.target.closest('.cs-fav'); if (fb) { favPress(fb, fx); return; }
    // (the author's namesakes ordered by this paper: where its author is, and its journal — papers.researcher's ctx)
    const a = e.target.closest('[data-author]'); if (a) { researcherSheet(a.dataset.author, a.dataset.aid, again, { aff: a.dataset.aff || '', journals: shown.journal ? [shown.journal] : [] }); return; }
    const k = e.target.closest('[data-kw]'); if (k) { closeSheet(); paperGo(k.dataset.kw); return; }
    if (e.target.closest('[data-cite]')) { copyText(papers.cite(shown, so)); return; }
    if (e.target.closest('[data-ev-paper]')) {
      const doi=papers.elsewhere(shown).find(([,url])=>url?.startsWith('https://doi.org/'));
      return showEvidence({kind:'논문',title:shown.title,cite:papers.cite(shown,so),url:doi?.[1] || so?.page});
    }
    const o = e.target.closest('[data-open-file]'); if (o) { closeSheet(); openFile(o.dataset.openFile); }
  });
}
// a researcher: where they are, how much they wrote each year, what they wrote (newest first), the researchers working on the
// same things, their journals and their subjects — each a tap from the next
function researcherSheet(name, id, back, ctx = {}) {
  const box = sheet(`<div class="cs-head">${back ? `<button class="ib cs-back" aria-label="뒤로">${I.back}</button>` : ''}<h2>${esc(name)}</h2></div><div class="cs-body"><p class="cs-wait">연구자 정보를 불러오는 중…</p></div>`);
  box.classList.add('case-sheet', 'person-sheet');
  const body = $('.cs-body', box);
  const again = () => researcherSheet(name, id, back, ctx);
  let page = 1, rid = id || '';
  // the works grouped and merged (pfind.researcherWorks: 국회도서관's list with the KCI index's and the shelf's own papers by
  // that name, each once — 학술논문 · 학위논문 · 토론회·기타), each group's rows keyed, so 더 보기 adds under them and moves none
  const recs = new Map(), groups = new Map();
  const shelfBy = () => liveFiles().filter((f) => hasAuthor(f.name) && stem(f.name).split('_')[0].split(/[\s·ㆍ,]+/).includes(name)).map((f) => {
    const i = infoOf(f) || {}, d = String(i.date || ''), ym = /(\d{4})\D*(\d{1,2})?/.exec(d) || [];
    return { title: stem(f.name).split('_').slice(1).join('_') || stem(f.name), journal: i.journal || '', publisher: i.society || '', year: ym[1] || '', month: ym[2] || '', issue: i.issue || '', id: f.id };
  });
  const recRow = (r) => {
    const iss = kciIssue({ journal: r.journal, v: r.v, i: r.i }), when = kciWhen({ v: r.v, i: r.i, y: r.y, m: r.m });
    const meta = [r.journal ? r.journal + (iss ? ' ' + iss : '') : r.publisher || '', when].filter(Boolean).join(' · ');
    return `<button type="button" class="lrow pp-row" data-rw="${esc(r._k)}"><b>${esc(r.t)}${r.shelfId || (r.srcs && r.srcs.has && r.srcs.has('shelf')) ? ' <em class="pp-mine">내 책장</em>' : ''}</b><span>${esc(meta)}</span></button>`;
  };
  // Only this open profile shares catalogue evidence between its pages.
  const evidence = new Map();
  let loadingWorks = false, nextRow = 0;
  const workKey = x => JSON.stringify([x.t, x.y || '', x.journal || '']);
  const worksGrouped = async () => {
    if (loadingWorks) return;
    const list = $('.pp-works', body); if (!list) return;
    loadingWorks = true;
    const more = list.parentElement.querySelector('.pp-wmore');
    if (more) { more.disabled = true; more.textContent = '불러오는 중…'; }
    let r = null, why = null;
    try { r = await pfind.researcherWorks(name, rid, { page, evidence, shelf: page === 1 ? shelfBy() : [] }); } catch (e) { r = null; why = e; }
    loadingWorks = false;
    if (!box.isConnected) return;
    if (!r) {
      if (more) { more.disabled = false; more.textContent = '다시 시도'; }
      else list.innerHTML = '<p class="none">' + (why?.code === 'busy' ? '국회도서관의 하루 이용량이 다 찼습니다 · 자정이 지나면 다시 볼 수 있습니다' : '지금은 국회도서관에 닿지 않습니다') + '</p>';
      return;
    }
    if (more) more.remove();
    const changed = new Set();
    if (page > 1 && r.isNamesake) for (const [key, gr] of groups) {
      const keep = gr.rows.filter(x => {
        if (!r.isNamesake(x)) return true;
        recs.delete(x._k);
        return false;
      });
      if (keep.length === gr.rows.length) continue;
      if (!keep.length) { gr.sec.remove(); groups.delete(key); continue; }
      gr.rows = keep; gr.seen = new Set(keep.map(workKey)); changed.add(gr);
    }
    if (!groups.size) list.innerHTML = '';
    for (const g of r.groups) {
      let gr = groups.get(g.key);
      if (!gr) {
        const sec = el('div', 'pp-wg', `<div class="pp-div">${esc(g.label)} <span class="pp-wn"></span></div><div class="pp-wl"></div>`);
        list.appendChild(sec); gr = { sec, rows: [], seen: new Set() }; groups.set(g.key, gr);
      }
      for (const x of g.rows) {
        const k = workKey(x);
        if (gr.seen.has(k)) continue;
        gr.seen.add(k); x._k = g.key + ':' + nextRow++; recs.set(x._k, x); gr.rows.push(x);
      }
      changed.add(gr);
    }
    for (const gr of changed) {
      patchList($('.pp-wl', gr.sec), gr.rows, (x) => x._k, recRow);
      setText($('.pp-wn', gr.sec), `${gr.rows.length}편`);
    }
    // (the groups kept in their order: 학술논문, 학위논문, 토론회·기타)
    for (const key of ['article', 'thesis', 'other']) { const gr = groups.get(key); if (gr) list.appendChild(gr.sec); }
    if (!groups.size) list.innerHTML = '<p class="none">찾지 못했습니다</p>';
    if (r.more) list.insertAdjacentHTML('afterend', '<button type="button" class="more pp-wmore">더 보기</button>');
    page++;
  };
  const works = typeof pfind.researcherWorks === 'function' ? worksGrouped : async () => {
    const list = $('.pp-works', body); if (!list) return;
    const more = list.querySelector('.more'); if (more) more.textContent = '불러오는 중…';
    let r = null, why = null;
    try { r = await papers.search(name, { kind: '', page, sort: 'new', by: 'author' }); } catch (e) { r = null; why = e; }
    if (!box.isConnected) return;
    if (more) more.remove();
    if (!r) { if (page === 1) list.innerHTML = `<p class="none">${why && why.code === 'busy' ? '국회도서관의 하루 이용량이 다 찼습니다 · 자정이 지나면 다시 볼 수 있습니다' : '지금은 국회도서관에 닿지 않습니다'}</p>`; return; }
    const mine = r.rows.filter((x) => x.authors.includes(name) && (!rid || !x.ids[name] || x.ids[name] === rid));   // the same person, not a namesake
    const shelf = shelfTitles();
    if (page === 1) list.innerHTML = '';
    list.insertAdjacentHTML('beforeend', mine.map((x) => { ppRows.set(x.id + ':' + x.kind, x); return paperRow(x, shelf); }).join('') || (page === 1 ? '<p class="none">찾지 못했습니다</p>' : ''));
    if (page * 20 < r.total && r.rows.length) list.insertAdjacentHTML('beforeend', '<button type="button" class="more">더 보기</button>');
    page++;
  };
  papers.researcher(name, id, ctx).then((r) => {
    if (!box.isConnected) return;
    rid = r.id;
    if (!r.id && r.others.length > 1) {   // namesakes: which one — the likeliest first, each with where they are and the journal they write in most
      body.innerHTML = `<p class="pp-meta">같은 이름의 연구자가 여럿입니다. 누구인지 골라 주세요.</p><div class="pp-by">${r.others.map((o) => `<button type="button" class="pp-au" data-pid="${esc(o.id)}" data-pname="${esc(o.name)}">${esc(o.name)}${(o.label || o.org) ? ` · ${esc(o.label || o.org)}` : ''}</button>`).join('')}</div>`;
      return;
    }
    const total = r.years.reduce((n, y) => n + y.count, 0);
    const about = r.prof ? [r.prof.org, r.prof.position, r.prof.nameEn].filter(Boolean).join(' · ') : '';
    body.innerHTML = `<p class="pp-meta">${esc(about || '국회도서관 국가학술정보의 연구자')}</p>
      ${r.years.length ? `<div class="cs-sec"><h4>해마다 쓴 글 <span class="pp-n">모두 ${total.toLocaleString()}편</span></h4>${yearBars(r.years)}</div>` : ''}
      <div class="cs-sec"><h4>쓴 글 <span class="pp-n">최근 것부터</span></h4><div class="list law-list pp-works"><p class="none">찾는 중…</p></div></div>
      ${r.people.length ? `<div class="cs-sec"><h4>같은 주제를 다루는 연구자</h4><div class="law-ex pp-kw">${r.people.map((x) => `<button type="button" data-pid="${esc(x.id)}" data-pname="${esc(x.name)}">${esc(x.name)}</button>`).join('')}</div></div>` : ''}
      ${r.journals.length ? `<div class="cs-sec"><h4>주로 싣는 학술지</h4><div class="law-ex pp-kw">${r.journals.map((j) => `<button type="button" data-kw="${esc(j)}">${esc(j)}</button>`).join('')}</div></div>` : ''}
      ${r.keywords.length ? `<div class="cs-sec"><h4>주제어</h4><div class="law-ex pp-kw">${r.keywords.map((k) => `<button type="button" data-kw="${esc(k)}">${esc(k)}</button>`).join('')}</div></div>` : ''}
      <div class="cs-out pp-out"><a class="btn ghost small" href="${esc('https://scholar.google.com/scholar?q=' + encodeURIComponent('author:"' + name + '"'))}" target="_blank" rel="noopener">구글 학술검색</a><a class="btn ghost small" href="${esc('https://www.riss.kr/search/Search.do?isDetailSearch=N&searchGubun=true&viewYn=OP&query=' + encodeURIComponent(name))}" target="_blank" rel="noopener">RISS</a></div>`;
    works();
  }, (e) => { if (box.isConnected) body.innerHTML = `<p class="cs-wait">${e && e.code === 'busy' ? '국회도서관의 하루 이용량이 다 찼습니다. 자정이 지나면 다시 열어 보세요.' : '지금은 국회도서관에 닿지 않습니다. 잠시 뒤 다시 열어 보세요.'}</p>`; });
  box.addEventListener('click', (e) => {
    if (e.target.closest('.cs-back')) { back(); return; }
    const pr = e.target.closest('[data-pid]'); if (pr) { researcherSheet(pr.dataset.pname, pr.dataset.pid, again); return; }
    const k = e.target.closest('[data-kw]'); if (k) { closeSheet(); paperGo(k.dataset.kw); return; }
    const pp = e.target.closest('[data-paper]'); if (pp) { const row = ppRows.get(pp.dataset.paper); if (row) paperSheet(row, again); return; }
    const rw = e.target.closest('[data-rw]'); if (rw) { const x = recs.get(rw.dataset.rw); if (x) { if (x.shelfId || (x.parts && x.parts.shelf && x.parts.shelf.shelfId)) { closeSheet(); openFile(x.shelfId || x.parts.shelf.shelfId); } else openPaper(x, again); } return; }
    if (e.target.closest('.pp-works .more, .pp-wmore')) works();
  });
}
// papers a year, as thin bars (the first and last year and the busiest one written under them)
function yearBars(years) {
  const from = years[0].year, to = Math.max(years[years.length - 1].year, from);
  const by = new Map(years.map((y) => [y.year, y.count]));
  const all = []; for (let y = from; y <= to; y++) all.push([y, by.get(y) || 0]);
  const max = Math.max(1, ...all.map((x) => x[1])), top = all.find((x) => x[1] === max);
  return `<div class="pp-years" role="img" aria-label="${from}년부터 ${to}년까지 해마다 쓴 글, 가장 많은 해는 ${top[0]}년 ${max}편">${all.map(([y, n]) => `<i style="height:${Math.max(n ? 6 : 1, Math.round(100 * n / max))}%" title="${y}년 ${n}편"></i>`).join('')}</div><div class="pp-axis"><span>${from}</span><span>가장 많은 해 ${top[0]}년 · ${max}편</span><span>${to}</span></div>`;
}

/* A screen's frame (판례 · 법령 · 논문: the search box and the body under it) made apart from the screen shown, and put in its
   place in one frame once it has something to show (stage → swap): what was there stays, dimmed, until then — no frame of
   an empty screen between the two. */
function stage(c, nodes) {
  if (c._staged) for (const x of c._staged) if (!nodes.includes(x)) x.remove();   // (an earlier screen still on its way: given up)
  for (const x of c.children) if (!nodes.includes(x)) x.classList.add('is-stale');
  setAttr(c, 'aria-busy', 'true');
  for (const n of nodes) { n.hidden = true; c.appendChild(n); }
  c._staged = nodes; c._html = null; c._first = undefined;
}
function swap(c, nodes) {
  if (!c._staged || (nodes && c._staged !== nodes)) return false;
  const ns = c._staged;
  for (const x of [...c.children]) if (!ns.includes(x)) x.remove();
  for (const n of ns) n.hidden = false;
  c._staged = null; setAttr(c, 'aria-busy', null);
  syncFind();
  c.scrollTop = 0;   // (a new screen starts at its top; scrollBackTo takes it back to where it was left, if anywhere)
  for (const fn of ns.flatMap((n) => n._onShow || [])) fn();
  return true;
}
// the frame shown for this screen, or the one on its way (fresh: just made, not in the page yet)
function lawFrame(c) {
  const mode = S.view.kind === 'cases' ? 'cases' : 'law', cs = mode === 'cases';
  const mine = (t) => t && t.dataset.mode === mode && !t.classList.contains('is-stale') && t.parentNode === c;
  const tops = [...c.querySelectorAll(':scope > .law-top:not(.pp-top)')];
  const have = (c._staged || []).find((t) => t.classList && t.classList.contains('law-top') && mine(t)) || tops.find((t) => mine(t) && !t.hidden);
  if (have) return { top: have, body: have.nextElementSibling, fresh: false };   // its own frame (논문 찾기's looks alike, and so does the other screen's: replaced)
  const hold = document.createElement('div');
  hold.innerHTML = `<div class="law-top" data-mode="${mode}">${srcSwitch(mode)}<div class="law-find"><button type="button" class="ib nav-back" aria-label="뒤로" title="뒤로" hidden>${I.back}</button><input type="search" placeholder="${cs ? '사건번호 · 낱말 · 조문으로 판례 찾기' : '법령 이름 · 조문 (공직선거법 제93조)'}" enterkeyhint="search" autocomplete="off" aria-label="${cs ? '판례 찾기' : '법령 찾기'}" aria-autocomplete="list" aria-controls="law-sugg" aria-expanded="false"><button class="lf-ico" type="button" aria-label="검색">검색</button></div><div class="law-sugg" id="law-sugg" role="listbox" aria-label="법령 이름" hidden></div></div><div class="law-body"></div>`;
  const frame = { top: hold.firstElementChild, body: hold.lastElementChild, fresh: true };
  const inp = $('.law-find input', frame.top), sug = $('.law-sugg', frame.top);
  inp.value = lawQ();
  // asked of the courts' servers: it waits a little longer for the typing to settle, and Enter asks at once
  // the search that runs by itself while typing leaves the names offered where they are (they used to vanish under the
  // finger at that moment); Enter, a name picked, Esc or a tap elsewhere closes them
  const ask = (how = 'push') => {
    clearTimeout(S.qT); if (how !== 'typing') { clearTimeout(S.sugT); hide(); }
    if (!inp.isConnected) return;   // this box was put away (the other screen opened) before its turn
    if (S.view.kind !== mode) {
      // the last screen's box, still shown (dimmed) while the screen just opened is made: what is asked in it is asked of that
      // screen, not lost (판례에서 찾기 › from 법령, then a new question typed before 판례 has come)
      const v = inp.value.trim();
      if (how !== 'typing' && inp.closest('.is-stale') && (S.view.kind === 'cases' || S.view.kind === 'law')) lawGo(v, otherKind(S.view.kind, v) || S.view.kind);   // (an empty box: that screen's first page)
      return;
    }
    const v = inp.value.trim(), other = how === 'typing' ? '' : otherKind(mode, v);
    if (other) { lawGo(v, other); return; }   // asked of the screen that does not answer it: to the one that does
    noteScroll(); setLawQ(v); renderLaw(c, how === 'push'); nav(how);
  };
  $('.lf-ico', frame.top).onclick = () => { if (!inp.value.trim()) { inp.focus(); return; } ask(); inp.blur(); };
  let lawIme = false;   // (a syllable still being put together asks nothing: 선ㄱ is not a question)
  inp.addEventListener('compositionstart', () => { lawIme = true; });
  inp.addEventListener('compositionend', () => { lawIme = false; inp.dispatchEvent(new Event('input')); });
  // the names of laws that begin with (or hold) what is typed, from the app's own index: one tap and the law opens
  let shown = [], at = -1, seq = 0;
  function hide() { seq++; shown = []; at = -1; sug.hidden = true; sug.textContent = ''; inp.setAttribute('aria-expanded', 'false'); inp.removeAttribute('aria-activedescendant'); }
  const mark = () => {
    sug.querySelectorAll('[role="option"]').forEach((x, i) => { x.setAttribute('aria-selected', String(i === at)); if (i === at) x.scrollIntoView({ block: 'nearest' }); });
    if (at >= 0) inp.setAttribute('aria-activedescendant', 'law-sugg-' + at); else inp.removeAttribute('aria-activedescendant');
  };
  async function suggest() {
    const t = inp.value.trim(), my = ++seq;
    if (t.length < 2 || /\d/.test(t) || document.activeElement !== inp) { hide(); return; }
    if (cs && !/(?:법|법률|령|규칙|규정)$/.test(t.replace(/\s+/g, ''))) { hide(); return; }
    const names = await laws.lawNames(t, 7, research.PREFER).catch(() => []);
    if (my !== seq || document.activeElement !== inp || inp.value.trim() !== t) return;
    if (!names.length || (names.length === 1 && laws.sameLaw(names[0].name, t))) { hide(); return; }
    shown = names; at = -1;
    const pat = new RegExp(t.replace(/\s+/g, '').split('').map((ch) => ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s*'));
    const mark1 = (name) => { const m = pat.exec(name); return m ? esc(name.slice(0, m.index)) + '<b>' + esc(m[0]) + '</b>' + esc(name.slice(m.index + m[0].length)) : esc(name); };
    sug.innerHTML = names.map((x, i) => `<button type="button" role="option" id="law-sugg-${i}" aria-selected="false" tabindex="-1" data-i="${i}"><span>${mark1(x.name)}</span>${x.also ? `<small>${esc(x.also)}</small>` : x.kind ? `<small>${esc(x.kind)}</small>` : ''}</button>`).join('');
    // (under the box wherever it sits: 논문 | 판례 | 법령 above it moves it down)
    const box = inp.closest('.law-find'); if (box) sug.style.top = Math.round(box.offsetTop + box.offsetHeight + 6) + 'px';
    sug.hidden = false; inp.setAttribute('aria-expanded', 'true');
  }
  const pick = (i) => { const x = shown[i]; if (!x) return; inp.value = x.name; ask(); inp.blur(); };
  sug.addEventListener('pointerdown', (e) => e.preventDefault());
  sug.addEventListener('mousedown', (e) => e.preventDefault());   // the box keeps the focus (and a phone its keyboard) while a name is picked
  sug.addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (b) pick(Number(b.dataset.i)); });
  inp.addEventListener('input', (e) => { clearTimeout(S.sugT); S.sugT = setTimeout(suggest, 80); clearTimeout(S.qT); if ((e.isComposing || lawIme) && !imeWhole(inp.value)) return; S.qT = setTimeout(() => { if (lawIme && !imeWhole(inp.value)) return; ask('typing'); }, cs ? 720 : 460); });
  inp.addEventListener('blur', () => { clearTimeout(S.sugT); setTimeout(() => { if (document.activeElement !== inp) hide(); }, 150); });
  inp.addEventListener('keydown', (e) => {
    if (!sug.hidden && shown.length && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); at = e.key === 'ArrowDown' ? (at + 1 >= shown.length ? -1 : at + 1) : (at - 1 < -1 ? shown.length - 1 : at - 1); mark(); return; }
    if (e.key === 'Escape' && (e.isComposing || e.keyCode === 229)) return;   // (the IME takes its own Esc)
    if (e.key === 'Escape') { e.preventDefault(); if (!sug.hidden) { hide(); return; } inp.value = ''; ask('typing'); return; }   // a search box would clear itself
    if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); if (!sug.hidden && at >= 0) { pick(at); return; } ask(); inp.blur(); }
  });
  // a keyboard at hand: ready to type (once the frame is on screen)
  if (matchMedia('(hover: hover) and (pointer: fine)').matches && !lawQ()) frame.top._onShow = [() => setTimeout(() => { if (inp.isConnected && !inp.closest('[hidden]')) inp.focus({ preventScroll: true }); }, 0)];
  $('.nav-back', frame.top).onclick = () => history.back();
  $('.src-sw', frame.top).onclick = (e) => { const b = e.target.closest('[data-src]'); if (b && b.dataset.src !== S.view.kind) { clearTimeout(S.sugT); clearTimeout(S.qT); hide(); inp.blur(); srcGo(b.dataset.src, inp.value, b); } };
  return frame;
}
// the first screens. 법령: the provisions of the owner's research, each field's laws, the recent asks.
// 판례: the cases the owner's papers are about, the cases on the provisions of their research, the recent asks.
const lawChip = (attr) => (q, label, sub) => `<button type="button" ${attr}="${esc(q)}"><span>${esc(label)}</span>${sub ? `<small>${esc(sub)}</small>` : ''}</button>`;
const lhRow = (k, html) => (html ? `<div class="lh-row"><span class="lh-k">${esc(k)}</span><div class="lh-v">${html}</div></div>` : '');
const shortLaw = (law) => (law === '대한민국헌법' ? '헌법' : law);
function provisionRows(mine, chip) {   // each article of the owner's research by its group (the law itself when no article is named)
  return (mine ? mine.provisions : []).map((g) => lhRow(g.group, g.items.flatMap((it) => (it.arts.some((a) => /^제\s*\d/.test(a))
    ? it.arts.filter((a) => /^제\s*\d/.test(a)).map((a) => chip(`${shortLaw(it.law)} ${a}`, `${shortLaw(it.law)} ${a}`, it.topic))
    : [chip(shortLaw(it.law), shortLaw(it.law), it.topic)])).join(''))).join('');
}
// the recent asks, each with its own ✕, and 모두 지우기 (kind: 'cases' | 'law'; app's click handler: data-rc-del / data-rc-clear)
const recentRow = (list, attr) => {
  if (!list || !list.length) return '';
  const kind = attr === 'data-cq' ? 'cases' : 'law';
  return `<section class="rc-sec" data-rc="${kind}"><h2 class="sec-h rc-h"><span>최근 찾은 것</span><button type="button" class="rc-clear" data-rc-clear="${kind}">모두 지우기</button></h2><div class="law-ex rc-list">${list.map((x) => `<span class="rc-item"><button type="button" ${attr}="${esc(x)}">${esc(x)}</button><button type="button" class="rc-x" data-rc-del="${kind}" data-rc-q="${esc(x)}" aria-label="‘${esc(x)}’ 기록 지우기" title="이 기록 지우기"><svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button></span>`).join('')}</div></section>`;
};
// forget one recent ask, or all of a screen's (kept on this device); the row changes in place, 되돌리기 brings them back
async function forgetRecent(kind, q, btn) {
  await loadRecent();
  const was = kind === 'cases' ? caseRecent.slice() : lawRecent.slice();
  const now = q == null ? [] : was.filter((x) => x !== q);
  const put = (list) => {
    if (kind === 'cases') caseRecent = list; else lawRecent = list;
    store.put('kv', kind === 'cases' ? 'caseRecent' : 'lawRecent', list).catch(() => {});
  };
  put(now);
  const sec = btn && btn.closest('.rc-sec');
  const paintSec = (list) => {
    const cur = document.querySelector(`.rc-sec[data-rc="${kind}"]`) || sec;
    if (!cur || !cur.isConnected) return;
    if (!list.length) { cur.hidden = true; return; }   // (kept, hidden: 되돌리기 fills it again in the same place)
    const t = document.createElement('div'); t.innerHTML = recentRow(list, kind === 'cases' ? 'data-cq' : 'data-lq');
    cur.replaceWith(t.firstElementChild);
  };
  if (q != null && sec && now.length) { const it = btn.closest('.rc-item'); if (it) it.remove(); }
  else paintSec(now);
  toast(q == null ? '최근 찾은 기록을 모두 지웠습니다' : '기록을 지웠습니다', 5000, { label: '되돌리기', fn: () => {
    const cur = kind === 'cases' ? caseRecent : lawRecent;
    const merged = [...cur.filter((x) => !was.includes(x)), ...was].slice(0, 8);   // (asks made since stay first)
    put(merged);
    paintSec(merged);
  } });
}
const egs = (list, attr) => list.map((x) => `<button type="button" class="law-eg" ${attr}="${esc(x)}">${esc(x)}</button>`).join(' · ');
function lawHome(mine) {
  const chip = lawChip('data-lq');
  const mineRows = provisionRows(mine, chip);
  const fields = research.FIELDS.map((f) => lhRow(f.name, f.laws.map(([label, name]) => chip(name || label, label)).join(''))).join('');
  return `<div class="law-home">
    ${searchExamples('law')}
    <div class="lw-watch">${watchRowHtml()}</div>
    ${mineRows ? `<h2 class="sec-h">내 연구 조문 · 조문 보기</h2><div class="lh">${mineRows}</div>` : ''}
    <h2 class="sec-h">내 연구 분야 법령</h2><div class="lh">${fields}</div>
    ${recentRow(lawRecent, 'data-lq')}
    <p class="law-note">법제처가 공개한 모든 법률·시행령·규칙의 현행 조문을 법령 이름이나 조문으로 찾습니다. 조문의 연혁과 법령해석례, 시행 예정인 개정이 있으면 바뀌는 내용, 국회에 계류 중인 개정안이 있으면 그 법안도 함께 보여 드리고, 행정규칙·자치법규도 이름으로 찾습니다 — ${egs(['헌법 제37조 제2항', '정보공개법', '공직선거법 제93조'], 'data-lq')}</p>
  </div>`;
}
function caseHome(mine) {
  const chip = lawChip('data-cq');
  const papers = mine && mine.cases.length ? lhRow('내 논문', mine.cases.map((x) => chip(`${x.court} ${x.no}`, `${x.court} ${x.no}`, x.work.length > 16 ? x.work.slice(0, 15) + '…' : x.work)).join('')) : '';
  const mineRows = provisionRows(mine, chip), cited = citedRowHtml();
  return `<div class="law-home">
    ${searchExamples('cases')}
    ${papers || cited ? `<h2 class="sec-h">내 연구 판례</h2><div class="lh">${papers}${cited}</div>` : ''}
    ${mineRows ? `<h2 class="sec-h">내 연구 조문 · 이 조문의 판례 찾기</h2><div class="lh">${mineRows}</div>` : ''}
    ${recentRow(caseRecent, 'data-cq')}
    <p class="law-note">헌법재판소 결정과 대법원·각급 법원 판결을 사건번호, 사건명·판시사항의 낱말, 조문으로 찾습니다. 낱말이나 법령 이름으로는 법제처의 법령해석례도 함께 찾습니다 — ${egs(['2004헌마554', '대법원 2000두7735', '관습헌법', '헌법 제37조 제2항'], 'data-cq')}</p>
  </div>`;
}
async function renderLaw(cIn, force = false) {
  const mode = S.view.kind === 'cases' ? 'cases' : 'law';
  const q = lawQ().trim(), key = mode + '\u0001' + q;
  const fr = lawFrame(cIn);
  // (this question is on screen or on its way: asked again only by Enter)
  if (!force && fr.body.dataset.law === q && fr.body.dataset.mode === mode && fr.body._want === key) return;
  if (force) fr.body._want = '';
  const c = fr.body;
  c.dataset.law = q; c.dataset.mode = mode; c._want = key;
  const inp = $('.law-find input', fr.top);
  if (inp && inp.value.trim() !== q && document.activeElement !== inp) inp.value = q;
  const live = () => S.view.kind === mode && !S.q && lawQ().trim() === q;
  // a new frame (another screen was shown): made beside it and put in its place when its body is ready; the same frame (a
  // new question): the last answer stays, dimmed, until the new one is
  // (a frame still on its way — made for a question asked a moment ago and not yet shown — is this question's now: it is put in
  // place when this one is ready, else it would stay hidden behind the dimmed last screen for good)
  const nodes = fr.fresh ? [fr.top, fr.body] : cIn._staged && cIn._staged.includes(fr.top) ? cIn._staged : null;
  if (fr.fresh) { if (cIn.children.length) stage(cIn, nodes); else { cIn.append(fr.top, fr.body); for (const f of fr.top._onShow || []) f(); } }
  downNote(fr.top, mode);
  const show = () => { if (nodes) { swap(cIn, nodes); paintBack(); } };
  if (!q) {
    // the first screen: drawn at once from what is at hand (the recent asks are on this device; the owner's research list is
    // asked once and kept) — a moment's wait only the first time
    const mine = await Promise.race([Promise.all([loadRecent(), research.mine()]).then((r) => r[1]), new Promise((ok) => setTimeout(() => ok(undefined), 320))]);
    laws.lawIndex();   // the names offered while typing, ready before the first letter
    if (!live() || c._want !== key) return;
    c.innerHTML = mode === 'cases' ? caseHome(mine || null) : lawHome(mine || null);
    if (mode === 'cases') {   // 헌재 소식 (선고 일정 · 주요 결정 · 변론) at the top of 판례: shown once it has come (or 200 ms)
      const home = $('.law-home', c); ccnews.mount(home); home.prepend(home.querySelector('.src-guide'));
      await cnReady($('.law-home', c), nodes ? 200 : 0);
      if (!live() || c._want !== key) return;
    }
    show();
    if (mine === undefined) research.mine().then((m) => {   // (slow: the owner's rows come in when it answers — rows of their own place)
      if (!m || !live() || c._want !== key || !c.isConnected) return;
      const h = $('.law-home', c); if (!h) return;
      const fresh = el('div', '', mode === 'cases' ? caseHome(m) : lawHome(m)).firstElementChild;
      const cn = h.querySelector(':scope > .cn'); if (cn) fresh.querySelector('.src-guide').after(cn);
      keepAnchor($('.content'), () => h.replaceWith(fresh));
    });
    return;
  }
  rememberLaw(q, mode);
  const box = el('div', 'law-res');
  const was = [...c.children];
  let done = false;
  const commit = () => {
    if (done || !live() || c._want !== key) return;
    done = true;
    for (const x of was) x.remove();
    if (box.hidden) box.hidden = false;
    show();
  };
  if (was.length) { for (const x of was) x.classList.add('is-stale'); box.hidden = true; }
  c.appendChild(box);
  if (!was.length && !nodes) done = true;
  setTimeout(commit, mode === 'cases' ? LEAD_WAIT + 100 : 2500);   // (whatever has come by then: a slow source does not keep the last answer up; 판례 waits for its first section — casesView)
  if (mode === 'cases') casesView(box, q, live, commit); else lawsView(box, q, live, commit);
}
// 헌재 소식's card: the screen waits a moment for it, and its card keeps the height it last had (in this browser) while it is
// read, so what is under it does not move when it comes
const CNH = 'shelf.cnH';
function cnReady(home, ms) {
  const card = home && home.querySelector('.cn .cn-card'); if (!card) return Promise.resolve();
  let kept = 0;
  try { const h = Number(localStorage.getItem(CNH)); if (h > 40 && h < 900) { card.style.minHeight = h + 'px'; kept = h; } } catch (e) { /* none kept */ }
  const keep = () => { try { if (!card.querySelector('.cn-wait')) { const h = Math.round(card.getBoundingClientRect().height); if (h > 40) localStorage.setItem(CNH, String(h)); } } catch (e) { /* this time only */ } };
  // ready: nothing in the card still '불러오는 중' — the day's list under its head too (it comes in two steps). A device that has
  // no height kept for the card waits longer the first time (the last screen stays, dimmed): a card that grew from one line to
  // a day's forty decisions under the reader moved the whole screen
  const waiting = () => !!card.querySelector('.cn-wait');
  if (ms && !kept) ms = Math.max(ms, 2500);
  return new Promise((ok) => {
    const done = () => { mo.disconnect(); clearTimeout(t); ok(); setTimeout(keep, 50); };
    const mo = new MutationObserver(() => { if (!waiting()) done(); });
    mo.observe(card, { childList: true, subtree: true });
    const t = setTimeout(done, ms);
    if (!waiting()) done();
  });
}
/* the place on screen held still while something above it changes: the first thing seen at the top of the view is measured,
   the change made, and the view scrolled by what that thing moved (Safari has no scroll anchoring of its own) */
function keepAnchor(scroller, fn) {
  if (!scroller || !scroller.isConnected) { fn(); return; }
  const top = scroller.getBoundingClientRect().top;
  let anchor = null, y0 = 0;
  if (scroller.scrollTop > 0) {
    const cand = scroller.querySelectorAll('.slot-h, .sec-h, .lrow, .row, .law-card, .x-go, .bill-line, p');
    for (const e of cand) { const r = e.getBoundingClientRect(); if (r.height && r.bottom > top + 1) { anchor = e; y0 = r.top; break; } }
  }
  fn();
  if (anchor && anchor.isConnected) { const d = anchor.getBoundingClientRect().top - y0; if (Math.abs(d) >= 1) scroller.scrollTop += d; }
}
// an article asked by a name its law had before: one quiet line under the head on what became of the name, and that the
// decisions and judgments under both are shown together
function oldNameLine(o) {
  if (!o || !o.now) return '';
  const fin = finalC(o.now), was = `${esc(o.name)}${finalC(o.name) ? '은' : '는'}`;
  const how = o.gone ? `${laws.dateText(String(o.gone).replace(/-/g, '')) || ''} 폐지되었습니다 · 뒤를 이은 법률 ${esc(o.nowText || o.now)}`
    : o.whole ? `${esc(o.date)} 전부개정으로 ${esc(o.now)}${fin ? '이' : '가'} 되었습니다 · 이어받은 조문의 결정과 판결도 함께 찾습니다`
    : `${esc(o.date)} ${esc(o.now)}${fin && fin !== 8 ? '으로' : '로'} 이름이 바뀌었습니다 · 옛 이름과 지금 이름의 결정과 판결을 함께 보여 드립니다`;
  return `<p class="law-note x-old">${was} ${how}</p>`;
}
/* 결정 흐름: above an article's 헌재 decisions, one dot a decision by the year it was decided — 위헌·한정위헌 red, 헌법불합치
   (amber, .nc), 합헌·기각 quiet, 각하 faint, 심리중 an empty ring at the right end — 40 px high, drawn with the first rows. A
   year is a button: a tap goes to that year's first decision in the list (more pages read until it is there). */
const tlKind = (res) => { const t = String(res || ''); return !t || /심리\s*중/.test(t) ? 'no' : /(?:^|[\s,])(?:한정)?위헌(?!소원|확인)/.test(t) && !/^헌법불합치$/.test(t) ? 'un' : /헌법불합치/.test(t) ? 'un nc' : /각하/.test(t) && !/기각|합헌|인용/.test(t) ? 'dis' : 'ok'; };
const tlYear = (d) => Number((/((?:19|20)\d{2})\s*\./.exec(String(d || '')) || [])[1]) || 0;
async function csTimeline(r, pageOf) {
  const rows = [...(r.rows || [])], pages = Math.min(15, Math.ceil((r.total || 0) / Math.max(1, rows.length || 20)));
  for (let p = 2; p <= pages && rows.length < r.total; p++) { const x = await pageOf(p); if (!x || !x.rows || !x.rows.length) break; rows.push(...x.rows); }
  const now = new Date(Date.now() + 9 * 3600e3).getUTCFullYear();
  const dots = rows.map((x) => ({ no: x.no, y: tlYear(x.date) || (tlKind(x.result) === 'no' ? now : 0), k: tlKind(x.result), res: x.result || '심리중', date: x.date || '' })).filter((d) => d.y);
  if (dots.length < 2) return '';
  const from = Math.min(...dots.map((d) => d.y)), to = Math.max(...dots.map((d) => d.y));
  const rank = { un: 0, 'un nc': 1, ok: 2, dis: 3, no: 4 };
  const cols = [];
  for (let y = from; y <= to; y++) {
    const ds = dots.filter((d) => d.y === y).sort((a, b) => rank[a.k] - rank[b.k]);
    if (!ds.length) { cols.push('<span aria-hidden="true"></span>'); continue; }
    const shown = ds.slice(0, 4), more = ds.length - shown.length;
    cols.push(`<button type="button" class="cs-y" data-tly="${y}" title="${esc(`${y}년 · ${ds.map((d) => `${d.no} ${d.res}`).join(', ')}`)}" aria-label="${y}년 결정 ${ds.length}건">${shown.map((d) => `<i class="${d.k}" data-tln="${esc(d.no)}"></i>`).join('')}${more ? `<i class="ok more" aria-hidden="true" title="외 ${more}건"></i>` : ''}</button>`);
  }
  const n = (k) => dots.filter((d) => d.k === k || (k === 'un' && d.k === 'un nc')).length, un = n('un'), nc = dots.filter((d) => d.k === 'un nc').length;
  const sum = [un ? `위헌·헌법불합치 ${un}건${nc ? `(헌법불합치 ${nc})` : ''}` : '', n('ok') ? `합헌·기각 등 ${n('ok')}건` : '', n('dis') ? `각하 ${n('dis')}건` : '', n('no') ? `심리중 ${n('no')}건` : ''].filter(Boolean).join(' · ');
  return `<div class="cs-tl" data-tl><div class="cs-timeline" role="group" aria-label="연도별 결정 ${dots.length}건: ${esc(sum)}">${cols.join('')}</div><div class="cs-axis"><span>${from}</span><span>${to}</span></div><p class="law-note faint cs-tl-k">${esc(sum)}</p></div>`;
}
// a year of the flow tapped: its first decision in the list, read further page by page until it is there
async function tlGo(btn) {
  const sec = btn.closest('section'), list = sec && $('.law-list', sec), y = Number(btn.dataset.tly);
  if (!list) return;
  const want = new Set([...btn.querySelectorAll('[data-tln]')].map((i) => i.dataset.tln));
  const find = () => [...list.querySelectorAll('[data-case-open]')].find((x) => want.has(x.dataset.caseOpen) || tlYear(x.dataset.cdate) === y);
  for (let k = 0; k < 15 && !find(); k++) {
    const more = list.querySelector(':scope > .more'); if (!more) break;
    more.click();
    const t0 = Date.now(); while (Date.now() - t0 < 4000 && list.querySelector(':scope > .more') === more && more.isConnected) await new Promise((ok) => setTimeout(ok, 60));
  }
  const row = find(); if (!row) return;
  row.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  row.classList.add('tl-hit'); setTimeout(() => row.classList.remove('tl-hit'), 1600);
  row.focus({ preventScroll: true });
}
// the top of 판례 asked about a law or an article: what it is, and the law itself one tap away in 법령
const xHead = (title, go, attr, q) => `<div class="x-head"><b>${esc(title)}</b><button type="button" class="x-to" ${attr}="${esc(q)}">${esc(go)} ›</button></div>`;
// what one screen was asked that the other answers (typed, not yet sent there by Enter; or a link from before the two were apart)
const crossCard = (title, why, attr, q, go) => `<div class="law-card x-card"><div class="lc-h"><b>${esc(title)}</b></div><p class="law-note">${esc(why)}</p><div class="lc-acts"><button type="button" class="btn small" ${attr}="${esc(q)}">${esc(go)} ›</button></div></div>`;
// 판례: what was asked, in 헌재's records and the courts' judgments
const LEAD_WAIT = 4000;
async function casesView(box, q, live, commit = () => {}) {
  const art = laws.articleQuery(q), cited = art ? null : citedCase(q);
  const cno = cases.caseQuery(q) || (cited && cited.cno), court = laws.courtQuery(q) || (cited && cited.court);
  // (one case: its card in place once found, or after 600 ms with its line '찾는 중', then the shelf's papers citing it below)
  const soon = (p) => Promise.race([p, new Promise((ok) => setTimeout(ok, 600))]).then(commit, commit);
  if (cno) { box.innerHTML = '<div class="case-sec"></div>'; soon(caseCard($('.case-sec', box), cno, live, q)); mineSec(box, [cno.toLowerCase()], q, live); return; }
  if (court) { box.innerHTML = '<div class="court-sec"></div>'; let mineP = null; soon(courtCard($('.court-sec', box), court, live, () => mineP, q)); mineP = mineSec(box, [court.no.toLowerCase()], q, live); return; }
  // (shaped like a case number but none — 2099헌마99999, a year to come or five digits: said so, not searched as words, which
  // would show judgments that merely share its digits)
  const shape = !art && typeof cases.caseShape === 'function' && cases.caseShape(q);
  if (shape) {
    box.innerHTML = `<div class="case-sec"><div class="law-card"><div class="lc-h"><b>${esc(shape)}</b></div><p class="none">그런 사건번호의 헌재 결정은 없습니다 · 연도와 번호를 확인해 보세요</p></div></div>`;
    commit(); return;
  }
  let secs, head = '', none = '판례에서 찾지 못했습니다 · 낱말을 바꾸거나 줄여 보세요';
  const words = q.trim().split(/\s+/).filter(Boolean), multi = !art && words.length >= 2 && typeof cases.byWords === 'function', hj = {};
  if (art) {
    // the cases on one article: 헌재's (for 헌법 and 헌법재판소법, the holdings its digest files under the article), and the
    // courts' judgments that name it in their 참조조문 (by the law's own name, as judgments write it)
    const own = !!laws.LAWS[art.law];
    const ref = `${art.law} ${laws.artLabel(art)}${art.para ? ` 제${art.para}항` : ''}`;
    const full = art.law === '헌법' ? Promise.resolve('헌법') : laws.lawOf(art.law).then((n) => (n && n.name) || art.law, () => art.law);
    // every name the law had (cases.byLawAll, precq.citingAll): an article asked by an old name is asked by that name, so a
    // 전부개정's old article finds what became of it (정치자금에관한법률 제30조 → 정치자금법 제45조) and the reverse
    const o = laws.oldLaw(art.law), asked = async () => (o ? art.law : await full);
    head = xHead(o && (o.whole || o.gone) ? '구 ' + ref : ref, '조문 보기', 'data-lq', q) + oldNameLine(o);
    // (and above its list, with its first rows, the decisions' flow by year: csTimeline)
    const decided = typeof cases.byLawAll === 'function' ? async (pg) => {
      const name = await asked(), r = await cases.byLawAll(name, art.art, art.para, pg);
      if (pg === 1 && r && r.total > 1) r.timeline = await csTimeline(r, (p) => cases.byLawAll(name, art.art, art.para, p)).catch(() => '');
      return r;
    } : async (pg) => cases.byLaw(await full, art.art, art.para, pg);
    const cited = typeof precq.citingAll === 'function' ? async (pg) => precq.citingAll(await asked(), art.art, art.sub, pg) : async (pg) => precq.citing(await full, art.art, art.sub, pg);
    secs = [own ? ['holding', '이 조문이 나오는 헌재 결정요지 <small>판례요지집</small>', (pg) => cases.byHolding(art.art === '전문' ? '헌법 전문' : ref, pg)] : ['law', '이 조문을 심판한 헌재 결정', decided]];
    if (typeof art.art === 'number') secs.push(['court', '이 조문을 참조한 법원 판결 <small>대법원 · 하급심</small>', cited]);
    none = '이 조문을 다룬 판례를 찾지 못했습니다';
  } else {
    // a law's name (its own, or one lawyers use): what 헌재 decided on it first; else words. Then the courts' judgments
    // (대법원 first) by their 사건명·판시사항·판결요지, and 헌법재판소: its cases by name, its digest of holdings, its leading decisions
    const key = laws.lawKey(q), named = key ? { name: laws.LAWS[key].full } : await laws.lawOf(q).catch(() => null);
    if (!live()) return;
    const name = named ? named.name : q, lawLike = !!named || (/(?:법|법률|령|규칙|규정)$/.test(q.replace(/\s+/g, '')) && !/헌법$/.test(q.replace(/\s+/g, '')));   // (관습헌법 · 헌법: no law 헌재 judged by that name)
    // 헌법재판소 first (its leading decisions, the 전원재판부's by name, its digest of holdings), then the courts; the 지정재판부's
    // dismissals by name last
    // (several words: 헌재's services hold a phrase only as written — each word is asked on its own and the decisions holding
    // every word kept, cases.byWords; what each 헌재 section said is kept for the line under the first: hj)
    const hjAsk = (kind, one) => async (pg) => {
      try { const r = multi ? await cases.byWords(kind, q, pg) : await one(pg); if (pg === 1) hj[kind] = r; return r; }
      catch (e) { if (pg === 1) hj[kind] = { err: e }; throw e; }
    };
    secs = [['leading', '헌재 주요 결정', hjAsk('leading', (pg) => cases.byLeading(q, pg))], ['name', '헌재 결정 <small>사건명 · 전원재판부</small>', hjAsk('name', (pg) => cases.byName(q, pg))], ['holding', '헌재 결정요지 <small>판례요지집</small>', hjAsk('holding', (pg) => cases.byHolding(q, pg))],
      ['court', '법원 판결 <small>대법원 · 하급심</small>', (pg) => precq.search(name, pg).then(named ? exactOnly : (x) => x)], ['panel', '헌재 지정재판부 결정 <small>사건명 · 각하 등</small>', (pg) => cases.byName(q, pg, '지정재판부')]];
    if (lawLike && key !== '헌법') secs.unshift(['law', '이 법률을 심판한 헌재 결정', (pg) => cases.byLaw(named ? named.name : q.replace(/\s+/g, ''), 0, 0, pg)]);
    // and after the courts, 법제처's interpretations whose 안건명 holds the words or the law's name (each opens at 국가법령정보센터)
    if (key !== '헌법') secs.push(['expc', '법령해석례 <small>법제처 · 국가법령정보센터에서 열립니다</small>', (pg) => moleg.interps(name, pg)]);
    if (named) { head = xHead(name, '법령 보기', 'data-lq', key ? q : name); none = '이 법령을 다룬 판례를 찾지 못했습니다'; }
  }
  /* Every section keeps its place from the start (fixed order, a one-line head that is never taken away): '찾는 중', then its
     count — or '이 말로는 없음' instead of folding away under what is already shown. What has come within 600 ms of the
     question is drawn at once (a moment longer while nothing has rows yet); a section that answers after that, with any
     section below it, comes in folded ('12건 ›', a tap opens it): nothing on screen is pushed down by a late answer. */
  box.innerHTML = head + secs.map(([k, t]) => lawSec(k, t)).join('') + `<p class="none law-empty" hidden>${none}</p>`
    + (art ? '' : '<p class="law-note faint cs-scope">헌법재판소 결정은 사건명·판례요지집·주요 결정에서, 법원 판결은 사건명·판시사항·판결요지에서, 법령해석례는 안건명에서, 행정심판 재결례는 사건명·피청구인·관련 법령에서 찾습니다 (결정문·판결문 전문은 찾지 않습니다)</p>');
  // (drawn when every section has answered; or, from 600 ms on, once the first section — the one read first — has; at
  // 1.5 s whatever has come: the sections that answer later come folded, so the top ones are seldom folded)
  const st = { shown: false, t0: Date.now(), left: 0, any: false };
  box._slots = st;
  const first = $('.slot', box);
  const go = () => { if (st.shown) return; st.shown = true; commit(); };
  const check = () => { if (!st.shown && Date.now() - st.t0 >= 590 && st.any && first && !first.classList.contains('is-wait')) go(); };
  const done = (n) => {
    st.any = st.any || n > 0;
    if (--st.left === 0) { if (!st.any && live()) $('.law-empty', box).hidden = false; go(); }
    else check();
  };
  setTimeout(check, 600);
  // (the first section is what was asked about — 이 조문을 심판한 헌재 결정, 헌재 주요 결정 — and the one a cold 헌재 service keeps
  // longest: at 1.5 s the screen comes once it has answered; until then, up to 4 s, the last answer stays dimmed rather than
  // the first section coming folded away under the courts' rows)
  setTimeout(() => { if (!first || !first.classList.contains('is-wait')) go(); }, 1500);
  setTimeout(go, LEAD_WAIT);
  // 행정심판 재결례 (국민권익위 온라인행정심판): right after 법원 판결, from the server's index of the last three years (adjud.js) —
  // drawn by adjud.js inside a place of its own, shown when it has rows (or what it could not reach)
  const courtSec = !art && $('[data-sec="court"]', box);
  if (courtSec) {
    courtSec.insertAdjacentHTML('afterend', lawSec('acrc', '행정심판 재결례 <small>국민권익위 온라인행정심판</small>').replace('<div class="list law-list"></div>', '<div class="aj-wrap" hidden><section data-sec="acrc-in"></section></div>'));
    st.left++;
    const slot = $('[data-sec="acrc"]', box), wrap = $('.aj-wrap', slot), inner = $('[data-sec="acrc-in"]', slot);
    import('./adjud.js?v=617055b587').then((m) => m.render(inner, q, () => live() && slot.isConnected, { sheet, closeSheet, lawGo, caseSheet, courtSheet, toast }), () => 0).then((n) => {
      n = Number(n) || 0;
      if (!live() || !slot.isConnected) { done(0); return; }
      const said = !inner.hidden && !!inner.textContent.trim();   // (rows, or the line on what it could not reach)
      if (!said) { slotState(slot, 0); done(0); return; }
      const open = () => { slot.classList.remove('slot', 'is-wait', 'is-folded'); $('.slot-h', slot).hidden = true; wrap.hidden = false; };
      if (!st.shown || !slotBelow(slot)) open();
      else slotFold(slot, n ? `${n.toLocaleString()}건` : '보기', open);
      done(n);
    }, () => done(0));
  }
  st.left += secs.length;
  const fills = secs.map(([k, , ask]) => [k, fillSec(box, k, ask, live).then((n) => { done(n); return n; })]);
  // several words: under the first 헌재 section's head, from the start, one chip a word (each its own search) — and once the
  // three 헌재 sections have answered with nothing for the whole of it, that head says so: '‘과잉금지 선거운동’ 전체로는 없음'.
  // Nothing comes in later that would push the sections below down: the chips' line is there from the first frame
  if (multi) {
    const lead = $('[data-sec="leading"]', box);
    if (lead) {
      $('.slot-h', lead).insertAdjacentHTML('afterend', `<div class="cq-chips cq-words" role="group" aria-label="낱말별로 따로 찾기" style="flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none"><span class="cq-l" style="align-self:center;flex:none;font-size:13px;color:var(--muted);white-space:nowrap">낱말별로 따로 찾기</span>${words.slice(0, 6).map((w) => `<button type="button" data-cq="${esc(w)}" style="flex:none">${esc(w)}</button>`).join('')}</div>`);
      Promise.all(fills.filter(([k]) => k === 'leading' || k === 'name' || k === 'holding').map((x) => x[1])).then(() => {
        if (!live() || !lead.isConnected) return;
        const rs = ['leading', 'name', 'holding'].map((k) => hj[k]);
        if (rs.some((r) => !r || r.err) || rs.some((r) => r.total)) return;   // (a section that could not ask is no 'none')
        slotState(lead, 0, `‘${q.trim()}’ 전체로는 없음`, '낱말을 하나씩 따로 찾아 보세요');
        lead.classList.add('cq-none');
      });
    }
  }
}
// 법령: a law, or one article of it — its text, the coming amendments, the bills before the Assembly, the shelf's papers that
// cite it — and its cases one tap away in 판례
async function lawsView(box, q, live, commit = () => {}) {
  if (caseLike(q)) { box.innerHTML = crossCard(q, '사건번호입니다 · 결정과 판결은 판례에서 봅니다', 'data-cq', q, '판례에서 보기'); commit(); return; }
  const art = laws.articleQuery(q);
  box._slots = { shown: false };
  const shown = () => { box._slots.shown = true; commit(); };
  const wait = setTimeout(shown, 600);   // (a slow article: the screen comes with its place held, 220 px of quiet lines)
  if (art) {
    /* An article's page, in this order: the article (its place held until it comes), the one line of 국회 계류 법안 (48 px,
       opens on a tap), the cases on it (one card), 법제처's interpretations, the shelf's papers that cite it. All but the
       article come in with it, in one frame, under it — nothing waits above what is already on screen. */
    box.innerHTML = '<div class="art-sec slot-art"></div><div class="bill-at"></div><div class="x-cases"></div>';
    // (an article as it read before a 전부개정 — 구 정치자금에관한법률 제30조, a judgment's '식품위생법(2009. 2. 6. 전부 개정되기
    // 전의 것) 제58조' — is not today's article of that number: its own card, oldArticleCard)
    const lold = S.lold && S.lold.q === q ? S.lold : null, ol = laws.oldLaw(art.law);
    const wholeOld = typeof art.art === 'number' && typeof laws.successor === 'function' && (!!(ol && (ol.whole || ol.gone)) || !!(lold && /전부\s*개정/.test(lold.old || '')));
    (wholeOld ? oldArticleCard($('.art-sec', box), art, live, lold, ol) : articleCard($('.art-sec', box), art, live, lold)).then((law) => {
      clearTimeout(wait);
      if (!live()) return;
      const num = !!law && typeof art.art === 'number';
      if (num) billLine($('.bill-at', box), law, art, live);
      casesLink($('.x-cases', box), q, art, live);
      if (num && laws.lawKey(law.full) !== '헌법') {
        box.insertAdjacentHTML('beforeend', `<section class="law-sec slot mo-sec is-wait" data-sec="artexpc"><h2 class="sec-h slot-h">이 조문 관련 법령해석례 <small>법제처 · 국가법령정보센터에서 열립니다</small> <span class="sec-n"></span><span class="slot-st">찾는 중</span></h2><div class="list law-list"></div></section>`);
      }
      const tail = art.art === '전문' ? '전문' : `제${art.art}조${art.sub ? '의' + art.sub : ''}${art.para ? `제${art.para}항` : ''}`;
      const names = art.law === '헌법' ? ['헌법', '대한민국헌법'] : [art.law.replace(/\s+/g, '')];
      mineSec(box, names.flatMap((nm) => [nm + tail, '「' + nm + '」' + tail]), q, live, null, undefined, art);
      shown();
      if (num && watchOf(art)) watchCounts(art).then((c) => { if (live()) watchSeen(art, c); }, () => {});   // (opened: what is new is seen)
      if (num) artInterps($('[data-sec="artexpc"]', box), law, art, live);
    });
    return;
  }
  const key = laws.lawKey(q), named = key ? null : await laws.lawOf(q).catch(() => null);
  if (!live()) return;
  if (key || named || lawish(q)) {
    // the law itself (a name the index does not hold is asked of 법제처: a law too new for the index, a rule); if none has that
    // name, the laws whose names come close. Under it its bills' line and its cases; then what comes later (국회입법조사처,
    // 행정규칙 · 자치법규) below those
    box.innerHTML = '<div class="whole-sec slot-art"></div><div class="bill-at"></div><div class="x-cases"></div><section class="nr-sec" hidden></section>';
    lawWhole($('.whole-sec', box), key || (named ? named.name : q), live).then((law) => {
      clearTimeout(wait);
      if (!live()) return;
      if (!law) { if ($('.whole-sec', box).dataset.err === 'repealed') casesLink($('.x-cases', box), q, null, live); else lawNamesSec(box, q, live, true); shown(); return; }
      const ren = named && named.was ? renamedNote(laws.oldLaw(q)) : '', h = ren && $('.whole-sec .lc-h', box);
      if (h) h.insertAdjacentHTML('afterend', ren);
      billLine($('.bill-at', box), law, null, live);
      casesLink($('.x-cases', box), key ? q : law.full, null, live, law);
      shown();
      // 국회입법조사처's reports that name this law in their titles (the law itself, not its 시행령 or 규칙)
      if (!/(?:시행령|시행규칙)$/.test(law.full)) import('./nars.js?v=617055b587').then((m) => m.lawSection($('.nr-sec', box), law.full, { upload, toast, live, aliases: laws.lawAliases(law.full), mine: (t) => shelfTitles().has(papers.norm(papers.mainTitle(t))) }), () => 0);
      if (key !== '헌법') ruleSecs(box, law.full.replace(/\s*(?:시행령|시행규칙)$/, ''), live);
    });
    return;
  }
  clearTimeout(wait);
  lawNamesSec(box, q, live).then(shown, shown);
}
// 법령 asked a law's name or words: the 행정규칙 (훈령·예규·고시 …) and 자치법규 (조례·규칙) whose names hold them, from
// 법제처's lists. Quiet: a section shows only once it has rows (none, or 법제처 not answering, leaves nothing behind)
function ruleSecs(box, q, live) {
  for (const [kind, title, ask] of [['admrul', '행정규칙 <small>훈령 · 예규 · 고시 등</small>', (pg) => moleg.rules(q, pg)],
    ['ordin', '자치법규 <small>조례 · 규칙</small>', (pg) => moleg.ordins(q, pg)]]) {
    const sec = el('section', 'mo-sec', `<h2 class="sec-h">${title} <span class="sec-n"></span></h2><div class="list law-list"></div>`);
    sec.dataset.sec = kind; sec.hidden = true;
    box.appendChild(sec);
    fillSec(box, kind, ask, live).then((n) => { if (n > 0 && live()) sec.hidden = false; });
  }
}
// under an article (법령): 법제처's interpretations of it — its law's list by name, those whose 안건명 cite this article
// (제60조, not 제60조의2; not another law's 제60조 named in the same 안건명); quiet like the rules above
async function artInterps(sec, law, a, live) {
  if (!sec || laws.lawKey(law.full) === '헌법') return;   // (법제처 does not interpret the constitution)
  let r;
  try { r = await moleg.articleInterps(law.full, a.art, a.sub); }
  catch (e) { if (live() && sec.isConnected) slotState(sec, 0, offline(e) ? unreached('찾을 수 있습니다', '찾아 보세요') : '지금은 법제처 자료에 닿지 않습니다'); return; }
  if (!live() || !sec.isConnected) return;
  if (!r.total) { slotState(sec, 0, '없음'); return; }
  const page = (k) => r.rows.slice(k * 10, k * 10 + 10).map(lawRow.expc).join('');
  const list = $('.law-list', sec);
  setText($('.sec-n', sec), `${r.total}건`);
  list.innerHTML = page(0) + (r.of > r.read ? `<p class="law-note faint">이 법령의 해석례 ${r.of.toLocaleString()}건 가운데 ${r.read}건에서 찾았습니다</p>` : '');
  slotState(sec, r.total);
  if (slotBelow(sec)) slotFold(sec, `${r.total}건`);   // (late, and the shelf's papers are under it: behind its head)
  let k = 0;
  const more = () => {
    if ((k + 1) * 10 >= r.rows.length) return;
    const note = list.querySelector(':scope > .law-note');
    const b = el('button', 'more'); b.type = 'button'; b.textContent = `더 보기 · ${(k + 1) * 10} / ${r.total}`;
    list.insertBefore(b, note);
    b.onclick = () => { b.remove(); k++; list.insertBefore(document.createRange().createContextualFragment(page(k)), note); more(); };
  };
  more();
}
// words that are no law's name: the laws whose names hold them, each one tap away, and the same words in 판례
function currentLawRows(d) {
  const rows = d?.LawSearch?.law;
  return (Array.isArray(rows) ? rows : rows ? [rows] : []).filter(x => typeof x?.법령명한글 === 'string' && x.법령명한글.trim() && x.현행연혁코드 !== '연혁');
}
async function lawNamesSec(box, q, live, close) {
  // (the dictionary's terms are asked at once with the names: those that come within 600 ms are drawn with the section, in
  // their place above it; a later answer goes under it, so nothing already on screen is pushed down)
  const termsP = moleg.terms(q).catch(() => []);
  // (and the articles that say what the word means — 공직선거법 제58조 제1항 for 선거운동: laws.defines, from the records worked
  // out beforehand, a moment — drawn with the section, above its list)
  const defsP = typeof laws.defines === 'function' && !close ? laws.defines(q).catch(() => []) : Promise.resolve([]);
  let early = null; termsP.then((ts) => { if (early === null) early = ts; });
  const names = await laws.lawNames(q, 30, research.PREFER).catch(() => []);
  if (!live()) return;
  if (early === null) await Promise.race([termsP, new Promise((ok) => setTimeout(ok, 600))]);
  const defs = await Promise.race([defsP, new Promise((ok) => setTimeout(() => ok([]), 400))]);
  if (!live()) return;
  const row = (x) => `<button type="button" class="lrow" data-lq="${esc(x.name)}"><b>${esc(x.name)}</b><span>${esc([x.name === '대한민국헌법' ? '헌법' : x.kind || '법률', x.also ? '약칭 ' + x.also : ''].filter(Boolean).join(' · '))}</span></button>`;
  const sec = el('section', 'law-sec names-sec');
  const defRow = (d) => { const lab = `${d.law} 제${d.art}조${d.sub ? '의' + d.sub : ''}${d.para ? ` 제${d.para}항` : ''}`; return `<button type="button" class="lrow def-row" data-lq="${esc(lab)}"><b>${esc(lab)}</b><span>${esc(String(d.sentence || '').replace(/^[①-⑳]\s*/, ''))}</span></button>`; };
  const defsHtml = defs && defs.length ? `<h2 class="sec-h">‘${esc(q)}’의 뜻을 정한 조문 <span class="sec-n">${defs.length}개</span></h2><div class="list law-list def-list">${defs.map(defRow).join('')}</div>` : '';
  sec.innerHTML = defsHtml + (names.length
    ? `<h2 class="sec-h">${close ? '비슷한 이름의 법령' : '이름으로 찾은 법령'} <span class="sec-n">${names.length >= 30 ? '30개 넘게' : names.length + '개'}</span></h2><div class="list law-list">${names.map(row).join('')}</div>`
    : close ? '' : `<p class="none">‘${esc(q)}’ — 이 낱말이 이름에 든 법령은 없습니다</p>`)
    + `<p class="law-note x-also"><button type="button" class="law-eg" data-cq="${esc(q)}">판례에서 ‘${esc(q)}’ 찾기</button></p>`;
  box.appendChild(sec);
  if ((close || !names.length) && q.trim().length >= 2 && q.length <= 200 && navigator.onLine !== false) {
    const official = el('div', 'law-note');
    sec.appendChild(official);
    const link = (name, url) => {
      const a = document.createElement('a');
      a.href = url; a.textContent = name; a.target = '_blank'; a.rel = 'noopener noreferrer';
      a.className = 'law-eg'; return a;
    };
    official.append(link('국가법령정보센터에서 검색', laws.lawGoKr.search(q)));
    api.lawSearch({ target: 'law', query: q, display: '20' }).then(d => {
      if (!live() || !official.isConnected) return;
      const found = [...new Set(currentLawRows(d).map(x => x.법령명한글))];
      if (!found.length) return;
      sec.querySelector('.none')?.remove();
      const list = el('div', 'list law-list');
      for (const name of found) {
        const a = link(name, laws.lawGoKr.law(name)); a.className = 'lrow';
        list.appendChild(a);
      }
      official.before(el('h2','sec-h', '국가법령정보센터 원문'), list);
    }).catch(() => {});
  }
  // a term 법제처's dictionary of legal terms has (the words themselves, not a term that merely holds them): one quiet line
  // above, each opening its definitions at 국가법령정보센터
  const termLine = (ts) => {
    const name = (t) => { const m = /^(.*?)\s*\(([^()]*)\)\s*$/.exec(t.name); return m ? `${esc(m[1])} <small>(${esc(m[2])})</small>` : esc(t.name); };   // (the law that defines it, quiet)
    return el('p', 'mo-term', `<b>용어</b> ${ts.map((t) => `<a href="${esc(moleg.page.lstrm(t.id))}" target="_blank" rel="noopener">${name(t)}</a>`).join('<span aria-hidden="true"> · </span>')}<small>법령용어사전 · 국가법령정보센터</small>`);
  };
  if (early && early.length) sec.before(termLine(early));
  else if (early === null) termsP.then((ts) => { if (ts.length && live() && sec.isConnected) sec.appendChild(termLine(ts)); });
  ruleSecs(box, q, live);
}
// a law's own name asked of the courts' index: only the judgments that hold all of it (the similar ones, holding a few of
// its words — '…처벌등에관한법률위반' for another 처벌 법률 — are not about this law)
const exactOnly = (r) => (r && r.exact != null ? { ...r, rows: r.rows.filter((x) => !x.near), total: r.exact } : r);
// under a law or an article (법령): what 판례 holds on it, counted, one tap away
function casesLink(at, q, art, live, law) {
  if (!at) return;
  at.innerHTML = `<button type="button" class="x-go" data-cq="${esc(q)}"><span><b>${art ? '이 조문의 판례' : '이 법령의 판례'}</b><small class="x-n">헌재 결정 · 법원 판결</small></span><i aria-hidden="true">›</i></button>`;
  const n = $('.x-n', at), asks = [];
  if (art) {
    const own = !!laws.LAWS[art.law], ref = art.art === '전문' ? '헌법 전문' : `${art.law} ${laws.artLabel(art)}${art.para ? ` 제${art.para}항` : ''}`;
    const fullP = art.law === '헌법' ? Promise.resolve('헌법') : laws.lawOf(art.law).then((x) => (x && x.name) || art.law, () => art.law);
    // (every name the law had: an old name is asked as it is, so a 전부개정's old article counts what became of it — the same
    // answers 판례 then shows, kept)
    const askedP = laws.oldLaw(art.law) ? Promise.resolve(art.law) : fullP;
    asks.push([own ? '헌재 결정요지' : '헌재 결정', own ? cases.byHolding(ref, 1) : askedP.then((nm) => (typeof cases.byLawAll === 'function' ? cases.byLawAll(nm, art.art, art.para, 1) : cases.byLaw(nm, art.art, art.para, 1)))]);
    if (typeof art.art === 'number') asks.push(['법원 판결', askedP.then((nm) => (typeof precq.citingAll === 'function' ? precq.citingAll(nm, art.art, art.sub, 1) : precq.citing(nm, art.art, art.sub, 1)))]);
  } else if (law) {
    if (laws.lawKey(law.full) !== '헌법') asks.push(['헌재 결정', cases.byLaw(law.full, 0, 0, 1)]);
    asks.push(['법원 판결', precq.search(law.full, 1).then(exactOnly)]);
  }
  Promise.allSettled(asks.map((a) => a[1])).then((rs) => {
    if (!live() || !at.isConnected) return;
    const parts = rs.map((r, i) => (r.status === 'fulfilled' && r.value ? `${asks[i][0]} ${Number((r.value.exact ?? r.value.total) || 0).toLocaleString()}건` : '')).filter(Boolean);
    if (parts.length) n.textContent = parts.join(' · ');
  });
}
// the shelf's papers that cite what was looked up, right under it
// (art: an article, found where the papers cite it however they write it — pageHits' articleFinder)
function mineSec(box, keys, q, live, after, says = '편이 인용', art = null, quiet = false) {
  // (a place of its own from the start — its head says how far the reading has come — and its rows added under it; none found:
  // one line says so. quiet: shown only when there are some, as on 논문 찾기)
  const sec = el('section', 'mine-sec' + (quiet ? '' : ' slot is-wait'), `<h2 class="sec-h${quiet ? '' : ' slot-h'}">내 책장에서 <span class="sec-n"></span>${quiet ? '' : '<span class="slot-st">찾는 중</span>'}</h2><div class="list mine-list"></div>`);
  if (quiet) sec.hidden = true;
  if (after) after.after(sec); else box.appendChild(sec);
  const list = $('.mine-list', sec), n = $('.sec-n', sec), st = $('.slot-st', sec);
  let fin = null; const out = new Promise((ok) => { fin = ok; });   // (what was found, once every paper is read)
  pageHits(keys.map((k) => k.toLowerCase()), live, (results, done, all) => {
    if (done === all && fin) { const f = fin; fin = null; setTimeout(() => f(results.slice()), 0); }
    if (quiet) { const hide = !results.length && done === all; if (sec.hidden !== hide) sec.hidden = hide; }
    patchList(list, results.slice(0, 40), (r) => r.f.id, (r) => fileRow(r.f, snipsHtml(r, q)));
    setText(n, results.length && done === all ? `${results.length}${says}` : '');
    if (quiet) setText(n, done < all ? `찾는 중 ${done}/${all}` : results.length ? `${results.length}${says}` : '');
    else if (done < all) setText(st, `찾는 중 ${done}/${all}`);
    else slotState(sec, results.length, all ? `${all}편에는 인용한 곳이 없습니다` : '본문을 읽은 논문이 아직 없습니다');
    lazyThumbs();
  }, art).catch(() => {}).finally(() => { if (fin) fin([]); });
  return out;
}
// the recent asks of each screen, kept on this device (from when 판례 and 법령 were one screen: each to the screen that answers it)
async function loadRecent() {
  if (lawRecent && caseRecent) return;
  const [l, c] = await Promise.all([store.get('kv', 'lawRecent').catch(() => null), store.get('kv', 'caseRecent').catch(() => null)]);
  if (lawRecent && caseRecent) return;
  lawRecent = Array.isArray(l) ? l : [];
  if (Array.isArray(c)) { caseRecent = c; return; }
  caseRecent = lawRecent.filter((x) => !lawish(x)); lawRecent = lawRecent.filter(lawish);
  store.put('kv', 'caseRecent', caseRecent).catch(() => {}); store.put('kv', 'lawRecent', lawRecent).catch(() => {});
}
function rememberLaw(q, mode) {   // kept once the question has stood a moment (not every half-typed word)
  clearTimeout(S.lawRemT);
  S.lawRemT = setTimeout(async () => {
    if (!q || S.view.kind !== mode || lawQ().trim() !== q || otherKind(mode, q)) return;
    await loadRecent();
    if (mode === 'cases') { caseRecent = [q, ...caseRecent.filter((x) => x !== q)].slice(0, 8); store.put('kv', 'caseRecent', caseRecent).catch(() => {}); }
    else { lawRecent = [q, ...lawRecent.filter((x) => x !== q)].slice(0, 8); store.put('kv', 'lawRecent', lawRecent).catch(() => {}); }
  }, 1500);
}
const lawRow = {
  // (the court's name without its spaces: '서울 고등법원', '대구지법 안동지원 영주시법원' are read as one court name)
  // (a row the index calls 전원합의체 tells the judgment's sheet so too, where its text cannot tell: laws.markEnbanc; the word
  // in the row is set right by courtSnips once the judgment is read — a 소부's signature outweighs the index)
  court: (r) => (r.enbanc && /^대법원$/.test(String(r.court || '').replace(/\s+/g, '')) && laws.markEnbanc(String(r.no).replace(/_.*$/, '')), `<button type="button" class="lrow pq-row" data-court-open="${esc(laws.courtRef({court:r.court.replace(/\s+/g, ''),no:String(r.no).replace(/_.*$/, ''),date:laws.courtDate(r.date)}))}"><b>${esc(r.name || r.no)}</b><span>${esc([r.court, r.date ? r.date + (/^\d{2,4}(?:마|그|스|브|카|모|로|초|라|느|무|루|아|즈)/.test(r.no) ? '자' : ' 선고') : '', r.nos || r.no].filter(Boolean).join(' '))}<span class="pq-eb">${r.enbanc ? ' 전원합의체' : ''}</span>${r.cat ?` · ${esc(r.cat)}` : ''}${r.oldName ? ` · <span class="cs-was">구 ${esc(r.oldName)}</span>` : ''}</span><span class="pq-snip" data-snip="${esc(laws.courtRef({court:r.court.replace(/\s+/g, ''),no:String(r.no).replace(/_.*$/, ''),date:laws.courtDate(r.date)}))}" data-at="${r.at || ''}"></span></button>`),
  name: (r) => caseRow(r.no, r.name, [r.no, r.date, r.court], r.result, '', r),
  panel: (r) => caseRow(r.no, r.name, [r.no, r.date, r.court], r.result, '', r),
  // (a decision found only under a name the law had before: its article as it was named then — 구 공직선거및선거부정방지법 …)
  law: (r) => caseRow(r.no, r.name, [r.no, r.date, r.oldName && r.target && !/^구\s/.test(r.target) ? '구 ' + r.target : r.target], r.result, r.order, r),
  // (its common name before its name only when it is another name: 'UCC 사전선거운동 금지 사건' twice says it once; a field
  // written twice by a merge of two lists is said once too)
  leading: (r) => caseRow(r.no, leadTitle(r), [r.no, r.date, onceEach(r.area)], '', '', r),
  // (a holding is opened by its heading and its own title — the heading alone opens its first: cases.holding)
  holding: (r) => {
    const parts = String(r.path || '').split('>').map((x) => x.trim()).filter(Boolean);
    const law = /^기타 법령편/.test(r.path || '') && parts.length > 1 ? parts[parts.length - 1] : '';
    const head = law && !r.title.includes(law) ? `${law} ${r.title}` : r.title;
    // (the decision it comes from — 사건번호 · 선고일 — read from the digest once the row is in view: its line is held from the start)
    return `<button type="button" class="lrow ho-row" data-holding="${esc(r.seq)}" data-title="${esc(r.title)}"${r.q ? ` data-q="${esc(r.q)}"` : ''}><b>${esc(head)}</b><span>${esc(law ? '심판대상 · ' + parts.slice(1, -1).filter((x) => !/^</.test(x)).join(' > ') : r.path)}</span><span class="ho-cite">&nbsp;</span></button>`;
  },
  // 법제처's lists: a list is all the service gives, so each row opens its own page at 국가법령정보센터
  expc: (r) => moRow(moleg.page.expc, r.seq, r.title, [r.no ? `안건번호 ${r.no}` : '', r.asker ? `질의 ${r.asker}` : '', r.date ? `${r.date} 회신${r.by && r.by !== '법제처' ? ` (${r.by})` : ''}` : '']),
  // (one in force opens its text here, from the public mirrors: ruleSheet; one no longer in force, at 국가법령정보센터)
  admrul: (r) => ruleRow('admrul', r, moRow(moleg.page.admrul, r.seq, r.name, [r.kind, r.date ? `${r.date} 발령${r.no ? ` 제${r.no}호` : ''}` : '', r.dept, r.now])),
  ordin: (r) => ruleRow('ordin', r, moRow(moleg.page.ordin, r.seq, r.name, [r.org, r.kind, r.date ? `${r.date} 공포` : '', r.past ? '연혁 · 폐지' : ''])),   // (moleg puts the ones no longer in force last, past)
};
const tightW = (x) => String(x || '').replace(/[\s·ㆍ.,'"‘’“”「」『』()]/g, '');
const leadTitle = (r) => {
  const name = String(r.name || ''), nicks = [...new Set(String(r.nick || '').split(' · ').map((x) => x.trim()).filter((x) => x && tightW(x) !== tightW(name) && !tightW(name).includes(tightW(x))))];
  return nicks.length ? `${nicks.join(' · ')} · ${name}` : name;
};
// 'A · B · A · B' → 'A · B' (a value that holds ' · ' itself, as 정치 · 선거관계에 관한 결정 does, said once)
const onceEach = (t) => {
  const s = String(t || '').trim();
  if (!s) return '';
  const parts = s.split(' · ');
  for (let k = 1; k <= parts.length / 2; k++) {
    if (parts.length % k) continue;
    const unit = parts.slice(0, k).join(' · ');
    if (parts.every((p, i) => p === parts[i % k])) return unit;
  }
  return s;
};
// a 행정규칙 or 자치법규 whose text the app can read: the same row, a button that opens it (the rows on screen: ruleRows)
const ruleRows = new Map();
function ruleRow(t, r, link) {
  if (!rules.readable(t, r)) return link;
  const key = `${t}:${r.id || r.seq}`;
  ruleRows.set(key, r);
  if (ruleRows.size > 400) ruleRows.delete(ruleRows.keys().next().value);
  return link.replace(/^<a class="lrow mo-row" href="[^"]*" target="_blank" rel="noopener">([\s\S]*)<\/a>$/, `<button type="button" class="lrow mo-row rl-row" data-rule="${esc(key)}">$1</button>`);
}
const moRow = (url, seq, title, meta) => {
  const m = esc(meta.filter(Boolean).join(' · '));
  return seq ? `<a class="lrow mo-row" href="${url(seq)}" target="_blank" rel="noopener"><b>${esc(title)}</b><span>${m}</span></a>` : `<div class="lrow mo-row"><b>${esc(title)}</b><span>${m}</span></div>`;
};
// under each judgment found, its 판시사항 (or 판결요지) at the words asked, marked: read from the judgment itself, three at a time
async function courtSnips(list, q, live) {
  const ws = precq.words(q).filter((w) => w.length > 1);
  const todo = [...list.querySelectorAll('.pq-snip:not([data-done])')];
  todo.forEach((x) => { x.dataset.done = '1'; });
  let i = 0;
  const one = async () => {
    while (i < todo.length && live()) {
      const x = todo[i++];
      try {
        const d = await laws.courtCase(x.dataset.snip);
        // (전원합의체 as the judgment itself reads, so the row says what its sheet and 인용 복사 will)
        const eb = d && x.isConnected && x.parentNode.querySelector('.pq-eb');
        if (eb) eb.textContent = d.enbanc ? ' 전원합의체' : '';
        // where the words were found: the 판결요지 when only it has them, else the 판시사항
        const t = d && (x.dataset.at === 'summary' ? d.summary || d.points : d.points || d.summary);
        if (t && x.isConnected) { x.innerHTML = (x.dataset.at === 'summary' ? '<em class="pq-at">판결요지</em> ' : '') + snipAt(t, ws); x.classList.add('on'); }
      } catch (e) { /* the row stays as it is */ }
    }
  };
  await Promise.all([one(), one(), one()]);
}
// under each holding of the digest found, the decision it comes from ('2004헌마554 · 2004. 10. 21.', and how many more): read
// from the digest (cases.holding, kept on this device) for the rows that come into view, two at a time
let hoIO = null;
const hoQueue = [];
let hoBusy = 0;
function holdingCites(list, live) {
  if (!hoIO) hoIO = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { hoIO.unobserve(e.target); hoQueue.push(e.target); hoPump(); } }, { rootMargin: '120px' });
  for (const r of list.querySelectorAll('.ho-row:not([data-hc])')) { r.dataset.hc = '1'; r._live = live; hoIO.observe(r); }
}
function hoPump() {
  while (hoBusy < 2 && hoQueue.length) {
    const r = hoQueue.shift();
    if (!r.isConnected || (r._live && !r._live())) continue;
    hoBusy++;
    cases.holding(r.dataset.holding, r.dataset.title, r.dataset.q || '').then((h) => {
      const x = r.querySelector('.ho-cite'); if (!x || !r.isConnected) return;
      const picked = (h && (h.pick && h.pick.length ? h.pick : h.same)) || [];
      const cites = [], seen = new Set();
      for (const p of picked) for (const c of p.cites || []) if (!seen.has(c.no)) { seen.add(c.no); cites.push(c); }
      if (!cites.length) for (const p of picked) for (const no of p.nos || []) if (!seen.has(no)) { seen.add(no); cites.push({ no, date: '' }); }
      if (!cites.length) return;
      cites.sort((a, b) => String(a.day || '9').localeCompare(String(b.day || '9')));   // (the first decision that held it)
      const c = cites[0];
      x.textContent = [c.no + (c.joined ? '등' : ''), c.date ? c.date + ' 결정' : ''].filter(Boolean).join(' · ') + (cites.length > 1 ? ` 외 ${cites.length - 1}건` : '');
      x.classList.add('on');
    }, () => {}).finally(() => { hoBusy--; hoPump(); });
  }
}
// a word is found across the spaces and marks a judgment puts in it ('소의이익' in '소의 이익', '재량권일탈' in '재량권 일탈·남용'),
// as the index of judgments by their words reads them
const GAP = '[^0-9A-Za-z\\u3131-\\u318E\\uAC00-\\uD7A3\\u3400-\\u4DBF\\u4E00-\\u9FFF\\uF900-\\uFAFF]{0,3}';
const loose = (w, flags) => new RegExp([...w].map((ch) => ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join(GAP), flags);
function snipAt(text, ws) {
  const flat = String(text).replace(/\s+/g, ' ').replace(/^[\[［]\d+[\]］]\s*/, '').trim();
  let at = -1;
  for (const w of ws) { const m = loose(w, 'i').exec(flat); if (m && (at < 0 || m.index < at)) at = m.index; }
  let start = at > 60 ? flat.lastIndexOf(' ', at - 40) + 1 : 0;
  if (start < 0) start = 0;
  const piece = (start ? '… ' : '') + flat.slice(start, start + 150) + (flat.length > start + 150 ? ' …' : '');
  let html = esc(piece);
  for (const w of ws) html = html.replace(loose(esc(w), 'gi'), (m) => `<mark>${m}</mark>`);
  return html;
}
// a decision's line. hint: what the line knows of it (its name, day, field, common name, 주요판례 card) — its sheet looks it up
// by these too when its number finds nothing, and shows them then
function caseRow(no, name, meta, result, order, hint = {}) {
  if (!no) return '';
  const h = ['name', 'date', 'area', 'nick', 'seq', 'joined'].map((k) => (hint[k] ? ` data-c${k}="${esc(hint[k])}"` : '')).join('');
  return `<button type="button" class="lrow" data-case-open="${esc(no)}"${h}><b>${esc(name || no)}</b><span>${meta.filter(Boolean).map(esc).join(' · ')}${result ? ` · <em>${esc(result)}</em>` : ''}</span>${order ? `<span class="lr-o">${esc(order.split('\n')[0])}</span>` : ''}</button>`;
}
const hintOf = (el) => (el ? { name: el.dataset.cname || '', date: el.dataset.cdate || '', area: el.dataset.carea || '', nick: el.dataset.cnick || '', seq: el.dataset.cseq || '', joined: el.dataset.cjoined === 'true' } : {});   // (joined: its line wrote '2012헌마190등(병합)': cited with 등 even when its decision cannot be read)
// a section of answers that keeps its place (.slot): its one-line head — title, count, state — is there from the start
function lawSec(kind, title) { return `<section class="law-sec slot is-wait" data-sec="${kind}"><h2 class="sec-h slot-h">${title} <span class="sec-n"></span><span class="slot-st">찾는 중</span></h2><div class="list law-list"></div></section>`; }
// its state once answered: rows (the head says how many), or none ('이 말로는 없음' — the section stays, one quiet line)
function slotState(sec, n, note = '', why = '') {
  if (sec.classList.contains('is-wait')) sec.classList.remove('is-wait');
  if (sec.classList.contains('is-empty') !== !n) sec.classList.toggle('is-empty', !n);
  const st = $('.slot-st', sec);
  if (st) { setText(st, n ? '' : note || '이 말로는 없음'); setAttr(st, 'title', why || null); }
}
// a late answer, with sections under it already drawn: the rows wait behind 'n건 ›' in the head (a tap opens them)
function slotFold(sec, label, open) {
  sec.classList.add('is-folded');
  const h = $('.slot-h', sec), n = $('.sec-n', sec);
  if (n && !n.textContent) n.textContent = label;   // (the count in the head; the button opens the rows)
  let b = h.querySelector('.slot-more');
  if (!b) { b = el('button', 'slot-more'); b.type = 'button'; h.appendChild(b); }
  b.textContent = '보기 ›'; b.setAttribute('aria-expanded', 'false');
  b.setAttribute('aria-label', `${label} 보기`);
  b.onclick = (e) => { e.stopPropagation(); sec.classList.remove('is-folded'); b.remove(); if (open) open(); };
}
const slotBelow = (sec) => { for (let n = sec.nextElementSibling; n; n = n.nextElementSibling) if (!n.hidden && n.matches('section, .x-cases, .mine-sec')) return true; return false; };
// one section of answers, a page at a time; resolves to how many there are in all. A slot keeps its place whatever comes
// (none: its head says so); another section (행정규칙 · 자치법규) is quiet, shown only once it has rows
async function fillSec(box, kind, ask, live, keep, page = 1) {
  const sec = $(`[data-sec="${kind}"]`, box); if (!sec) return 0;
  const list = $('.law-list', sec), n = $('.sec-n', sec), slot = sec.classList.contains('slot');
  try {
    const r = await ask(page);
    if (!live()) return 0;
    const late = slot && page === 1 && box._slots && box._slots.shown && slotBelow(sec) && box.querySelector('section.law-sec') !== sec;   // (answered after the screen was drawn; the first section — what was asked about — is never folded)
    if (page === 1) list.innerHTML = '';
    const more = list.querySelector('.more'); if (more) more.remove();
    if (!r.total && page === 1 && kind === 'court' && r.common) {
      if (slot) { slotState(sec, 0, '너무 흔한 낱말이라 이 말만으로는 찾지 않았습니다', '다른 말을 함께 넣어 보세요'); return 0; }
      list.innerHTML = '<p class="none">너무 흔한 낱말이라 법원 판결은 이 말만으로 찾지 않았습니다 · 다른 말을 함께 넣어 보세요</p>'; return 0;
    }
    if (!r.total && page === 1) { if (slot) slotState(sec, 0); else if (keep) list.innerHTML = '<p class="none">없습니다</p>'; else sec.hidden = true; return 0; }
    // (법원 판결: those holding every word first; then, when they are few, the similar ones — those holding the most of the
    // words — under one line saying so, once, also after 더 보기. The count says how many hold every word)
    const rows = r.rows.map(lawRow[kind]), near = kind === 'court' ? r.rows.findIndex((x) => x.near) : -1;
    if (near >= 0 && !list.querySelector('.pq-near')) rows.splice(near, 0, `<p class="none pq-near">${r.exact ? '여기부터 비슷한 판결 · 찾는 낱말이 많이 든 순서' : '모든 낱말이 든 판결은 없어 비슷한 판결을 보입니다'}</p>`);
    // (found word by word: said once, quietly, above the rows — and a word too common to sift by, said too)
    if (page === 1 && r.via === 'split' && r.total) {
      const ws = (r.words || []).join(' · '), lw = (r.loose || []).join(' · ');   // (several words too common: named one by one, not read as one phrase)
      rows.unshift(`<p class="none cs-split">낱말을 나눠 찾았습니다 · ${esc(ws)}${finalC(ws) ? '이' : '가'} 모두 든 결정${lw ? ` · ‘${esc(lw)}’${finalC(lw) ? '은' : '는'} 너무 많은 결정에 나와 그 말로는 거르지 않았습니다` : ''}</p>`);
    }
    if (page === 1 && r.timeline) rows.unshift(r.timeline);   // (the flow by year, drawn with the first rows: no shift)
    list.insertAdjacentHTML('beforeend', rows.join(''));
    const nearN = kind === 'court' && r.exact != null ? r.total - r.exact : 0;
    n.textContent = nearN > 0 ? `${r.exact ? `${r.exact.toLocaleString()}건 · ` : ''}비슷한 판결 ${nearN.toLocaleString()}건` : `${r.total.toLocaleString()}건`;
    if (slot && page === 1) { slotState(sec, r.total); if (late) slotFold(sec, `${(r.exact || r.total).toLocaleString()}건`, () => { if (kind === 'court') courtSnips(list, lawQ(), live); }); }
    // (the index of every two-letter piece leaves out only one-letter words and words with digits; an index built before it
    // left out the commonest words too, and says so)
    if (kind === 'court') { if (!sec.classList.contains('is-folded')) courtSnips(list, lawQ(), live); if (page === 1 && r.left && r.left.length) list.insertAdjacentHTML('afterbegin', `<p class="none pq-left">‘${esc(r.left.join(' '))}’은(는) ${r.left.every((w) => w.length < 2 || /\d/.test(w)) ? '한 글자이거나 숫자가 든 말이라 따로 찾지 않았습니다' : '너무 흔해 빼고 찾았습니다'}</p>`); }
    if (kind === 'holding') holdingCites(list, live);
    const shown = list.querySelectorAll('.lrow').length;
    if (shown < r.total && r.rows.length) {
      list.insertAdjacentHTML('beforeend', `<button type="button" class="more">더 보기 · ${shown} / ${r.total}</button>`);
      list.lastElementChild.onclick = (e) => { e.currentTarget.textContent = '불러오는 중…'; fillSec(box, kind, ask, live, keep, page + 1); };
    }
    return r.total;
  } catch (e) {
    if (!live()) return 0;
    const more = list.querySelector('.more');
    const mo = kind === 'expc' || kind === 'admrul' || kind === 'ordin';
    const why = offline(e) ? unreached('찾을 수 있습니다', '찾아 보세요') : kind === 'court' ? '지금은 판결 색인에 닿지 않습니다' : mo ? '지금은 법제처 자료에 닿지 않습니다' : '지금은 헌법재판소 자료에 닿지 않습니다';
    if (page > 1 && more) more.textContent = '불러오지 못했습니다 · 다시 누르기';   // the rows already shown stay
    else if (mo && e && e.code === 'no_key') { if (slot) slotState(sec, 0, '자료를 받을 수 없습니다'); else sec.hidden = true; }   // (a server without 법제처's key: nothing to show)
    else if (slot) slotState(sec, 0, why);
    else list.innerHTML = `<p class="none">${why}</p>`;
    return 0;
  }
}
const lawErr = (e) => (offline(e) ? unreached('볼 수 있습니다', '찾아 보세요') : e && e.code === 'nolaw' ? '그 이름의 법령을 찾지 못했습니다. 정식 이름이나 약칭으로 찾아 보세요' : e && e.code === 'repealed' ? `폐지된 법률입니다${goneText(e)}` : '지금은 불러오지 못했습니다. 잠시 뒤 다시 찾아 보세요');
// a repealed law: ' (1994. 3. 16. 폐지 · 뒤를 이은 법률: 공직선거법)' — what laws.lawText knows of it
const goneText = (e) => { const t = [e && e.date ? `${laws.dateText(String(e.date).replace(/-/g, ''))} 폐지` : '', e && e.now ? `뒤를 이은 법률: ${esc(e.now)}` : ''].filter(Boolean).join(' · '); return t ? ` (${t})` : ''; };
// a law asked by the name it had before (laws.oldLaw): '공직선거및선거부정방지법은 2005. 8. 4. 공직선거법으로 이름이 바뀌었습니다'
// (art: under one article, whose number a 전부개정 may have changed)
const finalC = (w) => { const c = String(w || '').charCodeAt(String(w || '').length - 1) - 0xac00; return c >= 0 && c < 11172 ? c % 28 : 0; };   // (받침: 0 none, 8 ㄹ)
function renamedNote(o, art) {
  if (!o || o.gone || !o.now) return '';
  const fin = finalC(o.now);
  const how = o.whole ? `${o.date} 전부개정되어 ${o.now}${fin ? '이' : '가'} 되었습니다${art ? ' · 조문 번호가 다를 수 있습니다' : ''}` : `${o.date} ${o.now}${fin && fin !== 8 ? '으로' : '로'} 이름이 바뀌었습니다`;
  return `<p class="lc-ahead lc-old lc-renamed">${esc(o.name)}${finalC(o.name) ? '은' : '는'} ${esc(how)}</p>`;
}
// a chapter's name, its own notes (<신설 2005.8.4>, <개정 …>) kept quiet beside it
const chTitle = (t) => { const m = /^(.*?)\s*(<[^<>]*>\s*)+$/.exec(t); return m ? `${esc(m[1])} <small>${esc(t.slice(m[1].length).trim())}</small>` : esc(t); };
// a coming amendment (or a text not yet in force) as the article and the law show it
const aheadNote = (law) => `<p class="lc-ahead">${esc(laws.dateText(law.rev))}부터 시행되는 조문입니다. 지금 시행 중인 조문은 <a href="${laws.lawGoKr.law(law.full)}" target="_blank" rel="noopener">국가법령정보센터</a>에서 확인하세요.</p>`;
function pendingNote(law, x) {
  if (!law.next) return '';
  const pend = laws.pendingArt(law, x);
  // (each article on its own day — law.next.when: the law's other days are other articles', not this one's)
  const later = law.later && law.later.length && !law.next.when ? ` 그 뒤 ${law.later.map((r) => laws.dateText(r)).join(', ')}에도 시행 예정 개정이 있습니다.` : '';
  if (!pend) return `<p class="lc-same">${esc(laws.dateText(law.next.rev))} 시행 예정 개정이 있으나 이 조문은 그대로입니다.${esc(later)}</p>`;
  if (!pend.art) return `<p class="lc-ahead">${esc(pend.date)}부터 이 조문은 없어집니다.</p>`;
  return `<details class="lc-next" open><summary>${esc(pend.date)}부터 이렇게 바뀝니다</summary><div class="lc-t">${diffParas(x, pend.art)}</div></details>${later ? `<p class="lc-same">${esc(later.trim())}</p>` : ''}`;
}
// the coming text, paragraph by paragraph: what it adds marked, what it drops struck through (신구 대비 in place)
const diffParas = (today, coming) => laws.pendingParas(today, coming).map((p) => (p.diff
  ? `<p class="chg">${p.diff.map(([k, t]) => (k === '=' ? esc(t) : k === '+' ? `<ins>${esc(t)}</ins>` : `<del>${esc(t)}</del>`)).join('')}</p>`
  : `<p>${cases.linkCases(p.text)}</p>`)).join('');
// an article of 헌법 or 헌법재판소법, the paragraph asked for picked out; the articles before and after one tap away
// old: { old, by } when the article was opened from a citation of its old text (a judgment's 구 …법(… 개정되기 전의 것)) —
// the card says above the text that it is today's, and leads to the article's 연혁 for the version meant
async function articleCard(box, a, live, old = null) {
  // (a place held for it: its quiet lines in the card's size, .slot-art — else one line)
  box.innerHTML = box.classList.contains('slot-art') ? '' : '<div class="law-card"><p class="none">조문을 불러오는 중…</p></div>';
  // (the 위헌·헌법불합치 band is drawn with the card when the list is at hand within a moment — not put in above the text later)
  const ucP = typeof laws.unconstList === 'function' ? Promise.resolve().then(() => laws.unconstList()).catch(() => null) : Promise.resolve(null);
  let law;
  try { law = await laws.lawText(a.law); } catch (e) { if (live()) box.innerHTML = e && /unregistered|nolaw|repealed/.test(e.code) ? lawLinkCard(a, e.code, e) : `<div class="law-card"><p class="none">${lawErr(e)}</p></div>`; return null; }
  if (!live()) return null;
  const context = old ? cases.caseLawNote(old.by, old.caseDate) : '';
  const contextHtml = context ? `<p class="law-note faint">${esc(context)}</p>` : '';
  if (a.art === '전문') {   // 헌법 전문: the preamble itself
    box.innerHTML = `<div class="law-card"><div class="lc-h"><b>헌법 전문</b><span>${esc(law.title || law.full)}</span></div>
      ${contextHtml}<div class="lc-t">${law.preamble ? `<p>${esc(law.preamble)}</p>` : '<p class="none">전문을 불러오지 못했습니다</p>'}</div>
      <div class="lc-acts"><button type="button" class="btn ghost small" data-lq="헌법 제1조">제1조 ›</button><span class="sp"></span><button type="button" class="btn ghost small lc-copy">복사</button><a class="btn ghost small" href="${laws.lawGoKr.law(law.full)}" target="_blank" rel="noopener">국가법령정보센터</a></div></div>`;
    $('.lc-copy', box).onclick = () => copyText(`대한민국헌법 전문\n${law.preamble || ''}`.trim());
    return law;
  }
  let x = laws.findArt(law, a.art, a.sub), coming = false;
  const name = a.law === '헌법' ? '헌법' : law.full;
  if (!x && law.next) { x = laws.findArt(law.next, a.art, a.sub); coming = !!x; }   // an article the coming amendment adds
  // (a 구법 article today's law no longer has: the citation is right, the text is gone — said so, with the versions compared)
  if (!x && old?.old) { box.innerHTML = `<div class="law-card">${contextHtml}<p class="lc-ahead lc-old">${esc(cases.oldBand(old.old, old.by, true))}</p><p class="none">${esc(law.full)}의 마지막 조문은 ${laws.artLabel(law.arts[law.arts.length - 1])}</p><div class="lc-acts"><a class="btn ghost small" href="${laws.lawGoKr.oldNew(law.full)}" target="_blank" rel="noopener">국가법령정보센터 신구법 비교</a></div></div>`; return law; }
  if (!x) { box.innerHTML = `<div class="law-card">${contextHtml}${renamedNote(laws.oldLaw(a.law), true)}<p class="none">${esc(law.full)}에서 그 조문을 찾지 못했습니다 · 마지막 조문은 ${laws.artLabel(law.arts[law.arts.length - 1])}</p>${context ? `<div class="lc-acts"><a class="btn ghost small" href="${laws.lawGoKr.oldNew(law.full)}" target="_blank" rel="noopener">국가법령정보센터 신구법 비교</a></div>` : ''}</div>`; return law; }
  const list = coming ? law.next.arts : law.arts, i = list.indexOf(x), prev = list[i - 1], next = list[i + 1];
  const ps = laws.paras(x), pick = a.para && ps[a.para - 1] ? a.para : 0;
  const go = (y, text) => `<button type="button" class="btn ghost small" data-lq="${esc(name + ' ' + laws.artLabel(y))}">${text}</button>`;
  const uc = await Promise.race([ucP, new Promise((ok) => setTimeout(() => ok(null), 600))]);
  if (!live()) return null;
  let band = '';
  try { band = uc && uc.idx && typeof laws.ucArticleBand === 'function' ? laws.ucArticleBand(uc.idx, law.full, x.art, x.sub) : ''; } catch (e) { band = ''; }
  box.innerHTML = `<div class="law-card"${uc && uc.idx ? ' data-vb=""' : ''}>
    <div class="lc-h"><b>${esc(name)} ${laws.artLabel(x)}${x.title ? `<span class="lc-tt">(${esc(x.title)})</span>` : ''}</b><span>${esc([String(x.chapter || '').replace(/\s*(?:<[^<>]*>\s*)+$/, ''), law.src ? law.title : ''].filter(Boolean).join(' · '))}</span></div>
    ${old?.old ? `${contextHtml}<p class="lc-ahead lc-old">${esc(cases.oldBand(old.old, old.by, false, coming || law.ahead ? 'upcoming' : 'current'))}<button type="button" class="law-eg lc-oldh" hidden>인용문 기준 연혁 보기</button></p>` : renamedNote(laws.oldLaw(a.law), true) + (context ? `<p class="law-note">${esc(context)} · ${coming || law.ahead ? '아래는 시행 예정 조문' : '아래는 현행 조회용 조문(저장본일 수 있음)'} <button type="button" class="law-eg lc-oldh" hidden>연혁 보기</button></p>` : '')}
    ${a.via === 'abbr' && typeof laws.foundAs === 'function' ? `<p class="law-note faint lc-via">‘${esc(a.law)}’ · ${esc(laws.foundAs(law.full))}</p>` : ''}
    ${law.ahead ? aheadNote(law) : coming ? `<p class="lc-ahead">${esc(typeof laws.comingDay === 'function' ? laws.comingDay(law, x) : laws.dateText(law.next.rev))}부터 시행되는 개정으로 새로 생기는 조문입니다.</p>` : ''}
    ${band}<div class="lc-t">${ps.map((t, k) => `<p class="${pick === k + 1 ? 'on' : ''}">${cases.linkCases(t)}</p>`).join('')}</div>
    ${coming || law.ahead ? '' : pendingNote(law, x)}
    <div class="lc-hist-at"></div>
    <div class="lc-acts">${prev ? go(prev, '‹ ' + laws.artLabel(prev)) : ''}<span class="sp"></span>${typeof x.art === 'number' && !coming ? '<button type="button" class="btn ghost small lc-watch" aria-pressed="false"></button>' : ''}<button type="button" class="btn ghost small lc-copy">복사</button><button type="button" class="btn ghost ev-add">근거 담기</button><a class="btn ghost small" href="${laws.lawGoKr.article(law.full, x.art, x.sub)}" target="_blank" rel="noopener">국가법령정보센터</a><span class="sp"></span>${next ? go(next, laws.artLabel(next) + ' ›') : ''}</div>
  </div>`;
  linkByl($('.lc-t', box), law.full);   // ('별표 23과 같다': the card's own law's 별표)
  const wb = $('.lc-watch', box);
  if (wb) { const wa = { law: a.law, art: x.art, sub: x.sub || 0, para: a.para || 0 }; watchBtn(wb, !!watchOf(wa)); wb.onclick = () => watchToggle(wa, wb); }
  const articleCitation = () => {
    const effective = coming ? (typeof laws.comingDay === 'function' ? laws.comingDay(law,x) : laws.dateText(law.next.rev))
      : law.rev ? laws.dateText(String(law.rev).replace(/-/g,'')) : '';
    const state = [coming || law.ahead ? '시행 예정 조문' : old ? '현행 조회용 조문' : '', effective ? (coming ? '조문 시행일 ' : '판본 시행일 ')+effective : '판본 시행일 미확인'].filter(Boolean).join(' · ');
    return `${law.full} ${laws.artLabel(x)}${pick ? ` 제${pick}항` : ''} (${state})`;
  };
  $('.lc-copy', box).onclick=()=>copyText(`${articleCitation()}\n${pick ? ps[pick-1] : x.text}`);
  $('.ev-add',box).onclick=()=>showEvidence({kind:'법령',title:name+' '+laws.artLabel(x),
    cite:articleCitation(),url:laws.lawGoKr.article(law.full,x.art,x.sub)});
  const hp = histSec($('.lc-hist-at', box), law, x, live);
  if (typeof labnext === 'function') labnext('lawCard', box, { law, x, old, live });   // LABNEXT-HOOK 2/7 (그때 조문 · 신구조문 대비)
  if (old?.old || context) oldHist(box, old?.old || '');
  // (its 연혁 line comes with the card when it is found within a moment: what goes under the card is put there after it)
  await Promise.race([hp, new Promise((ok) => setTimeout(ok, 500))]);
  return law;
}
/* An article of a law as it read before a 전부개정 (or before its law was repealed): today's article of the same number is
   another article, so it is never this card's body. The card says what happened ('2009. 2. 6. 전부개정 전 조문입니다'), shows
   the old text when the record has it (laws.versionAt, through laws.successor), the articles of today's law that took it over
   — the checked map first, then the likest by title and words — the way to 국가법령정보센터's 신구법 비교, and, folded, today's
   article of that number for what it is ('현행 제58조(다른 내용) 보기'). */
const dotDayOf = (t) => { const m = /((?:19|20)\d{2})\s*[.\-]\s*(\d{1,2})\s*[.\-]\s*(\d{1,2})/.exec(String(t || '')); return m ? `${m[1]}. ${Number(m[2])}. ${Number(m[3])}.` : ''; };
async function oldArticleCard(box, a, live, old, o) {
  box.innerHTML = box.classList.contains('slot-art') ? '' : '<div class="law-card"><p class="none">조문을 불러오는 중…</p></div>';
  const day = dotDayOf(old && old.old) || (o && o.gone ? dotDayOf(o.gone) : o ? o.date : '');
  const s = await laws.successor(a.law, a.art, day, {}).catch(() => null) || { whole: true, note: '', now: '', candidates: [] };
  if (!live()) return null;
  const now = s.now || (o && o.now) || (o ? '' : a.law), name = o ? o.name : a.law;
  const label = `구 ${name} ${laws.artLabel(a)}${a.para ? ` 제${a.para}항` : ''}`;
  const what = o && o.gone ? `${day} 폐지된 법률의 조문` : `${day ? day + ' ' : ''}전부개정 전 조문`;
  const oldT = s.old && s.old.text ? s.old : null;
  const ps = oldT ? laws.paras({ text: typeof laws.histText === 'function' ? laws.histText(oldT.text) : oldT.text }) : [];
  const pick = a.para && ps[a.para - 1] ? a.para : 0;
  const why = { map: '확인된 대응 조문', title: '제목이 같음', text: '내용이 비슷함', words: '낱말이 겹침', same: '같은 번호' };
  const cands = (s.candidates || []).filter((c) => c && c.law && typeof c.art === 'number');
  const cand = (c) => `<button type="button" class="lrow lc-succ" data-lq="${esc(`${c.law} 제${c.art}조${c.sub ? '의' + c.sub : ''}`)}"><b>${esc(c.law)} 제${c.art}조${c.sub ? '의' + c.sub : ''}${c.title ? ` <span class="lc-tt">(${esc(c.title)})</span>` : ''}</b><span>${esc(why[c.why] || (c.score >= 1 ? '확인된 대응 조문' : '비슷한 조문'))}</span></button>`;
  const cmp = now ? `<a class="btn ghost small" href="${laws.lawGoKr.oldNew(now)}" target="_blank" rel="noopener">국가법령정보센터 신구법 비교</a>` : `<a class="btn ghost small" href="${laws.lawGoKr.search(name)}" target="_blank" rel="noopener">국가법령정보센터에서 검색</a>`;
  const same = now && !(o && o.gone && !s.candidates.length) ? `<details class="lc-cur"><summary>현행 ${esc(now)} ${laws.artLabel(a)}(다른 내용) 보기</summary><div class="lc-cur-in"><p class="none">불러오는 중…</p></div></details>` : '';
  const context = old ? cases.caseLawNote(old.by, old.caseDate) : '';
  box.innerHTML = `<div class="law-card lc-oldart">
    <div class="lc-h"><b>${esc(label)}</b><span>${esc(what)}</span></div>
    ${context ? `<p class="law-note faint">${esc(context)}</p>` : ''}
    <p class="lc-ahead lc-old">${esc(s.note || `${what}입니다. 같은 번호의 현행 조문은 다른 조문입니다.`)}</p>
    ${ps.length ? `<div class="lc-t">${ps.map((t, k) => `<p class="${pick === k + 1 ? 'on' : ''}">${cases.linkCases(t)}</p>`).join('')}</div><p class="law-note faint">${esc([oldT.d ? `${histDate(oldT.d)} 공포된 판` : '그때의 판', 'legalize-kr의 기록'].join(' · '))}</p>`
      : `<p class="law-note">그때 조문의 글은 이 앱의 기록에 없습니다 · 국가법령정보센터의 신구법 비교나 연혁에서 볼 수 있습니다</p>`}
    <h4 class="lc-sub">이 조문을 이어받은 현행 조문${cands.some((c) => c.score >= 1) ? '' : '(후보)'}</h4>
    ${cands.length ? `<div class="list law-list lc-succs">${cands.map(cand).join('')}</div>` : '<p class="none">이어받은 현행 조문을 찾지 못했습니다 · 신구법 비교에서 확인해 보세요</p>'}
    ${same}
    <div class="lc-acts">${cmp}<span class="sp"></span>${ps.length ? '<button type="button" class="btn ghost small lc-copy">복사</button><button type="button" class="btn ghost ev-add">근거 담기</button>' : ''}</div>
  </div>`;
  const cp = $('.lc-copy', box);
  if (cp) $('.ev-add',box).onclick=()=>showEvidence({kind:'법령',title:label,cite:label+' ('+what+')',url:now?laws.lawGoKr.oldNew(now):''});
  if (cp) cp.onclick = () => copyText(`${label} (${what})\n${pick ? ps[pick - 1] : ps.join('\n')}`);
  const det = $('.lc-cur', box);
  if (det) det.addEventListener('toggle', async () => {
    const inn = $('.lc-cur-in', det); if (!det.open || inn.dataset.done) return; inn.dataset.done = '1';
    try {
      const law = await laws.lawText(now), x = laws.findArt(law, a.art, a.sub);
      inn.innerHTML = x ? `<p class="law-note faint">지금의 ${esc(law.full)} ${laws.artLabel(x)}${x.title ? `(${esc(x.title)})` : ''} — 위 조문과는 다른 조문입니다</p><div class="lc-t">${laws.paras(x).map((t) => `<p>${cases.linkCases(t)}</p>`).join('')}</div><p><button type="button" class="law-eg" data-lq="${esc(law.full + ' ' + laws.artLabel(x))}">현행 조문으로 가기 ›</button></p>` : `<p class="none">${esc(law.full)}에는 지금 그 번호의 조문이 없습니다</p>`;
    } catch (e) { inn.innerHTML = `<p class="none">${lawErr(e)}</p>`; }
  });
  return null;
}
// the old-text band's way into the article's 연혁 (histSec): shown once the 연혁 fold is there; it opens the fold and, once
// its versions are drawn, the one the note means — for "2011. 3. 31. 개정 전" the newest before that day, for "… 개정된 것"
// the newest on or before it (the versions are newest first, each headed by its date)
function oldHist(box, note) {
  const b = $('.lc-oldh', box), det = $('.lc-hist', box);
  if (!b || !det) return;
  const show = () => { b.hidden = det.hidden || det.dataset.none === '1'; };   // (the fold that found no record: no way into it)
  new MutationObserver(show).observe(det, { attributes: true, attributeFilter: ['hidden', 'data-none'] });
  show();
  const dash = (t) => { const m = /((?:19|20)\d{2})\s*\.\s*(\d{1,2})\s*\.\s*(\d{1,2})/.exec(t || ''); return m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : ''; };
  // ("… 시행 전" dates the version by the day the change took effect: each version's 시행 day, said beside its date when it differs)
  const day = dash(note), before = / 전$/.test(note || ''), byEff = / 시행 전$/.test(note || '');
  b.onclick = () => {
    det.open = true;
    det.scrollIntoView({ block: 'start', behavior: 'smooth' });
    if (!day) return;
    const t0 = Date.now();
    const pick = () => {
      if (!det.isConnected) return;
      const vs = [...det.querySelectorAll('.hs-v')];
      if (!vs.length) { if (Date.now() - t0 < 15000) setTimeout(pick, 300); return; }
      const hit = vs.find((d) => {
        const at = byEff ? d.dataset.eff : dash(($('summary b', d) || {}).textContent);
        return at && (before ? at < day : at <= day);
      });
      if (hit) { hit.open = true; setTimeout(() => hit.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 60); }
    };
    pick();
  };
}
/* ---------- 조문 연혁 ---------- */
// On the article card, folded: when the article changed and how — newest first, each version's date, kind and number, and
// opened in place, its text then with what that amendment put in marked and what it took out struck through (the version
// just before it as the base). Worked out beforehand for the owner's laws (lawhist/); for any other law it is searched on this
// device only once the fold is opened, a few versions at a time (laws.artHistory).
const todayDash = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const histDate = (d) => laws.dateText(String(d || '').replace(/-/g, '')) || '날짜 미상';
const histNum = (e, type) => (e.no ? `${e.type || type || '법령'} 제${e.no}호` : '');
// why a search on the device stopped (the connection, GitHub's hourly allowance, or the mirror not answering)
const histErr = (h) => (h.err === 'offline' ? (noNet() ? '인터넷에 연결되면 이어서 찾을 수 있습니다' : '지금은 법령 기록에 닿지 않습니다 · 잠시 뒤 다시 찾아 보세요') : h.err === 'busy' ? '지금은 GitHub가 판 목록을 주지 않습니다 · 한 시간쯤 뒤 다시 찾아 보세요'
  : h.net ? '연결이 끊겨 지난 판을 다 읽지 못했습니다' : '지금은 지난 판을 읽지 못했습니다');
function histHead(e, type, shown) {
  const t = todayDash();
  const how = e.how === 'new' ? '신설' : e.how === 'start' ? '기록의 처음' : e.fresh ? '최근 개정' : '';
  const eff = e.eff ? (e.eff > t ? `<em class="hs-soon">${esc(histDate(e.eff))} 시행 예정</em>` : `<span class="hs-eff">${e.eff === e.d ? '공포일 시행' : esc(histDate(e.eff))+' 시행'}</span>`) : '<span class="hs-eff">시행일 미확인</span>';
  return `<b>공포일 ${esc(histDate(e.d))}</b><span>${esc([e.gone ? '조문이 빠짐' : '', e.kind, how, histNum(e, type)].filter(Boolean).join(' · '))}</span>${shown ? '<em class="hs-now">표시 본문과 같음</em>' : ''}${eff}`;
}
function histBody(e, before) {
  if (e.gone) return '<p class="none">이 판에서 이 조문이 빠졌습니다</p>';
  const x = { text: laws.histText(e.text) };   // (법제처's pictures as 〔그림〕, not their markup)
  const vs = before && !before.gone && e.how !== 'whole' && e.how !== 'new';   // (marked against the version before it)
  const tt = vs && before.title !== e.title ? `<p class="hs-tt">제목 ${before.title ? `<del>(${esc(before.title)})</del> ` : ''}<ins>${e.title ? `(${esc(e.title)})` : '(없음)'}</ins></p>` : e.title ? `<p class="hs-tt">(${esc(e.title)})</p>` : '';
  const text = vs ? diffParas({ text: laws.histText(before.text) }, x) : laws.paras(x).map((p) => `<p>${cases.linkCases(p)}</p>`).join('');
  const note = e.how === 'start' ? '<p class="law-note faint">이 판부터 기록이 있습니다 · 그 전의 개정은 조문 끝의 〈개정 …〉에 적혀 있습니다</p>'
    : e.how === 'whole' ? `<p class="law-note faint">${e.kind === '제정' ? '이 법이 제정될 때의 조문입니다' : `${esc(e.kind || '전부개정')}으로 새로 쓰인 조문입니다 · 그 전의 같은 번호는 다른 조문입니다`}</p>` : '';
  return `<div class="lc-t">${tt}${text}</div>${note}`;
}
function histList(h, type, article) {
  const list = h.list;
  // A promulgation history, particularly an incomplete or offline one,
  // cannot certify which provision is operative. Mark only literal identity
  // with the displayed article, not a guess about present legal effect.
  const matches = e => !!article?.text && !e.gone && (e.title || '') === (article.title || '') &&
    laws.histText(e.text).trim() === laws.histText(article.text).trim();
  return `<ol class="hs-list">${list.map((e, i) => `<li><details class="hs-v"${i === 0 ? ' open' : ''} data-i="${i}" data-eff="${esc(e.eff || '')}"><summary>${histHead(e, type, matches(e))}</summary><div class="hs-in"></div></details></li>`).join('')}</ol>`;
}
function histSec(at, law, x, live) {
  if (!at || typeof x.art !== 'number') return;
  // (the fold is there from the first frame, saying 찾는 중: an answer that comes after the card is drawn fills its line, and
  // never pushes the card's buttons down under the reader's finger; no record is said on the same line, never folded away)
  at.innerHTML = '<details class="lc-hist"><summary><b>연혁</b><span class="hs-n">찾는 중</span></summary><div class="hs-body"></div></details>';
  const det = $('.lc-hist', at), n = $('.hs-n', at), body = $('.hs-body', at);
  $('summary', det).addEventListener('click', (e) => { if (!h) e.preventDefault(); });   // (nothing to open yet)
  const out = laws.lawGoKr.article(law.full, x.art, x.sub);
  let h = null, busy = false;
  const summary = () => {
    if (h.unsure && h.idle) { n.textContent = '열면 기록을 찾습니다'; return; }   // (the records worked out beforehand not reached yet)
    if (h.big && !h.list.length && !h.err) { n.textContent = '판이 큰 법령 · 국가법령정보센터에서 봅니다'; return; }
    if (h.idle) { n.textContent = '열면 지난 판에서 찾습니다'; return; }
    const changes = h.list.filter((e) => !e.how).length, base = h.list[h.list.length - 1];
    if (!h.done) { n.textContent = h.list.length ? `최근 ${changes}번 바뀜 · 더 찾을 수 있습니다` : h.err ? '찾지 못했습니다 · 다시 찾을 수 있습니다' : '찾는 중'; return; }
    if (!base) { n.textContent = '기록이 없습니다'; return; }
    const since = base.how === 'new' ? `${histDate(base.d)} 신설` : base.how === 'whole' ? `${histDate(base.d)} ${base.kind || '전부개정'}` : `${histDate(base.d)}부터의 기록`;
    // (a record that starts later than the law — a rename the mirror does not cross: 공직선거법 from 2005. 8. 4. — never reads as the
    // whole history: the fold's line says where it stops, and the line under the list where the rest is: laws.artHistory's gap)
    n.textContent = `${since} · ${changes ? `${changes}번 바뀜` : '바뀐 적 없음'}${h.gap ? ' · 그 전은 국가법령정보센터에' : ''}`;
  };
  const open = (d) => {   // each version's text is made when it is first opened
    const inn = $('.hs-in', d);
    if (!inn || inn.dataset.done) return;
    const i = Number(d.dataset.i), e = h.list[i];
    inn.dataset.done = '1';
    inn.innerHTML = histBody(e, e.before !== undefined ? e.before : h.list[i + 1]);
  };
  const draw = () => {
    if (!h) return;
    // (a law too large to read version by version here: its page at 국가법령정보센터, which shows each article's 연혁)
    // (a round that failed: what was found stays, with the reason and a way to go on from where it stopped)
    body.innerHTML = (h.list.length ? histList(h, h.type || law.type, x) : '')
      + (h.done ? '' : h.err ? `<p class="law-note hs-more hs-err">${esc(histErr(h))} · <button type="button" class="law-eg">다시 찾기</button></p>` : h.big ? `<p class="law-note">이 법령은 한 판이 커서 휴대전화로 지난 판을 하나하나 읽어 찾지 않습니다 · <a href="${out}" target="_blank" rel="noopener">국가법령정보센터에서 보기</a></p>`
        : `<p class="law-note hs-more">${h.read ? `지난 판 ${h.n}개 가운데 ${h.read}개를 읽었습니다 · ` : ''}<button type="button" class="law-eg">더 찾기</button></p>`)
      + (h.gap && h.gap.text ? `<p class="law-note hs-gap">${esc(h.gap.text)} <a href="${esc(h.gap.url || out)}" target="_blank" rel="noopener">보기 ›</a></p>` : '')
      + (h.list.length ? `<p class="law-note faint hs-src">법제처 법령 원문을 판마다 모아 둔 legalize-kr의 기록에서 찾았습니다 · <a href="${out}" target="_blank" rel="noopener">국가법령정보센터</a></p>` : '');
    body.querySelectorAll('.hs-v').forEach((d) => { if (d.open) open(d); d.addEventListener('toggle', () => { if (d.open) open(d); }); });
    const more = $('.hs-more button', body);
    if (more) more.onclick = () => search();
    summary();
  };
  // (asking failed before a round could begin — GitHub's list of versions, or the law itself: what earlier rounds found stays)
  const fail = (e) => {
    const was = h && !h.idle && h.list ? h : { list: [], src: 'live', done: false, read: 0, n: 0 };
    h = { ...was, idle: false, unsure: false, done: false, err: (e && e.code) || 'unavailable', net: !!(e && e.net) };
    draw();
  };
  const search = async () => {   // (not worked out beforehand: read the versions it needs, now that it is asked)
    if (busy) return;
    busy = true;
    const more = $('.hs-more', body);
    if (more) more.textContent = '지난 판을 읽는 중…'; else body.innerHTML = '<p class="none hs-wait">지난 판을 읽어 바뀐 때를 찾는 중…</p>';
    try {
      const r = await laws.artHistory(law, x, { live: true, onStep: (k, all) => { const w = $('.hs-wait, .hs-more', body); if (w) w.textContent = `지난 판을 읽어 바뀐 때를 찾는 중… (${k} / ${all})`; } });
      if (!live() || !at.isConnected) return;
      if (!r) { if (!h || !h.list || !h.list.length) { det.open = false; det.dataset.none = '1'; n.textContent = '기록이 없습니다'; } return; }
      h = r; draw();
    } catch (e) { if (live() && at.isConnected) fail(e); }
    finally { busy = false; }
  };
  det.addEventListener('toggle', () => { if (det.open && h && ((h.idle && !h.big) || h.unsure || (h.err && !h.list.length))) search(); });
  return laws.artHistory(law, x).then((r) => {
    if (!live() || !at.isConnected) return;
    if (!r) { det.dataset.none = '1'; n.textContent = '기록이 없습니다'; return; }
    h = r;
    if (h.idle && (!h.big || h.unsure)) { summary(); if (det.open) search(); } else draw();
  }).catch(() => { if (live() && at.isConnected && !h) n.textContent = '찾지 못했습니다'; });
}
// a whole law, chapter by chapter, one line per article
async function lawWhole(box, key, live, quiet) {
  box.innerHTML = quiet || box.classList.contains('slot-art') ? '' : '<div class="law-card"><p class="none">불러오는 중…</p></div>';
  const ucP = typeof laws.unconstList === 'function' ? Promise.resolve().then(() => laws.unconstList()).catch(() => null) : Promise.resolve(null);
  let law;
  try { law = await laws.lawText(key); } catch (e) { box.dataset.err = (e && e.code) || ''; if (live() && !quiet) box.innerHTML = `<div class="law-card"><p class="none">${lawErr(e)}</p></div>`; return null; }
  if (!live()) return null;
  const name = key === '헌법' ? '헌법' : law.full;
  const line = (a) => `<button type="button" class="lw-a" data-lq="${esc(name + ' ' + laws.artLabel(a))}"><b>${laws.artLabel(a)}${a.title ? ` ${esc(a.title)}` : ''}</b><span>${esc(a.text.split('\n')[0])}</span></button>`;
  const groups = [];
  for (const a of law.arts) { if (!groups.length || groups[groups.length - 1].ch !== a.chapter) groups.push({ ch: a.chapter, arts: [] }); groups[groups.length - 1].arts.push(a); }
  // a long law opens as its chapters (공직선거법: 17 장, 400여 조), each one tap away; a short one as its articles
  const fold = law.arts.length > 60 && groups.length > 1;
  const html = groups.map((g) => (fold
    ? `<details class="lw-fold"><summary><b>${chTitle(g.ch || '처음 조문')}</b><span>${laws.artLabel(g.arts[0])}${g.arts.length > 1 ? ' ~ ' + laws.artLabel(g.arts[g.arts.length - 1]) : ''}</span></summary>${g.arts.map(line).join('')}</details>`
    : `${g.ch ? `<h3 class="lw-ch">${chTitle(g.ch)}</h3>` : ''}${g.arts.map(line).join('')}`)).join('');
  const pend = laws.pendingArts(law);
  const later = law.later && law.later.length ? `<span>그 뒤 ${law.later.map((r) => esc(laws.dateText(r))).join(', ')}에도 시행 예정 개정이 있습니다</span>` : '';
  // (each article on its own day, as its 부칙 says — 건축법: 2027. 2. 12., 2027. 8. 12., 2027. 9. 9., 2028. 8. 12.: laws.pendingByDay)
  const days = typeof laws.pendingByDay === 'function' ? laws.pendingByDay(law) : [{ date: laws.dateText(law.next ? law.next.rev : ''), arts: pend }];
  const chips = (arts) => `<div class="lw-next-arts">${arts.slice(0, 40).map((a) => `<button type="button" data-lq="${esc(name + ' ' + laws.artLabel(a))}">${laws.artLabel(a)}${a.how !== '개정' ? `<small>${a.how}</small>` : ''}</button>`).join('')}${arts.length > 40 ? `<span>외 ${arts.length - 40}개</span>` : ''}</div>`;
  const next = !law.next ? '' : !pend.length ? `<div class="lc-next lw-next"><b>${esc(laws.dateText(law.next.rev))} 시행 예정 개정</b><span>조문은 그대로입니다</span>${later}</div>`
    : days.map((d, i) => `<div class="lc-next lw-next"><b>${esc(d.date)} 시행 예정 개정</b><span>바뀌는 조문 ${d.arts.length}개</span>${i === days.length - 1 && !law.next.when ? later : ''}${chips(d.arts)}</div>`).join('');   // (no 부칙 days: the later amendments still named, as before)
  const more = /(?:시행령|시행규칙)$/.test(law.full) ? `<button type="button" class="lw-rel" data-lq="${esc(law.full.replace(/\s*(?:시행령|시행규칙)$/, ''))}">법률</button>` : '';
  const rel = more + (law.files || []).filter((f) => (f === '시행령' || f === '시행규칙') && !law.full.endsWith(f)).map((f) => `<button type="button" class="lw-rel" data-lq="${esc(law.full.replace(/\s*(?:시행령|시행규칙)$/, '') + ' ' + f)}">${f}</button>`).join('');
  const out = `<a class="lc-out" href="${laws.lawGoKr.law(law.full)}" target="_blank" rel="noopener">국가법령정보센터</a>`;
  const uc = await Promise.race([ucP, new Promise((ok) => setTimeout(() => ok(null), 600))]);
  if (!live()) return null;
  box.innerHTML = `<div class="law-card law-whole"${uc && uc.idx ? ' data-vb=""' : ''}><div class="lc-h"><b>${esc(law.title)}</b><span>${law.arts.length}개 조</span>${rel ? `<span class="lw-rels">${rel}</span>` : ''}${out}</div>${law.ahead ? aheadNote(law) : next}${law.preamble ? `<details class="cs-fold"><summary>전문</summary><p>${esc(law.preamble)}</p></details>` : ''}${html}</div>`;
  if (uc && uc.idx) wholeBand(box.firstElementChild, law.full, uc);
  // (coming back to it: the chapters that were open, open again in the same frame, so the scroll kept can be reached)
  const hs = history.state, ds = hs && Array.isArray(hs.folds) && hs.nav && hs.nav.kind === 'law' ? box.querySelectorAll('.lw-fold') : null;
  if (ds) for (const i of hs.folds) if (ds[i]) ds[i].open = true;
  return law;
}
// a law page's 위헌·헌법불합치 marks, drawn with it (as laws.js would add them a moment later): the band under its head, a mark
// on each article line, and on each folded chapter how many of its articles are marked
function wholeBand(card, name, uc) {
  try {
    const lines = [...card.querySelectorAll('.lw-a[data-lq]')].map((b) => [b, laws.articleQuery(b.dataset.lq)]).filter(([, q]) => q && typeof q.art === 'number');
    const band = laws.ucLawBand(uc.idx, name, uc.rec && uc.rec.asOf, new Set(lines.map(([, q]) => q.art + ':' + (q.sub || 0))));
    if (band) card.querySelector(':scope > .lc-h').insertAdjacentHTML('afterend', band);
    for (const [b, q] of lines) { const tag = laws.ucTag(uc.idx, name, q.art, q.sub); if (tag) { const t = b.querySelector('b'); if (t) t.insertAdjacentHTML('beforeend', ' ' + tag); } }
    for (const d of card.querySelectorAll('.lw-fold')) {
      const n = d.querySelectorAll('.lw-a .vb-tag').length, t = d.querySelector(':scope > summary > b');
      if (n && t) t.insertAdjacentHTML('beforeend', ` <em class="vb-tag${d.querySelector('.lw-a .vb-tag.vb-un') ? ' vb-un' : ''}">위헌·헌법불합치 ${n}개 조</em>`);
    }
  } catch (e) { card.removeAttribute('data-vb'); }   // (laws.js marks it then, as before)
}

/* ---------- 국회 계류 법안 ---------- */
// Under an article, the bills now before the Assembly that would change it; under a whole law, all of them, newest first.
// The first look at a law with many bills takes a while (the server reads each bill's 주요내용): what is found shows as it comes.
const billRows = new Map();   // bill number → { x, law }: the rows on screen, for their sheets
const billArtsText = (x, max = 4) => (x.arts && x.arts.length ? x.arts.slice(0, max).map((k) => { const a = bills.artOf(k); return a ? laws.artLabel(a) : k; }).join(' · ') + (x.arts.length > max ? ` 외 ${x.arts.length - max}개` : '') : '');
function billRow(x, law, here) {
  billRows.set(x.no, { x, law });
  const arts = here ? billArtsText({ arts: x.arts.filter((k) => k !== here) }, 3) : billArtsText(x);
  const meta = [here && arts ? '함께 바꾸는 조문 ' + arts : arts, bills.byText(x), bills.dateText(x.date), bills.stepText(x)].filter(Boolean);
  return `<button type="button" class="lrow bill-row" data-bill="${esc(x.no)}"><b>${esc(x.gist || x.name)}</b><span>${meta.map(esc).join(' · ')}</span>${x.gist ? '' : '<span class="lr-o">주요내용을 읽는 중…</span>'}</button>`;
}
/* Under an article (or a law), one line of 48 px — '이 조문을 고치는 계류 법안 3건 ›', '… 없음 · 개정안 291건 중' — that
   opens the bills on a tap. It never grows by itself, however long the server takes or however many bills it finds. */
function billLine(at, law, a, live) {
  if (!at || !bills.byAssembly(law.full)) return;   // a 시행령 or 규칙 is not amended by the Assembly
  const name = law.full, here = a ? bills.artKey(a.art, a.sub) : null, constitution = /헌법$/.test(name) && !/재판소법$/.test(name);
  let more = 10, d0 = null, open = false;
  at.innerHTML = '<button type="button" class="bill-line" aria-expanded="false"><span class="bl-t">국회 계류 법안</span><small class="bl-s">불러오는 중</small></button><section class="bill-sec" hidden></section>';
  const btn = $('.bill-line', at), sec = $('.bill-sec', at);
  const whole = () => `<button type="button" class="law-eg" data-lq="${esc(name)}">${esc(name)} 계류 법안 전체 보기</button>`;
  const say = (t, sm) => { btn.innerHTML = `<span class="bl-t">${t}</span>${sm ? `<small class="bl-s">${esc(sm)}</small>` : ''}`; };
  const rowsOf = (d) => (here ? bills.touching(d, a.art, a.sub) : d.rows);
  const line = (d) => {
    const rows = rowsOf(d), reading = d.missing > 0 && !d.stale && !d.stalled;
    const when = d.at ? `${bills.dateText(new Date(d.at + 9 * 3600e3).toISOString().slice(0, 10))} 기준` : '';
    if (rows.length) say(`${here ? '이 조문을 고치는 계류 법안' : '국회 계류 법안'} <b>${rows.length}건</b>`, reading ? `주요내용 살피는 중 ${d.total - d.missing}/${d.total}` : when);
    else if (reading) say(here ? '이 조문을 고치는 계류 법안을 찾는 중' : '국회 계류 법안을 찾는 중', `${d.total - d.missing}/${d.total}`);
    else if (!d.total) say(constitution ? '국회에 계류 중인 헌법 개정안 없음' : `국회에 계류 중인 ${esc(name)} 개정안 없음`, when);
    else say(here ? '이 조문을 고치는 계류 법안 없음' : '국회 계류 법안 없음', `${name} 개정안 ${d.total}건 중`);
  };
  const panel = (d) => {
    const rows = rowsOf(d), reading = d.missing > 0 && !d.stale && !d.stalled;
    const when = d.at ? `${bills.dateText(new Date(d.at + 9 * 3600e3).toISOString().slice(0, 10))} 기준` : '';
    if (!rows.length && !reading) {
      sec.className = 'bill-sec bill-none';
      sec.innerHTML = `<p class="law-note">${!d.total ? `국회에 계류 중인 ${esc(name)} 개정안이 없습니다` : `국회에 계류 중인 ${esc(name)} 개정안 ${d.total}건 가운데 이 조문을 고치는 법안은 없습니다 · ${whole()}`}${when ? ` <span class="bill-when">(${when})</span>` : ''}</p>`;
      return;
    }
    sec.className = 'bill-sec';
    const list = rows.slice(0, more);
    sec.innerHTML = `<div class="list law-list">${list.map((x) => billRow(x, law, here)).join('') || '<p class="none">이 조문을 고치는 법안을 찾는 중…</p>'}${rows.length > list.length ? `<button type="button" class="more bill-more">더 보기 · ${list.length} / ${rows.length}</button>` : ''}</div>
      <p class="law-note bill-foot">${here ? `${whole()} · ` : ''}제안이유 및 주요내용이 밝힌 조문을 기준으로 모았습니다 · 열린국회정보${when ? ` · ${when}` : ''}${d.stale ? ' · 지금은 국회 의안정보에 닿지 않아 전에 받은 목록입니다' : d.stalled && d.missing ? ` · 법안 ${d.missing}건의 주요내용은 아직 읽지 못했습니다` : ''}</p>`;
    const mb = $('.bill-more', sec); if (mb) mb.onclick = () => { more += 20; panel(d); };
  };
  btn.onclick = () => {
    open = !open; btn.setAttribute('aria-expanded', String(open)); sec.hidden = !open;
    if (open) { if (d0) panel(d0); else sec.innerHTML = '<p class="law-note">국회 의안정보를 불러오는 중…</p>'; }
  };
  const draw = (d) => { if (!live() || !at.isConnected || !d) return; d0 = d; line(d); if (open) panel(d); };
  bills.pending(name, draw).then(draw, (e) => {
    if (!live() || !at.isConnected) return;
    const t = offline(e) ? unreached('국회 계류 법안을 볼 수 있습니다', '열어 보세요') : '지금은 국회 의안정보에 닿지 않습니다';
    say(esc(t)); btn.disabled = true; sec.hidden = true; open = false; btn.setAttribute('aria-expanded', 'false');   // (opened before it failed: closed with it)
  });
}
// one bill: who proposed it and how far it has gone, its 제안이유 및 주요내용 (the articles it names, one tap away), the
// meetings that took it up, and its page at 의안정보시스템 (검토보고서·원문)
function billSheet(x, law) {
  const name = law.full;
  const arts = (x.arts || []).map((k) => { const a = bills.artOf(k); return a ? `<button type="button" data-art="${esc(name + ' ' + laws.artLabel(a))}">${laws.artLabel(a)}</button>` : ''; }).join('');
  const step = bills.stepText(x) + (x.step !== '접수' && x.stepAt ? ` (${bills.dateText(x.stepAt)})` : '');
  const box = sheet(`<div class="cs-head"><h2>${esc(x.name)}</h2></div><div class="cs-body">
    <div class="cs-meta">의안번호 ${esc(x.no)} · ${esc(bills.byText(x))} · ${esc(bills.dateText(x.date))} 제안</div>
    <div class="cs-meta">${esc(step)}</div>
    ${arts ? `<div class="bill-arts">${arts}</div>` : ''}
    <section class="cs-sec bill-sum"><p class="cs-wait">제안이유 및 주요내용을 불러오는 중…</p></section>
    <section class="cs-sec bill-min" hidden></section>
  </div><div class="row-btns"><a class="btn ghost" href="${bills.likms(x)}" target="_blank" rel="noopener">${x.review ? '검토보고서 · 원문' : '원문'} (의안정보시스템)</a><button type="button" class="btn ghost cs-copy">인용 복사</button><button type="button" class="btn ghost ev-add">근거 담기</button></div>`);
  box.classList.add('case-sheet');
  $('.cs-copy', box).onclick = () => copyText(bills.cite(x));
  $('.ev-add',box).onclick=()=>showEvidence({kind:'의안',title:x.name,cite:bills.cite(x),url:bills.likms(x)});
  const sum = $('.bill-sum', box), min = $('.bill-min', box);
  // the articles a bracket names ("(안 제24조제1항 및 제24조의2 신설)"), each one tap from its text in this law
  const linkArts = (t) => esc(t).replace(/\(\s*안\s*제[^()]*\)/g, (g) => g.replace(/제\s*(\d+)\s*조(?:\s*의\s*(\d+))?/g, (m, n, sub) => `<button type="button" class="case-ln" data-art="${esc(name)} 제${n}조${sub ? '의' + sub : ''}">${m}</button>`));
  bills.one(x).then((d) => {
    if (!box.isConnected) return;
    const t = String(d.summary || '').replace(/\r/g, '').trim();
    if (d.summary === null) sum.innerHTML = '<p class="cs-wait">지금은 국회 의안정보에서 제안이유를 불러오지 못했습니다. 잠시 뒤 다시 열거나 의안정보시스템에서 원문을 보세요.</p>';
    else sum.innerHTML = t ? t.split(/\n\s*\n+/).map((p) => p.trim()).filter(Boolean).map((p) => (/^(?:제안이유(?:\s*및\s*주요내용)?|주요내용|참고사항)$/.test(p) ? `<h4>${esc(p)}</h4>` : `<p>${linkArts(p)}</p>`)).join('') : '<p class="cs-wait">제안이유 및 주요내용이 아직 실리지 않았습니다. 의안정보시스템에서 원문을 보세요.</p>';
    if (d.minutes && d.minutes.length) {
      min.hidden = false;
      min.innerHTML = `<h4>회의록</h4><div class="bill-mins">${d.minutes.map((m) => `<a href="${esc(m.url)}" target="_blank" rel="noopener"><b>${esc(m.kind || '회의록')}</b><span>${esc([m.sess, m.dgr].filter(Boolean).join(' '))} · ${esc(bills.dateText(m.date))}</span></a>`).join('')}</div>`;
    }
  }, (e) => { if (box.isConnected) sum.innerHTML = `<p class="cs-wait">${offline(e) ? unreached('제안이유 및 주요내용을 볼 수 있습니다', '열어 보세요') : '지금은 국회 의안정보에 닿지 않습니다. 의안정보시스템에서 원문을 보세요.'}</p>`; });
  sheetLinks(box, null, null, null);
}
// a court's judgment (대법원 and the other courts, as 법제처 publishes them); a number two courts share shows the other too
const COURT_NONE = '법제처가 공개한 판결 가운데 이 사건이 없습니다. 공개되지 않은 판결이거나 번호가 다를 수 있습니다.';
/* A judgment 법제처 has not published (2010두23859, in 판례공보 but not in the public set): what can be known of it all the same.
   Its court and day, as the question or the shelf's papers cite it ('대법원 2011. 6. 30. 선고', in a line held from the start);
   the ways to it — 국가법령정보센터's search and 대법원 종합법률정보 (its number copied on the way, to paste there); and, in a sheet,
   the shelf's papers that cite it with their pages. */
const GLAW = 'https://glaw.scourt.go.kr/';
const COURT_AT = /(대법원|대판|[가-힣]{2,10}(?:고등법원|지방법원|행정법원|가정법원|특허법원|고법|지법|행법)(?:\s?[가-힣]{2,4}지원)?)[\s,]*((?:19|20)\d{2})\s*\.\s*(\d{1,2})\s*\.\s*(\d{1,2})\s*\.?\s*(선고|자)?\s*$/;
function courtDayIn(texts) {   // the court and day most of the texts put just before the number
  const n = new Map();
  for (const t of texts) {
    const m = COURT_AT.exec(String(t || '').replace(/\s+/g, ' ').slice(-60)); if (!m) continue;
    const k = `${m[1] === '대판' ? '대법원' : m[1]} ${m[2]}. ${Number(m[3])}. ${Number(m[4])}. ${m[5] || '선고'}`;
    n.set(k, (n.get(k) || 0) + 1);
  }
  return [...n.entries()].sort((a, b) => b[1] - a[1])[0] || null;
}
const courtMissHtml = (ref, no, why, said) => `<div class="law-card court-miss"><div class="lc-h"><b>${esc(ref)}</b><span>법원 판결</span></div>
  <p class="law-note cm-day">${said ? esc(said) : '&nbsp;'}</p><p class="law-note">${why}</p>
  <div class="lc-acts"><a class="btn ghost small" href="${laws.lawGoKr.precSearch(no)}" target="_blank" rel="noopener">국가법령정보센터에서 검색</a><a class="btn ghost small" href="${GLAW}" target="_blank" rel="noopener" data-copy-no="${esc(no)}">대법원 종합법률정보에서 찾기</a></div></div>`;
function courtDayLine(box, q, results) {
  const line = $('.cm-day', box); if (!line) return;
  const fromQ = courtDayIn([String(q || '').replace(/\s*\d{2,4}\s*[가-힣]{1,3}\s*\d+[\s\S]*$/, '')]);   // ('대법원 2011. 6. 30. 선고 2010두23859 판결' pasted)
  const fromP = results && results.length ? courtDayIn(results.flatMap((r) => r.snips.map((x) => x.a))) : null;
  const hit = fromQ || fromP;
  if (hit) setText(line, fromQ ? hit[0] : `${hit[0]} · 내 책장 논문 ${results.length}편이 인용한 대로`);
}
async function courtCard(box, q, live, mineP = null, asked = '') {
  const ref = laws.courtRef(q);
  const plain = (why) => courtMissHtml(ref, q.no, why, '');
  box.innerHTML = `<h2 class="sec-h">법원 판결</h2><p class="none">판결을 찾는 중…</p>`;
  try {
    const d = await laws.courtCase(ref);
    if (!live()) return;
    const head = d && (d.points || d.summary || d.reason || '').split('\n').find((l) => l.trim()) || '';
    box.innerHTML = d ? `<h2 class="sec-h">법원 판결</h2><button type="button" class="case-card" data-court-open="${esc(ref)}"><b>${esc(d.name || d.no)}</b><span>${esc(laws.courtCite(d))}</span>${head ? `<em>${esc(head.length > 160 ? head.slice(0, 158) + '…' : head)}</em>` : ''}</button>`
      + (d.others && d.others.length ? `<p class="law-note court-also">같은 번호의 다른 법원 판결 ${d.others.map((c) => `<button type="button" class="law-eg" data-cq="${esc(c + ' ' + d.no)}">${esc(c)}</button>`).join(' · ')}</p>` : '') : plain(q.date ? '인용의 선고일과 일치하는 판례를 확인하지 못했습니다. 법원·사건번호·선고일을 원문과 대조하세요.' : COURT_NONE);
    if (!d) { courtDayLine(box, asked, null); const mp = mineP && mineP(); if (mp) mp.then((rs) => { if (live() && box.isConnected) courtDayLine(box, asked, rs); }); }
  } catch (e) {
    if (live()) { box.innerHTML = plain(lawErr(e)); courtDayLine(box, asked, null); const mp = mineP && mineP(); if (mp) mp.then((rs) => { if (live() && box.isConnected) courtDayLine(box, asked, rs); }); }
  }
}
function lawLinkCard(a, why, e) {
  const label = `${a.law} ${laws.artLabel(a)}${a.para ? ` 제${a.para}항` : ''}`;
  const msg = why === 'nolaw' ? '현행 법령 가운데 이 이름의 법령이 없습니다. 폐지되었거나 이름이 바뀐 법률일 수 있습니다 — 정식 이름이나 약칭으로 찾아 보세요.'
    : why === 'repealed' ? `폐지된 법률입니다${goneText(e)}. 이 조문을 다룬 판례는 아래 ‘이 조문의 판례’에서 볼 수 있습니다.`
    : '지금은 이 조문을 불러오지 못했습니다.';
  return `<div class="law-card"><div class="lc-h"><b>${esc(label)}</b></div>
    <p class="law-note">${msg}</p>
    <div class="lc-acts"><a class="btn ghost small" href="${laws.lawGoKr.search(a.law === '헌법' ? '대한민국헌법' : a.law)}" target="_blank" rel="noopener">국가법령정보센터에서 검색</a></div></div>`;
}
// A page excerpt is evidence of a citation, never a classification of the author's position.
// Bound retained text and use the same offsets as the existing reader links.
function citedPassage(text,page,start,end) {
  const lo = Math.max(0,start-190), hi = Math.min(text.length,end+190);
  const clean = s => s.replace(/\s+/g,' ');
  return {page, a:(lo ? '…' : '') + clean(text.slice(lo,start)),
    w:clean(text.slice(start,end)), b:clean(text.slice(end,hi)) + (hi<text.length ? '…' : '')};
}
function citedPair(results) {
  const seen = new Set();
  const rows = results.filter(r => {
    if (!r.passages?.length || seen.has(r.f.id)) return false;
    seen.add(r.f.id); return true;
  });
  if (rows.length < 2) return null;
  const files = [0,1], pos = [0,0];
  const row = side => rows[files[side]];
  const current = side => ({r:row(side), index:pos[side], s:row(side).passages[pos[side]]});
  return { rows, current, pick(side,i) {
    if (!Number.isInteger(i) || !rows[i] || files[1-side] === i) return;
    files[side] = i; pos[side] = 0;
  }, turn(side,step) {
    const next = pos[side]+step;
    if (Number.isInteger(next) && row(side).passages[next]) pos[side] = next;
  } };
}
function citedPanel(sec,results,term) {
  const pair = citedPair(results);
  if (!pair) return;
  const details = el('details','cite-pair','<summary>두 논문 인용문 비교</summary>');
  sec.insertBefore(details, $('.cs-cites',sec));
  details.ontoggle = () => {
    if (!details.open || details.querySelector('.cp-grid')) return;
    const grid = el('div','cp-grid');
    const intro = el('p','cp-hint');
    intro.textContent = term + ' · 사건번호가 일치하는 쪽의 발췌입니다. 법원과 인용 취지는 원문에서 확인하세요.';
    const both = el('button','btn ghost small','두 원문 나란히 열기');
    both.type = 'button';
    details.append(intro,grid,both);
    const panes = ['첫 번째','두 번째'].map((label,side) => {
      const pane = el('div','cp-pane',`<select aria-label="${label} 논문"></select><b></b>
        <div class="cp-nav"><button type="button" aria-label="${label} 논문 이전 인용">‹</button>
        <span aria-live="polite"></span><button type="button" aria-label="${label} 논문 다음 인용">›</button></div>
        <p class="cp-text" tabindex="0" aria-label="${label} 논문 인용 문맥"></p>
        <button type="button" class="cp-source"></button>`);
      const choose = $('select',pane), text = $('.cp-text',pane);
      const [prev,next,source] = pane.querySelectorAll('button');
      const refresh = () => {
        const {r,s,index} = pair.current(side);
        const other = pair.current(1-side).r;
        const printed = r.o == null ? '' : printedPage(s.page,r.o) + ' · ';
        const place = printed + 'PDF ' + (s.page+1) + '쪽';
        $('b',pane).innerHTML = nameHtml(r.f);
        choose.value = String(pair.rows.indexOf(r));
        for (const option of choose.options) option.disabled = pair.rows[option.value] === other;
        choose.hidden = pair.rows.length === 2;
        prev.disabled = !index; next.disabled = index+1 >= r.passages.length;
        $('.cp-nav span',pane).textContent = (index+1) + ' / ' + r.passages.length + (r.n>r.passages.length ? ' (전체 '+r.n+'곳)' : '');
        text.innerHTML = esc(s.a) + '<mark>' + esc(s.w) + '</mark>' + esc(s.b);
        source.textContent = place + ' 열기';
        source.setAttribute('aria-label',label+' 논문 '+place+' 열기');
        const mark = $('mark',text);
        text.scrollTop += mark.getBoundingClientRect().top - text.getBoundingClientRect().top - text.clientHeight/2 + mark.offsetHeight/2;
      };
      if (pair.rows.length > 2) pair.rows.forEach((r,i) => choose.add(new Option(stem(r.f.name),String(i))));
      choose.onchange = () => {
        pair.pick(side,Number(choose.value)); refresh();
        const other = panes[1-side].choose;
        for (const opt of other.options) opt.disabled = opt.value === choose.value;
      };
      prev.onclick = () => { pair.turn(side,-1); refresh(); };
      next.onclick = () => { pair.turn(side,1); refresh(); };
      source.onclick = () => {
        const {r,s} = pair.current(side);
        if (!fileById(r.f.id)) return toast('책장에서 이 논문을 찾을 수 없습니다.');
        leaveSheet(); openFile(r.f.id,{page:s.page,query:term});
      };
      grid.append(pane);
      return {refresh,choose};
    });
    panes.forEach(p => p.refresh());
    both.onclick = async () => {
      const [a,b] = [pair.current(0),pair.current(1)];
      if (![a,b].every(x => fileById(x.r.f.id))) return toast('책장에서 논문을 찾을 수 없습니다.');
      leaveSheet();
      const rd = await openFile(a.r.f.id,{page:a.s.page,query:term});
      if (rd && S.reader === rd && !rd.dead) compareFile(b.r.f.id,b.s.page);
    };
  };
}
// the shelf's own papers that name this case (by its number), each with the page to jump to — added inside a case sheet
// (the number as papers write it is found in its 등 form too — '2007헌마1001등' holds '2007헌마1001', and a longer number
// never matches a shorter one: pageHits. onDone(results): what was found, once every paper is read — 평석 찾기 puts these first)
function appendShelfCites(box, term, label, what = '이 결정을', onDone = null, at = null) {
  if (!term || box.dataset.cited) return null;
  box.dataset.cited = '1';
  const body = $('.cs-body', box); if (!body) return null;
  // (its place at the sheet's foot from the start — how far the reading has come, then how many papers, or one line saying
  // that none of them does: the section never goes away)
  const sec = el('section', 'cs-sec cs-shelf');
  sec.innerHTML = `<h4>${esc(label)} <span class="sec-n">찾는 중</span></h4><div class="cs-cites"></div><p class="cs-wait cs-none" hidden></p>`;
  if (at && at.parentNode === body) body.insertBefore(sec, at); else body.appendChild(sec);
  const list = $('.cs-cites', sec), n = $('.sec-n', sec), none = $('.cs-none', sec);
  const q = term.replace(/\s+/g, '');
  pageHits([q], () => sec.isConnected, (results, done, all) => {
    setText(n, done < all ? `찾는 중 ${done}/${all}` : results.length ? `${results.length}편` : '없음');
    patchList(list, results.slice(0, 20), (r) => r.f.id, (r) => `<div class="cs-cite"><b>${nameHtml(r.f)}</b>${snipsHtml(r, term)}</div>`);
    const nt = done === all && !results.length ? (all ? `내 책장 ${all}편에는 ${what} 인용한 곳이 없습니다` : '본문을 읽은 논문이 아직 없습니다') : '';
    setText(none, nt); if (none.hidden !== !nt) none.hidden = !nt;
    if (done === all && results.length > 1) citedPanel(sec,results,term);
    if (done === all && onDone) { const f = onDone; onDone = null; f(results); }
  },null,true);
  box.addEventListener('click', (e) => { const o = e.target.closest('.cs-cites [data-open]'); if (o) { leaveSheet(); openFile(o.dataset.open, { page: Number(o.dataset.page), query: o.dataset.q }); } });
  return sec;
}
/* 평석 찾기: at the foot of a decision's or a judgment's sheet, the papers written on the case — the shelf's own first, then
   those the KCI index and 국회도서관 hold (pfind.aboutCase: a title or an abstract naming its number), eight at most, the rest
   one tap away in 논문 찾기. Its head is there from the start and stays ('찾지 못했습니다' when none); it is asked once the
   section comes into view (a sheet opened and closed asks the library nothing). */
let aboutIO = null;
function aboutSec(box, no) {
  if (!no || box.dataset.about || typeof pfind.aboutCase !== 'function') return;
  box.dataset.about = '1';
  const body = $('.cs-body', box); if (!body) return;
  const sec = el('section', 'cs-sec cs-about');
  sec.innerHTML = `<h4>이 사건을 다룬 논문 <span class="sec-n"></span></h4><div class="list law-list cs-about-l"></div><p class="cs-wait cs-none" hidden></p><p class="cs-about-go"><button type="button" class="law-eg cs-about-more">논문 찾기에서 ‘${esc(no)}’ 찾아보기 ›</button></p>`;
  body.appendChild(sec);
  const n = $('.sec-n', sec), list = $('.cs-about-l', sec), none = $('.cs-none', sec);
  const recs = [];
  const go = () => {
    setText(n, '찾는 중');
    const shelf = shelfTitles();
    const onShelf = (r) => matchingFile(shelf, r);
    pfind.caseResults(no, { shelf: (r) => !!onShelf(r) }).then(({rows,failed,limited}) => {
      if (!sec.isConnected) return;
      const shown = rows.slice(0, 8);
      recs.push(...shown);
      setText(n,rows.length ? rows.length+'편'+(limited||failed?' 확인':'') : '');
      list.innerHTML = shown.map((r, i) => {
        const f = r.onShelf ? onShelf(r) : null;
        const who = (r.a || []).length > 3 ? r.a.slice(0, 3).join('·') + ' 외' : (r.a || []).join('·');
        const iss = kciIssue({ journal: r.journal, v: r.v, i: r.i }), when = kciWhen({ y: r.y, m: r.m });
        const meta = [who, [r.journal, iss].filter(Boolean).join(' '), when].filter(Boolean).map(esc).join(' · ');
        return `<button type="button" class="lrow pp-row" data-about="${i}"${f ? ` data-about-file="${f.id}"` : ''}><b>${esc(r.t)}${f ? ' <em class="pp-mine">내 책장</em>' : ''}${kciAvailable(r) ? ' <em class="pp-open">KCI 원문</em>' : ''}</b><span>${meta}</span></button>`;
      }).join('');
      if (rows.length > shown.length) setText($('.cs-about-more', sec), `논문 찾기에서 ‘${no}’ 더 보기 · ${rows.length}편 ›`);
      const nt = failed===4 ? '자료원에 연결하지 못했습니다. 아래에서 다시 검색할 수 있습니다.' :
        failed ? '일부 자료원에서 확인하지 못했습니다.' : rows.length ? '' : '조회한 제목과 초록에서 이 사건번호를 찾지 못했습니다.';
      setText(none, nt); if (none.hidden !== !nt) none.hidden = !nt;
    });
  };
  if (!aboutIO) aboutIO = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { aboutIO.unobserve(e.target); const f = e.target._go; e.target._go = null; if (f) f(); } }, { rootMargin: '240px' });
  sec._go = go; aboutIO.observe(sec);
  sec.addEventListener('click', (e) => {
    if (e.target.closest('.cs-about-more')) { leaveSheet(); paperGo(no); return; }
    const b = e.target.closest('[data-about]'); if (!b) return;
    if (b.dataset.aboutFile) { leaveSheet(); openFile(b.dataset.aboutFile); return; }
    const r = recs[Number(b.dataset.about)]; if (r) openPaper(r);
  });
}
function courtSheet(no, trail = []) {
  const box = sheetRec({ kind: 'court', no, trail }, `<div class="cs-head">${trail.length ? `<button class="ib cs-back" aria-label="뒤로">${I.back}</button>` : ''}<h2>${esc(no)}</h2></div><div class="cs-body"><p class="cs-wait">불러오는 중…</p></div><div class="row-btns"><button class="btn ghost cs-copy" hidden>인용 복사</button><button type="button" class="btn ghost ev-add" hidden>근거 담기</button></div>`);
  box.classList.add('case-sheet');
  const body = $('.cs-body', box), h = $('h2', box), cp = $('.cs-copy', box);
  const askedCourt = laws.courtQuery(no) || { no }, bare = askedCourt.no;
  // (not among the published judgments, or not reached: its day as the papers cite it, the two ways to it, and the papers)
  const missing = (why) => {
    body.innerHTML = courtMissHtml(no, bare, why, '');
    courtDayLine(body, no, null);
    appendShelfCites(box, bare, '내 책장에서 이 판결을 인용한 곳', '이 판결을', (rs) => { if (box.isConnected) courtDayLine(body, no, rs); });
    aboutSec(box, bare);
  };
  laws.courtCase(no).then((d) => {
    if (!box.isConnected) return;
    if (!d) { missing(askedCourt.date ? '인용의 선고일과 일치하는 판례를 확인하지 못했습니다. 법원·사건번호·선고일을 원문과 대조하세요.' : COURT_NONE); return; }
    h.textContent = laws.courtCite(d); body.innerHTML = cases.judgmentView(d); cases.wireCase(body, d);
    if (typeof labnext === 'function') labnext('caseSheet', box, d);   // LABNEXT-HOOK 3/7 (인용 관계 지도: 판결)
    linkByl(body, '', d.date || '');
    cp.hidden = false; cp.onclick = () => copyText(laws.courtCite(d));
    const add=$('.ev-add',box);
    add.hidden=false;
    add.onclick=()=>showEvidence({kind:'판결',title:d.name||no,cite:laws.courtCite(d),url:laws.lawGoKr.case(bare)});
    appendShelfCites(box, bare, '내 책장에서 이 판결을 인용한 곳', '이 판결을');
    aboutSec(box, bare);
  }, (e) => { if (box.isConnected) missing(lawErr(e)); });
  sheetLinks(box, (to) => courtSheet(to, [...trail, no]), no,
    chainBack(() => returnFromCitation(trail,()=>courtSheet(trail[trail.length-1],trail.slice(0,-1)))),
    (to)=>caseSheet(to,[...trail,{kind:'court',no}]));
}
// a 행정규칙 or 자치법규 in full (rules.js: 법제처's text from the public mirror, checked to be this one); one the mirror has no
// file for, or not reached, says so, with its page at 국가법령정보센터 one tap away. Its citations link as a judgment's do
function ruleSheet(t, r) {
  const page = t === 'admrul' ? moleg.page.admrul(r.seq) : moleg.page.ordin(r.seq);
  const box = sheetRec({ kind: 'rule', t, row: r }, `<div class="cs-head"><h2>${esc(r.name)}</h2></div><div class="cs-body"><p class="cs-wait">불러오는 중…</p></div><div class="row-btns"><a class="btn ghost" href="${esc(page)}" target="_blank" rel="noopener">국가법령정보센터</a><button class="btn ghost cs-copy">이름 복사</button></div>`);
  box.classList.add('case-sheet', 'rule-sheet');
  const body = $('.cs-body', box);
  $('.cs-copy', box).onclick = () => copyText(r.name);
  rules.open(t, r).then((rec) => {
    if (!box.isConnected) return;
    body.innerHTML = rec ? rules.view(rec) : rules.missHtml(t, r);
    if (rec && rec.page && /^https:\/\/www\.law\.go\.kr\//.test(rec.page)) { const a = $('.row-btns a', box); if (a) a.href = rec.page; }
  }, (e) => { if (box.isConnected) body.innerHTML = rules.missHtml(t, r, e); });
  sheetLinks(box, null, '', null);
}
// links inside a decision or judgment: another decision or judgment opens in the sheet; an article, in 법령
// the ‹ in the head of a sheet reached from another (a place of its own in the history): the history's own back
const chainBack = (fn) => () => { const st = history.state; if (!S.readerId && st && st.sheet && st.chain) history.back(); else fn(); };
function sheetLinks(box, again, self, back, decision) {
  box.addEventListener('click', (e) => {
    const cn = e.target.closest('[data-copy-no]'); if (cn) { copyText(cn.dataset.copyNo, cases.COPY_NO || '검색 창에 사건번호를 붙여 넣으세요'); return; }   // (and the link opens)
    const ln = e.target.closest('[data-case]'); if (ln) { if (ln.dataset.case !== self) (decision || caseSheet)(ln.dataset.case); return; }
    const lc = e.target.closest('[data-court]'); if (lc) { if (lc.dataset.court !== self) (again || courtSheet)(lc.dataset.court); return; }
    const la = e.target.closest('[data-art]'); if (la) { leaveSheet(); lawGo(la.dataset.art, 'law', oldOf(la)); return; }
    if (back && e.target.closest('.cs-back')) back();
  });
}
// old: { old, by } for an article opened from a citation of its old text (cases.linkCases' data-old): kept with this
// question (S.lold, and in the history with it), so its card says the text shown is today's — any other question drops it
// 논문 | 판례 | 법령 over a search box: the other screen, asked what the box holds now (typed and not yet asked too); an
// empty box opens its first page. A new place in the history, so ‹ comes back here
function srcGo(kind, v, btn = null) {
  const q = String(v || '').replace(/\s+/g, ' ').trim();
  // the button tapped is the one marked at once (the screen asked for can take a few seconds to come, the last one dimmed
  // under it meanwhile); a switch worked from the keyboard keeps the focus, on the new screen's switch once it is shown
  const sw = btn && btn.closest('.src-sw'), kept = !!sw && sw.contains(document.activeElement);
  if (sw) for (const x of sw.querySelectorAll('[data-src]')) { const on = x === btn; x.classList.toggle('on', on); if (on) x.setAttribute('aria-current', 'true'); else x.removeAttribute('aria-current'); }
  if (kept) setTimeout(() => swFocus(kind, Date.now()), 0);   // (after the screen is asked for: the last one's switch is dimmed by then)
  clearTimeout(S.pqT);
  // (a question asked by a pause in the typing is a passing place, which the next one takes over: made a place of its own
  // here, so ‹ comes back to the answer that was on screen, not to the screen before it)
  const st = history.state; if (st && st.nav && st.typed && !st.sheet) history.replaceState({ ...st, typed: false }, '');
  if (kind === 'papers') { noteScroll(); clearTimeout(S.qT); clearTimeout(S.sugT); S.view = { kind, folder: null }; S.q = ''; S.select = null; S.pq = q; S.pjv = ''; S.pj = ''; $('.find input').value = ''; render(); $('.content').scrollTop = 0; nav(); return; }
  lawGo(q, kind);
}
function swFocus(kind, t0) {
  const b = [...document.querySelectorAll(`.law-top .src-sw [data-src="${kind}"]`)].find((x) => x.isConnected && !x.closest('.is-stale, [hidden]') && x.offsetParent);
  if (b) { if (document.activeElement === document.body || !document.activeElement || document.activeElement.closest('.src-sw')) b.focus({ preventScroll: true }); return; }
  if (Date.now() - t0 < 6000 && S.view.kind === kind) setTimeout(() => swFocus(kind, t0), 120);
}
function lawGo(q, kind = 'law', old = null) {   // to 법령 (or 판례), asking q
  noteScroll(); clearTimeout(S.qT); clearTimeout(S.sugT);
  S.view = { kind, folder: null }; S.q = ''; S.select = null; if (kind === 'cases') S.cq = q; else S.lq = q; $('.find input').value = '';
  S.lold = kind === 'law' && old ? { q, ...old } : null;
  render(); $('.content').scrollTop = 0; window.scrollTo(0, 0); nav();
}
// Preserve the citation's source date in navigation history even if it does not explicitly name an older law version.
const oldOf = (el) => {
  const d = el?.dataset;
  if (!d || (!d.old && !cases.caseLawNote(d.by, d.caseDate))) return null;
  return { old: d.old || '', by: d.by || '', caseDate: cases.caseLawDay(d.caseDate) };
};
// a holding of the digest, by its heading and its own title (cases.holding: the heading alone answers all its holdings, the
// first not being the one tapped); q, the words its list was asked, tells apart holdings of one title. trail: the holdings
// opened before it here ([seq, title, q]), for ‹
function holdingSheet(seq, title, q, trail = []) {
  const box = sheetRec({ kind: 'holding', seq, title, q: q || '', trail }, `<div class="cs-head">${trail.length ? `<button class="ib cs-back" aria-label="뒤로">${I.back}</button>` : ''}<h2>결정요지</h2></div><div class="cs-body"><p class="cs-wait">불러오는 중…</p></div>`);
  box.classList.add('case-sheet');
  const body = $('.cs-body', box);
  cases.holding(seq, title, q).then((h) => {
    if (!box.isConnected) return;
    body.innerHTML = cases.holdingView(h); cases.wireHolding(body);
  }, (e) => { if (box.isConnected) body.innerHTML = `<p class="cs-wait">${lawErr(e)}</p>`; });
  box.addEventListener('click', (e) => {
    const o = e.target.closest('[data-holding]'); if (o) { holdingSheet(o.dataset.holding, o.dataset.title, '', [...trail, [seq, title, q]]); return; }
    const ln = e.target.closest('[data-case]'); if (ln) { caseSheet(ln.dataset.case, [], hintOf(ln)); return; }
    const lc = e.target.closest('[data-court]'); if (lc) { courtSheet(lc.dataset.court); return; }
    const la = e.target.closest('[data-art]'); if (la) { leaveSheet(); lawGo(la.dataset.art, 'law', oldOf(la)); return; }
    if (e.target.closest('.cs-back')) chainBack(() => { const [s, t, qq] = trail[trail.length - 1]; holdingSheet(s, t, qq, trail.slice(0, -1)); })();
  });
}
// a 헌재 decision. hint: what the line it was opened from knows of it (caseRow) — a second way to it, and what is shown when
// the court's data has nothing. 인용 복사 copies the full form (판례집 or 공보 with it) once its book is read
function caseSheet(no, trail = [], hint = {}) {
  const box = sheetRec({ kind: 'case', no, trail, hint }, `<div class="cs-head">${trail.length ? `<button class="ib cs-back" aria-label="뒤로">${I.back}</button>` : ''}<h2>헌재 ${esc(no)}</h2></div><div class="cs-body"><p class="cs-wait">불러오는 중…</p></div><div class="row-btns"><button class="btn ghost cs-copy" hidden>인용 복사</button><button type="button" class="btn ghost ev-add" hidden>근거 담기</button></div>`);
  box.classList.add('case-sheet');
  const body = $('.cs-body', box), h = $('h2', box), cp = $('.cs-copy', box);
  const show = (d) => {
    if (!box.isConnected) return;
    h.textContent = cases.cite(d); body.innerHTML = cases.caseView(d); linkByl(body, '');
    const add=$('.ev-add',box);
    add.hidden=!!d.pending;
    add.onclick=()=>showEvidence({kind:'헌재결정',title:cases.cite(d),cite:cases.citeCopy(d).text,url:laws.lawGoKr.decision(no)});
    cases.wireCase(body, d, { hint, copy: copyText, onBook: () => { cp.hidden = false; cp.onclick = () => { const c = typeof cases.citeCopy === 'function' ? cases.citeCopy(d) : { text: cases.citeFull(d), note: cases.citeNote(d) }; copyText(c.text, c.incomplete ? c.note || '판례집 권·쪽 없이 복사했습니다' : c.note); }; } });
    if (!d.pending && typeof labnext === 'function') labnext('caseSheet', box, d);   // LABNEXT-HOOK 4/7 (인용 관계 지도: 헌재 결정)
    if (!d.pending) { appendShelfCites(box, no, '내 책장에서 이 결정을 인용한 곳'); aboutSec(box, no); }   // (after the preview: its body is replaced)
  };
  cases.decision(no, show, hint).then((d) => {
    if (!box.isConnected) return;
    if (d) { show(d); return; }
    // (a citation needs its day: from the line opened, or as the digest cites it — with its book then: missingCites)
    const mc = cases.missingCites(no, hint);
    h.textContent = mc.short; body.innerHTML = cases.missingView(no, hint, undefined, { holdings: true });
    cp.hidden = !mc.dated; cp.onclick = () => copyText(mc.full);
    appendShelfCites(box, no, '내 책장에서 이 결정을 인용한 곳'); aboutSec(box, no);   // (the shelf's papers name it all the same)
  }, (e) => {
    // the court's service did not answer: what the line opened knows (name, day, field) and the ways to read it elsewhere stay
    if (!box.isConnected) return;
    const was = cases.missOf(no) || {}, mc = cases.missingCites(no, hint, was);   // (what an earlier answer told of it, if any)
    h.textContent = mc.short;
    body.innerHTML = cases.missingView(no, hint, was, { failed: offline(e) ? unreached('결정 내용을 볼 수 있습니다', '열어 보세요') : '지금은 헌법재판소 판례정보에서 결정을 불러오지 못했습니다. 잠시 뒤 다시 열어 보세요.' });
    cp.hidden = !mc.dated; cp.onclick = () => copyText(mc.full);
    appendShelfCites(box, no, '내 책장에서 이 결정을 인용한 곳'); aboutSec(box, no);   // (this device's papers answer without the court)
  });
  box.addEventListener('click', (e) => {
    const cn = e.target.closest('[data-copy-no]'); if (cn) { copyText(cn.dataset.copyNo, cases.COPY_NO); return; }   // (and the link opens)
    const ho = e.target.closest('[data-holding]'); if (ho) { holdingSheet(ho.dataset.holding, ho.dataset.title, ho.dataset.q); return; }   // (its holdings, when the decision is missing)
    const ln = e.target.closest('[data-case]');
    if (ln) { if (ln.dataset.case !== no) caseSheet(ln.dataset.case, [...trail, no], hintOf(ln)); return; }
    const lc = e.target.closest('[data-court]'); if (lc) { courtSheet(lc.dataset.court,[...trail,{kind:'case',no,hint}]); return; }
    const la = e.target.closest('[data-art]'); if (la) { leaveSheet(); lawGo(la.dataset.art, 'law', oldOf(la)); return; }
    if (e.target.closest('.cs-back')) chainBack(() => returnFromCitation(trail,()=>caseSheet(trail[trail.length-1],trail.slice(0,-1))))();
  });
}
/* ---------- 별표 ----------
   '별표 23과 같다', '[별표 15] 행정처분기준', '같은 법 시행규칙 별표 5의2': each one a link (laws.bylRefs: the law it belongs to
   is the one named before it, else the law of the text — an article card's own), opening a sheet with the 별표's title and its
   원문 at 국가법령정보센터 (PDF, HWP: laws.byl). A 별표 a judgment cites as it read then (구 …, '… 개정되기 전의 것') is looked
   for as it was on that day, and said to be the version of then. Links L3's own text makes (cases.linkCases) are left as made. */
function linkByl(root, law, day = '') {   // day: the judgment's own, for a 별표 it cites as it read then (구 …)
  if (!root || typeof laws.bylRefs !== 'function' || !/별표/.test(root.textContent || '')) return;
  // (read as one text — a law's name is often a link of its own just before the 별표, '「식품위생법 시행규칙」 [별표 15]' — and
  // a 별표 made a link only where it lies whole in plain text)
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = []; let full = '';
  for (let n = walk.nextNode(); n; n = walk.nextNode()) { nodes.push({ n, at: full.length, ok: !(n.parentElement && n.parentElement.closest('a, button, [data-byl], summary, h2, h4')) }); full += n.nodeValue; }
  let refs; try { refs = laws.bylRefs(full, law || ''); } catch (e) { refs = []; }
  if (!refs.length) return;
  const byNode = new Map();
  for (const b of refs) {
    const x = nodes.find((y) => y.ok && b.i >= y.at && b.i + b.len <= y.at + y.n.nodeValue.length);
    if (!x) continue;
    if (!byNode.has(x)) byNode.set(x, []);
    byNode.get(x).push({ ...b, i: b.i - x.at });
  }
  for (const [x, bs] of byNode) {
    const t = x.n.nodeValue, frag = document.createDocumentFragment();
    let at = 0;
    for (const b of bs.sort((p, q) => p.i - q.i)) {
      if (b.i < at) continue;
      frag.appendChild(document.createTextNode(t.slice(at, b.i)));
      const a = document.createElement('a');
      a.href = '#'; a.setAttribute('role', 'button'); a.dataset.byl = `${b.law}|${b.n}`; if (b.old) { a.dataset.bylOld = b.old; if (day) a.dataset.bylDay = day; }
      a.textContent = t.slice(b.i, b.i + b.len);
      frag.appendChild(a); at = b.i + b.len;
    }
    frag.appendChild(document.createTextNode(t.slice(at)));
    x.n.replaceWith(frag);
  }
}
async function bylSheet(spec, old = '', judged = '') {
  const [law, n] = String(spec || '').split('|');
  if (!law || !n) return;
  // (the day the citation names; a bare 구 — '구 식품위생법 시행규칙 [별표 15]' — by the judgment's own day: the 별표 as it read then)
  const named = dotDayOf(old), day = named || (old ? dotDayOf(judged) : ''), before = !!named && / 전(?:의 것)?\s*$|전의\s*것|개정\s*전|되기\s*전/.test(old || '');
  // (from a decision's or a judgment's sheet: ‹ goes back to it, where it was)
  const st = history.state, from = !S.readerId && st && st.sheet && st.rec && document.querySelector('.sheet-wrap') ? { ...st.rec, scroll: (document.querySelector('.sheet-wrap .sheet') || {}).scrollTop || 0 } : null;
  const box = sheet(`<div class="cs-head">${from ? `<button class="ib cs-back" aria-label="뒤로">${I.back}</button>` : ''}<h2>[별표 ${esc(n)}]</h2></div><div class="cs-body"><p class="cs-meta">${esc(law)}</p><p class="cs-wait">별표를 찾는 중…</p></div>`);
  box.classList.add('case-sheet', 'byl-sheet');
  if (from) $('.cs-back', box).onclick = () => reopenSheet(from);
  const body = $('.cs-body', box), h = $('h2', box);
  const b = typeof laws.byl === 'function' ? await laws.byl(law, n, day ? { date: day, before } : {}).catch(() => null) : null;
  if (!box.isConnected) return;
  const search = (b && b.search) || laws.lawGoKr.law(law);
  if (b && b.title) h.textContent = b.title;
  const links = (b && b.links) || [];
  const at = b && b.at ? `${histDate(b.at)} 공포된 판` : '';
  // A date selects the latest text promulgated by then; it does not itself establish the law applicable to the dispute.
  // Trust only the explicit basis from laws.byl, never infer a historical match from at <= day.
  const then = !!(old && day && b && b.basis === 'promulgated' && !b.unavailable && !b.missing);
  if (b && b.unavailable) h.textContent = `[별표 ${n}] (과거 원문 확인 필요)`;
  else if (b && b.missing) h.textContent = `[별표 ${n}] (해당 판본에 없음)`;
  if (old && !then && b && b.title && !b.unavailable && !b.missing) h.textContent = `[별표 ${n}] (지금의 별표)`;
  const oldNote = !old ? '' : b && b.unavailable
    ? `기준일(${esc(day)})까지 공포된 판본을 확인하지 못해 현행 별표로 대체하지 않았습니다`
    : b && b.missing ? `기준일(${esc(day)})까지 공포된 확인 가능한 판본에는 [별표 ${esc(n)}]가 없습니다`
    : then ? `기준일(${esc(day)})까지 공포된 판의 별표입니다 · 적용 여부는 시행일·부칙과 판결문을 확인하세요`
    : `인용된 것은 개정 전(구법)의 별표입니다 · 아래는 지금의 [별표 ${esc(n)}]${b && b.name ? `(${esc(b.name)})` : ''}로, 그때와 다른 표일 수 있습니다`;
  const basisMeta = b && b.unavailable ? `기준일 ${day} · 판본 미확인` : old && !then && b && !b.basis && b.at ? `지금의 판 (${histDate(b.at)} 공포)` : at;
  body.innerHTML = `<p class="cs-meta">${esc([(old ? '구 ' : '') + law, basisMeta].filter(Boolean).join(' · '))}</p>
    ${oldNote ? `<p class="lc-ahead lc-old">${oldNote}</p>` : ''}
    ${b && b.gone ? '<p class="cs-wait">이 판에서는 삭제된 별표입니다.</p>' : ''}
    ${links.length ? `<p class="cs-wait">별표는 표와 그림이 많아 국가법령정보센터의 원문(PDF·HWP)으로 봅니다</p><div class="cs-out byl-links">${links.map((x) => `<a class="btn ghost small" href="${safeHref(x.url)}" target="_blank" rel="noopener">원문 ${x.kind === 'pdf' ? 'PDF' : 'HWP'}</a>`).join('')}</div>`
      : `<p class="cs-wait">${b && b.unavailable ? '그 기준일의 별표 원문을 확인할 수 없습니다' : b && b.missing ? '확인한 과거 판본에는 이 번호의 별표가 없습니다' : '이 별표의 원문 주소를 찾지 못했습니다 · 국가법령정보센터의 이 법령 화면에서 ‘별표·서식’을 보세요'}</p>`}
    <p class="cs-out"><a class="btn ghost small" href="${safeHref(search)}" target="_blank" rel="noopener">국가법령정보센터에서 ${esc(law)} 보기</a>${old ? `<a class="btn ghost small" href="${laws.lawGoKr.oldNew(law)}" target="_blank" rel="noopener">신구법 비교</a>` : ''}</p>`;
}
document.addEventListener('click', (e) => {
  const a = e.target && e.target.closest && e.target.closest('[data-byl]');
  if (!a) return;
  e.preventDefault(); e.stopPropagation();
  bylSheet(a.dataset.byl, a.dataset.bylOld || '', a.dataset.bylDay || '');
}, true);

// note: what the copied text leaves unsaid, said with it ('판례집 상·하 권은 확인하지 못했습니다')
async function copyText(t, note = '') {
  try { await navigator.clipboard.writeText(t); toast(note ? `복사했습니다 · ${note}` : '복사했습니다', note ? 4200 : 2600); } catch (e) { toast('복사하지 못했습니다'); }
}

const textAsking = new Map();   // a paper's texts asked for once at a time (찾기 and the background fetch share one answer)
let texted = new Set();         // the papers whose texts are kept on this device
async function textOf(f) {
  const t = await store.get('texts', f.id);
  if (t && (!f.ocr || t.ocr === f.ocr)) return t;   // a scan read since then: its texts now have the words
  if (!navigator.onLine) return t || null;
  if (!textAsking.has(f.id)) {
    textAsking.set(f.id, (async () => {
      const s = await pdfkit.gunzipJSON(await api.getMeta(f.id, 'text'));
      await store.put('texts', f.id, s); texted.add(f.id);
      notePaper(f.id, s);
      return s;
    })().finally(() => textAsking.delete(f.id)));
  }
  return textAsking.get(f.id);
}
// the paper being opened comes first: what is fetched in the background waits until its first pages are drawn
let fgUntil = 0;
async function fgWait() { while (Date.now() < fgUntil) await new Promise((r) => setTimeout(r, 250)); }

/* ---------- thumbnails: from this device, else fetched once ---------- */
let thumbIO = null;
function lazyThumbs() {
  if (!thumbIO) thumbIO = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { thumbIO.unobserve(e.target); loadThumb(e.target); } }, { rootMargin: '300px' });
  document.querySelectorAll('[data-thumb]:not([data-done])').forEach((t) => {
    t.dataset.done = '1';
    const id = t.dataset.thumb; if (!id) return;
    const url = thumbUrls.get(id);
    if (url) { t.style.backgroundImage = `url("${url}")`; t.classList.add('has'); return; }   // held already: drawn at once, so a list drawn again does not blink
    thumbIO.observe(t);
  });
}
const thumbUrls = new Map();
async function loadThumb(span) {
  const id = span.dataset.thumb;
  try {
    let url = thumbUrls.get(id);
    if (!url) {
      let b = await store.get('thumbs', id);
      if (!b) { if (!navigator.onLine) return; await fgWait(); b = await api.getMeta(id, 'thumb'); await store.put('thumbs', id, b); }
      url = URL.createObjectURL(b); thumbUrls.set(id, url);
    }
    span.style.backgroundImage = `url("${url}")`; span.classList.add('has');
  } catch (e) { /* plain placeholder */ }
}

/* ---------- clicks in the list ---------- */
let pressedAt = 0;
function onContentClick(e) {
  if (Date.now() - pressedAt < 800) return;   // the tap that ended a long press
  const t = e.target;
  const findTitle=t.closest('[data-find-title]');
  if (findTitle) {copyText(findTitle.dataset.findTitle,'학회 검색창에 붙여넣으세요');return;}
  const co = t.closest('[data-case-open]'); if (co) { caseSheet(co.dataset.caseOpen, [], hintOf(co)); return; }
  const cc = t.closest('[data-court-open]'); if (cc) { courtSheet(cc.dataset.courtOpen); return; }
  const ru = t.closest('[data-rule]'); if (ru) { const r = ruleRows.get(ru.dataset.rule); if (r) ruleSheet(ru.dataset.rule.split(':')[0], r); return; }
  const il = t.closest('.case-ln');   // a citation inside an article's text: the decision, the judgment, or that article
  if (il) { if (il.dataset.case) caseSheet(il.dataset.case); else if (il.dataset.court) courtSheet(il.dataset.court); else if (il.dataset.art) lawGo(il.dataset.art, 'law', oldOf(il)); return; }
  const ty = t.closest('[data-tly]'); if (ty) { tlGo(ty); return; }
  const cno = t.closest('[data-copy-no]'); if (cno) { copyText(cno.dataset.copyNo, cases.COPY_NO || '검색 창에 사건번호를 붙여 넣으세요'); return; }   // (and the link opens)
  const example = t.closest('.src-guide [data-pq]');
  if (example) { S.pj = ''; S.pjv = ''; S.pk = 'ARTICLE'; S.ks = 'rel'; paperGo(example.dataset.pq); return; }
  const pq = t.closest('[data-pq]'); if (pq) { paperGo(pq.dataset.pq); return; }
  const pw = t.closest('[data-who]'); if (pw) { researcherSheet(pw.dataset.who, pw.dataset.aid); return; }
  const pp = t.closest('[data-paper]'); if (pp) { const row = ppRows.get(pp.dataset.paper); if (row) paperSheet(row); return; }
  const rcd = t.closest('[data-rc-del], [data-rc-clear]');
  if (rcd) { if (rcd.dataset.rcClear) forgetRecent(rcd.dataset.rcClear, null, rcd); else forgetRecent(rcd.dataset.rcDel, rcd.dataset.rcQ, rcd); return; }
  const lq = t.closest('[data-lq], [data-cq]'); if (lq) { if (lq.dataset.cq !== undefined) lawGo(lq.dataset.cq, 'cases'); else lawGo(lq.dataset.lq); return; }   // a law (법령) or its cases (판례)
  const ho = t.closest('[data-holding]'); if (ho) { holdingSheet(ho.dataset.holding, ho.dataset.title, ho.dataset.q); return; }
  const bl = t.closest('[data-bill]'); if (bl) { const b = billRows.get(bl.dataset.bill); if (b) billSheet(b.x, b.law); return; }
  const jn = t.closest('.pp-jn'); if (jn) { openJournal(jn.dataset.jn, jn.dataset.jp); return; }
  const kc = t.closest('[data-kci]'); if (kc) { const x = kciRows.get(kc.dataset.kci); if (x) kciSheet(x); return; }
  if (t.closest('[data-selall]')) { pickAll(); return; }
  const mfb = t.closest('[data-mf]'); if (mfb) { setMarkFilter(mfb.dataset.mf); return; }
  if (t.closest('[data-go-trash]')) { $('.trash-btn').click(); return; }
  const ck = t.closest('[data-ck]');
  if (ck) { const row = ck.closest('.row'); if (row) { pick(row.dataset.file ? { file: row.dataset.file } : { folder: row.dataset.fid }); } return; }
  const up = t.closest('[data-t="upload"]'); if (up) { uploadBox(); return; }
  const ab = t.closest('[data-attic-back]'); if (ab) { atticBack(ab.dataset.atticBack); return; }
  const r = t.closest('[data-restore]'); if (r) { doOps([{ op: 'restoreFile', id: r.dataset.restore }], '되살렸습니다'); return; }
  const rf = t.closest('[data-restore-folder]'); if (rf) { doOps([{ op: 'restoreFolder', id: rf.dataset.restoreFolder }], '되살렸습니다'); return; }
  const p = t.closest('[data-purge]'); if (p) { confirmBox('영구 삭제', '이 파일과 표시를 휴지통에서 지웁니다. 60일 동안은 보관고에서 되살릴 수 있습니다.', '영구 삭제', true).then((ok) => ok && doOps([{ op: 'purgeFile', id: p.dataset.purge }], '지웠습니다')); return; }
  const pf = t.closest('[data-purge-folder]'); if (pf) { confirmBox('영구 삭제', '이 폴더와 안의 파일을 휴지통에서 지웁니다. 파일은 60일 동안 보관고에서 되살릴 수 있습니다.', '영구 삭제', true).then((ok) => ok && doOps([{ op: 'purgeFolder', id: pf.dataset.purgeFolder }], '지웠습니다')); return; }
  const edit = t.closest('[data-edit-pub]');
  if (edit && !S.select && S.view.kind !== 'trash') {
    const f = fileById(edit.dataset.editPub);
    if (f) pubEditSheet(f);
    return;
  }
  const mm = t.closest('[data-menu]'); if (mm) { const b = mm.getBoundingClientRect(); fileMenu(mm.dataset.menu, b.right, b.bottom); return; }
  const chk = t.closest('[data-chk]'); if (chk && !S.select) { checkSheet(chk.dataset.chk); return; }   // (확인 필요 on a row)
  // (확인 필요 is a small chip: a finger's tap just beside it — within 12px above or below, 8px to a side — is a tap on it, not on
  // the row that opens the reader; its look stays as it is, only where it answers grows)
  if (!S.select && e.detail > 0) {
    const rw = t.closest('.row'), c = rw && rw.querySelector('.sub-chk[data-chk]');
    const b = c && c.getBoundingClientRect();
    if (b && b.width && e.clientX >= b.left - 8 && e.clientX <= b.right + 8 && e.clientY >= b.top - 12 && e.clientY <= b.bottom + 12) { checkSheet(c.dataset.chk); return; }
  }
  const fm = t.closest('[data-fmenu]'); if (fm) { const b = fm.getBoundingClientRect(); folderMenu(fm.dataset.fmenu, b.right, b.bottom); return; }
  const sn = t.closest('[data-open]'); if (sn) { openFile(sn.dataset.open, sn.dataset.mark ? { page: Number(sn.dataset.page), mark: sn.dataset.mark } : sn.dataset.page != null ? { page: Number(sn.dataset.page), query: sn.dataset.q } : {}); return; }
  const row = t.closest('.row');
  if (!row) return;
  if (S.select) { pick(row.dataset.file ? { file: row.dataset.file } : { folder: row.dataset.fid }); return; }
  // (a folder opens at one click or tap, with any pointer: the double click once asked of a mouse is gone (12.11, the owner:
  // an iPad would not open folders))
  if (row.dataset.fid) { noteScroll(); S.view = { kind: 'home', folder: row.dataset.fid }; S.q = ''; $('.find input').value = ''; render(); nav(); scrollBackTo(secScroll.get(secKey()) || 0); return; }
  if (row.dataset.file && S.view.kind !== 'trash') openFile(row.dataset.file);
}
function toggleSet(set, v) { if (set.has(v)) set.delete(v); else set.add(v); }
function pick(it) {   // tick or untick one row; with nothing ticked the selection ends
  if (!S.select) S.select = { files: new Set(), folders: new Set() };
  if (it.file) toggleSet(S.select.files, it.file); else if (it.folder) toggleSet(S.select.folders, it.folder);
  if (!S.select.files.size && !S.select.folders.size) S.select = null;
  render();
}
function startSelect(first) {
  S.select = { files: new Set(), folders: new Set() };
  if (first && first.file) S.select.files.add(first.file);
  if (first && first.folder) S.select.folders.add(first.folder);
  if (navigator.vibrate) navigator.vibrate(10);
  render();
}

function onTools(e) { const b = e.target.closest('[data-t]'); if (b) toolDo(b.dataset.t, b); }
async function toolDo(t, b) {
  if (t === 'upload') uploadBox();
  else if (t === 'newfolder') {
    const name = await promptBox('새 폴더', '폴더 이름', '', '만들기');
    if (name) doOps([{ op: 'addFolder', folder: { id: 'f_' + rid(10), name, parent: S.view.folder || null } }]);
  } else if (t === 'add') {   // (a phone's ＋: what the wide bar shows as buttons)
    const k = await menu(b.getBoundingClientRect(), [['newfolder', '새 폴더'], ['upload', 'PDF 올리기'], ...(S.view.folder ? [['saveall', '이 폴더 모두 저장']] : []), ['-'], ['select', '여러 개 고르기']], null);
    if (k) toolDo(k, b);
  } else if (t === 'sort') {
    // (a phone: the marks to see by are here too — its list has no heading line to hold them)
    const mfs = narrow() && anyMarked() ? [['-'], ['mf:', '모든 논문 보기'], ...Object.entries(MFS).map(([k, m]) => ['mf:' + k, `${m.glyph} ${m.name()}만 보기`])] : [];
    const k = await menu(b.getBoundingClientRect(), [...SORTS, ...mfs], [S.sort, 'mf:' + markFilter]);
    if (k && k.startsWith('mf:')) setMarkFilter(k.slice(3));
    else if (k) { S.sort = k; render(); }
  } else if (t === 'saveall') bulk.save(S.view.folder ? { folder: S.view.folder } : {});
  else if (t === 'save' && S.select) {
    const sel = { files: [...S.select.files], folders: [...S.select.folders] };
    bulk.save(sel, () => { S.select = null; render(); });   // (picking ends once the saving starts; 취소 keeps it)
  } else if (t === 'select') startSelect();
  else if (t === 'endsel') { S.select = null; render(); }
  else if (t === 'selall') pickAll();
  else if (t === 'trash' && S.select) {
    const files = [...S.select.files], folders = [...S.select.folders];
    toTrash(files, folders, () => { S.select = null; });   // (picking ends once they go; Esc or 취소 on the question keeps it)
  } else if (t === 'move' && S.select) {
    const avoid = new Set(S.select.folders);
    const to = await pickFolder('옮길 곳', avoid);
    if (to === undefined) return;
    const ops = [...S.select.files].map((id) => ({ op: 'updateFile', id, set: { folder: to } })).concat([...S.select.folders].filter((id) => id !== to).map((id) => ({ op: 'moveFolder', id, parent: to })));
    S.select = null; doOps(ops, '옮겼습니다');
  } else if (t === 'empty') {
    if (await confirmBox('휴지통 비우기', '휴지통의 모든 파일과 폴더를 지웁니다. 파일은 60일 동안 보관고에서 되살릴 수 있습니다.', '모두 지우기', true)) doOps([{ op: 'emptyTrash' }], '휴지통을 비웠습니다');
  }
}

async function fileMenu(id, x, y) {
  const f = fileById(id); if (!f) return;
  const k = await menu({ left: x, right: x, top: y, bottom: y }, [['marks', f.stars || 0], ...(offerOf(f) ? [['check', '정보 확인']] : []), ['rename', '이름 바꾸기'], ['move', '옮기기'], ['share', '공유하기'], ['paper', '학술지 정보 수정'], ['-'], ...(needsOcr(f) && isScan(f) ? [['ocr', OCR.id === f.id ? '글자 읽는 중…' : '글자 읽기 (스캔본)']] : []), ['back', '예전 표시 되살리기'], ['clear', '표시 모두 지우기', 'danger'], ['trash', '휴지통으로', 'danger']], null, { title: stem(f.name), sub: paperLineText(f) || (f.pages ? f.pages + '쪽' : '') });
  if (k && k.startsWith('g:')) { const g = Number(k.slice(2)); rate(id, g === (f.stars || 0) ? 0 : g); return; }
  if (k === 'rename') renameFile(id);
  else if (k === 'check') checkSheet(id);
  else if (k === 'move') { const to = await pickFolder('옮길 곳'); if (to !== undefined) doOps([{ op: 'updateFile', id, set: { folder: to } }], '옮겼습니다'); }
  else if (k === 'share') shareSheet(f);
  else if (k === 'paper') pubEditSheet(f);
  else if (k === 'clear') clearAllMarks(f);
  else if (k === 'back') marksBack(f);
  else if (k === 'ocr') { if (OCR.id === f.id) return; if (ocrRun) { toast('다른 스캔본을 읽는 중입니다. 끝나면 이어서 읽습니다'); return; } toast('글자를 읽기 시작했습니다. 쪽마다 몇 초씩 걸립니다', 4000); ocrQueue(f.id); }
  else if (k === 'trash') toTrash([id], []);
}
// to the trash: many at once, or a folder with something in it, asked first (Esc or 취소 keeps them); then 되돌리기 on the
// toast for a few seconds puts them back where they were
async function toTrash(files, folders, going = () => {}) {
  const n = files.length + folders.length; if (!n) return false;
  const inner = folders.length ? liveFiles().filter((f) => f.folder && folderPath(f.folder).some((x) => folders.includes(x.id))).length : 0;
  const full = folders.some((id) => childFolders(id).length) || inner > 0;
  if (n >= 5 || full) {
    const what = [files.length ? `파일 ${files.length}개` : '', folders.length ? `폴더 ${folders.length}개${inner ? `(안의 파일 ${inner}개 포함)` : ''}` : ''].filter(Boolean).join('와 ');
    if (!await confirmBox('휴지통으로 옮기기', `${what}를 휴지통으로 옮깁니다. 7일 안에는 휴지통에서 되살릴 수 있습니다.`, '휴지통으로', true)) return false;
  }
  going();
  const r = await doOps(files.map((id) => ({ op: 'trashFile', id })).concat(folders.map((id) => ({ op: 'trashFolder', id }))));
  if (!r) return false;
  if ((r.results || []).some((x) => !x.ok)) return true;   // (doOps said what went wrong)
  const back = folders.map((id) => ({ op: 'restoreFolder', id })).concat(files.map((id) => ({ op: 'restoreFile', id })));   // (folders first: a file goes back into its folder)
  toast(n > 1 ? `${n}개를 휴지통으로 옮겼습니다` : '휴지통으로 옮겼습니다', 8000, { label: '되돌리기', fn: () => doOps(back, '되돌렸습니다') });
  return true;
}

/* ---------- ★ △ ✕ on the cover (works offline too: kept here and sent when the internet is back) ---------- */
async function rate(id, n) {
  const f = fileById(id); if (!f) return;
  const at = Date.now();   // when it was given: the server keeps the newer of this and another device's (a ✕ given later elsewhere wins)
  const op = { op: 'updateFile', id, set: { stars: n }, at };
  const was = f.stars || 0;
  f.stars = n; f.rated = n ? at : null; f.starsAt = at;   // shown at once
  justRated = n ? { id, at } : null;
  if (S.reader && S.readerId === id) S.reader.setStars(n);
  render();
  if (n === -3 && was !== -3) toast(`‘${markName(-3)}’으로 표시했습니다`, 5000, { label: '되돌리기', fn: () => rate(id, was) });
  const q = ((await store.get('kv', 'pendingOps')) || []).filter((x) => !(x.op === 'updateFile' && x.id === id && 'stars' in x.set));
  q.push(op); await store.put('kv', 'pendingOps', q); await store.put('kv', 'index', S.index);
  flushOps();
}
let flushing = null;
async function flushOps() {   // changes made without internet, in order, each with its time: the server keeps whichever is newer
  if (flushing || !navigator.onLine) return flushing;
  flushing = (async () => {
    let left = [];
    try {
      const q = (await store.get('kv', 'pendingOps')) || [];
      if (!q.length) return;
      // (each with when it is sent, by this device's clock as its at is: the server takes the mark's age from the two, so a
      // device clock running slow or fast does not matter)
      const sent = Date.now();
      const r = await api.ops(q.map((o) => (o.at ? { ...o, sent } : o)));
      // (what the server adds to this device's times: it wrote these at index.updated and took each mark as given at
      // index.updated − (sent − at), i.e. at + this. applyPending sets a mark still queued beside the server's so, and a
      // mark given just after another one on its way is not taken for the older)
      if (r.index && Number.isFinite(r.index.updated)) clockSkew = r.index.updated - sent;
      // what was sent goes from the queue, and only that: a mark given meanwhile took its file's earlier one's place in the
      // queue (rate), so the queue is not just longer — counting off q.length lost that newer mark
      const gone = q.map((o) => JSON.stringify(o));
      left = ((await store.get('kv', 'pendingOps')) || []).filter((o) => { const i = gone.indexOf(JSON.stringify(o)); if (i < 0) return true; gone.splice(i, 1); return false; });
      await store.put('kv', 'pendingOps', left);
      S.index = r.index; applyPending(left); await store.put('kv', 'index', S.index); syncTags.lib = ''; noteGone();
      if (S.reader) { renderUsage(); readerSync(); } else renderBg();
    } catch (e) { left = []; /* kept; sent later */ } finally { flushing = null; }
    if (left.length) flushOps();   // (given while these were on their way: sent now, not at the next return to the app)
  })();
  return flushing;
}
let clockSkew = 0;
function applyPending(q) {   // (a mark another device gave after this one was queued stays: the server keeps it too)
  for (const o of q || []) if (o.op === 'updateFile') { const f = fileById(o.id); if (f && 'stars' in o.set && !(o.at && (f.starsAt || f.rated || 0) > o.at + clockSkew)) f.stars = o.set.stars; }
}

/* ---------- clear every mark in a file (the PDF itself is untouched); undo from the toast ---------- */
async function clearAllMarks(f) {
  const all = await loadMarks(f.id);
  const live = all.filter((m) => !m.del);
  if (!live.length) { toast('지울 표시가 없습니다'); return; }
  if (!await confirmBox('표시 모두 지우기', `「${stem(f.name)}」의 표시(밑줄·형광펜) ${live.length}개를 모두 지웁니다. PDF 원본은 그대로입니다.`, '모두 지우기', true)) return;
  const t = Date.now();
  const next = all.map((m) => (m.del ? m : { id: m.id, del: true, t }));
  await saveMarks(f.id, next);
  if (S.reader && S.readerId === f.id) S.reader.setRemoteMarks(next);
  toast(`표시 ${live.length}개를 지웠습니다`, 9000, { label: '되돌리기', fn: async () => {
    const rec = await store.get('marks', f.id);
    const back = mergeMarks(rec ? rec.marks : next, live.map((m) => ({ ...m, t: Date.now() })));
    await saveMarks(f.id, back);
    if (S.reader && S.readerId === f.id) S.reader.setRemoteMarks(back);
    toast('되돌렸습니다');
  } });
}
async function folderMenu(id, x, y) {
  const f = folderById(id); if (!f) return;
  const k = await menu({ left: x, right: x, top: y, bottom: y }, [['rename', '이름 바꾸기'], ['move', '옮기기'], ['save', bulk.onPC() ? 'PC에 모두 저장' : '모두 저장'], ['-'], ['trash', '휴지통으로', 'danger']], null, { title: f.name, sub: '폴더' });
  if (k === 'rename') { const n = await promptBox('폴더 이름 바꾸기', '폴더 이름', f.name, '바꾸기'); if (n) doOps([{ op: 'renameFolder', id, name: n }]); }
  else if (k === 'move') { const to = await pickFolder('옮길 곳', new Set([id])); if (to !== undefined && to !== id) doOps([{ op: 'moveFolder', id, parent: to }], '옮겼습니다'); }
  else if (k === 'save') bulk.save({ folder: id });
  else if (k === 'trash') toTrash([], [id]);
}

// (a change the server is slow to take says so after half a second — '저장하는 중…' — and the same change pressed again while
// the first is on its way is not sent twice: two folders of one name from one impatient tap)
const opsBusy = new Set();
async function doOps(ops, done) {
  if (noNet()) { toast(unreached('할 수 있습니다')); return false; }
  const key = JSON.stringify(ops);
  if (opsBusy.has(key)) return false;
  opsBusy.add(key);
  let slowShown = false;
  const slow = setTimeout(() => { slowShown = true; toast('저장하는 중…', 20000); }, 500);
  const settle = () => { clearTimeout(slow); opsBusy.delete(key); };
  try {
    let r;
    try { r = await api.ops(ops); } finally { settle(); }
    if (slowShown && !done) hideToast();
    S.index = r.index; await store.put('kv', 'index', r.index); noteGone(true);
    if (ops.some((o) => /^purge|^emptyTrash$/.test(o.op))) atticAt = 0;   // (the attic has them now: asked again as the trash is drawn)
    const bad = (r.results || []).find((x) => !x.ok);
    if (S.reader) readerSync();
    render();
    if (bad) toast(bad.error === 'cycle' ? '폴더를 그 안의 폴더로 옮길 수는 없습니다' : bad.error === 'no_folder' ? '그 폴더가 더 이상 없습니다' : '일부를 처리하지 못했습니다');
    else if (done) toast(done);
    return r;
  } catch (e) {
    toast(offline(e) ? (noNet() ? unreached('할 수 있습니다') : '책장 서버에 닿지 않아 하지 못했습니다 · 잠시 뒤 다시 해 주세요') : '처리하지 못했습니다. 다시 해 주세요.', 4200);
    return false;
  }
}

/* ================= upload ================= */
// files dropped in: a dropped folder is opened, and the folders inside it, for its PDFs
function filesFromDrop(dt) {
  if (!dt) return Promise.resolve([]);
  const plain = [...(dt.files || [])];   // read now: the drop's data is gone once this handler returns
  const entries = [...(dt.items || [])].filter((i) => i.kind === 'file' && i.webkitGetAsEntry).map((i) => i.webkitGetAsEntry()).filter(Boolean);
  if (!entries.some((en) => en.isDirectory)) return Promise.resolve(plain);
  const out = [];
  const walk = async (en, depth) => {
    if (out.length >= 5000 || depth > 12) return;
    if (en.isFile) { if (/\.pdf$/i.test(en.name)) { try { out.push(await new Promise((res, rej) => en.file(res, rej))); } catch (e) { /* unreadable */ } } return; }
    if (!en.isDirectory) return;
    const r = en.createReader();
    for (;;) {
      const batch = await new Promise((res) => r.readEntries(res, () => res([])));
      if (!batch.length) break;
      for (const c of batch) await walk(c, depth + 1);
    }
  };
  return (async () => { for (const en of entries) await walk(en, 0); if (!out.length) toast('넣은 폴더에 PDF가 없습니다'); return out; })();
}
function uploadBox() {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) { $('.file-in').click(); return; }   // iPad, phone: the system picker
  const where = S.view.kind === 'home' && S.view.folder ? folderPath(S.view.folder).map((f) => f.name).join(' › ') : '책장';
  const box = sheet(`<h2>PDF 올리기</h2><div class="drop-zone" tabindex="0">${I.up}<p>PDF를 여기로 끌어다 놓으세요</p><div class="pick-row"><button class="btn primary pick-file">파일 고르기</button><button class="btn pick-dir">폴더째 고르기</button></div></div><p class="drop-where">올릴 곳 · ${esc(where)}</p>`);
  const z = $('.drop-zone', box);
  const has = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  z.ondragenter = z.ondragover = (e) => { if (!has(e)) return; e.preventDefault(); e.stopPropagation(); z.classList.add('over'); };
  z.ondragleave = (e) => { if (!z.contains(e.relatedTarget)) z.classList.remove('over'); };
  z.ondrop = (e) => { e.preventDefault(); e.stopPropagation(); const got = filesFromDrop(e.dataTransfer); closeSheet(); got.then((fs) => { if (fs.length) upload(fs); }); };
  $('.pick-file', box).onclick = () => { closeSheet(); $('.file-in').click(); };
  $('.pick-dir', box).onclick = () => { closeSheet(); $('.dir-in').click(); };
}
const FULL_MSG = '자리가 없습니다';   // the panel says once, above the rows, what to do
async function upload(fileList,kciOriginal='') {
  const pdfs = fileList.filter((f) => /\.pdf$/i.test(f.name) || f.type === 'application/pdf');
  const skipped = fileList.length - pdfs.length;
  if (skipped) toast(`PDF가 아닌 파일 ${skipped}개는 건너뛰었습니다`);
  if (!pdfs.length) return;
  const folder = S.view.kind === 'home' ? (S.view.folder || null) : null;
  // Keep the KCI identifier for bibliography checks even with a readable display name.
  const orig=pdfs.length===1 && /^KCI_FI\d{9}\.pdf$/.test(kciOriginal)?kciOriginal:'';
  for (const file of pdfs) S.uploads.push({ key: rid(8), file, name: file.name, orig, size: file.size, folder, status: 'wait', p: 0 });
  renderUploads();
  pumpUploads();
}
let running = 0;
function pumpUploads() {
  while (running < 2) {
    const u = S.uploads.find((x) => x.status === 'wait');
    if (!u) break;
    running++;
    uploadOne(u).finally(() => { running--; renderUploads(); pumpUploads(); });
  }
}
async function uploadOne(u) {
  const set = (status, extra = {}) => { Object.assign(u, { status }, extra); renderUploads(); };
  try {
    set('read');
    const buf = await u.file.arrayBuffer();
    if (!/%PDF-/.test(new TextDecoder('latin1').decode(new Uint8Array(buf, 0, Math.min(1024, buf.byteLength))))) { set('error', { msg: 'PDF 파일이 아닙니다' }); return; }
    const id = await pdfkit.sha256id(buf);
    u.id = id;
    if (!fileById(id) && S.index.files.reduce((s, f) => s + (f.size || 0), 0) + buf.byteLength > CAP) { set('error', { msg: FULL_MSG, full: true }); return; }
    const have = fileById(id);
    if (have && !have.trashed && !folderTrashed(have.folder)) { set('dup', { msg: `이미 있습니다${have.folder ? ' · ' + ((folderById(have.folder) || {}).name || '') : ''}`, have: have.id }); return; }
    let doc;
    try { doc = await pdfkit.openBytes(buf); }
    catch (e) { set('error', { msg: e && e.name === 'PasswordException' ? '암호가 걸린 PDF는 올릴 수 없습니다' : '열 수 없는 PDF입니다' }); return; }
    const pages = doc.numPages;
    if (!u.orig) u.orig = u.name = naming.tidyFileName(u.name);   // (….pdf.pdf, a stray ` at the end: the file's own name, tidied)
    // what the first page says: "저자_제목" and where it was published — written only where it is sure (biblio.confirm: two
    // witnesses); what is not is looked up in the catalogues next (libraryInfo), and offered if they do not bear it out
    let first = null, c = null;
    try {
      const p1 = (await pdfkit.pageItems(doc, 0)).page;
      const p2 = pages > 1 ? (await pdfkit.pageItems(doc, 1)).page : null;
      first = await nameFromBand(doc, p1, p2, naming.withFileName(naming.readFirstPages(p1, p2, await morePages(doc), await kci.names()), u.orig || u.name), u.orig || u.name);
      c = await confirmOf({ orig: u.orig, name: u.name, folder: u.folder }, first);
      if (S.prefs.autoName !== false && c && c.name) { u.name = c.name + '.pdf'; renderUploads(); }
    } catch (e) { /* keeps the file's own name */ }
    let thumb = null;
    try { thumb = await pdfkit.thumbnail(doc); } catch (e) { /* no picture */ }
    set('up', { p: 0 });
    await api.uploadFile(id, new Blob([buf], { type: 'application/pdf' }), (p) => { u.p = p; renderUploads(); });
    if (thumb) { try { await api.putMeta(id, 'thumb', thumb, 'image/jpeg'); await store.put('thumbs', id, thumb); } catch (e) { thumb = null; } }
    const r = await api.ops([{ op: 'addFile', file: { id, name: u.name, orig: u.orig, folder: u.folder, size: buf.byteLength, pages, thumb: !!thumb, text: false } }]);
    const res = r.results[0];
    if (!res.ok && res.error === 'no_folder') await api.ops([{ op: 'addFile', file: { id, name: u.name, orig: u.orig, folder: null, size: buf.byteLength, pages, thumb: !!thumb, text: false } }]);
    S.index = r.index;
    await store.put('files', id, new Blob([buf], { type: 'application/pdf' })); S.cached.add(id);
    renderBg();
    set('index', { p: 0 });
    // page texts for search: after the file is safely stored, so a failure here never loses the upload
    try {
      const t = await pdfkit.textIndex(doc, A, (p) => { u.p = p; renderUploads(); });
      stampPaper(t, paperOf(c && c.line));
      notePaper(id, t);
      const gz = await pdfkit.gzipJSON(t);
      await api.putMeta(id, 'text', gz, 'application/gzip');
      await store.put('texts', id, t);
      const scan = (await pdfkit.picturePages(doc, t.pages).catch(() => [])).length;   // a scan: its words are read next (글자 읽기)
      const r2 = await api.ops([{ op: 'updateFile', id, set: { text: true, ...(scan ? { scan } : {}) } }]);
      S.index = r2.index;
      if (scan) ocrSoon(1500);
    } catch (e) { /* search will not include this file */ }
    doc.destroy();
    await store.put('kv', 'index', S.index);
    readings.set(id, first); await confirmLater(id); upNew.add(id);
    set('done');
    renderBg();
    libSoon();   // what its first page did not say: asked of the libraries now, not at the next start
    // (the word on what wants the owner's look comes once the catalogues answered — or a minute after the last upload)
    clearTimeout(upCheck.t); upCheck.t = setTimeout(() => upCheck(true), 60000);
  } catch (e) {
    set('error', { msg: offline(e) ? (noNet() ? '인터넷 연결이 끊겼습니다' : '책장 서버에 닿지 않습니다') : e.code === 'full' ? FULL_MSG : e.code === 'too_large' ? '파일이 너무 큽니다' : '올리지 못했습니다', full: e.code === 'full' });
  }
}
function renderUploads() {
  const box = $('.uploads'); if (!box) return;
  const room = (px) => { const v = px ? px + 'px' : ''; if (document.documentElement.style.getPropertyValue('--up-room') !== v) { if (v) document.documentElement.style.setProperty('--up-room', v); else document.documentElement.style.removeProperty('--up-room'); } };
  if (!S.uploads.length) { if (!box.hidden) box.hidden = true; room(0); return; }
  const active = S.uploads.filter((u) => !['done', 'dup', 'error'].includes(u.status)).length;
  const label = { wait: '기다리는 중', read: '확인하는 중', up: '올리는 중', index: '본문 색인 중', done: '완료', dup: '', error: '' };
  if (box.hidden) box.hidden = false;
  // (the panel's frame once; its head drawn only when it changes, its rows keyed: the row going up is drawn anew with each
  // step, the others — 열기 on a file already there, 다시 — stay the very buttons they are, so a press on one is never lost)
  if (!box._up || box._up.top.parentNode !== box || box._up.ul.parentNode !== box) { box.innerHTML = '<div class="up-top"></div><ul></ul>'; box._html = null; box._up = { top: box.firstElementChild, ul: box.lastElementChild }; }
  const chk = (u) => u.status === 'done' && u.id && !upNew.has(u.id) && !!offerOf(fileById(u.id));   // (once looked up: upCheck)
  const nChk = active ? 0 : S.uploads.filter(chk).length;
  paint(box._up.top, `<div class="up-h"><b>${active ? `올리는 중 ${S.uploads.length - active}/${S.uploads.length}` : '올리기 끝' + (nChk ? ` · ${nChk}편 확인 필요` : '')}</b>${active ? '' : '<button class="ib" data-x aria-label="닫기">' + I.close + '</button>'}</div>
    ${S.uploads.some((u) => u.status === 'error' && u.full) ? '<p class="up-note">무료 한도 9GB가 찼습니다. 휴지통을 비우거나 안 읽을 논문을 지운 뒤 <b>다시</b>를 누르세요.</p>' : ''}
    ${S.uploads.length > 30 ? `<p class="up-sum">${S.uploads.filter((u) => u.status === 'done').length}편 완료${S.uploads.filter((u) => u.status === 'dup').length ? ` · 이미 있던 ${S.uploads.filter((u) => u.status === 'dup').length}편` : ''}${S.uploads.filter((u) => u.status === 'error').length ? ` · 실패 ${S.uploads.filter((u) => u.status === 'error').length}편` : ''}${active ? ` · 남은 ${active}편` : ''}</p>` : ''}`);
  patchList(box._up.ul, (S.uploads.length > 30 ? S.uploads.filter((u) => !['done', 'dup', 'wait'].includes(u.status)).concat(S.uploads.filter((u) => u.status === 'wait').slice(0, 3)) : S.uploads), (u) => u.key, (u) => `<li class="${u.status}${u.status === 'dup' ? ' up-dup' : ''}"><span class="n">${esc(stem(u.name))}</span><span class="s">${u.msg ? esc(u.msg) : label[u.status]}${u.status === 'up' || u.status === 'index' ? ' ' + Math.round(u.p * 100) + '%' : ''}</span>${u.status === 'error' ? `<button class="btn small" data-retry="${u.key}">다시</button>` : u.status === 'dup' && u.have && fileById(u.have) ? `<button class="btn small ghost" data-up-open="${u.have}">열기</button>` : chk(u) ? `<button class="btn small ghost" data-up-chk="${u.id}">확인</button>` : ''}<i class="upbar"><b style="width:${u.status === 'done' || u.status === 'dup' ? 100 : Math.round((u.status === 'up' ? u.p * 0.9 : u.status === 'index' ? 0.9 + u.p * 0.1 : 0) * 100)}%"></b></i></li>`);
  // (a file already on the shelf is a finished one too — its row grey, with the way to it: the panel goes by itself 5 s after
  // the last one is done; one that failed keeps it, for 다시)
  room(Math.ceil(box.getBoundingClientRect().height) + 18);   // (the list's end kept clear of the panel: room at its foot, nothing above moves)
  clearTimeout(S.upT);
  const finished = () => S.uploads.length && S.uploads.every((u) => u.status === 'done' || u.status === 'dup');
  if (!active && finished()) S.upT = setTimeout(() => { if (finished()) { S.uploads = []; renderUploads(); } }, 5000);
  box.onclick = (e) => {
    if (e.target.closest('[data-x]')) { S.uploads = []; renderUploads(); return; }
    const uc = e.target.closest('[data-up-chk]'); if (uc) { checkSheet(uc.dataset.upChk); return; }
    const op = e.target.closest('[data-up-open]'); if (op) { S.uploads = S.uploads.filter((u) => u.have !== op.dataset.upOpen); renderUploads(); openFile(op.dataset.upOpen); return; }
    const r = e.target.closest('[data-retry]'); if (r) { const u = S.uploads.find((x) => x.key === r.dataset.retry); if (u) { u.status = 'wait'; u.msg = ''; u.full = false; u.p = 0; renderUploads(); pumpUploads(); } }
  };
}

/* ================= reading ================= */
async function getBytes(f, onProgress) {
  const b = await store.get('files', f.id);
  if (b) return b;
  const blob = await api.download('/files/' + f.id, onProgress);
  await store.put('files', f.id, blob); S.cached.add(f.id);
  if (f.text && !(f.id in S.info)) { clearTimeout(getBytes.t); getBytes.t = setTimeout(fillPaperInfo, 3000); }   // now its first page can be read here
  return blob;
}

/* A paper opens over the shelf. Its reader is made underneath, out of sight, and shown only once its first pages are drawn:
   switching between open papers keeps the one on screen (with a thin line at its top after 300 ms) until the next is ready —
   no '여는 중' card, no empty grey screen between the two. Only a first open that takes a while shows the card, after 250 ms
   (and the shelf stays under it until then). */
let openSeq = 0;
const LOADING = '<div class="loading"><div class="spin"></div><p>여는 중…</p><div class="lbar"><i></i></div></div>';
// Reader-only lookup. Local work happens on opening, external queries only on explicit submit.
function readerPrecedents(body,law,a) {
  const fold = el('details','legal-tool','<summary>관련 판결 · 쟁점별 찾기</summary>');
  body.append(fold);
  fold.ontoggle = () => {
    if (!fold.open || fold.dataset.ready) return;
    fold.dataset.ready='1';
    fold.insertAdjacentHTML('beforeend',`<form class="law-find"><input type="search" aria-label="판결 검색어" placeholder="쟁점 · 구성요건" maxlength="90"><button class="lf-ico" type="submit">검색</button></form><p role="status"></p><div class="list law-list"></div>`);
    const list=$('.law-list',fold),status=$('[role=status]',fold),input=$('input',fold);
    let turn=0;
    const run = async () => {
      const key=++turn, q=input.value.trim();
      list.replaceChildren();status.textContent='판결 조회 중…';
      try {
        const data=q ? await precq.search(q,1,12) : await precq.citingAll(law.full,a.art,a.sub,1,12);
        if (!fold.isConnected || key!==turn) return;
        const rows=data.rows.slice(0,12);
        status.textContent=(q ? '전체 판결에서 ‘'+q+'’' : '이 조문 인용 · 옛 조문 포함')+' · '+(data.total||0)+'건'+(data.total>rows.length?' 중 '+rows.length+'건 표시':'');
        list.innerHTML=rows.map(lawRow.court).join('');
        list.querySelectorAll('[data-court-open]').forEach(b=>{ b.dataset.court=b.dataset.courtOpen; b.removeAttribute('data-court-open'); });
      } catch { if(key===turn)status.textContent='판결 색인을 불러오지 못했습니다. 다시 검색해 주세요.'; }
    };
    $('form',fold).onsubmit=e=>{e.preventDefault();input.blur();run();};
    run();
  };
}
function readerAdmin(body,law,a) {
  const fold = el('details','legal-tool','<summary>법령해석례 · 행정심판 재결례</summary>');
  body.append(fold);
  fold.ontoggle = () => {
    if (!fold.open || fold.dataset.ready) return;
    fold.dataset.ready='1';
    const exp = el('div','law-list','해석례 조회 중…'), aj=el('section','aj-wrap','재결례 조회 중…');
    fold.append(exp,aj);
    moleg.articleInterps(law.full,a.art,a.sub).then(r => {
      if (exp.isConnected) exp.innerHTML = r.rows.slice(0,8).map(lawRow.expc).join('') || '조회 범위에서 해석례 없음';
    }).catch(()=>{exp.textContent='해석례 연결 제한';});
    import('./adjud.js?v=617055b587').then(m => m.render(aj,law.full+' '+laws.artLabel(a),()=>aj.isConnected,{sheet,closeSheet,lawGo,caseSheet,courtSheet,toast})).then(()=>{
      if (aj.hidden || !aj.textContent.trim()) { aj.hidden=false; aj.textContent='표시할 재결례 없음 · 자료원 연결 여부에 따라 달라질 수 있습니다'; }
    }).catch(()=>{aj.textContent='재결례 연결 제한';});
  };
}

// Consult a second document without changing its saved position or annotations.
// The two roots are siblings: transforms, popovers and input stay in their pane.
async function compareFile(id, start, restore, primaryAt) {
  const rd = S.reader, f = fileById(id);
  if (!rd || rd.dead || !f || id === S.readerId) return;
  closeSheet(); rd.endCompare?.(); rd.hideNote(true); rd.setPanel(false);
  const panel = el('aside','rd rd-compare',`<header class="rd-top cmp-head">
    <b title="${esc(stem(f.name))}">${esc(stem(f.name))}</b>
    <form><button type="button" aria-label="비교 논문 이전 쪽" disabled>‹</button>
      <input type="text" inputmode="numeric" enterkeyhint="go" autocomplete="off" aria-label="비교 PDF 쪽수" disabled>
      <span></span><button type="button" aria-label="비교 논문 다음 쪽" disabled>›</button></form>
    <button class="ib" aria-label="비교 닫기">${I.close}</button>
    </header><div class="rd-body"><div class="rd-scroll" tabindex="0" aria-label="비교 논문 본문"><div class="rd-pages"></div></div>
    <p role="status">여는 중…</p></div>
    <div class="rd-ind cmp-marknav" hidden><button type="button" class="ib" data-markstep="prev" aria-label="비교 논문 이전 표시">‹</button>
    <button type="button" class="cmp-quote" data-markstep="quote" aria-label="현재 표시 인용" disabled>표시</button><button type="button" class="ib" data-markstep="next" aria-label="비교 논문 다음 표시">›</button></div>
    <div class="rd-ind cmp-zoom" hidden><button class="ib" aria-label="비교 논문 작게">−</button>
    <button class="rd-pg" aria-label="비교 논문 기본 배율로">100%</button>
    <button class="ib" aria-label="비교 논문 크게">+</button></div>
    <div class="rd-ret" hidden><button type="button" class="rt-go" data-ret="go"></button><button type="button" class="rt-x" data-ret="x" aria-label="돌아가기 닫기">${I.close}</button></div>
    <div class="rd-note" hidden></div>`);
  panel.setAttribute('aria-label','비교 논문');
  panel.classList.toggle('paper', rd.paper);
  rd.root.classList.add('rd-paired');
  rd.host.append(panel);
  // A full-width tab can clamp the saved column. Restore it in the split
  // pane before awaiting the other PDF, so later user scrolling wins.
  if (primaryAt?.id === S.readerId && Number.isFinite(primaryAt?.x)) {
    rd.refreshFit();
    rd.restoreColumn(primaryAt.page,primaryAt.x);
  }
  const input = $('input',panel), status = $('[role=status]',panel), zoom = $('.cmp-zoom',panel);
  const [prev,next] = panel.querySelectorAll('form button'), [minus,reset,plus] = zoom.querySelectorAll('button');
  let doc, ref, gone = false, page = 0, ready = false, saveTimer;
  const primary = S.readerId;
  function remember() {
    clearTimeout(saveTimer);
    if (!ready || gone || !ref?.scale || !rd.scale) return;
    const point = (reader,id) => ({id,...reader.localPlace(),zoom:reader.zoom});
    const pair = {a:point(rd,primary),b:point(ref,id)};
    S.lastPair = pair;
    store.put('kv','lastPair',pair).catch(()=>{});
  }
  function later() {
    if (ready && !gone) { clearTimeout(saveTimer); saveTimer = setTimeout(remember,600); }
  }
  function clear() {
    if (gone) return;
    if (ready) {
      rd.scroller.removeEventListener('scroll',later); ref.scroller.removeEventListener('scroll',later);
      window.removeEventListener('pagehide',remember);
      remember();
    }
    gone = true;
    rd.endCompare = null;
    rd.cancelFoot();
    if (rd.noteView?.kind==='footnote') rd.hideNote(true);
    const dock = rd.noteView && rd.$('.rd-note [data-act="dock"]');
    if (dock) dock.hidden = false;
    rd.root.classList.remove('rd-paired');
    if (ref) { rd.peer = null; ref.peer = null; ref.destroy(); }
    panel.remove();
    doc?.destroy();
    if (!rd.dead) { rd.scrimFit(); rd.refreshFit(); }
  }
  rd.endCompare = clear;
  $('.cmp-head .ib',panel).onclick = clear;
  function onPage(index) {
    page = index;
    const text = String(index + 1);
    if (document.activeElement !== input && input.value !== text) input.value = text;
    prev.disabled = index <= 0; next.disabled = index >= doc.numPages - 1;
    const percent = Math.round(ref.zoom * 100) + '%';
    if (reset.textContent !== percent) reset.textContent = percent;
    minus.disabled = ref.zoom <= .5; plus.disabled = ref.zoom >= 4;
  }
  function go(index) {
    if (gone || !ref?.scale) return;
    page = Math.min(doc.numPages - 1, Math.max(0,index));
    ref.scrollToPage(page,0,false);
    ref.update();
  }
  try {
    // Labels are useful for quotations, but opening the second file must not wait on its text index.
    const labels = store.get('texts',id).catch(() => null);
    const [cached,saved] = await Promise.all([store.get('files',id),store.get('marks',id).catch(() => null)]);
    if (gone) return;
    const bytes = cached && await cached.arrayBuffer();
    if (gone) return;
    doc = bytes ? await pdfkit.openBytes(bytes) : await pdfkit.openUrl(api.fileUrl(id),api.authHeader());
    if (gone) { doc.destroy(); return; }
    const loc = S.state.files[id];
    const at = start != null ? {page:start,y:restore?.y || 0} : {page:loc?.page || 0,y:loc?.y || 0};
    ref = new Reader(panel, { id,doc,at,analyze:A,marks:saved?.marks,comparison:rd,onPage,toast,
      decision:rd.o.decision, article:rd.o.article, courtCase:rd.o.courtCase,
      title:stem(f.name) || '제목 미확인',
      sourceLine:()=>{
        const file=fileById(id)||f, info=infoOf(file);
        if (!info || (!locked(file) && refuted(id,info))) return '서지 미확인';
        const line=paperLineText(file);
        return line ? (naming.issuePartial(info) ? line+' (권호 확인 필요)' : line) : '서지 미확인';
      },
      prefs:{paper:rd.paper,contrast:rd.contrast,fitText:rd.fitText} });
    labels.then(index=>{
      // Only this file's cached index, tied to the PDF's current page count.
      if (!gone && index?.labels?.confident && index.pages?.length===doc.numPages) ref.labels=index.labels;
    });
    $('form span',panel).textContent = '/ '+doc.numPages;
    await ref.start();
    if (gone) return;
    if (restore?.zoom >= .5 && restore.zoom <= 4 && ref.zoom !== restore.zoom) {
      ref.setZoom(restore.zoom);
      ref.scrollToPage(at.page,at.y,false);
    }
    ref.restoreColumn(at.page,restore?.x);
    ready = true;
    rd.scroller.addEventListener('scroll',later,{passive:true});
    ref.scroller.addEventListener('scroll',later,{passive:true});
    window.addEventListener('pagehide',remember); remember();
    status.remove();
    zoom.hidden = false; input.disabled = false;
    prev.onclick = () => go(page-1); next.onclick = () => go(page+1);
    // Scrolling with the field focused leaves its displayed number stale.
    // Only an actual edit is a request to jump to that page.
    let edited = false;
    input.onfocus = () => { edited = false; input.select(); };
    input.oninput = () => { edited = true; };
    input.onblur = () => {
      if (gone) return;
      const value = input.value.trim(), n = Number(value);
      page = ref.current().page;
      if (edited && /^\d+$/.test(value) && n >= 1 && n <= doc.numPages && n !== page+1) go(n-1);
      edited = false;
      input.value = String(page + 1);
    };
    $('form',panel).onsubmit = e => { e.preventDefault(); input.blur(); };
    minus.onclick = () => ref.zoomBy(1/1.15);
    reset.onclick = () => ref.setZoom(1);
    plus.onclick = () => ref.zoomBy(1.15);
  } catch {
    if (gone) return;
    clear();
    toast('비교할 PDF를 열지 못했습니다. 연결 상태를 확인해 주세요.');
  }
}

// Search the local library without transmitting titles, marked passages or
// journal details. A multi-word hit must identify a single passage or paper.
function relatedMatcher() {
  const fold = value => String(value || '').normalize('NFC').replace(/[\s\u00ad\u200b]/gu,'').toLowerCase();
  const descriptions = new WeakMap();
  function contains(text, term) {
    if (!/\d$/.test(term)) return text.includes(term);
    for (let at=text.indexOf(term); at>=0; at=text.indexOf(term,at+1)) {
      if (!/\d/.test(text[at+term.length]) && (!/^\d/.test(term) || at===0 || !/\d/.test(text[at-1]))) return true;
    }
    return false;
  }
  return async (query, files, marks, current, valid = () => true) => {
    const key=fold(query);
    if (!key) return [];
    // Yield the main thread during scanning too, not just while waiting for
    // the local database. A change of query or reader invalidates this scan.
    let count=0, until=performance.now()+5;
    const pauseDue = () => (++count & 31) === 0 && performance.now() >= until;
    async function pause() {
      if (globalThis.scheduler?.yield) await globalThis.scheduler.yield();
      else await new Promise(resolve => setTimeout(resolve,0));
      until=performance.now()+5;
      return valid();
    }
    // Never split a spaced case number into independently matching numbers.
    const parts = [...new Set(query.trim().split(/\s+/).map(fold).filter(Boolean))];
    const multi = parts.length > 1 && parts.length <= 8 && !/^(?:\d{2}|\d{4})[가-힣]{1,3}\d+$/.test(key);
    const rank = text => contains(text,key) ? 2 : multi && parts.every(t=>contains(text,t)) ? 1 : 0;
    const hits = [];
    for (const f of files) {
      if (pauseDue() && !await pause()) return [];
      if (f.id === current) continue;
      let info=descriptions.get(f);
      if (!info) {
        const b=infoOf(f) || {};
        const meta=[b.journal,b.issue,b.society,b.date].filter(Boolean).join(' · ');
        info={meta, text:fold(stem(f.name)+' '+meta)};
        descriptions.set(f,info);
      }
      let m=null, score=0;
      for (const mark of marks.get(f.id) || []) {
        if (pauseDue() && !await pause()) return [];
        let cached=relatedText.get(mark);
        if (!cached || cached.raw !== mark.text) {
          cached={raw:mark.text,key:fold(mark.text)};
          relatedText.set(mark,cached);
        }
        const n=rank(cached.key);
        if (n>score) { m=mark;score=n; }
        if (score===2) break;
      }
      const title=rank(info.text);
      if (m || title) hits.push({f,m,meta:info.meta,score:score*4+title});
    }
    return hits.sort((a,b)=>b.score-a.score).slice(0,6);
  };
}
// Reopening the sheet can reuse this index only as long as the corresponding
// mark is still in the local library cache. Nothing is written to storage.
const relatedText = new WeakMap();
// All sources share one relevance ordering, even if a slow API finishes last.
function relatedPapers(pool, view, shelf, current, exclude = ppHidden) {
  const rows=[];
  const candidates=pool.filter(r=>view.keep(r) && !exclude(r) && view.lv(r)===0).sort(view.cmp);
  for (const r of candidates) {
    const mine=matchingFile(shelf, r);
    if (mine && mine.id===current) continue;
    rows.push({r,mine});
    if (rows.length===8) break;
  }
  return rows;
}

function relatedSheet(text, again = false, passage = null) {
  const rd = S.reader;
  if (!rd) return;
  const box = sheet(`<div class="cs-head"><h2>관련 자료</h2></div><div class="cs-body">
    <form class="law-find"><input type="search" aria-label="관련 자료 검색어" maxlength="160" placeholder="쟁점 · 사건번호 · 조문"><button class="lf-ico" type="submit">논문 검색</button></form>
    <div class="rel-ref"></div><div class="rel-local"></div><div class="rel-papers"></div></div>`);
  box.classList.add('case-sheet', 'rel-sheet');
  // LOG1502-BEGIN
  if (location.pathname.startsWith('/1502/') && passage && passage.text.trim()) {
    const send = el('button','btn ghost small','로그 초안으로');
    send.type = 'button';
    $('.cs-head',box).append(send);
    send.onclick = () => sendResearchDraft(passage,send,()=>rd===S.reader && !rd.dead);
  }
  // LOG1502-END

  const inp = $('input', box), local = $('.rel-local', box), results = $('.rel-papers', box), ref = $('.rel-ref', box);
  const clean = (s) => s.replace(/\s+/g, ' ').trim();
  const seed = clean(text);
  inp.value = seed.length <= 160 ? seed : '';
  let timer, seq = 0, disconnect = () => {};
  const observer = new MutationObserver(() => {
    if (!box.isConnected) { clearTimeout(timer); disconnect(); observer.disconnect(); }
  });
  observer.observe(document.body, { childList: true });
  const matchLocal = relatedMatcher();
  let marks;
  async function nearby() {
    const turn = ++seq, q = clean(inp.value);
    ref.replaceChildren(); local.replaceChildren();
    if (!q) { local.innerHTML = '<p class="cs-wait">찾고 싶은 핵심어를 입력하세요.</p>'; return; }
    const cite = citedCase(q), cc = cases.caseQuery(q) || cite?.cno, court = laws.courtQuery(q) || cite?.court;
    const art = laws.articleQuery(q);
    const target = cc ? {kind:'case', no:cc} : court ? {kind:'court', no:court.no, ref:laws.courtRef(court)} : art && art.art ? {...art, kind:'art'} : null;
    if (target) {
      const title = target.no || (art.law + ' ' + laws.artLabel(art));
      ref.innerHTML = `<button class="btn ghost small">${esc(title)} · ${cc ? '결정' : court ? '판결' : '조문'} 보기 ›</button>`;
      ref.firstChild.onclick = () => {
        closeSheet();
        if (rd === S.reader) rd.refPop(target, innerWidth / 2, innerHeight / 2);
      };
    }
    const map = await (marks ||= allMarks());
    const valid = () => box.isConnected && turn === seq && q === clean(inp.value) && rd === S.reader;
    if (!valid()) return;
    const hits = await matchLocal(q,liveFiles(),map,S.readerId,valid);
    if (!valid()) return;
    if (!hits.length) {
      local.innerHTML = '<p class="cs-wait">다른 논문의 제목·학술지·내 표시에서 일치하는 자료가 없습니다.</p>';
      return;
    }
    local.innerHTML = '<h3 class="sec-h">내 책장 · 다른 논문</h3><div class="list law-list">' + hits.map(({f,m,meta}, i) =>
      `<div class="rel-entry"><button class="lrow pp-row" data-hit="${i}"><b>${esc(stem(f.name))}</b>${m ? `<span>${esc(pageLabel(f.id,m.p))} · 내 표시</span><span class="pp-ab">${paperExcerpt(m.text,q)}</span>` : meta ? `<span>${esc(meta)}</span>` : ''}</button><button class="side-btn" data-side="${i}">비교</button></div>`).join('') + '</div>';
    local.onclick = (e) => {
      const cmp=e.target.closest('[data-side]');
      if (cmp) { const {f,m}=hits[cmp.dataset.side]; compareFile(f.id,m?.p); return; }
      const b = e.target.closest('[data-hit]'); if (!b) return;
      const {f,m} = hits[b.dataset.hit]; closeSheet();
      openFile(f.id, {replace:true, ...(m ? {page:m.p,mark:m.id} : {tab:true})});
    };
  }
  inp.oninput = (event) => {
    clearTimeout(timer); disconnect(); seq++; ref.replaceChildren(); results.replaceChildren(); local.replaceChildren();
    if (!event?.isComposing) timer = setTimeout(nearby, 180);
  };
  inp.oncompositionend = () => inp.oninput();
  const search = () => {
    const q = clean(inp.value); if (!q) { inp.focus(); return; }
    inp.blur(); disconnect();
    const feed = pfind.feed(q, 'ARTICLE'), v = pfind.view(feed, 'rel', '', []);
    const shelf = shelfTitles();
    const rows = [];
    results.innerHTML = '<h3 class="sec-h">관련 논문</h3><p role="status" class="pp-scope"></p><div class="list law-list"></div>';
    const list = $('.list', results), status = $('[role=status]', results);
    let active = true;
    function paint() {
      if (!active || !box.isConnected || rd !== S.reader || q !== clean(inp.value)) return;
      const pending = v.srcs.some(s => s.state === 'busy');
      const top = relatedPapers(feed.pool.recs,v,shelf,S.readerId,ppSearchHidden);
      status.textContent = ppScope(v,new Set()) + (!pending && !top.length && v.srcs.some(s=>s.state==='ok') ? ' · 다른 일치 논문 없음' : '');
      if (!pending && v.srcs.some(s=>s.state==='err' && !pfind.refused(s.err))) {
        const retry=el('button','btn ghost small','다시 시도');
        retry.type='button'; retry.onclick=search; status.append(' ',retry);
      }
      // Reuse each paper's own button so keyboard focus and a press in
      // progress cannot be reassigned to an unrelated result.
      const keep=new Set();
      for (const [i,{r,mine}] of top.entries()) {
        let b=rows.find(item=>item.r===r)?.button;
        if (!b) { b=el('button','lrow pp-row'); b.type='button'; }
        const meta=[r.a.slice(0,3).join('·'),r.journal,r.y].filter(Boolean).join(' · ');
        const body=`<b>${esc(r.t)}${mine ? ' <em class="pp-mine">내 책장</em>' : kciAvailable(r) ? ' <em class="pp-open">KCI 원문</em>' : ''}</b><span>${esc(meta)}</span>${r.ab ? `<span class="pp-ab">${paperExcerpt(r.ab,q)}</span>` : ''}`;
        if (b._summary!==body) { b.innerHTML=body; b._summary=body; }
        b.dataset.rel=i;
        if (list.children[i]!==b) list.insertBefore(b,list.children[i] || null);
        top[i].button=b; keep.add(b);
      }
      for (const old of rows) if (!keep.has(old.button)) old.button.remove();
      rows.splice(0,rows.length,...top);
      list.hidden=!rows.length;
    }
    disconnect = () => { active = false; feed.hear.delete(paint); };
    list.onclick = (e) => {
      const b = e.target.closest('[data-rel]'); if (!b) return;
      disconnect(); openPaper(rows[b.dataset.rel].r, () => { if (S.reader === rd) relatedSheet(q, true, passage); });
    };
    v.start(); feed.hear.add(paint); paint();
    // A search started in the reader can precede the first visit to Papers.
    // Include the same local KCI additions without delaying the first result.
    if (LOCAL_KCI) kciExtraReady().then(() => {
      if (!active || !box.isConnected || rd !== S.reader || q !== clean(inp.value)) return;
      const count = feed.pool.recs.length;
      kciAddSaved(feed,q);
      if (feed.pool.recs.length !== count) paint();
    });
  };
  $('form',box).onsubmit = (e) => { e.preventDefault(); search(); };
  nearby(); if (again) search();
}

async function openFile(id, at = {}) {
  const f = fileById(id); if (!f) return;
  const my = ++openSeq;
  fgUntil = Date.now() + 8000;   // the background waits while this paper's first pages come (released once drawn)
  // what is on screen now: the paper being read (a tab switch), kept until the next is drawn
  const old = S.reader ? { reader: S.reader, id: S.readerId, host: S.reader._host || document.querySelector('.reader-host:not(.rh-next):not(.rh-wait)') } : null;
  if (old && old.id === id && at.page == null && !at.mark) return;   // (already the one on screen)
  if (old) {
    if (!at.noRemember) rememberTab();
    savePosition(old.id, old.reader.place(), old.reader.N, true);
  }
  document.querySelectorAll('.reader-host.rh-next, .reader-host.rh-wait').forEach((h) => { if (h._reader) { try { h._reader.destroy(); } catch (e) { /* gone */ } if (h._reader.docRef) h._reader.docRef.destroy(); } h.remove(); });   // (an open still on its way: given up)
  const tab = addTab(id);
  if (at.tab && tab.page != null) at = { ...at, page: tab.page, y: tab.y, x: tab.x, zoom: tab.zoom, resume: true };
  // (from a sheet that can be opened again from the history — a decision, a judgment: after it; another sheet: in its place)
  const hs = history.state;
  if (at.replace || (hs && hs.sheet && !hs.rec)) history.replaceState({ r: id }, '', '#r=' + id); else history.pushState({ r: id }, '', '#r=' + id);
  const host = el('div', 'reader-host rh-next');
  host.style.visibility = 'hidden';
  document.body.appendChild(host);
  document.body.classList.add('reading');
  let cover = null;   // the card shown meanwhile on a first open, or the thin line on the paper being read
  const coverT = setTimeout(() => {
    if (my !== openSeq) return;
    if (old && old.host) old.host.classList.add('rd-busy');
    else if (!host._shown) { cover = el('div', 'reader-host rh-wait', LOADING); document.body.insertBefore(cover, host); }
  }, old ? 300 : 250);
  const drop = () => { clearTimeout(coverT); if (cover) cover.remove(); if (old && old.host) old.host.classList.remove('rd-busy'); };
  // (S.reader and S.readerId stay the paper on screen until the next is drawn: what syncs and marks meanwhile goes to the one
  // seen; a first open has no paper on screen, and is known as the one opening)
  if (!old) S.readerId = id;
  try {
    let doc;
    const cached = await store.get('files', id);
    if (cached) doc = await pdfkit.openBytes(await cached.arrayBuffer());
    else {
      if (!navigator.onLine) throw Object.assign(new Error('offline'), { code: 'offline' });
      // stream from the server: the first pages show before the whole file has arrived; the copy is kept once complete
      doc = await pdfkit.openUrl(api.fileUrl(id), api.authHeader());
      doc.getDownloadInfo().then(async () => { try { const data = await doc.getData(); await store.put('files', id, new Blob([data], { type: 'application/pdf' })); S.cached.add(id); } catch (e) { /* not kept */ } });
    }
    if (my !== openSeq) { doc.destroy(); return; }
    const remoteMarks = navigator.onLine ? api.getMarks(id).catch(() => null) : null;
    const ocrAsk = f.ocr ? ocrData(f).catch(() => null) : null;
    let ocrT;
    const [saved, index, ocrNow] = await Promise.all([
      store.get('marks', id), store.get('texts', id).catch(() => null),
      ocrAsk && Promise.race([ocrAsk, new Promise(res => { ocrT = setTimeout(() => res(SLOW), 150); })]).finally(() => clearTimeout(ocrT))
    ]);
    const marks = saved?.marks || [];
    if (my !== openSeq) { doc.destroy(); return; }
    const ocr = ocrNow === SLOW ? null : ocrNow;
    const s = S.state.files[id];
    const rd = new Reader(host, {
      onCiting: (kind,no) => {
        const term = kind === 'court' ? (laws.courtQuery(no)?.no || no) : no;
        const box = sheet(`<div class="cs-head"><h2>${esc(no)}</h2></div><div class="cs-body"></div>`);
        box.classList.add('case-sheet');
        appendShelfCites(box,term,'내 책장 인용 논문','이 사건번호를');
      },
      onPrecedents: readerPrecedents, onAdmin: readerAdmin, onRelated: (passage) => relatedSheet(passage.text, false, passage),
      doc, title: stem(f.name), analyze: A, marks, index, ocr: ocr && ocr.pages,
      sourceLine: () => {
        const file = fileById(id) || f, info = infoOf(file);
        if (!info || (!locked(file) && refuted(id, info))) return '';
        const line = paperLineText(file);
        return line && naming.issuePartial(info) ? line + ' (권호 확인 필요)' : line;
      },
      at: at.page != null ? { page: at.page, y: at.y || 0, x: at.x, query: at.query, mark: at.mark, memoRect:at.memoRect } : (s && !s.done ? { page: s.page, y: s.y } : {}),
      zoom: at.zoom,
      id, tabs: tabInfo(),
      onTab: (t) => switchTab(t),
      onTabClose: (t) => closeTab(t),
      onTabList: (at) => (at ? tabsPanel(at) : tabsSheet()),   // (at: the reader's ▯▯ beside its tabs, 12.13: a menu under it)
      onTabMove: (ids) => moveTabs(ids),
      prefs: S.prefs,
      onClose: () => history.back(),
      onNotebookChange:notifyNotebook, notebookInfo,
      onMarks: (list) => {
        const persist = () => saveMarks(id, list).catch(() => toast('이 기기에 표시를 저장하지 못했습니다', 9000, { label:'다시 시도', fn:persist }));
        return persist();
      },
      onPrefs: (p) => { S.prefs = { ...S.prefs, ...p }; store.put('kv', 'prefs', S.prefs); },
      onPosition: (pos) => savePosition(id, pos, doc.numPages),
      onShare: () => shareSheet(f),
      stars: f.stars || 0,
      markName,
      onRate: (v) => rate(id, v),
      onClearAll: () => clearAllMarks(fileById(id) || f),
      confirm: (t, x, ok) => confirmBox(t, x, ok, true),
      decision: (no, onRow) => cases.decision(no, onRow),
      article: (r) => laws.lawText(r.law).then((law) => ({ law, a: laws.findArt(law, r.art, r.sub) })),
      courtCase: (no) => laws.courtCase(no),
      reviewed: (law, art, para, page) => cases.byLaw(law, art, para, page),
      onHolding: (seq, title, ref) => holdingSheet(seq, title, ref),
      // 다듬기로 보내기: the passage chosen goes to 다듬기's box, with where it was read (going back returns to that page)
      onPolish: WRITE_ON ? (text, at) => polishFrom(text, at || {}, id) : null,
      toast,
    });
    rd.docRef = doc; rd._host = host; host._reader = rd;
    await rd.start();
    if (my !== openSeq) return;   // (another paper was asked for meanwhile: it takes over; this one is dropped with its host)
    // drawn: shown in one frame, and what was on screen goes
    if (old) { try { old.reader.destroy(); } catch (e) { /* gone */ } if (old.reader.docRef) old.reader.docRef.destroy(); }
    S.reader = rd; S.readerId = id; readerTabsSig = JSON.stringify(tabInfo());
    labnext('reader', rd, { id, title: stem(f.name) });   // LABNEXT-HOOK 5/7 (내 원고 창)
    host.classList.remove('rh-next'); host.style.visibility = ''; host._shown = true; host._reader = null;
    drop();
    document.querySelectorAll('.reader-host').forEach((h) => { if (h !== host) h.remove(); });
    noteGone(true);
    fgUntil = Date.now() + 1500;   // drawn: the background goes on a moment later
    keepAwake();
    if (ocrNow === SLOW) ocrAsk.then(d => { if (d) whenReaderIdle(rd, () => rd.setOcr(d.pages)); });
    if (remoteMarks) remoteMarks.then(async remote => {
      if (remote && !rd.dead && S.reader === rd && (remote.tag !== saved?.tag || !saved)) await takeMarks(id, remote.marks || [], remote.tag);
      if (saved?.pending) await pushMarks(id);
    }).catch(() => {});
    if (!index && f.text) textOf(f).then((t) => { if (S.reader === rd) rd.setIndex(t); }).catch(() => {});
    return rd;
  } catch (e) {
    if (my !== openSeq) return;
    fgUntil = 0;
    drop();
    if (host._reader) { try { host._reader.destroy(); } catch (x) { /* gone */ } }
    host.remove();
    if (old && S.reader === old.reader) {   // (a switch that failed: the paper on screen stays the one read)
      history.replaceState({ r: old.id }, '', '#r=' + old.id);
    } else {
      S.reader = null; S.readerId = null; document.body.classList.remove('reading');
      if (location.hash.startsWith('#r=')) history.replaceState(null, '', location.pathname);
    }
    toast(e.code === 'offline' ? '이 파일은 아직 이 기기에 없습니다. 인터넷에 연결되면 열 수 있습니다.' : e.name === 'PasswordException' ? '암호가 걸린 PDF입니다'
      : api.serverDown() && !S.cached.has(id) ? '책장 서버에 연결할 수 없어 열지 못했습니다. 이 기기에 받아 둔 논문은 열 수 있습니다.' : '파일을 열지 못했습니다');
  }
}
let wake = null, wakeT = null;
async function keepAwake() {
  clearTimeout(wakeT); wakeT = setTimeout(letSleep, 10 * 60e3);
  if (wake || !S.reader || document.hidden || !('wakeLock' in navigator)) return;
  try { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); } catch (e) { wake = null; }
}
function letSleep() { clearTimeout(wakeT); if (wake) { wake.release().catch(() => {}); wake = null; } }
let awakeAt = 0;
function nudgeAwake() { const t = Date.now(); if (S.reader && t - awakeAt > 20e3) { awakeAt = t; keepAwake(); } }
['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach((ev) => document.addEventListener(ev, nudgeAwake, { passive: true, capture: true }));
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.reader) keepAwake(); });

/* 다듬기로 보내기 (the reader's selection pop): the passage chosen is put in 다듬기's box — the draft there before it one tap
   from coming back (되돌리기) — with the line '읽던 곳: <title> · 12쪽' above it. The paper closes as it would by going back
   (its tab and page kept), and 다듬기 comes in its place in the history: Back returns to the paper at that page, and the
   line's button (‹ 읽던 곳으로) opens it there too. */
async function polishFrom(text, at, id) {
  const t = String(text || '').trim(); if (!t) return;
  const f = fileById(at.fileId || id) || fileById(id);
  // (the draft there now: the box itself when it is drawn, else as write.js keeps it — localStorage first, then IndexedDB)
  let prev = null, prevFrom = null;
  const ta0 = document.querySelector('.wr-in');
  try { prev = ta0 ? ta0.value : localStorage.getItem('shelf:write:draft'); prevFrom = JSON.parse(localStorage.getItem('shelf:write:from') || 'null'); } catch (e) { /* none kept here */ }
  if (prev == null) prev = await store.get('kv', 'write:draft').catch(() => null);
  if (!prevFrom) prevFrom = await store.get('kv', 'write:from').catch(() => null);
  const from = { title: at.title || (f ? stem(f.name) : ''), page: at.label != null && at.label !== '' ? at.label : (Number.isInteger(at.page) ? at.page + 1 : ''), fileId: (f && f.id) || id, at: Number.isInteger(at.page) ? at.page : undefined };
  write.setDraft(t, { from });
  const back = lastDepth;
  closeReader(true);   // (its place and tab kept: rememberTab, savePosition)
  S.view = { kind: 'write', folder: null }; S.q = ''; S.select = null;
  const fi = $('.find input'); if (fi) fi.value = '';
  render(); closeRail();
  // (the reader's place in the history stays where it is: 다듬기 goes on top of it)
  const n = navNow(), url = location.pathname + location.search + navHash(n);
  history.pushState({ nav: n, depth: back + 1, typed: false, key: Math.random().toString(36).slice(2), from: 'reader', reader: from.fileId, page: from.at }, '', url);
  lastDepth = back + 1; paintBack();
  const c = $('.content'); if (c) c.scrollTop = 0;
  if (prev && prev.trim() && prev.trim() !== t) toast('전에 있던 글 대신 넣었습니다', 7000, { label: '되돌리기', fn: () => write.setDraft(prev, { from: prevFrom }) });
  else toast('다듬기 칸에 넣었습니다');
  setTimeout(() => { const ta = document.querySelector('.wr-in'); if (ta && matchMedia('(hover: hover) and (pointer: fine)').matches) ta.focus({ preventScroll: true }); }, 60);
}
// '‹ 읽던 곳으로' above 다듬기's box: the paper at the page the passage came from (going back to the place in the history
// it was left at, when it is the one right behind)
function openFrom(f) {
  if (!f || !f.fileId || !fileById(f.fileId)) { toast('그 논문이 책장에 없습니다'); return; }
  const st = history.state;
  if (st && st.from === 'reader' && st.reader === f.fileId && S.view.kind === 'write') { history.back(); return; }
  openFile(f.fileId, Number.isInteger(f.at) ? { page: f.at } : { tab: true });
}
function closeReader(silent, noRemember) {
  if (!S.reader && !S.readerId) return;
  openSeq++;   // (an open on its way is given up)
  if (S.reader && !noRemember) rememberTab();
  if (S.reader) { const pos = S.reader.place(); savePosition(S.readerId, pos, S.reader.N, true); const d = S.reader.docRef; S.reader.destroy(); if (d) d.destroy(); }
  document.querySelectorAll('.reader-host').forEach((h) => { if (h._reader && h._reader !== S.reader) { try { h._reader.destroy(); } catch (e) { /* gone */ } if (h._reader.docRef) h._reader.docRef.destroy(); } h.remove(); });
  S.reader = null; S.readerId = null; memoSnapshotDirty=true; letSleep();
  document.body.classList.remove('reading');
  if (watchList().some((w) => Date.now() - (w.chk || 0) > WATCH_DAY)) watchSoon(10000);   // (what waited while the paper was read)
  if (!silent) render();
}
function onPop(e) {
  if (sheetBack) { sheetBack = false; lastDepth = (history.state && history.state.depth) || 0; paintBack(); return; }   // (a sheet closed by its ✕, Esc or a button took its own place in the history away)
  const st = e && e.state;
  lastDepth = (st && st.depth) || 0;
  if (S.readerId && !/#r=/.test(location.hash)) {
    // (the screen under the paper is the one the history goes back to — after 다듬기로 보내기 it was not the one left)
    if (st && st.nav && !sameNav(st.nav, navNow())) { closeReader(true); applyNav(st); } else closeReader();
    if (st && st.sheet && st.rec) reopenSheet(st.rec);
    return;
  }
  // a paper's place reached by going back (from 다듬기, where its passage was sent): the paper again, at the page it was left
  if (!S.readerId && st && st.r && !st.nav && fileById(st.r)) { document.querySelectorAll('.sheet-wrap').forEach((w) => w.remove()); openFile(st.r, { tab: true, replace: true }); return; }
  if (S.readerId || !st || !st.nav) return;
  // a sheet open now closes (as its ✕ does: whoever waits on it hears 'no') — the history is already where it should be
  const open = document.querySelector('.sheet-wrap .sheet-x');
  sheetQuiet = true;
  try { if (open) open.click(); else closeSheet(); } finally { sheetQuiet = false; }
  document.querySelectorAll('.menu-wrap').forEach((m) => m.remove());
  // a place a sheet had that cannot be made again (a menu's question, settings …): passed over, never an empty stop
  if (st.sheet && (!st.rec || (st.rec.kind==='paper' && !paperOrigins.has(st.rec.key)))) { sheetBack = true; history.back(); return; }
  if (!sameNav(st.nav, navNow())) applyNav(st);
  else { closeRail(); paintBack(); }   // back from a sheet: the screen under it stays as it was
  if (st.sheet && st.rec) reopenSheet(st.rec);   // a decision's sheet, where it was left
}
// the screen a place in the history keeps, put back as it was left (its question, its scroll)
function applyNav(st) {
  const n = st.nav;
  const c0 = $('.content'); if (c0 && !S.q) secScroll.set(secKey(), c0.scrollTop);   // (the menu left by going back: where it was, for its next visit)
  S.view = { kind: n.kind === 'trash' || VIEWS.some(([kind]) => kind === n.kind) ? n.kind : 'home', folder: n.folder || null }; S.q = ''; S.select = null;
  S.lq = n.lq || ''; S.cq = n.cq || ''; S.pq = n.pq || ''; if (n.pk !== undefined) S.pk = n.pk; if (n.ps !== undefined) S.ps = n.ps; S.pjv = n.pjv || ''; S.pj = n.pj || ''; S.ks = n.ks || '';
  S.lold = n.lo || null;
  const fi = $('.find input'); if (fi) fi.value = '';
  render(); closeRail();
  scrollBackTo(st.scroll || 0);
}
// back to y on the screen now shown: the answers come a moment later, so once the screen is long enough again (for up to 3 s);
// given up when another screen comes first
let scrollSeq = 0;
function scrollBackTo(y) {
  const c = $('.content'); if (!c) return;
  const my = ++scrollSeq, key = history.state && history.state.key;
  const busy = () => c.getAttribute('aria-busy') === 'true' && !!c._staged;   // (the screen still on its way: the last one stays where it is)
  if (!busy()) c.scrollTop = 0;
  const t0 = Date.now();
  let reset = !busy();
  const tick = () => {
    if (my !== scrollSeq || !c.isConnected || (history.state && history.state.key) !== key) return;
    if (busy() && Date.now() - t0 < 3000) { setTimeout(tick, 30); return; }
    if (!reset) { reset = true; c.scrollTop = 0; }
    if (!(y > 0)) return;
    const max = c.scrollHeight - c.clientHeight;
    if (max >= y - 2 || Date.now() - t0 > 3000) { c.scrollTop = Math.min(y, max); return; }
    setTimeout(tick, 90);
  };
  if (reset && !(y > 0)) return;
  setTimeout(tick, reset ? 60 : 30);
}
// how far each menu's screen was scrolled when it was left (책장 and each folder on its own), for coming back to it
const secScroll = new Map();
const secKey = () => S.view.kind + ':' + (S.view.kind === 'home' ? S.view.folder || '' : '');
// the screen one is on, as history keeps it
const navNow = () => ({ kind: S.view.kind, folder: S.view.folder || null, lq: S.view.kind === 'law' ? S.lq || '' : '', cq: S.view.kind === 'cases' ? S.cq || '' : '', pq: S.view.kind === 'papers' ? S.pq || '' : '', pk: S.pk, ps: S.ps, pjv: S.pjv || '', pj: S.pj || '', ks: S.ks || '',
  lo: S.view.kind === 'law' && S.lold && S.lold.q === S.lq ? S.lold : null });   // (an article opened from a citation of its old text)
const navHash = (n) => (n.kind === 'law' ? '#law' + (n.lq ? '=' + encodeURIComponent(n.lq) : '') : n.kind === 'cases' ? '#cases' + (n.cq ? '=' + encodeURIComponent(n.cq) : '') : n.kind === 'papers' ? '#papers' + (n.pq ? '=' + encodeURIComponent(n.pq) : '') : n.kind === 'memos' ? '#memos' : n.kind === 'trash' ? '#trash' : n.kind === 'write' ? '#write' : n.folder ? '#f=' + n.folder : '#');
const sameNav = (a, b) => !!a && !!b && a.kind === b.kind && (a.folder || null) === (b.folder || null) && (a.lq || '') === (b.lq || '') && (a.cq || '') === (b.cq || '') && (a.pq || '') === (b.pq || '') && (a.pjv || '') === (b.pjv || '') && (a.pj || '') === (b.pj || '');
// how: 'push' (a question asked, a view or folder opened: going back returns to the screen before) or 'typing' (what is
// being typed: one passing place on top of the history, taken over by the question once it is asked — so going back never
// stops at half a word)
function nav(how = 'push') {
  if (S.readerId) return;
  const n = navNow(), st = history.state || {}, cur = st.nav;
  const url = location.pathname + location.search + (navHash(n) === '#' ? '' : navHash(n));
  const key = Math.random().toString(36).slice(2);
  // (from: the menu of the place before this one — the ‹ in a search box goes back only within its own menu)
  const push = (typed) => history.pushState({ nav: n, depth: (st.depth || 0) + 1, typed, key, from: cur.kind || '' }, '', url);
  const put = (typed) => history.replaceState({ nav: n, depth: st.depth || 0, typed, key, from: st.from || '' }, '', url);
  if (!cur) history.replaceState({ nav: n, depth: 0, typed: how === 'typing', key, from: st.from || '' }, '', url);
  else if (st.sheet && st.rec) push(how === 'typing');   // from a decision's sheet: it keeps its place, to come back to
  else if (st.sheet) { if (!sameNav(cur, n)) put(how === 'typing'); }   // from another sheet: its place is taken
  else if (st.typed) {
    // the tip is a half-typed, passing entry. A deliberate move into a sub-screen (a journal's own list) keeps it, so going
    // back returns to the search; more typing, or finishing the same search box (Enter, a facet, a sort), takes its place.
    if (how !== 'typing' && (n.pjv || '')) push(false);
    else put(how === 'typing');
  } else if (!sameNav(cur, n)) push(how === 'typing');
  lastDepth = (history.state && history.state.depth) || 0;
  paintBack();
}
// before a screen is changed: how far it is scrolled, kept with it (so going back returns there)
function noteScroll() {
  const st = history.state, c = $('.content');
  if (c && !S.q && !S.readerId) secScroll.set(secKey(), c.scrollTop);
  if (st && st.nav && !st.typed && !st.sheet && c) {
    // (a whole law's chapters opened, kept with the place too: back from an article, they are open again where they were)
    const folds = S.view.kind === 'law' ? [...c.querySelectorAll('.law-whole .lw-fold')].map((d, i) => (d.open ? i : -1)).filter((i) => i >= 0) : null;
    history.replaceState({ ...st, scroll: c.scrollTop, ...(folds ? { folds } : {}) }, '');
  }
}
// ‹ beside the search box, when the screen to go back to is of this same menu (an app on the home screen has no back button
// of its own): 판례 → 판례's earlier question, never 판례 → 다듬기 from a ‹ that reads as 'back in this search'. The magnifier
// stays — it says what the box is
function paintBack() {
  const st = history.state;
  // (논문 · 판례 · 법령 are one menu, 자료 검색: ‹ goes back across the switch between them too)
  const can = !!(st && st.depth > 0 && st.nav && st.from && (st.from === st.nav.kind || (isSrc(st.from) && isSrc(st.nav.kind))));
  document.querySelectorAll('.law-top .nav-back').forEach((b) => { if (b.hidden !== !can) b.hidden = !can; const ico = b.parentElement && b.parentElement.querySelector('.lf-ico'); if (ico && ico.hidden) ico.hidden = false; });
}

/* ---------- 공유하기: the PDF with this paper's marks written in, or the original — sent (메일·메시지·AirDrop: the device's
   own share sheet), saved as a file, or printed. The PDF is made as soon as the sheet opens, so a tap on 보내기 reaches the
   share sheet at once (a browser lets a page share only straight after a tap). ---------- */
async function makePdf(f, withMarks) {
  const blob = await getBytes(f);
  let out = new Uint8Array(await blob.arrayBuffer()), note = '';
  if (withMarks) {
    const list = (await loadMarks(f.id)).filter((m) => !m.del);
    if (list.length) {
      try { const { buildAnnotatedPdf } = await import('./annot.js?v=617055b587'); out = await buildAnnotatedPdf(out, list); }
      catch (e) {
        // a locked file cannot take annotations: draw its pages with the marks into a new PDF instead
        try { out = await pdfkit.flattenWithMarks(out, list); note = '잠긴 PDF라 쪽을 그림으로 바꿔 표시와 함께 만들었습니다'; }
        catch (e2) { note = '표시를 넣지 못해 원본으로 드립니다'; }
      }
    }
  }
  const base = stem(f.name.endsWith('.pdf') ? f.name : f.name + '.pdf');
  return { file: new File([out], base + (withMarks && !note.startsWith('표시를 넣지') ? ' (표시)' : '') + '.pdf', { type: 'application/pdf' }), note };
}
function saveFile(file) {
  const url = URL.createObjectURL(file), a = el('a');
  a.href = url; a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
const canShareFiles = () => { try { return !!(navigator.canShare && navigator.canShare({ files: [new File([new Uint8Array(4)], 'x.pdf', { type: 'application/pdf' })] })); } catch (e) { return false; } };
async function shareSheet(f) {
  const marks = (await loadMarks(f.id).catch(() => [])).filter((m) => !m.del).length;
  const send = canShareFiles(), touch = matchMedia('(pointer: coarse)').matches;
  // 인쇄 through the share sheet only on an iPhone or iPad, whose share sheet has 프린트; an Android share sheet offers apps, not a
  // printer (and its browser cannot show a PDF), so there the pages are printed from this page (printPages)
  const apple = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  let want = marks ? 'marks' : 'orig';
  const made = {};   // the PDFs made so far: { marks: Promise, orig: Promise }
  const prep = (v) => (made[v] ||= makePdf(f, v === 'marks'));
  const box = sheet(`<h2>공유하기</h2><p class="sh-t">${esc(stem(f.name))}</p>
    ${marks ? `<div class="pp-sort sh-seg" role="group" aria-label="보낼 파일"><button type="button" data-v="marks">표시 넣은 PDF</button><button type="button" data-v="orig">원본</button></div>` : ''}
    <div class="sh-acts">
      ${send ? `<button type="button" class="sh-a" data-a="send"><i class="mi">${MI.send}</i><span><b>보내기</b><small>메일 · 메시지</small></span></button>` : ''}
      <button type="button" class="sh-a" data-a="save"><i class="mi">${MI.orig}</i><span><b>저장하기</b><small>PDF 파일로</small></span></button>
      <button type="button" class="sh-a" data-a="print"><i class="mi">${MI.print}</i><span><b>인쇄</b></span></button>
    </div>`);
  const paint = () => box.querySelectorAll('.sh-seg [data-v]').forEach((b) => b.classList.toggle('on', b.dataset.v === want));
  paint();
  prep(want).catch(() => {});
  const seg = box.querySelector('.sh-seg');
  if (seg) seg.onclick = (e) => { const b = e.target.closest('[data-v]'); if (!b) return; want = b.dataset.v; paint(); prep(want).catch(() => {}); };
  box.querySelector('.sh-acts').onclick = async (e) => {
    const b = e.target.closest('[data-a]'); if (!b || box.dataset.busy) return;
    const act = b.dataset.a, v = want;
    // printing on a computer opens the PDF in a window: it is opened during the tap, so it is not blocked
    const win = act === 'print' && !touch ? window.open('', '_blank') : null;
    let got;
    try {
      const p = prep(v);
      got = await Promise.race([p, new Promise((r) => setTimeout(r, 40))]);
      if (!got) { box.dataset.busy = '1'; b.classList.add('busy'); got = await p; }
    } catch (err) {
      if (win) win.close();
      delete made[v];
      toast(offline(err) ? (noNet() ? '이 파일은 아직 이 기기에 없습니다. 인터넷에 연결되면 할 수 있습니다.' : '이 파일은 아직 이 기기에 없고, 책장 서버에 닿지 않습니다 · 잠시 뒤 다시 해 주세요') : 'PDF를 만들지 못했습니다');
      return;
    } finally { delete box.dataset.busy; b.classList.remove('busy'); }
    const { file, note } = got;
    if (act === 'send' || (act === 'print' && touch && send && apple)) {   // on an iPhone or iPad, 인쇄 is in the share sheet
      try { await navigator.share({ files: [file], title: stem(f.name) }); closeSheet(); if (note) toast(note, 5000); }
      catch (err) { if (err && err.name === 'NotAllowedError') toast('PDF가 준비됐습니다. 한 번 더 눌러 주세요'); }
      return;
    }
    if (act === 'save') { saveFile(file); closeSheet(); toast(note || '저장했습니다', note ? 5000 : 2600); return; }
    if (touch) { closeSheet(); printPages(file, note); return; }   // print, on a phone or tablet (Android): from this page
    const url = URL.createObjectURL(file);   // print, on a computer: the PDF in its own window, with the browser's 인쇄
    if (win) win.location = url; else window.open(url, '_blank');
    closeSheet(); if (note) toast(note, 5000);
  };
}

// 인쇄 on a phone or tablet whose share sheet has no printer (Android): each page is drawn as a picture (marks included: they
// are printable annotations) into a part of this page that only shows in print, and the browser's own 인쇄 opens on it (a
// printer, or 'PDF로 저장'). The pictures stay until the next 인쇄 or a few minutes after the print screen closes: a phone's
// browser may lay the pages out for the printer after print() has already returned
let printJob = null;
function dropPrint() {
  const box = $('.print-pages'); if (box) { box.querySelectorAll('img').forEach((i) => URL.revokeObjectURL(i.src)); box.remove(); }
  const st = $('style[data-print-pages]'); if (st) st.remove();
  document.documentElement.classList.remove('printing');
}
async function printPages(file, note) {
  if (printJob) { toast('인쇄할 쪽을 준비하고 있습니다'); return; }
  printJob = { at: Date.now() }; clearTimeout(printPages.t); dropPrint();
  const box = el('div', 'print-pages'); box.setAttribute('aria-hidden', 'true');
  let doc = null;
  try {
    toast('인쇄할 쪽을 준비하는 중…', 30000);
    const pdfjs = await pdfkit.lib();
    doc = await pdfkit.openBytes(new Uint8Array(await file.arrayBuffer()));
    const N = doc.numPages, dpi = N > 80 ? 120 : N > 30 ? 150 : 200;   // (sharp text, without a long book filling the phone's memory)
    for (let n = 1; n <= N; n++) {
      if (N > 2) toast(`인쇄할 쪽을 준비하는 중… ${n}/${N}`, 30000);
      const pg = await doc.getPage(n), vp = pg.getViewport({ scale: dpi / 72 });
      const c = document.createElement('canvas'); c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
      const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
      await pg.render({ canvasContext: ctx, viewport: vp, intent: 'print', annotationMode: pdfjs.AnnotationMode.ENABLE }).promise;
      const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.9));
      c.width = c.height = 0; pg.cleanup();
      if (!blob) throw new Error('no picture');
      const img = el('img'); img.alt = ''; img.src = URL.createObjectURL(blob); box.appendChild(img);
    }
  } catch (e) {
    box.querySelectorAll('img').forEach((i) => URL.revokeObjectURL(i.src));
    printJob = null; toast(e && e.name === 'PasswordException' ? '암호가 걸린 PDF는 여기서 인쇄할 수 없습니다 · 저장하기로 받아 인쇄해 주세요' : '인쇄할 쪽을 만들지 못했습니다 · 저장하기로 받아 인쇄해 주세요', 5000);
    return;
  } finally { if (doc) doc.destroy().catch(() => {}); }
  document.head.appendChild(el('style', null, '@page { margin: 0; }')).dataset.printPages = '';
  document.body.appendChild(box); document.documentElement.classList.add('printing');
  await Promise.all([...box.querySelectorAll('img')].map((i) => i.decode().catch(() => {})));
  hideToast(); printJob = null;
  addEventListener('afterprint', () => { clearTimeout(printPages.t); printPages.t = setTimeout(dropPrint, 300000); }, { once: true });
  window.print();
  if (note) toast(note, 5000);
}

/* ---------- marks: this device first, then the server ---------- */
function mergeMarks(a, b) {
  const m = new Map(); for (const x of a) m.set(x.id, x);
  for (const x of b) { const o = m.get(x.id); if (!o || x.t >= o.t) m.set(x.id, x); }
  return [...m.values()];
}
const SLOW = Symbol('slow');
async function loadMarks(id) {
  const local = await store.get('marks', id);
  if (navigator.onLine) {
    try {
      const r = await api.getMarks(id);
      const rec = await takeMarks(id, r.marks || [], r.tag);
      if (rec.pending) pushMarks(id);
      return rec.marks;
    } catch { /* local copy below */ }
  }
  return local?.marks || [];
}
const markTimers = new Map(), markUploads = new Map();
function scheduleMarks(id, delay) {
  clearTimeout(markTimers.get(id));
  markTimers.set(id, setTimeout(() => { markTimers.delete(id); pushMarks(id); }, delay));
}
async function saveMarks(id, list) {
  // The reader replaces edited objects. Keep independent list membership.
  const snapshot = list.slice();
  await store.updateMarks(id, old => ({
    marks: mergeMarks(old?.marks || [], snapshot), pending:true,
    tag: old?.tag || '', revision:(old?.revision || 0) + 1, restoredAt:old?.restoredAt || 0
  }));
  marksCache = null;
  scheduleMarks(id, 500);
}
function pushMarks(id) {
  if (markUploads.has(id)) return markUploads.get(id);
  // A failed acknowledgement leaves the local revision pending. Offer
  // retry on the open document only, never once per file on reconnection.
  const retry=()=>{
    if (S.readerId===id && !lockShown && api.hasToken())
      toast('표시 동기화 미완료 · 저장 상태를 확인하세요',7000,{label:'다시 시도',fn:()=>pushMarks(id)});
  };
  const upload = (async () => {
    const rec = await store.get('marks', id);
    if (!rec?.pending || !navigator.onLine) return;
    let res;
    // The server accepts at most 20,000 entries in a single write.
    for (let i = 0; i < Math.max(1,rec.marks.length); i += 20000) {
      res = await api.putMarks(id, rec.marks.slice(i, i + 20000));
      if (!Array.isArray(res?.marks)) throw new Error('Invalid marks response');
    }
    const ack = new Map(res.marks.map(m => [m.id,m.t]));
    const cutoff = Date.now() - 120 * 86400e3;
    if (rec.marks.some(m => !(m.del && m.t <= cutoff) && !(ack.get(m.id) >= m.t))) {
      retry();
      return;
    }
    const result = await store.updateMarks(id, now => {
      if (!now || !now.pending) return;
      const changed = (now.revision || 0) !== (rec.revision || 0);
      // A concurrent pull can bring in another device's marks without
      // incrementing this device's edit counter. Keep those too.
      const local = now.marks.filter(m => !m.del || m.t > cutoff);
      return { ...now, marks:mergeMarks(res.marks, local),
        pending:changed, tag:res.tag || '' };
    });
    marksCache = null;
    if (result?.pending) scheduleMarks(id, 100);
  })().catch(retry)
      .finally(() => markUploads.delete(id));
  markUploads.set(id, upload);
  return upload;
}
async function syncMarksAll() {
  if (!navigator.onLine) return;
  for (const id of await store.keys('marks')) { const r = await store.get('marks', id); if (r && r.pending) await pushMarks(id); }
}

/* ---------- 스캔본 글자 읽기 (OCR) ----------
   A paper whose pages are pictures gets its words read on this device (ocr.js; nothing leaves it but the result).
   An iPad or a computer does it on its own, one paper at a time; on a phone it waits for the file menu. The words
   go to the server, so every device can then search them, select them and mark them. */
const OCR = { id: null, done: 0, total: 0 };
let ocrRun = null;
// pages 3 to 6, for where the paper says it was published (a cover, a notice, a title page alone or a blank page can come
// before its first page): until two that carry text are in. items(i): page i as naming.js reads it (a read scan's words)
async function morePages(doc, items = async (i) => { const r = await pdfkit.pageItems(doc, i); r.pdfPage.cleanup(); return r.page; }) {
  const out = [];
  for (let i = 2, n = 0; i < Math.min(doc.numPages, 6) && n < 2; i++) {
    const pg = await items(i);
    if (!pg) break;
    out.push(pg);
    if (pg.items.some((x) => x.s && x.s.trim())) n++;
  }
  // ProQuest's document says where it was published at its end (Publication title: …): its last two pages too
  try {
    if (doc.numPages > 6) {
      const p0 = await items(0);
      if (p0 && p0.items.some((x) => /ProQuest document link/i.test(x.s || ''))) for (const i of [doc.numPages - 2, doc.numPages - 1]) { const pg = await items(i); if (pg) out.push(pg); }
    }
  } catch (e) { /* the first pages alone */ }
  return out;
}
// An author line the text layer does not carry (drawn, not written: 임 지 봉 under the title, yet no text there): that strip of
// page 1 is read like a scan, and the name read again with it. Only when the title is read but no author, and not on a phone.
async function nameFromBand(doc, p1, p2, first, fileName) {
  if (!first || first.name || !first.title || isPhone()) return first;
  const band = naming.authorBand(p1); if (!band) return first;
  let mod = null, pg = null;
  try {
    mod = await import('./ocr.js?v=617055b587');
    pg = await doc.getPage(1);
    const vp = pg.getViewport({ scale: 1 });
    const r = await mod.readPage(pg, 'kor');
    const again = naming.withFileName(naming.readFirstPages(naming.withBand(p1, band, ocrPageItems(0, r.lines, vp.width, vp.height).items), p2), fileName);
    if (!again || !again.name) return first;
    return { ...again, journal: first.journal || again.journal, society: first.society || again.society, issue: first.issue || again.issue, date: first.date || again.date };
  } catch (e) { return first; } finally { if (pg) pg.cleanup(); if (mod && !ocrRun) mod.stop(); }
}
const isPhone = () => matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600 && !(navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const needsOcr = (f) => !!f && f.scan > 0 && !f.ocr && !f.trashed && !f.pending && !folderTrashed(f.folder);
const isScan = (f) => !!f && f.scan > 0 && (!f.pages || f.scan * 2 >= f.pages);   // most of its pages are pictures
function ocrSoon(ms = 3000) {
  if (isPhone()) return;
  clearTimeout(ocrSoon.t); ocrSoon.t = setTimeout(() => ocrQueue(), ms);
}
// a device reads a scan on its own only up to this many pages (a longer one waits for 글자 읽기 in its menu), and never a PDF
// that turns out to have its text after all (taken for a scan by an older check: it is then marked as no scan)
const OCR_AUTO_MAX = 60;
const ocrSkip = new Set();
function ocrQueue(only) {
  if (ocrRun) return ocrRun;
  ocrRun = (async () => {
    let mod = null;
    try {
      for (;;) {
        const f = only ? fileById(only) : liveFiles().find((x) => needsOcr(x) && x.scan <= OCR_AUTO_MAX && !ocrSkip.has(x.id));
        if (!needsOcr(f) || !syncOn || !navigator.onLine) break;
        mod = mod || await import('./ocr.js?v=617055b587');
        let r;
        try { r = await ocrFile(f, mod, !only); }
        catch (e) { if (only) toast(offline(e) ? unreached('할 수 있습니다') : '글자를 읽지 못했습니다'); break; }
        if (r === 'none' && only) toast('글자가 이미 들어 있는 PDF입니다. 따로 읽을 쪽이 없습니다');
        if (r) ocrSkip.add(f.id);
        if (only) break;
      }
    } finally {
      OCR.id = null; showOcrProgress();
      if (mod) await mod.stop();
      ocrRun = null;
    }
  })();
  return ocrRun;
}
function ocrPageItems(n, lines, W, H) {   // read words in the shape the page analysis expects (for page numbers, headings, the name)
  return { n, W, H, items: (lines || []).map((l) => ({ s: l[4].map((w) => w[2]).join(' '), x: l[0] * W, y: l[3] * H, w: (l[2] - l[0]) * W, h: (l[3] - l[1]) * H * 0.85, f: 'ocr', eol: true })) };
}
async function ocrFile(f, mod, auto) {
  const doc = await pdfkit.openBytes(await (await getBytes(f)).arrayBuffer());
  try {
    const t = (await textOf(f).catch(() => null)) || await pdfkit.textIndex(doc, A);
    const todo = await pdfkit.picturePages(doc, t.pages);
    if (!todo.length) {   // no page is a picture: not a scan after all
      const r = await api.ops([{ op: 'updateFile', id: f.id, set: { scan: 0 } }]);
      S.index = r.index; applyPending(await store.get('kv', 'pendingOps')); await store.put('kv', 'index', S.index); syncTags.lib = '';
      if (S.reader) { renderUsage(); readerSync(); } else renderBg();
      return 'none';
    }
    if (auto && todo.length > OCR_AUTO_MAX) return 'long';
    // each page read is kept here at once (one small record per page), so an interruption costs at most one page
    const key = (i) => 'ocr:' + f.id + ':' + i;
    const saved = { pages: {}, lang: ((await store.get('kv', 'ocr:' + f.id)) || {}).lang || 'kor' };
    for (const i of todo) { const l = await store.get('kv', key(i)); if (l) saved.pages[i] = l; }
    Object.assign(OCR, { id: f.id, total: todo.length, done: Object.keys(saved.pages).length }); showOcrProgress();
    for (const i of todo) {
      if (saved.pages[i]) continue;
      if (!fileById(f.id) || fileById(f.id).trashed) return;   // thrown away meanwhile
      const pg = await doc.getPage(i + 1);
      try { const r = await mod.readPage(pg, saved.lang); saved.pages[i] = r.lines; if (r.lang !== saved.lang) { saved.lang = r.lang; await store.put('kv', 'ocr:' + f.id, { lang: r.lang }); } }
      finally { pg.cleanup(); }
      await store.put('kv', key(i), saved.pages[i]);
      OCR.done++; showOcrProgress();
    }
    // the words go into the page texts (search), page numbers and headings are read from them, and the paper gets a name
    const pages = [];
    for (let i = 0; i < doc.numPages; i++) {
      const pg = await doc.getPage(i + 1); const vp = pg.getViewport({ scale: 1 });
      if (saved.pages[i]) { pages.push(ocrPageItems(i, saved.pages[i], vp.width, vp.height)); t.pages[i] = mod.textOf(saved.pages[i]); }
      else pages.push((await pdfkit.pageItems(doc, i, pg)).page);
      pg.cleanup();
    }
    try { const L = A.pageLabels(pages); if (L && L.confident) t.labels = L; } catch (e) { /* no numbering */ }
    try { const o = A.outline(pages, A.docStats(pages)); if (o && o.length && !(t.outline || []).length) t.outline = o; } catch (e) { /* no headings */ }
    t.chars = t.pages.reduce((s, x) => s + x.length, 0);
    const known = await kci.names();
    const first = (() => { try { return naming.withFileName(naming.readFirstPages(pages[0], pages[1] || null, pages.slice(2, 6), known), f.orig || f.name); } catch (e) { return null; } })();
    readings.set(f.id, first);
    const c = await confirmOf(f, first, { texts: t.pages });   // (only what two witnesses bear out is written; the rest is offered)
    if (!stamped(t)) t.paper = null;   // (an older engine's reading is not kept)
    stampPaper(t, t.paper || (c && paperOf(c.line)) || null);
    notePaper(f.id, t);
    const when = Date.now();
    t.ocr = when;   // these texts carry the read words (devices holding older ones fetch these)
    const data = { v: 1, lang: saved.lang, pages: saved.pages };
    await api.putMeta(f.id, 'ocr', await pdfkit.gzipJSON(data), 'application/gzip');
    await api.putMeta(f.id, 'text', await pdfkit.gzipJSON(t), 'application/gzip');
    await store.put('texts', f.id, t); await store.put('texts', f.id + ':ocr', data);
    const set = { ocr: when, text: true };
    const now = fileById(f.id);
    if (nameFree(now) && pages[0] && saved.pages[0] && c && c.name) set.name = c.name + '.pdf';   // still its file name: named 저자_제목 when sure
    const r = await api.ops([{ op: 'updateFile', id: f.id, set }]);
    S.index = r.index; applyPending(await store.get('kv', 'pendingOps')); await store.put('kv', 'index', S.index); syncTags.lib = '';
    await store.del('kv', 'ocr:' + f.id); for (const i of todo) await store.del('kv', key(i));
    if (S.reader && S.readerId === f.id) { const rd = S.reader; whenReaderIdle(rd, () => rd.setOcr(data.pages, t)); }
    if (S.reader) { renderUsage(); readerSync(); } else renderBg();
    await confirmLater(f.id);
    libSoon();
  } finally { doc.destroy(); }
}
function showOcrProgress() {   // just the line under the paper's name, not the whole list
  for (const s of document.querySelectorAll('.row.file .ocr-p')) {
    const id = s.closest('.row').dataset.file;
    const f = fileById(id);
    s.textContent = !isScan(f) ? '' : OCR.id === id ? ` · 글자 읽는 중 ${OCR.done}/${OCR.total}쪽` : needsOcr(f) ? ' · 스캔본' : '';
  }
}
async function ocrData(f) {   // a read paper's words for the reader: kept here, else fetched once
  let d = await store.get('texts', f.id + ':ocr').catch(() => null);
  if (d || !navigator.onLine) return d;
  try { d = await pdfkit.gunzipJSON(await api.getMeta(f.id, 'ocr')); await store.put('texts', f.id + ':ocr', d); } catch (e) { d = null; }
  return d;
}

/* ---------- where a paper was published (journal · society · date), read from its first page and kept in its page texts,
   and in the library's index too (f.paper), so every device shows it at once — a new one without fetching any paper's texts.
   S.info: id -> { journal, society, issue, date } or null, what this device read ---------- */
// (a new device reads a paper's texts every half second or so: their lines are drawn together — 1.5 s after the last one,
// and at least every 4 s while they keep coming — and then only the rows whose line changed are written: patchList)
let infoT = null, infoFirst = 0, infoDraw = false;
function notePaper(id, t, quiet, replace = false) {   // (replace: a correction the libraries or the paper's own head gave — writePaper)
  noteCited(id, t);
  if (!t || t.paper === undefined) return;
  if (Array.isArray(t.pages) && !stamped(t)) return;   // (a paper's texts whose line this engine did not read: an older one's guess)
  const v = refuted(id, t.paper) ? null : t.paper || null;
  queuePaper(id, v, replace);
  if (JSON.stringify(S.info[id] ?? null) === JSON.stringify(v) && id in S.info) return;
  S.info[id] = v;
  if (!quiet) infoDraw = true;
  const now = Date.now();
  if (!infoT) infoFirst = now;
  clearTimeout(infoT);
  infoT = setTimeout(() => {
    infoT = null;
    store.put('kv', 'paperInfo2', S.info);
    if (infoDraw && !S.reader) renderBg();
    infoDraw = false;
  }, Math.max(0, Math.min(1500, infoFirst + 4000 - now)));
}
// (a journal's name as misread or misprinted — 민주범학, 항공우주정책･법학회지 — set right wherever a line is made or shown)
// (and a journal not in Korean: its volume and issue as it writes them, Vol. 12, No. 1 — not 제12권 제1호; a label or a name
// read as the journal — Source: …, Author : … — taken off)
const fixedLine = (r) => {
  if (!r || !r.journal) return r;
  const j = naming.fixJournal(r.journal), iss = naming.issueStyle(j, r.issue || '');
  return j !== r.journal || iss !== (r.issue || '') ? { ...r, journal: j, issue: iss, society: r.society || '' } : r;   // (no society from a table: one witness)
};
const paperOf = (r0) => { const r = fixedLine(r0); return r && (r.journal || r.date) ? { journal: r.journal || '', society: r.society || '', issue: r.issue || '', date: r.date || '' } : null; };
// a line the paper refutes: dated before the works it cites (2015 for a paper whose footnotes cite 2023 — a footnote's journal
// read as its own): naming.refutedBy. citedY: id -> the two newest years its citations bear, from the paper's texts
let citedY = {};
const refuted = (id, v) => naming.refutedBy(citedY[id], +String((v && v.date) || '').slice(0, 4));
function noteCited(id, t) {
  if (!t || !Array.isArray(t.pages)) return;
  const c = naming.citedYears(t.pages).slice(0, 2);
  if (JSON.stringify(citedY[id] || null) === JSON.stringify(c)) return;
  citedY[id] = c; clearTimeout(noteCited.t); noteCited.t = setTimeout(() => store.put('kv', 'citedYears', citedY).catch(() => {}), 1500);
}
// a line the owner set by hand (or one checked against the paper itself): f.paperLock — shown as it is, none if it is none, and
// nothing read or asked later (on this device or another, by an older app too: the server keeps it) is laid over it
const locked = (f) => !!(f && f.paperLock);
const infoOf = (f) => { if (locked(f)) return fixedLine(f.paper || null); return fixedLine((f && (f.paper || S.info[f.id])) || null); };   // the index's (shared, newest) first, else what this device read (a line the paper refutes is not hidden: its row asks — clearRefuted)
// a paper's line written into the library's index as well (a few at a time, once each), never clearing what is there — and
// never taking anything from it: what this device read only fills what the index's line lacks (a month to a year, a 권호, a
// society), so a new device reading a paper's pages does not write 2008 over the 2008. 6. a library gave
const paperQ = new Map();
function queuePaper(id, v, replace = false) {
  const f = fileById(id);
  if (locked(f)) return;
  const cur = f && f.paper ? fixedLine(f.paper) : null, got = fixedLine(v);
  // (another journal read than the index's: nothing of it is laid over that line — no 권호 or date of one journal on another's)
  const other = !!cur && !!got && !!cur.journal && !!got.journal && !biblio.junkName(cur.journal) && biblio.norm(cur.journal) !== biblio.norm(got.journal);
  const want = paperOf(cur && !replace ? (other ? cur : biblio.fillLine(cur, got)) : v);
  if (!f || !want || refuted(id, want) || JSON.stringify(f.paper || null) === JSON.stringify(want)) return;
  paperQ.set(id, want);
  clearTimeout(queuePaper.t); queuePaper.t = setTimeout(flushPapers, 2500);
}
async function flushPapers() {
  if (!paperQ.size || !syncOn || !navigator.onLine) return;
  // (a paper whose texts were not yet looked at for the works it cites is looked at now: a line it refutes is never sent)
  for (const id of [...paperQ.keys()]) if (!(id in citedY) && texted.has(id)) { noteCited(id, await store.get('texts', id).catch(() => null)); if (!(id in citedY)) citedY[id] = []; }
  for (const [id, v] of [...paperQ]) if (refuted(id, v) || locked(fileById(id))) paperQ.delete(id);
  const ops = [...paperQ].map(([id, paper]) => ({ op: 'updateFile', id, set: { paper } }));
  paperQ.clear();
  if (!ops.length) return;
  try {
    for (let i = 0; i < ops.length; i += 40) {
      const r = await api.ops(ops.slice(i, i + 40));
      S.index = r.index; applyPending(await store.get('kv', 'pendingOps')); await store.put('kv', 'index', S.index); syncTags.lib = '';
    }
  } catch (e) { /* the next start asks again */ }
}
function seedPapers() {   // what this device read before the index kept lines: written there once
  for (const f of liveFiles()) if (S.info[f.id]) queuePaper(f.id, S.info[f.id]);
}
const pubText = (d) => (d ? d.replace(/^(\d{4})-(\d{2})(?:-\d{2})?$/, (m, y, mo) => `${y}. ${+mo}.`).replace(/^(\d{4})$/, '$1.') : '');   // 2018-03 → 2018. 3.; a year alone → 2018.
function paperLine(f) {   // 학술지 · 학회 · 발간일, as a citation lists them (a narrow screen leaves the society out, so the date stays in view)
  const b = paperBits(f);
  return b ? b.j + (b.d ? (b.j ? ' · ' : '') + b.d : '') + b.p : '';
}
function paperBits(f) {   // paperLine's pieces: j 학술지 권호 (· 학회), d 발간일, p ' · 권호 확인 필요' (html each, '' when none); null for none
  const i = infoOf(f);
  if (!i || !(i.journal || i.date)) return null;
  const jn = String(i.journal || '').replace(/[\s┃│|ㅣ]+$/, '');   // a stray rule character read with it
  // (the society the line holds, and none else: a table's society for the journal is one witness, never shown as the line's —
  // nor over the owner's clearing it; a journal read without its 권호 says so — the line is not to be copied into a footnote as it is)
  const soc = i.society || '';
  const part = jn && typeof naming.issuePartial === 'function' && naming.issuePartial(i);
  let j = jn ? esc(jn) + (i.issue ? ' ' + esc(i.issue) : '') : '';
  if (soc) j += j ? `<span class="soc"> · ${esc(soc)}</span>` : esc(soc);
  return { j, d: i.date ? esc(pubText(i.date)) : '', p: part ? '<span class="pl-part"> · 권호 확인 필요</span>' : '' };
}
function paperLineText(f) {   // the same, as plain words (a menu's head)
  const i = infoOf(f);
  if (!i || !(i.journal || i.date)) return '';
  const jn = String(i.journal || '').replace(/[\s┃│|ㅣ]+$/, '');
  return [[jn, jn && i.issue].filter(Boolean).join(' '), i.society, i.date ? pubText(i.date) : ''].filter(Boolean).join(' · ');
}
/* ---------- written, or only offered. A paper's name (저자_제목) and its line are written only where two witnesses of
   different kinds bear them out (biblio.confirm: the page and its head, a cover, a library's record of this very paper …);
   what one witness alone gives is kept with the file as a suggestion — f.suggest { name, paper, drop, why, at } — and its row
   says '확인 필요': the owner takes it with one tap (checkSheet). Meanwhile the file keeps its own name and the line stays
   empty: wrong is worse than empty. A name or a line the owner gave (nameLock, paperLock) is never changed automatically. */
const READ_V = 2;   // this engine's readings: a line an older one read (in a paper's texts, or kept on a device) is not taken again
// the stamp bound to the line itself, not to the texts that carry it: an older app that reads the texts, sets its own guess as
// t.paper and writes them back keeps paperV (it does not know it) but not this signature, so its guess is never taken for ours
const paperSig = (p) => `${READ_V}:${JSON.stringify(p ?? null)}`;
function stampPaper(t, p) { t.paper = p ?? null; t.paperV = READ_V; t.paperSig = paperSig(t.paper); return t; }
const stamped = (t) => !!t && t.paperV === READ_V && t.paperSig === paperSig(t.paper);
const readings = new Map();   // id → its first pages as read here in this session (naming.readFirstPages + withFileName)
const shareName = (f) => /^공유로 넣은 PDF/.test((f && f.name) || '');
// a name still the file's own (as it came, or a share's stand-in), never one the owner gave: the only names written automatically
const nameFree = (f) => !!f && !f.nameLock && (shareName(f) || (S.prefs.autoName !== false && (!f.orig || f.name === f.orig)));
let ownP = null;
const ownWorks = () => (ownP = ownP || research.mine().then((m) => (m && Array.isArray(m.own) ? m.own : [])).catch(() => { ownP = null; return []; }));
// what biblio.confirm is told besides the reading: the file's own name and folder, the paper's texts, the owner's works, KCI's list
async function confirmCtx(f, more = {}) {
  const t = f.id ? await store.get('texts', f.id).catch(() => null) : null;
  return { fileName: f.orig || f.name || '', folder: f.folder ? folderPath(f.folder).map((x) => x.name).join(' / ') : '', texts: t && Array.isArray(t.pages) ? t.pages : [],
    own: await ownWorks(), kciJournals: await kci.journals().catch(() => []), ...more };
}
const confirmOf = async (f, read, more) => { try { return biblio.confirm(read, await confirmCtx(f, more)); } catch (e) { return null; } };
// the catalogues asked about a paper: 국회도서관 and 국립중앙도서관 by its title, Crossref by the DOI its first page prints, and
// KCI by the number of a KCI download's own name (KCI_FI002873432.pdf: its record, and whether each name read is its author's).
// st: how each went — 'ok', 'none' (no record), 'fail' (not reached: nothing is taken from it, the paper is asked again later)
async function catalogues(f, read, c0) {
  const ctx = {}, st = {};
  const title = ((c0 && c0.title.value) || naming.nameParts(f.orig || f.name).title || '').trim();
  if (/[가-힣㐀-鿿]/.test(title) && libNorm(title).length >= 6) {
    try { ctx.nanet = await nanetRows(title); st.nanet = ctx.nanet.length ? 'ok' : 'none'; } catch (e) { st.nanet = 'fail'; if (e && e.code === 'busy') st.busy = true; }
    try { const d = await api.nlib('search', { apiType: 'json', srchTarget: 'title', kwd: mainTitle(title).slice(0, 60), pageNum: '1', pageSize: '10' }); ctx.nl = (d && Array.isArray(d.result) && d.result) || []; st.nl = ctx.nl.length ? 'ok' : 'none'; } catch (e) { st.nl = 'fail'; }
  }
  const ev = (read && read.ev) || {};
  const doi = (ev.printed && ev.printed.doi) || verify.doisOf((ev.texts || [])[ev.page0 || 0] || '')[0] || '';
  if (doi) { try { ctx.crDoi = await papers.crossrefDoi(doi); st.crossref = ctx.crDoi ? 'ok' : 'none'; } catch (e) { st.crossref = 'fail'; } }
  const artiId = kci.artiIdOf(f.orig) || kci.artiIdOf(f.name);
  if (artiId) {
    const rec = await kci.record(artiId).catch(() => null);
    if (!rec) st.kci = 'fail';   // (not reached, or no such paper: asked again later)
    else {
      // (its authors asked of KCI only for a record of the title read: a record of another paper is against it, whoever wrote it)
      const authorOk = {}, read0 = (c0 && c0.title.value) || '';
      if (biblio.kciSame(read0, rec)) for (const n of ((c0 && c0.authors.value) || []).slice(0, 4)) authorOk[n] = await kci.authorIs(n, rec.authorIds).catch(() => null);
      ctx.kci = { ...rec, authorOk }; st.kci = 'ok';
    }
  }
  return { ctx, st };
}
// why a value is only offered, in a few words: what bore it out, and the catalogues that did not (첫 쪽만 · 국회도서관 일치 안 함)
const KIND = { page: '첫 쪽', cover: '표지', head: '머리글', repeat: '다른 쪽', doi: 'DOI', abstract: '초록', roman: '로마자 이름', file: '파일 이름', folder: '폴더 이름',
  nanet: '국회도서관', nl: '국립중앙도서관', crossref: 'Crossref', kci: 'KCI', own: '내 논문 목록', text: '본문', dict: '학회 목록', position: '쪽 위치' };
// A catalogue is said to disagree only when its record of this very paper gives another value (against); one that holds this
// paper but not this part (국회도서관 has no 권호) says nothing; one reached with no record of this paper: 기록 없음. One not
// reached says nothing either (it is asked again, and the reason written again then).
function evidence(src, st = {}, sure = false, against = [], matched = []) {
  const has = [...new Set((src || []).map((k) => KIND[k]).filter(Boolean))];
  if (sure && has.length) return has.join('·') + ' 일치';   // (a value two witnesses bear out, offered beside one the owner set)
  const out = [has.length ? has.join('·') + (has.length === 1 ? '만' : '') : '근거 없음'];
  for (const k of ['nanet', 'nl', 'crossref', 'kci']) {
    if (!st[k] || st[k] === 'fail' || (src || []).includes(k)) continue;
    if ((against || []).includes(k)) out.push(KIND[k] + ' 일치 안 함');
    else if (!(matched || []).includes(k) && k !== 'kci') out.push(KIND[k] + ' 기록 없음');
  }
  return out.join(' · ');
}
const LINE_KEYS = ['journal', 'society', 'issue', 'date'];
const lineEq = (a, b) => LINE_KEYS.every((k) => ((a && a[k]) || '') === ((b && b[k]) || ''));
const covers = (a, b) => !!a && LINE_KEYS.every((k) => !(b && b[k]) || (a[k] || '') === b[k]);   // every part b has, a has the same
// what a file's suggestion still offers (its name or line may have been set since): { name, paper: { the parts that differ },
// whole: the offered line as it is, drop } — or null
function offerOf(f) {
  const g = f && f.suggest; if (!g || f.trashed) return null;
  const name = g.name && !f.nameLock && g.name !== stem(f.name) ? g.name : '';
  const cur = infoOf(f) || {};
  const paper = {};
  if (g.paper) for (const k of LINE_KEYS) if (g.paper[k] && g.paper[k] !== (cur[k] || '')) paper[k] = g.paper[k];
  const drop = !!g.drop && !locked(f) && !!(cur.journal || cur.date) && !Object.keys(paper).length;
  return name || Object.keys(paper).length || drop ? { name, paper, whole: g.paper || null, drop } : null;
}
// f.suggest without the parts taken (name, paper), or null when nothing is left
function suggestLess(f, parts) {
  const g = f && f.suggest; if (!g) return null;
  const v = { ...g };
  if (parts.includes('name')) delete v.name;
  if (parts.includes('paper')) { delete v.paper; delete v.drop; }
  v.why = (g.why || []).filter((w) => !parts.some((p) => (p === 'name' ? /^name:/ : /^(?:journal|society|issue|date|drop):/).test(w)));
  return v.name || v.paper || v.drop ? v : null;
}
// what a reading leaves on a file (c: biblio.confirm's answer, st: the catalogues asked): a sure name written where the name is
// still the file's own; with line, a sure line written or filled in (biblio.fillLine: never over another journal's), unless the
// owner set it; and the rest offered (f.suggest) — the page's whole reading, never parts of two. True when something changed.
async function settle(id, c, st = {}, { line = false } = {}) {
  const f = fileById(id); if (!f || f.trashed || !c) return false;
  const set = {}, why = [];
  // the name
  let sName = null;
  if (c.name && nameFree(f)) { if (stem(f.name) !== c.name) set.name = c.name + '.pdf'; }
  else if (!f.nameLock && (S.prefs.autoName !== false || shareName(f))) {
    const cand = c.name || (nameFree(f) ? c.suggest.name : null);
    if (cand && cand !== stem(f.name)) {
      sName = cand;
      const weak = !c.authors.sure || c.name ? 'authors' : 'title';
      why.push('name:' + evidence(c[weak].src, st, !!c.name, c[weak].against, c.matched));
    }
  }
  // the line
  const cur = f.paper ? fixedLine(f.paper) : null;
  const sure = c.line && (c.line.journal || c.line.date) && !refuted(id, c.line) ? paperOf(c.line) : null;
  let next = cur;
  if (sure && !locked(f)) next = cur ? biblio.fillLine(cur, sure) : sure;
  let offer = null;
  if (sure && !covers(next, sure)) offer = sure;   // (a sure line another than the one kept — the owner's, or another journal's)
  else if (c.line && !sure) offer = paperOf(c.line);   // (a sure line the paper's own texts refute)
  else if (c.suggest.line && !locked(f)) offer = paperOf(c.suggest.line);
  if (offer && covers(next, offer)) offer = null;
  if (offer) for (const k of LINE_KEYS) if (offer[k] && offer[k] !== ((next && next[k]) || '')) why.push(k + ':' + evidence(c[k].src, st, c[k].sure, c[k].against, c.matched));
  const g = f.suggest || null;
  const keepDrop = !!(g && g.drop && cur && refuted(id, cur) && !offer);
  const sug = sName || offer || keepDrop ? { ...(sName ? { name: sName } : {}), ...(offer ? { paper: offer } : {}), ...(keepDrop ? { drop: true } : {}),
    why: [...why, ...(keepDrop ? (g.why || []).filter((w) => /^drop:/.test(w)) : [])], at: Date.now() } : null;
  const same = (a, b) => JSON.stringify(a ? { n: a.name, p: a.paper, d: a.drop, w: a.why } : null) === JSON.stringify(b ? { n: b.name, p: b.paper, d: b.drop, w: b.why } : null);
  if (!same(sug, g)) set.suggest = sug;
  let changed = false;
  if (Object.keys(set).length) {
    try {
      const r = await api.ops([{ op: 'updateFile', id, set }]);
      S.index = r.index; applyPending(await store.get('kv', 'pendingOps')); await store.put('kv', 'index', S.index); syncTags.lib = ''; changed = true;
    } catch (e) { /* next time */ }
  }
  if (line && next && !lineEq(next, cur) && !locked(fileById(id) || f)) changed = (await writePaper(fileById(id) || f, cur, next)) || changed;
  return changed;
}
// a paper's first pages as read here (this session's reading, else read again from the PDF on this device: undefined when the
// PDF is not here, null when nothing could be read)
async function readingOf(f) {
  if (readings.has(f.id)) return readings.get(f.id);
  if (!S.cached.has(f.id)) return undefined;
  let doc = null;
  try {
    doc = await pdfkit.openBytes(await (await getBytes(f)).arrayBuffer());
    const o = f.ocr ? await ocrData(f) : null;
    const items = async (i) => {
      if (i >= doc.numPages) return null;
      if (o && o.pages && o.pages[i]) { const pg = await doc.getPage(i + 1); const vp = pg.getViewport({ scale: 1 }); pg.cleanup(); return ocrPageItems(i, o.pages[i], vp.width, vp.height); }
      return (await pdfkit.pageItems(doc, i)).page;
    };
    const r = naming.withFileName(naming.readFirstPages(await items(0), await items(1), await morePages(doc, items), await kci.names()), f.orig || f.name);
    readings.set(f.id, r);
    return r;
  } catch (e) { return undefined; } finally { if (doc) doc.destroy(); }
}
// the papers to be looked up in the catalogues (new ones, just read): id → { at, tried } (kv confirmQ)
let confQ = null;
async function confirmLater(id) {
  if (!confQ) confQ = (await store.get('kv', 'confirmQ').catch(() => null)) || {};
  confQ[id] = { at: Date.now(), tried: 0 };
  store.put('kv', 'confirmQ', confQ).catch(() => {});
}
// after a batch of uploads: one quiet word when some of the new papers want the owner's look (none when all were confirmed)
const upNew = new Set();
function upCheck(force) {
  if (!upNew.size || S.uploads.some((u) => !['done', 'dup', 'error'].includes(u.status))) return;
  if (!force && confQ && [...upNew].some((id) => confQ[id] && !confQ[id].tried)) return;   // (not yet looked up)
  const ids = [...upNew].filter((id) => offerOf(fileById(id)));
  upNew.clear(); clearTimeout(upCheck.t);
  // (the toast leads to the first of them; the panel's rows show which, each with its own way in)
  if (ids.length) toast(`${ids.length}편은 정보 확인이 필요합니다`, 6000, { label: '보기', fn: () => checkSheet(ids[0]) });
  renderUploads();
}
// the sheet: each value offered with what bore it out; 맞음 takes them all (and locks them: the owner's now), 이것만 one part,
// 고치기 opens the name or the line to be written by hand, 그대로 두기 keeps what is there (also the owner's now)
const FIELD_LABEL = { name: '이름', journal: '학술지', society: '학회', issue: '권호', date: '발간', drop: '게재 정보' };
function checkSheet(id) {
  const f = fileById(id), o = offerOf(f);
  if (!o) { if (f && f.suggest) doOps([{ op: 'updateFile', id, set: { suggest: null } }]); return; }
  const whyOf = (k) => ((f.suggest.why || []).find((w) => w.startsWith(k + ':')) || '').slice(k.length + 1);
  const cur = infoOf(f) || {};
  // (a line of another journal is taken whole or not at all: no 권호 of one journal on another's — nor a society or an issue
  // kept from a line with no journal, which came from another record; what the whole drops is shown, so 맞음 says all it writes.
  // With no line yet, nothing of another record is there to mix with: each part may be taken alone)
  const other = !!o.paper.journal && LINE_KEYS.some((k) => cur[k]);
  const gone = other && o.whole ? LINE_KEYS.filter((k) => cur[k] && !o.whole[k]) : [];
  const parts = [...(o.name ? ['name'] : []), ...LINE_KEYS.filter((k) => o.paper[k] || gone.includes(k)), ...(o.drop ? ['drop'] : [])];
  const each = parts.length > 1 && !(other && !o.name);   // (another journal's line: one whole, no part of it alone)
  const val = (k) => (k === 'name' ? esc(o.name) : k === 'drop' ? `<s>${esc(paperLineText(f))}</s> <span class="ck-note">빼기</span>` : gone.includes(k) ? '<span class="ck-note">없음</span>' : esc(k === 'date' ? pubText(o.paper.date) : o.paper[k]));
  const rowOf = (k) => `<li data-k="${k}"><span class="ck-f">${FIELD_LABEL[k]}</span><span class="ck-v">${val(k)}${k !== 'name' && k !== 'drop' && cur[k] ? `<span class="ck-was">지금 ${esc(k === 'date' ? pubText(cur[k]) : cur[k])}</span>` : ''}<span class="ck-why">${esc(gone.includes(k) ? '이 기록에는 없음' : whyOf(k) || '한 곳에서만 확인됨')}</span></span>${each && !(other && k !== 'name' && k !== 'journal') ? `<button class="btn small ghost ck-one" data-one="${k}">이것만</button>` : '<span></span>'}</li>`;
  const box = sheet(`<h2>정보 확인</h2><p class="sheet-p small">${esc(stem(f.name))}</p><p class="sheet-p small ck-lead">${o.drop && !o.name ? '본문과 맞지 않아 보이는 게재 정보입니다.' : (o.name && !nameFree(f)) || (Object.keys(o.paper).length && locked(f)) ? '지금 정보와 다른 기록이 있습니다. 지금 것은 그대로 둡니다.' : '한 곳에서만 확인되어 아직 쓰지 않은 정보입니다.'}</p><ul class="ck-list">${parts.map(rowOf).join('')}</ul>`
    + `<div class="row-btns"><button class="btn ghost keep">그대로 두기</button><span class="sp"></span><button class="btn ghost fix">고치기</button><button class="btn primary ok">맞음</button></div>`);
  const take = async (ks) => {
    const now = fileById(id); if (!now) return;
    const set = {}, taken = [];
    if (ks.includes('name') && o.name) { set.name = o.name + '.pdf'; set.nameLock = true; taken.push('name'); }
    const pk = ks.filter((k) => LINE_KEYS.includes(k));
    if (ks.includes('drop')) { set.paper = null; set.paperLock = true; taken.push('paper'); }
    else if (pk.length) {
      const c0 = infoOf(now) || {};
      // (all of it, or a part of the same journal's line: the line as kept with that part; another journal's: the offer whole)
      const line = other && pk.includes('journal') ? { journal: '', society: '', issue: '', date: '', ...o.whole } : { journal: c0.journal || '', society: c0.society || '', issue: c0.issue || '', date: c0.date || '', ...Object.fromEntries(pk.map((k) => [k, o.paper[k]])) };
      set.paper = paperOf(line); set.paperLock = true;
      if (pk.length === Object.keys(o.paper).length || (other && pk.includes('journal'))) taken.push('paper');
      S.info[id] = set.paper;
    }
    const left = suggestLess(now, taken);
    const after = { ...now, ...set, suggest: left };
    set.suggest = left && offerOf(after) ? left : null;
    closeSheet();
    await doOps([{ op: 'updateFile', id, set }], taken.length || ks.length > 1 || !each ? '확인했습니다' : '반영했습니다');
    if (!S.reader) renderBg();
    if (S.uploads.length) renderUploads();   // (its row in the upload panel: checked)
  };
  $('.ok', box).onclick = () => take(parts);
  box.addEventListener('click', (e) => { const b = e.target.closest('[data-one]'); if (b) take(b.dataset.one === 'journal' && other ? LINE_KEYS.filter((k) => o.paper[k]) : [b.dataset.one]); });
  $('.keep', box).onclick = async () => {
    const set = { suggest: null };
    if (o.name) set.nameLock = true;
    if (Object.keys(o.paper).length || o.drop) { set.paper = paperOf(cur) || null; set.paperLock = true; }
    closeSheet();
    await doOps([{ op: 'updateFile', id, set }]);
    if (!S.reader) renderBg();
    if (S.uploads.length) renderUploads();
  };
  // (a name and a line offered: the name first, then the line, one sheet after the other)
  $('.fix', box).onclick = async () => {
    if (o.name && !(await renameFile(id, o.name))) return;
    if (!o.name || Object.keys(o.paper).length || o.drop) pubEditSheet(fileById(id) || f, o.drop ? {} : { ...cur, ...(other ? o.whole : o.paper) });
  };
}
// 이름 바꾸기: the name given by hand is kept (nameLock) — nothing automatic renames it, and a suggested name is dropped
async function renameFile(id, value) {
  const f = fileById(id); if (!f) return;
  const n = await promptBox('이름 바꾸기', '파일 이름', value || stem(f.name), '바꾸기', f.orig && f.orig !== f.name ? stem(f.orig) : null);
  if (!n) return false;
  const set = { name: n.endsWith('.pdf') ? n : n + '.pdf', nameLock: true };
  if (f.suggest && f.suggest.name) { const left = suggestLess(f, ['name']); set.suggest = left && offerOf({ ...f, ...set, suggest: left }) ? left : null; }
  await doOps([{ op: 'updateFile', id, set }]);
  return true;
}

// papers whose texts were made before this was read: fetch the newer texts once, or read the first page here and share it
let filling = false;
const askedInfo = new Set();
// A paper known as "nothing found" is asked about again at most once a day: the server may know more by now
// (another device read it, or the reading improved). What is shown meanwhile stays as it was.
let infoAsked = {};
const askAgain = (id) => S.info[id] === null && Date.now() - (infoAsked[id] || 0) > 864e5;
async function fillPaperInfo() {
  if (filling || !syncOn) return;
  filling = true;
  try {
    for (const f of liveFiles().filter((x) => x.text && !x.paper && !locked(x) && !askedInfo.has(x.id) && ((!(x.id in S.info) && Date.now() - (infoAsked[x.id] || 0) > 864e5) || askAgain(x.id)))) {   // (a line the index keeps needs no texts fetched)
      if (!navigator.onLine || document.hidden) break;
      if (needsOcr(f) || OCR.id === f.id) continue;   // a scan still to be read: its reading fills this in (and writes its texts)
      let t = await store.get('texts', f.id).catch(() => null);
      // (a line kept in a paper's texts is taken only when this engine read it: an older one's reading may be a guess)
      if (t && t.paper !== undefined && stamped(t) && !(f.id in S.info)) { notePaper(f.id, t); if (t.paper) continue; }
      askedInfo.add(f.id); infoAsked[f.id] = Date.now(); store.put('kv', 'paperInfoAsked', infoAsked);   // the server's page texts
      await fgWait();
      try {
        const s = await pdfkit.gunzipJSON(await api.getMeta(f.id, 'text'));
        if (s && s.paper !== undefined && stamped(s)) { await store.put('texts', f.id, s); notePaper(f.id, s); if (s.paper) continue; }
        if (s) await store.put('texts', f.id, s);
        t = s || t;
      } catch (e) { continue; }
      if (!t || !S.cached.has(f.id)) continue;   // the PDF is not on this device: a device that has it will do it
      let doc = null;
      try {
        doc = await pdfkit.openBytes(await (await getBytes(f)).arrayBuffer());
        if (!f.ocr) {   // text that is garbage (a broken font), from before upload caught it: the paper is read like a scan, which also names it
          const pics = await pdfkit.picturePages(doc, t.pages || []).catch(() => []);
          if (pics.length > (f.scan || 0)) {
            const r = await api.ops([{ op: 'updateFile', id: f.id, set: { scan: pics.length } }]);
            S.index = r.index; applyPending(await store.get('kv', 'pendingOps')); await store.put('kv', 'index', S.index); syncTags.lib = '';
            ocrSoon(1500); if (!S.reader) renderBg();
            continue;
          }
        }
        const o = f.ocr ? await ocrData(f) : null;   // a read scan: its first pages are the words read, not the (empty) text layer
        const items = async (i) => {
          if (i >= doc.numPages) return null;
          if (o && o.pages && o.pages[i]) { const pg = await doc.getPage(i + 1); const vp = pg.getViewport({ scale: 1 }); pg.cleanup(); return ocrPageItems(i, o.pages[i], vp.width, vp.height); }
          return (await pdfkit.pageItems(doc, i)).page;
        };
        const read = naming.withFileName(naming.readFirstPages(await items(0), await items(1), await morePages(doc, items), await kci.names()), f.orig || f.name);
        readings.set(f.id, read);
        const c = await confirmOf(f, read, { texts: t.pages || [] });
        const paper = paperOf(c && c.line);   // (only a sure line: the rest is offered once the catalogues were asked)
        if (paper || t.paper === undefined || !stamped(t)) {   // written only when it says something new
          stampPaper(t, paper);
          await store.put('texts', f.id, t);
          await api.putMeta(f.id, 'text', await pdfkit.gzipJSON(t), 'application/gzip');
        }
        notePaper(f.id, { paper });
        if (!paper || (c && c.suggest.line)) await confirmLater(f.id);
      } catch (e) { /* next time */ } finally { if (doc) doc.destroy(); }
    }
  } finally { filling = false; }
  await clearRefuted().catch(() => {});
  await rereadLines().catch(() => {});
  libraryInfo();
}
// the lines a paper's own texts refute (refuted: dated before the works it cites): never taken off by themselves — the row asks
// (f.suggest.drop, '확인 필요'), and the owner takes the line off with one tap. Each paper's texts looked at once on this device
// for the newest year it cites
let clearing = false;
async function clearRefuted() {
  if (clearing || !syncOn || !navigator.onLine) return;
  clearing = true;
  try {
    for (const f of liveFiles().filter((x) => texted.has(x.id) && !(x.id in citedY) && infoOf(x))) {
      if (document.hidden) break;
      noteCited(f.id, await store.get('texts', f.id).catch(() => null));
      if (!(f.id in citedY)) citedY[f.id] = [];
    }
    store.put('kv', 'citedYears', citedY).catch(() => {});
    const bad = liveFiles().filter((f) => !locked(f) && f.paper && refuted(f.id, f.paper) && !(f.suggest && f.suggest.drop));
    if (!bad.length) return;
    const ops = bad.map((f) => ({ op: 'updateFile', id: f.id, set: { suggest: { ...(f.suggest || {}), paper: undefined, drop: true,
      why: [...((f.suggest && f.suggest.why) || []).filter((w) => !/^(?:journal|society|issue|date|drop):/.test(w)), `drop:본문이 ${(citedY[f.id] || [])[0]}년 글을 인용함`], at: Date.now() } } }));
    const r = await api.ops(ops); S.index = r.index; applyPending(await store.get('kv', 'pendingOps')); await store.put('kv', 'index', S.index); syncTags.lib = '';
    if (!S.reader) renderBg();
  } finally { clearing = false; }
}
// once, with each better reading (cite3: what is written is only what two witnesses bear out — biblio.confirm): a paper on this
// device whose line lacks its 권호 or its month, or carries a garbled journal, is read again from its own first pages — and only
// what is missing (or garbled) is filled, with sure values alone; what the line holds stays
let rereading = false;
async function rereadLines() {
  if (rereading || !syncOn || S.reader) return;
  rereading = true;
  try {
    const done = (await store.get('kv', 'cite3Done').catch(() => null)) || {};
    const lacks = (i) => !i || !i.issue || !/^\d{4}-\d{2}/.test(i.date || '') || !i.journal || biblio.junkName(i.journal);
    let n = 0;
    for (const f of liveFiles().filter((x) => S.cached.has(x.id) && !locked(x) && !done[x.id] && lacks(infoOf(x)))) {
      if (!navigator.onLine || document.hidden || S.reader || n >= 12) break;   // (a dozen at a time; the rest on a later round)
      if (needsOcr(f) || OCR.id === f.id) continue;
      await fgWait();
      try {
        const read = await readingOf(f);
        if (read === undefined) continue;
        const c = await confirmOf(f, read);
        const got = paperOf(c && c.line && !refuted(f.id, c.line) ? c.line : null), cur = infoOf(f);
        if (got) {
          const next = cur ? biblio.fillLine(cur, got) : got;
          if (JSON.stringify(paperOf(next)) !== JSON.stringify(paperOf(cur))) notePaper(f.id, { paper: paperOf(next) });
        }
        done[f.id] = Date.now(); n++;
        store.put('kv', 'cite3Done', done).catch(() => {});
      } catch (e) { /* a later round */ }
    }
  } finally { rereading = false; }
}

/* ---------- what the first page did not say, or said alone: the catalogues' records of this very paper ----------
   A paper just read (confirmQ), and one of the shelf still under its own name or without a line (once a month), is looked up
   in 국회도서관 and 국립중앙도서관 by its title and in Crossref by its DOI; a record counts only when its title and an author
   are the page's (biblio.confirm). What two witnesses then bear out is written; what one alone gives is offered (f.suggest).
   A catalogue that does not answer adds nothing (the paper is asked again later): it never makes a value sure. */
let libAsked = null, libRunning = false;
const libNorm = (t) => biblio.norm(t);
// (a database's word before the title — KBB_SCHOLAR_과실책임과 … — is no author: naming.downloadName; nor a label — 발표문_…)
const hasAuthor = (name) => /^[^_]{2,20}_\S/.test(name) && naming.downloadName(stem(name)) === null && !naming.GENRE.test(stem(name).split('_')[0].trim());
const mainTitle = (t) => { const m = /^(.{8,}?)\s+[-―—–]\s*\S.*$/.exec(t) || /^(.{8,}?)\s*:\s*\S.*$/.exec(t); return (m ? m[1] : t).trim(); };   // the subtitle off
// 국회도서관 국가학술정보 클라우드: its records (학술기사) found by the title, each with its authors in Hangul, its journal and its
// publisher — the surest outside answer to "who wrote this" and "where" for a Korean law paper
async function nanetRows(title) {
  const d = await papers.ask('search', { searchTerm: biblio.searchTerm(title), searchRange: 'ARTICLE', printRowCnt: '10' });
  return (d && d.result && d.result[0] && d.result[0].searchList) || [];
}
// asked again a few seconds after a paper arrives or is read (several arrivals: one round); a call while a round runs comes after it
function libSoon(ms = 4000) { clearTimeout(libSoon.t); libSoon.t = setTimeout(() => libraryInfo(), ms); }
let libAgain = false;
// a paper's line, set in its texts (the server's copy and this device's) when it says more than before; true when written.
// It is written onto the server's texts as they are now (a scan read on another device has its words there, which this
// device's copy may not have yet), and not while this device is reading the scan's words (its texts are about to change).
async function writePaper(f, cur, merged) {
  if (!paperOf(merged) || JSON.stringify(paperOf(merged)) === JSON.stringify(paperOf(cur))) return false;
  if (OCR.id === f.id || locked(fileById(f.id) || f)) return false;
  try {
    const t = await pdfkit.gunzipJSON(await api.getMeta(f.id, 'text'));
    stampPaper(t, paperOf(merged));
    await store.put('texts', f.id, t);
    await api.putMeta(f.id, 'text', await pdfkit.gzipJSON(t), 'application/gzip');
    notePaper(f.id, t, true, true);
    return true;
  } catch (e) { return false; }   // next time
}
let verAsked = null;
async function libraryInfo() {
  if (libRunning) { libAgain = true; return; }
  if (!syncOn || !navigator.onLine) return;
  libRunning = true;
  let changed = false;
  try {
  if (!confQ) confQ = (await store.get('kv', 'confirmQ').catch(() => null)) || {};
  if (!libAsked) libAsked = (await store.get('kv', 'libAsked4').catch(() => null)) || {};
  let n = 0;
  for (const f0 of liveFiles()) {
    if (!navigator.onLine || document.hidden) break;
    if (n >= 12) { libAgain = true; break; }   // (a dozen at a time; the rest in the next round)
    const f = fileById(f0.id) || f0;
    const q = confQ[f.id];
    // (a file of the shelf from before: while its name is still its own, or it has no line — once a month)
    const old = !q && ((nameFree(f) && !hasAuthor(f.name)) || (!f.paper && !locked(f))) && Date.now() - (libAsked[f.id] || 0) > 30 * 864e5;
    if (q ? q.next && q.next > Date.now() : !old) continue;
    if (f.pending || needsOcr(f) || OCR.id === f.id) continue;   // (its own pages first: read, then looked up)
    const read = await readingOf(f);
    if (read === undefined) continue;   // (its PDF is not on this device: a device that has it will do it)
    await fgWait();
    let c = await confirmOf(f, read);
    if (!c) continue;
    const { ctx, st } = await catalogues(f, read, c);
    c = (await confirmOf(f, read, ctx)) || c;
    if (await settle(f.id, c, st, { line: true })) changed = true;
    readings.delete(f.id);
    n++;
    // (a catalogue that did not answer: asked again in six hours, three times at most; 국회도서관's day used up: the round ends)
    // (KCI not reached is not among them: its record is asked again in the next round, the libraries not asked again for it)
    const failed = ['nanet', 'nl', 'crossref'].some((k) => st[k] === 'fail');
    if (q) { if (failed && (q.tries || 0) < 2) confQ[f.id] = { ...q, tried: Date.now(), tries: (q.tries || 0) + 1, next: Date.now() + 6 * 36e5 }; else delete confQ[f.id]; store.put('kv', 'confirmQ', confQ).catch(() => {}); }
    else { libAsked[f.id] = failed ? Date.now() - 29 * 864e5 : Date.now(); store.put('kv', 'libAsked4', libAsked).catch(() => {}); }
    if (st.busy || (!navigator.onLine)) break;
  }
  upCheck();
  // what the paper itself prints, set against the line: the issue and month printed with its journal's name (verify.check),
  // a printer named as the society (KCI's society for the journal) — only ever offered, never written: what is written is
  // what biblio.confirm settled, by its own rule (two witnesses, no conflict). Once for each paper whose line is not the owner's
  if (!verAsked) verAsked = (await store.get('kv', 'verify1').catch(() => null)) || {};
  for (const f of liveFiles()) {
    if (!navigator.onLine || document.hidden) break;
    if (verAsked[f.id] || OCR.id === f.id || locked(f)) continue;
    const t = await store.get('texts', f.id).catch(() => null);
    if (!t || !Array.isArray(t.pages) || !t.pages.length) continue;   // (its text is not on this device yet: next time)
    const cur = infoOf(fileById(f.id) || f);
    if (!cur || !cur.journal) continue;   // (no line yet: checked once it has one)
    verAsked[f.id] = Date.now(); store.put('kv', 'verify1', verAsked).catch(() => {});
    await fgWait();
    let kj = null;
    try { kj = await kci.journalOf(cur.journal, cur.society); } catch (e) { kj = null; }
    const res = verify.check(cur, t.pages[0] || '', t.pages[1] || '', kj);
    // (what the check would set right — an issue or a month the DOI bears out — is offered as well)
    const fix = Object.fromEntries(LINE_KEYS.filter((k) => res.line[k] && res.line[k] !== (cur[k] || '')).map((k) => [k, res.line[k]]));
    const sg = { ...fix, ...Object.fromEntries(Object.entries(res.suggest || {}).filter(([k, v]) => LINE_KEYS.includes(k) && v && v !== (cur[k] || ''))) };
    const now = fileById(f.id);
    if (now && Object.keys(sg).length && !(now.suggest && now.suggest.paper)) {
      const KW = { issue: '본문 인쇄만 · DOI 일치 안 함', date: '본문 인쇄만 · DOI 일치 안 함', society: 'KCI 학술지 목록만' };
      const why = [...((now.suggest && now.suggest.why) || []), ...Object.keys(sg).map((k) => `${k}:${k in fix ? '본문 인쇄·DOI' : KW[k] || '한 곳에서만 확인됨'}`)];
      try {
        const r = await api.ops([{ op: 'updateFile', id: f.id, set: { suggest: { ...(now.suggest || {}), paper: { ...cur, ...sg }, why, at: Date.now() } } }]);
        S.index = r.index; applyPending(await store.get('kv', 'pendingOps')); await store.put('kv', 'index', S.index); syncTags.lib = ''; changed = true;
      } catch (e) { /* next time */ }
    }
  }
  } finally {
    libRunning = false;
    if (changed && !S.reader) renderBg();   // drawn once, after all of them
    if (libAgain) { libAgain = false; libSoon(1500); }
  }
}

/* ---------- every paper's marks kept on this device as well (for 찾기, also without internet) ----------
   One small request lists every paper's marks version; only papers whose marks changed are fetched. */
let marksCache = null, allMarksAt = 0, allMarksP = null;
function fetchAllMarks(force) {
  if (allMarksP) return allMarksP;
  if (!syncOn || !navigator.onLine || (!force && Date.now() - allMarksAt < 60e3)) return Promise.resolve(false);
  allMarksP = (async () => {
    let changed = false;
    try {
      const tags = await api.marksTags();
      allMarksAt = Date.now();
      const known = new Set(S.index.files.map((f) => f.id));
      for (const [id, tag] of Object.entries(tags)) {
        if (!known.has(id) || id === S.readerId) continue;   // the open paper keeps itself up to date
        const local = await store.get('marks', id);
        if (local && local.tag === tag) continue;
        const r = await api.getMarks(id);
        await takeMarks(id, r.marks || [], r.tag || tag);
        changed = true;
      }
    } catch (e) { /* offline or busy: next time */ }
    if (changed) marksCache = null;
    return changed;
  })().finally(() => { allMarksP = null; });
  return allMarksP;
}
// (the 표시 only: the light orange highlighter is no 표시 — reader.js isMark — so it is not found in 찾기's 'my marks' nor listed
// in the readable copy of all marks; it stays in each paper's marks, in the backup inside that copy and in a PDF with marks)
async function allMarks() {   // paper id -> its marks that have words, from this device
  if (marksCache) return marksCache;
  const m = new Map();
  for (const [id, r] of await store.entries('marks').catch(() => [])) {
    const list = r && r.marks ? r.marks.filter((x) => isMark(x) && x.text) : [];
    if (list.length) m.set(id, list.sort(readOrder));   // (the reader's own order: line, then left to right)
  }
  return (marksCache = m);
}
function pageLabel(id, p, found) {   // printed page number when known, else the PDF page (both ○쪽)
  const o = (S.state.files[id] || {}).o;
  const off = Number.isInteger(o) ? o : found;
  return Number.isInteger(off) ? printedPage(p, off) : (p + 1) + '쪽';
}
// PDF page p (0-based) by its printed number, o its offset; a page before the one printed 1 (a notice or a cover put before
// the paper: the offset is below zero) has no number of its own — 표지, as the reader names it
function printedPage(p, o) { const v = p + 1 + o; return v >= 1 ? v + '쪽' : '표지'; }
async function printedOffsets(ids, sizes) {   // id -> how far the printed page numbers run ahead of the PDF's, as the page texts found it
  const out = new Map();
  for (const id of ids) {
    const t = await store.get('texts', id).catch(() => null), L = t && t.labels;
    if (sizes && (!Number.isInteger(sizes.get(id)) || sizes.get(id) !== t?.pages?.length)) continue;
    if (L && L.confident && Number.isInteger(L.offset)) out.set(id, L.offset);
  }
  return out;
}
async function markHits(key) {
  const live = new Map(liveFiles().map((f) => [f.id, f]));
  const out = [];
  for (const [id, list] of await allMarks()) {
    const f = live.get(id); if (!f) continue;
    const snips = [];
    for (const m of list) {
      const t = m.text, ff = findForm(t), map = ff.map, k = keyFor(findKey(key), ff);
      const i = ff.flat.indexOf(k); if (i < 0) continue;
      const a = map[i], b = map[i + k.length - 1] + 1;
      snips.push({ m, pre: a > 40, a: t.slice(Math.max(0, a - 40), a), w: t.slice(a, b), b: t.slice(b, b + 70), post: b + 70 < t.length });
    }
    if (snips.length) out.push({ f, snips });
  }
  return out.sort((x, y) => y.snips.length - x.snips.length || x.f.name.localeCompare(y.f.name, 'ko'));
}

/* ---------- 예전 표시 되살리기: the server keeps how a paper's marks were before each day's first change (60 days) ---------- */
const when = (t) => new Date(t).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' });
async function marksBack(f) {
  if (noNet()) { toast(unreached('할 수 있습니다')); return; }
  let list;
  try { await pushMarks(f.id); list = await api.marksHistory(f.id); }
  catch (e) { toast(offline(e) ? unreached('할 수 있습니다') : '불러오지 못했습니다'); return; }
  if (!list.length) { toast('되살릴 예전 표시가 없습니다. 표시를 바꾸면, 그날 처음 바꾸기 전 상태가 60일 동안 남습니다.', 6000); return; }
  const box = sheet(`<h2>예전 표시 되살리기</h2><p class="sheet-p small">「${esc(stem(f.name))}」의 표시를 고른 때의 상태로 되돌립니다. 지금 표시도 남겨 두므로 다시 되돌릴 수 있습니다.</p>
    <ul class="hist">${list.map((h) => `<li><button class="hist-b" data-ts="${h.ts}"><b>${esc(when(h.updated || h.ts))}</b><span>표시 ${h.n}개</span></button></li>`).join('')}</ul>`);
  $('.hist', box).onclick = (e) => { const b = e.target.closest('[data-ts]'); if (!b) return; closeSheet(); restoreMarksTo(f, Number(b.dataset.ts), true); };
}
async function restoreMarksTo(f, ts, offerUndo) {
  try {
    // A recovery snapshot only includes acknowledged work. Never apply
    // it over a failed upload or replace edits made during the request.
    const start=await store.get('marks',f.id);
    if (start?.pending) {
      toast('이 기기의 표시를 먼저 동기화한 뒤 다시 복원하세요.',8000,
        {label:'동기화',fn:()=>pushMarks(f.id)});
      return;
    }
    if (start!==undefined && !Array.isArray(start?.marks)) throw new Error('invalid marks');
    const before=(start?.marks || []).filter(m=>!m.del).length;
    const r=await api.restoreMarks(f.id,ts);
    if (lockShown || !api.hasToken()) return;
    const result=await store.updateMarks(f.id,now=>store.mergeRestoredMarks(start,now,r));
    if (!result) {toast('복원 중 저장 상태가 바뀌었습니다. 표시를 다시 확인하세요.');return;}
    marksCache=null;
    if (result.pending) scheduleMarks(f.id,100);
    if (S.reader && S.readerId===f.id) S.reader.setRemoteMarks(result.marks);
    const n=result.marks.filter(m=>!m.del).length;
    const undo = offerUndo && before ? { label: '되돌리기', fn: async () => {   // what was there a moment ago was kept by the server
      const l = await api.marksHistory(f.id).catch(() => []);
      const back = l.find((h) => Math.abs(h.ts - r.updated) < 120e3);
      if (back) restoreMarksTo(f, back.ts, false); else toast('되돌리지 못했습니다');
    } } : undefined;
    toast(result.pending ? '복원 중 편집한 표시를 보존했습니다 · 동기화 대기 중' : `표시 ${n}개로 되살렸습니다`, 9000, undo);
  } catch (e) { toast(offline(e) ? unreached('할 수 있습니다') : '되살리지 못했습니다'); }
}

/* ---------- all marks in one file, for keeping a copy yourself (readable, with the data inside) ---------- */
// Preserve an unambiguous locator even on covers or when the cached reading position disagrees.
function exportMarkPage(f, p, offset) {
  if (!Number.isSafeInteger(p) || p < 0 || (Number.isInteger(f.pages) && f.pages > 0 && p >= f.pages)) return '쪽수 확인 필요';
  const pdf = 'PDF ' + (p + 1) + '쪽';
  const saved = S.state.files[f.id]?.o;
  if (!Number.isSafeInteger(offset) || !offset || (Number.isInteger(saved) && saved !== offset)) return pdf;
  const printed = p + 1 + offset;
  return Number.isSafeInteger(printed) && printed > 0 ? pdf + '<br>인쇄 추정 ' + printed + '쪽' : pdf;
}
async function exportAllMarks() {
  toast('모으는 중…', 30000);
  await fetchAllMarks(true);
  const all = await allMarks();
  const files = liveFiles().filter((f) => all.has(f.id)).sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  // (the data inside is every mark, the light orange highlighter too — no 표시, so not in the list: a device that has only
  // those still gets its file, with the data to bring them back)
  const full = {};
  for (const [id, r] of await store.entries('marks').catch(() => [])) if (r && r.marks && r.marks.length) full[id] = r.marks;
  const kept = Object.values(full).some((l) => l.some((m) => !m.del));
  if (!files.length && !kept) { toast('아직 표시가 없습니다'); return; }
  const day = new Date().toLocaleDateString('sv-SE');
  const n = files.reduce((s, f) => s + all.get(f.id).length, 0);
  const sizes = new Map(files.map(f => [f.id, f.pages]));
  const offs = await printedOffsets(sizes.keys(), sizes);
  const data = JSON.stringify({ app: APP_NAME, at: Date.now(), index: S.index, state: S.state, marks: full }).replace(/</g, '\\u003c');
  const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(APP_NAME)} 표시 ${day}</title>
<style>body{margin:0 auto;max-width:760px;padding:28px 18px 60px;font:16px/1.7 -apple-system,"Apple SD Gothic Neo","Malgun Gothic",sans-serif;color:#1b2433;background:#fff}h1{font-size:22px;margin:0}p.s{color:#5a6578;margin:4px 0 26px}h2{font-size:17px;margin:30px 0 8px;padding-top:14px;border-top:1px solid #e3e7ee}p.j{margin:-6px 0 8px;color:#5a6578;font-size:14px}ol{list-style:none;margin:0;padding:0}li{display:flex;gap:12px;padding:7px 0}.pg{flex:none;min-width:6em;white-space:nowrap;color:#536178;font-size:13px;padding-top:3px}.t{min-width:0;overflow-wrap:anywhere;background:linear-gradient(transparent 55%,color-mix(in srgb,var(--c) 55%,transparent) 55%)}.t[data-k=ul]{background:none;text-decoration:underline;text-decoration-color:var(--c);text-decoration-thickness:2px;text-underline-offset:4px}@media print{h2{break-after:avoid}li{break-inside:avoid}}</style></head><body>
<h1>${esc(APP_NAME)} 표시</h1><p class="s">${day} · 논문 ${files.length}편 · 표시 ${n}개</p>
${files.map((f) => `<h2>${esc(stem(f.name))}</h2>${paperLine(f) ? `<p class="j">${paperLine(f)}</p>` : ''}<ol>${all.get(f.id).map((m) => `<li><span class="pg">${exportMarkPage(f, m.p, offs.get(f.id))}</span><span class="t" data-k="${m.kind}" style="--c:${esc(m.color)}">${esc(m.text)}</span></li>`).join('')}</ol>`).join('\n')}
<script type="application/json" id="shelf-backup">${data}</script></body></html>`;
  const file = new File([html], `${APP_NAME} 표시 ${day}.html`, { type: 'text/html' });
  hideToast();
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: file.name }); } catch (e) { /* closed */ }
    return;
  }
  const url = URL.createObjectURL(file);
  const a = el('a'); a.href = url; a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  toast('내려받았습니다');
}

/* ---------- 백업 파일에서 되살리기: the marks of a file made by 모든 표시를 파일로 받기, added back ----------
   Only the file's <script id="shelf-backup" type="application/json"> is read, as JSON, from a document DOMParser makes (which
   runs nothing), and only what has the shape the app writes is taken: each mark as the server would take it. A paper on the
   shelf is found by its id (else by the exact name and size the file gives it); its marks are added to what it has now —
   nothing there is taken away: a mark of the same id is replaced only by a newer one, and a mark deleted since comes back
   (as a new change, newer than the deletion). Saved as any marking is; 되돌리기 (on its toast or sheet) takes back what it
   changed, again as newer changes: a mark another device changed since is left as it is. */
const BACKUP_ID = /^[0-9a-f]{24}$/;
function backupMark(x) {   // (cleanMark in the server: a deletion or anything else is left out)
  if (!x || typeof x !== 'object' || x.del || typeof x.id !== 'string' || !x.id || x.id.length > 48 || !Number.isFinite(x.t)) return null;
  if (!Number.isInteger(x.p) || x.p < 0 || x.p > 100000 || (x.kind !== 'hl' && x.kind !== 'ul') || !/^#[0-9A-Fa-f]{6}$/.test(x.color || '')) return null;
  if (!Array.isArray(x.rects) || !x.rects.length || x.rects.length > 400) return null;
  if (!x.rects.every((r) => Array.isArray(r) && r.length === 4 && r.every((v) => Number.isFinite(v) && v > -0.05 && v < 1.05))) return null;
  if (x.text != null && typeof x.text !== 'string') return null;
  return { id: x.id, p: x.p, kind: x.kind, color: x.color.toUpperCase(), rects: x.rects.map((r) => r.slice()), text: String(x.text || '').slice(0, 6000), t: x.t };
}
function readBackup(html) {
  if (typeof html !== 'string' || !html.includes('shelf-backup')) return null;
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const tags = doc.querySelectorAll('script#shelf-backup');
  if (tags.length !== 1 || tags[0].type !== 'application/json') return null;
  let d;
  try { d = JSON.parse(tags[0].textContent); } catch (e) { return null; }
  if (!d || typeof d !== 'object' || Array.isArray(d) || typeof d.app !== 'string' || !Number.isFinite(d.at)) return null;
  if (!d.marks || typeof d.marks !== 'object' || Array.isArray(d.marks)) return null;
  const marks = new Map();
  for (const [id, list] of Object.entries(d.marks)) {
    if (!BACKUP_ID.test(id) || !Array.isArray(list) || list.length > 20000) return null;
    const ok = list.map(backupMark).filter(Boolean);
    if (ok.length) marks.set(id, ok);
  }
  const files = new Map();   // id -> { name, size } as the file's shelf had them (to find a paper whose id is not on this shelf)
  if (d.index != null) {
    if (typeof d.index !== 'object' || !Array.isArray(d.index.files)) return null;
    for (const f of d.index.files) if (f && typeof f === 'object' && BACKUP_ID.test(f.id) && typeof f.name === 'string' && Number.isFinite(f.size) && f.size > 0) files.set(f.id, { name: f.name, size: f.size });
  }
  return { at: d.at, marks, files };
}
async function importMarks(file) {
  if (!file) return;
  let b = null;
  if (file.size < 200 * 1024 * 1024) { try { b = readBackup(await file.text()); } catch (e) { b = null; } }
  if (!b) { toast('표시 백업 파일이 아닙니다 · ‘모든 표시를 파일로 받기’로 받은 파일을 고르세요', 5000); return; }
  if (!b.marks.size) { toast('이 백업 파일에는 표시가 없습니다', 4000); return; }
  toast('되살리는 중…', 30000);
  const byId = new Map(S.index.files.map((f) => [f.id, f]));
  const byNameSize = new Map();   // (a name and size two papers share finds neither)
  for (const f of S.index.files) { const k = f.name + '\u0000' + f.size; byNameSize.set(k, byNameSize.has(k) ? null : f); }
  const target = (id) => { if (byId.has(id)) return byId.get(id); const was = b.files.get(id); return was ? byNameSize.get(was.name + '\u0000' + was.size) || null : null; };
  const missing = [], undo = [];   // (per paper: each mark it put, as put, and what was there before: null for none)
  let papers = 0, added = 0, found = 0;
  for (const [id, list] of b.marks) {
    const f = target(id);
    if (!f) { missing.push(id); continue; }
    found++;
    const cur = await loadMarks(f.id);
    const have = new Map(cur.map((m) => [m.id, m])), now = Date.now(), back = [];
    for (const m of list) {
      const o = have.get(m.id);
      if (!o) back.push(m);
      else if (o.del) back.push({ ...m, t: Math.max(now, o.t + 1) });   // deleted since: back as a newer change
      else if (m.t > o.t) back.push(m);
    }
    if (!back.length) continue;
    const next = mergeMarks(cur, back);
    await saveMarks(f.id, next);
    if (S.reader && S.readerId === f.id) S.reader.setRemoteMarks(next);
    undo.push({ id: f.id, was: back.map((m) => [m, have.get(m.id) || null]) });
    papers++; added += back.length;
  }
  let inAttic = 0;
  if (missing.length) {
    const kept = (await atticLoad(true).catch(() => null)) || attic || [];
    const ids = new Set(kept.map((x) => x.id)), ns = new Set(kept.map((x) => x.name + '\u0000' + x.size));
    inAttic = missing.filter((id) => ids.has(id) || (b.files.has(id) && ns.has(b.files.get(id).name + '\u0000' + b.files.get(id).size))).length;
  }
  hideToast();
  const done = added ? `논문 ${papers}편의 표시 ${added}개를 되살렸습니다` : found ? '되살릴 표시가 없습니다 · 지금 표시에 모두 들어 있습니다' : '되살린 표시가 없습니다';
  const back = added ? { label: '되돌리기', fn: () => importUndo(undo) } : undefined;
  if (!missing.length) { toast(done, 9000, back); return; }
  const box = sheet(`<h2>백업 파일에서 되살리기</h2><p class="sheet-p">${esc(done)}.</p>
    <p class="sheet-p small">책장에 없는 논문 ${missing.length}편의 표시는 건너뛰었습니다.${inAttic ? ` 그중 ${inAttic}편은 휴지통 아래 보관고에 있습니다. 보관고에서 먼저 되살리세요.` : ''}</p>
    <div class="row-btns">${back ? '<button class="btn ghost undo-import">되돌리기</button>' : ''}${inAttic ? '<button class="btn ghost go-attic">보관고 보기</button>' : ''}<button class="btn primary ok">확인</button></div>`);
  $('.ok', box).onclick = () => closeSheet();
  const ui = $('.undo-import', box); if (ui) ui.onclick = () => { closeSheet(); importUndo(undo); };
  const ga = $('.go-attic', box); if (ga) ga.onclick = () => { closeSheet(); $('.trash-btn').click(); };
}

// the import taken back: each mark it put, if still as it put it, goes back to what was there (none: deleted), as a newer change
let importUndone = null;
async function importUndo(undo) {
  if (importUndone === undo) return;
  importUndone = undo;
  let n = 0;
  for (const u of undo) {
    const cur = await loadMarks(u.id), have = new Map(cur.map((m) => [m.id, m])), now = Date.now(), back = [];
    for (const [put, was] of u.was) {
      const c = have.get(put.id);
      if (!c || c.del || c.t !== put.t) continue;   // changed since (here or on another device): left as it is
      const t = Math.max(now, c.t + 1);
      back.push(was && !was.del ? { ...was, t } : { id: put.id, del: true, t });
    }
    if (!back.length) continue;
    const next = mergeMarks(cur, back);
    await saveMarks(u.id, next);
    if (S.reader && S.readerId === u.id) S.reader.setRemoteMarks(next);
    n += back.length;
  }
  toast(n ? `표시 ${n}개를 되돌렸습니다` : '되돌릴 표시가 없습니다 · 그새 바뀌었습니다', 4000);
}

/* ---------- reading positions ---------- */
let stateT = null, stateUpload = null, stateRevision = 0;
const stateDirty = new Set();
function restorePositions() {
  stateDirty.clear();
  if (Array.isArray(S.state.pending)) {
    for (const id of S.state.pending) if (S.state.files[id]?.at) stateDirty.add(id);
  }
}
function keepPositions() {
  // One IndexedDB record keeps the positions and their unsent IDs together.
  S.state.pending = [...stateDirty];
  return store.put('kv', 'state', S.state).catch(() => {
    toast('이 기기에 읽던 위치를 저장하지 못했습니다', 5000);
  });
}
function savePosition(id, pos, pages, now) {
  if (!id || !pos || !Number.isInteger(pos.page) || pos.page < 0) return;
  S.state.files[id] = { page: pos.page, y: pos.y, at: Date.now(), done: pages ? pos.page >= pages - 1 : false };
  if (Number.isInteger(pos.o)) S.state.files[id].o = pos.o;
  stateDirty.add(id); stateRevision++;
  keepPositions();
  clearTimeout(stateT); stateT = setTimeout(pushState, now ? 0 : 1500);
}
function pushState() {
  if (stateUpload) return stateUpload;
  const ids = [...stateDirty]; if (!ids.length || !navigator.onLine) return;
  const files = {}; for (const id of ids) files[id] = S.state.files[id];
  const revision = stateRevision;
  stateUpload = Promise.resolve().then(() => api.putState(files)).then(st => {
    // A response acknowledges only the exact snapshot sent, even when two
    // page changes happened inside one clock tick.
    for (const id of ids) {
      if (S.state.files[id] === files[id] && st?.files?.[id]?.at >= files[id].at) stateDirty.delete(id);
    }
    mergeState(st);
    return keepPositions();
  }).catch(() => { /* Still pending on this device. Retry on reconnect or next open. */ })
    .finally(() => {
      stateUpload = null;
      if (revision !== stateRevision && stateDirty.size) {
        clearTimeout(stateT); stateT = setTimeout(pushState, 120);
      }
    });
  return stateUpload;
}
function saveBeforeSleep() {
  const rd = S.reader;
  if (!rd || rd.dead || !rd.N) return;
  const pos = rd.place(), old = S.state.files[S.readerId];
  if (old && old.page === pos.page && old.y === pos.y && old.o === pos.o) return;
  savePosition(S.readerId, pos, rd.N, true);
}
window.addEventListener('pagehide', saveBeforeSleep);
document.addEventListener('visibilitychange', () => { if (document.hidden) saveBeforeSleep(); });

/* ---------- fetch new files ahead (so they open at once, also offline) ---------- */
let prefetching = false;
async function prefetch() {
  if (prefetching || !navigator.onLine || document.hidden) return;
  prefetching = true;
  try { await prefetchRun(); } finally { prefetching = false; }
}
async function prefetchRun() {
  await bundleTexts();   // (a new device: every paper's texts in a few answers)
  for (const f of liveFiles().filter((x) => x.text)) {   // page texts are small: always kept, for search
    if (!navigator.onLine || document.hidden) return;
    const have = await store.get('texts', f.id).catch(() => null);
    if (have && (!f.ocr || have.ocr === f.ocr)) continue;
    await fgWait();
    try { await textOf(f); } catch (e) { break; }
  }
  const mode = keepMode();
  if (mode === 'opened') return;
  const since = Date.now() - 30 * 86400e3;
  const todo = liveFiles().filter((f) => (mode === 'all' || f.added > since || ((S.state.files[f.id] || {}).at || 0) > since) && !S.cached.has(f.id)).sort((a, b) => b.added - a.added);
  const est = await store.estimate().catch(() => null);
  let budget = mode === 'all' ? (est && est.quota ? est.quota * 0.8 - (est.usage || 0) : 8 * 1024 ** 3) : 600 * 1024 * 1024;
  for (const f of todo) {
    if (!navigator.onLine || document.hidden) break;
    if (S.readerId && !S.cached.has(S.readerId)) { await new Promise((r) => setTimeout(r, 1500)); continue; }   // the open paper first
    await fgWait();
    if (f.size > budget) continue;
    // (kept here now: the usage line, and that one row's mark — a redraw of the frame's own, which writes that row only)
    try { await getBytes(f); budget -= f.size; renderUsage(); renderBg(); } catch (e) { break; }
    if (f.ocr) await ocrData(f);
  }
}
// an iPad keeps every paper (readable without internet), a phone the last 30 days, a computer only what was opened
function keepMode() {
  if (S.prefs.keep) return S.prefs.keep;
  const iPad = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;   // iPadOS reports itself as a Mac
  const touch = iPad || matchMedia('(pointer: coarse)').matches;
  return !touch ? 'opened' : Math.min(screen.width, screen.height) < 600 ? 'recent' : 'all';
}

/* ================= settings ================= */
/* ---------- 점검 결과: the server's daily check of the outside sources (/api/diag/last) ---------- */
// Each day the server (its hourly cron, and a check from Korea when a device there signs in) asks every outside source once;
// a source counts as working that day when any check found it working, and as failing when it did not work two days in a
// row. 설정 shows the last 14 days; a screen whose source failed two days in a row says so in one quiet line under its box.
const SRC_NAMES = { data: '헌재 판례정보', ccourt: '헌재 소식', acrc: '행정심판 재결례', law: '국가법령정보센터 직접 연결', moleg: '법제처 해석례·규칙',
  assembly: '국회 의안정보', nars: '국회입법조사처', kci: 'KCI 논문 수집', kcisearch: 'KCI 논문 검색 전용 API', nanet: '국회도서관', nl: '국립중앙도서관',
  scienceontoken: 'ScienceON 접속', scienceon: 'ScienceON', ...(WRITE_ON ? { anthropic: '다듬기 (Claude)' } : {}) };
const SCREEN_SRCS = { cases: ['data', 'ccourt', 'acrc', 'law', 'moleg'], law: ['law', 'moleg', 'assembly', 'nars'], papers: ['kci', 'kcisearch', 'nanet', 'scienceontoken', 'scienceon', 'nars'] };
const kstDay = (ms) => new Date(ms + 9 * 3600e3).toISOString().slice(0, 10);
const dayDot = (day, year) => { const [y, m, d] = day.split('-'); return `${year ? y + '. ' : ''}${+m}. ${+d}.`; };
const DIAG_FRESH = 3 * 3600e3;
let diagMem = null, diagAsk = null, diagMiss = 0;   // { got, d } (d: null when the server has no record yet); the last failed ask
async function diagLast(force) {
  if (!diagMem) { const k = await store.get('kv', 'diagLast').catch(() => null); if (k && k.got) diagMem = k; }
  if (!force && diagMem && Date.now() - diagMem.got < DIAG_FRESH) return diagMem.d;
  const fail = (code) => Object.assign(new Error(code), { code });
  if (!force && Date.now() - diagMiss < 10 * 60e3) { if (diagMem) return diagMem.d; throw fail('server'); }   // (asked again in a while)
  if (!api.base() || !api.hasToken()) throw fail('auth');
  if (navigator.onLine === false) throw fail('offline');
  diagAsk = diagAsk || (async () => {
    let r;
    try { r = await fetch(api.base() + '/api/diag/last', { headers: api.authHeader(), cache: 'no-store' }); } catch (e) { throw fail(navigator.onLine === false ? 'offline' : 'server'); }
    const d = await r.json().catch(() => null);
    if (r.status === 404) return null;   // (no check made yet)
    if (!r.ok || !d) throw fail((d && d.error) || 'http_' + r.status);
    // kept: what the screens need (the answers' own text is left on the server)
    return { at: d.at, from: d.from, country: d.country, days: Array.isArray(d.days) ? d.days : [], failing: Array.isArray(d.failing) ? d.failing : [], acrc: d.acrc || null };
  })().then((d) => { diagMem = { got: Date.now(), d }; store.put('kv', 'diagLast', diagMem).catch(() => {}); return d; }, (e) => { diagMiss = Date.now(); throw e; }).finally(() => { diagAsk = null; });
  return diagAsk;
}
// the sources of this screen that failed two days in a row (an old record — the last check more than a day ago — says nothing)
// a source the screen only falls back on (or adds to) is not news while the one it stands beside works: 국가법령정보센터's own
// service backs up 법제처's, KCI's search and ScienceON add to the KCI index and 국회도서관 (설정 '점검 결과' still lists them all)
const SRC_BESIDE = { law: 'moleg', kcisearch: 'kci', scienceontoken: 'nanet', scienceon: 'nanet' };
const downKeys = (d, screen) => (!d || !d.days || !d.days.length || !d.failing || !d.failing.length || d.days[d.days.length - 1].day < kstDay(Date.now() - 864e5)
  ? [] : (SCREEN_SRCS[screen] || []).filter((k) => d.failing.includes(k) && !(SRC_BESIDE[k] && !d.failing.includes(SRC_BESIDE[k]))));
function downFor(d, screen) { return [...new Set(downKeys(d, screen).map((k) => SRC_NAMES[k].replace(/ 접속$/, '')))]; }
// how many days in a row, to the last day checked, a source did not work (a day with no check ends the count)
function downRun(days, k) {
  let n = 0;
  for (let i = days.length - 1; i >= 0 && days[i].ok && days[i].ok[k] === false; i--) {
    if (i < days.length - 1 && Date.parse(days[i + 1].day) - Date.parse(days[i].day) !== 864e5) break;
    n++;
  }
  return n;
}
// the screen's note: '국회입법조사처에 이틀째 닿지 않습니다 …' (사흘째, 5일째; several sources down for different spans: 며칠째)
function downText(d, screen) {
  const names = downFor(d, screen); if (!names.length) return '';
  const runs = new Set(downKeys(d, screen).map((k) => downRun(d.days, k)));
  const n = runs.size === 1 ? [...runs][0] : 0;
  const span = n === 2 ? '이틀째' : n === 3 ? '사흘째' : n === 4 ? '나흘째' : n > 4 ? (n >= 14 ? `${n}일 넘게` : `${n}일째`) : '며칠째';
  return `${names.join(' · ')}에 ${span} 닿지 않습니다 · 그 결과는 빠질 수 있습니다`;
}
function downNote(cIn, screen) {
  const top = cIn.classList.contains('law-top') ? cIn : cIn.querySelector(':scope > .law-top:not(.is-stale)'); if (!top) return;
  const paint = (d) => {
    if (!top.isConnected) return;
    const t = downText(d, screen);
    let p = top.querySelector(':scope > .dn-note');
    if (!t) { if (p) p.remove(); return; }
    if (!p) { p = el('p', 'dn-note'); top.appendChild(p); }
    p.textContent = t;
  };
  if (diagMem) paint(diagMem.d);
  diagLast().then(paint, () => {});
}
const whyText = (w) => (w === 'KCI_KEY_SHARED' ? 'KCI 전용 인증키 필요' : /^HTTP_\d{3}$/.test(w) ? w.replace('_',' ') : !w ? '' : /^HTTP \d+$/.test(w) ? w : w === 'refused' ? '요청을 받지 않음' : /timeout|abort/i.test(w) ? '응답 없음' : '연결 안 됨');
function diagHtml(d, keptAt) {
  if (!d) return '<p class="kv-note">아직 점검한 기록이 없습니다 · 서버가 하루 한 번 점검합니다</p>';
  const now = Date.now(), cols = [];
  for (let i = 13; i >= 0; i--) cols.push(kstDay(now - i * 864e5));
  const byDay = new Map((d.days || []).map((x) => [x.day, x]));
  const seen = new Set();
  for (const x of d.days || []) for (const k of Object.keys(x.ok || {})) seen.add(k);
  const srcs = [...Object.keys(SRC_NAMES).filter((k) => seen.has(k)), ...[...seen].filter((k) => !SRC_NAMES[k] && (WRITE_ON || k !== 'anthropic')).sort()];
  const name = (k) => SRC_NAMES[k] || k;
  const t = new Date((d.at || 0) + 9 * 3600e3);
  const when = d.at ? `${t.getUTCMonth() + 1}. ${t.getUTCDate()}. ${String(t.getUTCHours()).padStart(2, '0')}:${String(t.getUTCMinutes()).padStart(2, '0')}` : '';
  const where = d.from === 'cron' ? '자동 점검' : d.country === 'KR' ? '한국에서' : '';
  const failing = d.failing || [];
  // (the record's last day before yesterday: the server has not checked since — what it found then is said as of then)
  const lastDay = (d.days || []).length ? d.days[d.days.length - 1].day : '', stale = lastDay && lastDay < kstDay(now - 864e5);
  // each source not working on the latest day it was checked: since when, and what it answered
  const now0 = [];
  for (const k of srcs) {
    const recs = (d.days || []).filter((x) => x.ok && k in x.ok);
    const last = recs[recs.length - 1];
    if (!last || last.ok[k] !== false) continue;
    let from = last.day;
    for (let i = recs.length - 2; i >= 0 && recs[i].ok[k] === false; i--) from = recs[i].day;
    now0.push(`<li><b>${esc(name(k))}</b> ${from === last.day ? dayDot(from) : `${dayDot(from)}부터`} 안 됨${last.why && last.why[k] ? ` · ${esc(whyText(last.why[k]))}` : ''}</li>`);
  }
  const cell = (day, k) => {
    const x = byDay.get(day), v = x && x.ok ? x.ok[k] : undefined;
    if (v === true) return `<td class="dg-ok" title="${dayDot(day)} 됨"><span class="vh">됨</span></td>`;
    if (v === false) return `<td class="dg-x" title="${dayDot(day)} 안 됨${x.why && x.why[k] ? ' · ' + esc(whyText(x.why[k])) : ''}"><span aria-hidden="true">✕</span><span class="vh">안 됨</span></td>`;
    return `<td class="dg-n" title="${dayDot(day)} ${x ? '점검하지 않음' : '점검 없음'}"><span class="vh">점검 없음</span></td>`;
  };
  const head = cols.map((day) => `<th scope="col" title="${dayDot(day, true)}"${day === cols[cols.length - 1] ? ' class="dg-today"' : ''}>${+day.slice(8)}</th>`).join('');
  const rows = srcs.map((k) => `<tr${failing.includes(k) ? ' class="dg-bad"' : ''}><th scope="row" title="${esc(name(k))}">${esc(name(k))}</th>${cols.map((day) => cell(day, k)).join('')}</tr>`).join('');
  const lastLine = `<p class="kv"><span>마지막 점검</span><b>${esc([when, where].filter(Boolean).join(' · ') || '—')}</b></p>`;
  if (!srcs.length) return lastLine + '<p class="kv-note">날짜별 점검 기록은 아직 없습니다 · 서버가 하루 한 번 점검합니다</p>';
  return lastLine
    + (failing.length ? `<p class="dg-sum dg-warn">${stale ? dayDot(lastDay) + ' 점검에서 ' : ''}이틀 연속 안 된 곳 · ${failing.map((k) => esc(name(k))).join(', ')}</p>` : '<p class="dg-sum">이틀 연속 안 된 곳은 없습니다</p>')
    + (stale ? `<p class="kv-note">${dayDot(lastDay)} 뒤로는 점검한 기록이 없습니다</p>` : '')
    + (now0.length ? `<ul class="dg-why">${now0.join('')}</ul>` : '')
    + (srcs.length ? `<div class="dg-wrap"><table class="dg-t"><caption class="vh">최근 14일 점검 결과</caption><thead><tr><th scope="col" class="dg-c0">${+cols[0].slice(5, 7) === +cols[13].slice(5, 7) ? +cols[0].slice(5, 7) : +cols[0].slice(5, 7) + '–' + +cols[13].slice(5, 7)}월</th>${head}</tr></thead><tbody>${rows}</tbody></table></div>
      <p class="dg-key" aria-hidden="true"><i class="dg-ok"></i>됨 <i class="dg-x">✕</i>안 됨 <i class="dg-n"></i>점검 없음</p>` : '')
    + (d.acrc && d.acrc.want ? `<p class="kv-note">행정심판 재결례 ${d.acrc.want}개월 가운데 ${Math.min(d.acrc.months || 0, d.acrc.want)}개월을 모았습니다</p>` : '')
    + (keptAt ? `<p class="kv-note">지금은 새 결과를 받지 못해 ${esc(keptAt)}에 받은 결과를 보여 드립니다</p>` : '');
}
async function checkResearchSource(kind, button, note) {
  button.disabled = true;
  const kci = kind === 'kci';
  note.textContent = kci ? '‘관습헌법’ 논문을 조회하고 있습니다. 최대 1분이 걸릴 수 있습니다.' : '‘공직선거법’을 조회하고 있습니다…';
  try {
    if (kci) {
      const xml = await api.kciSearch({ title: '관습헌법', page: '1', displayCount: '10' }, { mark: false });
      const r = pfind.kciParse(xml);
      if (!r.rows.some(x => x.id && x.t.includes('관습헌법'))) throw new Error('missing');
      const src = xml.includes('source="data.go.kr/B552540"') ? '공공데이터포털' : 'KCI 전용 API';
      note.textContent = src + ' · 총 ' + r.total + '건 중 ' + r.rows.length + '건 확인';
    } else {
      const d = await api.lawSearch({ target: 'law', query: '공직선거법', display: '20' });
      const found = currentLawRows(d).find(x => x.법령명한글 === '공직선거법');
      if (!found) throw new Error('missing');
      const a = document.createElement('a');
      a.href = laws.lawGoKr.law(found.법령명한글); a.target = '_blank'; a.rel = 'noopener noreferrer';
      a.textContent = '공직선거법 원문 열기';
      note.textContent = (d.source === 'data.go.kr/1170000' ? '공공데이터포털' : '국가법령정보센터 직접 연결') + ' · 법령 목록 확인 · ';
      note.append(a);
    }
  } catch (e) {
    note.textContent = e.code === 'offline' ? '인터넷 연결을 확인하세요.' : e.code === 'auth' ? '연구실에 다시 로그인하세요.' :
      kci ? 'KCI에서 제목 검색 결과를 받지 못했습니다. 잠시 후 다시 시도하세요.' : '공직선거법 목록을 확인하지 못했습니다.';
  } finally { button.disabled = false; }
}
async function checkScienceOn(button, note) {
  button.disabled = true;
  note.textContent = '‘헌법’으로 논문을 검색하고 있습니다…';
  try {
    const data = await api.scienceon('search', { q: '헌법', field: 'BI', page: '1', rows: '1' }, { check: true });
    note.textContent = (data.via === 'pc' ? '이 PC에서 검색 성공 · ' : '검색 성공 · ') + String(data.rows.find(r => r.Title).Title).slice(0, 90);
  } catch (e) {
    const code = e.srcCode;
    if (e.via === 'pc') {
      const stage = e.stage === 'token' ? '토큰 발급' : '논문 검색';
      note.textContent = '이 PC에서 ' + stage + ' 실패 (' + code + '). ' +
        (['RECONNECT','E4103','E4106'].includes(code) ? '확장 프로그램에서 연결 정보를 지운 뒤 다시 연결하세요.' : 'ScienceON 연결 설정을 확인하세요.');
      return;
    }
    const reason = {
      CONFIG: '서버에 저장된 인증 정보 형식을 확인하세요.',
      NETWORK: '서버에서 ScienceON에 연결하지 못했습니다.',
      FORMAT: 'ScienceON 응답을 읽지 못했습니다.',
      E4006: '인증 요청을 확인할 수 없습니다. 신청 정보와 허용 IP를 확인하세요.',
      E4103: '접속 토큰이 유효하지 않습니다.',
      E4104: 'API 이용 승인 상태를 확인하세요.',
      E4105: 'Client ID를 확인하세요.',
      E4106: '갱신 토큰이 유효하지 않습니다.',
      E4107: '신청한 MAC 주소를 확인하세요.',
      HTTP_429: '호출 한도에 도달했습니다. 잠시 후 다시 시도하세요.'
    }[code];
    if (code === 'HTTP_520') {
      note.textContent = '연구실 서버에서 ScienceON ' + (e.stage === 'search' ? '논문 검색' : '토큰 발급') + ' 실패 (HTTP 520). 등록한 PC의 크롬에서 ScienceON 연결을 켠 뒤 새로고침하세요.';
      return;
    }
    note.textContent = reason ? reason + ' (' + code + ')' :
      e.code === 'no_key' ? '서버에 ScienceON 인증 정보가 없습니다.' :
      e.code === 'no_sample' ? '응답은 받았지만 논문을 확인하지 못했습니다.' :
      e.code === 'scienceon_token' ? 'ScienceON 토큰을 받지 못했습니다.' :
      e.code === 'offline' ? '인터넷 연결을 확인하세요.' : 'ScienceON 검색에 실패했습니다. 잠시 후 다시 시도하세요.';
  } finally { button.disabled = false; }
}
async function diagSection(body) {
  try { const d = await diagLast(true); if (body.isConnected) body.innerHTML = diagHtml(d); }
  catch (e) {
    if (!body.isConnected) return;
    if (diagMem) { const t = new Date(diagMem.got + 9 * 3600e3); body.innerHTML = diagHtml(diagMem.d, `${t.getUTCMonth() + 1}. ${t.getUTCDate()}. ${String(t.getUTCHours()).padStart(2, '0')}:${String(t.getUTCMinutes()).padStart(2, '0')}`); return; }
    body.innerHTML = `<p class="kv-note">${e && e.code === 'offline' ? unreached('볼 수 있습니다', '열어 보세요') : e && e.code === 'server' ? '책장 서버에 닿지 않습니다 · 잠시 뒤 다시 열어 보세요' : '지금은 점검 결과를 불러오지 못했습니다'}</p>`;
  }
}

/* ---------- 앱으로 설치: where the browser offers it (Chrome, Edge, Android), its own install box; elsewhere (Safari on an
   iPad, iPhone or Mac, Firefox) the few taps that do it, for that very device ---------- */
let installEvt = null;
const isApp = () => { try { return matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: window-controls-overlay)').matches || navigator.standalone === true; } catch (e) { return false; } };
const INSTALL_ICO = '<svg viewBox="0 0 24 24"><rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M12 7.5v7M9 11.8l3 3 3-3M10.5 18.5h3"/></svg>';
const paintInstall = () => document.querySelectorAll('.install-btn').forEach((b) => { b.hidden = isApp(); });
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; paintInstall(); });
addEventListener('appinstalled', () => { installEvt = null; paintInstall(); if (document.querySelector('.app')) toast('설치했습니다 · 이제 홈 화면이나 앱 목록에서 여세요', 6000); });
async function installApp() {
  if (isApp()) { toast('이미 앱으로 열려 있습니다'); return; }
  if (installEvt) {
    const e = installEvt;
    try { await e.prompt(); const r = await e.userChoice; if (r && r.outcome === 'accepted') { installEvt = null; return; } } catch (err) { /* the box could not open: the steps below */ }
    if (!installEvt) return;
  }
  const ua = navigator.userAgent;
  const ios = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const pad = ios && !/iPhone|iPod/.test(ua);
  const android = /Android/.test(ua);
  const safari = /Safari/.test(ua) && !/Chrome|Chromium|CriOS|FxiOS|EdgiOS|Edg\/|OPR|SamsungBrowser/.test(ua);
  const firefox = /Firefox|FxiOS/.test(ua);
  const SHARE = '<svg class="inl" viewBox="0 0 24 24" aria-label="공유"><path d="M12 15V4M8 7.5L12 4l4 3.5"/><path d="M8 11H6.5A1.5 1.5 0 0 0 5 12.5v6A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5v-6a1.5 1.5 0 0 0-1.5-1.5H16"/></svg>';
  let steps;
  if (ios) steps = [`Safari에서 ${pad ? '주소창 오른쪽' : '아래쪽 주소창 옆'}의 <b>공유</b> ${SHARE} 버튼을 누릅니다. <small>(안 보이면 주소창의 <b>⋯</b>를 먼저 누릅니다)</small>`,
    '목록을 올려 <b>홈 화면에 추가</b>를 누릅니다.', '<b>웹 앱으로 열기</b>가 켜져 있는지 보고 <b>추가</b>를 누릅니다.', `홈 화면의 ${esc(APP_NAME)} 아이콘으로 엽니다. 처음 한 번 비밀번호를 넣습니다.`];
  else if (android) steps = ['오른쪽 위 <b>⋮</b> 메뉴를 누릅니다.', '<b>앱 설치</b> 또는 <b>홈 화면에 추가</b>를 누릅니다.', `홈 화면의 ${esc(APP_NAME)} 아이콘으로 엽니다.`];
  else if (safari) steps = ['위쪽 메뉴 막대의 <b>파일</b> 메뉴(또는 공유 버튼)에서 <b>Dock에 추가…</b>를 누릅니다.', '<b>추가</b>를 누르면 Dock과 응용 프로그램 폴더에 생깁니다.'];
  else if (firefox) steps = ['Firefox는 컴퓨터에서 앱 설치를 지원하지 않습니다.', '<b>Chrome</b>이나 <b>Edge</b>, Mac이라면 <b>Safari</b>로 이 주소를 열고 다시 <b>앱으로 설치</b>를 누르세요.'];
  else steps = ['주소창 오른쪽 끝의 <b>설치</b> 아이콘을 누릅니다. <small>(없으면 <b>⋮</b> 메뉴 → <b>전송, 저장, 공유</b> → <b>페이지를 앱으로 설치</b>)</small>', '<b>설치</b>를 누르면 바탕화면·작업 표시줄에서 앱처럼 열 수 있습니다.'];
  const box = sheet(`<h2>앱으로 설치</h2><p class="sheet-p">${ios ? (pad ? '아이패드' : '아이폰') : android ? '이 휴대폰' : '이 컴퓨터'}에 ${esc(APP_NAME)}를 앱처럼 둡니다. 따로 내려받는 파일은 없고, 새 버전은 저절로 들어옵니다.</p>
    <ol class="steps">${steps.map((t) => `<li>${t}</li>`).join('')}</ol>
    ${ios && !safari ? '<p class="sheet-p small">지금 브라우저에 <b>홈 화면에 추가</b>가 없으면 Safari로 이 주소를 열어 주세요.</p>' : ''}
    <div class="row-btns"><button class="btn ghost inst-copy">주소 복사</button><button class="btn primary inst-ok">확인</button></div>`);
  $('.inst-ok', box).onclick = () => closeSheet();
  $('.inst-copy', box).onclick = async () => { try { await navigator.clipboard.writeText(new URL('./', location.href).href); toast('주소를 복사했습니다'); } catch (e) { toast(new URL('./', location.href).href, 6000); } };
}

// 설정 › 오류 기록: the newest first; 복사 gives them all as plain text (to paste in a note or a message)
const errWhen = (t) => { const d = new Date(t + 9 * 3600e3); return `${d.getUTCFullYear()}. ${d.getUTCMonth() + 1}. ${d.getUTCDate()}. ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`; };
const errLine = (x) => [errWhen(x.t), x.k + (x.n > 1 ? ` ×${x.n}` : ''), x.at, x.v].filter(Boolean).join(' · ');
function errHtml() {
  const l = errList().reverse();
  if (!l.length) return '<p class="kv-note">최근 오류 없음</p>';
  return `<ol class="err-list">${l.map((x) => `<li><small>${esc(errLine(x))}</small><span>${esc(x.m)}</span></li>`).join('')}</ol><button class="btn ghost err-copy" type="button">복사</button>`;
}
const errText = () => errList().reverse().map((x) => errLine(x) + '\n' + x.m).join('\n\n');
async function settings() {
  const used = S.index.files.reduce((s, f) => s + (f.size || 0), 0);
  const local = await store.filesSize().catch(() => 0);
  const est = await store.estimate();
  const box = sheet(`<h2>설정</h2>
    <section><h3>저장 공간</h3><p class="kv"><span>책장 서버</span><b>${size(used)} / 9GB</b></p><p class="kv-note">무료 한도(10GB) 안에서만 쓰도록 9GB까지만 올립니다. 휴지통에 있는 것도 비우기 전까지는 자리를 차지합니다.</p><p class="kv"><span>이 기기에 받아 둔 파일</span><b>${size(local)}</b></p>
      ${est && est.quota ? `<p class="kv"><span>이 기기에서 쓸 수 있는 공간</span><b>약 ${size(est.quota)}</b></p>` : ''}
      <div class="keep" role="radiogroup" aria-label="이 기기에 받아 두기"><p class="keep-h">이 기기에 받아 두기 <small>인터넷 없이도 읽을 수 있습니다</small></p>
        ${[['all', '모든 논문'], ['recent', '최근 30일'], ['opened', '열어 본 것만']].map(([k, t]) => `<label class="opt"><input type="radio" name="keep" value="${k}" ${keepMode() === k ? 'checked' : ''}><span>${t}</span></label>`).join('')}
        <p class="keep-n">${S.cached.size} / ${liveFiles().length}편 받아 둠</p></div>
      <button class="btn ghost clear-local">이 기기에 받아 둔 파일 비우기</button></section>
    ${isApp() ? '' : `<section class="inst"><h3>앱으로 설치</h3><p class="sheet-p small">홈 화면(컴퓨터는 Dock·작업 표시줄)에 ${esc(APP_NAME)} 아이콘이 생기고, 주소창 없이 앱처럼 열립니다. 인터넷 없이도 받아 둔 논문을 읽을 수 있습니다.</p><button class="btn primary install-go">앱으로 설치</button></section>`}
    <section class="lk"><h3>비밀번호 잠금 <small>이 기기</small></h3><p class="sheet-p small">앱을 열 때, 그리고 다른 앱이나 화면에 갔다가 이만큼 지나 돌아올 때 비밀번호를 묻습니다.</p>
      <div class="keep" role="radiogroup" aria-label="돌아올 때 비밀번호 묻기">${LOCK_OPTS.map(([k, t]) => `<label class="opt"><input type="radio" name="lockafter" value="${k}" ${lockAfter() === k ? 'checked' : ''}><span>${k === '0' ? '바로 (다른 앱에 다녀올 때마다)' : k === 'off' ? '묻지 않음' : t + ' 넘게 떠나 있었을 때'}</span></label>`).join('')}</div></section>
    <section><h3>올리기</h3><label class="opt"><input type="checkbox" class="an" ${S.prefs.autoName === false ? '' : 'checked'}><span>이름을 ‘저자_제목’으로 정리 <small>(부제 생략, 확실할 때만)</small></span></label></section>
    <section class="mk-names"><h3>표지 이름 <small>모든 기기에서 같습니다</small></h3><p class="sheet-p small">논문 메뉴의 ★ △ ✕ 아래에 보이는 이름입니다. 책장에서 표지별로 걸러 볼 때도 씁니다.</p>
      ${MARKS.map(([g, glyph]) => `<label class="field mk-name"><span>${glyph}</span><input type="text" data-mk="${g}" value="${esc(markName(g))}" placeholder="${esc(MARK_DEF[g])}" maxlength="12" enterkeyhint="done"></label>`).join('')}</section>
    <section><h3>공유로 넣기 <small>아이패드·아이폰</small></h3><p class="sheet-p small">Safari나 파일 앱의 공유 버튼에서 바로 책장에 넣습니다. 키를 한 번 만들어 단축어에 넣어 두면 됩니다.</p><button class="btn share-key">공유 키 만들기</button></section>
    <section><h3>시작하기 <small>책장 첫 화면의 안내</small></h3><p class="sheet-p small">접어 둔 시작하기 목록을 책장 첫 화면에 다시 보입니다.</p><button class="btn ghost ln-start">시작하기 다시 보기</button></section><!-- LABNEXT-HOOK 6/7 -->
    <section><h3>백업</h3><p class="sheet-p small">표시와 폴더 정리는 날마다, 처음 바뀌기 전 상태가 서버에 60일 동안 남습니다. 표시를 잘못 지웠다면 그 논문의 ⋯ 메뉴에서 <b>예전 표시 되살리기</b>를 고르세요.</p><div class="bk-btns"><button class="btn export-marks">모든 표시를 파일로 받기</button><button class="btn ghost import-marks">백업 파일에서 되살리기</button></div><input type="file" class="import-in" accept=".html,.htm,text/html" hidden></section>
    <section class="dg"><h3>점검 결과 <small>바깥 자료에 닿는지 · 최근 14일</small></h3><div class="dg-body"><p class="kv-note">불러오는 중…</p></div><p class="kv-note">위 표는 연구실 서버의 직접 연결 기록입니다. 이 PC의 ScienceON 연결은 아래 버튼으로 별도 확인합니다. 아래에서 공공데이터포털을 포함한 실제 검색을 확인할 수 있습니다.</p><button class="btn ghost law-check" type="button">법령 목록 점검</button><p class="kv-note law-result" role="status"></p><button class="btn ghost kci-check" type="button">KCI 제목 검색 점검</button><p class="kv-note kci-result" role="status"></p><button class="btn ghost so-check" type="button">ScienceON 검색 점검</button><p class="kv-note so-result" role="status"></p></section>
    <section class="errs"><h3>오류 기록 <small>이 기기에만 · 최근 ${ERR_MAX}건</small></h3>${errHtml()}</section>
    <section><h3>로그인된 기기</h3><ul class="devs"><li class="none">불러오는 중…</li></ul></section>
    <section class="foot"><button class="btn danger ghost signout">이 기기에서 로그아웃</button><p class="ver">${esc(APP_NAME)} ${esc(VERSION)}</p></section>`);
  $('.share-key', box).onclick = () => shareKeySheet();
  $('.ln-start', box).onclick = () => { closeSheet(); labStartOn = true; labnext('startAgain'); };   // LABNEXT-HOOK 7/7 (시작하기 다시 보기)
  $('.lk', box).onchange = (e) => {
    if (e.target.name !== 'lockafter') return;
    const v = e.target.value, was = lockAfter();
    const keep = () => { S.prefs.lockAfter = v; store.put('kv', 'prefs', S.prefs); };
    if (v === 'off' && was !== 'off') {
      const back = box.querySelector(`[name="lockafter"][value="${was}"]`); if (back) back.checked = true;
      lockOffSheet((ok) => { if (ok) { keep(); toast('이 기기에서 잠금을 껐습니다'); } });
      return;
    }
    keep();
    if (was === 'off') api.lockOn().catch(() => {});
  };
  const ig = $('.install-go', box); if (ig) ig.onclick = () => installApp();
  diagSection($('.dg-body', box));
  for (const kind of ['law','kci']) {
    const b = $('.' + kind + '-check', box);
    b.onclick = () => checkResearchSource(kind, b, $('.' + kind + '-result', box));
  }
  const checkSo = $('.so-check', box);
  checkSo.onclick = () => checkScienceOn(checkSo, $('.so-result', box));
  $('.export-marks', box).onclick = () => { closeSheet(); exportAllMarks(); };
  $('.import-marks', box).onclick = () => $('.import-in', box).click();
  $('.import-in', box).onchange = (e) => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) { closeSheet(); importMarks(f); } };
  $('.an', box).onchange = (e) => { S.prefs.autoName = e.target.checked; store.put('kv', 'prefs', S.prefs); };
  // (each name kept as it is typed, a moment after the last letter; an empty box goes back to the plain name)
  let mkT = 0;
  $('.mk-names', box).addEventListener('input', (e) => {
    if (!e.target.dataset.mk || e.isComposing) return;
    clearTimeout(mkT);
    mkT = setTimeout(() => {
      const v = {}; for (const i of box.querySelectorAll('[data-mk]')) { const t = i.value.trim(); if (t && t !== MARK_DEF[i.dataset.mk]) v[i.dataset.mk] = t.slice(0, 12); }
      if (JSON.stringify(v) !== JSON.stringify(uiGet('markNames', {}) || {})) uiSet('markNames', v);
    }, 500);
  });
  $('.mk-names', box).addEventListener('compositionend', (e) => { if (e.target.dataset.mk) e.target.dispatchEvent(new Event('input', { bubbles: true })); });
  $('.keep', box).onchange = (e) => { if (e.target.name !== 'keep') return; S.prefs.keep = e.target.value; store.put('kv', 'prefs', S.prefs); prefetch(); };
  $('.clear-local', box).onclick = async () => {
    if (!(await confirmBox('받아 둔 파일 비우기', '이 기기에 받아 둔 사본만 지웁니다. 책장 서버의 파일과 표시는 그대로입니다.', '비우기'))) return;
    await store.clear('files'); S.cached = new Set(); render(); closeSheet(); toast('비웠습니다');
  };
  const ec = $('.err-copy', box); if (ec) ec.onclick = () => copyText(errText());
  $('.signout', box).onclick = signOutHere;
  try {
    const devs = await api.devices();
    $('.devs', box).innerHTML = devs.map((d) => `<li><span><b>${esc(d.name)}</b>${d.current ? ' <em>이 기기</em>' : ''}<small>${d.kind === 'inbox' ? (d.seen ? '마지막으로 넣은 때 ' + ago(d.seen) : '아직 쓰지 않음') : '마지막 사용 ' + ago(d.seen)}</small></span>${d.current ? '' : `<button class="btn small ghost" data-drop="${d.id}">로그아웃시키기</button>`}</li>`).join('');
    $('.devs', box).onclick = async (e) => {
      const b = e.target.closest('[data-drop]'); if (!b) return;
      if (!(await confirmBox('기기 로그아웃', '그 기기는 다시 비밀번호를 넣어야 책장을 열 수 있습니다.', '로그아웃시키기', true))) return;
      try { await api.dropDevice(b.dataset.drop); }
      catch (e) { toast(offline(e) ? unreached('로그아웃시킬 수 있습니다') : '그 기기를 로그아웃시키지 못했습니다. 다시 해 주세요.', 4200); return; }
      b.closest('li').remove(); toast('로그아웃시켰습니다');
    };
  } catch (e) { $('.devs', box).innerHTML = `<li class="none">${offline(e) ? unreached('볼 수 있습니다', '열어 보세요') : '지금은 기기 목록을 불러오지 못했습니다'}</li>`; }
}

/* ================= small UI parts ================= */
let toastT = null;
// a copy that went through is also said on the button that made it, for a moment: its colour (app.css .is-copied), and — a
// button of plain words only — '복사했습니다' in place of its name, then the name again
let lastPress = null, lastPressAt = 0;
document.addEventListener('click', (e) => { const b = e.target && e.target.closest && e.target.closest('button, a.btn'); if (b) { lastPress = b; lastPressAt = Date.now(); } }, { capture: true, passive: true });
function copiedMark() {
  const b = lastPress; lastPress = null;
  if (!b || !b.isConnected || Date.now() - lastPressAt > 4000 || b.classList.contains('is-copied')) return;
  // (the words are the button's own text, or its one <span> beside an icon; a button that does not say 복사 keeps its name)
  const lab = b.childElementCount ? b.querySelector(':scope > span:last-of-type') : b;
  const plain = !!lab && !lab.childElementCount && lab.textContent.trim().length <= 14 && /복사/.test(lab.textContent), was = plain ? lab.textContent : '', w = plain ? b.offsetWidth : 0;
  b.classList.add('is-copied');
  if (plain) { b.style.minWidth = w + 'px'; lab.textContent = '복사했습니다'; }
  setTimeout(() => { b.classList.remove('is-copied'); if (plain) { if (lab.textContent === '복사했습니다') lab.textContent = was; b.style.minWidth = ''; } }, 1600);
}
function toast(msg, ms = 2600, action) {
  if (!action && /^복사했습니다|를 복사했습니다$/.test(String(msg))) copiedMark();
  const t = $('.toast') || (() => { const x = el('div', 'toast'); document.body.appendChild(x); return x; })();
  t.textContent = '';
  const m = el('span', 'toast-m'); m.textContent = msg; t.appendChild(m);
  t.hidden = false; t.classList.add('in');
  t.classList.toggle('has-act', !!action);
  t.classList.toggle('over-tools', !!document.querySelector('.reader-host'));
  t.classList.toggle('over-up', narrow() && !document.querySelector('.reader-host') && !!document.querySelector('.uploads:not([hidden])'));   // (a phone: above the upload panel, not over its rows)
  t.setAttribute('role', 'status');
  if (action) { const b = el('button', 'toast-act'); b.type = 'button'; b.textContent = action.label; b.onclick = () => { hideToast(); action.fn(); }; t.appendChild(b); }
  clearTimeout(toastT); toastT = setTimeout(hideToast, ms);
}
function hideToast() { const t = $('.toast'); if (t) { t.classList.remove('in'); t.hidden = true; } }

// A sheet takes the focus (Tab stays in it), Escape closes it as ✕ does, and the focus goes back to what opened it. A sheet
// that replaces another gives the focus back to what opened the first.
// Over the library a sheet has its own place in the history, so the back button (or a swipe back) closes the sheet alone and
// the screen under it — its search, its answers, how far it was scrolled — stays; a sheet that replaces another shares it.
let sheetFrom = null, sheetBack = false, sheetQuiet = false, lastDepth = 0, sheetChain = false;
/* A decision's, a judgment's or a holding's sheet keeps what it is in its place in the history (and '&open=' in the address):
   going on from it to an article (or a paper that cites it) leaves it there, so Back opens it again where it was scrolled;
   so does Forward after it was closed. A link to it (#cases=2007헌마1001&open=2007헌마1001) opens it too. */
/* Going on from a decision's sheet to one it cites (its trail grows) takes a place of its own in the history: Back (the phone's
   swipe, the ‹ in its head) returns to the decision it came from, where it was scrolled; ✕ closes the whole chain at once. */
function sheetRec(rec, html) {
  const st0 = history.state;
  sheetChain = !S.readerId && !!(st0 && st0.nav && st0.sheet && st0.rec && document.querySelector('.sheet-wrap'))
    && (rec.trail || []).length > (st0.rec.trail || []).length;
  let box;
  try { box = sheet(html); } finally { sheetChain = false; }
  const st = history.state;
  if (!S.readerId && st && st.sheet && st.nav) {
    const h = navHash(st.nav), open = rec.no && /^#(?:cases|law)/.test(h) ? '&open=' + encodeURIComponent(rec.no) : '';
    history.replaceState({ ...st, rec: { ...rec, trail: (rec.trail || []).slice(-6) } }, '', location.pathname + location.search + (h === '#' ? '' : h) + open);
  }
  return box;
}
// leaving a sheet for a screen it links to: the sheet's place stays in the history (with how far it was scrolled)
function leaveSheet() {
  const st = history.state, box = document.querySelector('.sheet-wrap .sheet');
  if (!S.readerId && st && st.sheet && st.rec && box) history.replaceState({ ...st, rec: { ...st.rec, scroll: box.scrollTop } }, '');
  if (!(st && st.sheet && st.rec)) { closeSheet(); return; }
  closeSheet(true); sheetFrom = null;
}
function reopenSheet(rec) {
  const go = { paper: paperOrigins.get(rec.key), case: () => caseSheet(rec.no, rec.trail || [], rec.hint || {}), court: () => courtSheet(rec.no, rec.trail || []), holding: () => holdingSheet(rec.seq, rec.title, rec.q || '', rec.trail || []), rule: () => rec.row && ruleSheet(rec.t, rec.row) }[rec.kind];
  if (!go) return false;
  go();
  const box = document.querySelector('.sheet-wrap .sheet'), y = rec.scroll || 0;
  if (box && y > 0) {   // (its text comes a moment later: back to where it was once it is long enough, for up to 4 s)
    const t0 = Date.now();
    const tick = () => { if (!box.isConnected) return; if (box.scrollHeight - box.clientHeight >= y - 2 || Date.now() - t0 > 4000) { box.scrollTop = y; return; } setTimeout(tick, 80); };
    setTimeout(tick, 60);
  }
  return true;
}
function sheet(html) {
  const from = document.querySelector('.sheet-wrap') ? sheetFrom : document.activeElement;
  if (sheetChain) { const b0 = document.querySelector('.sheet-wrap .sheet'), s0 = history.state; if (b0 && s0 && s0.rec) history.replaceState({ ...s0, rec: { ...s0.rec, scroll: b0.scrollTop } }, ''); }
  closeSheet(true);
  sheetFrom = from;
  const st = history.state;
  if (!S.readerId && st && st.nav && (!st.sheet || sheetChain)) { if (!st.sheet) noteScroll(); history.pushState({ ...history.state, sheet: true, rec: null, typed: false, depth: (st.depth || 0) + 1, chain: st.sheet ? (st.chain || 0) + 1 : 0, key: Math.random().toString(36).slice(2) }, '', location.href); lastDepth = history.state.depth; paintBack(); }
  const w = el('div', 'sheet-wrap', `<div class="sheet" role="dialog" aria-modal="true" tabindex="-1"><button class="ib sheet-x" aria-label="닫기">${I.close}</button>${html}</div>`);
  document.body.appendChild(w);
  const box = $('.sheet', w), h = $('h2, h3', box);
  if (h) { h.id = h.id || 'sh-' + rid(6); box.setAttribute('aria-labelledby', h.id); }
  requestAnimationFrame(() => w.classList.add('in'));
  box.focus({ preventScroll: true });
  w.addEventListener('click', (e) => { if (e.target === w || e.target.closest('.sheet-x')) closeSheet(); });
  return box;
}
function closeSheet(keepFocus) {
  const had = document.querySelectorAll('.sheet-wrap');
  had.forEach((w) => { w.remove(); if (w._closed) w._closed(); });
  if (keepFocus || !had.length) return;
  // its place in the history goes too — unless the same moment opens another sheet, or goes on to another screen (nav: that
  // screen takes the place)
  if (sheetQuiet) return;   // (closed by the history itself: it is already where it should be)
  setTimeout(() => { if (!document.querySelector('.sheet-wrap') && !S.readerId && history.state && history.state.sheet) { sheetBack = true; history.go(-1 - (history.state.chain || 0)); } }, 0);
  const f = sheetFrom; sheetFrom = null;
  if (f && f.isConnected && f.focus) f.focus({ preventScroll: true });
}
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';
window.addEventListener('keydown', (e) => {
  if (lockShown || e.target?.closest?.('.ev-dialog')) return;   // the foreground dialog owns focus
  const ws = document.querySelectorAll('.sheet-wrap'); const w = ws[ws.length - 1];
  if (!w || document.querySelector('.menu-wrap')) return;   // (a menu over the sheet handles its own keys)
  const box = $('.sheet', w);
  if (e.key === 'Escape' && (e.isComposing || e.keyCode === 229)) return;   // (a word still being put together — 한글 입력 — takes its Esc itself; Tab is still kept in the sheet)
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); const x = $('.sheet-x', box); if (x) x.click(); else closeSheet(); return; }
  if (e.key !== 'Tab') return;
  const fs = [...box.querySelectorAll(FOCUSABLE)].filter((x) => x.offsetParent !== null || x === document.activeElement);
  if (!fs.length) { e.preventDefault(); box.focus(); return; }
  const first = fs[0], last = fs[fs.length - 1], at = document.activeElement;
  if (!box.contains(at)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
  else if (e.shiftKey && (at === first || at === box)) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && at === last) { e.preventDefault(); first.focus(); }
}, true);

// Esc also ends picking (as 선택 끝 does) when nothing is open over the list
window.addEventListener('keydown', (e) => {
  if (lockShown) return;
  if (e.key !== 'Escape' || e.isComposing || !S.select || S.readerId || e.defaultPrevented || document.querySelector('.sheet-wrap, .menu-wrap')) return;
  if (e.target && e.target.closest && e.target.closest('input, textarea, [contenteditable="true"]')) return;
  S.select = null; render();
});

function promptBox(title, label, value, ok, orig) {
  return new Promise((resolve) => {
    const box = sheet(`<h2>${esc(title)}</h2><label class="field"><span>${esc(label)}</span><input type="text" value="${esc(value)}" maxlength="200"></label>${orig ? `<p class="orig-name">처음 이름 · <span>${esc(orig)}</span> <button class="link restore" type="button">되돌리기</button></p>` : ''}<div class="row-btns"><button class="btn ghost cancel">취소</button><button class="btn primary ok">${esc(ok)}</button></div>`);
    const inp = $('input', box);
    if (orig) $('.restore', box).onclick = () => { inp.value = orig; inp.focus(); };
    setTimeout(() => { inp.focus(); inp.select(); }, 60);
    const done = (v) => { closeSheet(); resolve(v); };
    $('.ok', box).onclick = () => { const v = inp.value.trim(); if (v) done(v); else inp.focus(); };
    $('.cancel', box).onclick = () => done(null);
    // (Enter's own keypress must not reach the button the focus goes back to — 새 폴더 — and open this box again)
    inp.onkeydown = (e) => { if (e.isComposing || e.keyCode === 229) return; if (e.key === 'Enter') { e.preventDefault(); $('.ok', box).click(); } if (e.key === 'Escape') { e.preventDefault(); done(null); } };
    box.closest('.sheet-wrap').addEventListener('click', (e) => { if (e.target.classList.contains('sheet-wrap') || e.target.closest('.sheet-x')) resolve(null); });
  });
}
// 게재 정보 고치기: the paper's journal, 권호, date and society as the owner sets them — kept (paperLock) so that no reading or
// library record changes them later; all left empty: no line at all (a draft, a talk). 자동으로 다시 읽기 gives the line back
// to the automatic reading. A date as written anywhere — 2023. 2., 2023-02, 2023.02.15, 2023년 2월 — is kept as 2023-02.
const dateIn = (v) => {
  const m = /^\s*((?:19|20)\d{2})(?:\s*[.\-/년]\s*(\d{1,2})(?:\s*[.\-/월]\s*(\d{1,2}))?)?\s*[.월일]?\s*$/.exec(String(v || ''));
  if (!m) return null;
  const mo = m[2] ? +m[2] : 0, d = m[3] ? +m[3] : 0;
  if (m[2] && !(mo >= 1 && mo <= 12)) return null;
  if (m[3] && !(d >= 1 && d <= new Date(+m[1], mo, 0).getDate())) return null;
  return m[1] + (mo ? '-' + String(mo).padStart(2, '0') + (d ? '-' + String(d).padStart(2, '0') : '') : '');
};
function pubEditSheet(f, prefill) {   // (prefill: an offered line, from 정보 확인's 고치기)
  const i = prefill || infoOf(f) || {};
  const fld = (k, label, v, ph) => `<label class="field"><span>${esc(label)}</span><input type="text" name="${k}" value="${esc(v || '')}" maxlength="120" placeholder="${esc(ph)}"></label>`;
  const box = sheet(`<h2>학술지 정보 수정</h2><p class="sheet-p small">${esc(stem(f.name))}</p>`
    + fld('journal', '학술지', i.journal, '예: 공법연구') + fld('issue', '권호', i.issue, '예: 제51집 제3호')
    + fld('date', '발간일', i.date ? pubText(i.date) : '', '예: 2023. 2.') + fld('society', '학회·발행처', i.society, '예: 한국공법학회')
    + `<p class="sheet-p small">저장한 정보는 자동으로 바뀌지 않습니다. 모두 비우고 저장하면 게재 정보를 표시하지 않습니다(발표문·초고).</p>`
    + `<div class="row-btns">${locked(f) ? '<button class="btn ghost auto">자동으로 다시 읽기</button>' : ''}<button class="btn ghost cancel">취소</button><button class="btn primary ok">저장</button></div>`);
  const inp = (k) => $(`input[name="${k}"]`, box);
  setTimeout(() => inp('journal').focus(), 60);
  $('.cancel', box).onclick = () => closeSheet();
  // Keep changes in the dialog until the server accepts them, including a reset.
  async function saveLine(set, message) {
    const controls = box.querySelectorAll('input, .ok, .auto');
    controls.forEach((c) => { c.disabled = true; });
    box.setAttribute('aria-busy', 'true');
    try {
      const r = await doOps([{ op: 'updateFile', id: f.id, set }], message);
      if (!r || (r.results || []).some((x) => !x.ok)) return;
      if (set.paperLock) S.info[f.id] = set.paper;
      else {
        askedInfo.delete(f.id); delete S.info[f.id];
        setTimeout(() => fillPaperInfo().catch(() => {}), 1500);
      }
      if (box.isConnected) closeSheet();
      if (!S.reader) renderBg();
    } finally {
      controls.forEach((c) => { c.disabled = false; });
      box.removeAttribute('aria-busy');
    }
  }
  if (locked(f)) $('.auto', box).onclick = () => saveLine({ paper: null, paperLock: false }, '자동으로 읽은 정보로 돌아갑니다');
  $('.ok', box).onclick = async () => {
    const v = (k) => inp(k).value.replace(/\s+/g, ' ').trim();
    const date = v('date') ? dateIn(v('date')) : '';
    if (date === null) { toast('발간일은 2023. 2. 처럼 적어 주세요'); inp('date').focus(); return; }
    const p = { journal: v('journal'), society: v('society'), issue: v('issue'), date };
    if (!p.journal && (p.issue || p.society)) { toast('학술지 이름을 적어 주세요'); inp('journal').focus(); return; }
    const paper = p.journal || p.date ? p : null;
    const now = fileById(f.id) || f, sg = now.suggest && (now.suggest.paper || now.suggest.drop) ? { suggest: suggestLess(now, ['paper']) } : {};
    await saveLine({ paper, paperLock: true, ...sg }, '학술지 정보를 저장했습니다');
  };
  box.addEventListener('keydown', (e) => { if (e.isComposing || e.keyCode === 229) return; if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); $('.ok', box).click(); } });
}
function confirmBox(title, text, ok, danger) {
  return new Promise((resolve) => {
    const box = sheet(`<h2>${esc(title)}</h2><p class="sheet-p">${esc(text)}</p><div class="row-btns"><button class="btn ghost cancel">취소</button><button class="btn ${danger ? 'danger' : 'primary'} ok">${esc(ok)}</button></div>`);
    $('.ok', box).onclick = () => { resolve(true); closeSheet(); };
    $('.cancel', box).onclick = () => { resolve(false); closeSheet(); };
    box.closest('.sheet-wrap').addEventListener('click', (e) => { if (e.target.classList.contains('sheet-wrap') || e.target.closest('.sheet-x')) resolve(false); });
    // (closed any other way — the back gesture, another sheet over it: the answer is no, never a question left open for ever)
    box.closest('.sheet-wrap')._closed = () => resolve(false);
  });
}
async function shareKeySheet() {
  let d;
  try { d = await api.makeShareKey(/iPhone/.test(navigator.userAgent) ? '아이폰' : '아이패드'); }
  catch (e) { toast(offline(e) ? unreached('만들 수 있습니다') : '만들지 못했습니다'); return; }
  const url = api.base() + '/api/inbox';
  const box = sheet(`<h2>공유 키</h2>
    <p class="sheet-p small">이 화면을 닫으면 다시 볼 수 없습니다. 아래 순서대로 단축어를 만든 뒤 닫으세요. 키가 새면 설정의 기기 목록에서 지우면 됩니다. 이 키로는 PDF를 넣는 것만 할 수 있습니다.</p>
    <div class="key-row"><code class="key">Bearer ${esc(d.token)}</code><button class="btn small copy-key">복사</button></div>
    <ol class="steps">
      <li><b>단축어</b> 앱에서 <b>＋</b>를 눌러 새 단축어를 만들고, 이름을 <b>책장에 넣기</b>로 바꿉니다.</li>
      <li>아래쪽 <b>ⓘ</b>를 눌러 <b>공유 시트에서 보기</b>를 켭니다. 맨 위 입력 종류는 <b>PDF</b>만 남깁니다.</li>
      <li>동작 추가에서 <b>URL의 콘텐츠 가져오기</b>를 고르고, URL 자리에 아래 주소를 붙여 넣습니다.<div class="key-row"><code>${esc(url)}</code><button class="btn small copy-url">복사</button></div></li>
      <li>그 동작을 펼쳐 <b>방법</b>은 <b>POST</b>, <b>헤더</b>를 하나 추가해 키는 <b>Authorization</b>, 값은 위의 <b>Bearer …</b> 전체를 붙여 넣습니다.</li>
      <li><b>요청 본문</b>은 <b>파일</b>로 바꾸고, 파일 자리에 <b>단축어 입력</b>을 넣습니다. (원하면 마지막에 <b>알림 보기</b> 동작을 더해 ‘책장에 넣었습니다’라고 쓰면 됩니다.)</li>
      <li>이제 PDF에서 <b>공유</b> → <b>책장에 넣기</b>. 책장을 열면 표지 그림·본문 찾기·이름 정리가 저절로 됩니다.</li>
    </ol>`);
  const copy = async (t, b) => { try { await navigator.clipboard.writeText(t); b.textContent = '복사됨'; setTimeout(() => { b.textContent = '복사'; }, 1600); } catch (e) { toast('길게 눌러 직접 복사해 주세요'); } };
  $('.copy-key', box).onclick = (e) => copy('Bearer ' + d.token, e.currentTarget);
  $('.copy-url', box).onclick = (e) => copy(url, e.currentTarget);
}
function pickFolder(title, avoid = new Set()) {
  return new Promise((resolve) => {
    const banned = new Set(); for (const id of avoid) { banned.add(id); for (const f of S.index.folders) { let p = f, g = 0; while (p && g++ < 50) { if (p.id === id) banned.add(f.id); p = folderById(p.parent); } } }
    const walk = (parent, depth) => childFolders(parent).filter((f) => !banned.has(f.id)).map((f) => `<button data-to="${f.id}" style="--d:${depth}">${I.folder}<span>${esc(f.name)}</span></button>` + walk(f.id, depth + 1)).join('');
    const box = sheet(`<h2>${esc(title)}</h2><div class="pick"><button data-to="" style="--d:0">${I.home}<span>책장 (맨 위)</span></button>${walk(null, 1)}</div><div class="row-btns"><button class="btn ghost newf">${I.newfolder}<span>새 폴더</span></button><span class="sp"></span><button class="btn ghost cancel">취소</button></div>`);
    $('.pick', box).onclick = (e) => { const b = e.target.closest('[data-to]'); if (!b) return; closeSheet(); resolve(b.dataset.to || null); };
    $('.cancel', box).onclick = () => { closeSheet(); resolve(undefined); };
    $('.newf', box).onclick = async () => {
      closeSheet();
      const name = await promptBox('새 폴더', '폴더 이름', '', '만들기');
      if (!name) { resolve(undefined); return; }
      const id = 'f_' + rid(10);
      const r = await doOps([{ op: 'addFolder', folder: { id, name, parent: null } }]);
      resolve(r ? id : undefined);
    };
    box.closest('.sheet-wrap').addEventListener('click', (e) => { if (e.target.classList.contains('sheet-wrap') || e.target.closest('.sheet-x')) resolve(undefined); });
  });
}
function marksRow(v) {
  // (each glyph with the owner's name for it under it — ★ 인용 후보, △ 보류 … — not a rating of 1 to 3 stars)
  const b = (g, on, label) => `<button data-k="g:${g}" class="${on ? 'on' : ''}" aria-label="${label} · ${esc(markName(g))}" title="${esc(markName(g))}">${gradeSVG(g > 0 ? 1 : g)}<span class="mark-lbl">${esc(markName(g))}</span></button>`;
  return `<div class="menu-marks" role="group" aria-label="표지">${b(1, v >= 1, '별 1개')}${b(2, v >= 2, '별 2개')}${b(3, v >= 3, '별 3개')}<span class="sep"></span>${b(-3, v === -3, '체크')}${b(-2, v === -2, '세모')}${b(-1, v === -1, '엑스')}${v ? '<button data-k="g:0" class="grade-none">표지 떼기</button>' : ''}</div><hr>`;   // 표지 떼기 takes the mark off
}
const MI = {
  rename: '<svg viewBox="0 0 24 24"><path d="M4 20h4.5L19 9.5 14.5 5 4 15.5z"/><path d="M12.5 7l4.5 4.5"/></svg>',
  move: '<svg viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M10 13h6M13.5 10.5L16 13l-2.5 2.5"/></svg>',
  print: '<svg viewBox="0 0 24 24"><path d="M7 9V4h10v5"/><rect x="4" y="9" width="16" height="7" rx="2"/><path d="M7 14h10v6H7z"/></svg>',
  orig: '<svg viewBox="0 0 24 24"><path d="M12 4v11M7.5 10.5L12 15l4.5-4.5"/><path d="M5 19h14"/></svg>',
  share: '<svg viewBox="0 0 24 24"><path d="M12 15V4M8 7.5L12 4l4 3.5"/><path d="M8 11H6.5A1.5 1.5 0 0 0 5 12.5v6A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5v-6a1.5 1.5 0 0 0-1.5-1.5H16"/></svg>',
  send: '<svg viewBox="0 0 24 24"><path d="M20.5 3.5L10 14"/><path d="M20.5 3.5l-6.5 17-4-6.5-6.5-4z"/></svg>',
  ocr: '<svg viewBox="0 0 24 24"><path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/><path d="M8 9h8M8 12h8M8 15h5"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M4 4.5v4h4"/><path d="M12 8v4.5l3 1.8"/></svg>',
  clear: '<svg viewBox="0 0 24 24"><path d="M15.6 4.4l4 4a1.5 1.5 0 0 1 0 2.1L11 19H6.5l-3-3a1.5 1.5 0 0 1 0-2.1l10-9.5a1.5 1.5 0 0 1 2.1 0z"/><path d="M10 8.5l5.5 5.5M11 19h9"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
  newfolder: I.newfolder, upload: I.up, select: I.select,   // (a phone's ＋)
};
MI.save = MI.saveall = MI.orig;   // 모두 저장 (a folder's ⋯, the tool bar, a phone's ＋, the choice's line)
function menu(rect, items, current, head) {
  return new Promise((resolve) => {
    document.querySelectorAll('.menu-wrap').forEach((m) => m.remove());
    const from = document.activeElement;
    const sheetLike = innerWidth < 600 && matchMedia('(pointer: coarse)').matches;
    const isOn = (k) => (Array.isArray(current) ? current.includes(k) : k === current);   // (an order and a view: both said)
    const row = ([k, label, cls]) => (k === '-' ? '<hr>' : k === 'marks' ? marksRow(label)
      : `<button type="button" data-k="${k}" class="mi-b ${cls || ''} ${isOn(k) ? 'on' : ''}" role="menuitem">${MI[k] ? `<i class="mi">${MI[k]}</i>` : ''}<span>${esc(label)}</span>${isOn(k) ? `<i class="mi-on">${I.check}</i>` : ''}</button>`);
    const w = el('div', 'menu-wrap' + (sheetLike ? ' as-sheet' : ''), `<div class="menu" role="menu" tabindex="-1">${head ? `<div class="menu-h"><b>${esc(head.title)}</b>${head.sub ? `<span>${esc(head.sub)}</span>` : ''}</div>` : ''}${items.map(row).join('')}</div>`);
    document.body.appendChild(w);
    const m = $('.menu', w);
    if (!sheetLike) {
      const W = innerWidth, H = innerHeight, mw = m.offsetWidth, mh = m.offsetHeight;
      const left = Math.max(8, Math.min(W - mw - 8, rect.right - mw));
      const below = rect.bottom + mh + 8 < H;
      m.style.left = left + 'px';
      m.style.top = (below ? rect.bottom + 6 : Math.max(8, rect.top - mh - 6)) + 'px';
      m.style.transformOrigin = `${Math.round(Math.min(mw, Math.max(0, rect.right - left)))}px ${below ? 0 : mh}px`;   // it grows out of the button
    }
    requestAnimationFrame(() => w.classList.add('in'));
    const done = (v) => {
      document.removeEventListener('keydown', onKey, true);
      w.classList.remove('in'); w.classList.add('out');
      setTimeout(() => w.remove(), 140);
      const at = document.activeElement;
      if (from && from !== document.body && from.isConnected && (!at || at === document.body || w.contains(at))) from.focus({ preventScroll: true });
      resolve(v);
    };
    const btns = () => [...m.querySelectorAll('.mi-b:not([disabled])')];
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); done(null); return; }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const bs = btns(), i = bs.indexOf(document.activeElement);
        const n = e.key === 'ArrowDown' ? (i + 1) % bs.length : (i <= 0 ? bs.length - 1 : i - 1);
        if (bs[n]) bs[n].focus();
      }
    };
    document.addEventListener('keydown', onKey, true);
    m.focus({ preventScroll: true });
    w.addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (b || !e.target.closest('.menu')) done(b ? b.dataset.k : null); });
  });
}

/* ================= formats ================= */
function size(b) { if (!b) return '0MB'; if (b < 1024 * 1024) return Math.max(1, Math.round(b / 1024)) + 'KB'; if (b < 1024 ** 3) return (b / 1024 / 1024).toFixed(b < 10 * 1024 * 1024 ? 1 : 0) + 'MB'; return (b / 1024 ** 3).toFixed(1) + 'GB'; }
function date(t) { if (!t) return ''; const d = new Date(t), n = new Date(); return d.getFullYear() === n.getFullYear() ? `${d.getMonth() + 1}월 ${d.getDate()}일` : `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}.`; }
function keepLeft(t) { const d = Math.ceil((t + 7 * 86400e3 - Date.now()) / 86400e3); return d > 1 ? `${d}일 뒤 완전히 지워짐` : '곧 완전히 지워짐'; }   // the server keeps the trash for 7 days
function pageOf(s, pages) { const o = Number.isInteger(s.o) ? s.o : null; return o == null ? `${s.page + 1} / ${pages}쪽` : `${s.page + 1 + o >= 1 ? s.page + 1 + o : '표지'} / ${pages + o}쪽`; }   // same numbers as the reader (표지: before the page printed 1)
function ago(t) { if (!t) return ''; const s = (Date.now() - t) / 1000; if (s < 90) return '방금'; if (s < 3600) return Math.round(s / 60) + '분 전'; if (s < 86400) return Math.round(s / 3600) + '시간 전'; if (s < 86400 * 7) return Math.round(s / 86400) + '일 전'; return date(t); }
function stem(n) { return unbidi(n || '').replace(/\.pdf$/i, ''); }
// a name kept as 저자_제목 (naming.js), as a row shows it: the author a small muted word before the title, the underscore gone.
// Only when hasAuthor says so and every name before the _ reads as a person's (홍길동, 홍길동·김철수, 홍길동 외); else null and
// the name is shown as it is. The stored name is never changed. A subject or a document named by hand (민법_총칙, 강의안_민법,
// 기말고사_자료, 한국_법제) is no person: 3 syllables (4 with a two-syllable surname), never ending as a subject's or a document's
// word. A name it is unsure of is shown as it is.
const NOT_PERSON = /(법|론|학|안|사|어|례|집|권|편|과|약|가|고사|각론|총칙|강의|자료|정리|판례|연구|메모|발제|개관|요약|문제|답안|과제|노트|필기|시험|기출|논문|조문|원문|본문|문헌|보고서)$/;
// (and the words of the law that read like a 3-syllable name: a party's role, a subject — 채무자_회생법, 공무원_연금법, 임대차_보호)
const NOT_PERSON_WORD = /^(채무자|채권자|소비자|근로자|노동자|사업자|사용자|이용자|피해자|가해자|소유자|보호자|보험자|수급자|수급인|도급인|임차인|임대인|상속인|피상속인|피고인|피의자|변호인|대리인|신청인|청구인|수형자|장애인|공무원|정당성|임대차|하도급|한중일|남북한|정부안|소수자|이주민|부동산|국회법|선거법)$/;
const personLike = (n) => !!n && naming.isSurnameStart(n) && (n.length === 3 || (n.length === 4 && /^(남궁|제갈|선우|독고|황보|사공|서문|동방)/.test(n))) && !NOT_PERSON.test(n) && !NOT_PERSON_WORD.test(n);
function displayName(f) {
  const name = stem(f && f.name);
  if (!hasAuthor(name)) return null;
  const cut = name.indexOf('_'), au = name.slice(0, cut).trim(), title = name.slice(cut + 1).trim();
  const parts = au.split(/[\s·ㆍ,]+/).filter((p) => p && p !== '외' && !/^\d+인$/.test(p));
  if (!title || !parts.length || naming.GENRE.test(au) || !parts.every((p) => personLike(naming.personName(p)))) return null;   // (발표문_…: a label, no author)
  return { au, title };
}
const nameHtml = (f) => { const d = displayName(f); return d ? `<span class="au">${esc(d.au)}</span> ${esc(d.title)}` : esc(stem(f.name)); };   // (inside the row's <b>)
function rid(n) { const a = 'abcdefghijklmnopqrstuvwxyz0123456789'; const b = crypto.getRandomValues(new Uint8Array(n)); return [...b].map((x) => a[x % 36]).join(''); }

boot().catch(bootFail);
