// 책장 (app.js's part): the list under 검색's box — what was asked lately, and while one types the names of laws. One list for
// 전체 · 논문 · 판례 · 법령, in .main under the head (app-shell.js); 전체's first screen has the last of the questions in a line
import * as store from './store.js';
import { laws, research, $, esc, S, I } from './app.js';
import { setAttr } from './app-draw.js';
import { askFor } from './app-head.js';
import { lawQ } from './app-law-screens.js';
import { toast, confirmBox } from './app-ui.js';

/* ---------- what was asked: [{ k, q }], newest first, each question once, on this device (k: the kind it was asked of, for a page of before) ---------- */
let recent = null;
const once = (list) => list.filter((x, i) => list.findIndex((y) => y.q === x.q) === i).slice(0, 20);
async function loadRecent() {
  if (recent) return;
  const [kept, cs, law] = (await Promise.all(['srcRecent', 'caseRecent', 'lawRecent'].map((k) => store.get('kv', k).catch(() => null)))).map((x) => (Array.isArray(x) ? x : []));
  if (recent) return;
  recent = once([...kept, ...cs.map((q) => ({ k: 'cases', q })), ...law.map((q) => ({ k: 'law', q }))]);
  if (cs.length + law.length) { keep(recent); for (const k of ['caseRecent', 'lawRecent']) store.del('kv', k).catch(() => {}); }   // (lists of before: taken over once)
}
function keep(list) {
  recent = once(list); store.put('kv', 'srcRecent', recent).catch(() => {});
  const sec = $('.content .rc-sec'); if (sec) recentInto(sec);
  if (!$('.names').hidden) show(said);
}
// a question that was meant: Enter, a name or a question pressed, a result of it opened — never a rest while typing
async function remember(q) { await loadRecent(); keep([{ k: S.view.kind, q }, ...recent]); }
const RESULT = '.law-cols:not(.at-home) .law-body :is(.lrow, .case-card, .pp-direct, .law-card :is(a, button))';
document.addEventListener('click', (e) => {
  const q = (S.view.kind === 'papers' ? S.pjv ? '' : S.pq || '' : lawQ()).trim();
  if (q && e.target.closest?.(RESULT)) remember(q);
}, true);
// one question forgotten, or all (null); 되돌리기 puts them back where they were, after what was asked since
async function forget(q) {
  if (q == null && !await confirmBox('최근 검색 모두 지우기', `최근 검색 ${recent.length}개를 지웁니다. 지운 직후에만 되돌릴 수 있습니다.`, '모두 지우기', true)) return;
  const was = recent;
  keep(q == null ? [] : was.filter((x) => x.q !== q));
  toast(q == null ? '최근 검색을 모두 지웠습니다' : '기록을 지웠습니다', 5000, { label: '되돌리기', fn: () => keep([...recent.filter((x) => !was.some((y) => y.q === x.q)), ...was]) });
}

/* ---------- how it is drawn ---------- */
const CLOCK = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.2"/><path d="M12 7.6V12l3 1.8"/></svg>';
const HEAD = '<div class="nm-h"><h2>최근 검색</h2><button type="button" data-rc-clear>모두 지우기</button></div>';
const bare = (s) => s.replace(/\s+/g, '').toLowerCase();
function lit(text, typed) {   // the letters typed, whatever the spaces between them
  const m = typed && new RegExp([...bare(typed)].map((ch) => ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s*'), 'i').exec(text);
  return m ? `${esc(text.slice(0, m.index))}<b>${esc(m[0])}</b>${esc(text.slice(m.index + m[0].length))}` : esc(text);
}
// x: { q, lately (kept: with its ×), said (a word beside it) }; i: its place in the list
function rowHtml(x, i) {
  const q = esc(x.q);
  const x_ = x.lately ? `<button type="button" class="nm-x" data-rc-del="${q}" aria-label="‘${q}’ 기록 지우기" title="이 기록 지우기" tabindex="-1">${I.close}</button>` : '';
  return `<div class="nm-row"><button type="button" data-rc="${q}" role="option" id="nm-${i}" aria-selected="false" tabindex="-1">${x.said === undefined ? CLOCK : ''}<span>${lit(x.q, said)}</span>${x.said ? `<small>${esc(x.said)}</small>` : ''}</button>${x_}</div>`;
}
const lately = (n) => recent.slice(0, n).map(({ q }) => ({ q, lately: true }));
// 전체's first screen: as many of them as go into one line whole (what the line cuts off is not there for the keys either)
function recentInto(sec) {
  sec.innerHTML = recent?.length ? `<span class="lw-k">최근 검색</span><div class="lw-v">${recent.slice(0, 8).map(({ q }) => `<button type="button" data-rc="${esc(q)}">${esc(q)}</button>`).join('')}</div>` : '';
  const line = $('.lw-v', sec); if (!line) return;
  const seen = new IntersectionObserver((all) => { for (const e of all) e.target.inert = e.intersectionRatio < .5; }, { root: line, threshold: .5 });
  for (const b of line.children) seen.observe(b);
}
function onRecent(t) {
  const b = t.closest('[data-rc], [data-rc-del], [data-rc-clear]'); if (!b) return false;
  if (b.dataset.rc === undefined) forget(b.dataset.rcDel ?? null); else askFor(b.dataset.rc);
  return true;
}

/* ---------- the list under the box ---------- */
let rows = [], at = -1, said = '', seq = 0;   // (said: the letters it was made for; '': the questions of before alone)
const isOpen = () => !$('.names').hidden;
async function lawNames(v) {   // … that begin with, or hold, what is typed, from the app's own index
  if (v.length < 2 || /\d/.test(v) || S.view.kind === 'papers' || !/(?:법|법률|령|규칙|규정)$/.test(bare(v))) return [];   // (any other word: 법령 has the names in the list under the box)
  const names = await laws.lawNames(v, 7, research.PREFER).catch(() => []);
  return names.length === 1 && laws.sameLaw(names[0].name, v) ? [] : names.map((x) => ({ q: x.name, said: x.also || x.kind || '' }));
}
// nothing typed: in 논문 the owner's own name first, then the questions of before; letters: up to three of these that hold them
function keptFor(v) {
  const own = !v && S.view.kind === 'papers' ? research.ME : '', held = bare(v);
  if (v) return lately(20).filter(({ q }) => bare(q).includes(held) && bare(q) !== held).slice(0, 3);
  return [...(own ? [{ q: own }] : []), ...lately(20).filter((x) => x.q !== own).slice(0, 8)];
}
async function show(v) {
  const my = ++seq;
  const [names] = await Promise.all([lawNames(v), loadRecent()]);
  if (my !== seq) return;
  const kept = keptFor(v), box = $('.names');
  said = v; at = -1; rows = [...kept, ...names.filter((x) => !kept.some((y) => y.q === x.q))];
  box.innerHTML = `${!v && recent.length ? HEAD : ''}<div role="listbox" id="names" aria-label="최근 검색 · 법령 이름">${rows.map(rowHtml).join('')}</div>`;
  box.hidden = !rows.length; box.scrollTop = 0;
  mark(); fit();
}
function hide() { seq++; $('.names').hidden = true; rows = []; at = -1; mark(); }
function mark() {   // the row the arrows are on
  const box = $('.names'), inp = $('.bar .find input');
  box.querySelectorAll('[role="option"]').forEach((x, i) => { setAttr(x, 'aria-selected', String(i === at)); if (i === at) x.scrollIntoView({ block: 'nearest' }); });
  for (const [k, v] of [['role', 'combobox'], ['aria-autocomplete', 'list'], ['aria-controls', 'names'], ['aria-expanded', String(!box.hidden)], ['aria-activedescendant', at < 0 ? null : 'nm-' + at]]) setAttr(inp, k, v);
}
// (a phone's keyboard lies over the page: the list ends above it)
function fit() {
  const v = window.visualViewport, box = $('.names');
  if (v && box && !box.hidden) box.style.setProperty('--room', Math.round(v.offsetTop + v.height - box.getBoundingClientRect().top - 8) + 'px');
}
function key(e) {
  const n = rows.length + 1, by = { ArrowDown: 1, ArrowUp: -1 }[e.key];
  if (!isOpen()) { if (e.key !== 'ArrowDown') return false; show(''); }
  else if (by) { at = (at + 1 + by + n) % n - 1; mark(); }
  else if (e.key === 'Escape') hide();
  else if (e.key === 'Enter' && at >= 0) askFor(rows[at].q);
  else return false;
  e.preventDefault(); return true;
}
function namesOn() {
  const box = $('.names'), away = (e) => { if (isOpen() && !e.target.closest('.names, .bar .find')) hide(); };
  box.addEventListener('mousedown', (e) => e.preventDefault());   // (the box keeps the caret, and a phone its keyboard)
  box.addEventListener('click', (e) => onRecent(e.target));
  $('.app').addEventListener('pointerdown', away, true); $('.content').addEventListener('wheel', away, { passive: true });
  window.visualViewport?.addEventListener('resize', fit);
}
const names = { show, hide, key };
export { loadRecent, remember, recentInto, onRecent, namesOn, names };
