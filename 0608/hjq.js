// 책장 — 헌재 결정을 낱말·조문·사건번호로 찾기. The index hjq/ (헌법재판소 판례정보, made by _tools/hj_index.py; read as precq/ is,
// openIndex) holds every decision of the 전원재판부 with its result, and the court's digest of holdings (판례요지집), each passage
// with the decisions it is quoted from. One list answers a question: the decisions whose name, or whose digest, says what was
// asked — each with the passage that says it. What was decided since stands in it too: late.json (every night,
// _tools/hj_fetch.py --late), and before that the court's own news (fresh.js: takeNews). Neither is waited for longer than its own ask.
import { openIndex, words, piecesOf, heldBy, intersect, citeKey, todayOf, called, calledSoon } from './precq.js';
import * as terms from './terms.js';
import { OPEN } from './research.js';
import { oldArticlesOf, wasArticles, wholeOf, stoodUntil, oldLabel, scanArticles, lawId } from './laws.js';

const { version, beside, part, drop, listsOf, anew } = openIndex(new URL('../1502/hjq/', import.meta.url), 'hq', async (v) => { v.late = await beside(v, 'late', (d) => d.base === v.v); });
export { anew };

const dayOf = (d) => (/^\d{8}$/.test(d) ? `${d.slice(0, 4)}. ${Number(d.slice(4, 6))}. ${Number(d.slice(6))}.` : '');
const read = (line) => {
  const [no, day, filed = '', , , joined, cited, name = '', nick = '', , seq = '', also = ''] = line.split('\t');
  return { no, day, date: dayOf(day), result: filed.split(',').join(', '), joined: joined === '1', cited: Number(cited) || 0, name, nick, seq, also: also.split(',').filter(Boolean) };
};
const tight = (s) => words(s).join('');
// a text for says(), and whether it says a word (form, tight): within one of its words, or over a space — of three letters only from the
// start of a word ('성 매매' says 성매매), of two never ('통신시간·통신장소' does not say 간통). start: only where a word starts
const apart = (s) => ` ${words(s).join(' ')}`;
const says = (text, form, start = false) => text.includes(start ? ` ${form}` : form) || (form.length > 2 && text.replace(/ /g, '').includes(form) && ((form.length > 3 && !start) || new RegExp(` ${[...form].join(' ?')}`).test(text)));
const NO_NEWS = [];
let news = async () => NO_NEWS, cur = null, making = null;
export const takeNews = (f) => { news = f; };
const moved = (x) => Object.assign(new Error('hjq'), { code: x.half ? 'unavailable' : 'moved' });   // (its parts are of two makings: asAt)
// the index as it stands today: rows, the decisions — the index's own by their line, those come since after them (fresh, newest first) —
// holds, the passages ([their decisions, whose opinion]), and of, the passages of each decision
async function current() {
  const [v, come] = await Promise.all([version(), Promise.race([news(), new Promise((ok) => setTimeout(() => ok(NO_NEWS), 900))]).catch(() => NO_NEWS)]);
  if (!v) throw Object.assign(new Error('hjq'), { code: 'unavailable' });
  if (cur && cur.v === v && cur.come === come) return cur;
  if (making && making.v === v && making.come === come) return making.p;
  const p = (async () => {
    const [lines, held] = await Promise.all([part(v, 'rows.tsv', (r) => r.text()), part(v, 'holds.tsv', (r) => r.text())]);
    const rows = lines.split('\n').map(read), at = new Map(), of = new Map();
    rows.forEach((r, i) => { at.set(r.no, i); });
    rows.forEach((r, i) => { for (const n of r.also) if (!at.has(n)) at.set(n, i); });
    const holds = held.split('\n').map((l) => { const [ds, op = ''] = l.split('\t'); return { ds: ds.split(',').map((x) => parseInt(x, 36)), op }; });
    holds.forEach((h, i) => { for (const d of h.ds) { if (!of.has(d)) of.set(d, []); of.get(d).push(i); } });
    // (a line of the night's for a decision the index has stands for it: its result put right, its common name given)
    for (const r of ((v.late && v.late.rows) || []).map(read)) { const i = at.get(r.no); if (i != null) Object.assign(rows[i], r, { cited: rows[i].cited }); else { at.set(r.no, rows.length); rows.push({ ...r, fresh: true }); } }
    for (const n of come) {
      const i = n.nos.map((no) => at.get(no)).find((x) => x != null), r = { no: n.no, day: n.date.replace(/-/g, ''), result: n.result.split(/\s*,\s*/).join(', '), joined: n.nos.length > 1, name: n.name };
      if (i == null) { at.set(n.no, rows.length); rows.push({ ...r, date: dayOf(r.day), cited: 0, nick: '', seq: '', also: [], fresh: true }); }
    }
    rows.forEach((r) => { r.text = apart(`${r.name} ${r.nick}`); });
    return (cur = { v, come, rows, holds, at, of });
  })();
  making = { v, come, p };
  p.catch(() => {}).finally(() => { making = null; });
  return p;
}
// the decisions come after a day (yyyymmdd), from the night's list and the court's news alone — the index itself is not read
export async function since(day) {
  const [v, come] = await Promise.all([version(), Promise.race([news(), new Promise((ok) => setTimeout(() => ok(NO_NEWS), 900))]).catch(() => NO_NEWS)]);
  const rows = [...((v && v.late && v.late.rows) || []).map(read), ...come.map((n) => ({ no: n.no, day: n.date.replace(/-/g, ''), result: n.result, name: n.name, nick: '' }))];
  return [...new Map(rows.filter((r) => r.no && r.day > day).map((r) => [r.no, { no: r.no, day: r.day, res: r.result, name: r.name, nick: r.nick, hj: true, enbanc: false }])).values()];
}
const LEVEL = 3, HOLDS = 3;   // (where a piece is: 0 a decision's name, 1 a passage's title or topic, 2 its text)
const TITLE = 1.7, NAME = 1.6, TEXT = 1, OTHER = 0.85, AS_ONE = 1.35, DISSENT = 0.5, FEW = 20;
// what papers' titles call a decision (precq.js) is one more name of it, once it has come
function takeCalled(x) {
  if (x.called === called) return;
  x.called = called;
  for (const [no, titles] of called.rows) { const r = x.rows[x.at.get(no)]; if (r) { r.called = true; r.text = [`${r.name} ${r.nick}`, ...titles.split('|')].map(apart).join('|'); } }
}
// where a form of words stands: every piece of it — { names: [decisions], heads, texts: [passages] }
async function placed(x, form) {
  const ps = piecesOf(form);
  if (!ps.length) return null;
  const got = await Promise.all(ps.map((p) => listsOf(x.v, p)));
  takeCalled(x);
  const all = (from, to) => (got.every(Boolean) ? intersect(got.map(([buf, e]) => heldBy(buf, e.slice(from, to)))) : { ids: [], lvl: [] });
  const named = all(0, 1).ids, said = all(1, LEVEL);
  if (named.some((d) => !x.rows[d]) || said.ids.some((p) => !x.holds[p])) throw moved(x);
  const names = new Set([...named].filter((d) => says(x.rows[d].text, form)));
  x.rows.forEach((r, i) => { if ((r.fresh || r.called) && says(r.text, form)) names.add(i); });
  return { names, said };
}
// A question's decisions, best first. Its words read as ideas (terms.concepts: '재량권 일탈 남용' is one), each said as typed or another way;
// a passage weighs what of them it says — in its title more than in its text, all of them written as one phrase more still — and
// a decision its best passage or its name, more for the others that say it too, and for what the court itself makes of it: among its
// leading decisions, quoted often in its digest. whole: how many hold every word; the rest (near) hold the most of them
async function found(x, ws) {
  const ideas = terms.concepts(ws).map((c) => { const text = tight(c.text); return { text, more: [...new Set([...c.variants, ...terms.shortOf(c.text), lawId(c.text), text.replace(JOSA, '')].map(tight))].filter((t) => t !== text && t.length > 1) }; }).filter((c) => piecesOf(c.text).length);
  if (!ideas.length) return { list: [], whole: 0, ideas };
  const N = x.holds.length, D = x.rows.length, one = ideas.length > 1 ? await placed(x, ws.map(tight).join('')) : null;
  const pScore = new Float64Array(N), pHas = new Uint32Array(N), dName = new Float64Array(D), dHas = new Uint32Array(D), all = (1 << Math.min(ideas.length, 30)) - 1;
  await Promise.all(ideas.slice(0, 30).map(async (c, i) => {
    const forms = await Promise.all([c.text, ...c.more].map((f) => placed(x, f)));
    const inP = new Map(), inD = new Map();
    forms.forEach((f, k) => {
      if (!f) return;
      const way = k ? OTHER : 1;
      for (const d of f.names) inD.set(d, Math.max(inD.get(d) || 0, way * NAME));
      for (let j = 0; j < f.said.ids.length; j++) { const p = f.said.ids[j]; inP.set(p, Math.max(inP.get(p) || 0, way * (f.said.lvl[j] ? TEXT : TITLE))); }
    });
    c.weight = Math.log(1 + (N + D) / (1 + inP.size + inD.size));
    for (const [p, w] of inP) { pScore[p] += c.weight * w; pHas[p] |= 1 << i; }
    for (const [d, w] of inD) { dName[d] += c.weight * w; dHas[d] |= 1 << i; }
  }));
  if (one) { for (let j = 0; j < one.said.ids.length; j++) pScore[one.said.ids[j]] *= AS_ONE; for (const d of one.names) dName[d] *= AS_ONE; }
  const sum = ideas.reduce((s, c) => s + c.weight, 0), got = new Map(), of = (d) => { if (!got.has(d)) got.set(d, { d, holds: [], best: 0, own: 0, n: 0, has: dHas[d], full: dHas[d] === all }); return got.get(d); };
  const bits = (n) => { let k = 0; for (; n; n &= n - 1) k++; return k; };
  for (let p = 0; p < N; p++) {
    if (!pHas[p]) continue;
    const { ds, op } = x.holds[p], s = (pScore[p] / sum) * (op ? DISSENT : 1) * (pHas[p] === all ? 1 : 0.6 * (bits(pHas[p]) / ideas.length));
    // (a passage is that of the decision it was said in; one that repeats it later says it a little less)
    ds.forEach((d, k) => {
      const e = of(d), w = s * (k ? 0.9 : 1);
      e.has |= pHas[p]; if (pHas[p] === all) { e.full = true; if (!op) e.n++; }
      e.best = Math.max(e.best, w);
      if (e.holds.length < HOLDS || w > e.holds[HOLDS - 1].w) { e.holds.push({ p, w }); e.holds.sort((a, b) => b.w - a.w).splice(HOLDS); }
    });
  }
  for (let d = 0; d < D; d++) if (dHas[d]) of(d).own = (dName[d] / sum) * (dHas[d] === all ? 1 : 0.6 * (bits(dHas[d]) / ideas.length));
  const score = (e) => { const r = x.rows[e.d]; return (Math.max(e.best, e.own) + 0.35 * Math.min(e.best, e.own)) * (1 + 0.16 * Math.log2(1 + e.n)) * (1 + (r.seq ? 0.45 : 0) + 0.08 * Math.log2(1 + r.cited)); };
  const every = [...got.values()], holds = (e) => (e.full ? 2 : e.has === all ? 1 : 0);
  for (const e of every) { e.at = holds(e); e.s = score(e); }
  const full = every.filter((e) => e.at), order = (a, b) => b.at - a.at || b.s - a.s || a.d - b.d;
  const near = full.length < FEW && ideas.length > 1 ? every.filter((e) => !e.at && bits(e.has) * 2 >= ideas.length).sort(order).slice(0, 40) : [];
  return { list: [...full.sort(order), ...near], whole: full.length, ideas };
}
// Two letters next to each other may lie apart in a passage ('재판 … 헌법소원' for 재판소원): one that is to be shown is read, and the decision
// stands with the first of its passages that says as much as its letters promised — forms: the words of it that do — or by its
// name, else it is left out
async function told(x, e, ideas) {
  if (e.ok !== undefined) return e.ok;
  const saidIn = (t) => ideas.map((c) => [c.text, ...c.more].filter((f) => says(t, f, c.start))).filter((fs) => fs.length);
  const named = saidIn(x.rows[e.d].text).length, need = e.full ? ideas.length : Math.ceil(ideas.length / 2);
  let ok = named >= need;
  for (const { p } of e.holds) {
    const t = await passage(x, p).catch(unlessMoved);
    if (!t) return true;   // (not reached: the line stands without its passage, and is read again when it is asked for again)
    const said = saidIn(apart(`${t.title} ${t.topic} ${t.text}`)), forms = said.flat();
    if (said.length >= need || (said.length && ok)) { e.says = { ...t, forms: forms.filter((f) => !forms.some((g) => g !== f && g.includes(f))) }; ok = true; break; }
  }
  return (e.ok = ok);
}
const asked = new Map();
// (n: a page after the first is of the list shown, though the papers' titles have come since)
function foundOnce(x, key, ws, n) {
  const had = asked.get(key);
  if (had && had.x === x && (n > 1 || had.called === called)) return had.p;
  const p = found(x, ws);
  asked.set(key, { x, p, called }); p.catch(() => asked.delete(key));
  return p;
}
const LINK = /^(?:간의|등의|및|또는|관한|대한|대하여|위한|여부)$/, JOSA = /(?:과|와|의|은|는|이|가|을|를|에|에서|으로|로)$/;   // (words that only join the others; a particle one may end in)
// (its first source is the first of its decisions: another there, or none — the index was made again under this open app — and what is
// at hand is let go and the question asked once more: asAt; half: what is asked so)
async function passage(x, p) {
  const b = Math.floor(p / x.v.block), name = `t/${b}.json`, [title, topic, text, from = []] = (await part(x.v, name, (r) => r.json()))[p - b * x.v.block] || [], { ds, op } = x.holds[p];
  if (!from[0] || from[0][0] !== x.rows[ds[0]].no) { drop(x.v, name); throw moved(x); }
  return { title, topic, text, op, joined: !!from[0][2] };
}
const unlessMoved = (e) => { if (e && e.code === 'moved') throw e; return null; };
const asAt = (ask) => async (...a) => { try { return await ask(...a); } catch (e) { if (!e || e.code !== 'moved') throw e; anew(); cur = null; (await current()).half = true; return ask(...a); } };
const KIND = [['위헌', /(?:^|[\s,])위헌/], ['헌법불합치', /헌법불합치/], ['한정위헌', /한정위헌/], ['한정합헌', /한정합헌/], ['합헌', /(?:^|[\s,])합헌/], ['인용', /인용/], ['기각', /기각/], ['각하', /각하/]];
const isKind = (r, k) => (KIND.find((x) => x[0] === k) || [0, / /])[1].test(r.result);
// only: what narrows a list — { res: '위헌', kind: '헌마' (of the numbers decided together, any), years: 5 (this one the first), newest: true }
const MARKS = ['헌가', '헌나', '헌다', '헌라', '헌마', '헌바'];
const yearOf = (years) => (years ? `${new Date().getFullYear() - years + 1}` : '');
const passes = (r, { res, kind, years }) => (!res || isKind(r, res)) && (!kind || [r.no, ...r.also].some((n) => n.includes(kind))) && r.day >= yearOf(years);
const narrows = (only) => !!only && !!(only.res || only.kind || only.years);
// a page of a list of decisions, each with the passage that answers: { total, exact, rows, kinds, cut }
// (kinds, marks: the results and the kinds of case there are, ['위헌', …], ['헌마', …]; cut: many of them turned out not to say it, so how
// many do is not known)
async function page(x, list, { exact = list.length, only = null, n = 1, size = 20, ideas = [] }) {
  const few = narrows(only), fit = few ? list.slice(0, exact).filter((e) => passes(x.rows[e.d], only)) : list, near = new Set(few ? [] : list.slice(exact)), good = [];
  const past = (e) => (near.has(e) ? 2 : e.more && e.more.was ? 1 : 0), some = only && only.newest ? [...fit].sort((a, b) => past(a) - past(b) || x.rows[b.d].day.localeCompare(x.rows[a.d].day) || a.d - b.d) : fit;
  let read = 0;
  for (let step = size; read < some.length && good.length < n * size; step *= 2) { const next = some.slice(read, read += step), ok = await Promise.all(next.map((e) => told(x, e, ideas))); good.push(...next.filter((e, i) => ok[i])); }
  const seen = Math.min(read, some.length), out = some.slice(0, seen).filter((e) => !e.ok).length, many = out > seen / 4 && seen < some.length;
  const kept = list.slice(0, exact).filter((e) => e.ok !== false), cut = many || !!(only && only.res && kept.some((e) => !x.rows[e.d].result && passes(x.rows[e.d], { ...only, res: '' })));   // (one whose outcome the index does not have: how many are 위헌 is not known)
  const rows = good.slice((n - 1) * size, n * size).map((e) => {
    return { ...x.rows[e.d], ...(e.more || {}), ...(e.says ? { says: e.says } : {}), ...(near.has(e) ? { near: true } : {}) };
  });
  return { total: some.length - out, exact: few ? some.length - out : kept.length, rows, cut, ...(many ? { kinds: [], marks: [] } : { kinds: KIND.map((k) => k[0]).filter((k) => kept.some((e) => isKind(x.rows[e.d], k))), marks: MARKS.filter((kind) => kept.some((e) => passes(x.rows[e.d], { kind }))) }) };
}
const YEAR = /^((?:19|20)\d{2})년?$/;
// among: only the decisions of an article (byArticle's); a year among several words is the year decided
export const search = asAt(async (q, n = 1, { only = null, among = null } = {}) => {
  const [x] = await Promise.all([current(), calledSoon()]), typed = words(terms.shorten(q)), year = typed.length > 1 ? (typed.map((w) => YEAR.exec(w)).find(Boolean) || [])[1] : '', kept = typed.filter((w) => !LINK.test(w)), ws = (kept.length ? kept : typed).filter((w) => !year || !YEAR.test(w));
  const key = ws.join(' ');
  const { list, whole, ideas } = await foundOnce(x, key, ws, n), on = among && new Map((await among).map((e) => [e.d, e])), fits = (e) => (!year || x.rows[e.d].day.startsWith(year)) && (!on || on.has(e.d));
  const some = year || on ? list.filter(fits) : list, exact = year || on ? list.slice(0, whole).filter(fits).length : whole;
  const got = await page(x, some, { exact, only, n, ideas });
  return { ...!got.total && !narrows(only) && ideas.length === 1 && await tail(x, ideas[0].text, fits, n) || got, year: year || '' };
});
// one word that nothing says: what says the end of it, from the start of a word ('가산점' for 군가산점), as decisions like those asked for
async function tail(x, word, fits, n) {
  for (let k = 1; word.length - k > 2; k++) {
    const key = ` ${word.slice(k)}`;
    const { list, ideas } = await foundOnce(x, key, [word.slice(k)], n);
    for (const c of ideas) c.start = true;
    const got = await page(x, list.filter((e) => e.holds.length && fits(e)), { exact: 0, n, ideas });
    if (got.total) return got;
  }
  return null;
}
// The decisions on an article (or, art left out, on a law): those the digest files a passage of under it, and those whose own name says it — under every name the law had
// (oldArticlesOf); those of before a 전부개정 gave the number to another article (wholeOf) after the others, each with was. In order: the
// court's leading ones, those whose own name says it and those quoted most under it, then the newest
async function articleList(x, { law, art = 0, sub = 0, para = 0 }, old) {
  const now = await todayOf(law, art, sub), arts = await part(x.v, 'a.json', (r) => r.json());
  const asks = [now, ...oldArticlesOf(now.name, now.art, now.sub || 0), { name: law, art, sub }], seen = new Set(), got = new Map();
  // (n: the court's own passages under it, the first of them shown; own: its name says the article)
  const take = (d, more) => { if (!got.has(d)) got.set(d, { d, holds: [], n: 0, own: false, more }); return got.get(d); };
  const gather = (a, more) => {
    const key = citeKey(a.name, a.art || 0, a.sub), k = key.split('|')[0], p = Number(a.art) === Number(art) ? para : 0;
    if (seen.has(key)) return; seen.add(key);
    for (const h of art ? arts[p ? `${key}|${p}` : key] || [] : Object.keys(arts).filter((y) => y.startsWith(k + '|')).flatMap((y) => arts[y])) { if (!x.holds[h]) throw moved(x); const e = take(x.holds[h].ds[0], more); if (!x.holds[h].op) { e.n++; if (e.holds.length < 1) e.holds.push({ p: h }); } }
    if (/^헌법(?:재판소법)?$/.test(k)) return;   // (a case's name tells the law it reviews, never the constitution's article)
    const named = new RegExp(`(?<![가-힣])${[...k].map((c) => (c === '·' ? '[·ㆍ]' : c)).join('\\s*')}`);
    x.rows.forEach((r, d) => { if (named.test(r.name) && (!art || scanArticles(r.name).some((y) => citeKey(y.law.replace(/^구\s+/, ''), y.art, y.sub) === key && (!p || !y.para || Number(y.para) === p)))) take(d, more).own = true; });
  };
  for (const a of asks) gather(a, a.name.replace(/\s/g, '') === now.name.replace(/\s/g, '') ? null : { oldName: a.name });
  const whole = art ? await wholeOf(now.name, now.art).catch(() => null) : null, turn = (e) => (e.more && e.more.was ? 1 : 0);
  if (whole) {
    for (const e of got.values()) { const u = !(e.more && e.more.oldName) && stoodUntil(whole, x.rows[e.d].date); if (u) e.more = { oldName: now.name, was: oldLabel(u, now) }; }
    for (const w of wasArticles(now.name, now.art, now.sub || 0)) {
      const mine = new Map(got); got.clear(); gather({ name: now.name, ...w }, null);
      for (const [d, e] of got) if (!mine.has(d) && stoodUntil(whole, x.rows[d].date) === w.upto) mine.set(d, { ...e, more: { oldName: now.name, was: oldLabel(w.upto, w) } });
      got.clear(); for (const [d, e] of mine) got.set(d, e);
    }
  }
  const lead = (e) => (x.rows[e.d].seq ? 3 : 0) + (e.own ? 2 : 0) + Math.min(4, e.n);
  return [...got.values()].filter((e) => !old || turn(e)).sort((a, b) => turn(a) - turn(b) || lead(b) - lead(a) || x.rows[b.d].day.localeCompare(x.rows[a.d].day) || a.d - b.d);
}
const listed = new Map();
async function ofArticle(a, old) {
  const x = await current(), key = [citeKey(a.law, a.art, a.sub), a.para || 0, old].join('|'), had = listed.get(key);
  if (had && had.x === x) return had;
  const l = { x, p: articleList(x, a, old) };
  listed.set(key, l); l.p.catch(() => listed.delete(key));
  return l;
}
//   → { total, now, rows, kinds, all, nos }   (nos: their numbers, every way they are filed; now: on the article asked, not on what the number was before a 전부개정; all: every one's
//   number, day and result, for the flow by year)
export const byArticle = asAt(async (a, n = 1, { old = false, only = null } = {}) => {
  const { x, p } = await ofArticle(a, old), list = await p, now = list.filter((e) => old || !(e.more && e.more.was));
  return { ...await page(x, list, { only, n }), now: narrows(only) ? undefined : now.length, all: now.map((e) => x.rows[e.d]), nos: list.flatMap((e) => [x.rows[e.d].no, ...x.rows[e.d].also]) };
});
export const among = async (a, old = false) => (await ofArticle(a, old)).p;
// one decision by its number, with what the digest quotes from it ([{ title, text, op }]); null when the index has none
export const decision = asAt(async (no) => {
  const x = await current(), d = x.at.get(no);
  if (d == null) return null;
  const r = x.rows[d], says = (await Promise.all((x.of.get(d) || []).filter((h) => x.holds[h].ds[0] === d).slice(0, 12).map((h) => passage(x, h).catch(unlessMoved)))).filter(Boolean);
  return { ...r, says, ...(OPEN ? { joined: r.joined || !!r.also.length || says.some((p) => p.joined) } : {}) };   // (0128.kr/search never has the court's own heading: 등 as the digest writes it)
});
