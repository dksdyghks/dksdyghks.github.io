// Makes 1502/kci/early.json (see early-papers.js) from lists of the issues older than KCI's numbers:
//   node early_papers.mjs <where to write> <lists.json> <records.jsonl>
// and beside it the same papers' records, as printed, which kci_index.py takes into the index of words
// (_src/kci-harvest/early-papers.jsonl): those with an author — what the lists name nobody for is a heading, a rule, a treaty's text.
// lists.json: [{place, dir}] — a folder of DBpia's lists, one file an issue (voisNodeList), with place {PLCT number: society's
// number} — or [{place, society, rows}]: a file of [{journal, title, authors ('a, b'), year, code, art}] of one journal, with
// place 'kyobo' or [client, journal] of 한국학술정보; before: the first year KCI knows, from which on no paper is taken.
import fs from 'node:fs';
import path from 'node:path';
import { titleKey, nameKey, personKey, read, earlyPaper } from '../early-papers.js';
import { hangulize, personName, isSurnameStart, plainTitle } from '../naming.js';
import { aside } from '../paperonly.js';
const [, , to, lists, records] = process.argv, load = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
// (what stands in an issue beside its papers)
const ASIDE = /^(?:목차|차례|표지|판권|간행사|발간사|창간사|축사|송수사|공지사항|논문심사|발간등기부|편집후기|머리말|권두언|휘보|회칙|회원명부|부록|contents)/;
// 한국학술정보 writes into a title what is none of it: an occasion or a series before it (화갑기념 : …, 특집 1 : … ; …), the journal
// after it, and hanja in brackets after the Hangul it repeats (상법상의 (商法上) 공정 (公正) 타당한 …)
const bare = (title, society) => title.replace(/\s*\(([^()]*)\)\s*$/, (m, inside) => (inside.includes(society) ? '' : m))
  .replace(/^(?:[^:;]*(?:기념|추모 특집|발표|\[ 판례평석 \])|특집[^:;]*|자료|기타|판례평석)\s*:\s/, '').replace(/^.*\s;\s(?:[가-힣]{2,4} : )?/, '')
  .replace(/\s*\(([\u3400-\u9FFF\uF900-\uFAFF\s]+)\)/g, (m, hanja, at, whole) => {
    const before = whole.slice(0, at), same = nameKey(hanja);
    return nameKey(before).endsWith(same) || nameKey(before.split(/\s+/).pop()).includes(same) ? '' : m;
  });
// ('이범찬 ( Beom Chan Lee ), 이덕연(역), ( Hans Stoll )')
const people = (names) => names.split(/,\s*(?![^()]*\))/).map((a) => a.replace(/\([^()]*\)/g, '').trim() || a.replace(/[()]/g, '').trim());
// (洪吉東 홍길동, as 국회도서관's rows have it: a name of four hanja is a Japanese scholar's, and stays)
const written = (a) => { const n = a.replace(/\s+/g, '').length < 4 && personName(a); return n && isSurnameStart(n) ? n : a; };
const journals = [], papers = [], rows = [], seen = new Set();
function add(name, society, place, title, by, year, node, { m, v, i, fp, lp }) {
  const key = titleKey(plainTitle(title));   // (the app shows a title without its note's number, '… 1)', and asks by what it shows)
  if (!place || key.length < 2 || seen.has(node) || ASIDE.test(key)) return;
  seen.add(node);
  let j = journals.findIndex((e) => e[0] === name && e[1] === society);
  if (j < 0) j = journals.push([name, society, place]) - 1;
  papers.push([j, key, by.map(personKey).filter(Boolean).join('·'), Number(year), node]);
  const t = title.replace(/<\/?(?:sub|sup|i|b)>/gi, '').replace(/\s+/g, ' ').trim(), a = by.map((n) => n.replace(/&amp$/, '').trim()).filter((n) => n && n !== '편집부').map(written);
  if (a.length && ![t, hangulize(t)].some((s) => aside({ t: s, journal: name, fp, lp }))) rows.push({ t, a, j: name, p: society, y: String(year), m, v, i, fp, lp });
}
for (const l of load(lists)) {
  if (l.rows) {
    for (const r of load(l.rows)) if (!l.before || Number(r.year) < l.before) add(r.journal, l.society, l.place, Array.isArray(l.place) ? bare(r.title, l.society) : r.title, people(r.authors), r.year, l.place === 'kyobo' ? `${r.code} ${r.art}` : r.code, { v: r.vol, i: r.iss, fp: r.fp, lp: r.lp });
    continue;
  }
  for (const f of fs.readdirSync(l.dir).sort()) for (const x of load(path.join(l.dir, f)).nodeList || []) {
    const node = /^NODE(\d{8})$/.exec(x.node_ID)?.[1];
    // ('李基喆;708133241^노희범;879592391')
    if (node) add(x.svc_ORGN_PLCT_NM, x.iprd_NM, l.place[x.plct_ID.slice(4)], x.node_ttle, String(x.autr_nm || '').split('^').map((a) => a.split(';')[0]), x.pbsh_yy, node, { m: x.pbsh_mm, v: x.vol, i: x.isue, fp: x.frst_page, lp: x.end_page });
  }
}
// (open: the app has the page of its text)
if (records) {
  read({ journals, papers });
  fs.writeFileSync(records, rows.map((r) => JSON.stringify({ ...r, open: earlyPaper({ t: plainTitle(r.t), a: r.a, y: r.y, journal: r.j, publisher: r.p }) && 1 }, (k, x) => (!x || x === '0' ? undefined : x))).sort().join('\n') + '\n');
}
papers.sort((a, b) => a[0] - b[0] || a[3] - b[3] || (a[4] < b[4] ? -1 : 1));
fs.writeFileSync(to, `{"journals":${JSON.stringify(journals)},\n"papers":[\n${papers.map((p) => JSON.stringify(p)).join(',\n')}\n]}\n`);
console.log(journals.map(([n, s]) => `${n} (${s})`).join(', '), papers.length, 'papers');
