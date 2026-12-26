// 책장 — what a paper's first page says: a name for the file, "저자_제목" (the subtitle left out), and where it was
// published (journal, its society, volume and issue, date).
// Built on how Korean law journals lay out a first page: a header with the journal and the date, the title (often over two
// lines, with a footnote mark), a subtitle between dashes, an English title, the author (with a footnote number in front,
// spaced out, or in hanja after the affiliation), then 목차 / 요약. A database cover (DBpia, KCI …) is read by its labels.
// Careful by design: when the title and the author are not both clear, no name is given and the file keeps its own.
// Input: page objects as made by pdfkit.pageItems(): { W, H, items: [{ s, x, y, w, h }] } (y grows downward).
// Where it was published is read by cite.js from every line of the first pages (running heads too), the reading here by
// position standing in when cite.js finds nothing.
import { PAIRS, VARIANTS, READ_AS, NAME_AS, READ_WHOLE } from './hanja.js';
import { printedCitation, issueText as citeIssue, dateText, glyphs, cleanName, plausibleName, notPubDates, stripLinks, nameKey } from './cite.js';

// a word being typed in Hangul whose syllables are whole (선거 — not 선ㄱ, a bare jamo): fit to be asked while its last
// syllable is still open (every Korean keyboard keeps it open until the next key), after a longer pause
export const imeWhole = (v) => !!String(v || '').trim() && !/[\u1100-\u11FF\u3131-\u318E\uA960-\uA97F\uD7B0-\uD7FF]/.test(v);
export const IME_PAUSE = 600;

// ---------------------------------------------------------------- hanja → hangul
let HANJA = null;
const hanjaMap = () => { if (!HANJA) { HANJA = new Map(); for (let i = 0; i + 1 < PAIRS.length; i += 2) HANJA.set(PAIRS[i], PAIRS[i + 1]); for (let i = 0; i + 1 < VARIANTS.length; i += 2) HANJA.set(VARIANTS[i], HANJA.get(VARIANTS[i + 1])); } return HANJA; };
const IS_HAN = /[\u3400-\u9FFF\uF900-\uFAFF]/;
const readHan = (ch) => hanjaMap().get(ch) || hanjaMap().get(ch.normalize('NFC')) || null;
function initialRule(syl) {   // 두음법칙 for the first syllable of a word: 리→이, 로→노, 녀→여 …
  const c = syl.charCodeAt(0) - 0xAC00; if (c < 0 || c > 11171) return syl;
  const L = Math.floor(c / 588), V = Math.floor((c % 588) / 28), T = c % 28;
  const iotized = [2, 3, 6, 7, 12, 17, 20].includes(V);   // ㅑ ㅒ ㅕ ㅖ ㅛ ㅠ ㅣ
  const L2 = L === 5 ? (iotized ? 11 : 2) : (L === 2 && iotized ? 11 : L);   // ㄹ→ㅇ/ㄴ, ㄴ→ㅇ
  return String.fromCharCode(0xAC00 + L2 * 588 + V * 28 + T);
}
const WORD_START = /[論](?=[叢集文壇考攷])/;   // 論叢 論集 論文 論壇 論考 論攷 begin a word of their own (法學論叢 → 법학논총, 法學論攷 → 법학논고)
const readings = (s) => Object.fromEntries(s.match(/../gu).map((p) => [p[0], p[1]])), TEXT_READ = readings(READ_AS), NAME_READ = readings(NAME_AS);
const WORDS = READ_WHOLE.split(' ').map((w) => [w.slice(0, w.length / 2), w.slice(w.length / 2)]);
const lead = (syl) => { const c = syl.charCodeAt(0) - 0xAC00; return c >= 0 && c <= 11171 ? Math.floor(c / 588) : -1; };   // its first consonant (ㄷ 3, ㅈ 12)
const tail = (syl) => { const c = syl.charCodeAt(0) - 0xAC00; return c >= 0 && c <= 11171 ? c % 28 : -1; };              // its last (none 0, ㄴ 4)
// whether what follows s stands in a bracket opened there and not closed
const OPENS = '(（[［〔「｢『〈《<', CLOSES = ')）]］〕」｣』〉》>';
export const inside = (s) => { let n = 0; for (const c of s) { if (OPENS.includes(c)) n++; else if (n && CLOSES.includes(c)) n--; } return n > 0; };
export function hangulize(s) {   // 公法學硏究 第18卷 → 공법학연구 제18권; one syllable for each hanja, so places in the text stay
  s = String(s);
  if (!IS_HAN.test(s)) return s;
  const cs = [...s], plain = cs.map((ch) => (IS_HAN.test(ch) ? ch.normalize('NFC') : ch));   // (不 is written with either of two codes)
  const fixed = [];
  const text = plain.join('');
  for (const [w, r] of WORDS) if (text.includes(w)) {
    const ws = [...w];
    for (let i = 0; i + ws.length <= cs.length; i++) if (ws.every((x, k) => plain[i + k] === x)) [...r].forEach((y, k) => { fixed[i + k] = y; });
  }
  const textRead = (ch) => TEXT_READ[ch] || readHan(ch);
  let out = '', prev = '';
  cs.forEach((ch, i) => {
    let r = IS_HAN.test(ch) ? fixed[i] || textRead(ch) : null;
    if (r && !fixed[i] && plain[i] === '不') { const nx = IS_HAN.test(cs[i + 1] || '') ? textRead(cs[i + 1]) : null; r = nx && (lead(nx) === 3 || lead(nx) === 12) ? '부' : '불'; }   // 不當 부당, 不正 부정, 不備 불비, 不法 불법
    const start = !/[\p{L}\p{N}]/u.test(prev) || WORD_START.test(plain[i] + (plain[i + 1] || ''));
    if (r) {
      let y = start && !fixed[i] ? initialRule(r) : r;
      if (!start && !fixed[i] && (y === '렬' || y === '률') && out && [0, 4].includes(tail(out[out.length - 1]))) y = y === '렬' ? '열' : '율';   // 規律 규율, 比率 비율, 分裂 분열
      out += y;
    } else out += ch;
    prev = ch;
  });
  return out;
}
// the first words of a text, as a line of the screen names it
export const brief = (s, n = 30) => { const t = [...String(s || '').replace(/\s+/g, ' ').trim()]; return t.length > n ? t.slice(0, n).join('').trim() + '…' : t.join(''); };
// A text as 찾기 compares it: its hanja read in Hangul, and an initial ㄹ or ㄴ taken as a word's first sound is (理論 = 이론 =
// 리론, 規律 = 규율) — one letter for each letter, so places in the text stay. Text without hanja is left as it is.
export const HAS_HAN = /[\u3400-\u9FFF\uF900-\uFAFF]/;
export function soft(s) {
  let out = '';
  for (const ch of String(s)) {
    const c = ch.charCodeAt(0) - 0xAC00;
    if (c < 0 || c > 11171) { out += ch; continue; }
    const L = Math.floor(c / 588), V = Math.floor((c % 588) / 28), T = c % 28;
    const iot = [2, 3, 6, 7, 12, 17, 20].includes(V);
    const L2 = L === 5 ? (iot ? 11 : 2) : (L === 2 && iot ? 11 : L);
    out += L2 === L ? ch : String.fromCharCode(0xAC00 + L2 * 588 + V * 28 + T);
  }
  return out;
}
export function searchForm(s) {
  s = String(s || '');
  if (!HAS_HAN.test(s) || /[\uD800-\uDFFF]/.test(s)) return s;
  const h = hangulize(s);
  return h.length === s.length ? soft(h) : s;
}
export function personName(s) {   // a person's name as a library writes it (林智奉, 林 智 奉, 임지봉) → 임지봉, or null when it is no name
  let t = String(s || '').trim().replace(/^([가-힣]{3})\s+[가-힣]$/, '$1');   // "임지봉 이": a stray letter after a full name
  t = t.replace(/\s+/g, '');
  if (/^[가-힣]{2,5}$/.test(t)) return t;
  if (/^[\u3400-\u9FFF\uF900-\uFAFF]{2,4}$/.test(t)) return hanjaName(t);
  // half in hanja (安요환, 金철수: a catalogue's way with a surname): the hanja read, the rest kept
  if (/^[\u3400-\u9FFF\uF900-\uFAFF가-힣]{2,5}$/.test(t) && /[가-힣]/.test(t)) {
    const n = hanjaName(t);
    return n && (SURNAMES.has(n[0]) || SURNAMES2.has(n.slice(0, 2))) ? n : null;
  }
  return null;
}
export const isSurnameStart = (t) => SURNAMES.has(String(t)[0]) || SURNAMES2.has(String(t).slice(0, 2));
function hanjaName(s) {   // 金大仁 → 김대인 (the surname and the given name's first syllable by the initial-sound rule); 安요환 → 안요환
  const cs = [...s], r = cs.map((ch) => (/[가-힣]/.test(ch) ? ch : NAME_READ[ch.normalize('NFC')] || readHan(ch)));
  if (!r.length || r.some((x) => !x)) return null;
  const sur = SURNAMES2.has(r[0] + (r[1] || '')) && r.length >= 3 ? 2 : 1;
  if (IS_HAN.test(cs[0])) r[0] = initialRule(r[0]);
  if (r.length > sur + 1 && IS_HAN.test(cs[sur])) r[sur] = initialRule(r[sur]);   // (a syllable printed in Hangul is kept as printed)
  return r.join('');
}

// ---------------------------------------------------------------- words
const HEADINGS = new Set(['목차', '차례', '목록', '요약', '요지', '초록', '국문초록', '국문요약', '한글초록', '한글요약', '논문요약', '영문초록', '영문요약', '개요',
  '서론', '결론', '머리말', '맺음말', '들어가며', '들어가는말', '나가며', '맺는말', '주제어', '핵심어', '핵심용어', '키워드', '참고문헌', '투고일', '심사일',
  '게재확정일', '게재일', '논문', '연구논문', '일반논문', '특집논문', '기획논문', '특집', '기획', '논설', '평석', '판례평석', '판례연구', '연구', '특별기고', '기고',
  '심사논문', '투고논문', '부록', '서문', '발간사', '편집', '권두언', 'abstract', 'contents', 'tableofcontents', 'keywords', 'keyword', 'introduction',
  'references', 'summary', 'article', 'articles', 'researcharticle']);
const bare = (s) => hangulize(s).replace(/[\s[\]【】〈〉<>《》≪≫()（）「」『』｢｣:：.·ㆍ▣■□◆◇○●*\-–—―－_=]/g, '').toLowerCase();
const isHeading = (s) => HEADINGS.has(bare(s)) || HEADINGS.has(bare(String(s).replace(/^\s*(?:[IVXⅠ-Ⅻ]{1,4}|\d{1,2}|[가-하])\s*[.)．]\s*|^\s*제\s*\d+\s*[장절]\s*/, '')));
const SURNAMES = new Set(('김 이 박 최 정 강 조 윤 장 임 한 오 서 신 권 황 안 송 류 유 전 홍 고 문 양 손 배 백 허 남 심 노 하 곽 성 차 주 우 구 민 나 진 지 엄 채 원 천 방 공 현 함 변 염 '
  + '여 추 도 소 석 선 설 마 길 연 위 표 명 기 반 라 왕 금 옥 육 인 맹 제 모 탁 국 어 은 편 용 예 경 봉 사 부 가 간 갈 감 견 계 단 담 당 대 독 돈 동 두 묵 범 복 빈 '
  + '빙 상 섭 순 승 시 영 온 옹 운 음 자 점 종 좌 준 즙 증 창 초 춘 탄 태 판 팽 평 포 풍 피 필 학 해 형 호 화 환 후 흥 뇌 누 로 리 림 량 려 렴 룡 륙').split(' '));
const SURNAMES2 = new Set(['남궁', '제갈', '선우', '독고', '황보', '사공', '서문', '동방', '어금', '망절', '소봉', '장곡']);
const PHRASE_END = /(?:하여|하며|하고|하는|하기|되는|되어|으로|에서|에게|관한|대한|위한|통한|중심|에의|적인|들의|과의|와의)$/;
const TITLE_WORDS = /(연구|대한|관한|고찰|검토|분석|방안|과제|제도|법제|개념|쟁점|시론|소고|평석|판례|의의|문제|현황|동향|비교|이론)/;
const TITLE_PHRASE = /(?:에\s*관한|에\s*대한|고찰|검토|방안|쟁점|시론|소고|평석|중심으로)|[가-힣]의\s/;   // what a title says and an affiliation does not
// words that begin with a surname's syllable and stand where a name can (before an institution: 최근 대법원 …, 국립 부경대학교 …;
// a field before a degree: 정치학 박사), but are no one's name
const NOT_NAME = new Set(('한국 우리 최근 국가 국립 국제 국회 국군 국방 공군 육군 해군 공립 사립 공공 민간 서울 부산 지방 전국 연방 영국 독일 유럽 '
  + '대한 평시 현행 기존 주요 독립 독립적 정치학 경제학 경영학 사회학 국제학 경찰학 '
  // (what a conference or a file names instead of its author: 발표문_…, 토론문_…, 자료_…, 기조연설, 사회자)
  + '자료 기조 기조연설 기조발제 기조강연 사회 사회자 주제 주제발표 좌장 판례 서평 논평 지정토론 종합토론 발표 발표자 발제 발제자 토론 토론자 축사 인사말').split(' '));
function koreanName(n) {
  if (!/^[가-힣]{2,5}$/.test(n) || isHeading(n) || NOT_NAME.has(n)) return false;
  if (SURNAMES2.has(n.slice(0, 2))) return n.length >= 3;
  // (대한연구: a title's last words; 고려하여, 중심으로, 위하여: a subtitle's last word, its line broken before it — no name ends so)
  return SURNAMES.has(n[0]) && (n.length <= 3 || (n.length === 4 && !TITLE_WORDS.test(n) && !PHRASE_END.test(n)));
}
const ROLE = /(명예교수|초빙교수|겸임교수|연구교수|객원교수|석좌교수|부교수|조교수|교수|강사|선임연구원|책임연구원|전임연구원|연구위원|연구관|연구원|박사과정|박사수료|박사|석사과정|석사|변호사|판사|검사|교신저자|제1저자|주저자|공동저자|사무관|서기관|조사관|위원|소장|원장|실장|팀장|대표|교사|학생|조교|연구교수)/;
const AFFIL = /(대학교|대학원|대학|학부|학과|연구원|연구소|연구회|연구센터|센터|법원|재판소|검찰청|법무법인|법률사무소|위원회|공사|재단|협회|학회|부처|청|처|원)$/;
const META_LINE = /(https?:\/\/|doi\.|DOI|ISSN|ISBN|pp\.\s*\d|Vol\.\s*\d|No\.\s*\d|제\s*\d+\s*[권집호]|통권|第\s*\d+\s*[卷集號]|\d+\s*[~∼～-]\s*\d+\s*면|\d{4}\s*년\s*\d{1,2}\s*월|[『』]|Association|Society|Institute|Journal|Law Review|Korean\s+[A-Z])/;
// a line that cannot be the end of a title: its last word has a particle or a verb's form that something follows (… 만족을 얻는,
// … 평가의, … 위한), and is none of the nouns that only sound so (합의, 법치주의, 효과, 역할, 제한, 목적; 은 을 과 stand only after
// a final consonant)
// (… 를 중심으로, … 에 관하여, … 의 관점에서 end a subtitle, and are none of these)
const OPEN_END = /(?:및|에|를|는|와|된|될|적인|[의한할적은을과])$/;
const SOUNDS_OPEN = new Set(('결의 협의 합의 심의 정의 신의 강의 동의 고의 편의 회의 질의 명의 논의 발의 제의 건의 모의 창의 호의 악의 선의 도의 이의 임의 문의 상의 유의 결과 성과 경과 통과 전과 학과 업적 실적 면적 유적 서적').split(' '));
const NOUN_END = /(?:주의|논의|함의|의의|[^농수]협의|국무회의|본회의|전원회의|총회결의|[^판해연]결과|역할|관할|분할|[제권기시북남무유상하국]한|목적|추적|누적|축적|흔적|국적|호적)$/;
export function runsOn(line) {
  if (/제\s*\d{1,4}\s*$/.test(String(line || ''))) return true;   // (형사소송법 제3|08조의2 …)
  const w = (/([가-힣]+)[^\p{L}]*$/u.exec(String(line || '').normalize('NFC')) || [])[1] || '';
  if (!OPEN_END.test(w) || SOUNDS_OPEN.has(w) || NOUN_END.test(w)) return false;
  return !/[은을과]$/.test(w) || w.length < 2 || (w.charCodeAt(w.length - 2) - 0xAC00) % 28 > 0;
}
// (a word alone on its line, a footnote's mark after it or not)
const LONE = /^(?:[가-힣]{2,4}|[\u3400-\u9FFF\uF900-\uFAFF]{2,4})\s*[*†‡∗※\d)]*$/;
const MARK_ONLY = /^[\s*†‡§¶#⁎∗\d)）]+$/;
const DASH = '-–—―－~∼〜─ㅡ';   // ㅡ: a dash as a scan reader reads it
// (or by a font's private mark where its dash was: 󰡈인공지능 로봇에 의해 … 고려하여)
const SUBTITLE_START = new RegExp(`^(?:[${DASH}]|[\\uE000-\\uF8FF]|[\\u{F0000}-\\u{10FFFD}])`, 'u');
function isSubtitle(s) {
  const t = s.trim();
  if (SUBTITLE_START.test(t)) return true;
  const sep = t.search(new RegExp(`[:：]\\s|\\s[${DASH}]\\s|[—―]`));
  if (sep >= 4) return false;   // 제목: 부제를 중심으로 — the title with its subtitle on one line
  return new RegExp(`[${DASH}]\\s*[*†]*$`).test(t) && t.length < 80
    || /(중심으로|관하여|대하여|위하여|통하여|focusingon|withspecial|withreference)[\s*†)）-]*$/i.test(t.replace(/\s/g, '')) && t.length < 90;
}
// (what stands in brackets is left out: 미국 OLC(Office of Legal Counsel)의 법령의 is a Korean title's line)
const hangulShare = (s0) => { const s = String(s0).replace(/\([^)]*\)/g, ' '); const h = (s.match(/[가-힣]/g) || []).length, l = (s.match(/[A-Za-z]/g) || []).length; return h + l ? h / (h + l) : 0; };

// ---------------------------------------------------------------- lines (a gap wider than a few letters starts a new piece: columns)
// The same few pages are asked for their lines again and again at upload (is it a notice, a cover, where is the citation,
// the title …), so a page's lines are kept with it — while its items stay the ones they were made from. (No caller changes
// the lines it is given.)
const LINES = new WeakMap();
function lines(pg) {
  if (!pg || !pg.items) return [];
  const kept = LINES.get(pg);
  if (kept && kept.items === pg.items && kept.n === pg.items.length) return kept.out;
  const out = makeLines(pg);
  LINES.set(pg, { items: pg.items, n: pg.items.length, out });
  return out;
}
// what a database or publisher stamps over a page, no part of the paper (Downloaded from academic.oup.com/… on 23 November
// 2026, This content downloaded from …, EBSCO's printed-on line): left out, so it neither splits a title nor gives a date
const STAMP = /^\s*(?:Downloaded from\s|This content downloaded from|All use subject to https?:|EBSCO Publishing:|Downloaded by \[|Downloaded by\s)/i;
// a spacing accent set apart from its letter (Sch|afer + ¨ over the a: Schäfer), as a combining one
const ACCENT = { '¨': '\u0308', '´': '\u0301', '`': '\u0300', 'ˆ': '\u0302', '˜': '\u0303', 'ˇ': '\u030C', '¸': '\u0327', '˚': '\u030A', '˝': '\u030B' };
function makeLines(pg) {
  const its0 = pg.items.filter((i) => i.s && i.h > 0 && !STAMP.test(i.s)).map((i) => ({ ...i }));   // (copies: the page's own items stay as they are)
  // (an accent drawn over a letter of the item before it goes into that letter)
  for (const a of its0) {
    const t = a.s.trim();
    if (!(t in ACCENT)) continue;
    const base = its0.find((b) => b !== a && b.s.trim().length > 1 && !(b.s.trim() in ACCENT) && Math.abs(b.y - a.y) <= b.h * 0.6 && a.x + a.w / 2 >= b.x && a.x + a.w / 2 <= b.x + b.w);
    if (!base) continue;
    const per = base.w / base.s.length, k = Math.max(0, Math.min(base.s.length - 1, Math.floor((a.x + a.w / 2 - base.x) / per)));
    if (/\p{L}/u.test(base.s[k])) { base.s = (base.s.slice(0, k + 1) + ACCENT[t] + base.s.slice(k + 1)).normalize('NFC'); a.s = ''; }
  }
  const its = its0.filter((i) => i.s.trim() || (i.s && i.w > 0)).slice().sort((a, b) => a.y - b.y || a.x - b.x);
  const rows = [];
  for (const it of its) {
    let R = null;
    for (let k = rows.length - 1; k >= 0 && k >= rows.length - 5; k--) {
      const c = rows[k];
      if (Math.abs(c.y - it.y) <= Math.max(1.5, 0.45 * Math.min(c.h, it.h))) { R = c; break; }
    }
    if (R) { R.parts.push(it); R.h = Math.max(R.h, it.h); } else rows.push({ y: it.y, h: it.h, parts: [it] });
  }
  const out = [];
  for (const R of rows) {
    R.parts.sort((a, b) => a.x - b.x);
    let cur = null, end = null, ink = null, sp = false, initial = false;
    for (let pi = 0; pi < R.parts.length; pi++) {
      const p = R.parts[pi];
      if (!p.s.trim()) { if (cur) sp = true; continue; }   // a space the text layer gives as an item of its own: a word ends there
      // small capitals (I|NSIDE A|GENCY, B|ree h|untley): the large first letter of a word is a capital, and a large letter after
      // a smaller run starts a new word even where no space was given
      // (D| |IGGORY: a space between the large first letter and the rest of its word is no word's end)
      const nx = R.parts.slice(pi + 1).find((q) => q.s.trim()), small = (q) => q && q.h < p.h * 0.9 && /^\p{L}/u.test(q.s);
      let ps = p.s;
      const after = initial;   // (the rest of a word whose large first letter came just before)
      if (initial) sp = false;
      initial = false;
      if (/^[A-Za-z]$/.test(ps.trim()) && small(nx) && nx.x - (p.x + p.w) < p.h * 0.3) {
        initial = true;
        ps = ps.toUpperCase();
        if (cur && end != null && cur.s && /\p{L}$/u.test(cur.s) && R.parts.slice(0, pi).reverse().find((q) => q.s.trim()).h < p.h * 0.9) sp = true;
      }
      const gap = end == null ? 0 : p.x - end;
      let dot = false;
      if (!cur || gap > Math.max(2.6 * Math.min(p.h, cur.hmin), 16)) { cur = { y: R.y, h: p.h, hmin: p.h, s: '', x0: p.x, x1: p.x + p.w }; out.push(cur); ink = null; }
      else {
        // a glyph the text layer lost between a one-syllable word and the next word, as in "공 사법구별": the middle dot (공·사법구별)
        const lost = ink == null ? 0 : (p.x - ink) / p.h;
        dot = lost >= 0.6 && lost <= 1.2 && /(^|\s)[가-힣]\s*$/.test(cur.s) && /^\s*[가-힣]{2}/.test(p.s);
        if (dot) cur.s = cur.s.replace(/\s*$/, '·');
        else if ((gap > (after ? 0.6 : 0.22) * p.h || sp) && !cur.s.endsWith(' ')) cur.s += ' ';
      }
      sp = false;
      cur.s += dot ? ps.trimStart() : ps; cur.h = Math.max(cur.h, p.h); cur.hmin = Math.min(cur.hmin, p.h); cur.x1 = Math.max(cur.x1, p.x + p.w); end = p.x + p.w;
      if (p.s.trim()) ink = p.x + p.w;
    }
  }
  // 『』 as HWP's fonts give them (\u0002 \u0003, 뺷 뺸), a font's private marks; HWP's middle dot (․ ∙ ⋅: 안 요 환 ․조 원 용) as ·
  for (const L of out) L.s = glyphs(L.s.normalize('NFC')).replace(/[․∙⋅]/g, '·').replace(/\s+/g, ' ').trim();
  return out.filter((L) => L.s).sort((a, b) => a.y - b.y || a.x0 - b.x0);
}
function bodySize(ls) {   // the size most of the text is set in
  const w = new Map();
  for (const L of ls) { const k = Math.round(L.h * 2) / 2; w.set(k, (w.get(k) || 0) + L.s.length); }
  let best = 0, n = -1; for (const [k, v] of w) if (v > n) { n = v; best = k; }
  return best || 10;
}

// ---------------------------------------------------------------- title
// a title printed with its letters apart (행 정 법 판 례 의  동 향): each run of them is one word
export const closed = (s) => String(s || '').normalize('NFC').replace(/(?<![가-힣㐀-鿿豈-﫿])[가-힣㐀-鿿豈-﫿](?:[ \t][가-힣㐀-鿿豈-﫿](?![가-힣㐀-鿿豈-﫿])){3,}/g, (m) => m.replace(/[ \t]/g, ''));
function cleanTitle(s) {
  let t = closed(s).replace(/[｢]/g, '「').replace(/[｣]/g, '」').replace(/\s+/g, ' ').trim();
  // a closing bracket the text layer moved to the end: 「행정규제기본법 의 규제 개념에 대한 고찰」 → 「행정규제기본법」의 … (a particle never stands alone)
  t = t.replace(/^([「『])([^」』\s]+)\s(의|은|는|이|가|을|를|과|와|에|에서|으로|로|상)(\s.*)[」』]$/, (m, o, a, p, rest) => o + a + (o === '「' ? '」' : '』') + p + rest);
  t = t.replace(/^\s*\d{1,3}\)\s*/, '').replace(/^[*†‡§¶⁎∗\s]+/, '');                       // a footnote number in front
  t = t.replace(/^\d{1,2}\s*\.\s+(?=[\p{L}「『])/u, '');                                            // a book's or a file's numbering (14. 위험책임법리의 …)
  t = t.replace(/[`´]+(?=\s|$)/g, '').replace(/\s*["”’]+$/, (m) => ((t.match(/["“”]/g) || []).length % 2 || /["”]/.test(m) && !/[“"]/.test(t.slice(0, -m.length)) ? '' : m));   // a stray mark at the end (지방자치권`, 헌법재판")
  t = t.replace(/범령(?=해석|체계|개정|정비|$|\s)/g, '법령');                                       // 범령: a scan's 법령 (no such word)
  t = t.replace(/[*†‡§¶⁎∗#]+(?=\s|$)/g, '').replace(/\s*\d{1,2}\)$/, '').trim();              // footnote marks after it (a scan may read * as #)
  const cut = (re) => { const m = re.exec(t); if (m && m.index >= 4) t = t.slice(0, m.index).trim(); };
  cut(new RegExp(`\\s[${DASH}]{1,2}\\s?`));                                                   // 제목 - 부제 -
  cut(/[—―─－]/);                                                                              // 제목—부제
  cut(/\s?[:：]\s/);                                                                            // 제목: 부제
  { const o = Math.max(t.lastIndexOf('('), t.lastIndexOf('（'));                                // 제목(…을 중심으로), even when a line break split a word
    if (o >= 4 && /[)）]\s*$/.test(t) && /(중심으로|관하여|대하여|위하여|비교|검토|분석|사례|소고|시론|focus|with)/i.test(t.slice(o).replace(/\s/g, ''))) t = t.slice(0, o).trim(); }
  if (/^[「『"“‘]?[가-힣]/.test(t)) cut(/\s(?=[A-Z][A-Za-z ,.'’:;&-]{14,}$)/);                  // a Korean title followed by its English one
  t = t.replace(new RegExp(`[\\s${DASH},.·:：]+$`), '').trim();   // (a colon left where the subtitle was cut off at a line end)
  return titleCase(t);
}
function titleCase(s) {   // ALL CAPS English → ordinary capitals
  if (/[a-z]/.test(s) || !/[A-Z]{3}/.test(s) || /[가-힣]/.test(s)) return s;
  const small = new Set(['a', 'an', 'the', 'and', 'or', 'but', 'nor', 'of', 'in', 'on', 'for', 'to', 'at', 'by', 'with', 'from', 'as', 'into', 'via', 'vs', 'vs.']);
  let first = true;
  return s.toLowerCase().split(/(\s+)/).map((w) => {
    if (/^\s+$/.test(w)) return w;
    const out = !first && small.has(w) ? w : w.replace(/^([("'“‘]?)(\p{L})/u, (m, a, b) => a + b.toUpperCase());
    first = false; return out;
  }).join('');
}
const letters = (s) => s.replace(/[^\p{L}]/gu, '').length;
function titleLike(L, body, korean) {
  const s = L.s;
  if (letters(s) < 4 || s.length > 140) return false;
  if (MARK_ONLY.test(s) || isHeading(s) || isSubtitle(s) || META_LINE.test(s)) return false;
  if (workLine(s) || authorsOf(s)) return false;
  if (korean && hangulShare(s) < 0.3) return false;                     // the English title of a Korean paper
  if (/[.。]$/.test(s) && s.length > 40) return false;                  // a sentence of the text
  return L.h >= body * 1.15;
}
// (a line of English: a Korean title that opens with a foreign case's name, Anderson v. TikTok 판결을 통해 본, is none)
const inEnglish = (s) => hangulShare(s) < 0.3 && (String(s).match(/[가-힣]/g) || []).length < 5;
function pickTitle(ls, body, H, korean) {
  // not a journal's name set large (earticle's sheet: 입법학연구 over 제19집 제2호): a known journal, or a line its volume follows
  const issueNext = (L, i) => { const n = ls[i + 1]; return !!n && n.y - L.y < L.h * 2.5 && /^\s*(?:제\s*\d+\s*[권집호]|Vol\.?\s*\d)/i.test(n.s); };
  const cand = ls.filter((L, i) => L.y < H * 0.62 && titleLike(L, body, korean) && !knownJournal(L.s) && !issueNext(L, i) && !(AVOID && nameKey(L.s) === AVOID));
  if (!cand.length) return null;
  const top = cand.reduce((a, b) => (b.h > a.h + 0.4 ? b : a));
  // the title block: this line with the lines of its size just above and below (over marks such as * or 1) between them)
  const i = ls.indexOf(top);
  const same = (L) => Math.abs(L.h - top.h) <= top.h * 0.12 && !isSubtitle(L.s) && !isHeading(L.s) && !META_LINE.test(L.s) && !(korean && inEnglish(L.s))
    && (!authorsOf(L.s) || (L.h >= top.h * 0.95 && /^[가-힣]{4,}$/.test(L.s)));   // (유권해석, the title's last word in its size: no name of four syllables is set so)
  let a = i, z = i;
  for (let k = i - 1, gapTo = top; k >= 0; k--) { const L = ls[k]; if (MARK_ONLY.test(L.s)) continue; if (same(L) && gapTo.y - L.y <= top.h * 2.6) { a = k; gapTo = L; } else break; }
  for (let k = i + 1, gapFrom = top; k < ls.length; k++) { const L = ls[k]; if (MARK_ONLY.test(L.s)) continue; if (same(L) && L.y - gapFrom.y <= top.h * 2.6) { z = k; gapFrom = L; } else break; }
  // (… 만족을 얻는 / 方法: the title's last word alone on its line reads as a name of two syllables. The line over it goes on, and a
  // name stands under it: it is the title's)
  { let n = z + 1; while (ls[n] && MARK_ONLY.test(ls[n].s)) n++;
    const L = ls[n]; if (L && Math.abs(L.h - top.h) <= top.h * 0.12 && L.y - ls[z].y <= top.h * 2.6 && LONE.test(L.s) && runsOn(ls[z].s) && findAuthors(ls, n, body, H, korean)) z = n; }
  const block = ls.slice(a, z + 1).filter((L) => !MARK_ONLY.test(L.s));
  const title = cleanTitle(block.map((L) => L.s).join(' '));
  if (letters(title) < 4 || title.length > 160 || isHeading(title)) return null;
  // y: where the title block starts (the header is what stands above it; a running head repeating the title is not it)
  if (misread(title)) return { title: '', misread: title, end: z, y: ls[a].y };   // the letters were read wrong: no title from it, but the author line below is still found
  // a second title-sized block just under this one (a session's theme or a 특집's name set large above the paper's own title):
  // which of the two is the paper's, the page alone does not tell
  // (not the title's own subtitle, its lines read together: 인공지능 로봇에 의해 … 책임귀속을 / 고려하여, its dash a font's mark)
  const blockOf = (L) => { const out = [L.s]; for (let k = ls.indexOf(L) + 1, last = L; k < ls.length; k++) { const M = ls[k]; if (MARK_ONLY.test(M.s)) continue;
    if (Math.abs(M.h - L.h) <= L.h * 0.12 && M.y - last.y <= L.h * 2.6 && !(korean && inEnglish(M.s))) { out.push(M.s); last = M; } else break; } return out.join(' ').trim(); };
  const subtitle = (L) => { const b = blockOf(L); return isSubtitle(b) || PHRASE_END.test(b.replace(/[\s*†)）\-–—―]+$/, '')); };
  const rival = cand.find((L) => ls.indexOf(L) > z && L.h >= top.h * 0.75 && L.y - ls[z].y <= top.h * 8 && !authorsOf(L.s) && !/^\s*(?:[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ]+|[IVX]{1,4}|\d{1,2})\s*[.)]\s*\S/.test(L.s) && !subtitle(L));
  return { title, end: z, y: ls[a].y, rival: rival ? cleanTitle(rival.s) : '' };
}
// letters a scan reader got wrong (한-8ㅁ 87^의 …): a loose consonant or vowel, or signs no title uses
const misread = (t) => /[가-힣]/.test(t) && /[\u3131-\u3160\u3162\u3163^|\\{}@#$%=+<>]/.test(t);

// ---------------------------------------------------------------- authors
const nameCase = (w) => (/[a-z]/.test(w) ? w : w.toLowerCase().replace(/(^|\s)(\p{L})/gu, (m, a, b) => a + b.toUpperCase()));   // GIL-DONG HONG → Gil-dong Hong
// words of a title or a heading, never of a person's name (function words, and a law paper's commonest nouns)
const EN_WORD = new Set(('in of the for on to and an with from by at as into under over between against toward towards through after before beyond without within '
  + 'about than versus vs is are its new our their your this that what why how when interpretation statutory liability agency agencies practice fault damage '
  + 'responsibility risk duty duties settled modern state international national executive order orders judicial introduction abstract article articles note '
  + 'notes comment essay chapter volume issue recent case cases supreme federal congress government regulation science technology economics philosophy '
  + 'history theory space treaty convention reform principles purpose uses use').split(' '));
const NOT_ENGLISH_NAME = /\b(Study|Studies|Law|Laws|Legal|Korea|Korean|Journal|University|Review|Research|Rights?|Public|Court|Constitution\w*|Administrative|Act|Policy|Theory|Analysis|Comparative|System|Procurement|Contract|Focusing|Abstract|Introduction|Department|School|Professor)\b/i;
// where an author works, as an author line names it (경찰대학, 공군사관학교, 국회입법조사처 …), and the same word ending a word
// after the name (안요환 공군사관학교**: the name, then where he works, no role)
const INSTITUTION = /(대학교|대학원|대학|학교|연구원|연구소|법원|재판소|위원회|법무법인|입법조사처|법제처|국회|감사원)/;
const AFFIL_TOKEN = /(대학교|대학원|대학|학교|연구원|연구소|법원|재판소|위원회|법무법인|입법조사처|법제처)[*†‡\d)]*$/;
function affiliationLine(s) { return INSTITUTION.test(s) && /(교수|강사|연구원|연구위원|연구관|조사관|박사|변호사|판사|검사|원장|소장|사무관|서기관)/.test(s); }
// a line that only says where an author works, as no title does: in the narrower words of before (a title may well begin
// 국회, 대학 …: 대학 시간강사 제도 개선), and not one a title's phrase is in (국회의 입법권과 법원의 판사 …)
const workLine = (s) => /(대학교|대학원|연구원|연구소|법원|재판소|위원회|법무법인)/.test(s) && /(교수|강사|연구원|연구위원|박사|변호사|판사|검사|원장|소장)/.test(s) && !TITLE_PHRASE.test(s);
function cleanNamePart(p) {
  p = p.replace(/[*†‡§¶#⁎∗]+/g, ' ').replace(/[¹²³⁴⁵⁶⁷⁸⁹⁰]+/g, ' ')
    .replace(/^(\s*\d{1,3}\))+\s*/, '').replace(/(\s*\d{1,3}\))+\s*$/, '')                 // footnote numbers, also several (조 원 용 1)2))
    .replace(/["“”'’‘`´]+\s*$/, '').replace(/\d+$/, '').trim();
  return p;
}
function oneName(p) {
  p = cleanNamePart(p);
  if (!p) return null;
  if (/^([가-힣\u3400-\u9FFF\uF900-\uFAFF]\s+){1,4}[가-힣\u3400-\u9FFF\uF900-\uFAFF]$/.test(p)) p = p.replace(/\s+/g, '');          // 김 대 인, 金 大 仁
  else if (/^[가-힣]+(\s+[가-힣]+){1,2}$/.test(p) && (p.replace(/\s+/g, '').length === 3 || SURNAMES2.has(p.split(/\s+/)[0]) && p.replace(/\s+/g, '').length === 4)) p = p.replace(/\s+/g, '');   // 홍길 동 (a scan's stray space)
  p = p.replace(new RegExp(`\\s*${ROLE.source}\\s*$`), '').trim();
  if (/^[\u3400-\u9FFF\uF900-\uFAFF]{2,4}$/.test(p)) p = hanjaName(p) || p;                                                            // 金大仁 → 김대인
  if (/^[가-힣㐀-鿿豈-﫿]{2,5}$/.test(p) && IS_HAN.test(p) && /[가-힣]/.test(p)) { const n = hanjaName(p); if (n && isSurnameStart(n)) p = n; }   // 安 요 환: the surname in hanja
  // a mark the font gave a syllable's code after a full name (안요환빳 공군사관학교: no name ends in ㄸ ㅃ ㅉ)
  if (/^[가-힣]{4}$/.test(p) && !SURNAMES2.has(p.slice(0, 2)) && [4, 8, 13].includes(lead(p[3])) && koreanName(p.slice(0, 3))) p = p.slice(0, 3);
  { const m = new RegExp(`^${ROLE.source}\\s+([가-힣]{3})$`).exec(p); if (m && koreanName(m[2])) p = m[2]; }   // 변호사 홍길동 (a name of three: 변호사 윤리 is none)
  if (koreanName(p)) return p;
  // (a title of address goes: Rt Hon Lord Justice Sales is Lord Justice Sales)
  const e = nameCase(p).replace(/^(?:The\s+)?(?:Rt\.?\s+Hon\.?|Right\s+Honourable|Hon\.?|Dr\.?|Prof\.?|Professor|Sir|Dame)\s+(?=\S)/, '');
  // (nor where one works: Sejong Institute on the line under an author's is no second author; nor a title's words in capitals,
  // INSIDE AGENCY STATUTORY, SETTLED PRACTICE IN STATUTORY: a name has no 'in', 'of', 'the' …)
  if (/^\p{Lu}[\p{L}'’.-]+(?:\s+\p{Lu}[\p{L}'’.-]+){1,3}$/u.test(e) && latinOnly(e) && !NOT_ENGLISH_NAME.test(e) && !AFF_EN.test(e) && !e.split(/\s+/).some((w) => EN_WORD.has(w.toLowerCase()))) return e;
  return null;
}
function authorsOf(raw) {   // the names on an author line, or null
  if (!raw || raw.length > 90) return null;
  let s = raw.normalize('NFC').replace(/[(（[【][^)）\]】]*[)）\]】]/g, ' ');                            // (Dae-in Kim) (소속) [소속]
  // a mark the font gave a syllable's code, set apart as a word of its own (안요환 빳 공군사관학교: no word is ㄸ ㅃ ㅉ alone)
  s = s.split(/(\s+)/).filter((w) => !(/^[가-힣]$/.test(w) && [4, 8, 13].includes(lead(w)))).join('').replace(/\s+/g, ' ');
  s = s.replace(/^\s*\d{1,3}\)\s*/, '').replace(/^\s*(?:저자|글쓴이|by(?=[\s:：])|authors?(?=[\s:：]))\s*[:：]?\s*/i, '');   // (Author(s): lost its (s) with the brackets)
  // a book's word after the names (홍길동 지음, 洪吉童 著, 홍길동 저: a name's own last syllable stays), "외 3인" for the others,
  // and Jr. kept with its name (JOHN G. ROBERTS, JR.)
  let etal = false;
  s = s.replace(/\s+(?:지음|공저|편저|공편|편역|엮음|옮김|저|편|역)\s*$|\s*(?:編著|共著|著|編|譯)\s*$/, '')
    .replace(/\s+(?:외|外)(?:\s*\d+\s*(?:인|명))?\s*$/, () => { etal = true; return ''; })
    .replace(/,?\s+(Jr|Sr)\.?(?=\s*$|\s*[,*†])/gi, ' $1.')
    .replace(/^\s*([A-Z][A-Za-z]+)\s*,\s*([A-Z][A-Za-z]*-[A-Za-z]+)\s*([*†‡\d]*)\s*$/, '$2 $1$3');   // Hong, Gil-Dong: the surname first
  // Footnote numbers may be detached and interleaved with spaced Korean bylines.
  s = s.replace(/(\d{1,2})\s+\)/g, '$1)');
  if (/^[가-힣\s*†‡\d)]+$/.test(s)) {
    const by = s.replace(/\d{1,2}\)|[*†‡]/g, ' ').trim().replace(/\s+/g, ' ');
    const syllables = by.split(' ');
    if ([6,9,12].includes(syllables.length) && syllables.every(w => /^[가-힣]$/.test(w))) {
      const names = by.replace(/ /g, '').match(/.{3}/g);
      if (names.every(koreanName)) s = names.join('·');
    }
  }
  if (affiliationLine(s)) {   // 이화여자대학교 법학전문대학원 교수 金 大 仁 / 홍길동 서울대학교 교수
    const toks = s.trim().split(/\s+/);
    const aff = toks.map((t) => ROLE.test(t) || AFFIL.test(t));
    // the name at the line's end is no part of the affiliation, though it ends as one does (교수 박지원, 교수 박 지 원: 원);
    // a role is no part of the name (법무법인 태평양 변호사 홍길동: 변호사 홍길동 would read as one, and the line's last role be lost)
    for (let n = Math.min(5, toks.length - 1); n >= 1; n--) {
      const tail = toks.slice(-n);
      if (aff.slice(0, toks.length - n).some(Boolean) && !tail.some((t) => ROLE.test(t)) && oneName(tail.join(' '))) { aff.fill(false, toks.length - n); break; }
    }
    const lastRole = aff.lastIndexOf(true);
    const after = toks.slice(lastRole + 1).join(' ');
    const firstAff = aff.indexOf(true);
    const before = toks.slice(0, Math.max(0, firstAff)).join(' ');
    s = after.replace(/[,，].*$/, '').trim() || before;
    if (!s) return null;
  } else {   // 안요환 공군사관학교**: the name, then where he works — one person's name (홍익법학 홍익대학교 법학연구소 is a
    // journal over its publisher: a word of four syllables is no name here). Nothing but where he works may follow it: in
    // 최근 대법원 판결을 중심으로, 평시 군사법원 체제 전환에 관한 소고 the institution is a title's word
    const toks = s.trim().split(/\s+/), k = toks.findIndex((t, i) => i > 0 && AFFIL_TOKEN.test(t));
    const work = (t) => MARK_ONLY.test(t) || AFFIL_TOKEN.test(t) || AFFIL.test(t.replace(/[*†‡\d)]+$/, '')) || ROLE.test(t);
    const head = k > 0 && toks.slice(k + 1).every(work) ? toks.slice(0, k).join(' ') : '', n = head && oneName(head);
    if (n && !(/^[가-힣]{4,}$/.test(n) && !SURNAMES2.has(n.slice(0, 2)))) s = head;
  }
  let parts = s.split(/\s*(?:[,，·・ㆍ‧･∙⋅/;、&]|\band\b|\s와\s|\s및\s)\s*/).map((p) => p.trim()).filter((p) => p && !MARK_ONLY.test(p));
  // Lim Jibong / Professor of Law, Konkuk University: the name without where he works
  if (parts.length > 1 && s.includes('/') && parts.some((p) => AFF_EN.test(p))) parts = parts.filter((p) => !AFF_EN.test(p));
  if (!parts.length || parts.length > 8) return null;
  const names = [];
  for (const p of parts) { const n = oneName(p); if (!n) return null; names.push(n); }
  if (etal) names.etal = true;
  return names;
}
const AFF_EN = /\b(University|College|Institute|School|Professor|Lecturer|Researcher|Department|Faculty|Ministry|Court)\b/i;
// the author lines after the first (법조: each author on a line of his own, the affiliation before the name), past the lines
// of where they work between them, until a heading or the text; names in the first line's script only (a romanized name
// on the next line is the same author). The block is set close: a line far below the last of it (a book's publisher at the
// foot of its title page: 박영사, 동방문화사) is not in it. A line that says where its author works gives names only after a
// first line of that kind (법조); after a line of names alone it is that author's affiliation (홍 길 동 / 법무법인 화우
// 변호사, 국립 부경대학교 법학과 교수: no 화우, no 국립)
const worksLine = (s) => affiliationLine(s) || INSTITUTION.test(s) || ROLE.test(s);
function nextAuthors(ls, k, names, body) {
  const first = ls[k], ko = /[가-힣]/.test(names[0]), firstWorks = worksLine(first.s);
  for (let j = k + 1, more = 0, prev = first; j < ls.length && more < 4 && names.length < 8; j++) {
    const M = ls[j];
    if (MARK_ONLY.test(M.s)) continue;
    if (M.y - prev.y > Math.max(prev.h, M.h) * 3) break;
    more++;
    if (isHeading(M.s) || (M.s.length > 45 && Math.abs(M.h - body) < 0.8)) break;
    const works = worksLine(M.s);
    const again = Math.abs(M.h - first.h) <= first.h * 0.2 && (firstWorks || !works) ? authorsOf(M.s) : null;
    if (again && again.every((n) => /[가-힣]/.test(n) === ko)) {
      for (const n of again) if (!names.includes(n)) names.push(n);
      if (again.etal) names.etal = true;
      more = 0; prev = M; continue;
    }
    if (!works) break;
    prev = M;
  }
  return names;
}
function findAuthors(ls, from, body, H, korean) {
  // (under a title in Hangul, or in Chinese, the English title comes before the byline, and its last line alone can read as a name — Cloud
  // Computing, Improvement Plans: names in Latin letters count there only when no line of English stands right over them)
  const hangul = ls[from] && /[가-힣㐀-鿿]/.test(ls[from].s);
  let english = false;
  for (let k = from + 1, seen = 0; k < ls.length && seen < 9; k++) {
    const L = ls[k];
    if (L.y > H * 0.72 && !(L.y < H * 0.92 && L.h >= body * 0.95)) break;
    if (MARK_ONLY.test(L.s)) continue;
    seen++;
    if (isHeading(L.s)) break;                                               // 목차 / 요약 came first: no author line
    const names = authorsOf(L.s);
    if (names && !(hangul && english && names.every((n) => !/[가-힣]/.test(n)))) return nextAuthors(ls, k, names, body);
    english = hangulShare(L.s) < 0.1 && /[A-Za-z]{2}/.test(L.s);
    if (names) continue;
    if (isSubtitle(L.s) || (korean && hangulShare(L.s) < 0.3 && L.h >= body)) continue;   // a subtitle, the English title
    if (L.s.length > 45 && Math.abs(L.h - body) < 0.8 && !(korean && hangulShare(L.s) < 0.3)) break;   // the text has begun (not the English title)
  }
  return null;
}
// a byline that says more than the names read from it (page 1's text, the names kept): a translator's or an editor's mark
// (로베르트 알렉시 지음 / 김 대 인 옮김: the one named is no author), or another person named with a role beside them
// (이 영 희 · 박 철 수 (공동연구원), 사회: 이 영 희) — '' when it says no more
export function bylineDoubt(text, names) {
  const ls = String(text || '').split('\n').map((l) => l.trim());
  const i = ls.findIndex((l) => l.length <= 90 && (names || []).some((n) => nameIn(n, l)));
  if (i < 0) return '';
  const block = ls.slice(Math.max(0, i - 1), i + 3).filter((l) => l && l.length <= 90);
  if (block.some((l) => /(?:옮김|번역|편역|엮음|감수|譯|編)\s*[*†‡\d)]*$|[가-힣]\s+(?:역|편)\s*[*†‡\d)]*$|(?:옮긴이|역자|번역자|편자|엮은이)\s*[:：)]/.test(l))) return '옮긴이·엮은이 표시';
  const kept = new Set(names || []);
  for (const l of block) {
    if (!/공동연구원|연구책임자|책임연구원|공동저자|교신저자|공저자|연구보조원|연구진|(?:사회|좌장|토론|발표|발제)(?:자)?\s*[:：]/.test(l)) continue;
    const flat = l.replace(/[(（[][^)）\]]*[)）\]]/g, ' ').replace(/(^|[^가-힣])([가-힣])\s([가-힣])(?:\s([가-힣]))?(?=$|[^가-힣])/g, '$1$2$3$4');
    if (flat.split(/[^가-힣]+/).some((w) => w && !kept.has(w) && koreanName(w))) return '다른 사람도 이름이 있음';
  }
  return '';
}
export const authorText = (names) => (names.length === 1 && !names.etal ? names[0] : names.length === 2 && !names.etal ? names.join('·') : names[0] + ' 외');   // (etal: 홍길동 외 3인)

// ---------------------------------------------------------------- where it was published
// journals whose society is known for certain (the page may not print it)
const JOURNALS = [
  ['공법연구', '한국공법학회'], ['헌법학연구', '한국헌법학회'], ['행정법연구', '행정법이론실무학회'], ['지방자치법연구', '한국지방자치법학회'],
  ['공법학연구', '한국비교공법학회'], ['법조', '법조협회'], ['토지공법연구', '한국토지공법학회'], ['행정법학', '한국행정법학회'],
  ['저스티스', '한국법학원'], ['헌법논총', '헌법재판소'], ['인권과 정의', '대한변호사협회'], ['비교사법', '한국비교사법학회'],
  ['민사법학', '한국민사법학회'], ['형사법연구', '한국형사법학회'], ['환경법연구', '한국환경법학회'], ['경제법연구', '한국경제법학회'],
  ['언론과 법', '한국언론법학회'], ['유럽헌법연구', '유럽헌법학회'], ['미국헌법연구', '미국헌법학회'], ['입법학연구', '한국입법학회'],
  ['법과 정책연구', '한국법정책학회'], ['동북아법연구', '전북대학교 동북아법연구소'], ['경제규제와 법', '서울대학교 공익산업법센터'],
  ['신앙과 학문', '기독교학문연구회'], ['과학기술법연구', '한남대학교 과학기술법연구원'], ['법제', '법제처'], ['사법', '사법발전재단'], ['노동법학', '한국노동법학회'], ['조세법연구', '한국세법학회'],
  ['국제법학회논총', '대한국제법학회'], ['서울대학교 법학', '서울대학교 법학연구소'], ['가천법학', '가천대학교 법학연구소'], ['중앙법학', '중앙법학회'],
  ['민주법학', '민주주의법학연구회'], ['법과정책', '제주대학교 법과정책연구원'], ['선거연구', '중앙선거관리위원회 선거연수원'],
  ['홍익법학', '홍익대학교 법학연구소'], ['명지법학', '명지대학교 법학연구소'], ['원광법학', '원광대학교 법학연구소'], ['강원법학', '강원대학교 비교법학연구소'],
  ['법학논집', null], ['법학연구', null], ['법학논총', null],
];
const squash = (s) => s.replace(/\s+/g, '');
// a title without the footnote marks it was taken with ('문제점47) –배상요건', '중심으로*', '판결*을'), and with the middle dots an old
// record lost ('국가배상？손실보상'). Letters lost the same way ('中？司法', '李？의 法經', '위？어 조각사유') and brackets
// ('？재판의 거부？의') cannot be told: such a title stays as it came.
const NOTE_NO = /(?<=[가-힣\u3400-\u9FFF」』”’])\s?\d{1,2}\)/g, STARS = /(?<=[^\s:：])\s?[*＊†‡∗※]+(?:\s[*＊†‡∗※]+)*(?=$|[^\p{L}\p{N}]|[을를이가은는의에와과로])/gu;
// (제목 – 부제 -: closed with the dash it was opened with)
const ODD_CLOSE = /^((?:(?!\s[-–—―]\s).)+\s([-–—―])\s(?:(?!\s[-–—―]\s).)+)[-–—―]$/u;
export function plainTitle(title) {
  let t = String(title || '');
  if (!/[*＊†‡∗※]\p{Script=Han}/u.test(t)) t = t.replace(STARS, '');
  t = t.replace(ODD_CLOSE, '$1$2');
  if (t.match(NOTE_NO)?.length === 1) t = t.replace(NOTE_NO, (m, i, all) => (all.lastIndexOf('(', i) > all.lastIndexOf(')', i) ? m : ''));   // (two are a list: 1) 및 2))
  // (not before a particle, nor in two letters standing alone but for those of countries: 한·미)
  const lost = /(?<=[가-힣\u3400-\u9FFF])(?<![股中]|(?<=\s|^)[^한미일중남북韓美日中南北](?=？\S(?:\s|$)))？(?=[가-힣\u3400-\u9FFF])(?![의을를은는이가]\s)/g;
  return /[가-힣]/.test(t) && !t.replace(lost, '').includes('？') ? t.replace(lost, '·') : t;
}
// a name as a journal spaces it out ('홍 길 동', '洪 吉 童')
export const closeName = (a) => (/^(?:[가-힣](?: [가-힣]){1,3}|[\u3400-\u9FFF\uF900-\uFAFF](?: [\u3400-\u9FFF\uF900-\uFAFF]){1,3})$/.test(a) ? a.replace(/ /g, '') : a);
// names several universities or societies print a journal under: whose it is ('' when it is another journal, or its record does not say)
export const isShared = (journal) => /^(?:법학(?:연구|논총|논집)|판례연구|비교법학|논문집|사회과학(?:연구|논총|논집))$/.test(squash(hangulize(String(journal || ''))));
export const houseOf = (journal, publisher) => { const p = isShared(journal) ? publisherOf(journal, publisher) : ''; return nameless(p) ? '' : p; };
// (KCI's monthly rows name the institute alone, 법학연구소, and its ISSN: KCI journal pages, as VENUES in _tools/kci_index.py)
const HOUSES = { '1225-2689': '부산대학교 법학연구소', '1226-8879': '연세대학교 법학연구원', '1975-2784': '경상국립대학교 법학연구소', '1598-8937': '전북대학교 부설법학연구소', '1229-2699': '충남대학교 법학연구소',
  '1225-2832': '충북대학교 법학연구소', '1229-6910': '인하대학교 법학연구소', '1225-228X': '한양대학교 법학연구소', '1738-6233': '전남대학교 법학연구소', '1738-1363': '조선대학교 법학연구원',
  '1225-9969': '국민대학교 법학연구소', '1738-3242': '단국대학교 법학연구소', '1975-0005': '숭실대학교 법학연구소' };
export const housed = (row) => (isShared(row.j) && nameless(row.p) && HOUSES[row.sn] ? { ...row, p: HOUSES[row.sn] } : row);
// a journal's name as a page misprints or a reading misreads it: '…범학' (범 for 법: 민주범학) is no word in Korean; the
// halfwidth/katakana middle dots become '·', with no space before it alone (항공우주정책 ·법학회지: KCI's slip)
// A label, a page number, a rule or a month read with it (Source: Harvard Law Review, APRIL · 2494_ 인문사회21 · ❚ 입법과 혁신)
// goes; a person's name read as the journal (Author : Carl Q. Christol) is none
export const fixJournal = (j0) => {
  let j = String(j0 || '').normalize('NFC').trim();
  if (/^(?:Author\(?s?\)?|Authors?|저자)\s*[:：]/i.test(j)) return '';
  j = j.replace(/^(?:Source|Journal|출처|학술지명?|간행물명?)\s*[:：]\s*/i, '')
    .replace(/^\d{1,5}\s*[_|:\-–]\s*(?=\S)/, '')
    .replace(/^[^\p{L}\p{N}「『(（"“]+/u, '').replace(/[^\p{L}\p{N}」』)）.?"”]+$/u, '')
    .replace(/,?\s+(?:(?:January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec|Spring|Summer|Fall|Autumn|Winter)\.?\s*,?\s*)?(?:(?:19|20)\d{2})?\s*$/i, (m) => (/[A-Za-z]|\d{4}/.test(m) ? '' : m))
    .replace(/\s+,/g, ',').trim();
  return j.replace(/범학(?=$|\s|연구|논집|논총)/g, '법학').replace(/[･・ㆍ‧]/g, '·').replace(/\s+·(?=\S)/g, '·');
};
function knownJournal(name) { const k = squash(name); return JOURNALS.find(([j]) => squash(j) === k) || null; }
// 8차: the society of a journal known here for certain ('가천법학' → '가천대학교 법학연구소'), or '' — for a shelf line read
// before the journal was known (the app may fill the society it lacks from it)
export function journalSociety(name) { const k = knownJournal(String(name || '').replace(/[「」『』]/g, '').trim()); return (k && k[1]) || ''; }
// Whose institute publishes a journal: KCI gives the institute alone (법학연구소), which a line or a citation cannot stand on
const AT = new Map([
  ['고려법학', '고려대학교'], ['성균관법학', '성균관대학교'], ['외법논집', '한국외국어대학교'], ['법학논집', '이화여자대학교'], ['이화젠더법학', '이화여자대학교'], ['동아법학', '동아대학교'],
  ['국제거래와 법', '동아대학교'], ['법학논고', '경북대학교'], ['IT와 법연구', '경북대학교'], ['경희법학', '경희대학교'], ['KHU 글로벌기업법무리뷰', '경희대학교'], ['아주법학', '아주대학교'],
  ['일감법학', '건국대학교'], ['일감부동산법학', '건국대학교'], ['법학논문집', '중앙대학교'], ['문화미디어엔터테인먼트법', '중앙대학교'], ['영남법학', '영남대학교'], ['환경법과 정책', '강원대학교'],
  ['비교법연구', '동국대학교'], ['법과 기업 연구', '서강대학교'], ['서강법률논총', '서강대학교'], ['서강법학연구', '서강대학교'], ['의생명과학과법', '원광대학교'], ['과학기술과 법', '충북대학교'],
  ['인권법평론', '전남대학교'], ['국제법무', '제주대학교'], ['Journal of Korean Law', '서울대학교'],
].map(([j, u]) => [squash(j).toLowerCase(), u]));
// (an institute that names no one: 법학연구소, 비교법학연구소, 부설법학연구소)
export const nameless = (s) => /^(?:부설)?(?:비교|국제|공|동북아|과학기술|아시아태평양)?(?:법학?|법률|법과정책|법문화|젠더법학)?연구(?:소|원)$/.test(squash(String(s || '')));
// the society or institute a journal's record names, in the words a citation uses: 사단법인 left out, an institute with its
// university; '' for one that names no one
const plainSociety = (s) => String(s || '').replace(/\(\s*[사재]\s*\)|^\s*[사재]\)|(?:사단|재단)법인/g, ' ').replace(/[⋅･・ㆍ‧∙]/g, '·').replace(/\s+/g, ' ').trim();
export function societyOf(journal, publisher) {
  const known = journalSociety(journal); if (known) return known;
  const p = plainSociety(publisher);
  const u = p && !/대학/.test(p) && AT.get(squash(hangulize(String(journal || ''))).toLowerCase());
  return u ? u + ' ' + p.replace(/^부설\s*/, '') : nameless(p) ? '' : p;
}
// … as a citation names it: an institute alone with its university (『경희법학』, 법학연구소: 경희대학교 법학연구소), any other as it is given, less 사단법인
export const publisherOf = (journal, publisher) => { const p = plainSociety(publisher), s = societyOf(journal, p); return s && (nameless(p) || s.endsWith(' ' + p)) ? s : p; };
// (volumes older than the body the lists name: 서울대학교 법학연구소 has had its name since 1966, 아시아태평양법연구소 took over a journal of others)
const HOUSE_FROM = { '서울대학교 법학': 1967, 'Journal of Korean Law': 2010 };
export const otherHouse = (journal, year) => !!year && +year < HOUSE_FROM[journal];
// how a journal numbers its volumes: 집 (공법연구 제50집 제3호), 권 (헌법학연구 제30권 제1호), or by its issues alone (행정법연구
// 제68호) — as the journals print it (checked on their own pages); '' when it is not known (a name many journals share, 법학논총,
// is none of these).
const unitKey = (s) => hangulize(String(s || '')).replace(/[^0-9A-Za-z가-힣]/g, '').toLowerCase();
const UNITS = new Map([
  ['공법연구', '집'], ['토지공법연구', '집'], ['헌법논총', '집'], ['중앙법학', '집'], ['입법학연구', '집'], ['법과 정책연구', '집'], ['법과 정책', '집'],
  ['국제거래법연구', '집'], ['민사법연구', '집'], ['국제법무', '집'],
  ['헌법학연구', '권'], ['공법학연구', '권'], ['미국헌법연구', '권'], ['세계헌법연구', '권'], ['법조', '권'], ['서울대학교 법학', '권'], ['지방자치법연구', '권'],
  ['환경법연구', '권'], ['한국정당학회보', '권'], ['가천법학', '권'], ['성균관법학', '권'], ['강원법학', '권'], ['경희법학', '권'], ['홍익법학', '권'], ['언론과 법', '권'],
  ['경제규제와 법', '권'], ['비교사법', '권'], ['동북아법연구', '권'], ['입법과 정책', '권'], ['아주법학', '권'], ['이화여자대학교 법학논집', '권'], ['재산법연구', '권'],
  ['영남법학', '권'], ['서울법학', '권'], ['원광법학', '권'], ['인문사회21', '권'], ['서강법률논총', '권'], ['신앙과 학문', '권'], ['명지법학', '권'],
  ['항공우주정책·법학회지', '권'], ['행정판례연구', '권'],
  ['행정법연구', '호'], ['유럽헌법연구', '호'], ['행정법학', '호'], ['사법', '호'], ['저스티스', '호'], ['인권과 정의', '호'], ['동아법학', '호'], ['선거연구', '호'],
  ['민주법학', '호'], ['법제연구', '호'], ['법제', '호'], ['통일과 법률', '호'], ['민사법학', '호'], ['입법과 혁신', '호'], ['인도법논총', '호'], ['일감법학', '호'], ['국제법무연구', '호'],
].map(([j, w]) => [unitKey(j), w]));
// (year: of a number that stands alone. 교정연구 went by its issues alone till 제69호, 2015, and goes by volume since, 제26권 제1호)
// (저스티스: a volume a year until 2001, the running number since)
export const issueUnit = (journal, year = '') => (year && year < 2002 && unitKey(journal) === '저스티스' ? '권' : UNITS.get(unitKey(journal))) || (year && year < 2016 && unitKey(journal) === '교정연구' ? '호' : '');
// KCI files an issue printed as two books under one of them (공법연구 제34집 제4호, 제1권 and 제2권, as '4-2'), and the index
// kept its digits alone (42): the number both books have. (민사법학 제39-1호 and 제39-2호 are two issues)
const ISSUES = new Map([['공법연구|34|42', '4'], ['비교형사법연구|5|21', '2'], ['비교형사법연구|6|21', '2'], ['비교형사법연구|7|22', '2'], ['비교형사법연구|8|12', '1'],
  ['민사법학||391', '39-1'], ['민사법학||392', '39-2'], ['민사법학|55|1', '']]);
export const issueNo = (journal, v, i) => ISSUES.get([journal, v || '', String(i || '').replace(/\D/g, '')].join('|')) ?? (i || '');
// The issues that came out in parts of a journal numbered by issue alone, by their month: a line of the shelf written from the part
// alone (저스티스 제1호, 2025. 2.) is of 제206-1호
const PARTED = { 저스티스: { '2013-02': 134, '2015-02': 146, '2017-02': 158, '2019-02': 170, '2021-02': 182, '2023-02': 194, '2025-02': 206 },
  민사법학: { '2008-12': 43, '2009-06': 45, '2010-06': 49, '2011-06': 54, '2011-09': 55, '2013-06': 63 } };
// … and one written from those numbers as they stood (공법연구 제34집 제42호, 교정연구 제69권 제69호, 제63권), set right
function issueMended(journal, t, date) {
  const alone = /^제(\d+)[권집]$/.exec(t); if (alone && issueUnit(journal, String(date).slice(0, 4)) === '호') return `제${alone[1]}호`;
  const m = /^제(\d+)(?:([권집]) 제(\d+))?호$/.exec(t); if (!m) return t;
  const [, a, unit, b] = m;
  if (unit) return a === b && +a > 12 ? `제${a}호` : `제${a}${unit} 제${issueNo(journal, a, b)}호`;
  const of = date && +a < 4 ? Object.entries(PARTED[journal] || {}).filter(([ym]) => ym.startsWith(String(date).slice(0, 7))) : [];
  if (of.length !== 1) return `제${issueNo(journal, '', a)}호`;
  const n = String(of[0][1]), part = issueNo(journal, n, a);
  return `제${part ? n + '-' + part : n}호`;
}
// 8차: a paper's line that names its journal but no volume or issue (권호 확인 필요): the app marks it from this
export const issuePartial = (info) => !!(info && info.journal && !String(info.issue || '').trim());
function knownJournalAt(line) {   // a line that starts with a known journal's name (a header like 「경제규제와 법(Journal of …)」 or a footer)
  const k = squash(line);
  return JOURNALS.filter(([j, soc]) => soc !== undefined && squash(j).length >= 3 && k.startsWith(squash(j))).sort((a, b) => b[0].length - a[0].length)[0] || null;
}
const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
function dateIn(s0) {
  const s = stripLinks(s0);   // a DOI's digits are no date (…/nec.2025.1.23.003)
  let m = /(\d{4})\s*년\s*(\d{1,2})\s*월(?:\s*(\d{1,2})\s*일)?/.exec(s);
  if (!m) m = /(?:^|[^\d.])(\d{4})\s*\.\s*(\d{1,2})(?:\s*\.\s*(\d{1,2}))?\s*\.?(?!\d)/.exec(s);   // 2021. 4. 30. · (2014. 12) · 2024. 12 115: no period needed after the month
  if (m) return ok(+m[1], +m[2], m[3] ? +m[3] : 0);
  m = /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)[a-z]*\.?\s*,?\s*(\d{4})\b/i.exec(s);
  if (m) return ok(+m[2], MONTHS[m[1].toLowerCase()], 0);
  return null;
  function ok(y, mo, d) { return y >= 1950 && y <= 2100 && mo >= 1 && mo <= 12 ? `${y}-${String(mo).padStart(2, '0')}${d >= 1 && d <= 31 ? '-' + String(d).padStart(2, '0') : ''}` : null; }
}
// the issue printed on a line, in the unit the journal numbers by: 제26권 제1호 · 제52집 제3호 · 제513호 · 통권 제198호 (a
// serial number printed alone is that, never 제198호). 'Vol. N' alone is a volume: written as the journal writes it (제513호
// in a journal numbered by its issues alone, 제N권 or 제N집 where that is known), else as printed (Vol. N) — no unit is guessed
function issueIn(s, journal = '') {
  let m = /제\s*(\d+)\s*([권집])\s*(?:제?\s*(\d+)\s*호)?/.exec(s);
  if (m) return `제${m[1]}${m[2]}${m[3] ? ` 제${m[3]}호` : ''}`;
  m = /제\s*([권집])\s*(?:제\s*)?호\s*(\d+)\s+(\d+)(?!\d)/.exec(s);   // digits set apart from their words (제 권 호9 2: 제9권 제2호)
  if (m) return `제${m[2]}${m[1]} 제${m[3]}호`;
  m = /(?<!통권\s*)(?<!\d)제\s*(\d+)\s*호/.exec(s);
  if (m) return `제${m[1]}호`;
  m = /통권\s*(?:제\s*)?(\d+)\s*호/.exec(s);
  if (m) return `통권 제${m[1]}호`;
  const u = issueUnit(journal);
  m = /[』」]\s*\.?\s*(\d+)\s*\(\s*(\d+)\s*\)/.exec(s) || /Vol\.?\s*(\d+)\s*[.,]?\s*No\.?\s*(\d+)/i.exec(s);   // Vol.19. No.2 too
  if (m) return u === '권' || u === '집' ? `제${m[1]}${u} 제${m[2]}호` : `Vol. ${m[1]}, No. ${m[2]}`;
  m = /Vol\.?\s*(\d+)(?!\d)(?!\s*[.,]?\s*No)/i.exec(s);   // Vol. 513 alone (its digits not cut short: Vol.19. No.2 is no 제1호)
  if (m) return u === '호' ? `제${m[1]}호` : u ? `제${m[1]}${u}` : `Vol. ${m[1]}`;
  return '';
}
function journalIn(s) {
  // a name in brackets right before its volume (「법조」 제71권, 『공법연구』 제48집 제4호) is the journal
  let m = /[『「]([^』」]{2,30})[』」]\s*,?\s*(?:통권\s*)?제\s*\d+\s*[권집호]/.exec(s);
  if (m) return m[1].trim();
  m = /^(?:사단법인\s+)?(.{2,30}?)\s*(?:\(|（)?\s*(?:통권\s*)?제\s*(\d+)\s*([권집호])/.exec(s);
  if (m) {   // what stands before the issue, less what is no name: a rule's other side, page numbers, a year, a publisher in front (❙선거연구❙ 2026년, ∣160∣ 입법학연구)
    const j = cleanName(m[1].replace(/[❙∣│┃|]/g, ' | ')).name.replace(/\s*\(.*$/, '').replace(/[\s,·.]+$/, '').trim();
    const lawNo = m[3] === '호' && m[2].length >= 3 && /(?:법|법률|령|규칙|규정|조례|고시|훈령)$/.test(m[1].trim());   // 법률 제4496호
    if (!/^(제\s*\d|vol|no\b|\d)/i.test(j) && /[가-힣A-Za-z]{2}/.test(j) && !/[「」『』]/.test(j) && !lawNo && nameLike(j)) return j;
  }
  // a running head with the title first and the journal after it (…일고찰/조원용 7 중앙법학 제27집 제4호): the name before its volume
  m = /(?:^|[\s/|·])([가-힣][가-힣·]{1,14})\s*(?:통권\s*)?제\s*\d+\s*[권집]/.exec(s);
  if (m && !/^(?:법률|대통령령|조례|규칙|헌법|동법|같은법)$/.test(m[1])) return m[1];
  // a name in brackets anywhere else — but not a law's name inside a title (이른바 「개식용종식법」에 관한 …)
  m = /[『「]([^』」]{2,30})[』」]/.exec(s);
  if (m && !/(?:법|법률|령|규칙|조약|협정)$/.test(m[1].replace(/\s+/g, '')) && nameLike(m[1].trim())) return m[1].trim();
  return '';
}
// words that are no journal's name: a sentence's (조사 between words, quotes), or a law's name (행정규제기본법 제 조, 군정법령,
// 운영규정) — unless they are a journal's above (비교사법)
function nameLike(j) {
  if (knownJournal(j)) return true;
  return plausibleName(j) && !j.split(/\s+/).some((w) => /^[가-힣]{2,}(?:법|법률|령|규칙|규정|조례|고시|훈령)$/.test(w));
}
function societyIn(s) {
  const m = /(?:사단법인|\(사\)|（사）)?\s*([가-힣][가-힣·\s]{1,24}?(?:학회|협회|연구회|연구소|연구원|센터|법원|재판소))(?=\s|$|\d|[,.])/.exec(s);
  return m && !/(대학원|법학전문)/.test(m[1]) ? m[1].replace(/\s+/g, ' ').trim() : '';
}
// a line that cites a titled work — 음선필, “선거관리위원회의 헌법상 지위와 역할”, 『홍익법학』 … — not this paper's own (a 'how
// to cite' line naming this paper's own title is its own)
const QUOTED = /[“"]([^”"]{2,})[”"]\s*[,，.]|[”"]\s*[,，]\s*[『《]/;
function citesOther(s, own = '') {
  const m = QUOTED.exec(String(s || ''));
  if (!m) return false;
  if (own && m[1]) { const a = nameKey(m[1]), b = nameKey(own); if (a.length >= 6 && (b.includes(a) || a.includes(b))) return false; }
  return true;
}
// the years the works a paper cites bear, one for each citation, newest first: a year is taken only where a citation sets it —
// after its title (”, 』), as ', 2023' or '(2023. 9.)' closing that citation — and, where a citation gives one in parentheses
// (Rev. 2019, 2025 (2012)), only that one. Never a plan's or a target's years ((2018~2022), 2027년까지), a page range
// (pp. 2010-2021), a case's serial (95다2025), a pin cite (Rev. 2057), a year still to come, or a forthcoming work's.
const YEAR_AT = /(^|[\s(,，』”"])((?:19|20)\d{2})(?=\s*(?:\.\s*\d{1,2}\s*\.?\s*(?:\d{1,2}\s*\.?)?)?\s*(?:[),.，;]|면|쪽|$))/g;
function segYear(seg, now) {
  const k = Math.max(seg.lastIndexOf('”'), seg.lastIndexOf('』'), seg.lastIndexOf('"'));
  if (k < 0) return 0;
  const tail = seg.slice(k + 1);
  if (/forthcoming|in press|게재\s*예정|출간\s*예정|근간|시행/i.test(tail)) return 0;
  const ys = [];
  let m;
  YEAR_AT.lastIndex = 0;
  while ((m = YEAR_AT.exec(tail))) {
    const at = m.index + m[1].length, y = +m[2], before = tail.slice(0, at), after = tail.slice(at + 4);
    if (y > now + 1) continue;
    if (/(?:pp?\.|at|[A-Za-z]\.)\s*$/.test(before) || /\d\s*[-–~]\s*$/.test(before)) continue;   // a page, a pin cite, a range's end
    if (/^\s*[-–~]\s*\d/.test(after) || /^\s*년\s*(?:까지|부터|도|에)/.test(after)) continue;   // a range's start, a target year
    const paren = /\(\s*(?:[^()]*?[,，]\s*)?$/.test(before) && /^[^()]*\)/.test(after);
    ys.push({ y, paren });
  }
  if (!ys.length) return 0;
  const p = ys.filter((x) => x.paren);
  return (p.length ? p[p.length - 1] : ys[ys.length - 1]).y;
}
export function citedYears(texts) {
  const now = new Date().getFullYear(), out = [];
  for (const t of texts || []) for (const line of String(t || '').split('\n')) {
    if (!/[”"』]/.test(line)) continue;
    for (const seg of line.split(/;|；|(?:^|\s)\d{1,3}\)\s/)) { const y = segYear(seg, now); if (y) out.push(y); }
  }
  return out.sort((a, b) => b - a);
}
// a line dated py that the citations refute: two citations newer than the year after it, or one at least four years newer
export const refutedBy = (ys, py) => !!py && !!ys && ((ys[0] || 0) > py + 3 || (ys[1] || 0) > py + 1);
function infoFrom(ls, H, titleY, more = [], own = '') {   // the header (above the title) and the foot of page 1, then the running heads of page 2
  // (a numbered footnote at the page's foot, its wrapped lines too, cites another work: 1) 이성환 외, …연구, 한국 / 입법학회,
  // 2009. 8, 1면 — that society and date are the cited report's, not this paper's. A footnote in its own small letters goes on
  // for as many lines as it runs — 박진우, “…”, 『가천법학』 …; 음선필, “…”, 『홍익법학』 제16권 제1호 (2015. 2.) on its eighth line
  // is still the footnote's — and any line that cites a titled work (“…”, 『…』) is another work's, not this paper's own)
  const fn = new Set();
  let run = 0, fh = 0;
  // (the run ends at a gap wider than its lines' own spacing, at an author's note (** …교수, (e-mail: …)), and at a line that is
  // on its own a journal's foot citing nothing — 홍익법학 제16권 제1호(2015. 2.) 225-260 — which stays the paper's)
  let step = 0;
  ls.forEach((L, i) => {
    const starts = /^\s*\d{1,3}\)\s*\S/.test(L.s), prev = i ? ls[i - 1].s : '', gap = i ? L.y - ls[i - 1].y : 0;
    const foot = !citesOther(L.s, own) && !/[『「“"]/.test(L.s) && (!!knownJournalAt(L.s) || (!!journalIn(L.s) && !!issueIn(L.s)));
    if (starts) { run = 3; fh = L.h || 0; step = 0; }
    else if (run > 0 && prev && !/[.!?」』]\s*$/.test(prev) && gap >= -1 && gap <= (step ? step * 1.5 : 2.2 * (fh || L.h || 8)) && !/^\s*(?:\*|\(?\s*e-?mail)/i.test(L.s) && !foot) {
      run = fh && L.h && L.h <= fh * 1.12 ? 3 : run - 1; if (gap > 1) step = gap;
    } else run = 0;
    if (starts || run > 0 || citesOther(L.s, own)) fn.add(L);
  });
  const head = ls.filter((L) => L.y < (titleY != null ? titleY : H * 0.25) || (L.y > H * 0.9 && !fn.has(L))).concat(more);
  const info = { journal: '', society: '', issue: '', date: '' };
  for (const L of head) {
    // a page number at either end of a running head (not the number of Vol. 513 or of 제 권 호9 2)
    const s = hangulize(L.s).replace(/제\s*호\s*(\d+)/g, '제$1호').replace(/[０-９]/g, (d) => String.fromCharCode(d.charCodeAt(0) - 0xFEE0))
      .replace(/^\s*[-–]?\s*\d{1,4}\s*[-–|]?\s+(?=\D)/, '').replace(/(\S*)\s+[-–|]?\s*\d{1,4}\s*[-–]?\s*$/, (m, w) => (/(?:^|[^a-z])(?:vol|no)\.?$|^[제호권집]\d*$|^(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?,?$/i.test(w) ? m : w));   // (nor the year of June 2022)
    if (!info.journal) {
      const kj = knownJournalAt(s);
      const j = kj ? kj[0] : journalIn(s);
      if (j && letters(j) >= 2 && !isHeading(j)) { info.journal = j; info.issue = issueIn(s, j) || info.issue; }
    }
    if (!info.issue) info.issue = issueIn(s, info.journal);
    if (!info.society) info.society = societyIn(s);
    if (!info.date) info.date = dateIn(notPubDates(s)) || '';   // (when it was sent, reviewed or accepted is cut out of the line)
  }
  info.printedSociety = info.society;   // (as printed: the table's below is no witness of the page)
  if (info.journal) {
    const k = knownJournal(info.journal);
    if (k) { info.journal = k[0]; if (k[1]) info.society = k[1]; }
    else if (info.journal.endsWith(info.society)) info.society = '';
  }
  return info.journal || info.date ? info : null;
}

// ---------------------------------------------------------------- one page, a cover
// a footnote's list of works at a page's foot (…, 「…」, 법학논집 제3권 1호, 1986; …): a year set against a semicolon, or a 「 『
// opened and not closed on the line — no running head is written so (a scan's foot read as the journal 비포또바에 제3권 제1호)
const citeList = (s) => /(?:19|20)\d{2}\s*[;；]|[;；]\s*\S[^;；]*(?:19|20)\d{2}\s*[;；,.]/.test(s) || /[「『][^」』]*$/.test(s);
const runningHeads = (pg) => {   // the lines at the top and foot of a page; a running head set a little lower counts too when it carries its page number
  if (!pg) return [];
  const H = pg.H || 842;
  // (a footnote set low on the page — 3) 헌법재판소 2025. 2. 27. 선고 2023헌라5 결정 — is no running foot: that court and date are
  // the decision's, not the journal's)
  return lines(pg).filter((L) => (L.y < H * 0.08 || L.y > H * 0.92 || (L.y < H * 0.14 && L.s.length <= 60 && /^\s*\d{1,4}\s|\s\d{1,4}\s*$/.test(L.s)))
    && !/^\s*\d{1,3}\)\s*\S/.test(L.s) && !citeList(L.s) && !/(?:선고|자)\s*\d{2,4}\s*[가-힣]{1,3}\s*\d+|\d{4}\s*[가-힣]{1,3}\d+\s*(?:결정|판결)|(?:결정|판결)\s*[.등]*\s*$/.test(L.s));
};
// a subtitle in one line, closed with the dash it was opened with: - 외국의 제도를 중심으로 -
const DASHED = /^([-–—―－])\s*\S.{3,88}\1$/;
function fromArticle(pg, next) {
  const ls = lines(pg);
  if (!ls.length) return null;
  const all = ls.map((L) => L.s).join(' ');
  const H = pg.H || 842;
  // a thesis's cover says so in a line of its own (박사학위논문, 지도교수 …, A Dissertation); a paper's note that it grew out of
  // one (본 연구는 … 학위논문의 일부를 …) is no cover
  if (ls.some((L) => L.y < H * 0.8 && thesisLine(L.s))) return { thesis: true, info: infoFrom(ls, H, null, runningHeads(next).filter((L) => !citesOther(L.s))) };
  const big = ls.filter((L) => L.y < H * 0.62 && letters(L.s) >= 4).reduce((a, b) => (!a || b.h > a.h + 0.4 ? b : a), null);
  const korean = hangulShare(all) >= 0.3 || !!big && hangulShare(big.s) >= 0.5;   // a Korean title over an English title and abstract
  // the size of the text; a title page alone (법제: its title, subtitle and author, nothing else) has none, so the usual one
  const body = all.length < 200 ? Math.min(bodySize(ls), 10.5) : bodySize(ls);
  let t = pickTitle(ls, body, H, korean);
  let authors = t ? findAuthors(ls, t.end, body, H, korean) : null;
  if (!authors) { const a = titleAboveAuthors(ls, body, H, korean); if (a) { t = a.t; authors = a.authors; } }
  if (!authors && !korean) { const a = capsTitle(ls, H); if (a) { t = a.t; authors = a.authors; } }
  const info = infoFrom(ls, H, t ? t.y : null, runningHeads(next).filter((L) => !citesOther(L.s, t && t.title)), t && t.title);
  if (!t) return { info };
  const sub = ls[t.end + 1], below = !!sub && sub.h >= body && sub.y - ls[t.end].y <= 2.6 * ls[t.end].h;
  const subtitle = authors && !t.rival && below && DASHED.test(sub.s) && letters(sub.s) >= 4 && !misread(sub.s) ? sub.s : '';
  return { title: t.title, subtitle, misread: t.misread, rival: t.rival || '', authors, info };
}
// (a cover's line: 법학박사 학위논문, 지도교수 김 은 수, A Dissertation submitted to …; not a note's sentence that mentions one:
// * 이 글은 필자의 박사학위논문 …)
const thesisLine = (s) => {
  const t = hangulize(s).trim();
  if (/^지도\s*교수/.test(t)) return t.length <= 40;
  if (/^A\s+(?:Dissertation|Thesis)\s+(?:submitted|presented)\b/i.test(t)) return true;
  if (t.length > 40 || /^[*†‡\d]|[은는을를의]\s/.test(t)) return false;
  return /(?:석사|박사)?\s*학위\s*(?:청구\s*)?논문$|^(?:A\s+)?(?:Doctoral\s+|Master'?s\s+)?(?:Dissertation|Thesis)\b/i.test(t);
};
// a paper in English whose title is set in capitals no larger than its text (JUDICIAL REVIEW OF …: / Bree Huntley*; or the
// author first, SANDY STEEL / LIABILITY AND FAULT IN …): the capitals' block and the name next to it, in the upper page
function capsTitle(ls, H) {
  const up = ls.filter((L) => L.y < H * 0.4);
  const caps = (L) => letters(L.s) >= 6 && !/[a-z]/.test(L.s) && /[A-Z]{3}/.test(L.s) && !META_LINE.test(L.s) && !isHeading(L.s) && !authorsOf(L.s);
  for (let k = 0; k < up.length; k++) {
    if (!caps(up[k])) continue;
    let z = k; while (z + 1 < up.length && caps(up[z + 1]) && up[z + 1].y - up[z].y < up[z].h * 2.2) z++;
    const title = cleanTitle(up.slice(k, z + 1).map((L) => L.s).join(' '));
    if (letters(title) < 8) continue;
    const near = [up[z + 1], up[k - 1]].filter((L) => L && Math.abs(L.y - (L === up[z + 1] ? up[z].y : up[k].y)) < up[k].h * 4.5);
    for (const L of near) { const a = authorsOf(L.s); if (a && a.every((n) => !/[가-힣]/.test(n))) return { t: { title, end: Math.max(z, ls.indexOf(L)), y: up[k].y }, authors: a }; }
  }
  return null;
}
function titleAboveAuthors(ls, body, H, korean) {   // the first author line in the upper page, and the title just above it
  for (let k = 1; k < ls.length && ls[k].y < H * 0.6; k++) {
    if (isHeading(ls[k].s) || (ls[k].s.length > 45 && Math.abs(ls[k].h - body) < 0.8 && !(korean && hangulShare(ls[k].s) < 0.3))) break;   // the text has begun
    if (MARK_ONLY.test(ls[k].s) || ls[k].h < body * 0.95) continue;
    const names = authorsOf(ls[k].s);
    if (!names) continue;
    const t = pickTitle(ls.slice(0, k), body, H, korean);
    // (the last line of the English title under a Chinese or a Korean one: … under the / Civil Code)
    if (t && /[가-힣㐀-鿿]/.test(t.title) && names.every((n) => !/[가-힣]/.test(n)) && hangulShare(ls[k - 1].s) < 0.1 && /[A-Za-z]{2}/.test(ls[k - 1].s)) continue;
    return t ? { t, authors: nextAuthors(ls, k, names, body) } : null;
  }
  return null;
}
function fromCover(pg) {
  const ls = lines(pg);
  const val = (re) => { for (let k = 0; k < ls.length; k++) { const m = re.exec(ls[k].s); if (m) { const v = ls[k].s.slice(m[0].length).trim(); return v || (ls[k + 1] ? ls[k + 1].s : ''); } } return ''; };
  const title = val(/^\s*[[【]?\s*(논문명|논문\s*제목|제목|Title)\s*[\]】]?\s*[:：]?\s*/);
  const authors = authorsOf(val(/^\s*[[【]?\s*(저자명?|저\s*자|Authors?)\s*[\]】]?\s*[:：]?\s*/));
  const journal = val(/^\s*[[【]?\s*(학술지명?|간행물명?|저널명?|Journal)\s*[\]】]?\s*[:：]?\s*/);
  const society = val(/^\s*[[【]?\s*(발행기관|발행처|학회명?|Publisher)\s*[\]】]?\s*[:：]?\s*/);
  const vol = val(/^\s*[[【]?\s*(권호사항|권호|Vol)\s*[\]】]?\s*[:：]?\s*/);
  const info = journal ? { journal: hangulize(journal).replace(/[「」『』]/g, '').trim(), society: society.replace(/^\(?사\)?\s*/, '').trim(), issue: issueIn(hangulize(vol), journal) || (/(\d+)\D+(\d+)/.test(vol) && /^[권집]$/.test(issueUnit(journal)) ? vol.replace(/^.*?(\d+)\D+(\d+).*$/, `제$1${issueUnit(journal)} 제$2호`) : ''), date: dateIn(vol) || dateIn(ls.map((L) => L.s).join(' ')) || '' } : null;
  if (info) { const k = knownJournal(info.journal); if (k) { info.journal = k[0]; if (k[1]) info.society = k[1]; } }
  return { title: title ? cleanTitle(title) : '', authors, info };
}
// a database's cover (DBpia, KCI …), read by its labels: three of these words make one
const LABEL_WORDS = ['논문명', '저자', '발행기관', '발행처', '학술지', '수록', '권호', 'DBpia', 'dbpia', 'KCI', '이용일', '이용정보', '자료유형', '출처', 'URL', '누리미디어'];
const isCover = (pg) => { const t = lines(pg).map((L) => L.s).join('\n'); return LABEL_WORDS.filter((k) => t.includes(k)).length >= 3; };
// … and the notices put before a paper (KJCI's copyright notice, earticle's download sheet). A cover or a notice, a title
// page alone (법제: its title and author, then a blank page) and a blank page are passed over when the citation is read; a
// notice is not read for a title (its words are no labels). ("earticle" alone is on every page of its PDFs: its notice's words)
// (JSTOR's and Taylor & Francis's covers too: their words, with no part of the paper)
const COVER_WORDS = [...LABEL_WORDS, '저작권 정책', 'KJCI', '셀프아카이빙', 'earticle에서 제공', '학술교육원', 'To cite this article',
  'Stable URL', 'jstor.org', 'JSTOR is a not-for-profit', 'To link to this article', 'Submit your article to this journal', 'Full Terms & Conditions'];
const noticeWords = (ls) => { const t = ls.map((L) => L.s).join('\n'), sq = t.replace(/\s+/g, ''); return COVER_WORDS.filter((k) => t.includes(k) || sq.includes(k.replace(/\s+/g, ''))).length >= 3; };
function notPaper(pg) {
  const ls = lines(pg);
  if (!ls.length || noticeWords(ls)) return true;
  return ls.length <= 6 && !/\d/.test(ls.map((L) => L.s).join('\n'));   // no number on it, so no citation either
}

// ---------------------------------------------------------------- where it was published, as the paper prints it
// cite.js over every line of the paper's first pages (page 1's header and foot, the running heads after it, wherever they sit)
// (the journals above are known too, KCI's list or not: a name ending in 법 — 경제규제와 법 — is else taken for a law's)
const JOURNAL_KEYS = new Set(JOURNALS.map(([j]) => nameKey(j)));
function printedOn(pages, known) {
  try {
    const use = pages.filter((pg) => pg && pg.items && !notPaper(pg)).slice(0, 5);
    if (!use.length) return null;
    const kn = { has: (k) => JOURNAL_KEYS.has(k) || (!!known && known.has(k)) };
    const c = printedCitation(use.map((pg) => lines(pg).map((L) => L.s).join('\n')), { known: kn, hangulize });
    return c.found ? c : null;
  } catch (e) { return null; }
}
// what the position reading gave (info), with the printed citation over it: its journal, its issue, its date — but a year
// alone gives way to that year with its month, read on the page's head
function withPrinted(info, c) {
  if (!c) return info;
  const out = { ...info };
  const k = knownJournal(c.journal), was = knownJournal(info.journal);
  out.journal = k ? k[0] : c.journal;
  const same = !!info.journal && nameKey(was ? was[0] : info.journal) === nameKey(out.journal);
  out.issue = citeIssue(c, issueUnit) || (same ? info.issue : '');
  const d = dateText(c.date), had = String(info.date || '');
  out.date = !d ? had : d.length === 4 && had.startsWith(d + '-') ? had : d;
  if (!same && was && was[1] && out.society === was[1]) out.society = '';   // (the society of the journal it took for this one)
  if (k && k[1]) out.society = k[1];
  else if (c.society) out.society = c.society;
  if (out.society && out.journal.endsWith(out.society)) out.society = '';
  return out;
}

// ---------------------------------------------------------------- papers in other languages: their publishers' covers and heads
// A paper in English (or another language in Latin letters) is cited as its journal prints itself: the journal's own name,
// 'Vol. 12, No. 1' (no 제12권 제1호), the month and year of the issue — never the day it was downloaded or put online.
const MONTH_RE = '(?:January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)';
const monthOf = (w) => MONTHS[String(w || '').slice(0, 3).toLowerCase()] || 0;
const ym = (y, mo) => (y ? `${y}${mo ? '-' + String(mo).padStart(2, '0') : ''}` : '');
const latinOnly = (s) => /[A-Za-z]/.test(String(s || '')) && !/[가-힣㐀-鿿豈-﫿]/.test(String(s || ''));
// a journal's name as a running head sets it (STANFORD LAW REVIEW, SN Soc Sci): ordinary capitals; a few abbreviations written out
const ABBR = new Map([['sn soc sci', 'SN Social Sciences'], ['ejil', 'European Journal of International Law'], ['clj', 'The Cambridge Law Journal']]);
function foreignJournal(s) {
  let j = String(s || '').replace(/\s+/g, ' ').replace(/^[\s,.;:–—-]+|[\s,.;:–—-]+$/g, '').trim();
  if (ABBR.has(j.toLowerCase())) return ABBR.get(j.toLowerCase());
  if (!/^[A-Z]/.test(j) || j.length < 4 || j.length > 90 || !latinOnly(j) || /\d{3}|https?:|doi|©|ISSN|\bpp\b/i.test(j)) return '';
  return titleCase(j);
}
// 'Vol. 12, No. 1' — the volume and issue of a journal not in Korean (제12권 제1호, as read or as a library gave it, said so)
export function issueStyle(journal, issue, date = '') {
  const t = issueMended(journal, String(issue || '').trim(), date);
  if (!t || !latinOnly(journal) || !/제\s*\d/.test(t)) return t;
  const v = /제\s*(\d+)\s*[권집]/.exec(t), n = /제\s*(\d+)\s*호/.exec(t.replace(/\(\s*통권[^)]*\)/, ''));
  return [v && `Vol. ${v[1]}`, n && `No. ${n[1]}`].filter(Boolean).join(', ');
}
const volNo = (v, n) => [v && `Vol. ${v}`, n && `No. ${n}`].filter(Boolean).join(', ');
// a running head or a publisher's head line → { journal, issue, date } (any may be ''), or null
function foreignHeadLine(s0) {
  const s = String(s0 || '').replace(/\s+/g, ' ').trim();
  let m;
  // Statute Law Review, 2017, Vol. 38, No. 2, 125–132 · Statute Law Review, 2024, 45, hmae040
  if ((m = /^(.{4,80}?),\s*((?:19|20)\d{2}),\s*Vol\.?\s*(\d+),\s*No\.?\s*(\d+)\b/i.exec(s))) return { journal: m[1], issue: volNo(m[3], m[4]), date: m[2] };
  if ((m = /^(.{4,80}?),\s*((?:19|20)\d{2}),\s*(\d{1,3}),\s*[a-z]{2,6}\d{2,}\b/i.exec(s))) return { journal: m[1], issue: volNo(m[3]), date: m[2] };
  // Cambridge Law Journal, 81(1), March 2022, pp. 28–49
  if ((m = new RegExp(`^(.{4,80}?),\\s*(\\d{1,3})\\s*\\((\\d{1,3})\\),\\s*(?:(${MONTH_RE})\\.?\\s+)?((?:19|20)\\d{2})\\b`, 'i').exec(s))) return { journal: m[1], issue: volNo(m[2], m[3]), date: ym(m[5], monthOf(m[4])) };
  // The European Journal of International Law Vol. 29 no. 1
  if ((m = /^(.{4,80}?)\s+Vol\.?\s*(\d{1,3})\s*,?\s*(?:no\.?|issue)\s*(\d{1,3})$/i.exec(s))) return { journal: m[1], issue: volNo(m[2], m[3]), date: '' };
  // Advances in Space Research 67 (2021) 3785–3792 · International Review of Law & Economics 88 (2026) 106349
  if ((m = /^(.{4,80}?)\s+(\d{1,3})\s+\(((?:19|20)\d{2})\)\s+\d{1,7}(?:\s*[–-]\s*\d{1,7})?$/.exec(s))) return { journal: m[1], issue: volNo(m[2]), date: m[3] };
  // Law and Philosophy (2026) 45: 139–155 · SN Soc Sci (2021) 1:54
  if ((m = /^(.{2,80}?)\s+\(((?:19|20)\d{2})\)\s+(\d{1,3})\s*:\s*\d{1,5}(?:\s*[–-]\s*\d{1,5})?\b/.exec(s))) return { journal: m[1], issue: volNo(m[3]), date: m[2] };
  // 1000 STANFORD LAW REVIEW [Vol. 67:999 · 792 New Zealand Universities Law Review Vol 26
  if ((m = /^\d{1,5}\s+(.{4,80}?)\s+\[?Vol\.?\s*(\d{1,3})(?::\d+)?$/i.exec(s))) return { journal: m[1], issue: volNo(m[2]), date: '' };
  if ((m = /^(.{4,80}?)\s+\[?Vol\.?\s*(\d{1,3}):\d+\s+\d{1,5}$/i.exec(s))) return { journal: m[1], issue: volNo(m[2]), date: '' };
  return null;
}
// the month and year a running head gives an issue (May 2015] INSIDE AGENCY … 1001 · December 2015)
function headMonth(s) {
  const m = new RegExp(`^(?:\\d{1,5}\\s+)?(${MONTH_RE})\\.?\\s+((?:19|20)\\d{2})\\]?(?:\\s|$)`, 'i').exec(String(s || '').trim());
  return m ? ym(m[2], monthOf(m[1])) : '';
}
function foreignHead(p1, more) {
  const H = (p1 && p1.H) || 842;
  const top = lines(p1).filter((L) => L.y < H * 0.16);
  // (a running head set in pieces — 1000 | STANFORD LAW REVIEW | [Vol. 67:999 — is read as one line too)
  const rowsOf = (ls) => { const out = []; for (const L of ls) { const R = out.find((x) => Math.abs(x.y - L.y) < 2); if (R) R.s += ' ' + L.s; else out.push({ y: L.y, s: L.s }); } return out.filter((R) => !ls.some((L) => L.s === R.s)); };
  const edge = (pg) => { const h = pg.H || 842; return lines(pg).filter((L) => L.y < h * 0.11 || L.y > h * 0.93); };
  const nexts = (more || []).filter(Boolean).slice(0, 3);
  const heads = top.concat(...nexts.map(edge), rowsOf(top), ...nexts.map((pg) => rowsOf(edge(pg))));
  let got = null, month = '';
  for (const L of heads) {
    const h = !got && foreignHeadLine(L.s);
    if (h) { const j = foreignJournal(h.journal); if (j) got = { ...h, journal: j }; }
    if (!month) month = headMonth(L.s);
  }
  if (!got) return null;
  if (month && (!got.date || month.startsWith(got.date))) got.date = month;
  if (!got.date) { const c = top.map((L) => /©\s*(?:The\s+Author\(s\),?\s*)?((?:19|20)\d{2})/.exec(L.s)).find(Boolean); if (c) got.date = c[1]; }
  return { journal: got.journal, society: '', issue: got.issue, date: got.date };
}
// JSTOR's cover: the title, Author(s): …, Source: Journal, Vol. N, No. M (Mon., Year), pp. …, Published by: …, Stable URL
const isJstor = (ls) => { const t = ls.map((L) => L.s).join('\n'); return /Stable URL/i.test(t) && /jstor/i.test(t) && /^Source\s*:/im.test(t); };
function fromJstor(pg) {
  const ls = lines(pg);
  if (!isJstor(ls)) return null;
  const at = (re) => ls.findIndex((L) => re.test(L.s));
  const iA = at(/^Author\(?s?\)?\s*:/i), iS = at(/^Source\s*:/i), iP = at(/^(?:Published by|Stable URL)\s*:/i);
  const first = iA >= 0 ? iA : iS;
  const title = cleanTitle(ls.slice(0, first).map((L) => L.s).join(' '));
  const authors = iA >= 0 ? authorsOf(ls.slice(iA, iS > iA ? iS : iA + 1).map((L) => L.s).join(' ').replace(/^Author\(?s?\)?\s*:\s*/i, '')) : null;
  const src = ls.slice(iS, iP > iS ? iP : iS + 2).map((L) => L.s).join(' ').replace(/^Source\s*:\s*/i, '').replace(/\s+/g, ' ');
  const m = /^(.+?)\s*,\s*(?:[^,]*?,\s*)?Vol\.\s*(\d+)\s*,\s*No\.\s*(\d+)\s*\(([^)]*)\)/i.exec(src);
  const pub = iP >= 0 && /^Published by/i.test(ls[iP].s) ? ls[iP].s.replace(/^Published by\s*:\s*/i, '').trim() : '';
  let info = null;
  if (m) {
    const y = /((?:19|20)\d{2})/.exec(m[4]), mo = new RegExp(MONTH_RE, 'i').exec(m[4]);
    info = { journal: foreignJournal(m[1].replace(/,\s*(?:Spring|Summer|Fall|Autumn|Winter|[A-Z]+)\s*$/i, '')) || m[1].trim(), society: /University Press|Elsevier|Wiley|Springer|Taylor|Routledge|Sage|JSTOR/i.test(pub) ? '' : pub, issue: volNo(m[2], m[3]), date: y ? ym(y[1], mo ? monthOf(mo[0]) : 0) : '' };
  }
  return { title: letters(title) >= 4 ? title : '', authors, info, jstor: true };
}
// Taylor & Francis's cover: the journal on top, To cite this article: Author (Year) Title, Journal, 18:2, 1-31, DOI …
function fromTandf(pg) {
  const ls = lines(pg), H = pg.H || 842;
  const all = ls.map((L) => L.s).join(' ').replace(/\s+/g, ' ');
  const at = all.search(/To cite this article\s*:/i);
  if (at < 0) return null;
  const head = ls.find((L) => L.y < H * 0.12 && letters(L.s) >= 4);
  const j = head ? head.s.trim() : '';
  const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const cite = all.slice(at).replace(/^To cite this article\s*:\s*/i, '').slice(0, 700);
  const m = j && new RegExp(`^(.{1,160}?)\\s*\\(((?:19|20)\\d{2})\\)\\s*(.{4,400}?),\\s*${esc(j)}\\s*,\\s*(\\d+)\\s*:\\s*(\\d+)\\s*,`, 'i').exec(cite);
  if (!m) return null;
  return { title: cleanTitle(m[3]), authors: authorsOf(m[1].replace(/\s*&\s*/g, ', ')), info: { journal: j, society: '', issue: volNo(m[4], m[5]), date: m[2] } };
}
// ProQuest's document: the title set large, the authors 'Spicer, Michael W; Terry, Larry D' (said twice), 'ProQuest document
// link'; where it was published in the details at its end (Publication title: …; Volume: …; Issue: …; Publication date: …)
function fromProquest(pages) {
  const ls = lines(pages[0]);
  const k = ls.findIndex((L) => /ProQuest document link/i.test(L.s));
  if (k < 1) return null;
  const a = k - 1, by = ls[a].s.replace(/\s+\.\s+.*$/, '');
  const names = by.split(/\s*;\s*/).map((x) => { const m = /^([A-Z][\p{L}'’-]+),\s*([\p{L}][\p{L}.'’ -]*?)\.?$/u.exec(x.trim()); return m ? oneName(`${m[2].replace(/\b([A-Z])(?=\s|$)/g, '$1.')} ${m[1]}`) : null; });
  const tl = ls.slice(0, a).filter((L) => L.h >= ls[a].h * 1.3);
  const title = cleanTitle(tl.map((L) => L.s).join(' '));
  // (the details run over the last pages, each label and its value set apart in two columns: read row by row)
  const rows = (pg) => { const out = []; for (const L of lines(pg)) { const R = out.find((x) => Math.abs(x.y - L.y) < 2); if (R) R.s += ' ' + L.s; else out.push({ y: L.y, s: L.s }); } return out.map((R) => R.s); };
  const t = pages.slice(1).map((pg) => rows(pg).join('\n')).join('\n');
  const f = (lab) => { const m = new RegExp(`^${lab}\\s*:\\s*(.+)$`, 'im').exec(t); return m ? m[1].trim() : ''; };
  const j = f('Publication title');
  let info = null;
  if (j) {
    const d = f('Publication date'), y = /((?:19|20)\d{2})/.exec(d || f('Publication year')), mo = new RegExp(MONTH_RE, 'i').exec(d);
    info = { journal: j.replace(/;.*$/, '').trim(), society: '', issue: volNo(f('Volume').replace(/\D+/g, ''), f('Issue').replace(/\D+/g, '')), date: y ? ym(y[1], mo ? monthOf(mo[0]) : 0) : '' };
  }
  return { title: letters(title) >= 4 ? title : '', authors: names.length && names.every(Boolean) ? names : null, info };
}
// a paper in another language from a Korean journal gives its author's name in Hangul under its Korean title (국문초록, a
// Korean abstract: 독일 기본법상 무과실 책임의 법리에 관한 소고 / 구 형 근) — the name the shelf writes (Hyungkeun Gu is 구형근)
export function koreanByline(texts) {
  for (const t of texts || []) {
    const ls = String(t || '').split('\n').map((x) => x.replace(/[\u0000\s]+/g, ' ').trim()).filter(Boolean);
    for (let i = 1; i < ls.length; i++) {
      const n = /^([가-힣](?:\s?[가-힣]){1,3})\s*[*＊†]*$/.exec(ls[i]);
      if (!n) continue;
      const name = personName(n[1]);
      if (!name || !koreanName(name)) continue;
      const j = /^[*＊†\d)\s]{1,4}$/.test(ls[i - 1]) && i >= 2 ? i - 2 : i - 1;   // (a footnote mark set on a line of its own)
      const head = ls[j].replace(/^<?\s*(?:국문초록|국문요약|요약|초록)\s*>?\s*/, '');
      if ((head.match(/[가-힣]/g) || []).length >= 6 && head.length <= 80 && !/[.。]$/.test(head) && hangulShare(head) >= 0.6) return { author: name, title: cleanTitle(head) };
    }
  }
  return null;
}
// a file's name with what a download or a typing slip left on it: the extension twice (….pdf.pdf), a stray mark at the end
// (지방자치권`), spaces around the '_' between author and title
export function tidyFileName(name) {
  const s = String(name || '').normalize('NFC').replace(/(?:\.pdf)+$/i, '').replace(/[\s`´'"’”]+$/, '').replace(/\s*_\s*/, '_').trim();
  return s ? s + '.pdf' : String(name || '');
}
// a file's name as a database or a publisher gives it at download, saying nothing of the paper (KCI_FI001311855,
// EBSCO-FullText-11_24_2026, ProQuestDocuments-2026-11-23, hmw041, 1-s2.0-S0144…-main, s10982-025-09537-4, 491-736-1-SM), or with
// a database's word before the title (KBB_SCHOLAR_과실책임과 …): what of a title it holds ('' when none), or null for a name
// that is a person's own
export function downloadName(name) {
  const s = String(name || '').normalize('NFC').replace(/(?:\.pdf)+$/i, '').trim();
  if (/^(?:KCI_FI|ART)\d{9}(?:\s*\(\d+\))?$/i.test(s)) return '';
  if (/^(?:KBB_SCHOLAR_)?kyobo[_-]?\d+(?:\s*\(\d+\))?$/i.test(s)) return '';   // (KBB_SCHOLAR_kyobo_16500000: the shop's number, no title)
  if (/^KBB_SCHOLAR_/i.test(s)) return s.replace(/^KBB_SCHOLAR_/i, '').replace(/^\d{1,2}\s*\.\s*(?=\S)/, '').trim();
  if (/^(?:KCI_FI\d+|EBSCO-FullText-[\d_]+|ProQuestDocuments-[\d-]+|[a-z]{2,6}\d{2,4}|1-s2\.0-S[\dX]+-main|s\d{5}-\d{3}-\d{4,5}-[\dA-Za-z]|\d+-\d+-\d+-[A-Z]{2}|[A-Za-z]+(?:-[A-Za-z]+)?-\d{4}|\d{8,}|[A-Z0-9_]{6,}|document\s*\(\d+\)|download(?:\s*\(\d+\))?|fulltext\d*|article\d*)$/i.test(s)) return '';
  return null;
}

// what stands before a file name's first '_' as its author, and the title after it: ['', the whole name] where that is a
// database's word or a download's number (KCI_FI…, KBB_SCHOLAR_…), never an author
export function filedBy(name) {
  const s = String(name || '').normalize('NFC').replace(/(?:\.pdf)+$/i, '').trim(), i = s.indexOf('_');
  if (i < 1 || /^(?:KCI|KBB|RISS|DBPIA|KISS|ART|SCHOLAR|KYOBO|EBSCO|PDF)$/i.test(s.slice(0, i).trim()) || downloadName(s) !== null) return ['', s];
  return [s.slice(0, i).trim(), s.slice(i + 1).trim()];
}

// ---------------------------------------------------------------- names a file or a page gives, as witnesses
// what stands where an author's name would and is none: a conference's or a database's label for the text (발표문_, 토론문_,
// Recent Case_, Book Review), and a title of address with no name (Lord Justice Sales, Rt Hon …, 대법관): no witness of a name
export const GENRE = /^(?:발표문|토론문|발제문|발표|토론|발제|기조연설|기조발제|기조강연|축사|인사말|자료|논평|서평|판례평석|지정토론|종합토론|Recent\s+Cases?|Notes?|Comments?|Case\s+(?:Notes?|Comments?)|Book\s+Reviews?|Reviews?|Editorial|Foreword|Introduction|Symposium|Abstract)$/i;
const TITLE_FORM = /\b(?:Lord|Lady|Justice|Judge|Baron|Baroness|Sir|Dame|Rt|Right|Hon|Honourable|Honorable|Chief|President|Professor|Prof|Dr|Mr|Mrs|Ms|Rev|Reverend)\b\.?|(?:대법관|대법원장|재판관|판사|검사|교수|박사|변호사|장관|위원장|의원)(?=$|[\s*,.·)])/i;   // (박사랑, 한검사: names)
export const titleForm = (name) => TITLE_FORM.test(String(name || ''));
// one name as a file names its author: 김대인, 金大仁, Yule Kim, 'Kim, Yule.' (the surname first: Yule Kim); null when it is none
function fileName1(p0) {
  let p = String(p0 || '').trim().replace(/[.,]+$/, '');
  if (!p || GENRE.test(p) || TITLE_FORM.test(p)) return null;   // (Lord Justice Sales, 김대인 교수: a title of address, no witness)
  const k = p.replace(/\s+/g, '');
  if (/^[가-힣]{2,5}$/.test(k)) return koreanName(k) ? k : null;
  if (/^[㐀-鿿豈-﫿가-힣]{2,5}$/.test(k)) { const n = personName(k); return n && koreanName(n) ? n : null; }
  const m = /^([A-Z][\p{L}'’-]+)\s*,\s*([A-Z][\p{L}.'’ -]*)$/u.exec(p);   // Kim, Yule → Yule Kim
  if (m) p = `${m[2].trim()} ${m[1]}`;
  const e = oneName(p);
  return e && !/[가-힣]/.test(e) && !GENRE.test(e) ? e : null;
}
// a person from abroad as Korean writes the name (토마스 바이겐트, 안나-베티나 카이저): two to four words, none of them a subject's,
// a document's or an institution's
const NOT_ABROAD = /(?:법|법학|대학|대학교|연구소|연구원|연구회|센터|학회|위원회|자료|정리|판례|연구|강의|노트|문제|답안|보고서|총론|각론|총칙|이론|개론|문헌|목록|소송|제도|책임|계약|행정|형사|민사|국제|비교|정책|입법|개정|이해|분석|비판|쟁점|참고|학술|대회|세미나|수업|특강)$/;
export const foreignName = (p) => /^[가-힣]{1,8}(?:[ -][가-힣]{1,8}){1,3}$/.test(p) && !p.split(/[ -]/).some((w) => NOT_ABROAD.test(w) || GENRE.test(w));
// a file's name read as 저자_제목 → { authors: [...] | null, title }: the author only when the part before '_' is people's names
// (A·B, A 외: authors; 발표문_, Recent Case_, a database's word: no author, the rest the title); a year or a number set before the
// title (2009_Statutory Interpretation, 14.위험책임법리의 …) is no part of it. '' title for a name that says nothing (KCI_FI…)
export function nameParts(fileName) {
  let s = String(fileName || '').normalize('NFC').replace(/(?:\.pdf)+$/i, '').trim();
  const dl = downloadName(s);
  if (dl === '') return { authors: null, title: '' };
  if (dl !== null) s = dl;
  // 02+홍길동+김철수: the paper's place in the issue and its authors; 제목의+낱말: a download's spaces
  if (/[가-힣]/.test(s) && /^[^\s+]+(?:\+[^\s+]+)+$/.test(s)) {
    const parts = s.split('+').slice(1);
    if (/^\d{1,3}\+/.test(s) && parts.length <= 6 && parts.every((p) => /^[가-힣]{2,4}$/.test(p) && fileName1(p))) return { authors: parts.map(fileName1), title: '' };
    s = s.replace(/\+/g, ' ');
  }
  let authors = null, title = s;
  const at = s.indexOf('_');
  if (at > 0) {
    const who = s.slice(0, at).trim(), rest = s.slice(at + 1).trim();
    const etal = /\s+(?:외|外)(?:\s*\d+\s*(?:인|명))?$/.test(who);
    const parts = who.replace(/\s+(?:외|外)(?:\s*\d+\s*(?:인|명))?$/, '').split(/\s*[·ㆍ・‧;&]\s*|\s+and\s+/).filter(Boolean);
    const names = parts.length && parts.length <= 6 ? parts.map((p) => fileName1(p) || ((etal || parts.length > 1) && foreignName(p) ? p : null)) : [];   // (one alone may be a subject: 가상 세계_…)
    if (names.length && names.every(Boolean)) { authors = names; if (etal) authors.etal = true; title = rest; }
    else if (/^(?:19|20)\d{2}$/.test(who) && rest.indexOf('_') > 0) return nameParts(rest);   // (2009_김대인_입법론)
    else if (GENRE.test(who) || TITLE_FORM.test(who) || /^(?:\d{1,4}|[A-Z]{2,}\d*)$/.test(who) || /^[^_]{1,30}$/.test(who) && fileName1(who.split(/\s*,\s*/).reverse().join(' ')) ) title = rest;
  }
  title = title.replace(/^(?:19|20)\d{2}\s*[_.\-]\s*(?=\S)/, '').replace(/^\d{1,3}\s*[.)_\-]\s*(?=\S)/, '').trim();
  return { authors, title };
}
// a Korean name as it stands in a line of text, its syllables perhaps spaced (김 대 인), and no part of a longer word
export function nameIn(name, text) {
  const n = String(name || '').replace(/\s+/g, '');
  if (!/^[가-힣]{2,5}$/.test(n)) {   // a name in Latin letters: as a whole, in any case
    if (!/[A-Za-z]/.test(n)) return false;
    const pat = String(name).trim().split(/\s+/).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+');
    return new RegExp(`(?:^|[^\\p{L}])${pat}(?![\\p{L}])`, 'iu').test(String(text || ''));
  }
  // (spaced, it is the whole name: 이 성 is not in 이 성 환 — one more syllable set apart goes on with it)
  const t = String(text || '');
  for (const m of t.matchAll(new RegExp(`(?:^|[^가-힣])(${[...n].join('\\s?')})(?![가-힣])`, 'g'))) {
    if (!/\s/.test(m[1]) || !/^\s[가-힣](?![가-힣])/.test(t.slice(m.index + m[0].length))) return true;
  }
  return false;
}
// how a Korean name is written in Latin letters (Kim Dae-in, Dae-In Kim, KIM Daein, Lee/Yi/Rhee, Park, Choi …): a pattern for
// the whole name, surname and given name both — an English abstract's or byline's name that is this author's
const RR_L = [['g', 'k'], ['kk', 'gg', 'k'], ['n'], ['d', 't'], ['tt', 'dd', 't'], ['r', 'l', 'n'], ['m'], ['b', 'p'], ['pp', 'bb', 'p'], ['s', 'sh'], ['ss', 's'], [''], ['j', 'ch', 'c'], ['jj', 'tch', 'ch'], ['ch', 'c'], ['k', 'kh'], ['t', 'th'], ['p', 'ph'], ['h']];
const RR_V = [['a', 'ah'], ['ae', 'ai', 'e'], ['ya'], ['yae'], ['eo', 'o', 'u', 'eu'], ['e'], ['yeo', 'yo', 'you', 'yu'], ['ye'], ['o', 'oh'], ['wa', 'oa'], ['wae'], ['oe', 'oi', 'we'], ['yo'], ['u', 'oo', 'ou', 'woo'], ['wo', 'weo', 'uo'], ['we'], ['wi', 'wee', 'ui'], ['yu', 'you', 'yoo'], ['eu', 'u', 'ue', 'e'], ['ui', 'eui', 'ee', 'i'], ['i', 'ee', 'y', 'ie']];
const RR_T = [[''], ['k', 'g'], ['k'], ['k'], ['n'], ['n'], ['n'], ['t', 'd'], ['l', 'r'], ['k', 'l'], ['m', 'l'], ['l'], ['l'], ['l'], ['p', 'l'], ['l'], ['m'], ['p', 'b'], ['p'], ['t', 's'], ['t', 's'], ['ng'], ['t', 'j'], ['t', 'ch'], ['k'], ['t'], ['p'], ['t', 'h']];
const SURNAME_RR = { 이: 'lee|yi|rhee|rhie|ri|li|i|yee|lie', 박: 'park|pak|bak|bahk', 최: 'choi|choe|chey|choy', 노: 'roh|noh|no|rho', 임: 'lim|im|yim|rim|leem', 류: 'ryu|yoo|yu|ryoo|you|lyu|rew', 유: 'yoo|yu|you|ryu', 정: 'jung|chung|jeong|cheong|joung|chong', 오: 'oh|o', 안: 'ahn|an', 서: 'suh|seo|sur|seoh|so', 신: 'shin|sin|shinn', 우: 'woo|u|wu', 주: 'joo|ju|choo|chu', 구: 'koo|ku|gu|goo', 문: 'moon|mun', 한: 'han|hahn', 함: 'ham|hahm', 허: 'huh|hur|heo|her', 성: 'sung|seong|song', 손: 'son|sohn', 전: 'jeon|jun|chun|chon|jeun|cheon', 조: 'cho|jo|joe|choh', 천: 'chun|cheon|chon', 홍: 'hong', 김: 'kim|gim|ghim', 강: 'kang|gang', 윤: 'yoon|yun|youn', 장: 'jang|chang', 황: 'hwang', 송: 'song', 양: 'yang|ryang', 배: 'bae|pae|bai', 백: 'baek|paik|paek|baik|back', 심: 'shim|sim', 하: 'ha|hah', 곽: 'kwak|gwak', 차: 'cha', 민: 'min', 나: 'na|ra|nah', 진: 'jin|chin', 지: 'ji|chi|jee', 엄: 'eom|um|uhm', 채: 'chae|chai', 원: 'won|weon', 방: 'bang|pang', 공: 'kong|gong', 현: 'hyun|hyeon', 변: 'byun|byeon|pyun', 염: 'yeom|yum|youm', 여: 'yeo|yuh|yoh', 추: 'choo|chu', 도: 'do|doh|toh', 석: 'seok|suk|sok', 선: 'sun|seon', 설: 'seol|sul', 길: 'gil|kil', 연: 'yeon|yun|youn', 위: 'wi|wee', 표: 'pyo', 명: 'myung|myeong', 기: 'ki|gi|kee', 반: 'ban|pan', 왕: 'wang', 금: 'keum|geum|kum', 옥: 'ok|ock', 육: 'yuk|yook', 인: 'in', 제: 'je|jeh', 탁: 'tak|tahk', 국: 'kook|guk|kuk', 은: 'eun|un', 편: 'pyun|pyeon', 용: 'yong', 경: 'kyung|gyeong|kyoung', 봉: 'bong', 남궁: 'namgoong|namgung|namkung', 제갈: 'jegal|chegal', 선우: 'sunwoo|seonu|sunwu', 황보: 'hwangbo' };
const sylRR = (ch) => { const c = ch.charCodeAt(0) - 0xAC00; if (c < 0 || c > 11171) return null; const L = Math.floor(c / 588), V = Math.floor((c % 588) / 28), T = c % 28; return `(?:${RR_L[L].join('|')})(?:${RR_V[V].join('|')})(?:${RR_T[T].join('|')})h?`; };
export function romanName(korean) {
  const n = String(korean || '').replace(/\s+/g, '');
  if (!/^[가-힣]{2,5}$/.test(n)) return null;
  const sl = SURNAMES2.has(n.slice(0, 2)) && n.length >= 3 ? 2 : 1, sur = n.slice(0, sl), given = [...n.slice(sl)];
  const S = SURNAME_RR[sur] || [...sur].map(sylRR).join(''), G = given.map(sylRR);
  if (G.some((x) => !x) || !given.length) return null;
  const g = G.join('[-\\s\\u2010]?');
  // (the whole given name: Dae is not Dae-in, nor in of Dae-in Kim, nor Dae of KIM, Dae In — a short word after the surname
  // and given name, on its line, is a syllable more of it, unless it is a word of the sentence)
  const more = '(?![ \\t\\u00a0]+(?!(?:and|et|al|the|of|for|on|at|to|is|was|has|or)(?![A-Za-z]))[A-Za-z]{1,4}(?![A-Za-z]))';
  return new RegExp(`(?:^|[^A-Za-z\\-\\u2010])(?:(?:${S})\\s*,?\\s+${g}${more}|${g}\\s+(?:${S}))(?![A-Za-z]|[-\\u2010][A-Za-z])`, 'i');
}
// ---------------------------------------------------------------- what the first page says
// p1, p2: pages 1 and 2; more: the pages after them (two to four: a cover, a notice or a blank page can come first);
// known: KCI's journal names (cite.knownNames), or null
// earticle's download sheet names the paper in a line of its own: To cite this article : 안요환 (2022) 제목 - 부제 -, 입법학연구, 19:2, 159-184
function fromEarticle(pg) {
  const all = lines(pg).map((L) => L.s).join(' '), at = all.search(/To cite this article\s*:/i);
  if (at < 0) return null;
  // (the citation is one sentence: it is read within a few hundred letters of its label, in groups of bounded length, so a
  // long page whose citation never completes cannot make the match slow)
  const m = /^To cite this article\s*:\s*(.{1,120}?)\s*\(((?:19|20)\d{2})\)\s*(.{1,300}?)\s*,\s*([^,]{2,40}?)\s*,\s*(\d+)\s*:\s*(\d+)\s*,/i.exec(all.slice(at, at + 600));
  return m ? { title: cleanTitle(m[3]), authors: authorsOf(m[1]), info: null } : null;
}
// a title printed in hanja (無過失責任論의 現代的 意義) is named in Hangul, as the shelf finds it (무과실책임론의 현대적 의의)
// (a gloss in brackets after its Hangul — 미국의 주(州) — stays as printed)
const hanjaTitle = (t) => {
  const han = (t.match(/[\u3400-\u9FFF\uF900-\uFAFF]/g) || []).length, hg = (t.match(/[가-힣]/g) || []).length;
  if (!han || han < hg) return t;
  const h = hangulize(t); return HAS_HAN.test(h) ? t : h;
};
let AVOID = '';   // (while a paper is read: the journal its head names, which is no title even when set large)
// The result's page: where the paper itself begins (0-based; past a database's cover or notice, the page its name was read
// from), for its picture in the library
// The result also says where each part was read (ev, for biblio.confirm — which writes a value only where two witnesses bear
// it out): ev.via (the reading's own source: 'page', 'cover' — a database's labelled cover — 'jstor', 'tandf', 'proquest',
// 'earticle'); ev.cover { title, authors, info } (what a labelled cover says) and ev.page { title, authors } (what the
// paper's own first page says under its title), each read apart; ev.printed (the journal's own head or foot as cite.js read
// it: the issue, date, DOI and whether the DOI bears it out, and the other places it is printed); ev.foreign (a paper in
// another language: its running heads, how many tell the same journal and volume); ev.from ('printed', 'cover', 'foreign',
// 'position': what the line was read from); ev.society (a society printed on the page, before any table's); ev.texts
// (each page's lines, for what is looked for in the text: a name in a running head, a romanized byline, a title)
export function readFirstPages(p1, p2, more = [], known = null) {
  let r = null, page = 0, head = null;
  const all = [p1, p2, ...(more || [])].filter(Boolean);
  const ev = { via: 'page', cover: null, page: null, printed: null, foreign: null, from: '', society: '', texts: [] };
  try {
    // a publisher's cover (JSTOR, Taylor & Francis) or ProQuest's document: read by its own labels; else a paper in another
    // language: its journal as its own head prints it (a journal's name set large on page 1 is no title)
    const jst = fromJstor(p1), tf = !jst && fromTandf(p1), pq = !jst && !tf && fromProquest(all);
    const sp = jst || tf || pq;
    if (sp) {
      r = sp; page = sp.jstor || !pq ? Math.min(1, all.length - 1) : 0;
      ev.via = jst ? 'jstor' : tf ? 'tandf' : 'proquest';
      ev.cover = { title: sp.title || '', authors: sp.authors || null, info: sp.info || null };
      if (page > 0) { const a = fromArticle(all[page], all[page + 1] || null); if (a) ev.page = { title: a.title || '', authors: a.authors || null, rival: a.rival || '' }; }
    }
    head = foreignHead(all[page], all.slice(page + 1));
    AVOID = head ? nameKey(head.journal) : '';
  } catch (e) { r = null; page = 0; }
  try {
    if (r) { /* read from its cover */ } else {
    const notice = notPaper(p1) && !isCover(p1);   // a notice put before the paper (KJCI, earticle), a title page alone, a blank page
    const e = notice ? fromEarticle(p1) : null;
    const pages = [p1, p2, ...(more || [])].filter(Boolean);
    const i = notice ? pages.findIndex((pg, k) => k > 0 && !notPaper(pg)) : -1;
    if (e && e.title && e.authors) {
      r = e; page = Math.max(0, i); ev.via = 'earticle'; ev.cover = { title: e.title, authors: e.authors, info: null };
      if (i > 0) { const a = fromArticle(pages[i], pages[i + 1] || null); if (a) ev.page = { title: a.title || '', authors: a.authors || null, rival: a.rival || '' }; }
    }
    else if (notice) {   // the first of the pages up to the paper's own first page that gives both its title and its author
      const upTo = pages.slice(0, i < 0 ? pages.length : i + 1);
      let found = null;
      const got = [];
      for (let k = 0; k < upTo.length && !found; k++) { const x = got[k] = fromArticle(upTo[k], upTo[k + 1] || null); if (x && x.title && x.authors) { found = x; page = k; } }
      // (nothing read: the picture is of the first page that is neither blank nor a notice — a book's cover, which is
      // passed over as a notice when the citation is read, is its own picture)
      if (!found) page = Math.max(0, pages.findIndex((pg) => { const L = lines(pg); return L.length > 0 && !noticeWords(L); }));
      r = found || (i > 0 ? (i in got ? got[i] : fromArticle(pages[i], pages[i + 1] || null)) : fromArticle(p1, p2));
      if (r) ev.page = { title: r.title || '', authors: r.authors || null, rival: r.rival || '' };
    } else if (isCover(p1)) {
      const c = fromCover(p1);
      const a = p2 ? fromArticle(p2, null) : null;
      if (p2) page = 1;
      r = { title: c.title || (a && a.title) || '', authors: c.authors || (a && a.authors) || null, info: c.info || (a && a.info) || null, thesis: a && a.thesis };
      ev.via = 'cover'; ev.cover = { title: c.title || '', authors: c.authors || null, info: c.info || null };
      if (a) ev.page = { title: a.title || '', authors: a.authors || null, rival: a.rival || '' };
    } else { r = fromArticle(p1, p2); if (r) ev.page = { title: r.title || '', authors: r.authors || null, rival: r.rival || '' }; }
    }
  } catch (e) { r = null; page = 0; } finally { AVOID = ''; }
  const foreign = latinOnly(r && r.title) || (!!head && !(r && /[가-힣]/.test(r.title || '')));
  // (a paper in another language: what cite.js reads is a Korean journal's citation, and none of its)
  const c = foreign && (head || (r && r.info && r.info.journal)) ? null : printedOn([p1, p2, ...(more || [])], known);
  if (!r && !c && !head) return null;
  r = r || {};
  // a Korean journal's paper in another language: its author's name in Hangul, as its Korean abstract writes it
  if (r.authors && r.authors.length && r.authors.every((n) => !/[가-힣]/.test(n))) {
    const kb = koreanByline(all.map((pg) => lines(pg).map((L) => L.s).join('\n')));
    if (kb && r.authors.length === 1) { ev.abstract = kb; r = { ...r, authors: [kb.author], title: kb.title || r.title }; }
  }
  const base = r.info && r.info.journal ? r.info : head ? { ...(r.info || {}), ...head, date: head.date || (r.info && r.info.date) || '' } : r.info;
  ev.from = c ? 'printed' : base && base === r.info && ev.cover && ev.cover.info === r.info ? 'cover' : base && head && !(r.info && r.info.journal) ? 'foreign' : base ? 'position' : '';
  ev.society = (base && base.printedSociety) || (ev.from === 'cover' && base && base.society) || '';
  if (head) ev.foreign = head;
  if (c) ev.printed = { journal: c.journal, vol: c.vol, unit: c.unit, no: c.no, lone: !!c.lone, ser: c.ser, date: c.date, society: c.society || '', doi: c.doi || '', doiAgrees: !!c.doiAgrees, doiDate: c.doiDate || null, mentions: c.mentions || [], at: c.at || null, signature: !c.at };
  ev.texts = all.map((pg) => lines(pg).map((L) => L.s).join('\n'));
  ev.page0 = page;
  const info = withPrinted({ journal: '', society: '', issue: '', date: '', ...(base || {}) }, c);
  info.issue = issueStyle(info.journal, info.issue);
  // a society read from an author's note (** 전북대학교 동북아법연구소 전임연구원: where the author works, not who publishes the
  // journal), or one that names no one (법학연구소 alone): none
  if (info.society && (/^(?:법학)?연구(?:소|원)$/.test(info.society.replace(/\s+/g, '')) || all.some((pg) => lines(pg).some((L) => L.s.includes(info.society) && /^[*†‡\d)\s]*[*†‡]/.test(L.s) && ROLE.test(L.s.slice(L.s.indexOf(info.society) + info.society.length)))))) {
    const k = knownJournal(info.journal); info.society = (k && k[1]) || '';
  }
  const out = { journal: fixJournal(info.journal || ''), society: info.society || '', issue: info.issue || '', date: info.date || '', title: hanjaTitle(r.title || ''), misread: r.misread || '', authors: r.authors || null, name: null, page, ev };
  if (out.title && r.subtitle) out.subtitle = hanjaTitle(r.subtitle);
  if (ev.page && ev.page.title) ev.page.title = hanjaTitle(ev.page.title);
  if (!out.society && out.journal) out.society = journalSociety(out.journal);   // (a journal known for certain: its society, though the page did not print it)
  // a line the paper itself refutes: a paper said to be of 2015 whose own pages cite works of 2023 (a citation in a footnote
  // read as its own): no line at all, rather than a wrong one
  const py = +String(out.date || '').slice(0, 4);
  if (refutedBy(citedYears(all.map((pg) => lines(pg).map((L) => L.s).join('\n'))), py)) { out.journal = out.society = out.issue = out.date = ''; out.refuted = true; }
  if (issuePartial(out)) out.partial = true;   // (the journal read but not its 권호: '권호 확인 필요' on the shelf's row)
  if (!r.thesis && out.title && out.authors && out.authors.length) {
    const name = (authorText(out.authors) + '_' + out.title).replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim();
    out.name = name.length > 150 ? name.slice(0, name.lastIndexOf(' ', 150) > 60 ? name.lastIndexOf(' ', 150) : 150).trim() : name;
  }
  return out;
}
// a middle dot the text layer turned into a space (사 보임 for 사·보임), put back from the file's own name when that holds the
// same title with the dot there; nothing else is taken from the file name
export function withFileName(r, fileName) {
  if (r && !r.name && r.misread && r.authors && r.authors.length && fileName) {   // a scan misread the title (한-8ㅁ 87^의 법적 쟁점): the file's own name, when it is that title
    const ft = cleanTitle(String(fileName).replace(/\.pdf$/i, '').normalize('NFC').replace(/^[^_]{2,20}_/, ''));
    const want = ft.match(/[가-힣]/g) || [];
    let i = 0; for (const ch of r.misread) if (i < want.length && ch === want[i]) i++;
    if (want.length >= 4 && i / want.length >= 0.7 && !misread(ft)) {
      const name = (authorText(r.authors) + '_' + ft).replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim();
      return { ...r, title: ft, name, titleFromFile: true };   // (the file's title: one witness, the page's misread letters none)
    }
    return r;
  }
  if (!r || !r.name || !r.title || !fileName || !r.name.endsWith(r.title) || !r.title.includes(' ')) return r;
  const base = String(fileName).replace(/\.pdf$/i, '').normalize('NFC');
  const renamed = (title) => ({ ...r, title, name: r.name.slice(0, r.name.length - r.title.length) + title });
  // (a title the page has in hanja, told from the file's by a first sound alone, 헌법리론 · 헌법이론: the file's was written by someone)
  const tight = (s) => s.replace(/\s/g, ''), printed = tight((r.ev?.texts || []).join('')).includes(tight(r.title));
  const at = printed ? -1 : soft(base).indexOf(soft(r.title));
  if (at >= 0) return renamed(base.substr(at, r.title.length));
  const pat = r.title.split(' ').map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[\\s·ㆍ･・‧]');
  const m = new RegExp(pat).exec(base);
  if (!m || m[0] === r.title || !/[·ㆍ･・‧]/.test(m[0])) return r;
  return renamed(m[0].replace(/[ㆍ･・‧]/g, '·'));
}
// { y0, y1 } on page 1 to read like a scan, else null: the strip under the title when its text has a title but no author line;
// or, marked top, the page above its first line when the text begins low with no title over it (the title, the author and
// the 목차 box drawn as outlines, not written: a KCI download of 法과 政策 whose text starts at the abstract) — only on a page
// whose text is a paper's (a scan's lone download notice is no reason to read a whole page at upload)
export function authorBand(p1) {
  try {
    const ls = lines(p1); if (!ls.length) return null;
    const H = p1.H || 842, body = bodySize(ls), all = ls.map((L) => L.s).join(' ');
    const korean = hangulShare(all) >= 0.3;
    const t = pickTitle(ls, body, H, korean);
    if (!t) {
      const f = ls.find((L) => letters(L.s) >= 4);
      return f && f.y - f.h > H * 0.35 && f.y < H * 0.75 && ls.length >= 6 && all.length >= 200 && !notPaper(p1) ? { y0: 0, y1: f.y - f.h * 1.2, top: true } : null;
    }
    if (!t.title || findAuthors(ls, t.end, body, H, korean)) return null;
    let k = t.end + 1;
    while (k < ls.length && (MARK_ONLY.test(ls[k].s) || isSubtitle(ls[k].s))) k++;
    const top = ls[k - 1].y + 2, end = k < ls.length ? ls[k].y - ls[k].h * 0.9 : H * 0.6;
    return end - top >= body * 1.5 ? { y0: top, y1: Math.min(end, H * 0.6) } : null;
  } catch (e) { return null; }
}
// page 1 with the lines read from a picture of it (a scan reader's lines) put into that band
export function withBand(p1, band, items) {
  const add = (items || []).filter((i) => i.y > band.y0 && i.y - i.h < band.y1);
  return add.length ? { ...p1, items: [...p1.items, ...add] } : p1;
}

// ---------------------------------------------------------------- a paper told by its text alone
// The title and the authors at the head of a paper's first page, from its plain text (no sizes, no places): the running head
// passed over, then the title's lines, then a name printed with its letters apart (홍 길 동*), and any further names each under
// the last one's affiliation in parentheses. A page that does not read so tells nothing. → { title, authors } or null
const HEAD_LINE = /제\s*\d+\s*[권집]\s*(?:제\s*)?\d*|^제\s*\d+\s*호|第\s*\S+\s*[卷輯號]|\bVol\b|\bNo\.|pp?\.\s*\d|\bDOI\b|doi\.org|ISSN|투고일|심사일|^10\.\d{4}|^[\[【<〔]|^[\d\s.,)~∼-]+$|^[^가-힣]+$/i;
const spacedNames = (l) => {
  const t = l.replace(/[*†‡§\d()\s]+$/, '').trim();
  const xs = t.split(/\s*[·･・ㆍ‧,]\s*|\s{3,}/).filter(Boolean);
  return xs.length && xs.length <= 8 && xs.every((x) => /^[가-힣](?:\s+[가-힣]){1,3}$/.test(x) && isSurnameStart(x.replace(/\s+/g, '')) && !/^(?:목차|차례|서론|서언|초록|요약|결론|논문|제목|주제어)$/.test(x.replace(/\s+/g, '')))
    ? xs.map((x) => x.replace(/\s+/g, '')) : null;
};
export function bylineOfText(text) {
  const ls = String(text || '').split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 24);
  const at = ls.findIndex((l, i) => i > 0 && i < 14 && spacedNames(l));
  if (at < 0) return null;
  let k = 0;   // (the journal's own name may stand over its 권호: whatever is above the last line of the head is head)
  for (let i = 0; i < Math.min(at, 8); i++) if (/[가-힣]/.test(ls[i]) && HEAD_LINE.test(ls[i])) k = i + 1;
  while (k < at && HEAD_LINE.test(ls[k])) k++;
  const head = [];
  for (const l of ls.slice(k, at)) {
    if (/^[-–—―]/.test(l)) break;   // (its subtitle)
    head.push(l);
    if (/[:：]\s*$/.test(l)) break;
  }
  const title = head.join(' ').replace(/[*†‡\s:：]+$/, '').replace(/\s+/g, ' ').trim();
  if (!head.length || head.length > 3 || title.length > 90 || (title.match(/[가-힣]/g) || []).length < 7) return null;
  const authors = [...spacedNames(ls[at])];
  for (let i = at + 1; i < ls.length && i < at + 12; i++) {
    if (/^\(.*\)[*†‡\d)\s]*$/.test(ls[i])) continue;
    const more = spacedNames(ls[i]);
    if (!more) break;
    authors.push(...more);
  }
  return new Set(authors).size === authors.length ? { title, authors, line: headLine(ls[0]) } : null;
}
// the journal, 권호 and year of a running head that gives all of them in one line — 가상학회보 제21권 2호 (2022): 69-90 — or null
function headLine(l) {
  const m = /^[「『\[]?([가-힣][가-힣·\s]{2,22}?)[」』\]]?\s*제?\s*(\d{1,3})\s*([권집])\s*제?\s*(\d{1,2})\s*호\s*\(\s*((?:19|20)\d{2})\s*(?:[.년]\s*(1[0-2]|0?[1-9]))?/.exec(l || '');
  if (!m) return null;
  const journal = m[1].trim();
  return { journal, society: journalSociety(journal) || (/학회보$/.test(journal) ? journal.slice(0, -1) : ''), issue: `제${m[2]}${m[3]} 제${m[4]}호`, date: m[6] ? `${m[5]}-${m[6].padStart(2, '0')}` : m[5] };
}

/* the citation line of the open paper, in the words the app already shows for it: the journal in 『 』 where its issue tells it
   from other words, and the shelf's '(권호 확인 필요)' where the issue belongs, not after the year */
export function fileCite(title, line) {
  const [au, t] = filedBy(title);
  const head = au ? `${au}, "${t}"` : line ? `"${t}"` : t;   // (a title alone, with nothing after it, is no citation)
  const known = String(line || ''), full = known.replace(' (권호 확인 필요)', ''), [journal, ...rest] = full.split(' · ').map((x) => x.trim());
  const j = full !== known ? `『${journal}』 (권호 확인 필요)` : journal.replace(/^(.+?) ((?:제\d|통권|Vol\.).*)$/, '『$1』 $2');
  return [head, j, ...rest].filter(Boolean).join(', ');
}
