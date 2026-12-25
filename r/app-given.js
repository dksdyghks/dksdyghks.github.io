// 책장 (app.js's part): this 연구실 was given to someone else — the server's own word, 'given' (api.js). What this device keeps of it
// goes (config.js, leave: as the next 연구실 opens here, once the server has said it again). What never reached the server is offered
// first, to whoever opens this device's lock: the new user may be the one sitting at it
import * as store from './store.js';
import { $, el, esc, S, ROOM, CONFIG, NO, APP_NAME, INBOX, counted, fileById, goTo, loadRest, lockAfter, lockShown, readKept, showLock, waiting } from './app.js';
import { marksFile } from './app-marks.js';
import { backupParts, lateWords } from './app-memo-store.js';
import { closeReader } from './app-reading.js';
import { memoDraftKey, memosWaiting } from './app-reset.js';
import { saveFile } from './app-share.js';
import { confirmBox, hideToast, toast } from './app-ui.js';
import { toText } from './draftmodel.js';
import { readAll } from './drafts.js';
import { ZipWriter, crc32, safeName, unique } from './zipkit.js';

// day: from when on the copies may go (0: now)
function leave(day) {
  CONFIG.leave(day);
  history.replaceState({ given: true }, '', location.pathname + location.search);   // (what was last looked for stands in the address; given: for the first screen of who comes after, app.js firstGate)
  goTo(CONFIG.no ? '' : '/r/?' + ROOM);
}

const isDoc = (k) => k.startsWith('hwp:draft:');
// what is only here, in words. Not the places read, the folders or the favourites: they are nothing without the shelf
async function unsent() {
  await loadRest(); await readKept(); await lateWords();
  S.uploads = [];   // (what a phone holds of them is counted as it lies in the inbox)
  const { keys, rows } = await waiting(), memos = await memosWaiting();
  return [...rows.filter(([kind]) => /^(?:marks|drafts|up)$/.test(kind)), ...counted([['docs', keys.filter(isDoc).length, '저장 전 한글 문서 #개']]), ...memos.rows].map(([, words]) => words);
}

// all that was made here, in one ZIP
async function bundle() {
  const zip = new ZipWriter(), parts = [], names = new Set();
  const add = async (name, blob) => {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    parts.push(zip.head(unique(names, safeName(name)), bytes.length, crc32(bytes)), bytes);
  };
  const marks = await marksFile(), drafts = await readAll(store, ROOM), { writing } = await memosWaiting();
  if (marks) await add(marks.name, marks);
  for (const part of await backupParts()) await add(`메모-${NO}.json`, part);
  for (const d of drafts) await add(`원고 ${d.title || '제목 없는 글'}.txt`, new Blob([toText(d)]));
  for (const id of writing) {
    const words = Object.values(JSON.parse(localStorage.getItem(memoDraftKey(id))));
    await add(`쓰던 메모 ${fileById(id).name}.txt`, new Blob([words.map((w) => [w.at.quote, w.body, w.topics].filter(Boolean).join('\n')).join('\n\n')]));
  }
  for (const k of (await store.keys('kv')).filter(isDoc)) await add(fileById(k.slice(10))?.name || '한글 문서.hwpx', (await store.get('kv', k)).bytes);
  if (window.caches && await caches.has(INBOX())) {
    const inbox = await caches.open(INBOX());
    for (const req of await inbox.keys()) { const r = await inbox.match(req); await add(decodeURIComponent(r.headers.get('x-name') || '') || '파일.pdf', await r.blob()); }
  }
  return new File([...parts, zip.end()], `${APP_NAME} ${store.localDay()}.zip`, { type: 'application/zip' });
}

export async function given(until) {
  const left = until > Date.now() ? await unsent().catch(() => null) : [];
  if (left && !left.length) return leave(0);
  // (signed out here, or a lock that only the server could open now: nobody at this device can be known for him)
  const [token, lock] = await Promise.all([store.get('kv', 'token'), store.get('kv', 'lockv')]);
  if (!left || !token || (lockAfter() !== 'off' && !lock)) return leave(until);
  if (lockShown) await new Promise((opened) => {
    showLock({ message: '사용자가 바뀌었습니다. 쓰던\u00a0분은 비밀번호를 넣어 주세요.', onOpen: opened });
    const other = el('button', 'btn ghost gate-other', '새 사용자로 들어가기');
    other.type = 'button'; other.onclick = () => leave(until);
    $('.lock-gate .gate-card').append(other);
  });
  if (S.readerId) closeReader(true, true);
  document.body.innerHTML = `<div class="gate"><div class="gate-card"><h1 class="brand-big">${esc(APP_NAME)}</h1><h2 class="gate-k">보내지 못한 내용이 있습니다.</h2><p class="gate-s">${esc(left.join(', '))}</p>
    <p class="gate-note">사용자가 바뀐 연구실이라 서버에 보낼 수 없습니다.</p><div class="row-btns"><button type="button" class="btn danger ghost" data-act="drop">지우기</button><button type="button" class="btn primary" data-act="keep">받아 두기</button></div></div></div>`;
  const drop = async (title, text) => { if (await confirmBox(title, text, '지우기', true)) leave(0); };
  let file = null;
  const acts = {
    drop: () => drop('지우기', '이 기기에만 있는 내용이 사라집니다. 되돌릴\u00a0수\u00a0없습니다.'),
    async keep() {
      if (!file) toast('모으는 중…', 30000);
      try { file ||= await bundle(); } catch (e) { toast('파일을 만들지 못했습니다. 다시 눌러 주세요.', 5000); return; }
      hideToast();
      if (await saveFile(file)) await drop('이 기기에서 지우기', '파일을 받았는지 먼저 확인해 주세요. 지우면 되돌릴\u00a0수\u00a0없습니다.');
    },
  };
  $('.gate-card').onclick = async (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    b.disabled = true;
    await acts[b.dataset.act]();
    b.disabled = false;
  };
}
