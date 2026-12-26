// 책장 (app.js's part): the head, the same on every screen, with 이전 · 다음 · 새로고침 (app-steps.js) and the one search box in it. On
// every drawing a screen says whose the box is (boxFor) and what stands beside it (headFor). The three and the box are made once
// (app-shell.js) and never drawn again, so nothing jumps, and the caret, the keyboard and a half-written syllable stay
import { $ } from './app.js';
import { imeWhole, IME_PAUSE } from './naming.js';
import { paint, setAttr } from './app-draw.js';
import { finePointer } from './app-papers-find.js';

let owner = null, press = null, fresh = true, composing = false, typedAt = 0, askT = 0, nameT = 0;
const theInput = () => $('.bar .find input');
const writing = () => !!askT || composing || document.activeElement === theInput();
const stopTimers = () => { clearTimeout(askT); clearTimeout(nameT); askT = nameT = 0; };

/* ---------- whose the box is ----------
   { id, hint, label, words, wait, begun(), typing(v), ask(v), clear(), undo(), names }, or null: no box here.
   words: what is asked now · wait: ms of rest before typing(v) is told, a number or (v, pasted) => ms · ask: Enter · clear: × ·
   undo: Esc. typing and undo may return the words that stand in the box from then on.
   names (the list under the box): { show(v): the letters typed, '' when the box is pressed · hide() · key(e) → true if it took the key } */
function boxFor(next) {
  const box = theInput(); if (!box) return;
  if (owner?.id !== next?.id) { (owner?.names || next?.names)?.hide(); stopAsking(); }   // (what was begun for one screen is never asked of the next)
  owner = next;
  box.parentElement.hidden = !next;
  if (next) { setAttr(box, 'placeholder', next.hint); setAttr(box, 'aria-label', next.label || next.hint); }
  if (!next?.names) for (const a of ['role', 'aria-autocomplete', 'aria-controls', 'aria-expanded', 'aria-activedescendant']) setAttr(box, a, null);
  const words = next?.words || '';
  if (fresh || (!writing() && box.value.trim() !== words)) box.value = words;
  fresh = false;
  if (!words) boxWait(false);
}
// another screen, or a step in the history: what was being typed is given up, the next drawing sets the words
function stopAsking() {
  stopTimers(); composing = false; fresh = true; boxWait(false);
}
// the glass beats while an answer is on its way
const boxWait = (on) => $('.bar .find')?.classList.toggle('is-wait', !!on);
// the box of the screen on top, or none
const theBox = () => [theInput()].find((x) => x?.offsetParent);

/* ---------- what stands beside it ----------
   { left, name, kinds, acts, line }: the HTML of each place (a place not named is empty), press(e): a click anywhere in the row.
   line: the list's own line under the box; null: filled by the list itself (lineFor) */
const put = (k, html = '') => { const at = $('.hd-' + k); if (at.hidden !== !html) at.hidden = !html; paint(at, html); };
function lineFor(html) { put('line', html); $('.main').classList.toggle('has-line', !!html); }
function headFor(has) {
  press = has.press;
  for (const k of ['left', 'name', 'kinds', 'acts']) put(k, has[k]);
  if (has.line !== null) lineFor(has.line);
}

/* ---------- the one set of listeners ---------- */
const OPENS = '.content :is(.lrow, .row, .case-card, .pp-direct, .law-card :is(a, button))';
const say = (v) => { if (typeof v === 'string') theInput().value = v; };
// asked once the typing has rested, never for a syllable still being put together (선ㄱ) nor again for what is asked already.
// A Mac's, an iPad's or an iPhone's Korean keyboard keeps the last syllable open until the next key: whole syllables left
// standing (선거) are asked, after a longer rest
function typed(e) {
  const v = theInput().value.trim(), names = owner?.names;
  stopTimers(); typedAt = Date.now();
  if (v) owner?.begun?.();
  if (names) nameT = setTimeout(() => { nameT = 0; if (document.activeElement === theInput()) names.show(v); }, 80);   // (a syllable closed by leaving the box asks for no list)
  if (!owner || (v && !imeWhole(v))) return;
  const { typing, wait = 0 } = owner, rest = typeof wait === 'function' ? wait(v, e?.inputType === 'insertFromPaste') : wait;
  askT = setTimeout(() => { askT = 0; if (v !== (owner.words || '')) say(typing(v)); }, composing ? Math.max(IME_PAUSE, rest) : rest);
}
// asked by hand: Enter, or a line of the list under the box
function askFor(v) { stopTimers(); say(v); theInput().blur(); owner.names?.hide(); owner.ask(v); }
// true once the box has said v for ms since the last letter; false if the one who waits has given it up
async function boxRests(v, ms, live) {
  while (live()) {
    const wait = theInput().value.trim() === v ? typedAt + ms - Date.now() : 250;   // (a syllable begun after it, and perhaps taken back)
    if (wait <= 0) return true;
    await new Promise((ok) => setTimeout(ok, wait));
  }
  return false;
}
function onKey(e) {
  const ime = e.keyCode === 229;   // (Safari gives the Enter that closes the last syllable this code, the syllable already whole: it asks, as any Enter)
  if (e.isComposing || !owner || (ime && !(e.key === 'Enter' && imeWhole(e.currentTarget.value))) || owner.names?.key(e)) return;
  const box = e.currentTarget;
  if (e.key === 'Enter') { e.preventDefault(); askFor(box.value.trim()); }
  else if (e.key === 'Escape') {   // (what stood before the typing; once more: the box is let go of)
    const was = box.value;
    e.preventDefault(); stopTimers(); say(owner.undo() || '');
    if (box.value === was) box.blur();
  }
}
function headOn() {
  const box = theInput(), x = $('.bar .find-x');
  const ended = () => { if (composing) { composing = false; typed(); } };
  owner = null; stopAsking();
  if (box.value) { owner = { id: /^#(papers|cases|law)\b/.exec(location.hash)?.[1] || 'all' }; fresh = false; askT = setTimeout(typed); }   // (0128.kr/search: words typed before this came stay as they are, and are asked)
  box.addEventListener('compositionstart', () => { composing = true; stopTimers(); });
  box.addEventListener('compositionend', ended);
  box.addEventListener('blur', () => { ended(); setTimeout(() => { if (document.activeElement !== box) owner?.names?.hide(); }, 150); });   // (a name being pressed is still there)
  box.addEventListener('click', () => owner?.names?.show(''));   // (pressed: not when the app itself puts the caret in it)
  box.addEventListener('input', typed);
  box.addEventListener('keydown', onKey);
  x.addEventListener('mousedown', (e) => e.preventDefault());   // (the caret stays where it was, in the box or out of it)
  x.addEventListener('click', () => { stopTimers(); box.value = ''; owner.names?.hide(); owner.clear(); if (finePointer()) box.focus({ preventScroll: true }); });   // (a mouse: the next words are typed at once; a finger: no keyboard comes up unasked)
  $('.bar').addEventListener('click', (e) => press?.(e));
  $('.main').addEventListener('click', (e) => { if (e.target.closest(OPENS)) { composing = false; stopTimers(); } }, true);   // (what was opened is not shut by the question still waiting, nor by the syllable closed after it)
}
export { headOn, boxFor, headFor, lineFor, stopAsking, boxWait, theBox, askFor, boxRests };
