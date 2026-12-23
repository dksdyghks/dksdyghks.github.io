// Makes 1502/kci/early.json (see early-papers.js) from lists of the issues older than KCI's numbers:
//   node early_papers.mjs <where to write> <lists.json>
// lists.json: [{place, dir}] — a folder of DBpia's lists, one file an issue (voisNodeList), with place {PLCT number: society's
// number} — or [{place, society, rows}]: a file of [{journal, title, authors ('a, b'), year, code, art}] of one journal, with
// place 'kyobo' or [client, journal] of 한국학술정보; before: the first year KCI knows, from which on no paper is taken.
import fs from 'node:fs';
import path from 'node:path';
import { titleKey, nameKey } from '../early-papers.js';
const [, , to, lists] = process.argv, load = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
// (what stands in an issue beside its papers)
const ASIDE = /^(?:목차|차례|표지|판권|간행사|발간사|발간등기부|편집후기|머리말|권두언|휘보|회칙|회원명부|부록|contents)/;
const journals = [], papers = [], seen = new Set();
function add(name, society, place, title, by, year, node) {
  const key = titleKey(title);
  if (!place || key.length < 2 || seen.has(node) || ASIDE.test(key)) return;
  seen.add(node);
  let j = journals.findIndex((e) => e[0] === name && e[1] === society);
  if (j < 0) j = journals.push([name, society, place]) - 1;
  papers.push([j, key, by.map(nameKey).filter(Boolean).join('·'), Number(year), node]);
}
for (const l of load(lists)) {
  if (l.rows) {
    for (const r of load(l.rows)) if (!l.before || Number(r.year) < l.before) add(r.journal, l.society, l.place, r.title, r.authors.split(/,\s*/), r.year, l.place === 'kyobo' ? `${r.code} ${r.art}` : r.code);
    continue;
  }
  for (const f of fs.readdirSync(l.dir).sort()) for (const x of load(path.join(l.dir, f)).nodeList || []) {
    const node = /^NODE(\d{8})$/.exec(x.node_ID)?.[1];
    // ('李基喆;708133241^노희범;879592391')
    if (node) add(x.svc_ORGN_PLCT_NM, x.iprd_NM, l.place[x.plct_ID.slice(4)], x.node_ttle, String(x.autr_nm || '').split('^').map((a) => a.split(';')[0]), x.pbsh_yy, node);
  }
}
papers.sort((a, b) => a[0] - b[0] || a[3] - b[3] || (a[4] < b[4] ? -1 : 1));
fs.writeFileSync(to, `{"journals":${JSON.stringify(journals)},\n"papers":[\n${papers.map((p) => JSON.stringify(p)).join(',\n')}\n]}\n`);
console.log(journals.map(([n, s]) => `${n} (${s})`).join(', '), papers.length, 'papers');
