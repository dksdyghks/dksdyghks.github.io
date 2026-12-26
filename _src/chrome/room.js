// In the room's page: tells the worker (sw.js) of each original pressed, and gives the page the file that came for it.
// The page speaks first ({ lab: 'here' }, app-upload.js): until it is open and signed in, a file waits here.
let here = null, gone = false;
const ready = new Promise((ok) => { here = ok; }), coming = {};
const give = (m) => ready.then(() => window.postMessage(m, location.origin));

window.addEventListener('message', ({ source, origin, data }) => {
  if (source !== window || origin !== location.origin) return;
  if (data?.lab === 'here') here();
  if (data?.lab === 'gone') { gone = true; chrome.runtime.sendMessage({ gone: { url: data.url, name: data.name, at: data.at } }).then(() => give({ lab: 'helped' })); }
  if (data?.lab === 'settings') chrome.runtime.sendMessage({ settings: data.of });
});
window.addEventListener('focus', () => { if (gone) chrome.runtime.sendMessage({ back: true }); });

chrome.runtime.onMessage.addListener((m) => {
  if (m.say) { give({ lab: m.say }); return; }
  (coming[m.id] ||= []).push(Uint8Array.fromBase64(m.part));
  if (!m.last) return;
  give({ lab: 'file', file: new File(coming[m.id], m.file, { type: 'application/pdf' }), name: m.name });
  delete coming[m.id];
});
