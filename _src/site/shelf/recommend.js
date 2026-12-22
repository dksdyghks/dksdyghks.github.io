// 책장 — 추천: from the papers under way and bookmarked, others of the KCI index (kciq.js) that share something specific with
// them. A paper is taken as its keywords and its title's words, each weighed by how few of the index's papers hold it; the
// papers holding them best are read and compared again as written, with the author and the cases they discuss.
// Nothing here draws or stores, and the bookmarks go nowhere: `ix` (kciq.reading) reads the index's own files.
import * as papers from './papers.js';
import { words, bare as once } from './kciq.js';
import { aside } from './paperonly.js';

const bare = (w) => once(once(w));   // ('소송에서의')

// words any law paper may have: never a reason by themselves, nor a phrase made only of them
const BROAD = new Set(('법 헌법 민법 형법 상법 행정 행정법 공법 사법 국제법 법학 법률 법령 법제 법적 헌법적 헌법상 입법 입법적 입법론 입법론적 형사법 형사법적 공법적 사법적 민사법 민사 형사 규범 규범적 이론 이론적 실무 실무상 실무적 제도 제도적 정책 정책적 '
  + '연구 고찰 일고찰 소고 시론 시론적 검토 재검토 분석 비교 비교법 비교법적 비교연구 비판 비판적 논의 논의와 관점 관점에서 측면 관계 문제 문제점 쟁점 과제 방안 방법 방향 방향성 대안 대책 대응 대응방안 해결 해결방안 개선 개선방안 개선방향 개선과제 개선책 개정 개정안 개정방향 개정방안 제정 제정안 도입 도입방안 활성화 활성화방안 강화 확대 확보 제고 제언 제안 모색 시사점 함의 현황 실태 동향 경향 전망 의의 의미 이해 개념 내용 본질 성격 성질 법적성질 지위 법적지위 역할 기능 필요성 가능성 타당성 정당성 실효성 효율성 합리적 효과 영향 변화 발전 발전방향 발전방안 미래 최근 현대 새로운 기준 판단 판단기준 요건 원칙 원리 기본원칙 한계 허용 허용범위 범위 적용 적용범위 해석 해석론 해석론적 성립 인정 행위 행사 운영 활용 이용 사용 관리 집행 시행 실현 구축 구성 구조 체계 정비 정립 재정립 재구성 평가 사례 사례연구 경험 경우 사건 결정 판결 판례 평석 판례평석 판례분석 대상판결 대상결정 대법원 대법원판례 전원합의체 헌법재판소 헌재 법원 재판 소송 절차 심판 심사 심사기준 위헌 위헌성 합헌 합헌성 위법 위법성 규정 조항 조문 제한 규제 규율 통제 금지 처벌 제재 책임 법적책임 의무 권리 권한 자유 평등 이익 보호 보장 구제 침해 피해 위험 예방 방지 지원 서비스 교육 정보 기술 기업 시장 경제 사회 사회적 국가 정부 국회 국민 시민 개인 인간 사람 정치 정치적 문화 역사 역사적 세계 국제 국제적 글로벌 외국 우리나라 한국 대한민국 미국 일본 독일 프랑스 영국 중국 유럽 유럽연합 북한 현행 현행법 현행법상 법제도 법제화 법체계 법리 법규 법규정 특별법 기본법 법정책 법정책적 정의 가치 주요 중심 관련 관한 대한 통한 의한 따른 위한 인한 관하 관하여 대하 대하여 있어서 관련하 통하 위하 의하 둘러싼 나타난 이른바 특히 이후 시대 시기 과정 요소 유형 모델 대상 목적 수단 근거 기초 기본 기본적 일반 특성 특징 특수성 차이 상황 환경 조건 조사 처리 지정 설치 설정 선택 결과 원인 이유 여부 없이 자체 전후 상호 공동 일부 전부 제문제 향후 조정 남용 오용 재편 개편 전환 확립 실질화 정상화 명확화 구체화 성명서 임명 반대 찬성 위임 형사소송 형사소송법 민사소송 민사소송법 행정소송법 재고 재조명 회고 서설 서론 총론 각론 단상 토론문 기조발제 추가 종합 종합적 실질적 구체적 효력 효용 연방대법원 주제 자료 논문').split(' ')
  .flatMap((w) => [w, bare(w)]));
const compact = (s) => words(s).join('');
// a title's word that is no noun ('반복되는', '해당하는가', '절차적'): it names no subject
const NO_NOUN = /(?:하는|되는|하여|되어|해야|하고|하지|있는|없는|않는|인가|는가|할까|라는|이다|한다|(?<!국)적|된|될|할|(?<![권제기북])한|되|하|며|면)$/;
// papers in the search, but nothing to recommend: a review, a talk, an obituary, a list of someone's works
const LESSER = /^[\s[(〈《「『<【]*(?:종합\s*토론|추모사|추도사|조사|헌정사|하서|賀序|지상\s*중계|원로\s*대담|대담|좌담회?|연보|약력|서평|書評|북\s*리뷰|book\s+review)(?=$|[\s\])〉》」』>】:：(（\-–—―·,0-9])|(?:서평|연보|주요\s*업적|저작\s*목록|정년\s*퇴임|회고기|추모사)\s*(?:\(\d*\)?|\d+)?\s*$|(?:공동\s*)?성명서?\s*$|(?:규탄|반대|촉구|환영|지지|요구)(?:한다|하라)[\s.!]*$|!\s*$|정년\s*(?:기념|퇴임).{0,12}(?:대담|연보|약력)/i;

const DOCKET = /(?:19|20)?\d{2}\s*(?:헌[가나다라마바사아]|두|다|도|므|스|후|추|수|재다|재두|재도)\s*\d{1,7}/g;
const NUMBER = /^제?\d+(?:조|항|호|차|회|절|편|장|부|권|집|대|기|년|년대|년도|주년|세기|월|일|인|개|가지|단계|심)?(?:의\d+)?$/;
const headOf = (x) => compact(String(x.t).split(/\s+[-‒–—―─－:]|:\s/)[0]);
// what a paper is about: its keywords and its title's words (the subtitle's too), best first — a keyword the main title has
// too, then the longer ones, which are the rarer; c: how much of the paper's own subject each is. Letters other than Hangul
// say little two by two: only AI is asked, by its Korean name. A case's number is no word (dockets), nor a date.
export function terms(x, max = 5) {
  const plain = (s) => String(s).normalize('NFKC').replace(DOCKET, ' ').replace(/\d+[.·ㆍ・‧∙]\s?\d+/g, ' ');
  const title = compact(x.t), head = headOf(x), out = new Map(), kws = (x.kw || []).map(compact);
  const add = (s, kw, less = 0) => {
    const ws = words(s.replace(/\([^)]*\)/g, ' ').replace(/\bAI\b/g, '인공지능')).map((w) => bare(w.replace(/[^0-9가-힣]/g, ''))).filter((w) => w.length > 1 && !NUMBER.test(w));
    if (!ws.length || ws.length > 3 || ws.every((w) => BROAD.has(w))) return;
    const key = ws.join(''), re = new RegExp(ws.join('(?:의|과|와|및|에|적)?')), main = re.test(head), was = out.get(key);
    const rank = (kw ? 1.5 : less) + (key.length > 11 ? 2 : Math.min(key.length, 7) / 2) - (ws.length - 1) * 0.6 + (main ? 1 : 0) + (kw && title.includes(key) ? 2 : 0);
    if (was) { was.kw ||= kw; was.rank = Math.max(was.rank, rank); } else out.set(key, { q: ws.join(' '), key, rank, re, main, kw });
  };
  for (const k of x.kw || []) add(plain(k), true);
  for (const m of String(x.t).matchAll(/([가-힣]{2,}의)\s*([가-힣]{2,})/g)) if (!NO_NOUN.test(m[1].slice(0, -1)) && !NO_NOUN.test(bare(m[2])) && BROAD.has(bare(m[2])) !== BROAD.has(bare(m[1]))) add(m[0], false, 0.5);   // ('집회의 자유')
  for (const w of words(plain(x.t))) if (!NO_NOUN.test(w)) add(w, false);
  const list = [...out.values()].sort((a, b) => b.rank - a.rank || (a.key < b.key ? -1 : 1));
  for (const t of list) { t.sole = t.main && (!kws.length || kws.some((k) => k.includes(t.key))); t.c = t.sole ? 1.7 : t.main || t.kw ? 1 : 0.8; }
  return list.filter((a, i) => !list.slice(0, i).some((b) => b.key.includes(a.key) && b.key.length - a.key.length < 2)).slice(0, max);
}
const dockets = (x) => [...new Set((`${x.t} ${(x.kw || []).join(' ')} ${x.ab || ''}`.normalize('NFKC').match(DOCKET) || []).map((s) => s.replace(/\s+/g, '')))];
const people = (x) => new Set((x.a || []).map(papers.norm).filter(Boolean));
const titleKey = (x) => papers.norm(papers.mainTitle(x.t || ''));

const SEEDS = 10, TERMS = 15, ALONE = 7.3, ENOUGH = 7;
// what a word is worth by the share of the papers holding it: nothing when one in twenty does, and the very rare no more than the rare
const worth = (n, of) => { const idf = n ? Math.log(of / n) : 0; return idf < 3 ? 0 : Math.min(idf, 7.5) * Math.min(1, idf / 6); };
// the seeds asked with: the strongest first, a third one of the same subject only when nothing else is left
function chosen(seeds) {
  const first = [], rest = [];
  for (const s of seeds.slice(0, 80)) {
    const of = terms(s.x, 3), all = compact(`${s.x.t} ${(s.x.kw || []).join(' ')}`);
    (first.filter((o) => o.of.some((t) => t.re.test(all)) || of.some((t) => t.re.test(o.all))).length > 1 ? rest : first).push({ s, of, all });
  }
  return [...first, ...rest].slice(0, SEEDS).map(({ s }) => s);
}
// a weak seed as the index has it (its keywords come with it), or null: the shelf's name of it alone is no ground for anything
async function inIndex(ix, s) {
  const q = terms(s.x, 2).map((t) => t.q).join(' '), key = titleKey(s.x), au = people(s.x);
  if (!q) return null;
  const { ids, lvl } = await ix.hits(q), near = ids.filter((p, k) => !lvl[k]);
  if (near.length > 12) return null;
  const x = (await Promise.all([...near].map((p) => ix.row(p)))).find((r) => titleKey(r) === key && (!au.size || [...people(r)].some((a) => au.has(a))));
  return x ? { ...s, x: { ...x, kci: x.id } } : null;
}
/* seeds: [{ x, w, weak }], the strongest first (w: its weight, 1 when not said; weak: one that counts only when the index has
   it); skip(row): one not to be shown; year: this year; have: the rows given before, for the same seeds — the answer starts with
   them. → { rows, end }: `want` rows of the index at most, best first and varied, each with `why` and the seed it is for (`of`);
   end: there are no more. */
export async function recommend(ix, seeds, { skip = () => false, year, want = 10, have = [], pause = async () => {} }) {
  const own = seeds.filter((s) => !s.weak), found = [];
  for (const s of seeds) if (s.weak) { await pause(); const x = await inIndex(ix, s); if (x) found.push(x); }
  const all = [...own, ...found], each = Math.max(3, Math.min(8, Math.floor(TERMS / all.length)));
  const used = chosen(all).map(({ x, w = 1 }, i) => ({ x, i, w: w * 0.95 ** i, terms: terms(x, each), cases: dockets(x).slice(0, 2), au: people(x) }));
  const at = new Map();   // what is asked of the index → the places holding it, and what that is worth
  for (const s of used) {   // (one bookmark's words at a time: a search asked meanwhile is not kept waiting behind them)
    await pause();
    await Promise.all([...s.terms.map((t) => t.q), ...s.cases].filter((q) => !at.has(q)).map(async (q) => {
      const h = await ix.hits(q);
      at.set(q, { ...h, worth: worth(h.ids.length, ix.n) });
    }));
    for (const t of s.terms) t.v = at.get(t.q).worth * t.c;
    s.terms = s.terms.filter((t) => t.v).sort((a, b) => b.key.length - a.key.length);
  }
  // for each bookmark the places that may be alike enough, the likeliest first: a word the index has in the abstract may be a keyword
  const tops = used.map((s) => {
    const got = new Map();
    const give = (q, key, v, sole) => { const { ids, lvl } = at.get(q); ids.forEach((p, k) => {
      const g = got.get(p) || { v: 0, most: 0, has: [], sole: false }; got.set(p, g);
      if (g.has.some((o) => o.includes(key))) return;
      g.v += lvl[k] ? 0.45 * v : v; g.most += v; g.has.push(key); g.sole ||= sole;
    }); };
    for (const t of s.terms) give(t.q, t.key, t.v, t.sole);
    for (const c of s.cases) give(c, c, 7, true);
    return [...got].filter(([, g]) => (g.has.length > 1 ? g.most >= ENOUGH : g.sole && g.most >= ALONE)).map(([p, g]) => [p, g.v * (1 + 0.2 * (1 - p / ix.n))]).sort((a, b) => b[1] - a[1] || a[0] - b[0]);
  });
  const places = new Set();
  for (let k = 0; tops.some((t) => k < t.length); k++) for (const t of tops) if (k < t.length) places.add(t[k][0]);
  const list = [...places], given = new Set([...have.map((x) => x.id), ...seeds.map((s) => s.x.kci), ...found.map((s) => s.x.id)]), titles = new Set(seeds.map((s) => titleKey(s.x)));   // (every bookmark, also those not asked with)
  const alike = [], several = used.length > 1, before = have.map((x) => ({ x, key: titleKey(x), au: people(x), s: used[x.of], why: x.why }));
  let rows = before, read = 0;
  for (let to = Math.round(want * 2.4); read < list.length && rows.length <= want; to = read + 24) {   // (one row more than wanted: it is known whether 더 보기 has any)
    while (read < Math.min(to, list.length)) {
      await pause();
      const few = list.slice(read, Math.min(read + 8, to)); read += few.length;
      for (const x of await Promise.all(few.map((p) => ix.row(p)))) {
        if (given.has(x.id) || !/^ART\d+$/.test(x.id || '') || aside(x) || LESSER.test(x.t) || titles.has(titleKey(x)) || skip(x)) continue;
        const r = weighed(x, used, year);
        if (r) alike.push(r);
      }
    }
    rows = varied([...before], alike.sort((a, b) => b.v - a.v || (a.x.id < b.x.id ? 1 : -1)), several);
  }
  return { rows: rows.slice(0, want).map((r) => ({ ...r.x, why: r.why, of: r.s?.i })), end: rows.length <= want };
}
// a row read, against every bookmark as written: { v, s: the one it is nearest to, why }, or null when it is alike to none
function weighed(x, used, year) {
  const r = { x, key: titleKey(x), au: people(x) }, head = headOf(x), own = [x.t, ...(x.kw || [])].map(compact).join(' '), ab = compact(x.ab), named = `${x.t} ${x.ab}`.replace(/\s+/g, '');
  let best = null, rest = 0;
  for (const s of used) {
    let v = 0, sure = 0, sole = false; const why = [];
    for (const t of s.terms) {   // (the longest first: a word inside one already met says nothing more)
      const level = t.re.test(head) ? 1.1 : t.re.test(own) ? 1 : t.re.test(ab) ? 0.45 : 0;
      if (!level || why.some((k) => k.includes(t.key))) continue;
      v += level * t.v; why.push(t.key);
      if (level >= 1) { sure += t.v; sole ||= t.sole; }
    }
    const cases = s.cases.filter((c) => named.includes(c));
    v += 7 * cases.length; sure += 7 * cases.length;
    // One word in common is enough only when it is what the bookmark is about, by its title and its keywords
    if (sure < 4 || (why.length + cases.length < 2 ? !(cases.length || sole) || v < ALONE : v < ENOUGH)) continue;
    why.push(...cases);
    if ([...s.au].some((a) => r.au.has(a))) { v += 3; why.push('저자'); }
    v *= s.w;
    if (!best || v > best.v) { rest += best ? best.v : 0; best = { v, s, why, cases }; } else rest += v;
  }
  if (!best) return null;
  const age = Math.max(0, year - Number(x.y || 0));
  return { ...r, ...best, v: (best.v + 0.25 * rest) * (1 + 0.25 * Math.max(0, 1 - age / 10)) * (age > 20 ? 0.8 : 1) + (used.some((s) => s.x.journal === x.journal) ? 0.1 : 0) };
}
// in each ten, no more than two of one author or on one case (while there are others); in each five, no more than two for one bookmark while another has
// any left; the same title once
function varied(out, all, several) {
  const seen = new Set(out.map((r) => r.key)), left = all.filter((r) => !seen.has(r.key) && seen.add(r.key));
  const casesOf = (r) => (r.why || []).filter((w) => /^\d/.test(w));
  while (left.length) {
    const ten = out.slice(out.length - out.length % 10), five = out.slice(out.length - out.length % 5);
    const author = (r) => ten.filter((o) => [...o.au].some((a) => r.au.has(a))).length > 1, one = (r) => casesOf(r).some((c) => ten.filter((o) => casesOf(o).includes(c)).length > 1), topic = (r) => several && five.filter((o) => o.s === r.s).length > 1;
    let i = left.findIndex((r) => !author(r) && !one(r) && !topic(r));
    if (i < 0) i = left.findIndex((r) => !author(r) && !one(r));
    if (i < 0) i = left.findIndex((r) => !author(r));
    if (i < 0) break;
    out.push(...left.splice(i, 1));
  }
  return out;
}
