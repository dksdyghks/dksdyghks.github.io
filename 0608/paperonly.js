// 책장 — what is a paper, and what is only printed beside papers. 논문 찾기 shows papers alone: articles of scholarly journals
// and theses. Two questions are answered here, from what a source says of a piece:
//   aside(row)               an issue's own pieces (발간사, 권두언, 목차, 투고규정, 토론문, 정오표, a statement or a farewell …)
//   scholarly(name, pub)     a journal of scholarship, by its name and its publisher (국회도서관 lists weeklies, monthlies and
//                            newsletters with the journals and says nothing that tells them apart)
// A title about such a thing is a paper's (축사의 악취 규제, 회칙의 법적 성질), so a word counts only where it is the whole
// title or its label; and a title that only reads like a statement counts only when the piece is short and has no abstract.

const OPEN = String.raw`^[\s[(〈《「『<【［"“]*`, SHUT = String.raw`\s*(?:$|[\])〉》」』>】］"”:：])`;
// (names of things a paper may be about as well: these stand alone or before a colon)
const THING = '축사|祝辭|회칙|會則|정관|차례|약력|연보|명단|서문|序文|서언|부록|알림|안내|공고|소식|추모사|추도사|하사|하서|賀辭|賀序|吊辭|討論';
const PIECE = '발간사|發刊辭|권두언|卷頭言|권두사|머리말|머릿말|머리글|펴내는\\s*말|출간사|刊行辞|復刊辭|(?:創刊|發刊)\\s*祝辭|[송頌][공功][사辭辞]|開會[辭辞式]|편집\\s*후기|編輯後記|편집자의\\s*(?:글|말)|편집인의\\s*(?:글|말)|인사말씀?|간행사|刊行辭|창간사|創刊辭|책머리에|격려사|기념사|환영사|'
  + '개회사|폐회사|치사|기획의\\s*글|들어가는\\s*글|목차|目次|총목차|휘보|彙報|판권|학회\\s*(?:소식|동정|일지|활동|연혁)|연구소\\s*(?:소식|동정|활동)|회원\\s*(?:명단|동정)|(?:신진)?학술상\\s*수상\\s*소감|수상\\s*소감|'
  + 'foreword|preface|editorial|table of contents|contents|erratum|errata|corrigendum|corrigenda|opening (?:remarks?|address)|congratulatory (?:remarks?|address)|er(?:oe|ö)ffnungsrede';
const RULE = '(?:편집\\s*위원회|편집|간행|발행|논문\\s*(?:투고|심사|작성)(?:\\s*(?:및|·)\\s*(?:투고|심사|작성|게재))?|원고\\s*(?:투고|작성|모집)|투고|연구\\s*윤리(?:\\s*위원회)?)\\s*(?:규정|규칙|세칙|요령|요강|지침|안내|모집)?';
const ASIDE = [
  new RegExp(OPEN + `(?:${THING}|${PIECE})` + SHUT, 'i'),
  new RegExp(OPEN + `(?:${PIECE})\\s*(?:$|[-–—―·,]|\\((?:제?\\s*\\d|[一-鿿])|(?:및|외|등)(?:\\s|$))`, 'i'),
  // an issue's list: '○○법학 64호 목차', '제46호 - 차례', '제51호 권두언'
  /총목차$/, /[호집권]\s*[-–—]?\s*(?:목차|차례|휘보|권두언|발간사|머리말|편집후기|판권)$/,
  /^.{0,24}(?:학회|평론회|연구회|편집위원)[^가-힣]{0,3}\s*판권(?:\s*등)?$/,
  // the journal's own rules, alone or in an appendix
  new RegExp(OPEN + '(?:부록\\s*[-–—:]\\s*)?(?:[가-힣]{1,14}(?:법학|연구|논총|논집|학보|학회|학회지)\\s*)?(?!투고$|편집$|간행$|발행$)' + RULE + '(?:\\s*(?:외|등))?$'),
  /^부록\s*[-–—]\s*.*(?:규정|규칙|회칙|세칙)$/,
  // '『○○법학』 제92호를 발간하며', '제79호를 내면서'
  /(?:제?\s*\d+\s*[호집권]|창간호)[을를]?\s*(?:발간하며|펴내며|내면서|내며|발행하며|발간에\s*부쳐)$/, /^특집[을에]\s*(?:부쳐|기획하며|내며|내면서)$/,
  // a remark on another's paper, as the symposium's issue prints it
  /^[\s[(〈<【［]*(?:지정\s*)?토론\s*(?:문|요지|\d+)\s*(?:\(?\d+\)?)?(?:$|[\s\])〉>】］:：_『「“"])/, /토론\s*(?:문|요지)\s*[)\]］】]?$/, /(?:에\s*대한|에\s*관한|[-–—_])\s*(?:지정\s*)?토론\s*(?:문|요지)\s*\d*(?:$|[\s_-])/, /발표에\s*대한\s*토론(?:$|\s*[-–—])/, /\[토론\s*\d+\]/, /분과\s*토(?:의|론\s*요지)$/, /[:;]\s*(?:제\s*\d+\s*(?:주제|세션|회의)\s*)?(?:지정\s*)?토론\s*\d*$/,
  /(?:指定討論|綜合討論)\s*要旨/, /^(?:綜合)?討論\s*(?:答辯|質問)\s*要旨$/, /^(?:저작권\s*등록\s*현황|(?:국내|해외|海外)\s*(?:저작권|著作權)\s*소식|주요\s*소식\s*및\s*일지|최[근신]\s*해외\s*동향)$/, /^창간\s*\d+\s*주년을\s*맞(?:이하며|으며|아)$/, /座長\s*(?:의\s*말씀|인사)/,
  // a scholar honoured, a conference attended, a list of what came out
  /(?:교수|박사|선생)(?:님)?의?\s*(?:연보|약력|주요\s*업적|연구\s*업적)|(?:敎授|교수|박사|博士)\s*(?:年譜|略歷)|(?:정년|停年|정년퇴임|퇴임|화갑|고희)[^가-힣]{0,6}[에을를]\s*(?:부쳐|축하하며|기념하며|맞아)$|\]\s*(?:개회사|추도사|추모사|축사)$/,
  /(?:대회|회의|총회|위원회|세미나|심포지[엄움]|콜로키[엄움]|연수|학회|학술대회).{0,12}(?:참관기|참가기|참석\s*후기|참가\s*후기|연수\s*후기|방문기)(?:\s*[ⅠⅡⅢ]+)?$/, /^국제법 관련 국내문헌목록/, /^.{0,20}학술대회\s*(?:일정|안내|프로그램)$/,
  /(?:교수|박사|선생)(?:님)?\s*(?:근영|[을를]\s*추모함)$/,
];
// a statement, a call, a word of farewell: a sentence, or named so — taken only from a short piece with nothing written about it
const SAYS = /(?:[!！]|하라|말라|마라|한다|된다|합시다|읍시다|않는다|없다|있다|이다|습니다|해야|즈음하여|촉구|규탄|환영|성명서?|논평|선언문?|기자회견문?|입장문|의견서|청원|탄원서?|호소문?|부쳐|축하하며|추모하며|드리며|소감|회고담?|회고기)\s*[.!?”"’')\]]*$/;
// (what 민주법학 prints of rights groups is named so whatever its length; a '자료:' others have cited is a study)
const NAMED = /(?:성명서|기자회견문|입장문|선언문)\s*[-–—]?$/, MATERIAL = /^자료\s*[:：]/;
const count = (row) => { const a = Number(row.fp), b = Number(row.lp); return a > 0 && b >= a ? b - a + 1 : 0; };
// what no source gives an abstract or pages of, but says outright what it is
const CALL = /(?:규탄한다|규탄합니다|촉구한다|촉구합니다|철회하라|사퇴하라|중단하라|폐기하라|폐지하라|제정하라|파면하라|탄핵하라)\s*[.!”"’']*$/;
export function aside(row) {
  const t = String(row.t || '').replace(/\s+/g, ' ').trim();
  if (ASIDE.some((re) => re.test(t))) return true;
  if (row.journal === '민주법학' && (NAMED.test(t) || (MATERIAL.test(t) && !(row.c > 0)))) return true;
  if (row.ab || (row.kw || []).length) return false;
  const n = count(row);
  if (!n) return CALL.test(t) || (row.journal === '민주법학' && SAYS.test(t));
  // (민주법학 prints the 성명 of rights groups after its papers, five pages at most, many under a plain title)
  return n <= 5 && (SAYS.test(t) || CALL.test(t) || row.journal === '민주법학');
}

/* ---------- a journal, by its name ---------- */
const PRESS = /주간(?!보호)|월간|격월|순간|시사(?!법)|뉴스|신문(?!학)|일보$|한겨레|매거진|이코노미|비즈니스(?!\s*연구)|투데이|라이프|피플|소식|(?<!학)회보(?!장|험)|[사공관]보$|웹진|통신$|포커스|이슈|브리프|브리핑|리포트|(?<!신)동향$|입법민원|여성동아|weekly|monthly|magazine|newsletter|newsweek|business review|people|today|focus|issue|brief/i;
const PRESS_NAMES = new Set(['국회보', '국회도서관보', '신동아', '통일', '통일한국', '북한', '고시계', '고시연구', '노동법률', '생활법률', '법률저널', '법무사', '법원사람들', '시민과변호사', '민족21', '말', '역사산책', 'anda']);
// a name only a learned journal has
const SURE = /학회지|학회\s*논문|학회보|학보|논총|논집|논문집|논고|학술지|법학|법조|판례|재판|사법|헌법|공법|형사법|민사법|행정법|저스티스|법연구|법과\s*사회|^(?:변호사|법제)$|law review|law journal|journal of|review of|studies in|annals|proceedings/i;
// one a magazine may have as well: a learned publisher settles it
const MAYBE = /연구|정치|행정|정책|대학|선거|입법|인권|정의|공익|과학|법제|법률|법무|법정|법$|학술|학문|학$|저널|사상|비평|평론|포럼|리뷰|review|journal|studies|quarterly|bulletin|archiv|zeitschrift|revue|law/i;
const LEARNED = /학회|법\S*연구(?:소|원)|사회과학연구|인문\S*연구|학술원|법학원|연구회|대학교(?!육)|대학원|대학\s|대\s\S*연구(?:소|원|센터)|법원|헌법재판소|university|society|association|college/i;
const TRADE = /(?:사|신문|미디어|출판|방송|닷컴|컴퍼니)$|주식회사|\(주\)|㈜/;
const letters = (s) => String(s || '').replace(/[^0-9A-Za-z가-힣]/g, '').toLowerCase();
// name, publisher: in Hangul (naming.hangulize)
export function scholarly(name, publisher = '') {
  const n = String(name || ''), p = String(publisher || '').trim();
  if (PRESS_NAMES.has(letters(n)) || PRESS.test(n)) return false;
  if (SURE.test(n)) return true;
  if (LEARNED.test(p)) return MAYBE.test(n) || /학회$|(?:대학교(?!육)\s*|대\s)\S*연구(?:소|원|센터)/.test(p);
  return /연구/.test(n) && !TRADE.test(p);
}

/* ---------- the same pieces of the KCI index, by number ----------
   A search counts without reading its papers, so the rows aside() takes out are listed: each row's number less the one before
   it, in base 36, up to row UPTO (later ones are read as they come). A row keeps its number for good; FIRST is the first
   block's hash (of 128 rows, and of 32), and another index is not read by this list. Written by _tools/kci_aside.mjs. */
const FIRST = 'b805ada202', UPTO = 121323, LIST = '2v d 1 1 1 1 1 1 2 on n2 1 1 1 2 1 1 1 6y 1 1 2 1 1 b7 1 6e g2 1 1 1 1 1 1 1 1 2l 1 jp 2 1 1 5 eh 36 3 1 1 1 1 1 1 1 1 1 1 a4 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 2 4q 7f 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 5s 2 2a4 11g ac 5 1 1 1 1 1 1 1 1 1 1 1 1 1l i3 1 1 1 2 1 2 1 2 2 1 j4 7 1 1 1 1 1 1 1 1 1 1 1 1 1 ec 3o i5 8 1 1 1 1 1 6w 2 2 1 ju 1 k ik 6u 1 2 1 1z 9 2 1 1 1 1 1 1 1 81 1 bz 1 1 3 1 1 fy 1 2 1 1 1 3 16 f 1 1 1 1 1 2 50 93 m1 f 1 1 1 1 1 1 1 6g 1 2 1 2 1 25 2 2 2 iq lo 7j 1 1 4 1v 11v f0 nm 6 1 1 1 q0 k7 60 1 1 1 23 a 1 1 1 1 ft 1 1 mo 7 1 1 1 1 f5 o3 1 8 1 2 1 ex ks 1 2 1 2 1 2 1 o6 8 1 1 1 1 1 91 u1 b 1 1 1 1 1 50 9z bn du 5 1 1 1 1 93 4t 1 111 8 2 8t 4g 6x 1 1 1 ip 8 1 1 1 61 cc kc e 1 1 9m 94 lh 3m 9 1 1 1 1 8k c 1 1 1 8x ag hx c 5f a th 1 cu 198 8c ze tf 1 cj 14i 64 g 1 1 1 8s tc 45 yu 2 1 a0 wj 1 d7 8m 5 r7 9 1 aw 1 bg 5r 1s9 e 8 1 89 1 3 hj x2 8 gy e 1 1 2 9n xm 2 2 9j j m 3 8 1 1 1 1 2 7i ff b4 7 1 ff 84 gz 9e 16y 13 1 nk a5 b 1 1 1 1 1 1 1 ls ft d 1 1 7u 150 1v 19 1 1 5 1 1 2 1 j7 cz 1 ka f 1 g5 76 j2 e m4 1 k9 1 be eg 2 7x 57 3 a6 1 5 j 6p no 9o 2 9k ly 7t 8 eo 1 1 1 kk ps 3d ug 1a2 j4 ry 1eo 8k 1 1 1 a b6 nh 2b 99 2 2 2 2 2 2 2 2 2 2 2 2 2 2 jj 2 oy m 1 1 1 1 4c 7e 1 1 mc 1 1 1 1 1 1 1 c3 4n de 9d 2m aq 5t 1 1nq 2 nc 4e4 i o d 1 1 1 1 1 1 2 6e 9p 1 8u 1 1 1 1 1 1 1 1 9h 2j8 1 1 1 h 1 1 1 1 s c g';
export function listed(manifest) {
  if (!FIRST.includes(manifest.files['m/0.tsv'])) return { upto: 0, rows: [] };
  let at = 0;
  return { upto: UPTO, rows: LIST.split(' ').map((d) => (at += parseInt(d, 36))) };
}
