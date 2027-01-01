// 책장 — 공법의 같은 뜻 다른 말, and the common words of the law. A search that holds one of these finds what says
// it another way too ('처분성' and '항고소송의 대상'), and a common word of the law ('남용', '처분') is never taken for a
// person's name. Pure: no DOM, no network, so it loads anywhere (offline too, and in node for the tests).
//   expand(w)        → [w, ...the other ways of saying it]  (w itself first, as typed; [] for an empty w)
//   isLegalTerm(w)   → true when w is a word of the law (a common one, or one of a group below)
//   shortOf(w)       → its short and whole name (SHORT), [] when it has none
//   shorten(q)       → the question with such a whole name written short
//   groupOf(w)       → the group w is in ([] when none)
//   concepts(words)  → the words of a question read as ideas: adjacent words that together are one term of a group
//                      ('정당 보조금', '재량권 일탈 남용') are one idea, each other word an idea of its own:
//                      [{ words: [...], text, variants: [the other ways of saying it] }]
//   tight(s)         → s without spaces and marks (how the groups are matched)
//   addTerms(words)  → more common words of the law (e.g. 법령용어 headwords)
export const tight = (s) => String(s || '').normalize('NFKC').replace(/[\s·ㆍ.,'"‘’“”「」『』()[\]<>]/g, '').toLowerCase();

// each group: one idea, the ways public-law writing and the courts say it (the first is the term a scholar would look up).
// Only true equivalents: a group widens a search, so a word that is merely near (취소소송 for 항고소송) is not in it.
const GROUPS = [
  // 행정법 — 행정소송
  ['처분성', '항고소송의 대상', '행정처분에 해당', '행정소송의 대상'],
  ['원고적격', '법률상 이익', '법률상 보호되는 이익'],
  ['협의의 소익', '소의 이익', '회복되는 법률상 이익', '권리보호의 이익', '권리보호이익'],
  ['재량통제', '재량권 일탈', '재량권 남용', '재량권 일탈·남용', '재량권의 일탈·남용'],
  ['하자승계', '하자의 승계', '선행처분의 위법'],
  ['처분사유 추가변경', '처분사유의 추가·변경', '처분사유의 추가 변경'],
  ['제재적 처분기준', '행정처분기준', '처분기준'],
  ['영업정지', '영업의 정지'],
  ['수용유사침해', '수용유사적 침해'], ['희생유사침해', '희생유사적 침해'],
  // 헌법 — 심사의 기준
  ['과잉금지원칙', '과잉금지', '과잉금지의 원칙', '비례원칙', '비례의 원칙', '비례성 원칙'],
  ['명확성원칙', '명확성의 원칙', '명확성 원칙'],
  ['포괄위임금지', '포괄위임입법금지', '포괄위임금지원칙', '위임입법의 한계'],
  ['신뢰보호원칙', '신뢰보호의 원칙', '신뢰보호'],
  ['소급입법금지', '소급입법금지원칙', '소급입법금지의 원칙'],
  ['적법절차', '적법절차원칙', '적법절차의 원칙'],
  ['법률유보', '법률유보원칙', '법률유보의 원칙'],
  ['평등원칙', '평등의 원칙', '평등권'],
  ['기본권 제한', '기본권 침해'],
  ['표현의 자유', '언론·출판의 자유', '언론 출판의 자유'],
  ['개성공단', '개성공업지구'],
  ['변호사시험', '변시'],
  // 선거법·정치관계법
  ['선거운동의 자유', '정치적 표현의 자유'],
  ['선거의 공정', '선거의 공정성', '공정선거'],
  ['선관위', '선거관리위원회'],
  ['중앙선관위', '중앙선거관리위원회'],
  ['정당보조금', '정당에 대한 보조금', '정당에 대한 국고보조금', '정당 국고보조금'],
  ['1인 1표', '1인1표제', '1인 1표제'],
  // 형사법
  ['경영판단', '경영상의 판단', '경영상 판단'],
  ['위법수집증거배제법칙', '위법수집증거 배제', '위법수집증거'],
];
// a short name and the whole name of one institution or act, each a word that means nothing else: a question with either is
// asked with both from the start (kciq.js), and the index lists the papers that write the short one (_tools/kci_words.py
// reads this list, as it stands: no remark inside it. '헌재' is not in it: its letters stand in other words too often)
export const SHORT = [
  ['공수처', '고위공직자범죄수사처'], ['중수청', '중대범죄수사청'], ['선관위', '선거관리위원회'], ['국참재판', '국민참여재판'],
  ['집시법', '집회 및 시위에 관한 법률'], ['형소법', '형사소송법'], ['민소법', '민사소송법'], ['행소법', '행정소송법'],
  ['국보법', '국가보안법'], ['국배법', '국가배상법'], ['개보법', '개인정보보호법'], ['공선법', '공직선거법'], ['김영란법', '청탁금지법'],
  ['중처법', '중대재해처벌법'], ['중대재해처벌법', '중대재해 처벌 등에 관한 법률'],
  ['헌재법', '헌법재판소법'], ['행절법', '행정절차법'], ['행심법', '행정심판법'], ['행기법', '행정기본법'], ['민집법', '민사집행법'], ['가소법', '가사소송법'], ['지자법', '지방자치법'], ['정자법', '정치자금법'],
  ['주임법', '주택임대차보호법'], ['상임법', '상가건물 임대차보호법'], ['가담법', '가등기담보 등에 관한 법률'], ['집합건물법', '집합건물의 소유 및 관리에 관한 법률'], ['약관법', '약관의 규제에 관한 법률'],
  ['도정법', '도시 및 주거환경정비법'], ['건산법', '건설산업기본법'], ['도교법', '도로교통법'], ['교특법', '교통사고처리 특례법'], ['통비법', '통신비밀보호법'], ['정통망법', '정보통신망 이용촉진 및 정보보호 등에 관한 법률'],
  ['특가법', '특정범죄 가중처벌 등에 관한 법률'], ['특경법', '특정경제범죄 가중처벌 등에 관한 법률'], ['성폭법', '성폭력범죄의 처벌 등에 관한 특례법'], ['아청법', '아동ㆍ청소년의 성보호에 관한 법률'], ['폭처법', '폭력행위 등 처벌에 관한 법률'], ['학폭법', '학교폭력예방 및 대책에 관한 법률'],
  ['근기법', '근로기준법'], ['노조법', '노동조합 및 노동관계조정법'], ['산안법', '산업안전보건법'], ['산재법', '산업재해보상보험법'], ['건보법', '국민건강보험법'], ['사학법', '사립학교법'],
  ['국기법', '국세기본법'], ['조특법', '조세특례제한법'], ['상증세법', '상속세 및 증여세법'], ['부경법', '부정경쟁방지 및 영업비밀보호에 관한 법률'], ['외감법', '주식회사 등의 외부감사에 관한 법률'], ['금소법', '금융소비자 보호에 관한 법률'],
  ['전금법', '전자금융거래법'], ['특금법', '특정 금융거래정보의 보고 및 이용 등에 관한 법률'], ['신정법', '신용정보의 이용 및 보호에 관한 법률'],
];
// words of the law that are never a person's name (two to three letters mostly: the ones a name test could mistake — many
// begin with a letter that is also a family name: 정당, 이익, 조례, 임용, 장관, 최저 …)
const COMMON = ['남용', '일탈', '처분', '재량', '위법', '취소', '무효', '각하', '기각', '인용', '행정', '소송', '계획', '결정', '판결',
  '위헌', '합헌', '침해', '제한', '보호', '정당', '선거', '국가', '공무',
  '헌법', '법률', '법령', '조례', '규칙', '명령', '위임', '입법', '사법', '재판', '판례', '법원', '헌재', '심판', '청구', '제청', '소원',
  '기본권', '자유', '평등', '권리', '의무', '책임', '손해', '배상', '보상', '수용', '허가', '인가', '특허', '신고', '등록', '승인',
  '과징금', '과태료', '벌금', '형벌', '처벌', '공소', '기소', '영장', '구속', '체포', '압수', '수색', '증거',
  '투표', '후보', '후보자', '정치', '자금', '의원', '국회', '정부', '지방', '자치', '공공', '공익', '사익', '이익', '법익', '민주',
  '비례', '과잉', '명확', '신뢰', '소급', '절차', '적법', '본질', '원칙', '기준', '요건', '효력', '시행', '개정', '폐지', '부칙',
  '조항', '단서', '본문', '위반', '해당', '적용', '해석', '판단', '사건', '경정', '의결', '공포', '집행', '정지', '계약', '행위',
  '사실', '임용', '장관', '최저', '강제', '윤리', '정의', '조세', '부담금', '보조금', '기탁금', '선거권', '피선거권', '공직', '공천'];

const byWord = new Map();   // tight form → the group it is in
for (const g of GROUPS) for (const w of g) byWord.set(tight(w), g);
const byShort = new Map();
for (const p of SHORT) for (const w of p) byShort.set(tight(w), p);
const common = new Set(COMMON.map(tight));
const MAX_SPAN = Math.max(...GROUPS.flat().map((w) => w.split(/\s+/).length), 3);

export function groupOf(w) { return byWord.get(tight(w)) || []; }
export function shortOf(w) { return byShort.get(tight(w)) || []; }   // the pair of SHORT w is in ([] when none)
// a whole name of several words said the short way: '집회 및 시위에 관한 법률 명확성' asks as '집시법 명확성' does (shortOf has both)
const LONG = SHORT.filter((p) => p[1].includes(' ')).map(([short, name]) => [short, new RegExp(name.replace(/ /g, '\\s*'), 'g')]);
export const shorten = (q) => LONG.reduce((s, [short, name]) => s.replace(name, short), String(q || ''));
// words of one issue that are no other name of each other: they only put one similar paper before another (pfind.js)
const NEAR = [['위헌', '위헌성', '합헌', '헌법적'], ['명확성', '명확성원칙', '죄형법정주의'], ['비례성', '비례원칙', '과잉금지']];
export const nearOf = (w) => (NEAR.find((l) => l.includes(tight(w))) || []).filter((x) => x !== tight(w));
export function expand(w) {
  const s = String(w ?? '').trim();
  if (!s) return [];
  const out = [s], seen = new Set([tight(s)]);
  for (const x of groupOf(s)) { const k = tight(x); if (!seen.has(k)) { seen.add(k); out.push(x); } }
  return out;
}
export function isLegalTerm(w) { const k = tight(w); return !!k && (common.has(k) || byWord.has(k) || byShort.has(k)); }
// adjacent words that are one term of a group, the longest first ('재량권 일탈 남용' is one idea, not three)
export function concepts(words) {
  const ws = (words || []).map((w) => String(w || '').trim()).filter(Boolean), out = [];
  for (let i = 0; i < ws.length;) {
    let took = 0;
    for (let n = Math.min(MAX_SPAN, ws.length - i); n >= 2 && !took; n--) if (byWord.has(tight(ws.slice(i, i + n).join('')))) took = n;
    const part = ws.slice(i, i + (took || 1)), text = part.join(' ');
    out.push({ words: part, text, variants: expand(text).slice(1) });
    i += took || 1;
  }
  return out;
}
