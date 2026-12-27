// 문서 점검 (app-hwp.js's panel): 인용 추출 (법령 조문 · 헌재 결정 · 법원 판결) and 각주 검증 (빈 각주 · 중복 인용 ·
// '앞의 글(주 N)' · '위의 글' 참조 · 동명·이종 학술지 출처 대조). No page, no server, no AI: pure functions, tested in node.
//
// 문헌 동일성 — 저자·제목·연도만으로 묶지 않는다. 학술지명·권호(와 시작/끝 면)까지 같아야 한 문헌이다:
//   김가상, 「위원회의 독립성」, 『가상법학』 제1권 제1호(2025) vs 『모의공법』 제3권 제2호(2025) → 별개 문헌.
//   같은 저자·제목·연도라도 학술지·권호가 다르면 중복도 '앞의 글/위의 글'의 대상도 아니고, '출처 대조 필요'로 남긴다.

export function foldWidth(s) {
  return String(s || '').replace(/[０-９Ａ-Ｚａ-ｚ．，（）［］－]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
}
const compact = (s) => String(s || '').replace(/[\s\u00a0]+/g, '').replace(/[.,;:·ㆍ'"“”‘’()\[\]{}〈〉《》「」『』\-–—]/g, '').toLowerCase();
const squeeze = (s) => String(s || '').replace(/\s+/g, ' ').trim();

/* ---------------- 인용 하나: 법령 조문 · 헌재 결정 · 법원 판결 ---------------- */

const LAW_SUFFIX = /(?:법률|법|령|규칙|규정)$/;
const LAW_GENERIC = new Set(['법', '법률', '특별법', '령', '시행령', '시행규칙', '대통령령', '총리령', '부령', '규칙', '규정', '조례', '규약']);
const LAW_NOT = new Set(['방법', '수법', '기법', '용법', '문법', '어법', '화법', '필법', '준법', '적법', '위법', '불법', '합법', '탈법', '편법', '요법', '식법', '검법', '첨법', '세법', '이법', '그법', '본법', '동법', '같은법', '해당법', '당해법', '관련법', '어떤법', '모든법', '관습법', '성문법', '불문법', '실체법', '절차법', '일반법', '강행법', '임의법', '신법', '구법', '현행법', '개정법', '폐지법', '제정법', '국내법', '외국법', '국제법', '형사법', '민사법', '공법', '사법', '상법전', '민법전']);
const LAW_STOP = new Set(['따라', '따른', '의하여', '의해', '대하여', '대해', '관하여', '관해', '근거로', '근거하여', '들어', '또한', '그리고', '그러나', '다만', '한편', '이와', '위와', '같이', '예컨대', '즉', '경우', '때', '때문', '바', '것', '수', '등', '그런데', '여기서', '그러므로', '따라서', '이에', '그리하여', '나아가', '예를', '들면', '의하면', '이른바', '이', '그', '저', '위', '본', '해당', '당해', '관련', '같은', '새', '개정', '개정된', '현행', '종전', '구', '그는', '이는', '그가', '이를', '그에', '여기', '아래', '본문', '주문', '판시', '법원은', '원고는', '피고는', '검사는']);   // (및·또는·아니라: 법령 이름 안에도 쓰인다)
const LAW_KEEP = new Set(['위한', '관한', '대한', '의한', '따른', '통한']);
const LAW_END = /(?:된다|한다|이다|였다|있다|없다|않는다|아니다|되는|하는|된|될|한|하여|되어|의해|대해|말한다|의한다|규정한다|정한다|위반한|위반하여|적용되는|적용된)$/;
const validLaw = (n) => { const s = squeeze(n); if (s.length < 2 || s.length > 60 || !/[가-힣]/.test(s) || !LAW_SUFFIX.test(s)) return false; const k = s.replace(/\s+/g, ''); return !LAW_GENERIC.has(k) && !LAW_NOT.has(k); };

function lawBefore(text, at) {
  const pre = text.slice(Math.max(0, at - 90), at).replace(/[\s\u00a0]+$/, '');
  if (!pre) return null;
  const qm = /([「『〈《“‘"'])\s*([^「」『』〈〉《》“”‘’"'\n]{2,60}?)\s*[」』〉》”’"']$/.exec(pre);
  if (qm && validLaw(qm[2])) return { law: squeeze(qm[2]), start: at - pre.length + qm.index };
  const tm = /([가-힣A-Za-z0-9ㆍ·]+)$/.exec(pre);
  if (!tm) return null;
  const tok = tm[1];
  if (!LAW_SUFFIX.test(tok)) return null;
  if (!LAW_GENERIC.has(tok)) return LAW_NOT.has(tok) || !validLaw(tok) ? null : { law: tok, start: at - pre.length + tm.index };
  // a bare '법률 · 시행령 · 특별법 …': the name is the phrase before it ('…에 관한 법률', '국가배상법 시행령')
  const words = pre.slice(0, tm.index).trimEnd().split(/\s+/);
  const out = [tok]; let len = tok.length;
  for (let i = words.length - 1; i >= 0 && out.length < 14; i--) {
    const w = words[i];
    if (!w || /[.,;:!?"'()\[\]{}「」『』〈〉《》\n]/.test(w)) break;
    if (LAW_STOP.has(w)) break;
    if (!LAW_KEEP.has(w) && LAW_END.test(w)) break;
    if (len + 1 + w.length > 60) break;
    out.unshift(w); len += 1 + w.length;
  }
  const name = squeeze(out.join(' '));
  if (!validLaw(name) || LAW_GENERIC.has(name.replace(/\s+/g, ''))) return null;
  let st = at - pre.length + tm.index; for (let k = 1; k < out.length; k++) st -= out[k].length + 1;
  return { law: name, start: Math.max(0, st) };
}

const ART_RE = /제\s*(\d{1,4})\s*조(?:\s*의\s*(\d{1,3}))?(?:\s*제\s*(\d{1,3})\s*항)?/g;
function scanLaw(text) {
  const out = []; ART_RE.lastIndex = 0; let m;
  while ((m = ART_RE.exec(text))) {
    const art = Number(m[1]); if (!art) continue;
    const f = lawBefore(text, m.index); if (!f) continue;
    const sub = m[2] ? Number(m[2]) : 0, para = m[3] ? Number(m[3]) : 0;
    out.push({ kind: 'law', law: f.law, art, sub, para, key: `law:${f.law.replace(/\s+/g, '')}:${art}${sub ? '-' + sub : ''}`, label: `${f.law} 제${art}조${sub ? `의${sub}` : ''}`, at: f.start, len: m.index + m[0].length - f.start });
  }
  return out;
}

const HJ_RE = /((?:19|20)\d{2}|[89]\d)\s{0,3}헌\s{0,3}([가나다라마바사아])\s{0,3}(\d{1,4})(?!\d)/g;
function scanCase(text) {
  const out = [], last = new Date().getFullYear() + 1; HJ_RE.lastIndex = 0; let m;
  while ((m = HJ_RE.exec(text))) {
    if (m.index && /\d/.test(text[m.index - 1])) continue;
    const raw = m[1], y = Number(raw);
    if (raw.length === 2) { if (y < 88) continue; }
    else if (y < 1988 || y > last) continue;
    const n = Number(m[3]); if (!n) continue;
    const yr = raw.length === 2 ? raw : String(y < 2000 ? y - 1900 : y), no = `${yr}헌${m[2]}${n}`;
    const pre = text.slice(Math.max(0, m.index - 30), m.index);
    const dm = /(?:헌재|헌법재판소)?\s*((?:19|20)\d{2})\s*\.\s*(\d{1,2})\s*\.\s*(\d{1,2})\s*\.?\s*(?:선고|자)?\s*$/.exec(pre);
    const date = dm ? `${dm[1]}. ${Number(dm[2])}. ${Number(dm[3])}.` : '';
    out.push({ kind: 'case', no, date, key: `case:${no}`, label: `헌재 ${no}`, at: m.index, len: m[0].length, ref: `헌재 ${date ? date + ' ' : ''}${no}` });
  }
  return out;
}

// kinds as the shelf's own scanCourtCases reads them (longest first: 다카 before 다)
const COURT_KINDS = ['다카', '재다카', '수흐', '재수', '재구합', '재구단', '재고합', '재고단', '재가합', '재가단', '감노', '가합', '가단', '가소', '카합', '카단', '카기', '구합', '구단', '고합', '고단', '고정', '고약', '다', '도', '두', '누', '후', '허', '가', '나', '구', '노', '로', '마', '라', '부', '오', '모', '수', '무', '드', '르', '스', '브', '트', '즈', '크', '프', '흐', '어', '저', '처', '러', '터', '퍼', '아', '우', '슈', '추'];
const COURT_CORE = new Set(['다카', '다', '도', '두', '누', '후', '허']);   // 대법원·하급심 사건번호: context 없이도 읽는다
const COURT_RE = new RegExp(`((?:19|20|42)\\d{2}|[4-9]\\d)\\s{0,3}(${COURT_KINDS.join('|')})\\s{0,3}(\\d{1,7})(?!\\d)(?!\\.\\d)`, 'g');
function scanCourt(text) {
  const out = []; COURT_RE.lastIndex = 0; let m;
  while ((m = COURT_RE.exec(text))) {
    if (m.index && /[\d가-힣]/.test(text[m.index - 1]) && !/(?:[원판]|선고|자)$/.test(text.slice(Math.max(0, m.index - 2), m.index))) continue;
    const kind = m[2], num = Number(m[3]); if (!num) continue;
    const before = text.slice(Math.max(0, m.index - 70), m.index);
    const dm = /((?:19|20)\d{2})\s*\.\s*(\d{1,2})\s*\.\s*(\d{1,2})\s*\.?\s*(?:선고|자)?\s*$/.exec(before);
    const pre2 = dm ? before.slice(0, dm.index) : before;
    const cm = /(대법원|대판|대법|특허법원|[가-힣]{2,10}\s?(?:고등법원|지방법원|행정법원|가정법원|회생법원|군사법원|법원|고법|지법|행법|가법)(?:\s?[가-힣]{2,4}(?:지원|재판부))?)\s*$/.exec(pre2);
    let court = cm ? cm[1].replace(/\s+/g, '') : '';
    if (court === '대판' || court === '대법') court = '대법원';
    const date = dm ? `${dm[1]}. ${Number(dm[2])}. ${Number(dm[3])}.` : '';
    const after = text.slice(m.index + m[0].length, m.index + m[0].length + 14);
    if (!COURT_CORE.has(kind) && !court && !date && !/(?:판결|결정|선고|병합)/.test(before.slice(-16) + after)) continue;
    const no = `${m[1]}${kind}${num}`;
    out.push({ kind: 'court', no, court, date, key: `court:${no}`, label: court ? `${court} ${no}` : no, at: m.index, len: m[0].length, ref: [court, date ? date + ' 선고' : '', no].filter(Boolean).join(' ') });
  }
  return out;
}

function scanCitationsOf(textIn) {
  const text = foldWidth(String(textIn || ''));
  return [...scanLaw(text), ...scanCase(text), ...scanCourt(text)].sort((a, b) => a.at - b.at);
}
export function scanCitations(text) { return scanCitationsOf(text); }

// segments: [{ text, part: 'body' | 'note', ...anything }] → deduped citations, in order of first sight
export function extractCitations(segments = []) {
  const by = new Map(), out = [];
  segments.forEach((seg, si) => {
    const text = foldWidth(String((seg && seg.text) || ''));
    for (const h of scanCitationsOf(text)) {
      let c = by.get(h.key);
      if (!c) {
        c = { kind: h.kind, key: h.key, label: h.label, law: h.law || '', art: h.art || 0, sub: h.sub || 0, para: h.para || 0, no: h.no || '', court: h.court || '', date: h.date || '', ref: h.ref || '', count: 0, body: 0, note: 0, hits: [] };
        by.set(h.key, c); out.push(c);
      } else {
        if (h.kind === 'law' && !c.para && h.para) c.para = h.para;
        if ((h.kind === 'case' || h.kind === 'court') && !c.date && h.date) c.date = h.date;
        if (h.kind === 'court' && !c.court && h.court) { c.court = h.court; c.label = `${h.court} ${c.no}`; }
      }
      c.count++; c.hits.push({ seg: si, at: h.at, len: h.len });
      if (seg && seg.part === 'note') c.note++; else c.body++;
    }
  });
  for (const c of out) {
    if (c.kind === 'court') c.ref = [c.court, c.date ? `${c.date} 선고` : '', c.no].filter(Boolean).join(' ');
    else if (c.kind === 'case') c.ref = `헌재 ${c.date ? c.date + ' ' : ''}${c.no}`;
    else c.ref = `${c.law} 제${c.art}조${c.sub ? `의${c.sub}` : ''}`;
  }
  return out;
}

// a citation as it is written into a footnote
export function citeText(c) {
  if (!c) return '';
  if (c.kind === 'law') return `「${c.law}」 제${c.art}조${c.sub ? `의${c.sub}` : ''}${c.para ? ` 제${c.para}항` : ''}`;
  if (c.kind === 'case') return `헌재 ${c.date ? c.date + ' ' : ''}${c.no} 결정`;
  return [c.court, c.date ? `${c.date} 선고` : '', c.no, '판결'].filter(Boolean).join(' ');
}

export function citeMeta(c) {
  const where = c.body && c.note ? `본문 ${c.body} · 각주 ${c.note}` : c.note ? `각주 ${c.note}회` : `본문 ${c.body}회`;
  if (c.kind === 'law') return `조문 · ${where}`;
  if (c.kind === 'case') return `헌재 결정${c.date ? ` · ${c.date}` : ''} · ${where}`;
  return `${c.court ? c.court + ' · ' : ''}${c.date ? `${c.date} 선고 · ` : ''}판결 · ${where}`;
}

/* ---------------- 각주 하나가 가리키는 문헌의 동일성 ---------------- */

const QUOTES = [['「', '」'], ['『', '』'], ['〈', '〉'], ['《', '》'], ['“', '”'], ['"', '"'], ["'", "'"]];
function quotedSpans(text) {
  const out = [];
  for (let i = 0; i < text.length; i++) for (const [o, c] of QUOTES) if (text[i] === o) {
    const j = text.indexOf(c, i + 1);
    if (j > i + 1) { out.push({ text: text.slice(i + 1, j).trim(), from: i, to: j + 1 }); i = j; break; }
  }
  return out;
}
const authorOf = (seg) => {
  let s = String(seg || '').replace(/^\s*\d{1,3}[).]\s*/, '').trim();
  s = s.replace(/\s+(?:교수|박사|변호사|판사|검사|연구위원|연구원|위원|선생|님)$/, '').trim();
  s = s.replace(/\s*\([^()]*\)\s*$/, '').trim();
  s = s.replace(/\s*(?:외|등|등등|공저|편|엮음)\s*$/, '').trim();
  s = s.split(/[·ㆍ]/)[0].trim();
  s = s.split(/\s+/).at(-1) || '';
  return compact(s);
};
const citeWork = (h) => ({ kind: h.kind, key: h.key, tkey: h.key, who: '', title: '', year: h.date ? h.date.slice(0, 4) : '', journal: '', vol: '', issue: '', venue: '', range: null, pin: null, label: h.label, short: h.label });
const rangeText = (w) => (w && w.range ? `${w.range.from}~${w.range.to}면` : '');
const shortOf = (w) => {
  if (!w) return '';
  if (w.kind === 'law' || w.kind === 'case' || w.kind === 'court') return w.label;
  const j = [w.journal || w.venue, w.vol ? `제${w.vol}권` : '', w.issue ? `제${w.issue}호` : ''].filter(Boolean).join(' ');
  return [w.who || '', w.title ? `「${w.title}」` : '', j, w.year || '', w.range ? rangeText(w) : ''].filter(Boolean).join(' ');
};

// what work a footnote names (its text before any '앞의 글' phrase) → null where it names none (a short form)
export function parseWork(textIn) {
  const text = foldWidth(String(textIn || '')).trim();
  if (!text) return null;
  const spans = quotedSpans(text);
  const followedByArt = (sp) => /^\s*제?\s*\d+\s*조/.test(text.slice(sp.to, sp.to + 14));
  const titleSpan = spans.find((sp) => !followedByArt(sp)) || null;
  // 1) 헌재 결정 · 법원 판결 — 사건번호 (a title text that names one is not the work)
  const hits = [...scanCase(text), ...scanCourt(text)].sort((a, b) => a.at - b.at);
  const outside = hits.find((h) => !spans.some((sp) => h.at >= sp.from && h.at < sp.to));
  if (outside) return citeWork(outside);
  // 2) 논문 · 책: 저자, 「제목」, 『학술지』 제N권 제M호 …, 연도, N면
  const art = articleWork(text, spans, titleSpan);
  if (art) return art;
  // 3) 국가배상법 제5조 / 「국가배상법」 제5조
  const law = scanLaw(text)[0];
  if (law) return citeWork(law);
  if (hits.length && !titleSpan) return citeWork(hits[0]);
  return null;
}

function articleWork(text, spans, titleSpan) {
  if (!titleSpan) return null;
  const segs = text.split(/[,，]/).map((x) => x.trim()).filter(Boolean);
  const title = compact(titleSpan.text);
  if (!title || title.length < 2) return null;
  const firstSeg = segs[0] || '';
  const author = quotedSpans(firstSeg).length || compact(firstSeg).includes(title) ? '' : authorOf(firstSeg);
  let year = '', journal = '', vol = '', issue = '', venue = '', range = null, pin = null;
  // 연도 (사건번호·쪽수 안의 숫자는 빼고 마지막 4자리 연도)
  for (const ym of text.matchAll(/(?:19|20)\d{2}/g)) {
    const y = Number(ym[0]);
    if (y < 1900 || y > new Date().getFullYear() + 1) continue;
    if (ym.index && /\d/.test(text[ym.index - 1])) continue;
    if (/(?:헌|면|쪽|호)\s*$/.test(text.slice(Math.max(0, ym.index - 2), ym.index))) continue;
    year = String(y);
  }
  // 쪽: 범위(1~20면)와 한 면(7면)
  const rm = /(\d{1,4})\s*(?:[~～\-–—∼]|부터)\s*(\d{1,4})\s*(?:면|쪽|p\.)/.exec(text);
  if (rm && Number(rm[1]) && Number(rm[2]) && Number(rm[1]) <= Number(rm[2])) range = { from: Number(rm[1]), to: Number(rm[2]) };
  for (const pm of text.matchAll(/(\d{1,4})\s*(?:면|쪽)/g)) {
    if (rm && pm.index < rm.index + rm[0].length && pm.index + pm[0].length > rm.index) continue;
    const n = Number(pm[1]); if (n > 0 && n < 10000) pin = n;
  }
  // 권호
  const vm = /(?:제\s*)?(\d{1,3})\s*권(?:\s*[,，]?\s*(?:제\s*)?(\d{1,4})\s*호)?/.exec(text);
  const im = /(?:제\s*)?(\d{1,4})\s*호/.exec(text);
  let volAt = -1;
  if (vm) { vol = vm[1]; volAt = vm.index; issue = vm[2] || (/^\s*(?:제\s*)?(\d{1,4})\s*호/.exec(text.slice(vm.index + vm[0].length)) || [])[1] || ''; }
  else if (im) { issue = im[1]; volAt = im.index; }
  else { const pm = /([가-힣A-Za-z][가-힣A-Za-z]{1,14})\s*(\d{1,3})\s*\(\s*(\d{1,4})\s*\)/.exec(text); if (pm) { journal = compact(pm[1]); vol = pm[2]; issue = pm[3]; volAt = pm.index + pm[1].length; } }
  if (volAt >= 0) {
    const sp = [...spans].filter((x) => x !== titleSpan && x.to <= volAt).pop();
    if (sp && compact(sp.text).length >= 2) journal = compact(sp.text);
    else {
      const seg = (text.slice(0, volAt).split(/[,，]/).map((x) => x.trim()).filter(Boolean).pop() || '');
      const j = compact(seg.replace(/^[『「〈《“"']+|[』」〉》”"']+$/g, ''));
      if (j.length >= 2 && j.length <= 24) journal = j;
    }
  } else {
    // no 권호: what stands after the title (after a comma) is a 학술지명 or a 출판사
    const k = segs.findIndex((s) => s.includes(titleSpan.text));
    const nxt = k >= 0 ? (segs[k + 1] || '') : '';
    if (nxt && !/(?:19|20)\d{2}/.test(nxt) && !/(?:면|쪽)\s*$/.test(nxt) && compact(nxt).length >= 2 && compact(nxt).length <= 24) venue = compact(nxt);
  }
  if (!year && !journal && !vol && !issue && !venue && pin == null && !range) return null;
  const kind = journal || vol || issue ? 'article' : 'book';
  const who = author, ti = title;
  const tkey = who || ti ? `${who}|${ti}` : '';
  const key = [kind, who, ti, year, journal, vol, issue, venue, range ? `${range.from}-${range.to}` : ''].join('|');
  return { kind, key, tkey, who, title: ti, year, journal, vol, issue, venue, range, pin, label: shortOf({ kind, who, title: ti, journal, venue, vol, issue, year, range }), short: shortOf({ kind, who, title: ti, journal, venue, vol, issue, year, range }) };
}

// how two works stand to each other: 'same' | 'clash' (same author·title, differing 학술지·권호·연도·면) | 'different' | 'unknown'
export function workRelation(a, b) {
  if (!a || !b) return 'unknown';
  if (a.kind === 'law' || a.kind === 'case' || a.kind === 'court' || b.kind === 'law' || b.kind === 'case' || b.kind === 'court') return a.kind === b.kind && a.key === b.key ? 'same' : 'different';
  if (!a.tkey || !b.tkey) return 'unknown';
  if (a.tkey !== b.tkey) return 'different';
  const both = (x, y) => x !== '' && x != null && y !== '' && y != null;
  const differs = (x, y) => both(x, y) && String(x) !== String(y);
  if (differs(a.year, b.year) || differs(a.journal, b.journal) || differs(a.vol, b.vol) || differs(a.issue, b.issue) || differs(a.venue, b.venue)) return 'clash';
  const inRange = (n, r) => n >= r.from && n <= r.to;
  if (a.range && b.range && !(a.range.from <= b.range.to && b.range.from <= a.range.to)) return 'clash';
  if (a.range && b.pin != null && !inRange(b.pin, a.range)) return 'clash';
  if (b.range && a.pin != null && !inRange(a.pin, b.range)) return 'clash';
  return 'same';
}

/* ---------------- 각주 검사: 빈 각주 · 중복 인용 · 앞의 글/위의 글 참조 · 출처 대조 ---------------- */

const REF_WORDS = '앞의\\s*(?:글|논문|저서|연구|판결|결정)|앞글|위의\\s*(?:글|논문|판결|결정)|위\\s*글|같은\\s*(?:글|논문)|상게|전게|동\\s*글';
const REF_NUM_RE = new RegExp(`(${REF_WORDS})\\s*(?:[（(\\[［]\\s*(?:주|각주|註)\\s*(\\d{1,3})(?!\\d)[^)）\\]］]{0,24}[)）\\]］]|[,·ㆍ]?\\s*(?:주|각주|註)\\s*(\\d{1,3})(?!\\d))`, 'g');
const REF_BARE_RE = new RegExp(`(${REF_WORDS})`, 'g');
const refsOf = (text) => {
  const numbered = [...text.matchAll(REF_NUM_RE)].map((m) => ({ from: m.index, to: m.index + m[0].length, word: squeeze(m[1]), num: Number(m[2] || m[3]) }));
  const bare = [...text.matchAll(REF_BARE_RE)].filter((m) => !numbered.some((n) => m.index < n.to && m.index + m[0].length > n.from)).map((m) => ({ from: m.index, to: m.index + m[0].length, word: squeeze(m[1]), num: 0 }));
  return [...numbered, ...bare].sort((a, b) => a.from - b.from);
};
const NOISE = /[\s\u00a0\u200b\ufeff.,;:·ㆍ'"“”‘’()\[\]{}<>〈〉《》「」『』\-–—~…\/\\|*_+=`^#@!?]/g;
const isEmptyNote = (t) => !String(t || '').replace(NOISE, '');
const normNote = (t) => foldWidth(String(t || '')).toLowerCase().replace(/[ㆍ•‧⋅]/g, '·').replace(/，/g, ',').replace(/[．。]/g, '.').replace(/["'“”‘’「」『』]/g, '').replace(/\s+/g, '').replace(/\.+$/, '');

export function checkNotes(notes = []) {
  const list = notes.map((n, i) => ({ no: Number(n && n.no) || i + 1, text: foldWidth(String((n && n.text) || '')) }));
  const total = list.length, issues = [];
  /* 빈 각주 · 중복 인용 (정규화된 텍스트) */
  const seen = new Map();
  list.forEach((n, i) => {
    if (isEmptyNote(n.text)) { issues.push({ kind: 'empty', i, no: n.no, headline: `빈 각주 — 주 ${n.no}`, detail: '내용이 비어 있습니다. 채우거나 각주를 지우세요.' }); return; }
    const k = normNote(n.text), j = seen.get(k);
    if (j !== undefined) issues.push({ kind: 'duplicate', i, no: n.no, of: list[j].no, ofI: j, headline: `중복 인용 — 주 ${n.no} = 주 ${list[j].no}`, detail: `주 ${list[j].no}의 각주와 내용이 같습니다.` });
    else seen.set(k, i);
  });
  /* 문헌과 참조 */
  const refsAt = list.map((n) => refsOf(n.text));
  const own = list.map((n, i) => { const r = refsAt[i][0]; return parseWork(r ? n.text.slice(0, r.from) : n.text); });
  const headAuthors = list.map((n, i) => { const r = refsAt[i][0], head = r ? n.text.slice(0, r.from) : n.text, first = head.split(/[,，]/)[0] || ''; if (quotedSpans(first).length) return ''; const a = authorOf(first); return a.length >= 2 ? a : ''; });
  const pins = list.map((n) => pinOf(n.text));
  const resolved = new Array(total).fill(undefined);
  const prevWithNo = (N, i) => { for (let j = i - 1; j >= 0; j--) if (list[j].no === N) return j; return -1; };
  const hasLaterNo = (N, i) => list.some((x, k) => k > i && x.no === N);
  const resolve = (i, seenSet = new Set()) => {
    if (j_ok(resolved[i])) return resolved[i];
    if (seenSet.has(i)) return null;
    seenSet.add(i);
    let w = own[i];
    if (!w) { const r = refsAt[i][0]; if (r) { const j = r.num ? prevWithNo(r.num, i) : (/^위/.test(r.word) ? i - 1 : -1); if (j >= 0) w = resolve(j, seenSet); } }
    resolved[i] = w || null; return resolved[i];
  };
  const j_ok = (x) => x !== undefined;
  const firstSame = (w, before) => { for (let m = 0; m < before; m++) if (workRelation(resolve(m), w) === 'same') return m; return -1; };
  const clashPeers = (w, before, pin) => {
    const out = [];
    for (let m = 0; m < before; m++) {
      const vm = resolve(m); if (workRelation(vm, w) !== 'clash') continue;
      if (pin == null || (vm && ((vm.range && pin >= vm.range.from && pin <= vm.range.to) || vm.pin === pin))) out.push(m);
    }
    return out;
  };
  let refs = 0;
  const clashNoted = new Set(), pairSeen = new Set();
  const workId = (w) => (!w ? '' : w.kind === 'law' || w.kind === 'case' || w.kind === 'court' ? w.key : [w.kind, w.who, w.title, w.year, w.journal, w.vol, w.issue, w.venue].join('|'));   // (쪽은 빼고: 같은 논문의 다른 인용면은 한 쌍)
  const pairKey = (a, b) => [workId(a), workId(b)].sort().join(' ~ ');
  const push = (it) => { issues.push(it); if (it.kind === 'source') clashNoted.add(it.i); };
  const sourceIssue = (i, other, w, w2, opening) => {
    const pk = pairKey(w, w2); if (pairSeen.has(pk)) return false;
    pairSeen.add(pk);
    push({ kind: 'source', i, no: list[i].no, peer: other, headline: `출처 대조 필요 — 주 ${list[i].no}`,
      detail: `${opening || `주 ${list[other].no}과`} 저자·제목·연도는 같지만 학술지·권호가 다릅니다(${shortOf(w)} ↔ ${shortOf(w2)}). 별개 문헌으로 두었습니다.` });
    return true;
  };
  list.forEach((n, i) => {
    for (const r of refsAt[i]) {
      const above = /^위/.test(r.word);
      const numbered = r.num > 0;
      let j = -1, wi = null, wj = null;
      if (numbered) {
        j = prevWithNo(r.num, i);
        if (j < 0) {
          const detail = n.no === r.num ? `주 ${r.num}은(는) 자기 자신의 각주입니다.` : hasLaterNo(r.num, i) ? `주 ${r.num}은(는) 뒤쪽 각주입니다. 앞의 각주만 가리킬 수 있습니다.` : `가리키는 주 ${r.num}이(가) 없습니다 (전체 ${total}개).`;
          issues.push({ kind: 'ref', i, no: n.no, reason: n.no === r.num ? 'self' : hasLaterNo(r.num, i) ? 'forward' : 'missing', target: r.num, headline: `‘앞의 글’ 불일치 — 주 ${n.no}`, detail });
          continue;
        }
      } else if (above) {
        if (i === 0) { issues.push({ kind: 'ref', i, no: n.no, reason: 'none', target: 0, headline: `‘앞의 글’ 불일치 — 주 ${n.no}`, detail: '가리킬 앞 각주가 없습니다.' }); continue; }
        j = i - 1;
      } else {
        // '앞의 글' (no number): the first citation of the same work
        if (!own[i]) continue;   // which work it means cannot be told
        j = firstSame(own[i], i);
        if (j < 0) {
          const peer = clashPeers(own[i], i, pins[i])[0];
          if (peer !== undefined) { sourceIssue(i, peer, resolve(peer), own[i], `앞서 인용한 주 ${list[peer].no}과`); continue; }
          issues.push({ kind: 'ref', i, no: n.no, reason: 'none', target: 0, headline: `‘앞의 글’ 불일치 — 주 ${n.no}`, detail: '앞서 같은 문헌을 인용한 각주가 없습니다.' }); continue;
        }
      }
      wj = resolve(j); wi = own[i] || wj;
      const ha = headAuthors[i];
      if (!own[i] && wi === wj && ha && wj && wj.who && ha !== wj.who) {
        issues.push({ kind: 'ref', i, no: n.no, reason: 'different', target: list[j].no, targetI: j, headline: `‘앞의 글’ 불일치 — 주 ${n.no}`, detail: `주 ${list[j].no}은(는) ${wj.who}의 문헌이라, 이 각주의 저자 ${ha}와 다릅니다.` });
        continue;
      }
      const rel = workRelation(wi, wj);
      if (rel === 'clash') { if (sourceIssue(i, j, wj, wi, `${above ? '‘위의 글’이 가리키는' : '‘앞의 글’이 가리키는'} 주 ${list[j].no}(${shortOf(wj)})과`)) continue; continue; }
      if (rel === 'different') {
        const m = firstSame(wi, i);
        if (m >= 0 && m !== j) issues.push({ kind: 'ref', i, no: n.no, reason: 'first', target: list[j].no, targetI: j, first: list[m].no, firstI: m, headline: `‘앞의 글’ 불일치 — 주 ${n.no}`, detail: `‘주 ${list[j].no}’을 가리키지만 같은 문헌의 첫 인용은 주 ${list[m].no}입니다.` });
        else issues.push({ kind: 'ref', i, no: n.no, reason: 'different', target: list[j].no, targetI: j, headline: `‘앞의 글’ 불일치 — 주 ${n.no}`, detail: `주 ${list[j].no}은(는) 다른 문헌의 각주입니다.` });
        continue;
      }
      // 같은 문헌(또는 확인 불가): 쪽과 첫 인용 번호
      const pin = pins[i];
      if (pin != null && wj && wj.range && !(pin >= wj.range.from && pin <= wj.range.to)) {
        const peer = clashPeers(wj, i, pin)[0];
        if (peer !== undefined) { sourceIssue(i, j, wj, resolve(peer), `가리키는 주 ${list[j].no}(${shortOf(wj)})에 ${pin}면이 없고, 같은 저자·제목의 주 ${list[peer].no}(${shortOf(resolve(peer))})에 있습니다.`); continue; }
        issues.push({ kind: 'ref', i, no: n.no, reason: 'page', target: list[j].no, targetI: j, headline: `‘앞의 글’ 불일치 — 주 ${n.no}`, detail: `가리키는 주 ${list[j].no}의 범위(${rangeText(wj)}) 밖의 면수 ${pin}면입니다.` });
        continue;
      }
      const key = wi || wj;
      const m = firstSame(key, i);
      if (m >= 0 && m !== j) {
        issues.push({ kind: 'ref', i, no: n.no, reason: 'first', target: list[j].no, targetI: j, first: list[m].no, firstI: m, headline: `‘앞의 글’ 불일치 — 주 ${n.no}`, detail: `‘주 ${list[j].no}’을 가리키지만 같은 문헌의 첫 인용은 주 ${list[m].no}입니다.` });
        continue;
      }
      refs++;
    }
  });
  /* 같은 저자·제목·연도에 학술지·권호가 다른 문헌 쌍 — 참조와 따로 한 번 더 남긴다 */
  list.forEach((n, i) => {
    if (clashNoted.has(i) || !own[i]) return;
    for (let m = 0; m < i; m++) {
      const wm = resolve(m); if (workRelation(wm, own[i]) !== 'clash') continue;
      if (sourceIssue(i, m, wm, own[i], `주 ${list[m].no}과`)) break;
    }
  });
  issues.sort((a, b) => a.i - b.i || ['empty', 'duplicate', 'ref', 'source'].indexOf(a.kind) - ['empty', 'duplicate', 'ref', 'source'].indexOf(b.kind));
  const sequential = total > 0 && list.every((n, i) => n.no === list[0].no + i);
  const numbering = sequential ? (total === 1 ? `${list[0].no}` : `${list[0].no}–${list[total - 1].no}`) : '';
  const pass = total ? [numbering ? `번호 순서 ${numbering}` : '', refs ? `‘앞의 글’ 참조 ${refs}개 정상` : ''].filter(Boolean).join(' · ') : '';
  return { total, issues, need: issues.length, refs, numbering, pass, ok: !issues.length };
}

function pinOf(text) {
  const t = foldWidth(String(text || ''));
  const rm = /(\d{1,4})\s*(?:[~～\-–—∼]|부터)\s*(\d{1,4})\s*(?:면|쪽|p\.)/.exec(t);
  let pin = null;
  for (const pm of t.matchAll(/(\d{1,4})\s*(?:면|쪽)/g)) {
    if (rm && pm.index < rm.index + rm[0].length && pm.index + pm[0].length > rm.index) continue;
    const n = Number(pm[1]); if (n > 0 && n < 10000) pin = n;
  }
  return pin;
}

/* ---------------- 점검 보고서 (텍스트 복사) ---------------- */

export function reportText(result = {}, { title = '', cites = [] } = {}) {
  const L = ['연구실 1502호 · 문서 점검 보고서'];
  if (title) L.push(`문서: ${title}`);
  const need = result.need || 0;
  L.push(`각주 ${result.total || 0} · 인용 ${cites.length} · ${need ? `확인 필요 ${need}` : '이상 없음'}`);
  L.push('');
  L.push(`■ 원문 바로 확인 (인용 ${cites.length})`);
  if (!cites.length) L.push('(찾은 인용이 없습니다)');
  cites.forEach((c, i) => L.push(`${i + 1}. ${c.label} — ${citeMeta(c)}`));
  L.push('');
  L.push('■ 각주·인용 자동 검증');
  if (!(result.issues || []).length) L.push('발견된 문제가 없습니다.');
  for (const it of result.issues || []) L.push(`! ${it.headline}: ${it.detail}`);
  if (result.pass) L.push(`✓ ${result.pass}`);
  return L.join('\n');
}
