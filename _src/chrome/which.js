// Which finished download answers which original pressed in the room, and a file's path as an address. Nothing of Chrome in here: _src/test-chrome.mjs
export const WAIT = 30 * 60e3;   // how long after its press a paper is still waited for

// www.kci.go.kr → kci.go.kr; a page's own blob: belongs to the page's site
const SECOND = /^(?:co|or|go|ac|re|ne|pe|com|org|net|edu|gov)$/;
const hostOf = (url) => { try { return new URL(new URL(url).origin).hostname; } catch { return ''; } };
export function siteOf(url) {
  const parts = hostOf(url).split('.');
  return parts.slice(parts.at(-1).length === 2 && SECOND.test(parts.at(-2)) ? -3 : -2).join('.');
}

// the room's own address, and the one it had before (by the whole host: pages.dev is many people's)
export const isRoom = (url) => ['shelf-1502.pages.dev', '0128.kr'].includes(hostOf(url));

// C:\Users\홍 길동\Downloads\논문 #1 [100%].pdf → file:///C:/Users/…
export function fileUrl(path) {
  const windows = /^(?:[a-z]:|\\\\)/i.test(path), at = windows ? path.replaceAll('\\', '/') : path;
  return (windows && at[1] === ':' ? 'file:///' : at.startsWith('//') ? 'file:' : 'file://')
    + at.split('/').map((part, i) => (windows && !i ? part : encodeURIComponent(part))).join('/');
}

export const isPdf = (item) => item.mime === 'application/pdf' || /\.pdf$/i.test(item.filename);

// the original this tab came from: opened by the room at its press, or by a page of such a tab
// (tabs: { id: { by, at, own } }, as each was opened; own: with Ctrl+T, which Chrome says was opened by the tab in front too)
export function pressFrom(tab, pressed, tabs) {
  for (let id = tab, steps = 0; tabs[id] && steps < 20; id = tabs[id].by, steps++) {
    const { by, at, own } = tabs[id], press = pressed.findLast((p) => p.room === by && p.at - 500 < at && at < p.at + 3000);
    if (press || own) return press || null;
  }
  return null;
}

// item: Chrome's record of a download; front: the tab in front as it began; pressed: [{ room, url, name, at, done }], the oldest first.
// → { press, sure } (sure: the file of the very address pressed, so this paper's and no other of its page), or null: a file nobody meant for the room
export function answers(item, front, pressed, tabs) {
  const began = Date.parse(item.startTime), waiting = pressed.filter((p) => !p.done && p.at - 500 < began && began < p.at + WAIT);
  const bare = (url) => (url || '').split('#')[0], own = waiting.findLast((p) => [item.url, item.referrer].map(bare).includes(bare(p.url)));
  if (own) return { press: own, sure: bare(own.url) === bare(item.url) && bare(own.url) !== bare(item.referrer) };   // (a page can send its files from its own address, by a form)
  const sites = [item.url, item.finalUrl, item.referrer].map((u) => siteOf(u || '')), near = (p) => sites.includes(siteOf(p.url));
  const from = pressFrom(front, waiting, tabs);
  const press = from ? near(from) && from : waiting.findLast((p) => p.room === front && near(p));   // (its tab shut itself, or the person was back in the room already)
  return press ? { press, sure: false } : null;
}
