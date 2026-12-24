// 책장 (app.js's part): 검색 on a wide screen — the paper pressed in a list is read beside it, the list alive (app-ui.js's own
// sheet, set in .main) — and the keys of a PC: ↑ ↓ and Enter in the list, '/' and Ctrl+K to the search box
import { $, S, lockShown } from './app.js';
import { theBox } from './app-head.js';
import { closeSheet } from './app-ui.js';

const roomy = () => $('.main')?.clientWidth >= 930;   // (as app.css asks it: the room, not the window)
const beside = () => $('.main > .beside');
const canBeside = () => roomy() && !S.readerId && ['papers', 'all'].includes(S.view.kind) && !!$('.content .law-cols') && !$('.sheet-wrap:not(.beside), dialog[open]');

/* ---------- the row whose paper is shown ---------- */
let chosen = '', shown = '', wait = 0, hand = null;   // (rows by their own first mark: data-pr, data-kci, data-paper …; wait: the panel yet to follow the keys; hand: the row pressed last, of any kind)
const papersOf = () => [...document.querySelectorAll('.content .pp-row')];
const markOf = (r) => Object.entries(r.dataset)[0].join('=');
const own = () => beside()?.querySelector('.paper-sheet:not(:has(.cs-back))');   // (the paper of a row; with a ‹ it was gone on to inside the panel)
function paint() {
  const p = beside();
  if (!p) { seen.disconnect(); clearTimeout(wait); wait = 0; }
  for (const r of papersOf()) { const on = !!p && markOf(r) === chosen; r.classList.toggle('is-on', on); if (on) r.setAttribute('aria-current', 'true'); else r.removeAttribute('aria-current'); }
}
const seen = new MutationObserver(paint);   // (a list drawn again, a panel gone)
addEventListener('click', (e) => {
  hand = e.target.closest?.('.content .lrow') || hand;
  const r = e.target.closest?.('.content .pp-row');
  if (!r || e.target.closest('.pp-jn')) return;
  clearTimeout(wait); wait = 0;
  if (markOf(r) === shown && own()) { e.stopPropagation(); return; }   // (shown already)
  chosen = shown = markOf(r);
}, true);
const last = () => papersOf().find((r) => markOf(r) === chosen);
const inSight = (x) => { const y = x.getBoundingClientRect().top; return !!x.offsetParent && y > 0 && y < innerHeight; };
// the list made narrower or wider by fn: the row pressed, else the first in sight, stays where it is on the screen
let still = false;
function steady(fn) {
  const c = $('.content');
  if (still || !c || S.readerId) return fn();
  const top = c.scrollTop, y = (x) => x.getBoundingClientRect().top, r = [hand, last()].find((x) => x && inSight(x)) || [...c.querySelectorAll('.lrow')].find((x) => y(x) > c.getBoundingClientRect().top), was = r && y(r);
  still = true;
  try { return fn(); } finally {
    still = false;
    if (r?.isConnected && !top) r.scrollIntoView({ block: 'nearest' });   // (at the top it stays there: no line cut in half under the head)
    else if (r?.isConnected && y(r) !== was) c.scrollTop += y(r) - was;
    paint();
  }
}
// a panel put in .main, beside its scroller (never in it: WebKit would cut it off)
function seat(w) {
  const c = $('.content');
  w.classList.add('beside', 'in');
  w.style.setProperty('--sb', c.offsetWidth - c.clientWidth + 'px');
  $('.main').append(w);
  for (const x of [$('.main'), c]) seen.observe(x, { childList: true, subtree: x === c });
}
function besideIn(w) {
  seat(w);
  new ResizeObserver((_, me) => { if (!w.isConnected) me.disconnect(); else if (roomy() !== w.matches('.beside')) reseat(w); }).observe($('.main'));
}
// no room for it any more: closed when something else has taken the room (원고); in a window made narrower a sheet over the page,
// as any other, until there is room again (an iPad turned and turned back)
function reseat(w) {
  if (!roomy() && innerWidth >= 1000) { closeSheet(); return; }
  const box = $('.sheet', w), y = box.scrollTop;
  if (roomy()) seat(w); else { w.classList.remove('beside'); document.body.append(w); }
  box.scrollTop = y; paint();
}

/* ---------- the keys ---------- */
const typing = (n) => !!n?.closest?.('input, textarea, [contenteditable]');
const rest = 180;   // (how long the keys must rest on a row before its paper is asked for)
const LINES = '.law-body :is(.lrow, button.more)';   // (더 보기 ends a list: ↓ comes to it, Enter presses it)
function step(e) {
  // (back from a paper: on from the row it was opened at; 더 보기 pressed and gone down below what it brought: on from the last row)
  const now = document.activeElement, on = now?.closest?.(LINES), was = last(), at = [on, was].find((r) => r && (inSight(r) || (r === on ? r.matches('.lrow') : beside()))) || null;
  if (now !== document.body && now !== at && !now?.closest?.('.law-cols')) return;
  // (전체: the kind one is in; elsewhere the whole answer)
  const c = $('.content'), list = [...((at || $('.content .pp-row'))?.closest('.of-res > .slot') || c).querySelectorAll(LINES)].filter((r) => r.offsetParent);
  const i = list.indexOf(at), top = c.getBoundingClientRect().top, to = i < 0 ? list.find((r) => r.getBoundingClientRect().top >= top) : list[i + (e.key === 'ArrowDown' ? 1 : -1)];
  if (!to) { if (i >= 0) e.preventDefault(); return; }
  e.preventDefault();
  to.focus({ preventScroll: true }); to.scrollIntoView({ block: 'nearest' });
  if (!to.matches('.pp-row') || !canBeside()) return;
  chosen = markOf(to); paint();
  clearTimeout(wait); wait = setTimeout(() => { wait = 0; if (to.isConnected && canBeside()) to.click(); }, rest);
}
const ORIGINAL = ['.cs-own', '.btn.primary', '[data-open-file]', '.cs-orig a', '.cs-out .btn'];
function open(e) {
  const r = e.target === document.body && own() ? last() : e.target;   // (Safari gives a pressed button no focus)
  if (!r?.matches?.('.content .pp-row') || !canBeside()) return;
  if (wait || (beside() && !own())) r.click();
  const p = beside();
  if (!p || markOf(r) !== shown) return;   // (the row's own Enter opens it beside)
  e.preventDefault();
  if (!e.repeat) ORIGINAL.map((x) => p.querySelector(x)).find(Boolean)?.click();
}
function toBox(e) {
  if (S.reader) S.reader.action('search'); else if (S.hwp) S.hwp.openFind();
  else {
    const box = theBox();
    if (!box) return;
    box.focus({ preventScroll: true }); box.select();
  }
  e.preventDefault();
}
addEventListener('keydown', (e) => {
  if (e.defaultPrevented || e.isComposing || e.keyCode === 229 || e.altKey || e.shiftKey || lockShown || typing(e.target) || $((beside() ? '.sheet-wrap:not(.beside)' : '.sheet-wrap') + ', .menu-wrap, dialog[open], .app.rail-open')) return;
  const cmd = e.ctrlKey || e.metaKey;   // (code: the same key while the keyboard is on 한글)
  if (cmd ? e.code === 'KeyK' : e.key === '/' || e.code === 'Slash') toBox(e);
  else if (cmd || e.target.matches?.('select') || S.readerId || !['papers', 'all', 'cases'].includes(S.view.kind)) return;
  else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') step(e);
  else if (e.key === 'Enter') open(e);
});
export { roomy, beside, canBeside, steady, besideIn };
