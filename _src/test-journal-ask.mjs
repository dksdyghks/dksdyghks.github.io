// a journal asked with its university or society (pfind.js journalAsk), the answer's journals, 피인용's years, the way back
import test from 'node:test'; import assert from 'node:assert/strict'; import {readFileSync} from 'node:fs'; import {dirname, join} from 'node:path'; import {fileURLToPath} from 'node:url';
import {loadPart, loadShelf} from './lib-module-harness.mjs';
const root = dirname(fileURLToPath(import.meta.url)), shelf = join(root, 'site/shelf'), read = (f) => readFileSync(join(shelf, f), 'utf8');
const pfind = await import(join(shelf, 'pfind.js'));
const journals = JSON.parse(readFileSync(join(root, '../1502/kciq/index.json'), 'utf8')).journals.filter((j) => j[2]);
const ask = (q) => { const a = pfind.journalAsk(q, journals); return a && [a.q, a.name, a.pub]; };
const chosun = '조선대학교 법학연구원';

test('a university beside a shared journal name says which journal, in any order or spelling', () => {
  for (const q of ['조선대학교 법학논총', '조선대 법학논총', '법학논총 조선대', '조선대학교 법학연구원 법학논총', '법학논총 조선대학교 법학연구원', '조선대, 법학논총', '조선대법학논총', '「법학논총」(조선대)'])
    assert.deepEqual(ask(q), ['법학논총', '법학논총', chosun], q);
  assert.deepEqual(ask('전남대 법학논총 손해배상'), ['손해배상', '법학논총', '전남대학교 법학연구소']);
  assert.deepEqual(ask('손해배상 전남대 법학논총'), ['손해배상', '법학논총', '전남대학교 법학연구소']);
  assert.deepEqual(ask('충북대 법학연구 2023'), ['법학연구 2023', '법학연구', '충북대학교 법학연구소']);
  assert.deepEqual(ask('연세대 법학연구 제35권 제1호'), ['법학연구 제35권 제1호', '법학연구', '연세대학교 법학연구원']);
  assert.deepEqual(ask('조선대 법학논총 -형법'), ['법학논총 -형법', '법학논총', chosun]);   // (words left out are asked of the whole journal)
  assert.deepEqual(ask('한국법학회 법학연구'), ['법학연구', '법학연구', '한국법학회']);
});
test('every university that prints a shared name is reached by its short and long name, never by a bare institute', () => {
  for (const [name, pub] of journals.filter((j) => ['법학연구', '법학논총'].includes(j[0]))) {
    const u = /^(\S+대)학교/.exec(pub);
    if (u) for (const w of [u[1], u[1] + '학교']) assert.deepEqual(ask(`${w} ${name}`), [name, name, pub], w + name);
    else if (/^(?:부설)?법학연구/.test(pub)) assert.equal(ask(`${pub} ${name}`), null, pub);
  }
});
test('a journal known by its own name needs no publisher; words that only hold a university stay a question', () => {
  assert.deepEqual(ask('경북대 법학논고'), ['법학논고', '법학논고', '']);
  assert.deepEqual(ask('서울대 법학 제60권 제1호'), ['서울대학교 법학 제60권 제1호', '서울대학교 법학', '']);
  for (const q of ['서울대 법학 교육', '서울대학교 법학연구소', '조선대학교 법학 교육', '서울대 법학논총', '고려대 법학논집', '법학논총', '법학연구 방법론', '국립대학 법인화', '대학 자치와 법학연구', '비교사법'])
    assert.equal(ask(q), null, q);
});
test('same-named journals are told apart by who prints them, first', () => {
  assert.equal(pfind.facetLabel('법학논총\u0001' + chosun), '조선대 법학논총');
  assert.equal(pfind.facetLabel('법학연구\u0001한국법학회'), '한국법학회 법학연구');
  assert.equal(pfind.facetLabel('법조'), '법조');
});
test('모두 풀기 is there only when something is chosen; 피인용 chooses its years', async () => {
  const S = {ks: 'rel', pq: '선거', nar: null}; let narrow = false;
  const {ppCountHtml} = await loadShelf(shelf, 'app-papers-find.js', {S, isNarrow: () => narrow, navNow: () => ({})}, {expose: ['ppCountHtml']});
  assert.doesNotMatch(ppCountHtml('12편'), /모두 풀기/); S.ks = 'cited'; assert.doesNotMatch(ppCountHtml('12편'), /모두 풀기/, 'another order narrows nothing');
  S.ks = 'rel'; narrow = true; assert.match(ppCountHtml('12편'), /role="status">12편<.*data-nk="reset">모두 풀기</);
  const asked = [], kept = new Map(), year = new Date().getFullYear();
  const {citedMore, citedYears} = await loadShelf(shelf, 'app-recs.js', {localStorage: {getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v)},
    kciq: {search: async (q, o) => { asked.push(o.y0); return {rows: [], total: 0}; }}}, {expose: ['citedMore', 'citedYears']});
  assert.equal(citedYears(), ''); assert.equal(citedYears('10'), '10'); assert.equal(citedYears(), '10'); kept.set('shelf.citedYears', 'x'); assert.equal(citedYears(), '');
  for (const y of ['', '3', '10']) await citedMore({rows: [], page: 0, end: false, years: y}, 10);
  assert.deepEqual(asked, [undefined, year - 2, year - 9]);
});
test('narrowing takes one place in the history, widening again gives it back', async () => {
  const S = {view: {kind: 'papers'}, pk: 'ARTICLE', pq: '선거', pj: '', nar: null};
  const {isNarrow, sameChoice, navNow} = await loadShelf(shelf, 'app-ui.js', {S}, {expose: ['sameChoice']});
  const wide = navNow(); assert.equal(isNarrow(wide), false);
  S.pj = '법조'; const one = navNow(); assert.equal(isNarrow(one), true); assert.equal(sameChoice(wide, one), false);
  S.pj = ''; S.nar = {q: '선거', raw: true}; assert.equal(isNarrow(navNow()), false); S.nar.years = '3'; assert.equal(isNarrow(navNow()), true);
  S.nar = {q: '선거', words: ['구역표']}; const word = navNow(); assert.equal(isNarrow(word), true); assert.equal(sameChoice(wide, word), false);
});
// a history as a browser keeps it: ‹ comes a moment later
function places(first) {
  const h = {list: [first], at: 0, get state() { return h.list[h.at]; }, replaceState(x) { h.list[h.at] = x; }, pushState(x) { h.list.length = ++h.at; h.list.push(x); }, back() { queueMicrotask(() => { h.at--; h.popped(); }); }};
  return h;
}
test('each word looked for in the answer is a step of its own: back undoes the last, and letting go of the last is that step back', async () => {
  const S = {view: {kind: 'papers'}, pk: 'ARTICLE', pq: '선거', pj: '', nar: null, index: {}}, history = places({nav: null}), content = {scrollTop: 0, getAttribute: () => null, querySelector: () => null};
  const ctx = {S, history, I: {}, VIEWS: [], stopAsking() {}, closeReader() {}, closeMenus() {}, setAsked() {}, render() {}, location: {pathname: '/', search: ''}, paintSteps() {}, papers: {norm: (x) => x}, beside: () => null, shared: {}, pfind: {facetKey: (x) => x, facetKeys: (x) => x.split('\n').filter(Boolean)}, $: (at, f) => (at === 'input' ? f.input : content)};
  const {ppWord, ppPick, nav, navNow, onPop} = await loadPart(shelf, ['app-ui.js', 'app-papers-find.js'], ctx, {expose: ['ppWord', 'ppPick', 'nav', 'navNow', 'onPop'], replace: {renderPapers() {}, finePointer: () => true, leaveBeside() {}}});
  history.popped = () => onPop({state: history.state}); nav('push');
  const add = (value) => ppWord({preventDefault() {}, target: {input: {value}}}), kept = () => [history.at, ...(navNow().nar?.words || [])].join(' ');
  const off = async (w) => { ppPick({closest: (at) => (at === '[data-off]' ? {dataset: {off: 'w' + w}} : null)}); await new Promise((ok) => setTimeout(ok)); };
  add('구역표'); add('인구'); assert.equal(kept(), '2 구역표 인구');
  assert.deepEqual(history.list.map((x) => (x.nav.nar?.words || []).join(' ')), ['', '구역표', '구역표 인구']);
  await off('인구'); assert.equal(kept(), '1 구역표'); await off('구역표'); assert.equal(kept(), '0');
  add('구역표'); add('인구'); await off('구역표'); assert.equal(kept(), '2 인구'); await off('인구'); assert.equal(kept(), '0');
});
