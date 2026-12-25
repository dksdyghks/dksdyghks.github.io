/* 내 원고 as it is kept: the shape of a draft, its record on this device (one a draft, in the app's kv store under a versioned,
   room-scoped key) and its copy on the room's server (/api/drafts, one object a draft). By itself — no citation formatter, no
   page — so that the app can sync the drafts without loading the writing pane. */
export const VERSION = 1;
export const FORMAT = '0128-side-draft';
export const LIMITS = { blocks: 400, text: 20000, links: 60, title: 120, bytes: 64 * 1024 * 1024 };
export const KINDS = ['heading', 'body'];
export const prefix = (room) => 'side-draft:v1:' + JSON.stringify([String(room)]).slice(0, -1) + ',';
export const keyOf = (room, id) => 'side-draft:v1:' + JSON.stringify([String(room), String(id)]);

export const uid = () => (globalThis.crypto && crypto.randomUUID ? crypto.randomUUID() : 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10));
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

export const isEmpty = (draft) => !draft.title && draft.blocks.every((b) => !b.text.trim() && !b.links.length);

/* ---------- on this device */
export const newRev = () => uid().replace(/[^\w-]/g, '');
export async function records(store, room) {   // id → the draft, or null for a record this app cannot read (left as it is)
  const p = prefix(room), out = new Map();
  for (const [k, v] of await store.entries('kv', p)) out.set(JSON.parse('[' + k.slice(p.length))[0], check(v));
  return out;
}
export async function readAll(store, room) {
  return [...(await records(store, room)).values()].filter(Boolean).sort((a, b) => (b.at || 0) - (a.at || 0));
}
// (store.swap: only over the record this window read — changed or deleted meanwhile, by another window or by the sync, it is
// refused and the caller keeps its words as a copy)
export async function write(store, room, draft, now = Date.now(), rev = newRev()) {
  const next = { ...draft, rev, at: now };
  if (!await store.swap('kv', keyOf(room, draft.id), draft.rev || '', next)) throw Object.assign(new Error('다른 곳에서 바뀐 글입니다.'), { conflict: true });
  return next;
}
// (a deletion is noted: only a draft deleted by the reader is deleted on the server — never one merely missing here, as after
// a sign-out that a round under way wrote its base into)
const goneKey = (room, id = '') => 'side-draft-gone:' + room + ':' + id;
export const remove = (store, room, draft) => store.swap('kv', keyOf(room, draft.id), draft.rev || '', null, [[goneKey(room, draft.id), { rev: newRev() }]]);
async function deletions(store, room) {   // id → its note
  const p = goneKey(room);
  return new Map((await store.entries('kv', p)).map(([k, v]) => [k.slice(p.length), v]));
}
const COPY = ' (충돌 사본)';
export const copyOf = (draft) => ({ ...draft, id: uid(), rev: '',
  title: draft.title.endsWith(COPY) ? draft.title : (draft.title || '제목 없는 글').slice(0, LIMITS.title - COPY.length) + COPY });

const words = (d) => JSON.stringify([d.title, d.blocks.map((b) => [b.kind, b.text, b.links.map((l) => [l.at, l.cite, l.pin])])]);

/* ---------- the last words of a page that goes away. A write to the database does not finish once the page is gone;
   localStorage does. They are put in their record when a writing pane opens, before a round, and before a sign-out counts.
   over: the revs these words were written upon — the one read, and the one being saved as the page went. (The key is one
   of those a sign-out clears: store.js localKeys.) */
const lateKey = (room, id = '') => 'shelf.draft-late:' + room + ':' + id;
const PAGE = ':' + uid();   // (each window its own: two may go at once with the same draft)
export function stash(room, draft, over) { try { localStorage.setItem(lateKey(room, draft.id) + PAGE, JSON.stringify({ draft, over })); return true; } catch (e) { return false; /* full or blocked: the database alone */ } }
export function unstash(room, id) { try { localStorage.removeItem(lateKey(room, id) + PAGE); } catch (e) { /* blocked storage */ } }
function lateOnes(room) {
  const found = [];
  try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith(lateKey(room))) found.push([k, localStorage.getItem(k)]); } } catch (e) { /* blocked storage */ }
  return found;
}
async function putLate(store, room, hold) {
  for (const [k, raw] of lateOnes(room)) {
    let v; try { v = JSON.parse(raw); } catch (e) { continue; }
    const late = check(v?.draft);
    if (!late || hold(late.id)) continue;
    const now = check(await store.get('kv', keyOf(room, late.id))), rev = now ? now.rev : '';
    if (!now || words(now) !== words(late)) {
      try { await write(store, room, v.over?.includes(rev) ? { ...late, rev } : copyOf(late)); } catch (e) {
        if (!e.conflict) throw e;
        await write(store, room, copyOf(late));
      }
    }
    if (localStorage.getItem(k) === raw) localStorage.removeItem(k);
  }
}
// whether anything is written here: a draft with words in it, one this app cannot read, or last words not in the store yet
export const written = async (store, room) => lateOnes(room).length > 0 || [...(await records(store, room)).values()].some((d) => !d || !isEmpty(d));
let putting = Promise.resolve();   // (one at a time: the pane and a round may both ask)
export const recover = (store, room, hold = () => false) => (putting = putting.then(() => desk.leaving).then(() => putLate(store, room, hold)).catch(() => {}));

/* ---------- on the room's server. A round reads the list there (each draft's tag and rev) and goes through the drafts one by
   one. base holds, for each, the rev both sides last agreed on, and those sent since whose answers have not come: a draft
   whose rev there is one of these has not been changed by another device. Changed on one side, it goes to the other; changed on both, the
   server's stays under its name and this device's becomes a 충돌 사본 (never merged by paragraph). Deleted on one side and
   unchanged on the other, it goes there too; changed there since, the words stay. */
export const syncKey = (room) => 'side-draft-sync:' + room;
const baseOf = async (store, room) => ({ ...((await store.get('kv', syncKey(room))) || {}).base });
// a device that had none, whose first round has not ended: those here are only some of the drafts
export const arriving = async (store, room) => !!((await store.get('kv', syncKey(room))) || {}).first;
// the pane open now ({ hold(id), took(id, copy, was), done(base, failed) }), set by sidedraft.js: a draft being typed in is left for the next round.
// leaving: the last saving of a pane that was closed
export const desk = { pane: null, leaving: null };

// request(path, body) reads or writes; active() false: stop. → { status: 'complete' | 'retry' | 'stopped', copies }
export async function syncDrafts({ room, store, request, active, pane = () => desk.pane }) {
  if (!active()) return { status: 'stopped' };
  const meta = { format: '0128-drafts', version: 1, room }, key = syncKey(room), base = await baseOf(store, room), failed = new Map();
  const mine = (r) => { if (r?.format !== meta.format || r.version !== 1 || r.room !== room) throw new Error('drafts-response'); return r; };
  await recover(store, room, (id) => !!pane()?.hold(id));
  const list = mine(await request('')).drafts;
  if (!Array.isArray(list)) throw new Error('drafts-response');
  const there = new Map(list.map((r) => [r.id, r])), here = await records(store, room), dels = await deletions(store, room), was = JSON.stringify(base);
  let first = await arriving(store, room) || (!here.size && !Object.keys(base).length && !!list.length);
  const begun = first;
  const keep = () => store.put('kv', key, first ? { base, first } : { base });
  const settle = (id) => dels.has(id) && store.swap('kv', goneKey(room, id), dels.get(id).rev, null);   // (the deletion has gone there, or no longer stands)
  let again = false, copies = 0;
  // to the server, over the version the list told of; the rev is noted first, for an answer that never comes
  const send = async (id, body, tag) => {
    const [agreed = '', ...sent] = base[id] || [];
    base[id] = [agreed, ...sent.slice(-9), body.rev]; await keep();
    try { await request('/' + id, { ...meta, tag, ...body }); } catch (e) {
      if (e.status === 409) again = true; else if (e.status === 413 || e.status === 400) failed.set(id, e.status); else throw e;
      return;
    }
    if (body.gone) { delete base[id]; await settle(id); } else base[id] = [body.rev];
    await keep();
  };
  // this device's record replaced by what the server has (none: taken away), copy being this device's own words under another name
  const take = async (id, l, next, copy) => {
    if (pane()?.hold(id)) { again = true; return false; }
    const now = { ...base };
    if (next) now[id] = [next.rev]; else delete now[id];
    if (!active() || !await store.swap('kv', keyOf(room, id), l ? l.rev : '', next, [[key, first ? { base: now, first } : { base: now }], ...(copy ? [[keyOf(room, copy.id), copy]] : [])])) { again = true; return false; }
    if (next) base[id] = now[id]; else delete base[id];
    await pane()?.took(id, copy, l ? l.rev : '');
    if (copy) await send(copy.id, { rev: copy.rev, draft: copy }, '');
    return true;
  };
  for (const id of new Set([...here.keys(), ...there.keys(), ...Object.keys(base), ...dels.keys()])) {
    if (!active()) return { status: 'stopped' };
    const l = here.get(id), r = there.get(id), known = base[id] || [], [agreed = ''] = known;
    if (l === null) continue;
    if (l || !r || r.gone) await settle(id);
    if (!r) { if (l) await send(id, { rev: l.rev, draft: l }, ''); else delete base[id]; continue; }
    if (r.gone) {
      if (!l) delete base[id];
      else if (l.rev === r.rev || l.rev === agreed) await take(id, l, null);
      // (changed here since: the deletion stands, the words stay under another name; one brought back from a backup keeps its title)
      else await take(id, l, null, { ...(agreed ? copyOf(l) : { ...l, id: uid() }), rev: newRev() });
      continue;
    }
    if (l && l.rev === r.rev) { base[id] = [r.rev]; continue; }
    if (r.rev && known.includes(r.rev) && (l || dels.has(id))) {   // as this device left it there: what both have now (one sent later may still be on its way)
      base[id] = known.slice(known.indexOf(r.rev));
      await send(id, l ? { rev: l.rev, draft: l } : { rev: r.rev, gone: true }, r.tag);
      continue;
    }
    const far = mine(await request('/' + id)), next = check(far.draft);
    if (far.gone) { again = true; continue; }
    if (!next || next.id !== id || next.rev !== far.rev) continue;   // (of a later app: left where it is)
    const copy = l && l.rev !== agreed && words(l) !== words(next) ? { ...copyOf(l), rev: newRev() } : undefined;
    if (!await take(id, l, next, copy)) continue;
    if (copy) copies++;
    await settle(id);
  }
  first = false;
  if (begun || JSON.stringify(base) !== was) await keep();
  await pane()?.done(base, failed);
  return { status: again ? 'retry' : 'complete', copies };
}
// how many drafts have something the server has not (a sign-out asks before it wipes them)
export async function unsentDrafts(store, room) {
  await recover(store, room, (id) => !!desk.pane?.hold(id));
  const base = await baseOf(store, room), here = await records(store, room);
  const left = [...here].filter(([id, d]) => !d || !base[id] || d.rev !== base[id][0]).map(([id]) => id);
  for (const id of (await deletions(store, room)).keys()) if (base[id] && !here.has(id)) left.push(id);
  for (const [k] of lateOnes(room)) left.push(k.slice(lateKey(room).length, -PAGE.length));   // (could not be put in the store)
  return new Set(left).size;
}
