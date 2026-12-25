// 책장 (app.js's part): 연구 중 — the folders and papers the owner is writing on now
import { S, fileById, folderById } from './app.js';
import { uiGet, uiSet } from './app-prefs.js';
import { toast } from './app-ui.js';
/* A folder named '연구 중 …' is under way by its name; any other folder or paper by the owner's word (the menu's 연구 중), and
   what lies in a folder follows the nearest word above it. Kept with the marks' names (app-prefs.js, ui 'wip'), on every device:
   { on: { folder or file id: [when, 1 | 0 | null] } } — null: the word taken back. Two devices' words join id by id, the newer
   of each (wipJoin). */
const NAMED = /^\s*연구\s*중(?:인)?(?![가-힣])/, WIP_MAX = 300;
function wipJoin(a, b) {
  const out = {}, x = a?.on || {}, y = b?.on || {};
  for (const id of [...new Set([...Object.keys(x), ...Object.keys(y)])].sort()) { const [p, q] = [x[id], y[id]]; out[id] = !p || (q && (q[0] > p[0] || (q[0] === p[0] && (q[1] ?? -1) > (p[1] ?? -1)))) ? q : p; }
  return { on: out };
}
let words = {}, wordsOf = null;
function wip() {   // the words as they stand: { id: 1 | 0 }
  const v = uiGet('wip', null);
  if (v !== wordsOf) { wordsOf = v; words = Object.fromEntries(Object.entries(v?.on || {}).filter(([, w]) => w[1] !== null).map(([id, w]) => [id, w[1]])); }
  return words;
}
const byName = (d) => NAMED.test(String(d.name).normalize('NFC'));
function wipFolder(id) {
  const on = wip();
  for (let d = folderById(id), n = 0; d && n++ < 60; d = folderById(d.parent)) {
    if (d.id in on) return !!on[d.id];
    if (byName(d)) return true;
  }
  return false;
}
const wipFile = (f) => { const on = wip(); return f.id in on ? !!on[f.id] : wipFolder(f.folder); };
// the word shown on a card: only where it was given, not on all that follows from it
const wipTagged = (x, folder) => { const on = wip(); return x.id in on ? !!on[x.id] && (folder || !wipFolder(x.folder)) : !!folder && byName(x); };
const wipTag = (x, folder) => (wipTagged(x, folder) ? '<span class="mk-done mk-wip">연구 중</span>' : '');
// (what is gone from the shelf for good is let go here — only once the server has told of the shelf; the trash keeps its word)
function wipSave(id, w) {   // (w: 1 | 0 | null)
  const { on } = wipJoin(uiGet('wip', null), null), here = S.indexSrc === 'server' && new Set([...S.index.files, ...S.index.folders].map((x) => x.id));
  on[id] = [Math.max(Date.now(), (on[id]?.[0] || 0) + 1), w];
  uiSet('wip', { on: Object.fromEntries(Object.entries(on).filter(([k]) => !here || here.has(k)).sort((a, b) => b[1][0] - a[1][0]).slice(0, WIP_MAX).sort((a, b) => (a[0] < b[0] ? -1 : 1))) });
}
function wipToggle({ file, folder }) {
  const id = file || folder, was = wip()[id], now = file ? !wipFile(fileById(file)) : !wipFolder(folder);
  const say = (v) => wipSave(id, v ?? null);
  say(null);
  if ((file ? wipFile(fileById(file)) : wipFolder(folder)) !== now) say(now ? 1 : 0);
  toast(now ? '‘연구 중’으로 표시했습니다' : '‘연구 중’ 표시를 뺐습니다', 5000, { label: '되돌리기', fn: () => say(was) });
}
// a file saved anew under another id keeps its word
function wipCarry(from, to) { const w = wip()[from]; if (w != null) wipSave(to, w); }
export { wipJoin, wipFolder, wipFile, wipTag, wipToggle, wipCarry };
