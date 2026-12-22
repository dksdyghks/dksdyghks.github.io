/* 내 원고 — the words a reader writes beside what they read. Plain structured text only: headings and paragraphs, and in a
   paragraph the places (links) where a source is cited. A link keeps the citation as the app wrote it (근거함's line, or the
   reader's source line) and where it came from, so its footnote is written by the same formatter as everywhere else (refs.js).
   Nothing here touches the page or the store: sidedraft.js does. Kept on this device only — see KEY and the pane's notice. */
import * as refs from './refs.js';
import { textDoc, plainText, formattedHtml } from './docmodel.js';

export const VERSION = 1;
export const FORMAT = '0128-side-draft';
export const LIMITS = { blocks: 400, text: 20000, links: 60, title: 120, drafts: 60, bytes: 4 * 1024 * 1024 };
export const KINDS = ['heading', 'body'];
export const prefix = (room) => 'side-draft:v1:' + JSON.stringify([String(room)]).slice(0, -1) + ',';
export const keyOf = (room, id) => 'side-draft:v1:' + JSON.stringify([String(room), String(id)]);

const uid = () => (globalThis.crypto && crypto.randomUUID ? crypto.randomUUID() : 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10));
// one paragraph is one line: a pasted line break would be laid out as a forced break in the exported files
export const oneLine = (s) => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[\r\n\u2028\u2029]+/g, ' ').slice(0, LIMITS.text);
const str = (s, max) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

export function block(kind = 'body', text = '') {
  return { id: uid(), kind: KINDS.includes(kind) ? kind : 'body', text: oneLine(text), links: [] };
}
export function create(title = '') {
  return { v: VERSION, id: uid(), title: str(title, LIMITS.title), blocks: [block('heading', ''), block('body', '')], rev: '', at: 0 };
}

/* a link: what is cited and where in the paragraph its footnote mark stands (at: an offset into text, 0…length) */
export function link(source = {}, at = 0) {
  const cite = str(source.cite, 600);
  if (!cite) return null;
  const from = source.from && typeof source.from === 'object' ? source.from : {};
  return {
    id: uid(), at: Math.max(0, at | 0), cite, kind: str(source.kind, 20), pin: str(source.pin, 40), quote: str(source.quote, 600),
    from: { type: ['mark', 'memo', 'evidence', 'file'].includes(from.type) ? from.type : '', file: str(from.file, 200), page: Number.isInteger(from.page) ? from.page : null, ref: str(from.ref, 300) },
  };
}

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
    // (a line that is no record is given as it was kept, closed with a period)
    const { rec } = cites[i], text = rec.type === 'misc' && !lines[i].endsWith('.') ? lines[i] + '.' : lines[i];
    return { n: i + 1, block: f.block, id: l.id, at: l.at, text, rec };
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

/* ---------- what is kept, and what a file may bring back. Anything not of this shape is refused whole: a damaged draft must
   not replace a good one, and a file from elsewhere must not put markup or oversized text in the store. */
export function check(value) {
  if (!value || typeof value !== 'object' || value.v !== VERSION || typeof value.id !== 'string' || !value.id || value.id.length > 80) return null;
  if (!Array.isArray(value.blocks) || value.blocks.length > LIMITS.blocks) return null;
  const blocks = [];
  const ids = new Set();
  for (const b of value.blocks) {
    if (!b || typeof b !== 'object' || !KINDS.includes(b.kind) || typeof b.text !== 'string' || b.text.length > LIMITS.text) return null;
    if (!Array.isArray(b.links || []) || (b.links || []).length > LIMITS.links) return null;
    const id = typeof b.id === 'string' && b.id && b.id.length <= 80 && !ids.has(b.id) ? b.id : uid();
    ids.add(id);
    const text = oneLine(b.text);
    const links = [];
    for (const l of b.links || []) {
      const n = link(l, Number.isInteger(l && l.at) ? l.at : text.length);
      if (!n) return null;
      n.id = typeof l.id === 'string' && l.id && l.id.length <= 80 ? l.id : n.id;
      n.at = Math.min(text.length, n.at);
      links.push(n);
    }
    blocks.push({ id, kind: b.kind, text, links: b.kind === 'body' ? links.sort((x, y) => x.at - y.at) : [] });
  }
  if (!blocks.length) blocks.push(block('body', ''));
  return { v: VERSION, id: value.id, title: str(value.title, LIMITS.title), blocks, rev: typeof value.rev === 'string' ? value.rev.slice(0, 80) : '', at: Number.isFinite(value.at) ? value.at : 0 };
}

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
  if (data.drafts.length > LIMITS.drafts) throw new Error('원고가 너무 많습니다.');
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
