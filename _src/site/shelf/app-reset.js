// 책장 (app.js's part): 설정 › 초기화 — the look of the app put back to its start, and this device made fresh
import * as api from './api.js';
import * as store from './store.js';
import { $, el, esc, S, ROOM, noteSrc, sizeText, unreached, offline, fileById, notebookState, syncEvidenceNow, counted, sendWaiting, leaveDevice } from './app.js';
import { UI, uiPush, setMarkFilter } from './app-prefs.js';
import { FV, favPush } from './app-favs.js';
import { KH, kciHiddenReady, kciPush } from './app-kci.js';
import { asIcons, setFolderView } from './app-folders.js';
import { exportAllMarks } from './app-marks.js';
import { openFile } from './app-reading.js';
import { afterSheet, confirmBox, hideToast, sheet, toast } from './app-ui.js';

/* ================= 화면 설정 되돌리기 ================= */
// what was chosen of how the app looks and is laid out, and nothing made: the pen in hand, the lock, 받아 두기 and the names stay
const LOOK_PREFS = ['textSize', 'fitText', 'paper', 'contrast', 'cjFold'];   // (S.prefs)
const LOOK_LOCAL = ['shelf.railFold', 'shelf.favs.open', 'shelf.srcTab', 'shelf.markFilter', 'shelf.paperView', 'shelf.citedYears',
  'shelf:cn-side', 'shelf:cn-tab', 'shelf:ct-tab', 'shelf:ct-area', 'hwp:zoom', 'hwp:size'];
const forget = (ks) => { for (const k of ks) try { localStorage.removeItem(k); } catch (e) { /* blocked storage keeps nothing */ } };

async function resetLook() {
  const list = !asIcons();   // (the one choice of the look that all devices share)
  if (!(await confirmBox('화면 설정 되돌리기', '글 크기, 목록 모양과 정렬, 읽기 화면의 보기, 접고 펼친 칸을 처음 상태로 되돌립니다. 올린 파일, 표시, 메모는 그대로입니다.'
    + (list ? ' 폴더는 다른 기기에서도 아이콘으로 보입니다.' : ''), '되돌리기'))) return;
  noteSrc('all');
  forget(LOOK_LOCAL);
  for (const k of LOOK_PREFS) delete S.prefs[k];
  store.put('kv', 'prefs', S.prefs).then(() => bus?.postMessage('look')).catch(() => {});
  sizeText();
  $('.app')?.classList.remove('rail-folded');
  S.sort = 'added'; FV.open = false;
  if (list) setFolderView('icon');
  setMarkFilter('');   // (draws the screen again)
  toast('화면 설정을 처음 상태로 되돌렸습니다');
}

/* ================= 이 기기 초기화 ================= */
const PREFIX = ROOM === '1502' ? 'shelf-' : `shelf${ROOM}-`;
const HERE = new URL('./', location.href).href, INBOX = 'shelf-inbox:' + HERE;
const ownCache = (n) => n.startsWith(PREFIX + 'app-') || n === PREFIX + 'vendor' || n === PREFIX + 'fonts' || n === INBOX;

// another window of this room would write back what it holds: asked for before, and told after (one asleep hears it as it wakes)
const bus = typeof BroadcastChannel === 'function' ? new BroadcastChannel('shelf-reset-' + ROOM) : null;
let answered = false;
if (bus) bus.onmessage = async ({ data }) => {
  if (data === 'who' && $('.app')) bus.postMessage('me');
  if (data === 'me') answered = true;
  if (data === 'gone') location.reload();
  if (data === 'look') { S.prefs = (await store.get('kv', 'prefs').catch(() => null)) || S.prefs; sizeText(); }   // (else its next choice would write the old look back)
};
async function otherWindow() {
  if (!bus) return false;
  answered = false; bus.postMessage('who');
  await new Promise((ok) => setTimeout(ok, 400));
  return answered;
}

// the memos the server does not have as they are here (changed, new or deleted since), by name: those written in a paper, and
// those kept under an issue — one memo may be both, and is one name
const nameOf = (k) => { const id = JSON.parse(k)[2]; try { return store.placeOf(id)[4] || id; } catch (e) { return id; } };
async function evidenceLeft() {
  const prefix = 'evidence:v1:' + JSON.stringify([ROOM]).slice(0, -1) + ',';
  const base = (await store.get('kv', 'evidence-sync:' + ROOM))?.base || {}, rows = new Map((await store.entries('kv', prefix)).map(([k, r]) => [k.slice(prefix.length), r]));
  return [...[...rows].filter(([k, r]) => base[k] !== r.rev).map(([k]) => k), ...Object.keys(base).filter((k) => !rows.has(k))].map(nameOf);
}
async function memosLeft() {   // (all of them when their sync is off)
  const st = await store.get('kv', store.notebookKey(ROOM)), now = store.notebookRevisions(await store.readingMemoRecords(ROOM, { strict: true }));
  if (!st?.enabled) return now.map(([, id]) => id);
  const base = new Map((st.base || []).map(([f, id, rev]) => [f + id, [rev, id]]));
  const left = now.filter(([f, id, rev]) => { const was = base.get(f + id); base.delete(f + id); return was?.[0] !== rev; }).map(([, id]) => id);
  left.push(...[...base.values()].map(([, id]) => id));
  return left.length || !st.pending ? left : ['pending'];
}
// words of the 메모 screen that could not be stored (app-memo-store.js)
const memoWords = () => { try { return JSON.parse(localStorage.getItem('memo-late:' + ROOM)).map((x, i) => 'late' + i); } catch (e) { return []; } };
// the papers with a memo being written and not saved (its window comes back when the paper is opened)
function memoDrafts() {
  const head = 'memo-draft:reading-memos:', ids = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k.startsWith(head)) { const [room, id] = JSON.parse(k.slice(head.length)); if (room === ROOM && fileById(id)) ids.push(id); }
  }
  return ids;
}
async function sharedIn() {   // PDFs shared to the app and not taken in yet
  if (!window.caches || !(await caches.has(INBOX))) return 0;
  return (await (await caches.open(INBOX)).keys()).filter((r) => !S.uploads.some((u) => u.inbox === r.url)).length;
}

// everything sent, then what is still only here: rows of [kind, words], and the way on that a kind has. orphans: 한글 documents
// written in whose file is no longer on the shelf, which the server has no place for
async function sendAll() {
  const sent = await sendWaiting();
  if (!sent) throw new Error('unread');
  const queues = () => [UI.q, FV.q, KH.q].reduce((n, q) => n + Object.keys(q).length, 0);
  await uiPush();
  await kciHiddenReady().catch(() => {}); await kciPush();   // (its queue is read from the device by the first of the two)
  for (let n = Infinity; Object.keys(FV.q).length < n;) { n = Object.keys(FV.q).length; await favPush(); }   // (a hundred at a time)
  let evidence = [];
  for (let i = 0; i < 3; i++) { await syncEvidenceNow(); evidence = await evidenceLeft(); if (!evidence.length) break; }
  const writing = memoDrafts(), memos = new Set([...await memosLeft(), ...evidence, ...memoWords()]).size;
  return {
    orphans: sent.keys.filter((k) => /^hwp:draft:/.test(k) && !fileById(k.slice(10))).length,
    rows: [...sent.rows, ...counted([['memos', memos, '메모 #개' + (notebookState?.enabled ? '' : ' (동기화 꺼짐)')],
      ['queues', queues(), '즐겨찾기와 설정 변경 #건'], ['shared', await sharedIn(), '공유받은 파일 #개'], ['writing', writing.length, '쓰던 메모가 있는 논문 #편']])],
    ways: { marks: ['파일로 받기', exportAllMarks], memos: ['메모 열기', () => $('[data-view="memos"]').click()],
      docs: ['열기', () => openFile(sent.docs[0])], writing: ['열기', () => openFile(writing[0])] },
  };
}
function stopped(rows, ways) {
  const box = sheet(`<h2>초기화하지 않았습니다</h2><p class="sheet-p">이 기기에만 있고 서버에 올라가지 않은 것이 있습니다. 모두 올라간 뒤에 초기화할 수 있습니다.</p>
    <ul class="devs">${rows.map(([kind, t]) => `<li><span>${esc(t)}</span>${ways[kind] ? `<button type="button" class="btn small" data-way="${kind}">${ways[kind][0]}</button>` : ''}</li>`).join('')}</ul>`);
  $('.devs', box).onclick = (e) => { const b = e.target.closest('[data-way]'); if (b) afterSheet(ways[b.dataset.way][1]); };
}

let busy = false;
async function resetDevice() {
  if (busy) return;
  if (navigator.onLine === false) { toast(unreached('초기화할 수 있습니다'), 4200); return; }
  if (!(await confirmBox('이 기기 초기화', '이 기기에 받아 둔 파일, 설정, 최근 검색, 열어 둔 탭을 지우고 로그아웃합니다. 올린 파일, 표시, 메모는 그대로입니다.', '초기화', true)) || busy) return;
  busy = true;
  const app = $('.app');
  app.inert = true;   // (nothing is written while it is counted and let go)
  try {
    toast('이 기기에만 있는 것을 서버에 올리는 중입니다…', 1e9);   // (until the act ends)
    if (await otherWindow()) { toast('다른 창에도 연구실이 열려 있습니다. 그 창을 닫고 다시 초기화하세요.', 6000); return; }
    await api.me(8000);   // (a server that says nothing holds the screen no longer than this)
    const { rows, ways, orphans } = await sendAll();
    if (rows.length || orphans) hideToast();
    if (rows.length) { stopped(rows, ways); return; }
    if (orphans && !(await confirmBox('저장하지 않은 한글 문서', `책장에서 지운 한글 문서 ${orphans}개에 저장하지 않은 내용이 있습니다. 서버에 올릴 수 없어 초기화하면 사라집니다.`, '지우고 초기화', true))) return;
    await leaveDevice(true);   // (the server's word first: when it does not come, nothing here is touched)
    forget(['hwp:zoom', 'hwp:size', 'sd-last:' + ROOM, 'lab-draft-type:' + ROOM]);
    bus?.postMessage('gone');
    try { for (const n of await caches.keys()) if (ownCache(n)) await caches.delete(n); } catch (e) { /* no caches here */ }
    try { for (const r of await navigator.serviceWorker.getRegistrations()) if (r.scope === HERE) await r.unregister(); } catch (e) { /* no worker here */ }
    S.uploads = [];
    location.reload();
  } catch (e) {
    if (!api.hasToken()) { location.reload(); return; }   // (let go by the server, and then stopped: the sign-in, over what is left)
    toast(offline(e) ? unreached('초기화할 수 있습니다') : '초기화하지 못했습니다. 잠시 뒤 다시 해 주세요.', 6000);
  } finally { busy = false; app.inert = false; }
}

// 설정's section, after 로그인된 기기
function resetSection(box) {
  const row = (k, t, sub) => `<button type="button" class="rs-row" data-reset="${k}"><b>${t}</b><small>${sub}</small></button>`;
  const sec = el('section', 'rs', `<h3>초기화</h3>${row('look', '화면 설정 되돌리기', '글 크기, 목록 모양, 접고 펼친 칸')}${row('device', '이 기기 초기화', '받아 둔 자료를 지우고 로그아웃')}`);
  sec.onclick = (e) => { const k = e.target.closest('[data-reset]')?.dataset.reset; if (k) (k === 'look' ? resetLook : resetDevice)(); };
  $('.devs', box).closest('section').after(sec);
}

export { resetSection };
