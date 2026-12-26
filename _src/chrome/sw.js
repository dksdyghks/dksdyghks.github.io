// The PDF that Chrome saved for an original pressed in the room: read from the disk, handed to the room's page, the room brought to the front.
import { WAIT, answers, fileUrl, isPdf, pressFrom, siteOf } from './which.js';

const PART = 6e6;   // bytes in one message (Chrome takes 64 MB, as text)
// This worker sleeps between two events: what it knows is in Chrome's memory (never on the disk), and is changed by one event at a time.
const memory = chrome.storage.session;
let known = memory.get({ pressed: [], tabs: {}, fronts: {}, other: 0 });   // (other: when a file no press was waiting for came)
const note = (change) => (known = known.then(async (k) => { await change(k); await memory.set(k); return k; }));
const tell = (room, m) => chrome.tabs.sendMessage(room, m);
const inFront = () => chrome.tabs.query({ active: true, lastFocusedWindow: true }).then(([t]) => t?.id);

chrome.runtime.onMessage.addListener((m, { tab: { id: room } }) => {
  if (m.gone) note((k) => {
    const old = Date.now() - WAIT;
    k.pressed = [...k.pressed.filter((p) => p.at > old && !(p.room === room && p.url === m.gone.url)), { room, ...m.gone }];
    for (const id in k.tabs) if (k.tabs[id].at < old) delete k.tabs[id];
  });
  if (m.back) back(room);
  if (m.settings) chrome.tabs.create({ url: m.settings === 'shown' ? 'chrome://settings/content/pdfDocuments' : 'chrome://extensions/?id=' + chrome.runtime.id });
});
// (a tab opened by a page has not begun to load yet when it is told of; one opened by hand has, and is in front)
chrome.tabs.onCreated.addListener((t) => note((k) => { k.tabs[t.id] = { by: t.openerTabId, at: t.lastAccessed, own: t.active && t.status === 'loading' }; }));
// Chrome shows the PDF in its own viewer, which alone sets a tab's zoom by hand. (Noted at once: the tab may be shut before the person is back)
chrome.tabs.onZoomChange.addListener(({ tabId, zoomSettings }) => {
  if (zoomSettings.mode === 'manual') note((k) => { const press = pressFrom(tabId, k.pressed, k.tabs); if (press) press.shown = true; });
});
chrome.downloads.onCreated.addListener(({ id }) => {
  const front = inFront();
  note(async (k) => { k.fronts[id] = await front; });
});
chrome.downloads.onChanged.addListener(async ({ id, state }) => {
  if (state?.current !== 'complete') return;
  const [item] = await chrome.downloads.search({ id });
  if (!item || siteOf(item.url) === '0128.kr') return;   // (off Chrome's list already; the room's own file)
  let to = null;
  const look = () => note((k) => {
    to = isPdf(item) ? answers(item, k.fronts[id], k.pressed, k.tabs) : null;
    if (to) to.press.done = Date.now();   // (one file for one press)
  });
  await look();
  if (!to) { await new Promise((ok) => setTimeout(ok, 500)); await look(); }   // (a small file can be here before the word of its press)
  note((k) => { delete k.fronts[id]; if (!to) k.other = Date.now(); });
  if (to) hand(item, to);
  else back(await inFront());
});

async function hand(item, { press: { room, name }, sure }) {
  const bytes = await fetch(fileUrl(item.filename)).then((r) => r.bytes()).catch(() => null);
  if (!bytes?.length) await tell(room, { say: await chrome.extension.isAllowedFileSchemeAccess() ? 'other' : 'unread' });
  for (let at = 0; at < bytes?.length; at += PART) {
    await tell(room, { id: item.id, part: bytes.subarray(at, at + PART).toBase64(), last: at + PART >= bytes.length, file: item.filename.split(/[\\/]/).pop(), name: sure ? name : '' });
  }
  const { windowId } = await chrome.tabs.update(room, { active: true });
  chrome.windows.update(windowId, { focused: true });
}

// The person is back in the room. Said once for each press there: that Chrome shows the PDF instead of saving it, or that a file came
// which was not taken (after the one that was, if one was), which the room may ask about.
async function back(room) {
  const { pressed, other } = await known, open = pressed.filter((p) => p.room === room && !p.told);
  const shown = open.findLast((p) => p.shown && !p.done), last = open.at(-1);
  if (shown) say(shown, 'shown');
  else if (last && other > (last.done || last.at)) say(last, 'other');
}
const say = (press, what) => note(() => { press.told = true; tell(press.room, { say: what }); });
