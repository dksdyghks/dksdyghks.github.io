// 책장 — 새 자료: what has come and stands in no collection yet — 대법원's judgments of the last three months as its 판례속보 gives
// them, 헌재's decisions of this month and the last (court.js, ccnews.js: the server's kept answers) — given to the search by
// words and to the articles (precq.js, hjq.js, cases.js) as soon as it is posted; and, of one article, all that is new on it: those,
// the judgments the index has taken in since it was made, and the papers KCI took in these eight weeks (newOn).
import * as cases from './cases.js';
import * as ccnews from './ccnews.js';
import * as laws from './laws.js';
import * as precq from './precq.js';
import * as hjq from './hjq.js';

const AGAIN = 20 * 60e3, SOON = 2 * 60e3, WAIT = 700;
const AREAS = { 민사: '민사', 형사: '형사' };   // (its 특별 is several of the index's kinds: none said)
// asked again after AGAIN (not reached: SOON) while what is had is given at once; the first time it is waited for WAIT,
// and what has come by then is taken: the newest days come first (put). whole(): all of it awaited, true when it was reached
function kept(gather) {
  let have = [], next = 0, going = null, soon = null, had = false, reached = false;
  const ask = async () => {
    if (Date.now() >= next && !going) {
      reached = true;
      const missed = () => { reached = false; };
      going = gather((l) => { if (l.length > have.length) have = l; }, missed).then((l) => { have = l; next = Date.now() + AGAIN; }, () => { missed(); next = Date.now() + SOON; }).finally(() => { going = null; had = true; });
      soon = Promise.race([going, new Promise((ok) => setTimeout(ok, WAIT))]);
    }
    if (!had) await soon;
    return have;
  };
  return Object.assign(ask, { whole: async () => { await ask(); await going; return reached; }, anew: () => { next = 0; had = false; } });
}
// an article, and those a text names, as the index of judgments keys them
const keyOf = async ({ law, art, sub }) => precq.citeKey(/^(?:대한민국)?헌법$/.test(law) ? '헌법' : ((await laws.lawOf(law).catch(() => null)) || {}).name || law, art, sub);
export const articlesOf = async (text) => [...new Set(await Promise.all(laws.scanArticles(text).filter((a) => a.art > 0).map(keyOf)))];
const rowOf = async (x) => {
  const points = [x.about, x.issue].filter(Boolean).join(' ');
  return { news: true, no: x.no, nos: x.nos, court: '대법원', day: x.date.replace(/-/g, ''), name: x.name, cat: AREAS[x.area] || '', eb: x.full ? 1 : 0, res: x.result, about: x.about || '', points, refs: await articlesOf(points) };
};
const judgments = kept(async (put, missed) => {
  let all = [];
  for await (const part of ccnews.posted(precq.NEW_DAYS, missed)) put(all = [...all, ...await Promise.all(part.map(rowOf))]);
  return all;
});
let due = [];   // (heard, and the result not put in yet)
const decisions = kept(async (put, missed) => {
  const all = await Promise.all((await ccnews.decided(missed)).map(async (x) => ({ ...x, refs: await articlesOf(x.name) })));
  due = all.filter((x) => !x.result);
  return all.filter((x) => x.result);
});
precq.takeNews(judgments);
cases.takeNews(decisions);
hjq.takeNews(decisions);
// (asked for when the search is opened: there by the time a word is typed)
export const start = () => { judgments(); decisions(); };
export const anew = () => { judgments.anew(); decisions.anew(); papersP = null; };

/* 전체's first screen: a few of each court's, as app-law-favs.js draws them, the one to be read first at the top; null: not reached */
const newest = (all, day) => all.reduce((d, x) => (x[day] > d ? x[day] : d), '');
// 헌재's last 선고일 with results — a law struck down, the other decisions, 기소유예, 각하 — and over them the one since that has none yet: { due, n }
const weigh = (x) => (cases.struck(x.result) ? 0 : /기소유예/.test(x.name) ? 2 : /^각하$/.test(x.result) ? 3 : 1);
export async function lastDecided() {
  const reached = await decisions.whole(), all = await decisions(), day = newest(all, 'date'), next = newest(due, 'date');
  if (!reached && !all.length) return null;
  const rows = all.filter((x) => x.date === day).sort((a, b) => weigh(a) - weigh(b)).map((x) => { const [name, line] = ccnews.nameParts(x.name); return { no: x.no, court: '헌법재판소', date: x.date, res: cases.resultOf(x.result), name, line }; });
  return next > day ? [{ due: next, n: due.filter((x) => x.date === next).length }, ...rows] : rows;
}
// 대법원's of a month: the whole court's, and those match() knows by what they are about; then the rest
export async function lastJudged(match) {
  const reached = await judgments.whole(), all = await judgments(), since = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10).replace(/-/g, '');
  if (!reached && !all.length) return null;
  const first = (x) => (x.eb || match?.({ t: x.about || x.name }) ? 0 : 1);
  return all.filter((x) => x.day >= since).map((x) => [first(x), x]).sort(([a, x], [b, y]) => a - b || y.day.localeCompare(x.day)).map(([, x]) => ({ no: x.no, court: '대법원', date: x.day, res: x.res, enbanc: !!x.eb, nick: x.about, name: x.name }));
}

// the papers of KCI's last eight weeks that name an article in their title or abstract
let papersP = null, papersAt = 0;
function papers(read) {
  if (!papersP || Date.now() - papersAt > 6 * 3600e3) {
    papersAt = Date.now();
    papersP = read().then(async (all) => { const out = []; for (const x of all) { const t = `${x.t}\n${x.ab || ''}`; if (/제\s*\d+\s*조/.test(t)) out.push({ x, refs: await articlesOf(t) }); } if (!all.length) { papersP = null; return null; } return out; });
  }
  return papersP;
}
const firstPoint = (s) => (ccnews.points(s)[0] || '').replace(/^(?:\d+\.|\[\d+\]|\(\d+\))\s*/, '');
// all that is new on an article: { list: [{ id, day, kind: 'court' | 'law' | 'paper', x }], whole } (x: a row of its kind). wait: until
// the courts have answered, else what is at hand; whole: every source was reached
export async function newOn(a, readPapers, wait = false) {
  const reached = wait && (await Promise.all([judgments.whole(), decisions.whole()])).every(Boolean);
  const key = await keyOf(a), day = (d) => d.replace(/^(\d{4})(\d\d)(\d\d)$/, '$1-$2-$3'), since = new Date(Date.now() - precq.NEW_DAYS * 864e5).toISOString().slice(0, 10);
  const [courts, own, kci] = await Promise.all([precq.newOn(key), decisions(), papers(readPapers)]);
  return { whole: reached && courts.whole && !!kci, list: [
    ...courts.rows.map(({ points, ...x }) => ({ id: 'c' + x.no, day: day(x.day), kind: 'court', x: { ...x, name: x.about || firstPoint(points) || x.name, cat: '' } })),
    ...own.filter((x) => x.refs.includes(key)).map((x) => ({ id: 'h' + x.no, day: x.date, kind: 'law', x: { no: x.no, joined: x.nos.length > 1, name: x.name, date: ccnews.dot(x.date), result: cases.resultOf(x.result) } })),
    ...(kci || []).filter((p) => p.refs.includes(key)).map(({ x }) => ({ id: 'p' + x.id, day: x.d, kind: 'paper', x })),
  ].filter((n) => n.day >= since) };
}
