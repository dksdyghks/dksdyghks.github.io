// 추천 판례·법령의 색인 만들기: lead/, out of the indexes that are there already (hjq/, precq/, kciq/, lawhist/, lawidx.json) —
// nothing is asked of anyone. recommend-law.js reads it: the first three files whole, the others as they are needed.
//   lead/v.json     { before, one, also, v, n, hj, shards, names, words, of: { hj, pq, kci } }   (before: an old article, until a 전부개정, and today's; one: the articles of 헌법 that have no 항; also: a joined case's number → its line in base 36;
//                   was: a decision that is none of the leading ones → what changed it since;
//                   n: decisions; hj: how many of them, the first ones, are 헌법재판소's; names: decisions in one n/ file; words: subjects of the index; v: of all that is in the files, so an app never reads parts of two makings together)
//   lead/rows.tsv   the leading decisions by columns, a blank line between two columns (alike beside alike packs smaller), a decision a line in each: number | yymmdd (yyyymmdd before 1950) |
//                   result, or a judgment's kind (c 전원합의체) | weight: printed·주요 결정 (0-3), times cited, papers of KCI naming it, '.' between, '-' after it when no one wants it unasked (기소유예, 재판취소) |
//                   the articles it is on, ' ' between — <law in base 36>.<article>[의n][/항], * after one of a text before a 전부개정, ! before one it reviewed |
//                   what changed it since: '2018헌마456으로 변경', or '2018헌마456 위헌' (the same article struck down later)
//   lead/n/<k>.tsv  the names of 64 decisions: name \t the name it goes by
//   lead/w/<k>.tsv  a subject of the KCI papers, with those beginning with the same two letters in one of 256 parts: its key (recommend.js terms) \t how many papers have it, '-' after
//                   it when it is no keyword of any \t how many decisions have it \t those papers with it discuss, or the digest files under it \t those whose name or 요지's heading has it \t those whose 요지 has it in its text
//                   \t the articles whose heading has it, or (~) that papers with it name most, how many and the 항 they mean, '|' between
//                   \t those of the third column whose own name and 요지 do not say it (only papers do) \t and those that decisions on it go back to   (decisions: gaps in base 36, the leading ones when there are more)
//   lead/c/<k>.tsv  a decision's number (one of 32 parts) \t those of the lines that repeat its 요지 or cite it, forty at most
//   lead/laws.tsv   a law a line: name \t yyyymmdd of its last 전부개정 \t '-' when it is no longer in force, with what took its place \t its articles with their headings
//                   (no heading: only one decision is on it, or none on record; '-': the article is gone)
// node _src/site/shelf/_tools/make-lead.mjs [the repository, here when left out] [out: its 1502/lead]   (about a minute; made again after any of
// those it is made of: _src/kci-harvest/lead-index.sh, every night and every week. One much smaller than the one it would replace is not written)
import crypto from 'node:crypto'; import fs from 'node:fs'; import path from 'node:path';
const T = path.resolve(process.argv[2] || '.'), OUT = path.resolve(process.argv[3] || T + '/1502/lead');
const { loadPart } = await import(T + '/_src/lib-module-harness.mjs');
const D = T + '/1502/', J = (f) => JSON.parse(fs.readFileSync(f, 'utf8')), text = (f) => fs.readFileSync(f, 'utf8'), HJ = D + 'hjq/';
const [papers, naming, terms, paperonly] = await Promise.all(['papers', 'naming', 'terms', 'paperonly'].map((f) => import(`${T}/_src/site/shelf/${f}.js`)));
const m = await loadPart(T + '/_src/site/shelf', ['recommend.js', 'laws.js', 'kciq.js'], { papers, naming, terms, paperonly, aside: paperonly.aside, store: { get: async () => null, put: async () => {}, keys: async () => [] }, api: {}, navigator: { onLine: false },
  fetch: async (u) => { const f = D + 'lawidx.json'; if (!/lawidx/.test(u)) throw new Error('offline'); return { ok: true, json: async () => J(f) }; } }, { expose: ['OLD_LAWS', 'SUCC'] });
// ('인간다운 생활을 할 권리' in a title: a subject, as when it is a keyword)
const rightsIn = (t) => t.match(/(?:[가-힣]+(?:다운|한)\s)?[가-힣]+[을를]\s?(?:할|받을|누릴)\s?권리/g) || [];
const idx = await m.lawIndex(), say = (...a) => console.error(((performance.now()) / 1000).toFixed(1) + 's', ...a);
const tight = (s) => m.words(s).join(''), b36 = (n) => n.toString(36), gaps = (l) => { let p = 0; return l.map((x) => { const g = x - p; p = x; return b36(g); }).join(','); };

/* ---- the papers: their subjects, and the cases they name ---- */
const forms = new Map(), subject = new Map(), exact = new Map(), named = new Map(), titled = new Set(), discuss = new Map(), heard = new Map(), cites = new Map(), count = (map, k, n = 1) => map.set(k, (map.get(k) || 0) + n);
const docks = (t) => new Set([...t.normalize('NFKC').matchAll(DOCKET)].map((c) => (c[1].length === 4 && c[1] < '2000' ? c[1].slice(2) : c[1]) + c[2] + Number(c[3])));
const into = (map, k) => { if (!map.has(k)) map.set(k, new Map()); return map.get(k); }, han = naming.hangulize;
const JOIN = ['', '의', '과', '와', '및', '에', '적'];
const FOREIGN = /독일|프랑스|영국|미국|일본|중국|대만|베트남|스위스|EU|유럽|조선|고려/;
const DOCKET = /(?<!\d)((?:19|20)?\d{2})\s*(헌[가나다라마바사아]|두|다|도|므|스|후|추|수|재다|재두|재도)\s*(\d{1,7})(?!\d)/g;
for (const f of fs.readdirSync(D + 'kciq/m')) for (const line of text(D + 'kciq/m/' + f).split('\n')) {
  if (!line) continue;
  const r = line.split('\t'), yearly = /^주제어: /.test(r[13] || ''), kw = (yearly ? r[13].slice(5) : r[14] || '').split(/,\s*/).filter(Boolean).map(han), x = { t: han(r[12] || ''), kw, ab: yearly ? '' : r[13] || '' };
  const all = `${x.t} ${kw.join(' ')} ${x.ab}`, inTitle = docks(x.t), cs = docks(all), ts = m.terms({ ...x, kw: [...x.kw, ...rightsIn(x.t)] }, 8), main = ts.filter((t) => t.main || t.kw).slice(0, 6);
  for (const c of cs) count(named, c); for (const c of inTitle) titled.add(c);
  for (const k of new Set(kw.map((k) => m.terms({ t: '', kw: [k] }, 1)[0]?.key))) if (k) count(exact, k);
  for (const t of ts) { count(subject, t.key); if (!forms.has(t.key)) forms.set(t.key, t.q); }
  for (const c of cs) { count(heard, c, inTitle.has(c) ? 2 : 1); for (const t of main) count(into(discuss, t.key), c, inTitle.has(c) ? 2 : 1); }
  if (/제\s?\d+\s?조/.test(all) && !FOREIGN.test(x.t)) { const seen = new Set(), own = `${x.t}. ${kw.join(', ')}`; for (const [t, w] of [[own, 2], [x.ab, 1]]) if (/\d\s?조/.test(t)) for (const a of m.scanArticles(t)) if (typeof a.art === 'number' && !a.oldcon) { const k = `${(/^([^:]+): /.exec(a.old || '') || [0, a.law])[1]}|${a.art}${a.sub ? '의' + a.sub : ''}|${r[3]}|${a.para || ''}`; if (!seen.has(k)) { seen.add(k); for (const t of main) count(into(cites, t.key), k, w); } } }
}
say('papers read; subjects', subject.size, 'cases named', named.size);

/* ---- the laws: today's name, their last 전부개정, an old number's article today ---- */
const laws = new Map(), whole = {};   // name → { i, name, day, gone, now, arts: Map }
for (const f of fs.readdirSync(D + 'lawhist/whole')) for (const [k, v] of Object.entries(J(D + 'lawhist/whole/' + f).files)) { const [dir, file] = k.split('/'); if (!/^시행|령$/.test(file)) whole[dir] = v[0][0]; }
const hist = J(D + 'lawhist/index.json').laws, flat = (s) => String(s).replace(/[·ㆍ？?\s「」『』]/g, '');
const heading = new Map();   // law → 'art' → heading ('-': gone)
for (const [dir, [file]] of Object.entries(hist)) { const h = new Map(); for (const f of fs.readdirSync(D + `lawhist/${dir}/${file}`)) for (const [a, vs] of Object.entries(J(D + `lawhist/${dir}/${file}/${f}`).arts)) h.set(a.replace('-', '의'), vs[0].gone || /^\s*삭제/.test(vs[0].text) ? '-' : (vs[0].title || '').replace(/[ᆞ]/g, 'ㆍ').replace(/\s+/g, ' ').trim()); heading.set(dir, h); }
const inIdx = new Map(Object.entries(idx).map(([k, [n]]) => [flat(k), [n, k]]));
function lawAt(raw) {
  const name = flat(raw).replace(/^구(?=.{3})/, (c) => (inIdx.has(flat(raw)) ? c : '')), old = m.oldLaw(name), to = old && !old.gone && !old.whole ? old.now : name;
  const part = /^(.+?)(시행령|시행규칙)$/.exec(to), id = m.lawId(part ? part[1] : to), hit = inIdx.get(id === '헌법' ? '대한민국헌법' : id), full = (id === '헌법' ? '헌법' : hit ? hit[0] : id) + (part && hit ? ' ' + part[2] : part ? part[2] : '');
  if (!laws.has(full)) laws.set(full, { i: laws.size, name: full, day: hit && !part ? (whole[hit[1]] || '').replace(/-/g, '') : '', gone: !hit, now: (old && old.now) || '', dir: hit && !part ? hit[1] : '', arts: new Map(), n: 0 });
  return laws.get(full);
}
// an article as it stands today: { law, art ('30의2'), old } — old: its number is of a text a 전부개정 has replaced since, and what it became is not on record
const became = {};
for (const [k, cs] of Object.entries(m.SUCC)) (became[k] = cs);
function artAt(raw, art, day, was = false) {   // (was: the text says 구 …법. Of a law whose days are not on record that is enough; of the others it is, some years after a new text too)
  const o = m.oldLaw(flat(raw)), cs = became[`${flat(raw)}|${art}`] || [];
  const c = cs.find((x) => !x.upto || day < x.upto.replace(/-/g, ''));
  if (c) return { law: lawAt(c.law), art: String(c.art) + (c.sub ? '의' + c.sub : ''), old: false };
  const law = lawAt(raw);
  return { law, art, old: !!(o && o.whole) || (!!law.day && day < String(Number(law.day) + (was ? 60000 : 10000))) || (was && !law.day) };   // (a year on, as laws.js wholeOf: the new text comes into force later than its day)
}

/* ---- the decisions ---- */
const rows = [];   // { no, day, res, w, arts: Map key → own, name, also, text: [headings, texts] }
const SINCE = `${new Date().getFullYear() - 7}`;   // (one paper alone on a judgment no other cites: only while it is new)
const after = new Map(), follow = (a, b) => { if (!after.has(a)) after.set(a, new Set()); after.get(a).add(b); };
const DROP = /기소유예|불기소|공소권|검사의/, DULL = /기소유예|불기소처분|재판취소|재심기각|소송비용/, joined = new Map(), changes = [], lesser = [];   // (lesser: 헌법재판소's that are not in rows)
// the articles a 사건명 names (its 목 left out: '제37조 제1항 제1호 다목' reads as no article); as they are compared with another's: 'law article', 항
const namedArts = (name) => m.scanArticles(name.replace(/(제\d+호(?:의\s?\d+)?)\s*[가-하]목/g, '$1')).filter((a) => typeof a.art === 'number').map((a) => {
  const law = (/^([^:]+): /.exec(a.old || '') || [0, a.law.replace(/^구\s+/, '')])[1];
  const [, item = '', at = ''] = /^(?:.*\s)?제(\d+호(?:의\s?\d+)?)(?:\s*([가-하])목)?/.exec(name.slice(a.i, a.i + a.len) + (/^\s*(?:본문|단서|전단|후단)?\s*제\d+호(?:의\s?\d+)?(?:\s*[가-하]목)?/.exec(name.slice(a.i + a.len)) || [''])[0]) || [];
  return { law, art: a.art + (a.sub ? '의' + a.sub : ''), para: a.para, item, at, was: /^구\s/.test(a.law) || new RegExp(`(?:^|\\s|,)구\\s*[｢「"‘']?\\s*${flat(law).slice(0, 2)}`).test(name) };
});
const ownArts = (name) => (/별표/.test(name) ? [] : namedArts(name)).map((a) => ({ k: `${flat(a.law)} ${a.art}|${a.para || 0}`, item: a.item, at: a.at }));
// (제1호 struck down says nothing of 제4호, nor 다목 of 바목, nor one 선거구 of a 별표 of another; a whole 항 is touched by any part of it)
const samePart = (a, b) => (!a.item || !b.item || a.item === b.item) && (!a.at || !b.at || a.at === b.at);
{
  const R = text(HJ + 'rows.tsv').split('\n').map((l) => l.split('\t')), H = text(HJ + 'holds.tsv').split('\n').map((l) => { const [d, op] = l.split('\t'); return { d: d.split(',').map((x) => parseInt(x, 36)), op }; });
  const at = new Map(), v = J(HJ + 'v.json'), P = []; for (let b = 0; b * v.block < v.holds; b++) P.push(...J(HJ + `t/${b}.json`));
  const said = new Map(), filed = new Map();
  H.forEach((h, i) => h.d.forEach((d, k) => { if (!h.op) { if (!said.has(d)) said.set(d, []); said.get(d).push([i, k]); } }));
  for (const [k, hs] of Object.entries(J(HJ + 'a.json'))) { const p = k.split('|'); for (const h of hs) { if (!filed.has(h)) filed.set(h, []); filed.get(h).push(p); } }
  R.forEach((r, i) => {
    const [no, day, res, print = '', , , cited = '', name = '', nick = '', , seq = '', also = ''] = r, others = also.split(',').filter(Boolean), ps = Math.max(...[no, ...others].map((n) => named.get(n) || 0));
    if (DROP.test(name) || !(said.has(i) || seq || ps || (print && res !== '각하' && day > '2010') || /위헌|불합치|한정|인용/.test(res))) { if (!/헌사/.test(no)) lesser.push({ no, day, res, name, own: ownArts(name), now: '' }); return; }
    const x = { no, day, res, w: `${(print ? 1 : 0) + (seq ? 2 : 0)}.${Math.min(99, Number(cited) || 0)}.${ps}`, arts: new Map(), name, nick, now: '', head: [han(name), nick], label: [], body: [], own: [], ps, seq: !!seq, print: !!print, cited: Number(cited) || 0 };
    for (const n of others) if (named.has(n)) joined.set(n, no);
    const put = (law, art, para, own, gu) => { const a = artAt(law, art, day, gu), n = (own ? '!' : '') + `${b36(a.law.i)}.${a.art}` + (a.old ? '*' : ''), key = `${a.law.i}.${a.art}`, was = x.arts.get(key); if (!was) { x.arts.set(key, { n, paras: new Set(para ? [para] : []) }); a.law.n++; a.law.arts.set(a.art, (a.law.arts.get(a.art) || 0) + 1); } else if (para) was.paras.add(para); };
    for (const { law, art, para, was } of namedArts(name)) put(law, art, para, true, was);
    x.own = ownArts(name);
    for (const [h, k] of said.get(i) || []) {
      const [title, topic, body] = P[h];
      const labels = topic.match(/【[^】]*】(?!\s*⇒)|\[[^\]]*\](?!\s*⇒)/g) || []; x.head.push(title, ...labels); x.label.push(...labels); x.body.push(body);
      if (k === 0) for (const [law, art, para] of filed.get(h) || []) if (art) put(law, art, para, false);
    }
    at.set(i, rows.length); rows.push(x);
  });
  changes.push(...changed(P, H, R));
  // (what repeats a passage of an earlier one follows it)
  for (const h of H) if (!h.op) { const [first, ...rest] = h.d.map((d) => at.get(d)); if (first !== undefined) for (const d of rest) if (d !== undefined && rows[d].day > rows[first].day) follow(first, d); }
}
const hj = rows.length; say('헌재', hj);
// what a passage of the court's says it changes ('… 결정은 이 결정과 저촉되는 범위에서 변경한다'), and a precedent that those outvoted, where a law was struck down, would have kept: [the old one's number, the new one's]
function changed(P, H, R) {
  const out = [];
  P.forEach((p, i) => {
    const text = p.join(' ').replace(/\s+/g, ' '), by = R[H[i].d[0]], say = H[i].op ? (/위헌|불합치|인용/.test(by[2]) ? /(?:선례|종전)[^.]{0,8}\(([^)]*)\)[^.]{0,30}(?:유지되어야|유지함이)/g : null) : /((?:종전|종래|선례|판시|견해를 달리)(?:(?!변경)[^]){0,900}?)(?:저촉|배치|견해를 달리|이 결정)(?:(?!변경)[^]){0,120}변경(?:한다|하기로|함|하였)/g;
    if (say) for (const x of text.matchAll(say)) for (const no of docks(x[H[i].op ? 1 : 0])) if (no !== by[0]) out.push([no, by[0]]);
  });
  return out;
}
{
  const v = J(D + 'precq/v.json'), sc = v.courts.indexOf('대법원'), now = J(D + 'precq/changed.json'), at = new Map(), roTo = (no) => no + (/[036]$/.test(no) ? '으로' : '로');
  let id = 0;
  for (let b = 0; b * v.block < v.n; b++) for (const l of text(D + `precq/m/${b}.tsv`).split('\n').slice(0, v.block)) {
    const [no, c, day = '', name = '', k, , eb, cited] = l.split('\t'), here = id++, n = Number(cited) || 0, bare = (/^(?:19|20)?\d{2}[가-힣]{1,3}\d+/.exec(no) || [no])[0], ps = Number(c) === sc ? named.get(bare) || 0 : 0;
    if (Number(c) !== sc || !day || !(titled.has(bare) || (/행정|선거|형사|세무/.test(v.cats[Number(k)]) ? eb === '1' || n >= v.lead || ps > 1 || (ps && (n > 2 || day > SINCE)) : (eb === '1' && (n > 2 || ps)) || n >= 3 * v.lead || ps > 1))) continue;
    const ch = now[bare], x = { no: bare, day, res: eb === '1' ? 'c' : '', w: `0.${Math.min(99, n)}.${ps}`, ps, cited: n, eb: eb === '1', arts: new Map(), name: name.replace(/\s+/g, ' '), nick: '', now: ch ? ch.map(([to, , how, part]) => `${roTo(to)} ${part ? '일부 ' : ''}${how}`).join(', ') : '', head: [name], label: [], body: [], grams: new Set() };
    at.set(here, x); rows.push(x);
  }
  for (const f of fs.readdirSync(D + 'precq/p')) {   // the two-letter pieces of their 사건명 and 판시사항 (the texts themselves are nowhere in the index)
    const buf = fs.readFileSync(D + 'precq/p/' + f), n = buf.readUInt16LE(0); let off = 2 + n * 28;
    for (let i = 0; i < n; i++) { const o = 2 + i * 28, g = String.fromCharCode(buf.readUInt16LE(o), buf.readUInt16LE(o + 2)); for (let k = 0; k < 3; k++) { const len = buf.readUInt32LE(o + 4 + k * 8); if (k < 2) { let p = off, last = 0; while (p < off + len) { let s = 0, d = 0, c; do { c = buf[p++]; d += (c & 127) * 2 ** s; s += 7; } while (c & 128); last += d; const x = at.get(last); if (x) x.grams.add(g); } } off += len; } }
  }  // (긴급조치's judgments cite the constitution of 1972 as 구 헌법, and the index keeps no 구: those articles are not today's)
  for (const x of at.values()) x.then = ['긴급', '급조', '조치'].every((g) => x.grams.has(g));
  for (const f of fs.readdirSync(D + 'precq/a')) for (const [k, ids] of Object.entries(J(D + 'precq/a/' + f))) { const [law, art] = k.split('|'); if (/^같은|^동법|^이법|^위법/.test(law)) continue; for (const d of ids) { const x = at.get(d); if (!x || (law === '헌법' && x.then)) continue; const a = artAt(law, art, x.day), key = `${a.law.i}.${a.art}`; if (!x.arts.has(key)) { x.arts.set(key, { n: `${b36(a.law.i)}.${a.art}` + (a.old ? '*' : ''), paras: new Set() }); a.law.n++; a.law.arts.set(a.art, (a.law.arts.get(a.art) || 0) + 1); } } }
}
{
  const at = new Map(rows.slice(hj).map((x, i) => [x.no, hj + i]));
  for (const f of fs.readdirSync(D + 'precq/l')) for (const [k, x] of Object.entries(J(D + 'precq/l/' + f))) { const a = k.startsWith('대법원|') ? at.get(k.slice(4)) : undefined; if (a !== undefined) for (const s of x.by || []) { const [no, , court] = s.split('|'), b = court ? undefined : at.get(no); if (b !== undefined) follow(a, b); } }
}
say('with 대법원', rows.length, 'followed', after.size);

/* ---- 헌법재판소's own that no longer hold: every decision, the lesser too (a bookmark may be on one) ---- */
{
  const at = new Map([...rows.slice(0, hj), ...lesser].map((x) => [x.no, x])), by = new Map(), roTo = (no) => no + (/[036]$/.test(no) ? '으로' : '로'), struck = (x) => x.res && x.res.split(',').every((r) => /위헌|불합치/.test(r));
  for (const [a, b] of changes.sort((p, q) => ((at.get(q[1])?.day || '') > (at.get(p[1])?.day || '') ? 1 : -1))) { const x = at.get(joined.get(a) || a), y = at.get(b); if (x && y && y.day > x.day && !x.now) x.now = `${roTo(b)} ${/위헌|불합치|인용/.test(y.res) ? '' : '일부 '}변경`; }
  for (const x of at.values()) if (struck(x) || (/위헌|불합치/.test(x.res) && new Set(x.own.map((o) => JSON.stringify(o))).size === 1)) for (const o of x.own) { if (!by.has(o.k)) by.set(o.k, []); by.get(o.k).push([x, o]); }
  const word = (res) => (/(?:^|,)위헌/.test(res) ? '위헌' : /불합치/.test(res) ? '헌법불합치' : '한정위헌');
  for (const x of at.values()) if (!x.now && /^(?:합헌|기각)(?:,각하)?$/.test(x.res)) {
    const [y] = x.own.flatMap((o) => (by.get(o.k) || []).filter(([, p]) => samePart(o, p))).map(([y]) => y).filter((y) => y.day > x.day).sort((p, q) => (p.day < q.day ? -1 : 1));
    if (y) x.now = `${y.no} ${word(y.res)}`;
  }
  say('no longer hold', [...at.values()].filter((x) => x.now).length, changes.length);
}

/* ---- where each subject is said ---- */
const surface = new Map(), longest = 16;
for (const [key, q] of forms) { const ws = q.split(' '); let l = [ws[0]]; for (const w of ws.slice(1)) l = l.flatMap((a) => JOIN.map((j) => a + j + w)); if (ws.length > 1 && ws[ws.length - 1] === '권리') l.push(...['을할', '를할', '을받을', '을', '를'].map((j) => ws.slice(0, -1).join('') + j + '권리'), ws.slice(0, -1).join('').replace(/받$/, '을받을') + '권리'); for (const s of l) if (s.length <= longest && s.length > 1 && !surface.has(s)) surface.set(s, key); }
const spot = (s, on) => { for (let i = 0; i < s.length; i++) for (let n = 2; n <= longest && i + n <= s.length; n++) { const k = surface.get(s.slice(i, i + n)); if (k) on(k); } };
const inHead = new Map(), inBody = new Map(), inLabel = new Map(), put = (map, k, d) => { const l = map.get(k); if (!l) map.set(k, [d]); else if (l[l.length - 1] !== d) l.push(d); };
rows.slice(0, hj).forEach((x, d) => { const h = new Set(); for (const s of x.head) spot(tight(s), (k) => h.add(k)); for (const k of h) put(inHead, k, d); for (const s of [x.nick.replace(/\s*사건$/, ''), ...x.label].map((l) => tight(String(l).split(':')[0]))) if (surface.has(s)) put(inLabel, surface.get(s), d); for (const s of new Set(x.body)) spot(tight(s), (k) => { if (!h.has(k)) put(inBody, k, d); }); });
say('헌재 said', inHead.size, inBody.size);
const grams = new Map(); rows.forEach((x, d) => { if (x.grams) for (const g of x.grams) { if (!grams.has(g)) grams.set(g, new Set()); grams.get(g).add(d); } });
for (const [s, key] of surface) {   // (three letters' pieces lie together by chance: four and more only)
  if (s.length < 4) continue;
  const ps = []; for (let i = 0; i + 1 < s.length; i++) ps.push(grams.get(s.slice(i, i + 2)));
  if (!ps.every(Boolean)) continue;
  const [a, ...rest] = ps.sort((p, q) => p.size - q.size);
  const on = [...a].filter((d) => rest.every((p) => p.has(d))); if (!on.length) continue;
  inHead.set(key, [...new Set([...(inHead.get(key) || []), ...on])].sort((p, q) => p - q));
}
const inLaw = new Map();   // (an article's own heading: '선거운동기간' → 공직선거법 제59조)
for (const [dir, h] of heading) { const law = lawAt(dir === '대한민국헌법' ? '헌법' : dir); for (const [art, t] of h) if (t && t !== '-') { const got = new Set(); spot(tight(t), (k) => { if (k.length > 2) got.add(k); }); for (const k of got) { if (!inLaw.has(k)) inLaw.set(k, []); inLaw.get(k).push([law, art]); } } }
say('subjects said', inHead.size, 'in headings', inLaw.size);

/* ---- written ---- */
const N = rows.length, SHOWN = 22, SHARDS = 256, NAMES = 64, out = Array.from({ length: SHARDS }, () => []); let kept = 0;
const shardOf = (k) => (Math.imul(k.charCodeAt(0) * 31 + k.charCodeAt(1), 0x9e3779b1) >>> 0) % SHARDS, COMMON = /(?:는지|하기|하는|되는|하여|들|이후|이전|의의|으로서|으로써)$/;
const line = new Map(rows.map((x, d) => [x.no, d])), weight = (x) => (x.seq ? 1.2 : 0) + (x.print ? 0.3 : 0) + (x.eb ? 0.9 : 0) + 0.4 * Math.log2(1 + x.cited) + 0.4 * Math.log2(1 + x.ps) + (/위헌|불합치|인용/.test(x.res) ? 0.4 : 0) - (x.now ? 1 : 0);
const NOWHERE = idf37();   // (an article that is in every paper: 헌법 제37조 제2항)
function idf37() { const n = new Map(); for (const of of cites.values()) for (const k of of.keys()) count(n, k.split('|').slice(0, 2).join('|')); return new Set([...n].filter(([, c]) => c > 900).map(([k]) => k)); }
const ahead = new Map(); for (const [a, l] of after) for (const d of l) { if (!ahead.has(d)) ahead.set(d, []); ahead.get(d).push(a); }
// (the precedent that decisions on a subject go back to, more than those on others do: 위법수집증거 → 2007도3061, whose own heading does not say the word)
function source(ds) { const n = new Map(); if (ds.length > 200) return []; for (const d of ds) for (const a of ahead.get(d) || []) count(n, a); return [...n].filter(([a, c]) => c > 2 && c >= after.get(a).size * 0.3).map(([a]) => a); }
const headed = (law, art) => (heading.get(law.dir) || new Map()).get(art);
for (const key of [...forms.keys()].sort()) {
  const papersOf = subject.get(key), own = exact.get(key) || 0, by = new Map(), share = new Map(), label = new Set(inLabel.get(key) || []), head = new Set(inHead.get(key) || []);
  for (const [no, w] of discuss.get(key) || []) { const d = line.get(joined.get(no) || no); if (d !== undefined) { count(by, d, w); count(share, d, heard.get(no)); } }
  if (papersOf < 2 || COMMON.test(key) || (key.length === 2 && papersOf < 15)) continue;
  const strong = [...new Set([...label, ...[...by].filter(([d, w]) => w > 1 && w >= 0.3 * share.get(d)).map(([d]) => d)])]; for (const a of source([...new Set([...strong, ...head])])) if (!strong.includes(a)) strong.push(a);
  const b = [...head].filter((d) => !strong.includes(d)), low = [...new Set([...[...by].map(([d]) => d), ...(inBody.get(key) || [])])].filter((d) => !strong.includes(d) && !head.has(d));
  const n = strong.length + b.length + low.length, v = (d) => 2 * Math.log2(1 + (by.get(d) || 0)) + (label.has(d) ? 1.5 : 0) + (head.has(d) ? 1 : 0) + weight(rows[d]);
  const best = (l, most) => (l.length > most ? l.sort((p, q) => v(q) - v(p)).slice(0, most) : l).sort((p, q) => p - q);
  const A = best(strong, SHOWN), B = best(b, SHOWN - Math.min(A.length, 12)), C = n > 40 && A.length + B.length > 7 ? [] : best(low, 10);
  // (the articles: those whose heading has it, while few do; those the papers with it name again and again, and more of them than of other papers)
  const named = new Map(); for (const [k, w] of cites.get(key) || []) { const [law, art, ym, para] = k.split('|'); if (NOWHERE.has(`${law}|${art}`)) continue; const a = artAt(law, art, String(ym) + '01'); if (a.old || a.law.gone) continue; const id = `${a.law.i}.${a.art}`, e = named.get(id) || { a, w: 0, paras: new Map() }; e.w += w; if (para) count(e.paras, para, w); named.set(id, e); }
  const said = [...named.values()].filter((e) => e.w > 2 || (e.w === 2 && papersOf < 40)).sort((p, q) => q.w - p.w).slice(0, 4).filter((e, i, l) => e.w >= l[0].w * 0.34);
  const ours = new Set([...head, ...label, ...(inBody.get(key) || [])]), unsaid = A.filter((d) => !ours.has(d));
  const l = inLaw.get(key) || [], lw = l.length <= 6 ? l : [], arts = [...lw.map(([law, art]) => `${b36(law.i)}.${art}:${headed(law, art)}`), ...said.map(({ a, w, paras }) => { const [p] = [...paras].sort((x, y) => y[1] - x[1]); return `~${b36(a.law.i)}.${a.art}:${w}${p && p[1] * 3 >= w ? '/' + p[0] : ''}`; })];
  for (const { a } of said) if (!a.law.arts.has(a.art)) a.law.arts.set(a.art, 2);
  if (!A.length && !B.length && !C.length && !arts.length) continue;
  kept++; out[shardOf(key)].push([key, papersOf + (own && !(own < 3 && papersOf > 20 && own < papersOf / 12) ? '' : '-'), n || '', gaps(A), gaps(B), gaps(C), arts.join('|'), gaps(unsaid.filter((d) => by.has(d))), gaps(unsaid.filter((d) => !by.has(d)))].join('\t').replace(/\t+$/, ''));
}
const NEW = OUT + '.new', was = fs.existsSync(OUT + '/v.json') ? J(OUT + '/v.json') : { n: 0, words: 0 };   // (beside it, then in its place at one stroke: never half of one and half of the other)
if (N < was.n * 0.9 || kept < was.words * 0.9) { say('much smaller than before', was.n, was.words, '->', N, kept, 'not written'); process.exit(1); }
fs.rmSync(NEW, { recursive: true, force: true }); fs.mkdirSync(NEW, { recursive: true });
const all = crypto.createHash('sha256'), day = (d) => (d >= '1950' ? d.slice(2) : d), w = (f, s) => { all.update(f + '\0' + s + '\0'); fs.writeFileSync(path.join(NEW, f), s); };
w('rows.tsv', [(x) => x.no, (x) => day(x.day), (x) => x.res, (x) => x.w + (DULL.test(x.name) ? '-' : ''), (x) => [...x.arts.values()].map((a) => a.n + [...a.paras].sort().map((p) => '/' + p).join('')).join(' '), (x) => x.now].map((f) => rows.map(f).join('\n')).join('\n\t\n'));
fs.mkdirSync(path.join(NEW, 'n')); for (let b = 0; b * NAMES < N; b++) w(`n/${b}.tsv`, rows.slice(b * NAMES, (b + 1) * NAMES).map((x) => `${x.name}\t${x.nick}`.trimEnd()).join('\n'));
fs.mkdirSync(path.join(NEW, 'w')); out.forEach((l, k) => w(`w/${k}.tsv`, l.join('\n')));
fs.mkdirSync(path.join(NEW, 'c')); { const c = Array.from({ length: 32 }, () => []); for (const [a, l] of after) c[[...rows[a].no].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 0) % 32].push(`${rows[a].no}\t${gaps([...l].sort((p, q) => p - q).slice(0, 40))}`); c.forEach((l, k) => w(`c/${k}.tsv`, l.join('\n'))); }
w('laws.tsv', [...laws.values()].map((l) => { const h = heading.get(l.dir); return [l.name, l.day, l.gone ? '-' + l.now : '', h ? [...l.arts].map(([a, n]) => [a, !h.has(a) || h.get(a) === '-' ? '-' : n > 1 ? h.get(a) : '']).filter((x) => x[1]).map((x) => x.join(':')).join('|') : ''].join('\t').replace(/\t+$/, ''); }).join('\n'));
const of = { hj: J(HJ + 'v.json').v, pq: J(D + 'precq/v.json').v, kci: J(D + 'kciq/index.json').files['order.bin'] };
const before = Object.fromEntries(Object.entries(m.SUCC).flatMap(([k, cs]) => cs.map((c) => [`${k}|${(c.upto || '').replace(/-/g, '')}`, `${b36(lawAt(c.law).i)}.${c.art}${c.sub ? '의' + c.sub : ''}`])));
const one = []; for (const f of fs.readdirSync(D + 'lawhist/대한민국헌법')) for (const g of fs.readdirSync(D + `lawhist/대한민국헌법/${f}`)) for (const [a, vs] of Object.entries(J(D + `lawhist/대한민국헌법/${f}/${g}`).arts)) if (!/①/.test(vs[0].text)) one.push(a);
const head = { before, one, was: Object.fromEntries(lesser.filter((x) => x.now).map((x) => [x.no, x.now])), also: Object.fromEntries([...joined].filter(([, no]) => line.has(no)).map(([n, no]) => [n, b36(line.get(no))])), names: NAMES, words: kept, n: N, hj, shards: SHARDS };
all.update(JSON.stringify(head)); fs.writeFileSync(path.join(NEW, 'v.json'), JSON.stringify({ ...head, v: 'b.' + all.digest('hex').slice(0, 12), of }));
for (const f of [OUT + '.old', OUT]) if (fs.existsSync(f)) (f === OUT ? fs.renameSync(OUT, OUT + '.old') : fs.rmSync(f, { recursive: true }));
fs.renameSync(NEW, OUT); fs.rmSync(OUT + '.old', { recursive: true, force: true });
say('done', N, kept, laws.size);
