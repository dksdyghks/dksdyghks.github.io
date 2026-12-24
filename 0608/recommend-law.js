// 책장 — 추천 판례·법령: from the papers bookmarked, the leading decisions of 헌법재판소 and 대법원 on the same articles, cases and
// subjects, and the articles they turn on. As 추천 논문 (recommend.js): a paper is taken as its terms(), each weighed by how few hold it.
// Nothing here draws, stores or fetches: the index (lead/, _tools/make-lead.mjs) is read by the read(name) handed in, and the bookmarks go
// nowhere. What is not in the index is not said: no answer is better than one that has nothing to do with the bookmarks.
import * as papers from './papers.js';
import { hangulize } from './naming.js';
import { terms } from './recommend.js';
import { scanArticles, oldLaw, lawId, lawAliases } from './laws.js';
import { shorten } from './terms.js';

/* ---------- the index ---------- */
const num = (s) => parseInt(s, 36), b36s = (s) => { let p = 0; return s ? s.split(',').map((x) => (p += num(x))) : []; };
const dayOf = (d) => (d.length === 6 ? (d < '50' ? '20' : '19') + d : d);
const push = (map, k, x) => { const l = map.get(k); if (l) l.push(x); else map.set(k, [x]); };
const lines = (t) => String(t || '').split('\n').filter(Boolean).map((l) => l.split('\t'));
const partOf = (s, n) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 0) % n;
const wordPart = (k, n) => (Math.imul(k.charCodeAt(0) * 31 + k.charCodeAt(1), 0x9e3779b1) >>> 0) % n;
const bareKey = (k) => k.replace('*', '');
// read(name) → its text. → ix: rows (lead/ says what they hold), laws, at: number → line, on: 'law.article' → [lines] ('…*': the article of a
// text before a 전부개정); word(key), after(no) and name(lines): asked for as they are needed; was: number → what changed it since, of those that are in no row
export async function leadIndex(read) {
  const [v, rowsText, lawsText] = await Promise.all([read('v.json').then(JSON.parse), read('rows.tsv'), read('laws.tsv')]);
  const laws = lawsText.split('\n').map((l) => { const [name, day = '', gone = '', arts = ''] = l.split('\t'); return { name, day, gone, heads: new Map(arts ? arts.split('|').map((a) => { const i = a.indexOf(':'); return [a.slice(0, i), a.slice(i + 1)]; }) : []) }; });
  const at = new Map(), on = new Map(), law = new Map(laws.map((l, i) => [lawId(l.name), i])), [nos, days, results, weights, on_, nows] = rowsText.split('\n\t\n').map((c) => c.split('\n'));
  const rows = nos.map((no, d) => {
    const [lead, cited, ps] = weights[d].replace('-', '').split('.').map(Number), hj = d < v.hj, res = results[d];
    at.set(no, d);
    const r = { no, day: dayOf(days[d]), hj, res: hj ? res.split(',').join(', ') : '', enbanc: res === 'c', lead, cited, papers: ps, dull: weights[d].endsWith('-'), now: nows[d] || '', arts: [] };
    for (const a of on_[d] ? on_[d].split(' ') : []) { const m = /^(!?)([0-9a-z]+)\.([\d의]+)(\*?)((?:\/\d+)*)$/.exec(a); if (!m) continue; const key = `${num(m[2])}.${m[3]}${m[4]}`; r.arts.push({ key, own: !!m[1], paras: m[5].split('/').filter(Boolean).map(Number) }); push(on, key, d); }
    return r;
  });
  for (const [no, d] of Object.entries(v.also || {})) if (!at.has(no)) at.set(no, num(d));
  const parts = new Map(), part = (name) => { if (!parts.has(name)) { const p = read(name).then((t) => new Map(lines(t).map(([k, ...x]) => [k, x]))); parts.set(name, p); p.catch(() => parts.delete(name)); } return parts.get(name); };
  const byLaw = new Map(); rows.forEach((r, d) => { for (const l of new Set(r.arts.filter((a) => a.own || !r.hj).map((a) => a.key.split('.')[0]))) push(byLaw, l, d); });
  return { v, n: rows.length, rows, was: v.was || {}, of: (l) => byLaw.get(String(l)) || [], laws, law, at, on, one: new Set(v.one || []),
    partOf: (key) => wordPart(key, v.shards),
    word: async (key) => {
      const x = (await part(`w/${wordPart(key, v.shards)}.tsv`)).get(key); if (!x) return null;
      const arts = (x[5] ? x[5].split('|') : []).map((a) => { const [, said, l, art, head] = /^(~?)([0-9a-z]+)\.([^:]+):(.*)$/.exec(a); return said ? { key: `${num(l)}.${art}`, papers: parseInt(head, 10), para: Number(head.split('/')[1]) || 0 } : { key: `${num(l)}.${art}`, head }; });
      return { key, papers: parseInt(x[0], 10), loose: x[0].endsWith('-'), n: Number(x[1]) || 0, told: b36s(x[2]), head: b36s(x[3]), body: b36s(x[4]), arts, papersOnly: new Set(b36s(x[6])), source: new Set(b36s(x[7])) };
    },
    after: async (no) => { const x = (await part(`c/${partOf(no, 32)}.tsv`)).get(no); return x ? b36s(x[0]) : []; },
    name: (ds) => Promise.all(ds.map(async (d) => { const r = rows[d]; if (r.name === undefined) { const l = (await read(`n/${Math.floor(d / v.names)}.tsv`)).split('\n')[d % v.names] || ''; [r.name, r.nick = ''] = l.split('\t'); } return r; })) };
}
// decisions come since the index was made ([{ no, day, res, name, nick, hj, enbanc }], as hjq and precq give them): on the articles their name says
export function withLate(ix, late = []) {
  const add = late.filter((r) => r.no && !ix.at.has(r.no)); if (!add.length) return ix;
  const rows = ix.rows.slice(), at = new Map(ix.at), on = new Map(ix.on);
  for (const r of add) {
    const arts = scanArticles(r.name || '').filter((a) => typeof a.art === 'number').map((a) => ({ key: todays(ix, a, r.day.slice(0, 4)), own: true, paras: a.para ? [a.para] : [] })).filter((a) => a.key), d = rows.length;
    at.set(r.no, d); for (const a of arts) on.set(a.key, [...(on.get(a.key) || []), d]);
    rows.push({ res: '', enbanc: false, nick: '', ...r, lead: 1, cited: 0, papers: 0, now: '', arts, fresh: true });
  }
  return { ...ix, rows, at, on, name: (ds) => Promise.all(ds.map(async (d) => (rows[d].fresh ? rows[d] : (await ix.name([d]))[0]))) };
}

/* ---------- a bookmark ---------- */
const DOCKET = /(?<!\d)((?:19|20)?\d{2})\s*(헌\s*[가나다라마바사아]|두|다|도|므|스|후|추|수|재다|재두|재도)\s*(\d{1,7})(?!\d)/g;
export const docketsOf = (text) => [...new Set([...String(text).normalize('NFKC').matchAll(DOCKET)].map((m) => (m[1].length === 4 && m[1] < '2000' ? m[1].slice(2) : m[1]) + m[2].replace(/\s/g, '') + Number(m[3])))];
// an article cited in a text of a year → its key in the index as it stands today, * when its number is of a text replaced since; '' when no law of the index
function todays(ix, a, year) {
  const said = /^([^:]+): /.exec(a.old || ''), name = (said ? said[1] : a.law).replace(/^구\s+/, '').replace(/[\s·ㆍ]/g, ''), art = String(a.art) + (a.sub ? '의' + a.sub : '');
  if (a.oldcon || a.law === '구 헌법') return '';
  for (const [k, to] of Object.entries(ix.v.before || {})) { const [n, x, upto] = k.split('|'); if (n === name && x === art && (!upto || (year && year <= upto.slice(0, 4)))) { const [l, y] = to.split('.'); return `${num(l)}.${y}`; } }
  const o = oldLaw(name); if (o && o.gone) return '';
  const i = ix.law.get(lawId(o ? o.now : name)); if (i === undefined) return '';
  const { day } = ix.laws[i];
  return `${i}.${art}${(o && o.whole) || (day && year && year <= day.slice(0, 4)) ? '*' : ''}`;
}
const flat = (s) => String(s).normalize('NFKC').replace(/[^0-9A-Za-z가-힣]/g, '');
const cut = (t, n = 26) => { const s = papers.mainTitle(t || '').replace(/\s+/g, ' ').trim().replace(/‘/g, '“').replace(/’/g, '”') || String(t || ''); return s.length > n ? s.slice(0, n).replace(/\s+\S{0,3}$/, '').replace(/\s*“[^”]*$/, '').trim() + '…' : s; };
const MOST = 80, SEEDS = 24, PARTS = 34, SUBJECTS = 12;
// a subject as the paper writes it, for terms() and the index's words may have lost their last letter as a particle ('선거보', '행정지', '교육받 권리'): the letters of its
// keyword, where a word has no particle but between two of them, else of its title
const END = { 허: '가', 주: '의', 제: '도', 결: '과', 평: '가', 휴: '가', 효: '과', 성: '과' };
function written({ q }, x) {
  const re = new RegExp(q.split(' ').map((w) => [...w].join('\\s?')).join('[가-힣]?\\s*'));
  for (const k of x.kw || []) { const s = k.replace(/\([^)]*\)/g, '').trim(), m = re.exec(s); if (m) { const [rest] = /^[가-힣]*/.exec(s.slice(m.index + m[0].length)), last = s.length - m.index - m[0].length === rest.length; return rest.length === 1 && (last || !/[의과와및에적상]/.test(rest)) ? m[0] + rest : m[0]; } }
  const m = re.exec(x.t), end = m && END[q.slice(-1)]; return m ? m[0] + (end && q.length > 2 && x.t.startsWith(m[0] + end, m.index) ? end : '') : q;
}
// (what has '행정지' in it may be on '집행정지'; '책임주의' is no other word's part)
const cutShort = (key, q) => !flat(q).endsWith(key.slice(-1)) && !/(?:주의|제도)$/.test(q);
// words that say how a court or a paper goes about it, not what it is about, and those that only describe
const MANNER = /(?:다운|로운|스러운|롭게|하게|있어|지닌|적인|못한|않은)$|^(?:우리|노력|항소심|상고심|제?1심|인터넷|신청권|위헌법률심판|헌법소원심판|헌법소원|헌법재판|사실행위|기본권|심판대상|병합|인용|기각|각하|견해|선고|미국|독일|프랑스|일본|(?:엄격한?|완화된?|합리)?(?:비례성?|자의금지|과잉금지|합리성|평등|위헌)(?:의?원칙|의?원리)?(?:심사|심사기준|심사강도)?|심사강도|목적정당성|수단적합성|침해최소성|피해최소성|법익균형성|(?:보장|특별|특례|기본|진흥|보호|관리|규제|조정)법상?)$/;
const rightsIn = (t) => String(t).match(/(?:[가-힣]+(?:다운|한)\s)?[가-힣]+[을를]\s?(?:할|받을|누릴)\s?권리/g) || [];   // ('인간다운 생활을 할 권리')
const empty = (w) => MANNER.test(w) || /^(?:선고|판결|가지|있어)$/.test(w) || !terms({ t: '', kw: [w] }, 1).length;
// (the title's own words are asked for beside the keywords: a paper on 대통령 탄핵 may have only '양당제' and the like for keywords)
const subjectsOf = (x, n) => {
  const all = terms({ ...x, kw: [...(x.kw || []), ...rightsIn(x.t)] }, 24).filter((t) => !MANNER.test(t.key) && !t.q.split(' ').every(empty)), kws = all.filter((t) => t.kw), title = all.filter((t) => t.main && !t.kw);
  for (const t of all) if (/권리$/.test(t.key) && rightsIn(x.t).some((w) => terms({ t: '', kw: [w] }, 1)[0]?.key === t.key)) Object.assign(t, { main: true, sole: true, c: 1.7 });
  const order = []; for (let i = 0; order.length < Math.min(n, all.length); i++) for (const l of kws.length ? [kws, title] : [all]) if (l[i]) order.push(l[i]); else if (i >= kws.length && i >= title.length) { order.push(...all.filter((t) => !order.includes(t))); break; }
  return order.slice(0, n).map((t) => ({ ...t, c: t.main && t.key.length > 3 ? Math.max(t.c, 1.35) : t.c, q: written(t, x) }));
};
// a paper on the law of another time has nothing of ours; one on another country's, only what it names or what is its very subject
const PAST = /로마법|고대|중세|조선|고려사|고려시대|대한제국|경국대전|대명률|구한말|일제|식민지|임시정부/, FAR = /독일|프랑스|영국|미국|일본|중국|대만|베트남|스위스|오스트리아|이탈리아|스페인|러시아|캐나다|호주(?!제)|뉴질랜드|네덜란드|벨기에|스웨덴|노르웨이|덴마크|핀란드|폴란드|헝가리|체코|그리스|포르투갈|튀르키예|터키|이스라엘|우크라이나|카자흐스탄|우즈베키스탄|몽골|인도네시아|말레이시아|싱가포르|필리핀|태국|미얀마|캄보디아|라오스|브라질|아르헨티나|칠레|멕시코|콜롬비아|남아프리카|유럽|(?<![A-Za-z])(?:EU|US|UK)(?![A-Za-z])/, OURS = /우리|한국|대법원 \d|헌재|시사점/;
const inHangul = (x) => ({ ...x, t: hangulize(x.t || ''), kw: (x.kw || []).map(hangulize) });
// the laws of the index a title or a keyword names, 헌법 aside ('국민기초생활 보장법상')
function lawsIn(ix, own) { const all = flat(own); return new Set(ix.laws.flatMap((l, i) => { const n = (l.flat ??= flat(l.name)); return !l.gone && n.length > 3 && all.includes(n) ? [String(i)] : []; }).concat(terms({ t: own.split('. ')[0], kw: own.split('. ').pop().split(', ') }, 9).flatMap((t) => { const i = t.key === '헌법' ? undefined : ix.law.get(lawId(t.key)); return i === undefined ? [] : [String(i)]; }))); }
// what a decision asks by: its articles, and what it goes by — of 헌재 only its common name, for the other says no more than the article. One the index has not
// is gone by by the name it was kept with
function ofCase(ix, r, { no, name = '' }) {
  const arts = r ? r.arts.map((a) => ({ ...a, v: a.own ? 1.2 : 0.7 })) : scanArticles(name).filter((a) => typeof a.art === 'number').map((a) => ({ key: todays(ix, a, ''), own: true, v: 1.2, paras: a.para ? [a.para] : [] })).filter((a) => a.key);
  const by = r ? r.nick || (r.hj ? '' : r.name) : /헌/.test(no) && !/사건$/.test(name) ? '' : name;
  return { name: r ? `${r.name} ${r.nick}` : name, arts, terms: by ? subjectsOf({ t: by.replace(/\s*사건$|\S+\s+(?=공관)/g, '') }, 3) : [], x: { t: name, kw: [by] } };
}
// what each bookmark asks of the index: the cases and articles it names, its subjects (a paper), or its own line (a decision: { no, name }) or article ({ law, art, sub })
async function profiles(ix, seeds) {
  const used = seeds.slice(0, MOST), given = used.map((s) => (s.no ? ix.at.get(s.no) : undefined)); await ix.name(given.filter((d) => d !== undefined));
  return used.map((s, i) => {
    if (s.no) return { i, d: given[i], no: s.no, title: s.no, cases: [], ...ofCase(ix, ix.rows[given[i]], s) };
    if (s.law) { const l = ix.law.get(lawId(s.law)), key = `${l}.${s.art}${s.sub ? '의' + s.sub : ''}`; return { i, title: l === undefined ? s.law : labelOf(ix, key), brief: l === undefined ? s.law : labelOf(ix, key, 0, brief), article: l === undefined ? '' : key, cases: [], terms: [], x: { t: '' }, arts: l === undefined ? [] : [{ key, own: true, v: 1.2, paras: s.para ? [s.para] : [] }] }; }
    const x = inHangul(s.x), own = `${x.t}. ${x.kw.join(', ')}`, arts = new Map(), plain = x.t.replace(/연방대법원|미국 대법원/g, '');
    // (an abstract on another country's constitution says '헌법 제41조' of that one, the country named only in the title)
    const theirs = FAR.test(x.t) && !/(?:우리|한국|대한민국|현행)\s?헌법/.test(x.ab || '');
    const take = (t, v) => { for (const a of scanArticles(t)) { if (typeof a.art !== 'number' || (theirs && v === 1 && a.law === '헌법')) continue; const key = todays(ix, a, String(x.y || '')), was = arts.get(key); if (key && !was) arts.set(key, { key, own: v > 1, v, paras: a.para ? [a.para] : [], said: true }); else if (was && a.para && !was.paras.includes(a.para)) was.paras.push(a.para); } };
    take(own, 1.2); take(x.ab || '', 1);
    return { i, x, title: s.x.t, own: flat(own), head: String(x.t).split(/[,·‧ㆍ]/).map(flat).join(','), laws: lawsIn(ix, own), titled: lawsIn(ix, `${x.t}. `), past: PAST.test(x.t), far: FAR.test(x.t) && !OURS.test(plain), cases: docketsOf(`${own} ${x.ab || ''}`), arts: [...arts.values()], terms: PAST.test(x.t) ? [] : subjectsOf(x, SUBJECTS) };
  });
}
/* ---------- weights ---------- */
// how alike a decision must be: one word alone must be a rare one, and rarer still when it is short (a long key word few decisions have is enough: '고위공직자범죄수사처')
const NEAR = 7, SHORT = 8.2, LONG = 6, TOLD = 5.3, long = (t) => t.kw && t.key.length > 4 && t.v > 5, idf = (n, of) => (n ? Math.log(of / n) : 0);
const rare = (ix, key) => Math.min(6.5, idf((ix.on.get(key) || []).length || 1, ix.n));   // (헌법 제11조 1.9, 공직선거법 제59조 6)
const COMMON = 3.6;   // an article one decision in forty is on says little of what is decided
// what a subject is worth: by how few of the decisions have it, less when a great many papers do, when it is only a law's name, and when no paper has it for a keyword
const worth = (ix, x, t) => { const broad = Math.log(110000 / Math.max(1, x.papers)); return broad < 3.5 ? 0 : Math.min(6.5, idf(x.n || 1, ix.n)) * Math.min(1, broad / 6) * t.c * (x.key.length < 3 ? 0.6 : 1) * (ix.law.has(lawId(x.key)) ? 0.7 : 1) * (x.loose ? 0.4 : 1); };
/* One word alone, with no article, case or law shared, is enough when it says what field it is of: most of its decisions are on one special law
   ('선거운동': 공직선거법), it is several words or a long one ('교육을 받을 권리', '권한쟁의심판'),
   or few decisions and few papers have it — and then the decision has it itself, not only a paper that discusses it, unless
   its decisions are on one law or the word is rare in papers too. Any other ('디지털', '선거', '제척기간', which a claim for goods has as a licence withdrawn does) wants a decision
   on a law the bookmark leads to by something else (field), and one of the great codes only when the bookmark names it */
const CODES = /^(?:민법|상법|형법|민사소송법|민사집행법|형사소송법|행정소송법|국가공무원법)$/;
function homeOf(ix, t) {   // the law most of its decisions are on, 헌법 and 헌법재판소법 aside
  const n = new Map(), con = [ix.law.get('헌법'), ix.law.get('헌법재판소법')].map(String); let all = 0;
  for (const d of new Set([...t.told, ...t.head])) { const on = new Set(ix.rows[d].arts.map((a) => a.key.split('.')[0]).filter((l) => !con.includes(l))); if (on.size) all++; for (const l of on) n.set(l, (n.get(l) || 0) + 1); }
  const [l, c] = [...n].sort((a, b) => b[1] - a[1])[0] || ['', 0]; return c > 2 && c >= all * 0.55 ? l : '';
}
const special = (ix, t) => (t.special ??= !!t.home && t.n <= 200 && !CODES.test(ix.laws[t.home].name)), few = (t) => t.n <= 60 && t.papers <= 250;
const enough = (ix, t, told) => t.key.length > 5 || special(ix, t) || (few(t) && (!told || !!t.home || t.papers <= 60));
const led = (ix, s, l) => !CODES.test(ix.laws[l].name) || !!s.laws?.has(l) || s.arts.some((a) => a.key.startsWith(l + '.'));
const merely = (ix, x) => x.n > 25 && ix.law.has(lawId(x.key));   // ('공직선거법' is no subject: many decisions are on it, on everything)
const over = (r) => /(?:변경|폐기|위헌|헌법불합치)/.test(r.now) && !/일부/.test(r.now);
function leading(r, year) {
  const age = Math.max(0, year - Number(r.day.slice(0, 4)));
  return (1 + (r.hj ? (/위헌|불합치|한정|인용/.test(r.res) ? 0.18 : 0) + (r.lead > 1 ? 0.2 : r.lead ? 0.08 : 0) : r.enbanc ? 0.28 : 0) + 0.05 * Math.log2(1 + r.cited) + 0.09 * Math.log2(1 + r.papers))
    * (1 + 0.2 * Math.max(0, 1 - age / 20)) * (over(r) ? 0.6 : r.now ? 0.85 : 1);
}
const labelOf = (ix, key, para, as = (name) => name) => { const [l, art] = key.split('.'), [n, sub] = art.replace('*', '').split('의'); return `${as(ix.laws[l].name)} 제${n}조${sub ? '의' + sub : ''}${para ? ` 제${para}항` : ''}`; };
// a subject in the index: as it is, else its longest beginning that is a subject there ('당선무효제도' → 당선무효), else the last of its words ('헌법재판소 낙태죄' → 낙태죄)
async function lookUp(ix, t, parts) {
  const got = await ix.word(t.key), found = got && !got.loose && got.n ? [got] : [];
  if (t.q.includes(' ') && !found.length) for (const w of t.q.split(' ').reverse()) { const [o] = terms({ t: '', kw: [w] }, 1), x = o && o.key !== t.key && o.key.length > 2 && !MANNER.test(o.key) && (parts.has(ix.partOf(o.key)) || parts.size < PARTS + 6) && parts.add(ix.partOf(o.key)) && await ix.word(o.key); if (x && !x.loose && x.n) found.push(x); }
  if (!found.length || found[0].told.length + found[0].head.length < 3) for (let n = t.key.length - 1; n > 2 && n * 2 >= t.key.length; n--) { const x = await ix.word(t.key.slice(0, n)); if (x && !x.loose && x.n && !MANNER.test(x.key)) { found.push(x); break; } }
  if (!found.length && got) found.push(got);
  return found.map((x, i) => ({ ...t, ...x, less: i ? 0.8 : 1, part: x.key !== t.key && !empty(t.key.replace(x.key, '')), loose: x.loose || merely(ix, x) }));
}
const COURT = /헌법재판(?!소)|헌법소원|재판소원|위헌법률심판|권한쟁의|헌법불합치|한정위헌|한정합헌|위헌결정|기본권\s?침해|직접성|재판의\s?전제성/;   // (on the court's own procedure)
// the laws a bookmark is about: those it names, and those two of its subjects, or its very subject, lead to
const field = (ix, s, but = '') => { s.fields ||= new Map(); if (!s.fields.has(but)) s.fields.set(but, fieldOf(ix, s, but)); return s.fields.get(but); };   // (but: a word that is not asked)
function fieldOf(ix, s, but) {
  const by = new Map(), con = String(ix.law.get('헌법')); if (COURT.test(s.title)) return new Set([String(ix.law.get('헌법재판소법'))]);
  const add = (key, n) => { const l = key.split('.')[0]; if (l !== con) by.set(l, (by.get(l) || 0) + n); };
  for (const l of s.laws || []) by.set(l, 2);
  for (const a of s.arts) add(a.key, 2);
  for (const t of s.said) if (t.key !== but) for (const l of new Set(t.arts.map((a) => a.key.split('.')[0]))) add(l, t.sole ? 1.5 : 1);
  const most = Math.max(0, ...by.values()); return new Set([...by].filter(([, n]) => n > 1 && n >= most * 0.6).map(([l]) => l));
}
// the subjects asked for: each bookmark's best before any's second, no more than PARTS parts of the index in all
async function subjects(ix, used) {
  const parts = new Set(), found = new Map(), asks = [];
  for (let k = 0; k < SUBJECTS; k++) for (const s of used) { const t = s.terms[k]; if (!t) continue; const p = ix.partOf(t.key), id = t.key; if (parts.has(p) || parts.size < PARTS) { parts.add(p); if (!found.has(id)) { found.set(id, []); asks.push(lookUp(ix, t, parts).then((x) => found.set(id, x))); } } }
  await Promise.all(asks);
  for (const s of used) s.said = s.terms.flatMap((t) => (found.get(t.key) || []).map((x) => ({ ...x, q: x.key === t.key ? t.q : written({ q: x.key }, s.x), c: t.c * x.less, sole: t.sole, main: t.main, kw: t.kw }))).map((t) => ({ ...t, v: worth(ix, t, t), w: t.loose ? 0 : Math.max(worth(ix, t, t), Math.min(1.7, t.c) * 4.3 * (t.key.length < 3 ? 0.6 : 1) * (t.n > 120 ? 0.75 : 1)) })).filter((t) => t.v || t.w).sort((a, b) => b.key.length - a.key.length || b.v - a.v).filter((t, i, l) => l.findIndex((o) => o.key === t.key) === i).map((t) => ({ ...t, home: homeOf(ix, t), cut: cutShort(t.key, t.q) }));
  for (const s of used) { const kws = s.terms.filter((t) => t.kw).map((t) => t.key), own = [...new Set(s.said.filter((t) => t.sole && !t.loose).map((t) => t.key))]; s.soles = Math.max(1, own.filter((k) => !own.some((o) => o !== k && o.includes(k))).length); for (const t of s.said) Object.assign(t, { of: s.soles }), t.mine = t.kw || !kws.length || kws.some((k) => t.key.includes(k));
    const plain = s.said.filter((t) => !t.loose), title = plain.filter((t) => t.main); s.hasSole = plain.some((t) => t.sole); s.untitled = !title.length && !s.arts.length;
    for (const l of s.laws || []) if (title.some((t) => t.key.length > 3 && flat(ix.laws[l].name).includes(t.key))) s.titled.add(l);   // (학교폭력: the law on it)
  }
}
/* How surely a decision is on what a paper is on: signs that do not hang together, added up. One word shared is one sign at most and SIGNS are wanted: the
   paper's very subject (a keyword that is in its title too) said by the decision itself, two of its words, or one with an article, a law or a like paper beside it.
   Less of a sign is a word of the title that the paper has not for a keyword (it may be there in any sense: '… 의 헌법적 수용'), one that many decisions say, one of
   two letters, a part of a longer one, and one the decision has only in its text or only papers on it have. A case or a law the paper names is enough */
const SIGNS = 1.3, FAR_SIGNS = 2, SURE = 0.9;   // (SURE: of an article)
const spread = (ix, t) => (t.spread ??= Math.max(special(ix, t) ? 0.9 : 0, Math.min(1, Math.max(0.15, (idf(t.n || 1, ix.n) - 2.5) / 3))));   // (20 decisions 1, 100 0.6, 300 0.3)
// (filed under the paper's very subject, which few are)
const filed = ({ t, told, by }) => told && !by && !!t.sole && t.n <= 20;
function wordSign(ix, s, { t, told, by, v }) {
  if (t.loose) return 0;
  const whole = v >= t.v * 0.99 || told, held = told ? Math.sqrt(spread(ix, t)) * (by ? 0.9 : 1) : spread(ix, t) * (whole ? 1 : 0.4);
  // (a keyword is worth more when the title says nothing, less when it is beside the title's subject and the decision only mentions it)
  const its = !t.mine ? (t.main ? 0.75 : 0.4) : s.untitled ? 1.15 : t.sole ? 1 + 0.5 / s.soles : told || t.main || !s.hasSole ? 1 : 0.85;
  const sign = (t.cut && !told ? 0.5 : 1) * held * its * (t.key.length < 3 ? 0.6 : 1) * (t.part ? 0.75 : 1);
  return filed({ t, told, by }) ? Math.max(sign, SIGNS) : sign;
}
function signsOf(ix, s, e, r, laws) {
  if (e.named || e.changed || e.follows) return 3;
  const words = e.words.filter((w) => !w.loose), has = new Set(words.map((w) => w.key)), its = s.laws || new Set(), con = String(ix.law.get('헌법')), on = r.arts.map((a) => a.key.split('.')[0]);
  // (of the words a great many decisions say, '후보자', '민주적', '정당', the best counts whole and the others half)
  let own = 0, broad = 0, wide = 0; for (const w of words) { const v = wordSign(ix, s, w); if (w.t.n > 120) { wide += v; broad = Math.max(broad, v); } else own += v; }
  let n = own + (wide + broad) / 2 + (e.beside ? 1.05 : 0) + (e.law === undefined ? 0 : s.titled.has(e.law) ? SIGNS : 0.7) + (e.together || 0);
  for (const a of e.arts) { const of = r.arts.find((x) => x.key === a.key), w = rare(ix, a.key); n += a.key.startsWith(con + '.') ? (of.own && w > 5 && a.fits ? 0.9 : 0.4) : w > COMMON ? 1.4 : 0.5; }
  if (e.law === undefined && on.some((l) => its.has(l))) n += 0.6;
  else { const [l] = words.length === 1 ? [field(ix, s, words[0].key)] : [laws]; if (on.some((x) => l.has(x) && led(ix, s, x))) n += 0.5; }
  // (an article that papers with its words name, or whose heading has the word: of another of its words, or of this one)
  if (words.some((w) => w.t.home && special(ix, w.t) && (on.includes(w.t.home) || (few(w.t) && !w.t.part && w.v >= w.t.v * 0.99)))) n += 0.3;
  let more = 0; for (const t of s.said) for (const a of t.arts) if (more < 0.5 && r.arts.some((x) => bareKey(x.key) === a.key) && rare(ix, a.key) > 2 && !e.arts.some((x) => x.key === a.key)) more = Math.max(more, has.has(t.key) && !a.head ? 0.3 : t.mine || a.head ? 0.5 : 0.3);
  return n + more;
}
// every decision alike to a bookmark: [{ d, v, s, why }], best first
export async function alike(ix, seeds, year, near = []) {
  const used = (await profiles(ix, seeds)).slice(0, SEEDS), got = new Map(), skip = new Set();
  // (all of the index's parts at once; one not reached: no list, for a poor one would be kept as if it were whole)
  const from = (s) => (s.d !== undefined ? [s.d] : s.cases.map((no) => ix.at.get(no)).filter((d) => d !== undefined).slice(0, 3)).map((d) => ix.rows[d].no);
  const [follow] = await Promise.all([Promise.all(used.map((s) => Promise.all(from(s).map(async (no) => [no, await ix.after(no)])))), subjects(ix, used)]);
  const beside = nearest(ix, used, near);
  for (const [k, s] of used.entries()) {
    const near = new Map(), of = (d) => { if (!near.has(d)) near.set(d, { v: 0, words: [], arts: [], sure: 0 }); return near.get(d); };
    if (s.d !== undefined) skip.add(s.d);
    const cases = s.cases.map((no) => ix.at.get(no)).filter((d) => d !== undefined);
    for (const d of cases) { const e = of(d); e.v += 14; e.sure = 9; e.named = ix.rows[d].no; }
    for (const x of beside.get(s) || []) for (const no of docketsOf(`${x.t} ${x.ab || ''}`)) { const d = ix.at.get(no); if (d !== undefined && !cases.includes(d)) { const e = of(d); e.v += 7; e.sure += 3; e.beside = no; } }
    for (const [no, ds] of follow[k]) for (const d of ds) { const e = of(d); e.v += s.d !== undefined ? 7 : 5; e.sure += s.d !== undefined ? 4 : 2; e.follows ||= no; }
    if (s.d !== undefined && over(ix.rows[s.d])) for (const no of docketsOf(ix.rows[s.d].now)) { const d = ix.at.get(no); if (d !== undefined) { const e = of(d); e.v += 14; e.sure = 9; e.changed = ix.rows[s.d].no; } }
    for (const a of s.arts) { const w = rare(ix, a.key) * a.v; for (const d of ix.on.get(a.key) || []) {
      const on = ix.rows[d].arts.find((x) => x.key === a.key), same = !a.paras.length || !on.paras.length ? 0.9 : a.paras.some((p) => on.paras.includes(p)) ? 1.1 : 0.55, v = w * same * (on.own ? 1.15 : ix.rows[d].hj ? 0.8 : 0.95), e = of(d);
      e.v += e.arts.length ? v / 2 : v; e.arts.push({ key: a.key, v, para: a.paras.find((p) => on.paras.includes(p)) || 0, fits: same > 0.9 || !a.paras.length }); if (w > 5) e.sure += 3; else if (w > COMMON) e.sure += 1.5;
    } }
    // (a law it names that few decisions are on: those are what there is on it)
    for (const l of s.laws || []) { const ds = ix.of(l); if (ds.length && ds.length < 40) for (const d of ds) { const e = of(d), v = Math.min(6.5, idf(ds.length, ix.n)) * 0.95; e.v += v; e.sure += 3; e.law = l; } }
    // (told: papers with the subject discuss it, or the court's digest files it under it; loose: a word that no paper has for a keyword is no reason)
    for (const t of s.said) { const give = (d, lvl, v) => { const e = of(d); if (e.words.some((o) => o.key.includes(t.key))) return; e.v += lvl * v; e.words.push({ key: t.key, q: t.q, v: lvl * v, loose: t.loose, sole: t.sole, main: t.main, title: !t.kw, told: lvl > 1, n: t.n, t, by: lvl === 1.25 && t.papersOnly.has(d) ? 'told' : lvl === 1.25 && t.source.has(d) ? 'source' : '' }); if (lvl === 1.25) { if (t.n < 120) e.told = true; e.sure += t.sole || t.kw ? 3 : 2; } else if (lvl === 1) e.sure += t.loose ? 0 : t.sole || long(t) ? 3 : 1.5; if (lvl >= 1) e.long ||= long(t); }; t.told.forEach((d) => give(d, 1.25, t.papersOnly.has(d) && ix.rows[d].hj ? t.w * 0.5 : t.w)); t.head.forEach((d) => give(d, 1, t.v)); t.body.forEach((d) => give(d, 0.45, t.v)); }
    // (the articles of its subjects, and the laws it speaks of: a second reason, never the first. One that names a law is not about another's '보충성')
    const soft = new Map(), law = field(ix, s), its = s.laws || new Set(); for (const t of s.said) { for (const a of t.arts) soft.set(a.key, Math.max(soft.get(a.key) || 0, rare(ix, a.key) * (a.papers ? Math.min(1, a.papers / 6) : 1) * 0.4)); }
    for (const [d, e] of near) {
      // (two of its words that stand together in the title, '대통령 탄핵', and in the decision: a subject of its own)
      if (s.own && e.words.length > 1) { const by = (l) => e.words.some((a) => e.words.some((b) => a !== b && !b.key.startsWith(a.key) && l.some((j) => s.head.includes(a.key + j + b.key)))); e.together = by(['', '의']) ? 0.8 : by(['과', '와', '및']) ? 0.5 : 0; if (e.together) { e.v *= 1.4; e.sure += 1; } }
      let more = 0; for (const a of ix.rows[d].arts) { more = Math.max(more, soft.get(bareKey(a.key)) || 0, law.has(a.key.split('.')[0]) ? (a.own || !ix.rows[d].hj ? 1.4 : 0.7) : 0); }
      const on = ix.rows[d].arts.map((a) => a.key.split('.')[0]), off = !e.named && !e.arts.length && (its.size ? !on.some((l) => its.has(l)) : law.size && !ix.rows[d].hj && on.length > 0 && !on.some((l) => law.has(l))); if (off) e.v *= 0.7;
      e.v += more; const main = e.words.some((w) => w.sole), reasons = (e.law !== undefined ? 2 : 0) + (e.named || e.changed || e.beside ? 2 : e.told && main && !off ? 2 : 0) + e.arts.filter((a) => a.v > COMMON).length * 2 + e.words.filter((w) => !w.loose).length + (more > 0.9 ? 1 : 0); e.lone = reasons < 2; if (e.lone && !e.follows && !e.arts.length && !e.words.some((w) => (w.main || w.title) && !w.loose)) continue;   // (one word, and not of its title)
      if (e.sure < (e.told ? 2 : 3) || e.v < (e.told && e.words.some((w) => w.told && w.key.length > 3) ? TOLD : e.long ? LONG : NEAR) || !(e.named || e.changed || e.beside || e.follows || e.law || e.arts.length || e.words.some((w) => !w.loose)) || (!e.arts.length && !e.told && e.words.length === 1 && e.words[0].key.length < 4 && e.v < SHORT)) continue;
      if (s.own && e.arts.length && !e.named && !e.beside && !e.words.length) e.v *= 0.85;   // (on the article the paper names, but on none of its words)
      if (s.own) { e.signs = signsOf(ix, s, e, ix.rows[d], law); if (e.signs < (s.far ? FAR_SIGNS : SIGNS)) continue; e.lone &&= e.signs < SIGNS + 0.2; }
      const plain = e.words.filter((w) => !w.loose), hard = e.named || e.changed || e.beside || e.follows || e.law !== undefined || e.arts.length;
      if (!hard && !e.together && plain.length === 1 && !enough(ix, plain[0].t, plain[0].by === 'told')) { const by = field(ix, s, plain[0].key); if (!on.some((l) => by.has(l) && led(ix, s, l))) continue; }
      if (s.far && !e.named && !(e.signs > 3) && !e.words.some((w) => !w.loose && w.sole && !w.title) && e.words.filter((w) => !w.loose && !w.title).length < 2) continue;
      const own = e.v * (e.lone ? 0.7 : 1) * (e.signs ? Math.min(1.3, 0.8 + (e.signs - SIGNS) * 0.25) : 1), v = own * 0.97 ** k, was = got.get(d);   // (the one it is most like, whichever was bookmarked last)
      if (!was || own > was.own) got.set(d, { d, v: Math.max(v, was?.v || 0), own, rest: was ? Math.min(v, was.v) + was.rest : 0, home: was?.home, homeV: was?.homeV, s, signs: e.signs, lone: e.lone, filed: e.words.some(filed), subject: e.words.some((w) => !w.loose && w.key.length > 2 && w.n < 12 && !COURT.test(w.q)), ...pick(ix, e) }); else was.rest += v; if (!s.far && !s.past) { const o = got.get(d); if (!o.home || own > o.homeV) { o.home = s; o.homeV = own; } }
    }
  }
  const list = [...got.values()].filter((e) => !skip.has(e.d));
  for (const e of list) e.v = (e.v + 0.25 * e.rest) * leading(ix.rows[e.d], year);
  return { used, beside, list: byWorth(ix, changed(ix, list, skip)) };
}
const byWorth = (ix, l) => l.sort((a, b) => b.v - a.v || (ix.rows[a.d].day < ix.rows[b.d].day ? 1 : -1) || a.d - b.d);
// one that no longer holds gives its place to the one that changed it, unless the bookmark names it: then both stand
function changed(ix, list, skip) {
  const at = new Map(list.map((e) => [e.d, e]));
  for (const e of [...list].sort((a, b) => ix.rows[a.d].day < ix.rows[b.d].day ? -1 : 1)) {
    const r = ix.rows[e.d]; if (!r.now) continue;
    const to = docketsOf(r.now).map((no) => ix.at.get(no)).find((d) => d !== undefined); if (to === undefined || skip.has(to)) continue;
    const v = e.v * (over(r) ? 1.5 : 1.05), was = at.get(to);
    if (was) was.v = Math.max(was.v, v); else { const o = { ...e, d: to, v, why: 'changed', what: r.no }; at.set(to, o); }
    if (over(r) && e.why !== 'case') at.delete(e.d);
  }
  return [...at.values()];
}
// what of it is said: the case itself, else the article or the subject that weighs more (how: a subject the decision itself does not
// say is said to be the papers', or that of the decisions that go back to it)
function pick(ix, e) {
  const art = e.arts.sort((a, b) => b.v - a.v)[0], word = e.words.filter((w) => !w.loose).sort((a, b) => !!a.by - !!b.by || b.told - a.told || a.n - b.n)[0], words = e.words.map((w) => w.key);
  if (e.changed) return { why: 'changed', what: e.changed, words, art };
  if (e.named) return { why: 'case', what: e.named, words, art };
  if (e.law && !art && !(word && word.told)) return { why: 'law', what: ix.laws[e.law].name, words, art };
  if (e.beside && !art && !word) return { why: 'beside', what: e.beside, words, art };
  if (e.follows && (!art || art.v < 5) && (!word || word.v < 5)) return { why: 'after', what: e.follows, words, art };
  return art && (!word || art.v >= word.v || art.v > COMMON + 1) ? { why: 'article', what: art.key, words, art } : { why: 'word', how: word.by, what: word.q, words, art };
}
// the papers 추천 논문 found, each with the bookmark it is most like
// (one or two common words shared make no paper alike)
const shares = (ix, s, own) => { const on = s.terms.filter((t) => t.re.test(own)), its = (t) => s.said.find((x) => x.key === t.key); return on.length > 2 || on.some((t) => !its(t) || enough(ix, its(t), false)); };
function nearest(ix, used, near) {
  const out = new Map();
  for (const x of near.slice(0, 20)) { const own = flat(hangulize(`${x.t} ${(x.kw || []).join(' ')}`)), alikeTo = (s) => s.terms.reduce((v, t) => v + (t.re.test(own) ? t.c : 0), 0), s = used.filter((u) => u.own && !u.past).sort((a, b) => alikeTo(b) - alikeTo(a) || a.i - b.i)[0]; if (s && shares(ix, s, own)) push(out, s, x); }
  return out;
}
const josa = (w) => { const l = w.replace(/[^0-9A-Za-z가-힣]/g, '').slice(-1), c = l.charCodeAt(0) - 0xac00; return /[013678]/.test(l) || (c >= 0 && c < 11172 && c % 28) ? '과' : '와'; };   // (a number as it is read: 137과)
// why, in few words: what they share first, then the seed (t) it goes with — a row shows as much of it as it has room for
const LINE = { case: (t) => `논문에 나온 사건 · ${t}`, article: (t, w) => `${w} · ${t}`, word: (t, w) => `${w} · ${t}`, told: (t, w) => `${w} 논문에 나온 사건 · ${t}`, source: (t, w) => `${w} 판례들이 따른 사건 · ${t}`, after: (t, w) => `${w}의 뒤 결정 · ${t}`, changed: (t, w) => `${w}의 판단을 바꾼 결정`, law: (t, w) => `${w} · ${t}`, beside: (t) => `비슷한 논문에 나온 사건 · ${t}`,
  names: (t) => `논문에 나온 조문 · ${t}`, near: (t) => `비슷한 논문에 나온 조문 · ${t}`, head: (t, w) => `${w} · ${t}`, said: (t, w) => `${w} 논문들이 든 조문 · ${t}`, decided: (t, w) => `가까운 판례 ${w}건의 조문 · ${t}`,
  its: (t, w) => `${t}의 ${w}`, beneath: (t, w) => `${t}의 판례 ${w}건에 함께 나온 조문` };
// a law by the short name lawyers have for it, when its own is long: a reason has one line
const brief = (name) => { const s = shorten(name); return s !== name || name.length < 13 ? s : lawAliases(name).find((n) => n !== lawId(name)) || name; };
const seedName = (s) => s.no || (s.article ? s.brief : `‘${cut(s.title)}’`);

/* ---------- 판례 ---------- */
/* seeds: the bookmarks, the newest first: [{ x }] a paper as the bookmark keeps it, { no } a decision, { law, art, sub } an article. near: the papers 추천 논문 has already found
   for the same seeds (none: done without). skip(row): one not to be shown (bookmarked, read: by its no).
   → [{ no, court, date (yyyymmdd), res, enbanc, name, nick, now, of (its place among the seeds), why, what, line }], `want` at most, best first and varied */
export async function decisions(ix, seeds, { near = [], skip = () => false, year = new Date().getFullYear(), want = 10, late = [] } = {}) {
  ix = withLate(ix, late);
  if (!seeds.length || !ix.n) return [];
  const { used, list } = await alike(ix, seeds, year, near), given = new Set(seeds.map((s) => s.no).filter(Boolean));
  const shown = (e) => { const r = ix.rows[e.d]; return !given.has(r.no) && (!r.dull || e.why === 'case') && !skip(r); }, all = list.filter(shown);
  bare(ix, used, all, shown, year);
  const far = all.filter((e) => e.why !== 'case' && e.why !== 'changed'), best = far.length ? far[0].v : 0, own = new Map(); for (const e of far) if (!own.has(e.s)) own.set(e.s, e.v);   // (far behind the best of all, or of its own bookmark: not alike enough to be said; a case named is no measure for the others)
  const abroad = new Map(), home = (e) => { if (!e.s.far || e.why === 'case') return true; const n = abroad.get(e.s) || 0; abroad.set(e.s, n + 1); return n < 3; };   // (a paper on another country's law: three at most)
  const out = varied(ix, all.filter((e) => e.why === 'case' || (e.v > Math.min(best * 0.28, 12) && e.v > Math.min((own.get(e.s) || 0) * 0.4, e.signs > 1.7 ? 12 : 15))).filter(home).slice(0, 160), want, seeds.length > 1);
  await ix.name(out.map((e) => e.d));
  return out.map((e) => decided(ix, e));
}
// an article marked, or a decision, that nothing is alike to — what is on it is too common to say anything of a paper, but this very article was
// marked: the leading decisions on it (of a decision, on the rarest of its articles). They stand as well as another's fairly alike ones, the last marked before
function bare(ix, used, all, shown, year) {
  const got = new Set(all.map((e) => e.d)), con = `${ix.law.get('헌법재판소법')}.`, on = (key) => ix.on.get(key) || [];
  const rarest = (d) => ix.rows[d].arts.filter((a) => !a.key.startsWith(con) && on(a.key).length > 1).sort((a, b) => on(a.key).length - on(b.key).length)[0]?.key;
  const worthOf = (d, key) => leading(ix.rows[d], year) * (ix.rows[d].arts.find((a) => a.key === key).own ? 1.3 : 1) / (1 + 0.05 * ix.rows[d].arts.length);
  for (const [k, s] of used.entries()) {
    const has = all.filter((e) => e.s === s).length, key = s.article || (s.d !== undefined && !has ? rarest(s.d) : ''); if (!key || has > 1) continue;
    const ds = on(key).filter((d) => d !== s.d && !got.has(d) && !over(ix.rows[d]) && shown({ d })).sort((a, b) => worthOf(b, key) - worthOf(a, key) || b - a).slice(0, (s.article ? 3 : 2) - has);
    for (const [i, d] of ds.entries()) { got.add(d); all.push({ d, v: BARE + Math.max(0, 6 - 2 * k) - i / 10, s, why: 'article', what: key, words: [], art: { key, v: 0, para: 0 } }); }
  }
  byWorth(ix, all);
}
const BARE = 12.4;   // (above what a list leaves out as far behind)
const ofNo = (why, no, what) => (why === 'article' ? `${no}${josa(no)} 같은 조문` : why === 'after' && what === no ? `${no}의 뒤 결정` : LINE[why](no, what));
function decided(ix, e) {
  const r = ix.rows[e.d], what = e.why === 'article' ? labelOf(ix, e.what, e.art.para) : e.what, why = e.how || e.why;
  return { no: r.no, court: r.hj ? '헌법재판소' : '대법원', date: r.day, res: r.res, enbanc: r.enbanc, name: r.name, nick: r.nick, now: r.now, of: e.s.i, why: e.why, what, line: e.s.no ? ofNo(why, e.s.no, what) : e.s.article && e.why === 'article' ? `${e.s.brief}의 판례` : LINE[why](seedName(e.s), e.why === 'article' ? labelOf(ix, e.what, e.art.para, brief) : what) };
}
// each bookmark has one before any has its second, while what it has is well founded; then in each five no more than two on one article, for one bookmark or
// on one subject, while there are others. Rulings on the very same provision, and those of one day on one point, are one matter: the best of them stands.
function varied(ix, left, want, several) {
  const out = [], spare = [], main = (e) => new Set([...(e.why === 'article' ? [e.what] : []), ...ix.rows[e.d].arts.filter((a) => a.own).map((a) => a.key), ...(ix.rows[e.d].hj || !e.art ? [] : [e.art.key])]);
  const matter = (e) => { const r = ix.rows[e.d], own = r.arts.find((a) => a.own); return r.hj && own ? `${bareKey(own.key)}/${own.paras[0] || r.day}` : r.hj ? r.no : `${r.day} ${e.why === 'article' ? e.what : e.words[0] || r.no}`; };
  const known = (a, b) => ix.rows[a.d].lead > ix.rows[b.d].lead + 1;   // (a leading case keeps its place before a later, lesser one: 재판소원허용 사건)
  const heads = new Map(); for (const e of left) { const k = matter(e), o = heads.get(k); if (!o || (o.why !== 'case' && e.v > o.v * 0.85 && ix.rows[e.d].day > ix.rows[o.d].day && !known(o, e)) || (e.v > o.v * 0.85 && known(e, o))) heads.set(k, e); }
  left = left.filter((e) => e.why === 'case' || heads.get(matter(e)) === e || (spare.push(e), false));
  for (const e of [...left, ...spare]) e.main = main(e);
  const seated = new Set(), five = () => out.slice(out.length - out.length % 5), twice = (f, n = 1) => five().filter(f).length > n;
  const art = (e) => [...e.main].some((k) => twice((o) => o.main.has(k), !several && e.s.article ? 2 : 1)), seed = (e) => several && twice((o) => o.s === e.s), word = (e) => e.why === 'word' && twice((o) => o.words.includes(e.words[0])), lone = (e) => e.lone && out.length < 5;
  const top = left.length ? Math.max(0, ...left.filter((e) => e.why !== 'case').map((e) => e.v)) : 0;
  while (out.length < want && (left.length || spare.length)) {
    if (!left.length) { if (out.length >= 5) break; left.push(...spare.splice(0)); }
    let i = several && out.length ? left.findIndex((e) => !seated.has(e.s) && !e.lone && !art(e) && e.v > Math.min(top * 0.3, 12)) : -1;
    for (const no of [(e) => art(e) || seed(e) || word(e) || lone(e), (e) => art(e) || seed(e) || lone(e), (e) => art(e) || seed(e), art]) if (i < 0) i = left.findIndex((e) => !no(e));
    if (i < 0) { if (out.length < 5) { if (!spare.length) break; left = spare.splice(0); continue; } i = 0; }
    const e = left.splice(i, 1)[0]; seated.add(e.s); out.push(e);
  }
  return out;
}

/* ---------- 법령 ---------- */
/* near, skip(row): as above. → [{ law, art, sub, para, label, head (its heading, when on record), n (decisions on it, of its 항 when that is said), of, why, line }], `want` at most */
// (the 항 that nearly every decision on an article of 헌법 names: 제35조 → 제1항)
function usual(ix, key) { const n = new Map(); let all = 0; for (const d of ix.on.get(key) || []) { const ps = new Set(ix.rows[d].arts.filter((a) => a.key === key).flatMap((a) => a.paras)); if (ps.size) all++; for (const p of ps) n.set(p, (n.get(p) || 0) + 1); } const [p, c] = [...n].sort((a, b) => b[1] - a[1])[0] || [0, 0]; return c > 3 && c >= all * 0.7 ? p : 0; }
// what is on record of a decision itself, or of those near it; the procedure of 헌법재판 (헌재법 제23조, 제40조, 제45조 …) is in every one of
// them, and says something only to a bookmark that is on it
const OWN = new Set(['decided', 'its']), onCourt = (s) => COURT.test(s.title) || /헌법재판소법|탄핵|권한쟁의/.test(s.name || s.article && s.title || '');
// the articles that stand beside this one in the decisions on it, more often than by chance: [{ key, n (decisions), v (0–1) }], four at most
function beneath(ix, key) {
  const n = new Map(), on = ix.on.get(key) || [], least = on.length > 25 ? 3 : 2; for (const d of on) for (const a of ix.rows[d].arts) if (a.key !== key) n.set(a.key, (n.get(a.key) || 0) + 1);
  const more = ([k, c]) => Math.log(c * ix.n / (on.length * ix.on.get(k).length));
  return [...n].filter((x) => x[1] >= least && more(x) > 1).map((x) => ({ key: x[0], n: x[1], w: x[1] * more(x) })).sort((a, b) => b.w - a.w || (a.key < b.key ? -1 : 1)).slice(0, 4).map((x, i, l) => ({ ...x, v: Math.max(0.45, x.w / l[0].w) }));
}
const SERVES = /^(?:목적|정의|벌칙|과태료|양벌규정|적용\s?범위|시행일|권한의 위임.*)$/;   // (articles every law has: they say nothing of the subject)
export async function laws(ix, seeds, { near = [], skip = () => false, year = new Date().getFullYear(), want = 8 } = {}) {
  if (!seeds.length || !ix.n) return [];
  const { used, beside, list } = await alike(ix, seeds, year, near), got = new Map(), con = `${ix.law.get('헌법')}.`, hjLaw = `${ix.law.get('헌법재판소법')}.`, given = new Set(used.map((s) => s.article));
  const headOf = (key) => { const [l, art] = key.split('.'); return ix.laws[l].heads.get(art) || ''; };
  // (how surely an article is of a paper's subject, in signs as decisions are: the share of a word's papers that name it, its heading, a like paper or two that name it, the decisions given)
  const saying = (t, a) => { const first = a.key.startsWith(con) && t.arts.find((x) => x.papers && x.key.startsWith(con)) === a; return Math.min(1, Math.max(a.papers / t.papers / 0.12, a.papers / (first ? 6 : 8))) * (t.mine ? (t.sole ? 1 + 0.5 / t.of : 1) : !t.main ? 0.4 : first ? 0.9 : 0.75) * (t.key.length < 3 ? 0.7 : 1); };   // (of 헌법, the one they name first: 지방자치 and 제117조)
  // (an article of a text replaced since, one that is gone and one of a law no longer in force are not today's)
  const give = (key, s, v, why, more = {}) => {
    const [l, art] = key.split('.'), law = ix.laws[l]; if ((OWN.has(why) && key.startsWith(hjLaw) && !onCourt(s)) || key.endsWith('*') || law.gone || law.heads.get(art) === '-' || given.has(key) || s.past || (s.far && why !== 'names')) return;
    if (!got.has(key)) got.set(key, { key, v: 0, by: new Map(), n: new Map(), named: false, best: 0, paras: new Map(), signs: new Map() });
    const e = got.get(key); e.signs.set(s, (e.signs.get(s) || 0) + (!s.own || why === 'names' ? 9 : more.sign || 0)); const w = v * (0.25 + 0.75 * Math.min(1, rare(ix, key) / 5)) * (more.own ? 1 : SERVES.test(more.head || headOf(key)) || (/^[12]$/.test(art) && !headOf(key) && !key.startsWith(con)) ? 0.45 : 1);
    e.v += w * (e.by.has(s) ? 0.5 : 1); e.by.set(s, (e.by.get(s) || 0) + w); if (more.head) { e.head = more.head; e.heads = more; } else e.other = true; for (const p of more.paras || []) e.paras.set(p, (e.paras.get(p) || 0) + (why === 'names' ? 5 : 1));
    if (why === 'names' || why === 'near') e.named = true; if (why === 'said' && more.sole) e.told = true; if (why === 'names') e.own = true; if (why === 'said') { e.said = true; e.papers = Math.max(e.papers || 0, more.papers || 0); } if (more.fit) e.fit = true; if (more.filed) e.filed = true; if (OWN.has(why)) e.n.set(s, (e.n.get(s) || 0) + 1);
    if (w > e.best) { e.best = w; e.why = why; e.s = s; e.what = more.what || ''; }
  };
  for (const [k, s] of used.entries()) {
    const w = 0.97 ** k;
    for (const a of s.arts) give(a.key, s, (a.said ? 11 : 6) * a.v * w, a.said ? 'names' : 'its', { paras: a.paras, what: a.own && s.d < ix.v.hj ? '심판대상 조문' : '조문' });
    if (s.article) for (const x of beneath(ix, s.article)) give(x.key, s, 6 * w * x.v, 'beneath', { what: x.n });
    for (const t of s.said) if (!t.loose && (t.v > 3 || t.w > 4)) for (const a of t.arts) {
      if (a.papers) { const l = a.key.split('.')[0]; if (!enough(ix, t, true) && !(field(ix, s, t.key).has(l) && led(ix, s, l)) && (!led(ix, s, l) || a.papers < t.papers * (a.key.startsWith(con) && a.papers > 4 ? 0.02 : 0.035))) continue;   // (of a common word, what a good part of its papers name, and never one of the great codes)
        if (!(a.key.startsWith(con) && rare(ix, a.key) < 3.05) && (t.key.length > 2 || a.papers > 4)) give(a.key, s, (t.sole ? 6 : t.main ? 4.5 : 2.6) * w * Math.min(1.3, 0.5 + a.papers / 8) * (t.n > 120 ? 0.6 : 1), 'said', { sign: saying(t, a), papers: a.papers, what: t.q, sole: t.sole || t.main, paras: a.para ? [a.para] : [] }); continue; }
      const all = flat(a.head), both = s.said.some((o) => !o.loose && o.key.length > 2 && !o.key.includes(t.key) && !t.key.includes(o.key) && all.includes(o.key) && (o.key.length + t.key.length) * 5 >= all.length * 3), each = new Set(t.arts.filter((x) => x.head).map((x) => x.key.split('.')[0])).size > 2;   // (a heading that several laws have, '시정명령', says little of this one)
      give(a.key, s, (t.sole ? 8 : 5) * w * Math.sqrt(t.key.length / Math.max(t.key.length, all.length)), 'head', { sign: (t.mine ? 1 : 0.6) * (each ? 0.3 : 1) * (all === t.key ? 1.3 : t.sole ? 1 : 0.6), what: t.q, key: t.key, head: a.head, same: all === t.key || both, sure: both || t.key.length > 3 && (all === t.key || (t.sole && t.key.length * 2 >= all.length)) });
    }
    for (const x of beside.get(s) || []) { const had = new Set(); for (const a of scanArticles(`${x.t}. ${(x.kw || []).join(', ')}. ${x.ab || ''}`)) if (typeof a.art === 'number') { const key = todays(ix, a, String(x.y || '')); if (key) give(key, s, 4, 'near', { sign: had.has(key) ? 0 : 0.65, paras: a.para ? [a.para] : [] }); had.add(key); } }
  }
  // (the decisions nearest to each bookmark: what they reviewed, more than what they only touch; the procedure of 헌법재판 is in every one)
  const taken = new Map(), tops = new Map(); for (const e of list) if (!tops.has(e.s) && e.why !== 'case') tops.set(e.s, e.v);
  for (const x of list) { const e = x.s.far && x.home ? { ...x, s: x.home, v: x.homeV } : x, n = taken.get(e.s) || 0, top = Math.max(e.v, tops.get(e.s) || 0); if ((n > 7 && !e.filed) || e.lone || e.v < top * 0.4) continue; taken.set(e.s, n + 1); const r = ix.rows[e.d], own = r.arts.some((a) => a.own); for (const a of r.arts) give(a.key, e.s, (a.own ? 4.2 : own ? 1.2 : 2.4 / Math.sqrt(Math.max(1, r.arts.length / 2))) * Math.min(1, e.v / top + 0.2), 'decided', { sign: a.own && e.filed ? Math.max(SURE, (e.signs || 3) * 0.45) : (e.signs || 3) * (a.own ? 0.45 : 0.15), paras: a.paras, own: a.own, fit: a.own && e.subject, filed: a.own && e.filed }); }
  // (by its heading alone: one article for a subject, that of the law the bookmarks speak of, else the one with most decisions; and only when the heading says little else)
  const spoken = new Set([...got.values()].filter((e) => e.other).map((e) => e.key.split('.')[0])), alone = new Map();
  const of = (e) => (e.other ? 1e6 : spoken.has(e.key.split('.')[0]) ? 1e3 : 0) + (ix.on.get(e.key) || []).length;
  for (const e of got.values()) if (e.heads && (e.other || (e.heads.sure && (e.heads.same || spoken.has(e.key.split('.')[0]))))) { const o = alone.get(e.heads.key); if (!o || of(e) > of(o)) alone.set(e.heads.key, e); }
  // 헌법: only an article a bookmark, or a paper like it, names or that its subject is about, and only with its 항 when it has any
  const most = (e) => [...e.n.values()].reduce((a, b) => Math.max(a, b), 0);
  for (const e of got.values()) { const ps = [...e.paras].sort((a, b) => b[1] - a[1]); e.para = ps.length && (ps.length === 1 || ps[0][1] > ps[1][1]) ? ps[0][0] : e.key.startsWith(con) ? usual(ix, e.key) : 0; if (e.said && e.n.size && e.para) e.told = true; }
  for (const e of got.values()) if (!e.named && !(e.fit && !e.s.laws?.size) && e.why !== 'beneath' && (!OWN.has(e.why) || e.s.laws?.size || COURT.test(e.s.title))) { const f = field(ix, e.s); if (e.s.laws?.size ? !e.s.laws.has(e.key.split('.')[0]) : f.size && !f.has(e.key.split('.')[0]) && !e.key.startsWith(con)) e.v *= OWN.has(e.why) ? 0.2 : 0.35; }
  // (one whose heading is not on record and that no decision is on may be an old number, or one only proposed: it wants several papers, or the bookmark's own word)
  const real = (e) => e.own || e.head || headOf(e.key) || ix.on.has(e.key) || e.papers > (e.key.includes('의') ? 4 : 2);
  // (a heading that has a word of the paper's speaks for it, or the last part of one: '영농보상', '영업의 손실 등에 대한 보상'; one that has none against, as does another law than the one the paper names)
  // (the law that most decisions on a subject of its title are on, and 헌법재판소법 for one on that court: its headings need not say the paper's words)
  const homes = (s) => (s.homes ||= new Set([...s.said.filter((t) => t.main && !t.loose && t.home).map((t) => t.home), ...(COURT.test(s.title) ? [hjLaw.slice(0, -1)] : [])]));
  const headings = (h, s) => s.said.filter((t) => !t.loose && t.mine && h.includes(t.key)).length;
  const sure = (e) => [...e.signs].some(([s, n]) => {
    const h = flat(e.head || headOf(e.key)), at = s.own && homes(s).has(e.key.split('.')[0]), its = at ? (e.told || e.named ? 0.3 : 0) : !s.laws?.size ? (!e.fit && s.own && (e.n.get(s) || 0) < 2 && !e.key.startsWith(con) && field(ix, s).size && !field(ix, s).has(e.key.split('.')[0]) ? -1 : 0) : s.laws.has(e.key.split('.')[0]) ? 0.4 : -0.3;
    return n >= 9 || n + its + (!h ? 0 : headings(h, s) ? 0.4 : s.said.some((t) => !t.loose && t.mine && t.key.length > 3 && h.includes(t.key.slice(-2))) ? 0.3 : at ? 0 : s.laws?.size && its < 0 ? -9 : -0.3) >= SURE;
  });
  const all = [...got.values()].filter((e) => sure(e) && real(e) && (e.other || alone.get(e.heads.key) === e) && (!e.key.startsWith(con) || ((e.named || e.told) && (e.para || ix.one.has(e.key.slice(con.length)))))
    && (e.named || !OWN.has(e.why) || ((most(e) > 1 || e.v >= 4 || e.filed) && rare(ix, e.key) > 2)) && e.v > 2.2).sort((a, b) => b.v - a.v || (a.key < b.key ? -1 : 1));
  const plain = (e) => rare(ix, e.key) < COMMON && !(e.named && e.why === 'names') && !(e.told && e.key.startsWith(hjLaw) && onCourt(e.s)), rear = (e) => rows.length < 5 && !e.own && SERVES.test(e.head || headOf(e.key)), rows = [], five = () => rows.slice(rows.length - rows.length % 5), law = (e) => e.key.split('.')[0], seated = new Set();
  const left = all.filter((e) => e.v > all[0].v * 0.14);   // (rear: 벌칙 and the like never among the first five)
  while (left.length && rows.length < want) {
    const often = (e) => five().filter((o) => law(o) === law(e)).length > 2, seed = (e) => used.length > 1 && five().filter((o) => o.s === e.s).length > 1, first = (e) => rear(e) || (!rows.length && plain(e)) || (plain(e) && rows.filter(plain).length > 1);
    let i = rows.length ? left.findIndex((e) => !first(e) && !plain(e) && !seated.has(e.s) && e.v > all[0].v * 0.3) : -1;
    for (const no of [(e) => first(e) || often(e) || seed(e), (e) => first(e) || often(e), first]) if (i < 0) i = left.findIndex((e) => !no(e));
    if (i < 0) break;   // (only articles that are in everything: nothing is said)
    const e = left.splice(i, 1)[0], r = lawRow(ix, e); if (!skip(r)) { rows.push(Object.assign(e, { row: r })); seated.add(e.s); }
  }
  return rows.map((e) => e.row);
}
function lawRow(ix, e) {
  const [l, at] = e.key.split('.'), [art, sub = 0] = at.split('의').map(Number), on = ix.on.get(e.key) || [], n = e.para ? on.filter((d) => ix.rows[d].arts.some((a) => a.key === e.key && a.paras.includes(e.para))).length : on.length;
  return { law: ix.laws[l].name, art, sub, para: e.para, label: labelOf(ix, e.key, e.para), head: e.head || ix.laws[l].heads.get(at) || '', n, of: e.s.i, why: e.why, line: LINE[e.why](seedName(e.s), e.why === 'decided' ? Math.max(1, e.n.get(e.s) || 0) : e.what) };
}
