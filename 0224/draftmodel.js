/* 내 원고 — the words a reader writes beside what they read. Plain structured text only: headings and paragraphs, and in a
   paragraph the places (links) where a source is cited. A link keeps the citation as the app wrote it (근거함's line, or the
   reader's source line) and where it came from, so its footnote is written by the same formatter as everywhere else (refs.js).
   Nothing here touches the page: sidedraft.js does. What a draft is, and where it is kept, is drafts.js (handed on here). */
import * as refs from './refs.js';
import { textDoc, plainText, formattedHtml } from './docmodel.js';
import { VERSION, FORMAT, LIMITS, uid, oneLine, link, check } from './drafts.js';
export { VERSION, FORMAT, LIMITS, KINDS, prefix, keyOf, oneLine, block, create, link, check } from './drafts.js';

/* the text of a paragraph changed: links keep their place. What lies before the change stays, what lies after moves by the
   difference, and a link inside what was replaced comes to rest at the end of the replacement. caret: where the change ended —
   the two texts alone do not tell which of two like letters is the new one. */
export function shiftLinks(links, before, after, caret = String(after).length) {
  if (!links || !links.length || before === after) return links || [];
  const a = String(before), b = String(after);
  const most = Math.min(a.length, b.length);
  let head = 0, tail = b.length - caret;
  if (tail > most || !a.endsWith(b.slice(caret))) tail = 0;
  while (head < most - tail && a[head] === b[head]) head++;
  while (tail < most - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
  const cutEnd = a.length - tail, by = b.length - a.length;
  return links.map((l) => {
    if (l.at <= head) return l;
    if (l.at >= cutEnd) return { ...l, at: l.at + by };
    return { ...l, at: b.length - tail };
  });
}
export function setText(b, text, caret) {
  const next = oneLine(text);
  return { ...b, text: next, links: shiftLinks(b.links, b.text, next, caret).map((l) => ({ ...l, at: Math.min(l.at, next.length) })) };
}
/* a footnote mark belongs after the word and its closing punctuation, never inside a word */
export function settle(text, at) {
  let i = Math.max(0, Math.min(String(text).length, at | 0));
  const t = String(text);
  while (i < t.length && /[^\s]/.test(t[i]) && i > 0 && /[^\s]/.test(t[i - 1]) && !/[.。,，;:!?)\]」』”’〉》]/.test(t[i - 1])) i++;
  while (i < t.length && i > 0 && /\S/.test(t[i - 1]) && /[.。,，;:!?)\]」』”’"'〉》]/.test(t[i])) i++;
  return i;
}
export function addLink(b, source, at = b.text.length) {
  if (b.kind !== 'body' || b.links.length >= LIMITS.links) return b;
  const l = link(source, settle(b.text, at));
  return l ? { ...b, links: [...b.links, l].sort((x, y) => x.at - y.at) } : b;
}
export const dropLink = (b, id) => ({ ...b, links: b.links.filter((l) => l.id !== id) });
/* what was taken out of the paragraphs, put back into them as they stand now: the paragraph itself (after: the id of the one it
   stood under, null for the first) or, with no after, the footnotes it had. null: that paragraph is no longer there */
export function putBack(blocks, was, after) {
  const now = blocks.find((b) => b.id === was.id), i = blocks.findIndex((b) => b.id === after) + 1;
  if (!now) return after === undefined ? null : [...blocks.slice(0, i), was, ...blocks.slice(i)];
  const have = new Set(blocks.flatMap((b) => b.links.map((l) => l.id)));
  const links = [...now.links, ...shiftLinks(was.links, was.text, now.text).filter((l) => !have.has(l.id))].sort((x, y) => x.at - y.at);
  return blocks.map((b) => (b === now ? { ...now, kind: was.kind, links } : b));
}
/* two paragraphs made one (Backspace at the start of b), its footnotes with it; a blank between the two where there is none.
   An empty one goes and leaves the other as it is. null: a heading with words, or more than a paragraph may hold */
export function joined(a, b) {
  const none = (x) => !x.text && !x.links.length;
  if (none(b)) return a;
  if (none(a)) return { ...b, id: a.id };
  if (a.kind !== 'body' || b.kind !== 'body') return null;
  const head = a.text + (/\S$/.test(a.text) && /^\S/.test(b.text) ? ' ' : ''), text = head + b.text;
  if (text.length > LIMITS.text || a.links.length + b.links.length > LIMITS.links) return null;
  return { ...a, text, links: [...a.links, ...b.links.map((l) => ({ ...l, at: l.at + head.length }))] };
}

/* the way back (Ctrl+Z) and forward again: the draft before each step, and the places ({ id, link, at }; no id: the title) the
   caret left and came to. One change of the paragraphs, one word typed, one stretch deleted or one paste is a step. */
export function steps() {
  const past = [], ahead = [], words = (d) => JSON.stringify([d.title, d.blocks]);
  let run = null;   // the typing going on: its field, where it began and stands, whether it deletes
  const mark = (d, from, to = from) => { past.push({ d, from, to }); if (past.length > 300) past.shift(); ahead.length = 0; run = null; };
  return {
    mark,
    // was → text in the field at place (the caret after it: place.at). mid: within a syllable, which is never cut in two
    typed(d, place, was, text, type = '', mid, t) {
      const { id, link, at } = place, key = id + ' ' + link, grew = text.length - was.length;
      const cut = /^delete/.test(type), add = /^insert(?:Text|Comp|FromComp)/.test(type), from = cut ? at : at - Math.max(1, grew);
      if (run && run.key !== key) run = null;
      if (add && run && run.over && t - run.t < 60) { past.pop(); run = run.over; }   // (an iPad takes a syllable back to write it anew: not a deletion)
      if (run && (mid || (cut ? run.cut && (run.at === at || run.at === at - grew)
        : add && !run.cut && grew >= 0 && from >= run.from && from <= run.at && (from === run.from || !/\s\S/.test(text.slice(from - 1, from + 1)))))) run.over = null;
      else {
        const over = cut && grew === -1 && run && !run.cut && run.at === at + 1 ? run : null;
        mark(d, { ...place, at: cut ? at - grew : from });
        if (cut || add) run = { key, from, cut, over };
      }
      if (run) { run.at = at; run.t = t; }
      past[past.length - 1].to = place;
    },
    step(d, again) {   // → the title and the paragraphs as they were, and the place to go to
      const from = again ? ahead : past, now = words(d);
      let x; run = null;
      do x = from.pop(); while (x && words(x.d) === now);   // (a letter typed and taken away again: nothing to see)
      if (!x) return null;
      const { title, blocks } = x.d;
      x.d = d; (again ? past : ahead).push(x);
      return { title, blocks, place: again ? x.to : x.from };
    },
  };
}

/* footnotes, numbered through the whole text in reading order. The first citation of a work is written in full and later ones
   as 위의 글 / 앞의 글(주 N); a line the formatter cannot read as a record is given as it was kept. */
export function notes(draft, opt = {}) {
  const flat = [];
  for (const b of draft.blocks) if (b.kind === 'body') for (const l of [...b.links].sort((x, y) => x.at - y.at)) flat.push({ block: b.id, link: l });
  const spans = new Map();   // the pages the first citation of a work gives
  const cites = flat.map(({ link: l }) => {
    const rec = refs.parse(l.cite, l.kind);
    const k = refs.keyOf(rec), span = rec.pages ? rec.pages.first + '-' + rec.pages.last : '';
    if (!spans.has(k)) spans.set(k, span);
    // (a page written into the citation itself is the page meant, where none is given beside it — also in a later 앞의 글)
    return { rec, pin: l.pin || rec.pin || (!l.kind && span !== spans.get(k) ? span : '') };
  });
  const lines = refs.footnotes(cites, { style: opt.style });
  return flat.map((f, i) => {
    const l = f.link;
    // (every note is closed with one period, a judgment and a statute too, which 인용 복사 and the list write without)
    return { n: i + 1, block: f.block, id: l.id, at: l.at, text: lines[i] + (/[.?!。…][”"’']*$/.test(lines[i]) ? '' : '.'), rec: cites[i].rec };
  });
}
/* the works cited, once each, for the list of references and the RIS · BibTeX files */
export function works(draft) {
  const seen = new Set(), out = [];
  for (const { rec } of notes(draft)) {
    const k = refs.keyOf(rec);
    if (seen.has(k)) continue;
    seen.add(k); out.push(rec);
  }
  return out;
}
/* a paragraph cut at its footnote marks: ['text', {n, text}, 'text' …] */
export function pieces(b, list) {
  const mine = list.filter((n) => n.block === b.id).sort((x, y) => x.at - y.at);
  const out = [];
  let from = 0;
  for (const n of mine) {
    const at = Math.min(b.text.length, n.at);
    if (at > from) out.push(b.text.slice(from, at));
    out.push({ n: n.n, text: n.text });
    from = at;
  }
  if (from < b.text.length) out.push(b.text.slice(from));
  return out;
}
/* the document the file writers take (docmodel.textDoc): empty paragraphs are left out. opt.type: the 서식 (a preset's
   name, docmodel.PRESETS, or its values); opt.style: the citation style (refs.js) */
export function toDoc(draft, opt = {}) {
  const list = notes(draft, opt);
  const blocks = [];
  for (const b of draft.blocks) {
    if (!b.text.trim() && !b.links.length) continue;
    blocks.push({ kind: b.kind === 'heading' ? 'heading' : 'body', parts: pieces(b, list).map((p) => (typeof p === 'string' ? p : { note: p.text })) });
  }
  if (opt.list !== false) {
    const groups = refs.bibliography(works(draft), { cases: true, style: opt.style });
    if (groups.length) {
      blocks.push({ kind: 'heading', parts: ['참고문헌'] });
      for (const g of groups) for (const it of g.items) blocks.push({ kind: 'ref', parts: [it.text] });
    }
  }
  return textDoc(draft.title || '제목 없는 글', blocks, opt.type);
}
/* 복사: the draft as plain lines for 한글 (each paragraph one line, a note's place as [n], the notes numbered at the end), and
   the same with its type set as HTML, which 한글 keeps when the two are pasted together */
const pasteDoc = (draft, opt) => {   // (an untitled draft is pasted without the file name's 제목 없는 글)
  const doc = toDoc(draft, { ...opt, list: false });
  return draft.title ? doc : { ...doc, paragraphs: doc.paragraphs.filter((p) => p.kind !== 'title') };
};
export const toText = (draft, opt = {}) => plainText(pasteDoc(draft, opt));
export const toHtml = (draft, opt = {}) => formattedHtml(pasteDoc(draft, opt));
export const count = (draft) => ({
  chars: draft.blocks.reduce((n, b) => n + b.text.replace(/\s/g, '').length, 0),
  notes: draft.blocks.reduce((n, b) => n + (b.kind === 'body' ? b.links.length : 0), 0),
});
export const isEmpty = (draft) => !draft.title && draft.blocks.every((b) => !b.text.trim() && !b.links.length);

export function exportFile(drafts, room, now = Date.now()) {
  return JSON.stringify({ format: FORMAT, version: VERSION, room: String(room), at: now, drafts: drafts.map((d) => ({ ...d, rev: '' })) });
}
/* returns the drafts of a backup file, or throws with words for the reader */
export function parseFile(text, room) {
  if (typeof text !== 'string' || text.length > LIMITS.bytes) throw new Error('파일이 너무 큽니다.');
  let data;
  try { data = JSON.parse(text.replace(/^\ufeff/, '')); } catch (e) { throw new Error('원고 백업 파일이 아닙니다.'); }
  if (!data || data.format !== FORMAT || data.version !== VERSION || !Array.isArray(data.drafts)) throw new Error('원고 백업 파일이 아닙니다.');
  if (String(data.room) !== String(room)) throw new Error('다른 연구실에서 만든 백업입니다.');
  const out = data.drafts.map(check);
  if (out.some((d) => !d)) throw new Error('읽을 수 없는 원고가 들어 있습니다. 가져오지 않았습니다.');
  return out;
}
/* a backup never overwrites: a draft whose id is already here with other words comes in as a copy */
export function merge(mine, incoming, makeId = uid) {
  const byId = new Map(mine.map((d) => [d.id, d]));
  const same = (a, b) => JSON.stringify(a.blocks) === JSON.stringify(b.blocks);   // the words, whatever the title
  const add = [];
  for (const d of incoming) {
    const have = byId.get(d.id);
    if (!have) { add.push({ ...d, rev: '' }); byId.set(d.id, d); continue; }
    if (same(have, d)) continue;
    if (mine.some((m) => same(m, d)) || add.some((m) => same(m, d))) continue;
    add.push({ ...d, id: makeId(), title: (d.title || '제목 없는 글').slice(0, LIMITS.title - 8) + ' (가져옴)', rev: '' });
  }
  return add;
}
