// 책장 — a private PDF library and reader for one owner, on every device.
// The library lives on the owner's server (Cloudflare R2 behind a small Worker); this device keeps copies of what was
// opened, so files open at once and without a connection. Marks and reading positions are saved here first and sent on.
import { runNotebookSync } from './notebook-sync.js';
import * as api from './api.js';
import * as store from './store.js';
// The lock screen and the sign-in need only this file and the three above. The rest of the app's modules are fetched when
// the PIN is typed (loadRest, at its first digit) and taken in before the shelf is drawn (startLibrary waits for them), so a
// device that opens locked fetches and compiles far less before the PIN. 다듬기's module (write.js) comes only while 다듬기
// is turned on (WRITE_ON): its saved drafts stay where they are either way.
let pdfkit, A, Reader, gradeSVG, penDraw, readOrder, isMark, migratePrefs, naming, cases, laws, papers, research, biblio, bills, kci, moleg, rules, precq, hjq, kciq, pfind, ccnews, verify, bulk, write;
// the shelf's own parts (app-*.js) come with the rest: what this file calls of them is set once they are in (loadRest)
let whenReaderIdle, takeMarks, keepWords, lateWords, UI, uiLoad, uiPull, watchSoon, renderShell, renderBg, render, tabInfo, renderUsage, noteLastN, caseLike, unhash, favLoad, queuesSent, hasDrafts, noteDrafts, courtSheet, caseSheet, takeShared, takeOpened, goOnUploads, textOf, flushOps, takeIndex, doOps, getBytes, openFile, closeReader, onPop, nav, navNow, syncMarksAll, morePages, nameFromBand, needsOcr, ocrSoon, ocrData, notePaper, paperOf, seedPapers, stampPaper, readings, nameFree, confirmOf, confirmLater, settleRecord, fillPaperInfo, libSoon, fetchAllMarks, stateDirty, restorePositions, mergeState, pushState, prefetch, toast, hideToast, sheet, closeSheet, confirmBox, rid, sameNav, reopenSheet, scrollBackTo, linkSheet;
// what more than one of those parts sets (each kept here, read and written as shared.<name>)
const shared = { readerTabsSig: '', atticAt: 0, fgUntil: 0, lastDepth: 0, notebookStatus: '', memoSnapshotDirty: true };
let restP = null;
function loadRest() {
  // (each beside what this file takes of it)
  restP = restP || Promise.all([
    import('./pdfkit.js').then((m) => { pdfkit = m; }),
    import('./analyze.js').then((m) => { A = m; }),
    import('./reader.js').then((m) => { ({ Reader, gradeSVG, penDraw, readOrder, isMark, migratePrefs } = m); }),
    import('./naming.js').then((m) => { naming = m; }),
    import('./cases.js').then((m) => { cases = m; }),
    import('./laws.js').then((m) => { laws = m; }),
    import('./papers.js').then((m) => { papers = m; }),
    import('./research.js').then((m) => { research = m; }),
    import('./biblio.js').then((m) => { biblio = m; }),
    import('./bills.js').then((m) => { bills = m; }),
    import('./kci.js').then((m) => { kci = m; }),
    import('./moleg.js').then((m) => { moleg = m; }),
    import('./rules.js').then((m) => { rules = m; }),
    import('./precq.js').then((m) => { precq = m; }),
    import('./kciq.js').then((m) => { kciq = m; }),
    import('./pfind.js').then((m) => { pfind = m; }),
    import('./ccnews.js').then((m) => { ccnews = m; }),
    import('./verify.js').then((m) => { verify = m; }),
    import('./bulksave.js').then((m) => { bulk = m; }),
    WRITE_ON ? import('./write.js').then((m) => { write = m; }) : null,
    import('./app-prefs.js').then((m) => { ({ UI, uiLoad, uiPull, watchSoon } = m); }),
    import('./app-shell.js').then((m) => { ({ renderShell } = m); }),
    import('./app-draw.js').then((m) => { ({ renderBg, render, hasDrafts, noteDrafts } = m); }),
    import('./app-memos.js'),
    import('./app-shelf.js').then((m) => { ({ tabInfo, renderUsage, noteLastN } = m); }),
    import('./app-search.js'),
    import('./app-papers-find.js'),
    import('./app-kci.js'),
    import('./app-favs.js').then((m) => { ({ favLoad, queuesSent } = m); }),
    import('./app-paper-sheet.js'),
    import('./app-law-screens.js').then((m) => { ({ caseLike, unhash } = m); }),
    import('./app-law-history.js'),
    import('./app-bills.js').then((m) => { ({ courtSheet, caseSheet } = m); }),
    import('./app-tables.js').then((m) => { ({ textOf } = m); }),
    import('./app-list.js').then((m) => { ({ flushOps, takeIndex, doOps } = m); }),
    import('./app-upload.js').then((m) => { ({ takeShared, takeOpened, goOnUploads } = m); }),
    import('./app-reading.js').then((m) => { ({ getBytes, openFile, closeReader } = m); }),
    import('./app-share.js'),
    import('./app-marks.js').then((m) => { ({ whenReaderIdle, takeMarks, syncMarksAll, fetchAllMarks } = m); }),
    import('./app-ocr.js').then((m) => { ({ morePages, nameFromBand, needsOcr, ocrSoon, ocrData } = m); }),
    import('./app-paper-info.js').then((m) => { ({ notePaper, paperOf, seedPapers, stampPaper, readings, nameFree, confirmOf, confirmLater, settleRecord, fillPaperInfo, libSoon } = m); }),
    import('./app-places.js').then((m) => { ({ stateDirty, restorePositions, mergeState, pushState, prefetch } = m); }),
    import('./app-settings.js').then((m) => { ({ linkSheet } = m); }),
    import('./app-ui.js').then((m) => { ({ onPop, nav, navNow, toast, hideToast, sheet, closeSheet, confirmBox, rid, sameNav, reopenSheet, scrollBackTo } = m); }),
    import('./app-move.js'),
    import('./app-find-all.js'),
    import('./hjq.js').then((m) => { hjq = m; }),
    import('./app-memo-store.js').then((m) => { ({ keepWords, lateWords } = m); }),
    import('./app-search-home.js'),
    import('./app-law-favs.js'),
    import('./app-seeds.js'),
    import('./lead.js'),
  ]).catch((e) => { restP = null; throw e; });
  return restP;
}

// While the PIN screen waits, the browser fetches and compiles the shelf's modules without running them (modulepreload, the
// addresses the import map gives): typing the PIN then waits for little more than the server's answer. Only once per page,
// never with Data Saver on; loadRest itself is unchanged and takes them from the browser's module map.
// (what only a later tap brings in is left out: the service worker saves it for offline use all the same)
const LATER = /^\.\/(?:adjud|annot|app-given|citemap|docmodel|docxkit|draftmodel|evidence-backup|app-hwp|app-hwp-win|hwpfaces|hwpfile|hwpxkit|judg|judg-read|labnext|later|lawtime|nars|ocr|quoted|recommend-law|refexport|refs|sidedraft)\.js$/;
let warmed = false;
function warmRest() {
  if (warmed || restP || !import.meta.resolve) return;
  warmed = true;
  try { if (navigator.connection && navigator.connection.saveData) return; } catch (e) { /* no such API */ }
  const go = () => {
    if (restP) return;
    // (what loadRest takes in and what those modules take in themselves)
    let map = {};
    try { map = JSON.parse(document.querySelector('script[type="importmap"]').textContent).imports || {}; } catch (e) { return; }
    const have = new Set([...document.querySelectorAll('link[rel="modulepreload"], script[type="module"][src]')].map((x) => x.href || x.src));
    for (const name of Object.keys(map)) {
      if (!name.endsWith('.js') || LATER.test(name) || (name === './write.js' && !WRITE_ON)) continue;
      const href = import.meta.resolve(name);
      if (have.has(href)) continue;
      const l = document.createElement('link');
      l.rel = 'modulepreload'; l.href = href;
      document.head.appendChild(l);
    }
  };
  if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 1200 }); else setTimeout(go, 300);
}

const $ = (s, r = document) => r.querySelector(s);
// the characters that turn the direction of the text around (a file named '\u202Efdp.exe' shows as 'exe.pdf'): never shown
const unbidi = (s) => String(s ?? '').replace(/[\u202A-\u202E\u2066-\u2069]/g, '');
// what a line's end may not part, for the screen only: a date, a colon or dash from the word before it, ')' from its particle, a range of pages
const unbroken = (s) => String(s ?? '').replace(/\d{4}\. \d{1,2}\.(?: \d{1,2}\.)?/g, (d) => d.replace(/ /g, '\u00a0')).replace(/ (?=[:—] )/g, '\u00a0').replace(/(제\d+[권집]) (?=제\d)/g, '$1\u00a0').replace(/([)’”」』]|\d–)(?=[가-힣\d])/g, '$1\u2060');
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
const unreached = (then, again = '해 주세요') => (noNet() ? `인터넷에 연결되면 ${then}` : `서버에 닿지 않습니다 · 잠시 뒤 다시 ${again}`);
const offline = (e) => !!e && (e.code === 'offline' || api.isOffline(e));

const S = {
  index: { folders: [], files: [] },
  state: { files: {} },
  view: { kind: 'home', folder: null },
  tabs: [],          // papers open as tabs on this device: { id, page, y, zoom, at }
  sort: 'added', q: '', select: null, prefs: {},
  lq: '', cq: '',    // what 법령 (lq) and 판례 (cq) were asked: two screens, each with its own question
  uploads: [], written: new Map(), reader: null, readerId: null,
  cached: new Set(),
  info: {},          // where each paper was published: id -> { journal, society, issue, date } or null
};

const I = {
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  home: '<svg viewBox="0 0 24 24"><rect x="3.5" y="4" width="17" height="16.5" rx="2"/><path d="M3.5 12.2h17M7.5 7v5.2M10.5 6.4v5.8M16.5 15.2v5.3M13.5 14.8v5.7"/></svg>',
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
  swap: '<svg viewBox="0 0 24 24"><path d="M4 8.5h15M15.5 5l3.5 3.5-3.5 3.5M20 15.5H5M8.5 12L5 15.5 8.5 19"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
  cloud: '<svg viewBox="0 0 24 24"><path d="M7 18a4.5 4.5 0 0 1-.6-9 6 6 0 0 1 11.3 1.6A3.8 3.8 0 0 1 17 18z"/></svg>',
  pair: '<svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="7" height="14" rx="2"/><rect x="13.5" y="5" width="7" height="14" rx="2"/></svg>',
  pdf: '<svg viewBox="0 0 24 24"><path d="M6 3h9l4 4v13a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z"/><path d="M14 3v5h5"/></svg>',
  eyeOff: '<svg viewBox="0 0 24 24"><path d="M3.5 12s3.1-5.5 8.5-5.5c1.6 0 3 .5 4.2 1.2M20.5 12s-3.1 5.5-8.5 5.5c-1.6 0-3-.5-4.2-1.2"/><path d="M9.9 14.1a3 3 0 0 1 4.2-4.2"/><path d="M4.5 19.5l15-15"/></svg>',
  // 즐겨찾기: a bookmark (★ is the shelf's own marks), filled when kept
  bookmark: '<svg viewBox="0 0 24 24"><path d="M7 3.5h10a1 1 0 0 1 1 1v16l-6-4.3-6 4.3v-16a1 1 0 0 1 1-1z"/></svg>',
  eye: '<svg viewBox="0 0 24 24"><path d="M3 12s3.3-6 9-6 9 6 9 6-3.3 6-9 6-9-6-9-6z"/><circle cx="12" cy="12" r="2.8"/></svg>',
  bell: '<svg viewBox="0 0 24 24"><path d="M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 1.5H5z"/><path d="M10 20.5a2 2 0 0 0 4 0"/></svg>',
  // 다듬기: a fountain pen's nib (its slit and breather hole) drawing a proofreader's wavy mark under a line — the owner's
  // own text set right, not written for them (no sparkle); the pencil stays for 이름 바꾸기
  doc: '<svg viewBox="0 0 24 24"><path d="M13 3.5H6a1 1 0 0 0-1 1v15a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5L13 3.5zM9 16.8l.5-2.3 4.6-4.6 1.8 1.8-4.6 4.6z"/></svg>',   // one written here (문서)
  polish: '<svg viewBox="0 0 24 24"><path d="M13.2 15.6L8.9 11.2l4.2-7.7 5.6 5.6z"/><path d="M13.2 15.6l2.6-3.6"/><circle cx="14.6" cy="10.3" r="1.25"/><path d="M3 20.4q1.6-1.7 3.2 0t3.2 0 3.2 0 3.2 0 3.2 0"/></svg>',
};

// (the menus, VIEWS below, stand in one order everywhere: the rail, the phone's bar at the foot. 다듬기's view is still 'write'
// inside: saved state and #write links live on)
// which 연구실 this is (config.js): what all it keeps is under; in a folder of its own that is its number too, in /r/ (config.no: the
// number in the address) its number may change hands and this never does
const CONFIG = globalThis.SHELF_CONFIG || {};
const ROOM = String(CONFIG.room || '').replace(/[^0-9A-Za-z-]/g, '').slice(0, 8), NO = CONFIG.no || ROOM;
// the app's name: the 연구실 and its number, e.g. '연구실 1502호' (config.js may name it outright: room '0608' is 연구실 608호)
const APP_NAME = String(CONFIG.name || '').slice(0, 30) || (ROOM ? `연구실 ${ROOM}호` : '연구실');
// its address, to give away
const homeUrl = () => new URL(CONFIG.no ? './?' + NO : './', location.href).href;
const OPEN = !!CONFIG.open;
const FIRST_PIN = !!CONFIG.firstPin;   // (its first PIN is set by whom the owner invited)
// (kci: this room has 1502호's own KCI view — its topics, the full-text filter of 즐겨찾기, papers set aside still found by a
// search)
const LOCAL_KCI = !!CONFIG.kci;
// 다듬기 is put away (the owner's word, 2026. 12. 8.): its tab, its #write link and the reader's '다듬기' button are gone; its code
// and the history kept on the server stay, so WRITE_ON brings it all back
const WRITE_ON = false;
// 자료 검색: 논문 · 판례 · 법령 under one menu, each screen as it was, and 전체 (app-find-all.js), which asks the three at once. A
// switch over the search box (전체 | 논문 | 판례 | 법령) takes what is typed along. The menu opens 전체.
const VIEWS = [['home', 'home', '책장'], ['docs', 'doc', '문서'], ['memos', 'memo', '메모'], ['find', 'search', '검색'], ...(WRITE_ON ? [['write', 'polish', '다듬기']] : [])];
const SRC = [['all', '전체'], ['papers', '논문'], ['cases', '판례'], ['law', '법령']];
const isSrc = (k) => SRC.some(([x]) => x === k);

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
    notebookAgain = false; shared.notebookStatus = '';
    await syncNotebook();
    if (!notebookAgain) return shared.notebookStatus === '동기화 완료';
  }
  return false;
}
// of [kind, how many, words]: those there are, as [kind, words with their number]
const counted = (list) => list.filter(([, n]) => n).map(([kind, n, words]) => [kind, words.replace('#', n)]);
// what a sign-out leaves on this device: the memos (both stores), with where their sync stands (they are kept on the
// room's server too, and come back with the next sign-in here — the owner's choice, 2026-12)
const KEPT_AT_SIGNOUT = /^(?:reading-memos|memo-late|notebook-sync|evidence:v1|evidence-sync):/;
// the files on their way in wait here till they are on the shelf (sw.js shared, app-upload.js holdFile)
const INBOX = () => 'shelf-inbox:' + new URL('./', location.href).href + (CONFIG.no ? ROOM : '');
// what waits here for the server: the shelf's changes, the marks, the reading places, the files going up
function sendKept() { flushOps(); syncMarksAll(); pushState(); goOnUploads(); }
// everything that waits here sent, then what could not go
async function sendWaiting() {
  await syncMarksAll(); await pushState(); await flushOps();
  await keepWords(); await notebookSettled();   // (연구 메모: a sign-out leaves here what could not go)
  await syncDraftsNow(true);
  return waiting(await queuesSent());
}
// what waits here for the server, counted (null: it could not be read). docs: the 한글 documents written in and not saved (the owner's
// to finish); keys: what this device's kv holds
async function waiting(queues = 0) {
  try {
    const left = await store.unsent(), drafts = await draftsLeft(), keys = await store.keys('kv');
    const docs = keys.filter((k) => /^hwp:draft:/.test(k)).map((k) => k.slice(10)), files = (fn) => S.uploads.filter(fn).length;
    const kept = await window.caches?.open(INBOX()).then((c) => c.keys()) || [], held = kept.filter((r) => !S.uploads.some((u) => u.inbox === r.url)).length;
    return { keys, docs, rows: counted([['marks', left.marks, '논문 #편의 표시'], ['places', stateDirty.size, '읽던 위치 #편'], ['ops', left.ops, '책장 변경 #건'], ['drafts', drafts, '원고 #편'], ['queues', queues, '즐겨찾기와 설정 변경 #건'],
      ['docs', docs.length, '저장 전 한글 문서 #개'], ['up', files((u) => ['wait', 'read', 'up'].includes(u.status)), '올리는 중인 파일 #개'], ['up', files((u) => u.status === 'error' && !u.bad) + held, '올리지 못한 파일 #개']]) };
  } catch (e) { return null; }
}
// signed out, and this device's copies away. all (이 기기 초기화): nothing is left here but words of the put-away 다듬기, and nothing is
// touched until the server has let the device go: rows wiped under a sign-in that still held would be sent on as deletions
const NOWHERE_ELSE = /^(?:shelf:)?write:/, WIPED = 'evidence-sync:' + ROOM + ':new';   // (WIPED: until the first whole round of the 근거함, evidence.js syncEvidence)
async function leaveDevice(all, inbox = true) {
  const stay = all ? NOWHERE_ELSE : KEPT_AT_SIGNOUT;
  await api.logout(all);
  clearTimeout(notebookTimer);notebookState=null;
  queueEvidence.stop(); draftsLater.stop();
  await store.wipe(stay, all ? { [WIPED]: 1 } : {}).catch(() => {});   // (what could not go now goes before the next page reads anything: store.js)
  if (inbox) await window.caches?.delete(INBOX()).catch(() => {});
  store.wipeLocal(undefined, stay);
}
async function signOutHere() {
  if (signingOut) return;
  if (!(await confirmBox('로그아웃', `이 기기에 받아 둔 사본${hasDrafts() ? '과 원고 사본' : ''}을 지웁니다. 올린 파일, 표시, 메모는 그대로입니다.`, '로그아웃', true))) return;
  if (signingOut) return;
  signingOut = true;
  try {
    toast('로그아웃 전에 서버에 올리지 않은 변경을 올리는 중입니다…', 120000);
    const sent = await sendWaiting();
    hideToast();
    if (!sent || sent.rows.length) {
      const text = sent ? `${sent.rows.map(([, t]) => t).join(', ')}: 서버에 올라가지 않아 이 기기에만 있습니다. 지금 로그아웃하면 사라집니다.${sent.rows.some(([k]) => k !== 'docs' && k !== 'up') ? ' 인터넷에 연결한 뒤 다시 로그아웃해 주세요.' : ''}`
        : '올리지 못한 변경이 있는지 확인하지 못했습니다. 지금 로그아웃하면 이 기기에만 있던 변경은 사라질 수 있습니다.';
      if (!(await confirmBox('아직 올리지 못한 변경', text, '그래도 로그아웃', true))) return;
    }
    await leaveDevice(false, !!sent);   // (files on their way in that could not be counted are not thrown away: they come in at the next sign-in)
    S.uploads = [];   // (named above: signed out, the page does not stay on the browser's question about them)
    location.reload();
  } finally { signingOut = false; }
}

/* ================= start ================= */
// the first screen is up (sign-in, the shelf, or a notice): index.html's watchdog stands down (it offers a fresh load after 12 s)
const booted = () => { try { if (window.__shelfUp) window.__shelfUp(); } catch (e) { /* no watchdog */ } };
// a newer release than this page's is being saved on this device (index.html): said once it is
let saved = false;
const tellSaved = () => { if (saved && syncOn) { saved = false; toast('새 버전을 받았습니다', 10000, { label: '다시 열기', fn: () => location.reload() }); } };
navigator.serviceWorker?.addEventListener('message', ({ data }) => {
  if (data?.release) navigator.serviceWorker.addEventListener('controllerchange', () => { saved = true; tellSaved(); }, { once: true });
});
// (the page read again is the way on: a browser may keep a part that failed for as long as this page stands — WebKit does)
function bootCard(text) {
  gateCard(text, '다시 불러오기', (b) => { b.disabled = true; $('.gate-s').textContent = '다시 불러오는 중…'; if (window.__shelfFresh) window.__shelfFresh(); else location.reload(); });
}
// a line in place of everything, with a way on or none
function gateCard(text, go, fn) {
  booted();
  document.onkeydown = null;
  document.body.innerHTML = `<div class="gate"><div class="gate-card"><h1 class="brand-big">${esc(APP_NAME)}</h1><p class="gate-s" role="status">${text}</p>${go ? `<button type="button" class="btn primary gate-retry">${go}</button>` : ''}</div></div>`;
  const b = $('.gate-retry');
  if (go) b.onclick = () => fn(b);
}
function bootFail(e) { console.error(e); if (lockClose) lockClose(); bootCard('문제가 생겼습니다'); }
// the code a link brought: #i= an invitation, #d= a 기기 추가 링크. Out of the address before anything reads it, and back in it only for
// the page to open once more
let code = /^#([id])=([\w-]+)/.exec(location.hash);
if (code) history.replaceState(history.state, '', location.pathname + location.search);
const codeFor = (kind) => (code?.[1] === kind ? code[2] : '');
function goTo(url) {
  const back = code ? code[0] : '';
  if (url) { location.replace(url + back); return; }
  if (back) history.replaceState(history.state, '', location.pathname + location.search + back);
  location.reload();
}
// /r/ on a device that has not met this number: the server says which 연구실 it is, and the page opens again as that one
async function meet() {
  showSetup();
  try {
    const d = await api.roomOf(NO);
    if (!d) gateCard('없는 연구실입니다.', '홈으로', () => location.assign('/ko/'));
    else if (d.at) goTo(d.at);
    else { try { CONFIG.met(d.id); } catch (e) { gateCard('저장 공간을 확인하고 다시 해 주세요'); return; } goTo(); }
  } catch (e) { gateCard(navigator.onLine ? '서버에 닿지 않습니다. 잠시 뒤 다시 해 주세요.' : '인터넷에 연결되어 있지 않습니다', '다시 불러오기', () => goTo()); }
}
// met while nobody was in it, and its number changed since: this number means another 연구실 now, or none
function moved(d) {
  if (!CONFIG.no || !d.no || d.no === NO) return false;
  CONFIG.met(''); goTo(); return true;
}
// what its owner did with this 연구실 (api.js). Only what was given to someone else goes from this device (app-given.js)
async function fated(what, until) {
  syncOn = lockSync = false; clearTimeout(pullT); pullT = null; clearTimeout(notebookTimer);
  if (what === 'given') { (await import('./app-given.js')).given(until); return; }
  if (lockClose) lockClose();
  if (S.readerId) closeReader(true, true);
  if (what === 'closed') gateCard('닫힌 연구실입니다.', '다시 불러오기', () => location.reload());
  else if (CONFIG.no) { CONFIG.met(''); goTo(); }   // (the number may have come to mean another)
  else goTo('/r/?' + ROOM);
}
async function boot() {
  document.documentElement.classList.toggle('touch', matchMedia('(pointer: coarse)').matches);
  if (CONFIG.server && !ROOM) { if (NO) await meet(); return; }   // (no number: config.js is on its way to the homepage)
  api.setSignedOutHandler(() => showLogin('다른 곳에서 이 기기를 로그아웃했습니다. 비밀번호를 다시 넣어 주세요.'));
  // (the server answers again: what waited for it goes now — the library's changes, the marks, the reading places — not only
  // at the next switch back to the app)
  api.setReachHandler((ok) => { renderOffline(); if (ok && syncOn) sendKept(); });
  S.prefs = (await store.get('kv', 'prefs').catch(() => null)) || {};
  S.sort = S.prefs.sort || S.sort;   // (as the shelf was last put in order here)
  sizeText();
  if (OPEN) { await openSearch(); return; }
  window.addEventListener('hashchange', () => { if (/^#[id]=/.test(location.hash)) location.reload(); });   // (a link put in the bar of this very page)
  await api.loadToken();
  api.setFateHandler((...what) => fated(...what).catch(bootFail));
  let spent = '';   // (once a day)
  api.setSpentHandler(() => { if (spent !== store.localDay()) { spent = store.localDay(); toast('오늘 검색할 수 있는 양을 다 썼습니다.', 5000); } });
  if (!api.base()) { if (!ROOM) throw new Error('config.js did not come'); showSetup(); return; }
  if (FIRST_PIN) CONFIG.judgments = JSON.parse(ownKept() || 'null');
  if (!api.hasToken()) { if (FIRST_PIN) await firstGate(); else showLogin(); return; }
  if (FIRST_PIN) api.roomStatus().then(moved).catch(() => {});   // (beside the start, before the lock is opened: whether it is this person's still)
  wireLock();
  try { localStorage.setItem('shelf.lock', lockAfter()); } catch (e) { /* this time only */ }   // (for the next start's first picture: index.html)
  if (lockAfter() === 'off') { await startLibrary(); return; }
  // (Back pressed on this first lock: to the place the page stood at again, and the shelf opens there)
  const at = history.state?.depth, asLeft = () => new Promise((ok) => { const n = at - history.state?.depth; if (!n) { ok(); return; } addEventListener('popstate', ok, { once: true }); setTimeout(ok, 1000); history.go(n); });
  // (the shelf is read and drawn under the lock while the PIN is typed; the server is asked nothing until it has the PIN)
  const opened = new Promise((go) => showLock({ onOpen: () => { libStarting = true; asLeft().then(go); } }));
  api.after(opened.then(() => heldSend));
  await startLibrary(opened).finally(() => { libStarting = false; });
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

const showSetup = () => gateCard('준비 중입니다');

/* ================= the pad of the PIN, the same wherever it is asked ================= */
// (the owner's own words, 12.24: under the sign-in and the lock)
const GATE_LAW = '<aside class="gate-law"><b>접근 제한 안내</b><p>본 페이지는 접근권한을 부여받은 이용자에 한하여 이용할 수 있습니다. 정당한 접근권한 없이 또는 허용된 접근권한을 넘어 침입하는 경우 「정보통신망 이용촉진 및 정보보호 등에 관한 법률」 제48조 및 제71조 등 관계 법령에 따라 민·형사상 책임을 질 수 있습니다.</p></aside>';
const padHtml = (cls = '') => `<div class="pad ${cls}">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button data-d="${n}">${n}</button>`).join('')}<span></span><button data-d="0">0</button><button data-d="del" aria-label="지우기">←</button></div>`;
// A key shows that it is pressed from the first touch and a moment longer; so does one typed on a keyboard.
// A digit counts when its finger is lifted or the next one comes down, not with the click: two thumbs typing fast overlap, and then
// the browser gives no click. (the click itself is for a keyboard or a screen reader on a key.) Returns the listener for typed digits.
function wirePad(pad, press) {
  const keyOf = (e) => e.target.closest('[data-d]');
  const down = (b) => b.classList.add('down'), up = (b) => setTimeout(() => b.classList.remove('down'), 120);
  const hit = (b) => { down(b); up(b); press(b.dataset.d); };
  let held = null, touched = false;
  const release = () => { const b = held; held = null; if (b) hit(b); };
  pad.onpointerdown = (e) => { if (e.button) return; release(); touched = true; held = keyOf(e); if (held) down(held); };
  pad.onpointerup = (e) => { if (held && keyOf(e) === held) release(); };
  pad.onpointerout = (e) => { const b = keyOf(e); if (b) up(b); if (b === held) held = null; };
  pad.onclick = (e) => { const b = keyOf(e); if (b && !touched) hit(b); touched = false; };
  return (e) => { const d = /^\d$/.test(e.key) ? e.key : e.key === 'Backspace' ? 'del' : ''; if (d) hit(pad.querySelector(`[data-d="${d}"]`)); };
}

/* ================= a 연구실 whose first PIN is set by whom the owner invited (config firstPin) =================
   Before the PIN is set, the server says so (/room: only whether one is set). Opened with the invitation's link the first screen is
   비밀번호 정하기: six digits, then the same six again; the server takes it once (two at once: one wins, the other is told and goes to
   the PIN screen). With no answer from the server, the PIN screen as usual. */
async function firstGate() {
  let d = {};
  try { d = await api.roomStatus(); } catch (e) { if (api.isFate(e)) return; /* no answer: the PIN screen, as usual */ }
  if (moved(d)) return;
  if (d.pin !== false) showLogin();
  else if (!codeFor('i')) gateCard((history.state?.given ? '사용자가 바뀐 연구실입니다. ' : '') + '초대 링크로 열어 주세요.');
  else if (await api.deadInvite(codeFor('i'))) gateCard(DEAD_INVITE);
  else showPinSetup();
}
const DEAD_INVITE = '쓸 수 없는 초대 링크입니다. 새 링크를 받아 주세요.';
// the owner's own 연구실: where he reads a judgment that is not published. The server says so, to a signed-in device alone; kept
// here for the next start, which may have no line. (1502's own config.js has it)
const OWN = 'shelf:own', ownKept = () => { try { return localStorage.getItem(OWN); } catch (e) { return null; } };
function noteOwn(d) {
  if (!FIRST_PIN || typeof d?.own !== 'boolean') return;   // (an older server does not say)
  CONFIG.judgments = d.own ? d.judgments : null;
  try { localStorage.setItem(OWN, JSON.stringify(CONFIG.judgments)); } catch (e) { /* this time only */ }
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
    ${padHtml()}
    <p class="gate-note gate-keep">이 비밀번호는 다시 찾을 수 없습니다</p></div></div>`;
  warmRest();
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
      noteOwn(await api.setupPin(pin, deviceName(), lockAfter() !== 'off', codeFor('i')));
      code = null;
      keepVerifier(pin).catch(() => {});
      wireLock();
      await startLibrary().catch(bootFail);   // (the PIN was right: what failed is the opening, and is said so)
      if (IN_TALK.test(navigator.userAgent)) linkSheet('크롬이나 사파리에서는 이 링크로 열어 주세요.');
    } catch (e) {
      if (api.isFate(e)) return;
      if (e.code === 'invite') { gateCard(DEAD_INVITE); return; }
      if (e.code === 'weak_pin') again('누구나 짐작할 수 있는 번호입니다\u00a0· 다른 6자리로 정해 주세요');
      else if (e.code === 'bad_pin') again('숫자 6자리로 정해 주세요');
      else if (e.code === 'pin_set') { busy = false; showLogin('방금 다른 곳에서 비밀번호가 정해졌습니다. 그 비밀번호를 넣어 주세요.'); }
      else if (e.status === undefined) again('저장 공간을 확인하고 다시 해 주세요');   // (not the server's word: this device would not keep the sign-in)
      else if (api.isOffline(e)) again(navigator.onLine ? '서버에 닿지 않습니다 · 잠시 뒤 다시 해 주세요' : '인터넷에 연결되어 있지 않습니다');
      else again('지금은 정할 수 없습니다 · 잠시 뒤 다시 해 주세요');
    }
  };
  document.onkeydown = wirePad($('.pad'), press);
}

// a messenger's own browser, where a link sent in it opens: what is signed in there is not in the person's own browser
const IN_TALK = /KAKAOTALK|\bLine\/|NAVER\(|; ?wv\)|FBAN|FBAV|Instagram|DaumApps/i;

/* ================= sign-in ================= */
function showLogin(message) {
  clearTimeout(notebookTimer);notebookState=null;notebookReady=false;
  syncOn = false; clearTimeout(pullT); pullT = null;   // nothing goes to the server until the PIN is in
  if (lockClose) lockClose(); lockSync = false; heldPin = null; api.after(null); if (message) dropVerifier();   // (signed out from elsewhere: nothing of the PIN stays)
  if (S.readerId) closeReader(true, true);   // (one still opening too)
  booted();
  let pin = '', busy = false;
  document.body.innerHTML = `<div class="gate"><div class="gate-card" role="dialog" aria-label="${esc(APP_NAME)} 로그인">
    <h1 class="brand-big">${esc(APP_NAME)}</h1>
    <p class="gate-s">${esc(message || '비밀번호 6자리를 넣어 주세요')}</p>
    <div class="dots" aria-hidden="true">${'<i></i>'.repeat(6)}</div>
    ${padHtml()}</div>${GATE_LAW}</div>`;
  warmRest();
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
      const enter = () => api.login(pin, deviceName(), lockAfter() !== 'off', codeFor('d'));
      noteOwn(await enter().catch((e) => { if (e.code !== 'link') throw e; code = null; return enter(); }));   // (that link is spent: the ordinary way)
      code = null;
      keepVerifier(pin).catch(() => {});
      wireLock();
      await startLibrary().catch(bootFail);   // (the PIN was right: what failed is the opening, and is said so)
    } catch (e) {
      if (api.isFate(e)) return;
      pin = ''; draw(); busy = false;
      card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake');
      const wait = () => { const m = Math.max(1, Math.ceil(((e.until || Date.now()) - Date.now()) / 60000)); return m >= 60 ? '1시간' : m + '분'; };
      msg.classList.add('err'); msg.setAttribute('role', 'alert');   // (said in the danger colour, with the shake — not as the grey hint)
      if (e.code === 'pin') msg.textContent = `비밀번호가 다릅니다${e.left != null ? ` · ${e.left}번 남음` : ''}`;
      else if (e.code === 'locked' && e.slow) msg.textContent = '시도가 많습니다 · 1분 뒤 다시 넣어 주세요';
      else if (e.code === 'locked') msg.textContent = `여러 번 틀렸습니다 · ${wait()} 뒤 다시 넣어 주세요`;
      else if (e.code === 'no_pin' && FIRST_PIN) { firstGate(); return; }   // (none is set yet)
      else if (e.status === undefined) msg.textContent = '저장 공간을 확인하고 다시 해 주세요';   // (not the server's word: this device would not keep the sign-in)
      else if (api.isOffline(e)) msg.textContent = navigator.onLine ? '서버에 닿지 않습니다. 잠시 뒤 다시 해 주세요.' : '인터넷에 연결되어 있지 않습니다';
      else msg.textContent = '지금은 로그인할 수 없습니다. 잠시 뒤 다시 해 주세요.';
    }
  };
  document.onkeydown = wirePad($('.pad'), press);
}

/* ================= 열 때마다 비밀번호 (this device) =================
   The PIN is asked when the app is opened, and when it comes back after a while away (설정: 바로 · 1분 · 5분 · 30분 · 묻지 않음).
   A salted PBKDF2 digest kept on this device at the last check the server made answers first, so the shelf opens without
   waiting for the line; the PIN then goes to the server, from memory only (/api/unlock: at once, or when the connection is
   back), ahead of every other question, and a refusal — it was changed elsewhere — locks again. What the digest does not
   take is asked of the server (under the sign-in limits), which keeps the device out without a PIN past 12 hours.
   (The digest is kept only while the lock is on; it goes when the lock is turned off, the device is signed out or the
   server refuses the PIN it took, and after LOCAL_TRIES wrong PINs — then the device opens only online again. A six-digit PIN cannot be made safe
   against someone who copies the device's storage and tries every PIN on it: that is the price of opening offline.) */
const LOCK_OPTS = [['0', '바로'], ['1', '1분'], ['5', '5분'], ['30', '30분'], ['off', '묻지 않음']];
const lockAfter = () => { const v = S.prefs && S.prefs.lockAfter; return LOCK_OPTS.some(([k]) => k === v) ? v : '1'; };
// 글 크기 (설정, this device's own): every text of the app — never the page of a paper — times --fs (put into the stylesheets as they are published: text_size of the sync)
const SIZE_OPTS = [['s', '작게', .93], ['m', '보통', 1], ['l', '크게', 1.1], ['x', '아주 크게', 1.2]];
const textSize = () => { const v = S.prefs && S.prefs.textSize; return SIZE_OPTS.some(([k]) => k === v) ? v : 'm'; };
let sized = false;
function sizeText() {
  const k = textSize(); if (k === 'm' && !sized) return;
  sized = true; document.documentElement.style.setProperty('--fs', SIZE_OPTS.find(([x]) => x === k)[2]);
}
let lockShown = false, lockOver = null, lockOpen = null, hiddenAt = 0, heldPin = null, lockWired = false, lockSync = false, lockClose = null, libStarting = false, heldSend = null, heldRetry = 0;
const PBKDF2_IT = 310000, LOCAL_TRIES = 5;
const dropVerifier = () => store.del('kv', 'lockv').catch(() => {});
const retireVerifier = async () => { await dropVerifier(); await store.put('kv', 'lockvGone', Date.now()).catch(() => {}); };   // (from now on this device opens only with the server's word)
async function pinDigest(pin, salt, it = PBKDF2_IT) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const b = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: it }, k, 256);
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
async function keepVerifier(pin) {
  if (lockAfter() === 'off') return retireVerifier();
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
  if (miss >= LOCAL_TRIES) { await retireVerifier(); return 'gone'; }
  await store.put('kv', 'lockv', { ...v, miss }).catch(() => {});
  return false;
}
// a PIN this device's digest took goes to the server at once, or as soon as it answers again (then it is forgotten)
function sendHeldPin() {
  if (!heldPin || !navigator.onLine || Date.now() < heldRetry) return Promise.resolve();
  if (!heldSend) api.after(heldSend = sendHeld().finally(() => { heldSend = null; }));   // (one at a time: several 423s at once send it once)
  return heldSend;
}
async function sendHeld() {
  const pin = heldPin;
  try { await api.unlock(pin, lockAfter() !== 'off'); if (heldPin === pin) heldPin = null; if (!(await store.get('kv', 'lockv').catch(() => 1))) keepVerifier(pin).catch(() => {}); }
  catch (e) {
    if (isOfflineErr(e) || e.code === 'auth') return;   // (no answer yet: again when the connection is back; signed out: the sign-in is up)
    if (e.code === 'locked') { heldRetry = Math.max(Date.now() + 60e3, e.until || 0); return; }   // (tries refused for a while — someone else's wrong ones from this address: kept, sent after)
    if (heldPin === pin) heldPin = null;
    if (e.code === 'pin') retireVerifier();   // (changed elsewhere: the old PIN opens nothing here any more)
    showLock({ message: e.code === 'pin' ? '비밀번호를 다시 넣어 주세요' : '비밀번호를 한 번 더 넣어 주세요' });
  }
}
const isOfflineErr = (e) => !e || e.name === 'AbortError' || api.isOffline(e) || api.isFate(e) || (e.status >= 500 && e.status < 600) || e.status === 404;   // (404: a server not yet updated; its owner's word on the room is fated's to act on)
function wireLock() {
  if (lockWired) return;
  lockWired = true;
  api.setLockedHandler(() => { if (heldPin) sendHeldPin(); else if (!document.querySelector('.lock-wrap')) showLock({ message: '오래 열어 두어 다시 잠갔습니다' }); });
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
  if (lockShown && opts.onOpen) lockOpen = opts.onOpen;
  if (lockShown) { const m = document.querySelector('.lock-gate .gate-s'); if (m && opts.message && !m.classList.contains('err')) m.textContent = opts.message; return; }
  lockShown = true; lockOpen = opts.onOpen || null; booted();
  // (a window of the browser's own kind — 근거함, a memo being written — stands above all else, the lock too: closed, and shown again after)
  const at = document.activeElement;
  document.querySelectorAll('dialog[open]').forEach((x) => x.close());
  if (syncOn) { lockSync = true; syncOn = false; clearTimeout(pullT); pullT = null; }
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  let pin = '', busy = false;
  const w = el('div', 'lock-wrap', `<div class="gate lock-gate"><div class="gate-card" role="dialog" aria-modal="true" aria-label="${esc(APP_NAME)} 잠금">
    <h1 class="brand-big">${esc(APP_NAME)}</h1>
    <p class="gate-s">${esc(opts.message || '비밀번호 6자리를 넣어 주세요')}</p>
    <div class="dots" aria-hidden="true">${'<i></i>'.repeat(6)}</div>
    ${padHtml()}
    </div>${GATE_LAW}</div>`);
  // (what is under it can be neither reached nor selected: Tab, ⌘A ⌘C, a screen reader)
  const under = [];
  lockOver = () => { for (const x of document.body.children) if (x !== w && !x.inert) { x.inert = true; under.push(x); } };   // (again for a shelf drawn while it stands)
  lockOver();
  document.body.appendChild(w);
  const msg = $('.gate-s', w), card = $('.gate-card', w);
  const draw = () => w.querySelectorAll('.dots i').forEach((d, i) => d.classList.toggle('on', i < pin.length));
  const fail = (text) => {
    pin = ''; draw(); busy = false;
    card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake');
    msg.classList.add('err'); msg.setAttribute('role', 'alert'); msg.textContent = text;
  };
  lockClose = () => { lockShown = false; lockClose = lockOver = null; window.removeEventListener('keydown', keys, true); w.remove(); under.forEach((x) => { x.inert = false; }); document.querySelectorAll('dialog:not([open])').forEach((x) => { x.showModal(); if (x.contains(at)) at.focus(); }); };
  const open = () => {
    hiddenAt = 0;
    lockClose();
    queueNotebook(800); queueEvidence(2000);
    if (lockSync) { lockSync = false; syncOn = true; lastTouch = Date.now(); pullLoop(); sendKept(); pull(); }
    if (lockOpen) lockOpen(); else window.dispatchEvent(new Event('unlocked'));
  };
  const press = async (k) => {
    if (busy) return;
    if (k === 'del') pin = pin.slice(0, -1); else if (pin.length < 6) pin += k;
    if (msg.classList.contains('err') && pin.length === 1) { msg.classList.remove('err'); msg.removeAttribute('role'); }
    draw();
    if (pin.length < 6) return;
    busy = true; msg.classList.remove('err'); msg.textContent = '확인하는 중…';
    // the digest kept here answers without the line; the server is told right after, and its refusal locks again
    const local = await checkLocal(pin).catch(() => null);
    if (local === true) { heldPin = pin; sendHeldPin(); open(); return; }
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 6000);
    try {
      await api.unlock(pin, lockAfter() !== 'off', ctl.signal);
      heldPin = null; keepVerifier(pin).catch(() => {});
      open(); return;
    } catch (e) {
      if (e.code === 'auth') { if (lockClose) lockClose(); return; }   // (signed out meanwhile: the sign-in screen is up)
      const wait = () => { const m = Math.max(1, Math.ceil(((e.until || Date.now()) - Date.now()) / 60000)); return m >= 60 ? '1시간' : m + '분'; };
      if (e.code === 'pin') { fail(`비밀번호가 다릅니다${e.left != null ? ` · ${e.left}번 남음` : ''}`); return; }
      if (e.code === 'locked') { fail(e.slow ? '시도가 많습니다 · 1분 뒤 다시 넣어 주세요' : `여러 번 틀렸습니다 · ${wait()} 뒤 다시 넣어 주세요`); return; }
      if (!isOfflineErr(e)) { fail('지금은 확인할 수 없습니다 · 잠시 뒤 다시 넣어 주세요'); return; }
      // no answer (offline, the server down, too slow): the digest's own word stands
      if (local === false) { fail('비밀번호가 다릅니다'); return; }
      if (local === 'gone') { fail('여러 번 틀렸습니다 · 이제 인터넷에 연결되어야 열 수 있습니다'); return; }
      // nothing kept here: a device signed in before the lock came (2026-12) has no digest yet — it opens as it did before
      // the lock, and the PIN goes to the server once it answers (a wrong one locks it again then); after a digest was
      // dropped for wrong PINs (a mark of it is kept), only online
      const none = (k) => store.get('kv', k).then((v) => !v, () => false);
      if (await none('lockv') && await none('lockvGone')) { heldPin = pin; open(); return; }
      fail(navigator.onLine ? '서버에 닿지 않습니다 · 잠시 뒤 다시 넣어 주세요' : '인터넷에 연결되어 있지 않습니다 · 인터넷에 연결되어야 열 수 있습니다');
    } finally { clearTimeout(timer); }
  };
  const typed = wirePad($('.pad', w), press);
  const keys = (e) => { e.stopPropagation(); if (e.metaKey || e.ctrlKey || e.altKey) { if (/^[acfpsx]$/i.test(e.key)) e.preventDefault(); return; } e.preventDefault(); typed(e); };
  window.addEventListener('keydown', keys, true);
}
// 설정: 잠금 끄기 asks the PIN (the server turns the mode off only with it); anything else is this device's own setting
function lockOffSheet(done) {
  let pin = '', busy = false;
  const box = sheet(`<h2>잠금 끄기</h2><p class="sheet-p">비밀번호를 넣어 주세요</p>
    <p class="gate-s lk-msg"></p><div class="dots lk-dots" aria-hidden="true">${'<i></i>'.repeat(6)}</div>
    ${padHtml('lk-pad')}`);
  const msg = $('.lk-msg', box);
  const draw = () => box.querySelectorAll('.lk-dots i').forEach((d, i) => d.classList.toggle('on', i < pin.length));
  let ok = false;
  const press = async (k) => {
    if (busy) return;
    if (k === 'del') pin = pin.slice(0, -1); else if (pin.length < 6) pin += k;
    draw(); if (pin.length < 6) return;
    busy = true; msg.classList.remove('err'); msg.textContent = '확인하는 중…';
    try { await api.unlock(pin, false); ok = true; heldPin = null; await retireVerifier(); closeSheet(); }
    catch (e) {
      pin = ''; draw(); busy = false; msg.classList.add('err');
      msg.textContent = e.code === 'pin' ? `비밀번호가 다릅니다${e.left != null ? ` · ${e.left}번 남음` : ''}` : e.code === 'locked' ? '여러 번 틀렸습니다 · 잠시 뒤 다시 해 주세요' : '인터넷에 연결되어 있어야 끌 수 있습니다';
    }
  };
  box.addEventListener('keydown', wirePad($('.lk-pad', box), press));
  const wrap = box.closest('.sheet-wrap');
  new MutationObserver((_, o) => { if (!wrap.isConnected) { o.disconnect(); done(ok); } }).observe(document.body, { childList: true });
}

/* ================= library ================= */
// what this device keeps of the shelf
async function readKept() {
  const kv = (k) => store.get('kv', k).catch(() => null), all = (s) => store.keys(s).catch(() => []);
  // (paperInfo2: this engine's lines; an older engine's, kept as paperInfo, are not taken again)
  const [kept, state, files, info, texts, asked, cited] = await Promise.all([kv('index'), store.get('kv', 'state'), all('files'), kv('paperInfo2'), all('texts'), kv('paperInfoAsked'), kv('citedYears'), loadTabs(), loadWritten(), uiLoad(), favLoad()]);
  S.index = kept || S.index;
  S.indexKnown = !!kept; S.indexSrc = kept ? 'store' : '';   // (a new device: the shelf is not known until the server says)
  if (kept) noteLastN();
  S.state = state || S.state;
  restorePositions();
  S.cached = new Set(files);
  S.info = info || {};
  texted = new Set(texts.map(String));
  infoAsked = asked || {};
  citedY = cited || {};
}
async function startLibrary(opened) {   // (opened: the lock stands, and is told so once its PIN is in)
  document.onkeydown = null;
  // (the PIN is in, the shelf not drawn, and nothing more of it has come for 12 s: said, with the page read again as the way on; it may yet come)
  let drawn = false;
  const slow = () => window.__shelfQuiet?.(() => { if (drawn) return; if (lockShown) slow(); else if (api.hasToken()) bootCard('책장을 여는 데 시간이 오래 걸립니다. 새 버전을 다시 받아 열어 보세요.'); });
  Promise.resolve(opened).then(slow);
  try { await openLibrary(opened, () => { drawn = true; }); } finally { drawn = true; }
}
async function openLibrary(opened, up) {
  await loadRest().catch(async () => { await opened; return loadRest(); });   // (a part that did not come is asked for once more)
  { const up = migratePrefs(S.prefs); if (up) { S.prefs = up; store.put('kv', 'prefs', S.prefs).catch(() => {}); } }   // (once: 여백 맞춤 on by default — reader.js)
  store.persist();
  await readKept();
  if (!api.hasToken()) return;   // (signed out meanwhile: the sign-in is up)
  up();
  renderShell();
  if (lockOver) lockOver();
  render();
  booted();
  if (opened) {
    await opened;
    await readKept();   // (another window may have written since)
    if (!api.hasToken()) return;
    renderBg();
  }
  shared.lastDepth = history.state?.depth || 0;
  lateWords();
  notebookInit();
  queueEvidence(4000);
  queueDrafts(5000);
  import('./app-judg.js').then((m) => m.start()).catch(() => {});   // 판결문 of our own: into 판례 검색 and what a number opens
  laws.lawIndex();   // the names of every filed law, so a citation in a paper links to its law from the first page read
  if (!wired) {   // once per page, even after signing in again
    wired = true;
    window.addEventListener('online', async () => { renderOffline(); if (!syncOn) return; queueNotebook(500); await flushOps(); refresh(); sendKept(); });
    window.addEventListener('offline', renderOffline);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden || !syncOn) return;
      queueNotebook(800);lastTouch = Date.now(); if (!pullT) pullLoop();
      sendKept(); pull();
    });
    window.addEventListener('popstate', (e) => { if (!e.state && !S.readerId) { history.replaceState({ depth: ++shared.lastDepth }, ''); openHash(); } else onPop(e); });   // (none: an address opened in this very window, over the place left)
  }
  // the place in the address: at once when this device has it, else when the server's list is in
  const named = /^#[rf]=(.+)$/.exec(location.hash)?.[1], here = S.indexKnown && (!named || !!folderById(named) || S.cached.has(named) && !!fileById(named));
  takeShared(); takeOpened();   // (files shared to 연구실 from another app, or opened with it: in as a drop)
  if (here) openHash();
  await refresh(true);
  if (!api.hasToken()) return;
  sendKept();   // changes kept while offline (or signed out: a device signed in again) go out now
  if (FIRST_PIN && ownKept() === null) api.me().then(noteOwn).catch(() => {});
  if (lockShown) lockSync = true;   // (a lock came up while the shelf was opening: its sync starts when the lock is opened)
  else { syncOn = true; lastTouch = Date.now(); pullLoop(); }
  setTimeout(() => pdfkit.warm(), 1500);
  setTimeout(uiPull, 2500);   // (the marks' names and the articles watched, as the other devices left them)
  watchSoon(12000);            // (the articles watched: counted again once a day, idle, no paper open)
  setTimeout(() => fetchAllMarks(), 4000);
  ocrSoon(6000);
  setTimeout(() => fillPaperInfo(), 9000);
  setTimeout(seedPapers, 7000);
  setTimeout(async () => {   // once a day: which outside sources answer from here (the server keeps the answer, for fixing what is blocked)
    if (Date.now() - ((await store.get('kv', 'diagAt').catch(() => 0)) || 0) < 864e5 || !navigator.onLine) return;
    store.put('kv', 'diagAt', Date.now()); api.diagnose().catch(() => {}); if (FIRST_PIN) api.me().then(noteOwn).catch(() => {});
  }, 20000);
  if (!here) openHash();
  tellSaved();
}
// 0128.kr/search (config.js open): the search alone, with no room behind it — its import map gives closed.js for the room's parts
async function openSearch() {
  await loadRest();
  S.indexKnown = true; S.view = { kind: 'all', folder: null };
  shared.lastDepth = history.state?.depth || 0;
  window.addEventListener('popstate', onPop);
  window.addEventListener('hashchange', () => { if (!history.state) location.reload(); });   // (another address of this page put in the bar)
  renderShell();
  if (/^#find&open=/.test(location.hash)) history.replaceState(history.state, '', location.hash.replace('&', '=&'));   // (a window over the first screen)
  // (the first screen has its place in the history from the start, so that Back comes to it)
  if (/^#(?:find|law|cases|papers)(?:=|$)/.test(location.hash)) openHash(); else { history.replaceState({ nav: navNow(), depth: shared.lastDepth }, ''); render(); }
  booted();
}
// the screen the address names: a paper, a folder, a search …
function openHash() {
  const m = /#r=([0-9a-f]{24}|new-\w{10})/.exec(location.hash), known = !!history.state;
  if (m && (fileById(m[1]) || freshOf(m[1]))) { if (!known) nav(); openFile(m[1], { replace: known, resume: true }); }   // (by its address: the shelf is put under it, for ‹ 책장 to go to)
  else {
    const h = /^#(find|law|cases|papers)(?:=(.*))?$/.exec(location.hash), f = /^#f=(.+)$/.exec(location.hash);
    if (!h && history.state?.nav?.q) S.q = history.state.nav.q;   // (책장's search, the page read again: only the history has its words)
    let openNo = '';   // (#cases=2007헌마1001&open=2007헌마1001: the decision's sheet open over its screen)
    if (h) {
      let raw = h[2] || '';
      const om = /&open=([^&]*)$/.exec(raw); if (om) { openNo = unhash(om[1]); raw = raw.slice(0, om.index); }
      const v = unhash(raw);
      S.view = { kind: h[1], folder: null };
      if (h[1] === 'find') { S.view.kind = 'all'; S.aq = v; }
      else if (h[1] === 'papers') {
        S.pq = v;
        // (the page read again: the same question in the order, kind, journal and years it was left in)
        const n = history.state && history.state.nav;
        if (n && n.kind === 'papers' && (n.pq || '') === v) { S.pk = n.pk; S.pjv = n.pjv || ''; S.pj = n.pj || ''; S.ks = n.ks || ''; S.nar = n.nar || null; }
      }
      else if (h[1] === 'cases') S.cq = v;
      else if (caseLike(v)) { S.view.kind = 'cases'; S.cq = v; }   // a link from when 판례 and 법령 were one screen: a case is 판례's
      else S.lq = v;
      render();
    }
    else if (f && folderById(f[1])) { S.view = { kind: 'home', folder: f[1] }; render(); }
    else if (/^#(?:docs|memos|trash)$/.test(location.hash)) { S.view = { kind: location.hash.slice(1), folder: null }; render(); }
    else if (WRITE_ON && (location.hash === '#write' || location.hash === '#polish')) { S.view = { kind: 'write', folder: null }; render(); }   // (#polish: 다듬기 by its name)
    else if (S.q) render();
    // (the page read again with a sheet open: the sheet keeps its place — a second one would be an empty step back. One that cannot
    // be made again leaves its place)
    const st = history.state, same = st && sameNav(st.nav, navNow());
    if (st?.sheet && same) { if (!st.rec || !reopenSheet(st.rec)) history.go(-1 - (st.chain || 0)); return; }
    if (!same) history.replaceState(null, '');
    nav();
    if (same) scrollBackTo(st.scroll || 0);
    if (openNo) { if (cases.caseQuery(openNo)) caseSheet(cases.caseQuery(openNo)); else if (laws.courtQuery(openNo)) courtSheet(openNo); }
  }
}

const syncTags = { lib: '', state: '', marks: '', marksId: '' };
let pullT = null, pulling = null, syncOn = false, wired = false;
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
// what the other devices have put, now (asked for again meanwhile: the same answer) → true; null: no answer
const pull = async () => (!syncOn || document.hidden || !navigator.onLine ? undefined : pulling ||= pullNow().finally(() => { pulling = null; }));
async function pullNow() {
  try {
    const id = S.readerId || '', held = { ...S.state.files };
    const r = await api.sync({ lib: syncTags.lib, state: syncTags.state, marks: id, mtag: id && id === syncTags.marksId ? syncTags.marks : '' });
    if (r.lib) {
      await takeIndex(r.lib);
      S.indexKnown = true; S.indexSrc = 'server'; noteGone();
      if (S.reader) {
        renderUsage(); readerSync(); const f = fileById(S.readerId);
        if (f && f.ocr && !S.reader.ocr) { const rd = S.reader; Promise.all([ocrData(f), textOf(f).catch(() => null)]).then(([d, t]) => { if (d) whenReaderIdle(rd, () => rd.setOcr(d.pages, t)); }).catch(() => {}); }
      } else renderBg();
      setTimeout(prefetch, 800); setTimeout(preparePending, 300); if (liveFiles().some(needsOcr)) ocrSoon();
    }
    if (r.libTag) syncTags.lib = r.libTag;
    if (Date.now() - (UI.pulled || 0) > 60e3) uiPull();   // (즐겨찾기, 연구 중 and the names given on another device: once a minute)
    if (r.state) { mergeState(r.state, held); await store.put('kv', 'state', S.state); if (!S.reader) renderBg(); }
    if (r.stateTag) syncTags.state = r.stateTag;
    if (id && r.marks && S.readerId === id) await takeMarks(id, r.marks.marks || [], r.marksTag);
    if (id && r.marksTag && S.readerId === id) { syncTags.marks = r.marksTag; syncTags.marksId = id; }
    return true;
  } catch (e) { return null; /* offline or busy: the next round */ }
}
// the paper being read went to the trash on another device (the library came from the server: pull, refresh, flushOps) —
// said once, with 되살리기; reading goes on. This device's own changes (doOps) are taken in quietly. again: a 한글 document is
// closed with words not saved, which this device keeps under that very file
const isGone = (f) => !!f && (!!f.trashed || folderTrashed(f.folder));
let readerGone = false;
function noteGone(quiet, again) {
  // (and the folder on the screen: render goes to the one it was in)
  const d = !quiet && !S.reader && !S.hwp && S.view.kind === 'home' && !S.q && S.view.folder;
  if (d && S.indexKnown && folderGone(d)) toast('다른 기기에서 휴지통으로 옮긴 폴더입니다', 10000, folderById(d)?.trashed ? { label: '되살리기', fn: () => doOps([{ op: 'restoreFolder', id: d }], '되살렸습니다') } : undefined);
  if (S.hwp ? S.hwp.busy : !S.reader) return;   // (저장 puts the file before it in the trash itself)
  const f = fileById(S.readerId), gone = isGone(f);
  if (gone && (!readerGone || again) && !quiet) toast('다른 기기에서 휴지통으로 옮긴 파일입니다', 10000, f.trashed ? { label: '되살리기', fn: () => doOps([{ op: 'restoreFile', id: f.id }], '되살렸습니다') } : undefined);
  readerGone = gone;
}
// the open paper's ★△✕ (and its tabs' titles) as the shelf now has them: after a pull, a flush of what was kept offline, a
// change made here or on another device (drawn only when they differ)
function readerSync() {
  if (!S.reader) return;
  const f = fileById(S.readerId);
  if (f && (f.stars || 0) !== (S.reader.stars || 0)) S.reader.setStars(f.stars || 0);
  if (f && (f.po ?? null) !== (S.reader.po ?? null)) S.reader.setPrinted(f.po ?? null);
  const ti = tabInfo(), sig = JSON.stringify(ti);
  if (sig !== shared.readerTabsSig) { shared.readerTabsSig = sig; S.reader.setTabs(ti); }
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
      let doc = null, rec = null;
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
          // (named only when the name is sure — KCI's record of the paper, or two witnesses; else it keeps its name and the catalogues are asked next: libraryInfo)
          c = await confirmOf(f, first); rec = c && c.known;
          if (c && c.name && nameFree(f)) set.name = c.name + '.pdf';
        } catch (e) { /* keeps its name */ }
        try { const th = await pdfkit.thumbnail(doc); await api.putMeta(f.id, 'thumb', th, 'image/jpeg'); await store.put('thumbs', f.id, th).catch(() => {}); set.thumb = true; } catch (e) { /* no picture */ }
        try {
          const t = stampPaper(await pdfkit.textIndex(doc, A), paperOf(c && c.line)); notePaper(f.id, t);
          await api.putMeta(f.id, 'text', await pdfkit.gzipJSON(t), 'application/gzip'); await store.put('texts', f.id, t).catch(() => {}); set.text = true;
          const scan = (await pdfkit.picturePages(doc, t.pages).catch(() => [])).length; if (scan) set.scan = scan;
        } catch (e) { /* not searchable */ }
        doc.destroy();
      }
      try {
        const r = await api.ops([{ op: 'updateFile', id: f.id, set }]);
        await takeIndex(r.index);
        if (set.scan) ocrSoon(1500);
        if (doc) { if (rec) await settleRecord(f.id, rec); else await confirmLater(f.id); libSoon(); }
        if (S.reader) { renderUsage(); readerSync(); } else renderBg();
      } catch (e) { break; }
    }
  } finally { preparing = false; }
}

// the 한글 documents with words not saved, as this device keeps them (app-hwp.js stash): id → { at, pages, name, kind, folder }
// (lost: they could not be read. 문서 says so and reads them again; those written in meanwhile stay)
async function loadWritten() {
  const since = S.written.lost ? S.written : [];
  try { S.written = new Map([...(await store.entries('kv', 'hwp:draft:')).map(([k, { bytes, ...d }]) => [k.slice(10), d]), ...since]); } catch (e) { S.written.lost = true; }
}
async function loadTabs() { S.lastPair = await store.get('kv','lastPair').catch(()=>null); try { S.tabs = (await store.get('kv', 'tabs')) || []; } catch (e) { S.tabs = []; } }

async function refresh(first) {
  if (first) syncTags.lib = syncTags.state = '';   // (signed in again on this page: nothing here is taken for the server's)
  const held = { ...S.state.files };
  try {
    // the same question as pull's, so the first pull after it is told only what has changed since
    // (a new device: the owner's folder colours and names come before the first drawing, not over it — unless they are late)
    const [r] = await Promise.all([api.sync({ lib: syncTags.lib, state: syncTags.state }, api.TIMEOUT.LONG), S.indexKnown || Promise.race([uiPull(), new Promise((ok) => setTimeout(ok, 2500))])]);
    if (r.lib) await takeIndex(r.lib);
    if (r.libTag) syncTags.lib = r.libTag;
    noteGone();
    const was = S.indexKnown; S.indexKnown = true; S.indexSrc = 'server'; noteLastN();
    if (r.state) { mergeState(r.state, held); await store.put('kv', 'state', S.state); }
    if (r.stateTag) syncTags.state = r.stateTag;
    if (S.reader) { renderUsage(); readerSync(); } else if (!was) render(); else renderBg();
    setTimeout(prefetch, 1500); setTimeout(preparePending, 600);
  } catch (e) {
    if (first && !api.isOffline(e) && e.code !== 'auth' && e.code !== 'app_locked') toast('책장을 불러오지 못했습니다. 잠시 뒤 다시 불러옵니다.');
    // (no answer on a device that had no shelf yet: the grey rows give way to a line that says so — not to '비어 있습니다')
    if (!S.indexKnown) { S.indexKnown = true; if (!S.reader) render(); }
  }
  renderOffline();
}

const liveFiles = () => S.index.files.filter((f) => !f.trashed && !folderTrashed(f.folder));
function folderTrashed(id) {
  let f = folderById(id), guard = 0;
  while (f && guard++ < 100) { if (f.trashed) return true; f = folderById(f.parent); }
  return false;
}
const folderGone = (id) => !folderById(id) || folderTrashed(id);
const fileById = (id) => S.index.files.find((f) => f.id === id);
// one of them that is not on the shelf — never saved yet (new-…), or its file gone since — as a file
const freshOf = (id) => { const d = S.written.get(id); return d && !fileById(id) ? { id, name: `${d.name || '새 문서'}.${d.kind || 'hwpx'}`, folder: d.folder ?? null, fresh: true } : null; };
const folderById = (id) => (id ? S.index.folders.find((f) => f.id === id) : null);
// the order the owner gave this level (순서 바꾸기), then by name: a level never put in order, a folder that came to it since.
// A level laid out freely (arrange.js) is read by its cells, { id: [line, column] }, and then a folder without one
const folderOrder = (id) => ((S.index.order || {})[id || 'top'] || {}).ids || [];
const folderCells = (id) => ((S.index.order || {})[id || 'top'] || {}).cells || null;
function childFolders(id) {
  const at = new Map(folderOrder(id).map((x, i) => [x, i])), n = (f) => at.get(f.id) ?? 1e9;
  const cells = folderCells(id), c = (f) => { const v = cells && cells[f.id]; return Array.isArray(v) ? v[0] * 1e3 + v[1] : 1e9; };
  return S.index.folders.filter((f) => (f.parent ?? null) === (id ?? null) && !f.trashed).sort((a, b) => c(a) - c(b) || n(a) - n(b) || a.name.localeCompare(b.name, 'ko'));
}
function folderPath(id) { const out = []; let f = folderById(id), g = 0; while (f && g++ < 50) { out.unshift(f); f = folderById(f.parent); } return out; }

// no internet, or the internet but no answer from the 책장 server (down, or its daily limit): each said as it is
function renderOffline() {
  const o = $('.offline'); if (!o) return;
  const down = navigator.onLine && api.serverDown();
  o.hidden = navigator.onLine && !down; $('.app').classList.toggle('no-net', !o.hidden);
  o.textContent = (down ? '서버에 닿지 않습니다' : '오프라인') + ' · 받아 둔 파일만 열립니다';
}

/* ---------- 연구 메모: read only the current room's local notebook ---------- */
// Cross-tab notifications carry no note text. The receiving tab rereads
// IndexedDB. The remote protocol runs unless this device turned it off.
let notebookBus=null, notebookTimer, notebookBusy=false, notebookAgain=false, notebookState=null, notebookReady=false;
const notebookAddr=()=>String(globalThis.SHELF_CONFIG?.api||'').replace(/\/+$/,'');
const notebookAllowed=()=>!!ROOM&&!!notebookAddr()&&api.hasToken()&&!lockShown&&!!$('.app')&&api.base()===notebookAddr()&&navigator.onLine!==false;
// (said on the 메모 screen and over a paper's memos only when something is wrong; what is in both stores goes by one switch)
const notebookInfo=()=> notebookState?.enabled===false ? '동기화 꺼짐' : [evidenceTrouble,shared.notebookStatus].find(t=>t===FULL||t?.startsWith(NOT_YET)) || '';
let evidenceTrouble='';
const FULL='메모가 많아 동기화하지 못합니다 · 백업해 주세요', NOT_YET='동기화하지 못했습니다 · ';
function notebookLabel(){
  const line=$('.mm-state'), off=notebookState?.enabled===false, trouble=notebookInfo();
  if(line){
    line.hidden=!trouble;
    $('span',line).textContent=trouble;
    Object.assign($('button',line),{textContent:off?'켜기':'다시 시도',disabled:notebookBusy,hidden:off&&!notebookReady});
  }
  for(const span of document.querySelectorAll('[data-notebook-status]'))span.textContent=trouble;
}
function reloadNotebook(){
  shared.memoSnapshotDirty=true;
  if(S.view.kind==='memos'&&!S.readerId) $('.mm')?._reload?.();
  const rd=S.reader;
  if(rd&&!rd.dead){
    const read=()=>{if(rd.dead)return;rd.memoReady=false;rd.loadMemos();};
    if(rd.memoLoading)rd.memoLoading.then(read);else read();
  }
}
function notifyNotebook(kind='change'){
  try{notebookBus?.postMessage(kind);}catch{}
  if(kind==='change')queueNotebook(900);
}
async function notebookRequest(path='',data){
  const r=await roomRequest('memos')(path,data);
  if(r?.format!=='0128-reading-memos'||r.room!==ROOM||r.version!==1)throw new Error('notebook version');
  return r;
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
      notebookBus.onmessage=e=>{
        if(!api.hasToken()||!$('.app'))return;
        if(e.data==='settings')notebookInit();
        else if(e.data==='change'||e.data==='merged'){
          reloadNotebook();
          if(e.data==='change')queueNotebook(1200);
        }
      };
    }catch{}
  }
  try{
    notebookState=await store.get('kv',store.notebookKey(ROOM));
    // the 연구 메모 go to the room's server unless this device has turned that off (동기화 끄기): a device that never chose
    // starts with it on (the owner's choice, 2026-12)
    if(!notebookState&&api.hasToken()){
      const state={enabled:true,epoch:rid(18),tag:'',base:[]};
      await store.put('kv',store.notebookKey(ROOM),state);notebookState=state;notifyNotebook('settings');
    }
  }catch{   // (not known: nothing goes until it is)
    notebookState=null;shared.notebookStatus=NOT_YET+'잠시 뒤 다시 합니다';notebookLabel();
    clearTimeout(notebookTimer);notebookTimer=setTimeout(notebookInit,5000);return;
  }
  shared.notebookStatus='';notebookLabel();queueNotebook(2500);
}
function queueNotebook(delay){
  if(!notebookState?.enabled)return;
  clearTimeout(notebookTimer);
  if(delay<5000){
    shared.notebookStatus=navigator.onLine===false?'이 기기에 저장 · 연결되면 동기화':'동기화 대기 중';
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
    on?'메모와 대목, 논문 제목을 서버에 두고 동기화를 켠 기기에서 함께 봅니다.':'올려 둔 메모와 이 기기의 메모는 그대로 남습니다.',on?'켜기':'끄기'))return;
  if(!api.hasToken()||lockShown)return;
  try{
    const state={enabled:on,epoch:rid(18),tag:'',base:[]};
    await store.put('kv',key,state);notebookState=state;shared.notebookStatus='';clearTimeout(notebookTimer);
    notebookLabel();notifyNotebook('settings');if(on){queueNotebook(1);queueEvidence(1);}
  }catch{toast('동기화 설정을 저장하지 못했습니다');}
}
async function syncNotebook(){
  if(!notebookState?.enabled||notebookBusy)return;
  if(!notebookAllowed()||document.hidden){
    shared.notebookStatus='이 기기에 저장 · 동기화 대기 중';notebookLabel();return;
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
    if (result.status === 'complete') shared.notebookStatus = '동기화 완료';
    if (result.status === 'stopped' && notebookState?.epoch === epoch) {
      notebookState = await store.get('kv', store.notebookKey(ROOM));
      shared.notebookStatus = '동기화 대기 중';
    }
  }catch(e){
    if(e.status===409)wait=3500;
    shared.notebookStatus=e.status===413?FULL:
      e.status===409?'다른 기기에서 고친 것을 맞추는 중':NOT_YET+'2분 뒤 다시 합니다';
  }finally{
    notebookBusy=false;notebookLabel();
    if(api.hasToken())queueNotebook(notebookAgain?1600:wait);
  }
}

// 근거함 on the room's server too (evidence.js syncEvidence): a round a few seconds after the shelf opens, after 메모에 담기
// is closed, when the app comes back or the connection does, and every 5 minutes; never while its window is open or locked, nor
// where 동기화 is turned off.
let evidenceRun=null;
// a round asked for: of two times, the sooner
const soonest=(run)=>{
  let timer=0, due=0;
  const ask=(delay)=>{ const at=Date.now()+delay; if(!api.hasToken()||(timer&&due<=at))return; clearTimeout(timer); due=at; timer=setTimeout(()=>{timer=0;run();},delay); };
  ask.stop=()=>{ clearTimeout(timer); timer=0; };
  return ask;
};
const queueEvidence=soonest(()=>syncEvidenceNow());
const roomRequest=(name)=>async(path='',data)=>{
  if(!notebookAllowed())throw new Error('offline');
  const response=await api.ask('/'+name+path,30000,{redirect:'error',...(data?{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify(data)}:{})});
  if(!response.ok)throw Object.assign(new Error(name+' request'),{status:response.status});
  return response.json();
};
const evidenceRequest=roomRequest('evidence');
async function syncEvidenceNow(){
  const live=()=>notebookAllowed()&&!document.hidden&&notebookState?.enabled&&!document.querySelector('.ev-dialog');
  while(evidenceRun)await evidenceRun;
  if(!api.hasToken())return;
  if(!live()){queueEvidence(300000);return;}
  return evidenceRun=(async()=>{
    let wait=300000;
    try{
      const {syncEvidence}=await import('./evidence.js');
      const onMerge=()=>{ shared.memoSnapshotDirty=true; if(S.view.kind==='memos')$('.mm')?._reload?.(); notifyNotebook('merged'); };
      const wiped=await store.get('kv',WIPED), end=await syncEvidence({room:ROOM,store,request:evidenceRequest,active:live,onMerge});
      if(end==='retry')wait=3000;
      if(wiped&&end==='complete')await store.del('kv',WIPED);
      evidenceTrouble='';
    }catch(e){
      // (409: written meanwhile elsewhere — again soon; 404: a server without the 근거함 yet — again in a while)
      wait=e&&e.status===409?3500:e&&e.status===404?1800000:300000;
      if(e?.status===413)evidenceTrouble=FULL;
      else if(wait===300000)evidenceTrouble=NOT_YET+'5분 뒤 다시 합니다';
    }finally{evidenceRun=null;notebookLabel();queueEvidence(wait);}
  })();
}
document.addEventListener('close',(e)=>{ if(e.target?.classList?.contains('ev-dialog'))queueEvidence(800); },true);
document.addEventListener('visibilitychange',()=>{ if(!document.hidden&&$('.app'))queueEvidence(2000); });
window.addEventListener('online',()=>{ if($('.app'))queueEvidence(2000); });
// the line is back: what could not be had is asked for again (each 다시 시도 on the screen)
window.addEventListener('online', () => { for (const b of document.querySelectorAll('.ask-again')) if (b.offsetParent) b.onclick(); });
// 내 원고 on the room's server too (drafts.js syncDrafts): a round after the shelf opens, after a draft is saved, when the writing
// pane opens or closes, when the app or the connection comes back, and every 5 minutes. A server without it (404): the drafts
// stay on this device and it is asked again in half an hour.
let draftsRun=null, draftsNone=0, draftsSaved=false;
const draftsRequest=roomRequest('drafts'), draftsLater=soonest(()=>syncDraftsNow());
function queueDrafts(delay,saved){ if(saved){ draftsSaved=true; if(S.view.kind==='memos')$('.mm')?._reload?.(); }   // (쓴 곳)
  draftsLater(Math.max(delay,draftsNone-Date.now())); }
async function syncDraftsNow(now){   // (now: at a sign-out, whatever was found before)
  while(draftsRun)await draftsRun;
  if(!api.hasToken())return;
  noteDrafts();   // (what this device holds is known without the server)
  if(!now&&(!notebookAllowed()||(document.hidden&&!draftsSaved))){queueDrafts(300000);return;}
  return draftsRun=(async()=>{
    let wait=300000;
    draftsSaved=false;
    try{
      const {syncDrafts}=await import('./drafts.js');
      const round=()=>syncDrafts({room:ROOM,store,request:draftsRequest,active:notebookAllowed});
      // (one window of this browser at a time: they share the drafts and what was last agreed on)
      const r=navigator.locks?await navigator.locks.request('drafts-'+ROOM,{ifAvailable:true},(l)=>l?round():{status:'retry'}):await round();
      if(r.status==='retry')wait=3000;
      if(r.copies)toast(`동시에 고친 원고 ${r.copies}편 · 충돌 사본으로 보존`,6000);
      draftsNone=0;
    }catch(e){ if(e&&e.status===404)draftsNone=Date.now()+1800000; }
    finally{draftsRun=null;noteDrafts();queueDrafts(wait);}
  })();
}
async function draftsLeft(){ const {unsentDrafts}=await import('./drafts.js'); return unsentDrafts(store,ROOM); }
document.addEventListener('visibilitychange',()=>{ if(!document.hidden&&$('.app'))queueDrafts(2000); });
window.addEventListener('online',()=>{ if($('.app'))queueDrafts(2000); });
let texted = new Set();         // the papers whose texts are kept on this device
let citedY = {};
let infoAsked = {};
export { INBOX, CONFIG, NO, homeUrl, loadRest, loadWritten, readKept, waiting, showLock, goTo, gateCard, shared, pdfkit, A, Reader, gradeSVG, penDraw, readOrder, isMark, naming, cases, laws, papers, research, biblio, bills, kci, moleg, rules, precq, hjq, kciq, pfind, ccnews, verify, bulk, write, $, unbidi, unbroken, esc, safeHref, el, VERSION, ERR_MAX, errList, noNet, unreached, offline, S, I, ROOM, APP_NAME, LOCAL_KCI, WRITE_ON, VIEWS, SRC, isSrc, signOutHere, counted, sendWaiting, leaveDevice, LOCK_OPTS, lockAfter, SIZE_OPTS, textSize, sizeText, lockShown, lockOffSheet, pulling, syncOn, pull, noteGone, readerSync, liveFiles, folderTrashed, folderGone, fileById, freshOf, folderById, folderOrder, folderCells, childFolders, folderPath, notebookTimer, notebookBusy, notebookState, notebookInfo, notebookLabel, notifyNotebook, reloadNotebook, checkNotebook, queueNotebook, toggleNotebook, syncNotebook, texted, citedY, infoAsked, notebookReady, queueEvidence, syncEvidenceNow, queueDrafts };

boot().catch(bootFail);
