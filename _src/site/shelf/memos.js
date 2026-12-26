// 메모: the memos of the papers and the sources kept under an issue, read as one list of cards, and every change made to
// them. No screen and no store here: app-memos.js draws the cards, store.js saves what apply() gives.
import { lineBreaks } from './analyze.js';
import { EVIDENCE_TEXT, memoTopics, mergeMemoBackup, placeOf } from './store.js';

export const NONE = '쟁점 없음', NO_SOURCE = '출처 없는 메모', MOST = 5;
const COPY = / 사본 \d+$/;
export const keyOf = (t) => String(t ?? '').normalize('NFKC').toLocaleLowerCase('ko').replace(/\s+/g, '');
const same = (a, b) => keyOf(a) === keyOf(b);

/* ---------- the words of a kept source: “the passage”, a blank line, one's own words */
export const joinText = (quote, words) => [quote && '“' + quote + '”', words].filter(Boolean).join('\n\n');
export function splitText(memo) {
  const text = String(memo || ''), all = { quote: '', words: text };
  if (text[0] !== '“') return all;
  let depth = 0, end = 0;
  for (; end < text.length; end++) {
    if (text[end] === '“') depth++;
    else if (text[end] === '”' && !--depth) break;
  }
  const it = { quote: text.slice(1, end), words: text.slice(end + 3) };
  return !depth && it.quote.trim() && joinText(it.quote, it.words) === text ? it : all;
}

/* ---------- the cards */
const placeIn = (row) => { try { const at = placeOf(row.identity); return Array.isArray(at) && at[0] === row.file ? at : null; } catch (e) { return null; } };
// one's own words in a row kept from a memo (null: it holds another passage, and is a card of its own)
function wordsBeside(row, note) {
  const memo = String(row.memo || ''), quoted = joinText(note.quote, '');
  if (quoted && (memo === quoted || memo.startsWith(quoted + '\n\n'))) return memo.slice(quoted.length + 2);
  return splitText(memo).quote ? null : memo;
}
// the memo a kept row was made from: named in its place, or (kept before that) the first on those pages with its passage
function twinOf(row, notes = []) {
  const at = row.kind === 'PDF' && row.file && !COPY.test(row.identity) && placeIn(row);
  if (!at) return null;
  const note = at[4] ? notes.find((n) => n.id === at[4])
    : at.length === 3 && notes.find((n) => n.p === at[1] && n.end === at[2] && (n.quote ? String(row.memo || '').startsWith(joinText(n.quote, '')) : n.body === row.memo));
  return note && wordsBeside(row, note) !== null ? note : null;
}
function noteCard(file, note, twins) {
  const rows = twins.get(note) || [], body = note.body || '';
  const apart = [...new Set(rows.map((r) => wordsBeside(r, note)))].filter((w) => w && w !== body).join('\n\n');
  return { id: 'n:' + file + ':' + note.id, kind: 'PDF', file, note, rows, quote: note.quote || '', body, apart, page: note.p, end: note.end, y: note.y,
    at: note.updated || 0, made: note.created || 0, title: note.fileTitle || '', cite: '', url: '', conflict: !!note.conflict, said: [...memoTopics(note.topics || []), ...rows.map((r) => r.issue)] };
}
// when a row was made: a memo without a source says so in its name; of the others the last change is all that is known
const born = (r) => { const t = /^memo:(\w{8})-[\da-f]{8}-/.exec(r.identity); return t ? parseInt(t[1], 36) : r.at || 0; };
function rowCard(rows, alone) {
  const [row] = rows, at = placeIn(row) || [], text = row.kind === '메모' ? { quote: '', words: row.memo || '' } : splitText(row.memo);
  return { id: 'e:' + row.kind + ':' + row.identity + (alone ? '' : '#' + row.issue), kind: row.kind, file: row.file || '', note: null, rows, quote: text.quote, body: text.words, apart: '',
    page: row.page || 0, end: at[1] === row.page && at[2] > row.page ? at[2] : row.page || 0, y: at[3]?.[1] || 0,
    at: Math.max(...rows.map((r) => r.at || 0)), made: Math.min(...rows.map(born)), title: row.title || '', cite: row.cite || '', url: row.url || '', conflict: COPY.test(row.identity), said: rows.map((r) => r.issue) };
}
// an issue written two ways ('선거 관리', '선거관리') is one, under the name most used
function nameIssues(cards) {
  const ways = new Map();
  for (const c of cards) for (const t of c.said) { const k = keyOf(t), m = ways.get(k) || ways.set(k, new Map()).get(k); m.set(t, (m.get(t) || 0) + 1); }
  const name = new Map([...ways].map(([k, m]) => [k, [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ko'))[0][0]]));
  for (const c of cards) c.issues = [...new Set(c.said.map((t) => name.get(keyOf(t))))].filter((t) => t && !same(t, NONE));
  return cards;
}
// a passage kept with the lines of the page it was on (an abstract's) reads as a mark does: on in the same line, and in one word where a
// line broke inside it, told by all that is kept. It is stored as it was. (A court's text has its lines for a reason)
const LINE = /(.?[\p{L}\p{N},)\]’”」』])[ \t]*\r?\n[ \t]*(?!\p{N}+[.)])(?=([\p{L}\p{N}].?))/gu;   // (1. and 2) begin a line of their own)
function setLines(cards) {
  const cut = cards.filter((c) => (c.kind === 'PDF' || c.kind === '논문') && c.quote.search(LINE) >= 0), inWord = cut.length && lineBreaks(cards.map((c) => c.quote + ' ' + c.body).join(' ').slice(0, 30000));
  for (const c of cut) c.reads = c.quote.replace(LINE, (_, l, r) => l + (inWord(l, r) ? '' : ' '));
}
export const passageOf = (c) => c.reads ?? c.quote;
// about(card): what the shelf knows of its source — { title, cite, where } — put over what was written down with it
export function readCards({ docs, rows }, about = () => ({})) {
  const notes = new Map(docs.map((d) => [d.fileId, d.notes])), twins = new Map(), groups = new Map(), texts = new Map();
  for (const row of rows) {
    const note = twinOf(row, notes.get(row.file));
    if (note) { (twins.get(note) || twins.set(note, []).get(note)).push(row); continue; }
    const id = row.kind + '\n' + row.identity, k = id + '\n' + (row.memo || '');
    if (!groups.has(k)) { groups.set(k, []); texts.set(id, (texts.get(id) || 0) + 1); }
    groups.get(k).push(row);
  }
  const cards = [...docs.flatMap((d) => d.notes.map((n) => noteCard(d.fileId, n, twins))),
    ...[...groups.values()].map((g) => rowCard(g, texts.get(g[0].kind + '\n' + g[0].identity) === 1))];
  for (const c of cards) Object.assign(c, about(c));
  setLines(cards);
  return nameIssues(cards).sort((a, b) => b.at - a.at);
}
export const sourced = (c) => c.kind !== '메모';
export const inIssue = (c, issue) => !issue || (issue === NONE ? !c.issues.length : c.issues.includes(issue));
export const issuesOf = (cards) => [...new Set(cards.flatMap((c) => c.issues))].sort((a, b) => a.localeCompare(b, 'ko', { numeric: true }));

/* ---------- the order inside an issue: the notes of one source together, page by page, the sources (and what has none) as they
   were begun — or as the person put them (own: the tags of its cards in that order). A note not in own yet stands after the last one of its
   source there, or at the end; a tag whose card is gone says nothing */
const sourceOf = (c) => (sourced(c) ? c.file || c.kind + ':' + c.title : '');
const tag = (t) => { let h = 0; for (const x of t) h = Math.imul(h, 31) + x.codePointAt() | 0; return (h >>> 0).toString(36); };
export const tagOf = (c) => tag(c.note?.id || c.rows[0].identity);
export function inOrder(cards, issue, orders) {
  const own = ordered(orders, issue), first = new Map(), key = (c) => sourceOf(c) || c.id, made = (c) => (!c.note && +orders?.['@' + tagOf(c)]?.[1]) || c.made;
  for (const c of cards) first.set(key(c), Math.min(first.get(key(c)) ?? Infinity, made(c)));
  const list = [...cards].sort((a, b) => first.get(key(a)) - first.get(key(b)) || (key(a) !== key(b) ? (key(a) < key(b) ? -1 : 1) : a.page - b.page || a.y - b.y || made(a) - made(b)));
  if (!own.length) return list;
  const nth = new Map(own.map((t, i) => [t, i])), at = new Map(list.map((c) => [c, nth.get(tagOf(c)) ?? -1])), out = list.filter((c) => at.get(c) >= 0).sort((a, b) => at.get(a) - at.get(b));
  for (const c of list) if (at.get(c) < 0) out.splice(sourced(c) && out.findLastIndex((x) => sourceOf(x) === sourceOf(c)) + 1 || out.length, 0, c);
  return out;
}

// The person's orders go with the choices kept across devices (app-prefs.js, ui 'memoOrder'), apart from the memos and what sends them:
// { issue's tag: [when, 'tag tag tag'] }, of two devices' words for one issue the newer. The oldest go where all would be more than the server keeps.
const newer = (p, q) => (!p || q && (q[0] > p[0] || q[0] === p[0] && q[1] > p[1]) ? q : p);
export function orderJoin(a, b) {
  let left = 30000;
  return Object.fromEntries([...new Set([...Object.keys(a || {}), ...Object.keys(b || {})])].map((k) => [k, newer(a?.[k], b?.[k])]).sort((p, q) => q[1][0] - p[1][0] || (p[0] < q[0] ? -1 : 1)).filter(([k, v]) => (left -= k.length + v[1].length + 24) > 0));
}
export const ordered = (all, issue) => (all?.[tag(keyOf(issue))]?.[1] || '').split(' ').filter(Boolean);
export const orderSet = (all, issue, tags) => { const k = tag(keyOf(issue)); return orderJoin(all, { [k]: [Math.max(Date.now(), (all?.[k]?.[0] || 0) + 1), tags.slice(0, 3000).join(' ')] }); };
// and there too, when a decision or a law was first kept, for its row forgets it once it is written on: { '@' + its tag: [0, that time] }, the first
// to go where there is no room. null: nothing new
export function bornKept(all, done) {
  const add = done.filter(({ file, before, after }) => !file && before && after?.at > before.at && born(before) === before.at).map(({ before }) => ['@' + tag(before.identity), [0, String(before.at)]]).filter(([k]) => !all[k]);
  return add.length ? orderJoin(all, Object.fromEntries(add)) : null;
}

/* ---------- the three ways of looking, and the search */
export function byIssue(cards, orders) {
  return [NONE, ...issuesOf(cards)].map((name) => ({ name, key: name, cards: inOrder(cards.filter((c) => inIssue(c, name)), name, orders) })).filter((g) => g.cards.length);
}
export function bySource(cards) {
  const groups = new Map();
  for (const c of cards) {
    const key = sourceOf(c);
    (groups.get(key) || groups.set(key, { name: key ? c.title : NO_SOURCE, key, file: c.file, cards: [] }).get(key)).cards.push(c);
  }
  for (const g of groups.values()) if (g.key) g.cards.sort((a, b) => a.page - b.page || a.y - b.y || b.at - a.at);
  return [...groups.values()].sort((a, b) => !a.key - !b.key || a.name.localeCompare(b.name, 'ko', { numeric: true }));
}
export const termsOf = (query) => String(query || '').trim().split(/\s+/).map((t) => keyOf(t).replace(/[.,]+$/, '')).filter(Boolean);   // (a source copied from a card finds that memo)
export const matches = (c, terms) => !terms.length || terms.every((t) => (c.hay ??= keyOf([c.quote, c.body, c.apart, c.title, c.cite, c.where, ...c.issues].join(' '))).includes(t));
// the words searched for, shown where they stand: a blank between their letters does not count
export function marked(text, terms, esc) {
  if (!terms.length) return esc(text);
  const chars = [...text], on = new Set(), at = [];
  let flat = '', out = '';
  chars.forEach((x, i) => { for (const y of keyOf(x)) { flat += y; at.push(i); } });
  for (const t of terms) for (let i = flat.indexOf(t); i >= 0; i = flat.indexOf(t, i + t.length)) for (let j = at[i]; j <= at[i + t.length - 1]; j++) on.add(j);
  chars.forEach((x, i) => { out += (on.has(i) && !on.has(i - 1) ? '<mark>' : '') + esc(x) + (on.has(i) && !on.has(i + 1) ? '</mark>' : ''); });
  return out;
}

/* ---------- 쓴 곳: the footnotes of the drafts made from a card (notes: draftmodel.js, which numbers them) */
export function usedIn(drafts, notes) {
  const map = new Map(), add = (k, use) => (map.get(k) || map.set(k, []).get(k)).push(use);
  for (const d of drafts) {
    const links = new Map(d.blocks.flatMap((b) => b.links.map((l) => [l.id, l])));
    for (const n of notes(d)) {
      const { type, ref, file } = links.get(n.id).from, use = { draft: d.id, title: d.title, n: n.n, link: n.id };
      if (!ref || (type !== 'memo' && type !== 'evidence')) continue;
      const at = type === 'evidence' && placeIn({ file, identity: ref });
      if (type === 'evidence') add('e:' + ref, use);
      if (type === 'memo' || at?.[4]) add('n:' + file + ':' + (at ? at[4] : ref), use);
    }
  }
  return map;
}
// (a footnote keeps the first 300 letters of the name of its source)
export const usesOf = (c, map) => [...new Set([c.note && c.id, ...c.rows.map((r) => 'e:' + r.identity.slice(0, 300))].flatMap((k) => map.get(k) || []))].sort((a, b) => a.n - b.n);

/* ---------- what is done to a card, as changes: { file (a memo's only), before, after }, null for none */
const onNote = (c, set) => (c.note ? [{ file: c.file, before: c.note, after: { ...c.note, ...set } }] : []);
const onRows = (c, set) => c.rows.map((r) => ({ before: r, after: { ...r, ...set(r) } }));
export const maxWords = (c) => (c.note ? 4000 : EVIDENCE_TEXT - (c.quote ? c.quote.length + 4 : 0));
export const maxPassage = (c) => (c.note ? 6000 : Math.min(6000, EVIDENCE_TEXT - c.body.length - 4));
// two texts kept of one passage are written on as one, where there is room for both
const whole = (c) => [c.body, c.apart].filter(Boolean).join('\n\n');
const oneText = (c) => !c.apart || whole(c).length <= maxWords(c);
export const wordsOf = (c) => (oneText(c) ? whole(c) : c.body);
export const besideOf = (c) => (oneText(c) ? '' : c.apart);
// the card as its box is drawn: whether both texts stand in the box is settled there, for as long as it is written in
export const boxed = (c) => ({ ...c, one: oneText(c) });
export function setWords(c, text) {
  if (!c.note) return onRows(c, () => ({ memo: joinText(c.quote, text) }));
  return [...onNote(c, { body: text }), ...onRows(c, (r) => ((c.one ?? oneText(c)) || wordsBeside(r, c.note) === c.body ? { memo: joinText(c.quote, '') } : {}))];
}
export const setPassage = (c, text) => [...onNote(c, { quote: text }), ...onRows(c, (r) => ({ memo: joinText(text, c.note ? wordsBeside(r, c.note) : c.body) }))];
// (whole: all of it or none)
export const remove = (c) => [...onNote(c, {}), ...onRows(c, () => ({}))].map((x) => ({ ...x, after: null, whole: true }));
export const newMemo = (issue, text, id) => [{ before: null, after: { issue: issue || NONE, kind: '메모', title: NO_SOURCE, cite: NO_SOURCE, identity: 'memo:' + id, url: '', file: '', page: 0, stage: 0, memo: text } }];
// from one issue to another; from '': one more; to NONE: out of it
export function move(c, from, to) {
  const out = to === NONE, was = memoTopics(c.note?.topics || []), had = was.findIndex((t) => same(t, from));
  let topics = was.filter((t, i) => i === had || !same(t, to));
  if (had >= 0) topics = topics.flatMap((t) => (!same(t, from) ? [t] : out ? [] : [to]));
  else if (!out && (!from || from === NONE)) topics.push(to);
  const mine = c.rows.filter((r) => from && same(r.issue, from)), bare = c.rows.find((r) => same(r.issue, NONE));
  const list = onNote(c, { topics });
  if (from) for (const r of mine) list.push({ before: r, after: out && mine.length < c.rows.length ? null : { ...r, issue: to } });
  else if (!c.note && c.rows.length) list.push(bare ? { before: bare, after: { ...bare, issue: to } } : { before: null, after: { ...c.rows[0], issue: to } });
  return list;
}
export const rename = (cards, from, to) => cards.filter((c) => c.issues.includes(from)).flatMap((c) => move(c, from, to));
export const invert = (done) => done.map(({ file, before, after }) => ({ file, before: after, after: before })).reverse();

/* ---------- the changes put on what is stored now: only what each one says is changed; what was written there since stays */
const idOf = (file, x) => (file ? 'n' + JSON.stringify([file, x.id]) : 'r' + JSON.stringify([x.issue, x.kind, x.identity]));
const TEXT = ['body', 'quote', 'memo'], textOf = (x) => JSON.stringify(TEXT.map((k) => x[k] ?? null));
const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function topicsNow(now, before, after) {
  if (equal(now, before)) return after;
  const has = (list, t) => list.some((x) => same(x, t)), added = after.filter((t) => !has(before, t));
  const gone = before.filter((t) => !has(after, t)), swap = gone.length === 1 && added.length === 1;
  const list = now.flatMap((t) => (!has(gone, t) ? [t] : swap ? added : []));
  return memoTopics([...list, ...added.filter((t) => !has(list, t))]);
}
function apart(items, file, x, makeId) {   // under a name of its own, as the sync keeps a second text
  if (file) return { ...x, id: makeId(), originId: x.originId || x.id, conflict: true };
  const first = x.identity.replace(COPY, '') + ' 사본 ';
  let n = 1; while (items.has(idOf('', { ...x, identity: first + n }))) n++;
  return { ...x, identity: first + n };
}
function changed(now, { before, after }, at) {   // → what it becomes, or null when both sides wrote words
  const next = { ...now };
  for (const k of Object.keys(after)) {
    if (k === 'rev' || equal(before[k], after[k])) continue;
    if (TEXT.includes(k) && (now[k] || '') !== (before[k] || '')) {
      if ((now[k] || '').includes(after[k] || '')) continue;   // (written elsewhere meanwhile, these words in it)
      return null;
    }
    next[k] = k === 'topics' ? topicsNow(now[k] || [], before[k] || [], after[k] || []) : after[k];
  }
  const day = 'updated' in now ? 'updated' : 'at';
  if (textOf(next) !== textOf(now) && equal(before[day], after[day])) next[day] = at;
  return next;
}
// snap: { docs, rows } as read. Gives { notes, rows } for store.saveMemos, done (what truly changed, to be undone) and
// missed (how many could not be: the words had changed since)
export function apply(snap, changes, { rev, at, makeId }) {
  const items = new Map([...snap.docs.flatMap((d) => d.notes.map((n) => [idOf(d.fileId, n), { file: d.fileId, x: n }])), ...snap.rows.map((r) => [idOf('', r), { file: '', x: r }])]);
  const first = new Map(), done = [];
  let missed = 0;
  if (changes.some(({ file, before, whole }) => { const now = whole && items.get(idOf(file, before))?.x; return now && textOf(now) !== textOf(before); })) return { notes: [], rows: [], done, missed: 1 };
  const put = (file, x) => { const k = idOf(file, x); if (!first.has(k)) first.set(k, items.get(k)?.x || null); items.set(k, { file, x: { ...x, ...(file || x.at != null ? {} : { at }), rev } }); return items.get(k).x; };
  const take = (file, x) => { const k = idOf(file, x); if (!first.has(k)) first.set(k, x); items.delete(k); };
  for (const change of changes) {
    const { before, after } = change, file = change.file || '', now = before && items.get(idOf(file, before))?.x;
    const note = (b, a) => done.push({ file, before: b, after: a });
    const add = (x) => { const there = items.get(idOf(file, x))?.x; if (!there || textOf(there) !== textOf(x)) note(null, put(file, there ? apart(items, file, x, makeId) : x)); };
    if (!after) {
      // (one of the issues a source is under: gone from it, its words written since stay under the others)
      const kept = now && !file && [...items.values()].some((i) => i.x !== now && i.x.kind === now.kind && i.x.identity === now.identity && i.x.memo === now.memo);
      if (now && textOf(now) !== textOf(before) && !kept) missed++;
      else if (now) { take(file, now); note(now, null); }
      continue;
    }
    if (!before) { add(after); continue; }
    if (!now) { if (textOf(before) !== textOf(after)) add(after); continue; }   // (deleted elsewhere: words written here stay)
    let next = changed(now, change, at);
    if (!next) { add(apart(items, file, { ...now, ...after }, makeId)); continue; }
    if (equal(next, now)) continue;
    if (idOf(file, next) !== idOf(file, now)) {
      const there = items.get(idOf(file, next))?.x;
      take(file, now);
      if (there && textOf(there) === textOf(next)) { note(now, null); continue; }
      if (there) next = apart(items, file, next, makeId);
    }
    note(now, put(file, next));
  }
  const notes = [], rows = [];
  for (const [k, was] of first) {
    const it = items.get(k), x = it?.x || null;
    if (!was && !x) continue;
    if (k[0] === 'n') notes.push([JSON.parse(k.slice(1))[0], was, x]); else rows.push([was || { ...x, rev: '' }, x]);
  }
  return { notes, rows, done, missed };
}

// the words of a kept source as its two boxes hold them: of the passage and the words, one stands as it did
function divided(memo, c) {
  const own = joinText(c.quote, ''), end = '”' + (c.body && '\n\n' + c.body);
  if (!own || memo === own || memo.startsWith(own + '\n\n')) return { quote: c.quote, words: own ? memo.slice(own.length + 2) : memo };
  return memo[0] === '“' && memo.endsWith(end) ? { quote: memo.slice(1, -end.length), words: c.body } : splitText(memo);
}
// the card after changes were saved: with what they changed and nothing else, so that a text written elsewhere meanwhile is still
// to be met (words that met one go on in the copy that holds them)
export function follow(c, done) {
  const now = (x, file) => {
    const d = done.find((y) => y.before && y.file === file && idOf(file, y.before) === idOf(file, x))
      || done.find((y) => !y.before && y.file === file && (file ? (y.after.originId || y.after.id) === (x.originId || x.id) : y.after.issue === x.issue && y.after.identity.replace(COPY, '') === x.identity.replace(COPY, '')));
    return !d ? x : d.after && { ...x, ...Object.fromEntries(Object.entries(d.after).filter(([k, v]) => !equal(d.before?.[k], v))) };
  };
  const note = c.note && now(c.note, c.file), rows = c.rows.map((r) => now(r, '')).filter(Boolean);
  if (c.note ? !note : !rows.length) return c;
  const was = { ...c, fresh: false, hay: undefined }, reads = (quote) => (quote === c.quote ? c.reads : undefined);   // (no longer as it was joined, once it is mended)
  if (note) { const [next] = readCards({ docs: [{ fileId: c.file, notes: [note] }], rows: rows.filter((r) => twinOf(r, [note])) }); return { ...was, ...next, reads: reads(next.quote), title: c.title, cite: c.cite, issues: c.issues }; }
  for (const { file, before, after: x } of done) if (!file && !before && x.kind === c.kind && x.identity === rows[0].identity && !rows.some((r) => idOf('', r) === idOf('', x))) rows.push(x);   // (put under one issue more)
  const { quote, words } = divided(rows[0].memo || '', c), next = rowCard(rows, true);
  return { ...was, ...next, quote, reads: reads(quote), body: words, id: rows[0].identity === c.rows[0].identity ? c.id : next.id, title: c.title, cite: c.cite, issues: c.fresh ? nameIssues([next])[0].issues : c.issues };
}
// the same memo under another name of its card
export const isIt = (a, b) => (a.note ? a.id === b.id : a.rows.some((r) => b.rows.some((x) => idOf('', x) === idOf('', r))));

/* ---------- 가져오기: a backup's memos and rows that are not here yet, as changes */
export function incoming(snap, { docs, rows }, makeId) {
  const here = new Map(snap.docs.map((d) => [d.fileId, d.notes])), out = [];
  for (const d of docs) {
    const have = here.get(d.fileId) || [], { list } = mergeMemoBackup(have, d.notes, makeId);
    for (const n of list.slice(have.length)) out.push({ file: d.fileId, before: null, after: n });
  }
  const nameless = (r) => JSON.stringify([r.issue, r.kind, r.identity.replace(COPY, ''), r.memo || '']), known = new Set(snap.rows.map(nameless));
  for (const r of rows) if (!known.has(nameless(r))) out.push({ before: null, after: r });
  return out;
}
