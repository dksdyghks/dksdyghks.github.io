// Whether a text is a court's judgment (or a decision of 헌법재판소), and which one. In doubt it is none: a case note opens with
// the same citation
import { courtDate, courtFiledBy, courtName } from './laws.js';
import { partHeads } from './cases.js';

export const squash = (t) => String(t || '').replace(/[\s\u200b]+/g, '');
// (before it only its place, or an army's unit; after it only its branch: '평석 대법원', '서울행정법원 판사 …' and '수소법원' are none)
const COURT = /^(?:대법원|특허법원|[가-힣]{2,6} ?(?:(?:고등|지방|행정|가정|회생|복심|민사|형사|[동서남북]부)법원|고법|지법|행법|가법)|[가-힣\d ]{0,20}(?:군사법원|군법회의))(?: ?\([가-힣 ]{2,8}\)| ?[가-힣]{2,6} ?(?:지원|부|[시군]법원)){0,2}$/;
export const isCourt = (t) => String(t || '').length < 41 && COURT.test(String(t || '').trim());
const CITED = /^\[?(.{3,40}?)\s*((?:19|20|42)\d{2}\s?\.\s?\d{1,2}\s?\.\s?\d{1,2})\s?\.?,?\s*(?:선고|자|고지)?,?\s*((?:\([가-힣]{2,6}\)\s?)?\d.*?)\s*(전원합의체)?\s*(?:위헌(?:법률심판)?제청\s?)?(판\s?결|결\s?정|명\s?령)(?:\]|\s*[[【](.+)[\]】])?$/;
// 헌재's: '헌재 2031. 5. 29. 2028헌마1234등', '[2031. 5. 29. 2028헌마1234, 2029헌바2(병합) 전원재판부]', '[전원재판부 2028헌마1234, 2031. 5. 29.]'
export const CC = '헌법재판소';
const CC_CITED = /^([[(]?)(헌법재판소|헌재)?\s*((?:19|20)\d{2}\s?\.\s?\d{1,2}\s?\.\s?\d{1,2})\s?\.?\s*(?:선고|자|고지)?\s*(\d.*?)\s*(?:(?:전원|제\s?\d\s?지정)재판부|全員裁判部)?\s*(?:결\s?정)?(?:[\])]|,\s*(?:헌?판례?집|헌공|공보).*|\s*\[(.+)\])?$/;
const CC_TURNED = /^\[(?:(?:전원|제\s?\d\s?지정)재판부|全員裁判部)\s*(\d.*?),\s*((?:19|20)\d{2}\.\s?\d{1,2}\.\s?\d{1,2})\.?\]$/;
const NUMBER = /(?:((?:19|20|42)?\d{2}\s?[가-힣]{1,4})\s?)?(\d{1,7})/g;
const LEAD = /^(?:[\d\s,，·ㆍ]|\([^()]{1,12}\)|(?<=\d\s?)[가-힣]{1,4}(?=\s?\d))+/;
// a head's 사건 line, '2027다1, 2(병합) 소유권이전등기' → its numbers, and what the case is called
const caseLine = (t) => { const s = String(t || '').trim(), n = (LEAD.exec(s) || [''])[0]; return { nos: numbersOf(n), name: n && s.slice(n.length).trim() }; };
// '2027다1, 2(병합), 2028다3' → 2027다1, 2027다2, 2028다3
function numbersOf(text) {
  const out = [];
  let kind = '', rest = String(text || '').replace(/\([^()]{1,12}\)/g, ',').replace(/\s*등$/, '');
  rest = rest.replace(NUMBER, (all, k, n) => { if (k) kind = squash(k); if (kind) out.push(kind + Number(n)); return kind ? '' : all; });
  return !/[^\s,，·ㆍ]/.test(rest) ? [...new Set(out)] : [];
}
// (not one given before the year it was filed in)
const filedBy = (no, day) => courtFiledBy(no.slice(0, 4), day);
// a line that is one judgment's whole citation and nothing else, but for what the case is called (more: '… 등', others are joined in it)
export function cited(line) {
  const l = String(line || '').trim(), court = CITED.exec(l), m = isCourt(court?.[1]) && court, c = !m && CC_CITED.exec(l), t = !m && !c && CC_TURNED.exec(l);
  const [day, said] = m ? [m[2], m[3]] : c && (c[1] || c[2]) ? [c[3], c[4]] : t ? [t[2], t[1]] : [], on = day && courtDate(day), nos = on ? numbersOf(said) : [];
  if (!nos.length || !filedBy(nos[0], on) || !(m || nos.every((n) => /헌/.test(n)))) return null;
  return { court: m ? m[1] : CC, day: on, no: nos[0], nos, ...(/등$/.test(said) && { more: true }), kind: m ? squash(m[5]) : '결정', enbanc: !!m?.[4], name: (m ? m[6] : c?.[5]) || '' };
}
const OWN = /^【?(?:판시사항|판결요지|결정요지|참조조문|심판대상조문|전문|주문|사건\d|당사자|(?:원고|피고|피고인|신청인|재항고인|상고인|항소인|청구인)(?![은는이가의도]))|^【[^】]{0,20}(?:인|고|방|채권자|채무자|법원|검사|검찰관|사건|판결|결정)】/;
const PARTY = /^(?:【|[가-힣]{0,6}(?:(?:청구|항소|상고|신청|항고)인|원고|피고|상대방|청구자|본인)|제청법원|채권자|채무자|당해사건|(?:판결|결정)?선고|변론|(?:제1심|원심|환송)[판결]|검사|변호인|주문)|^.{0,3}$/, ANOTHER = /^(?:19|20)?\d{2}\s?[가-힣]{1,4}\s?\d/;
// (what a name of a case ends with, alone on a second line: 사건, 위헌소원)
const TAIL = /(?:사건|확인|제청|취소|청구|배상|무효|위반|방해|여부|심판|처분|쟁의)[\])]?$|^(?:위헌)?소원$/;
const WRITER = /^[가-힣]{2,4}(?:[·ㆍ,][가-힣]{2,4})*[*†‡\d)]*$|^[\u3400-\u9fff]{2,4}$|법원[가-힣]{0,4}(?:판사|연구관)|(?:교수|강사|연구관|연구원|박사|변호사|판사|검사)[*†‡)]*$|판례(?:연구|해설|회고)|^(?:목차|초록|국문초록|국문요약|주제어)|[a-z]{4}/;
const NOTED = /평석|(?<!재심|심판)대상(?:판결|결정)|법학전문대학원(?:교수|강사|부교수|조교수)|^\*.*(?:교수|강사|변호사|박사|판사|연구)|^【(?:해설|연구|검토|평가)】$|^(?:해설|참고문헌|[ⅠI1]\.(?:서론|머리말|들어가).*)$/;
// between a citation and the judgment's first part: [what the case is called]〈…〉[공2031하,1000], 확정
const BRACKETED = /\[(?:[^[\]]|\[[^[\]]*\])+\]|〈[^〉]+〉/g, PLACED = /^(?:(?:각공?|공|집|하집|판례집|헌공|(?:법원|판례)공보)\s?\d.*|미간행.*|(?:(?:재?항고|상고|항소)(?:취하|기각)?)?\s?(?:확정)?)$/;
// what a site or a browser prints over its pages
const PRINTED = /정보센터|법률정보|https?:|^\d{2,4}[./-].*(?:오[전후] \d|\d:\d\d\s+\S)/;
// the day over the judges' names, where a 결정 bears it (a day in what is annexed is not the judgment's)
const DAY = /^(?:19|20)\d{2}\. ?\d{1,2}\. ?\d{1,2}\.?$/, ON = /(?:19|20)\d{2}\s?\.\s?\d{1,2}\s?\.\s?\d{1,2}/;
export const JUDGE = /^(?!.*의견)(?:재판장|판사|대법관|대법원(?:장|판사))\s[^\n.]{2,200}$/m;
const dayAtEnd = (lines) => courtDate(lines.findLast((l, i) => DAY.test(l) && lines.slice(i + 1, i + 5).some((x) => JUDGE.test(x))));
// the day of a judgment read from its head (is), else from its end; '' where neither says it
export function dayOf(is, lines) { const day = is.day || dayAtEnd(lines); return day && filedBy(is.no, day) ? day : ''; }
// a quick no, from the first page alone: a judgment opens with its court
export const opensWithCourt = (lines) => lines.slice(0, 12).some((l) => /^.{0,24}(?:법원|고법|지법|행법|가법|법회의)/.test(squash(l)));
// (a line that ran on over the next)
const whole = (parts) => parts.join(/\s/.test(parts[0]) ? ' ' : '');
// lines: a file's first ones → { court, day: '2031-06-25' or '' (not printed), no, nos: all joined in it, kind, enbanc, name } or null
export function judgmentOf(lines) {
  const L = lines.map((l) => String(l).trim()).filter(Boolean).filter((l, i) => i > 4 || !PRINTED.test(l));
  let at = 0, is = null;   // the whole citation on top, or in brackets under what the case is called; a long one runs on over a second line
  for (let i = 0; i < 8 && !is; i++) for (let n = 1; n < 4 && !is && (!i || /^[[(]/.test(L[i])); n++) if ((is = cited(L.slice(i, i + n).join(' ')))) L.splice(at = i, n, L.slice(i, i + n).join(' '));
  const all = L.map(squash), F = all.slice(0, 60);
  if (F.some((l) => NOTED.test(l))) return null;
  const s = all.findIndex((l) => /^【?사건】?(?:(?:\([가-힣]{2,6}\))?\d|$)/.test(l)), said = s < 0 ? '' : L[s].replace(/^【?사\s*건】?\s*/, ''), own = caseLine(said || L[s + 1]);
  if (own.nos.length) {   // (the rest of its name, and the others joined in it, each on a line of its own)
    const next = L.slice(said ? s + 1 : s + 2, s + 12), more = next.slice(0, Math.max(0, next.findIndex((l) => PARTY.test(squash(l)) || /^\S(?:\s+\S){2}/.test(l)))), first = more.findIndex((l) => ANOTHER.test(l));
    if (own.name) own.name = whole([own.name, ...more.slice(0, first < 0 ? 2 : first)]);
    own.nos = [...new Set([...own.nos, ...more.filter((l) => ANOTHER.test(l)).flatMap((l) => caseLine(l).nos)])];
  }
  // over it what the case is called and no more (run on over several lines or not), under it where it is printed, then the judgment's own
  // parts: nobody's name between
  if (is) {
    const from = F.findIndex((l, i) => i > at && (OWN.test(l) || isCourt(l) || l === CC)), set = L.slice(at + 1, from).join('\n'), same = own.nos.includes(is.no);
    // (사기 or 손해배상 alone over it is no writer)
    const paper = F.slice(0, at).some((l, i) => (i < at - 1 ? L[i].length < 16 || WRITER.test(l) : WRITER.test(l) && !(at === 1 ? L[1][0] === '[' : TAIL.test(l) || /[·ㆍ,(]$/.test(F[i - 1]))));
    if (from < 0 || paper || set.replace(BRACKETED, '').split('\n').some((l) => !PLACED.test(l.trim()))) return null;
    const under = (set.match(BRACKETED) || []).map((x) => x.replace(/^\[([^]*)\]$/, '$1')).filter((x) => !PLACED.test(squash(x))).join(' ');
    const name = is.name || whole(under.split('\n')) || (at && whole(L.slice(0, at))) || (same && own.name) || '';
    return { ...is, nos: [...new Set([...is.nos, ...(same ? own.nos : [])])], name: squash(name) === squash(own.name) ? own.name : name };   // (there with its spaces)
  }
  // as the court prints it: the court alone on a line, then 판결, then 사건 with its number, then 주문
  const c = F.slice(0, 6).findIndex((l) => isCourt(l) || l === CC), k = F.slice(0, 10).findIndex((l) => /^(?:전원합의체)?(?:위헌(?:법률심판)?제청)?(?:판결|결정|명령)$/.test(l));
  if (c < 0 || k < c || s < k || s > 16 || !own.nos.length || !all.some((l) => /^【?주문】?/.test(l))) return null;
  // its day beside 선고, or in the cell after it (not of two days one under the other, whose is whose)
  const on = L.find((l, i) => (/^【?(?:(?:판결|결정)?선고|결정)(?:일시|일자|일)?】?\d/.test(F[i]) ? l : /^(?:(?:판결|결정)?선고|결정)(?:일시|일자|일)?$/.test(F[i - 1]) && ON.exec(l)?.index === 0 && !ON.test(L[i + 1]))), day = courtDate((ON.exec(on) || [''])[0]);
  return { court: F[c].replace(/법원(?=[가-힣]+(?:지원|재판부))/, '법원 '), day: filedBy(own.nos[0], day) ? day : '', no: own.nos[0], nos: own.nos, kind: F[k].slice(-2), enbanc: F.slice(c, k + 1).some((l) => /전원합의체/.test(l)), name: own.name };
}

/* ---------- as a note cites it ---------- */
// '2027다1, 2, 2028다3' (more than `most` of them: … 등)
const numbers = (nos, most, more) => nos.slice(0, most).map((n, i) => { const kind = (x) => x?.replace(/\d+$/, ''); return i && kind(n) === kind(nos[i - 1]) ? n.slice(kind(n).length) : n; }).join(', ') + (more || nos.length > most ? ' 등' : '');
export const dotted = (day) => (day ? day.split('-').map(Number).join('. ') + '.' : '');
const said = (is, most) => {
  const on = dotted(is.day);
  return is.court === CC ? `헌재 ${on} ${most > 3 && is.nos.length > 1 ? numbers(is.nos, most, is.more) : is.no + (is.nos.length > 1 || is.more ? '등' : '')}` : `${is.court} ${on}${is.kind === '판결' ? ' 선고' : '자'} ${numbers(is.nos, most, is.more)} ${is.enbanc ? '전원합의체 ' : ''}${is.kind}`;
};
export const citation = (is) => said(is, 3);
// kept with the file (its title): all its numbers, and what the case is called
export function heading(is) { const all = said(is, 12), name = is.name.trim().slice(0, 280 - all.length); return name ? `${all} [${name}]` : all; }
// a file of the shelf as the judgment in it, by the title kept or by its own name; null for a paper
export const caseOf = (f) => (f ? cited(f.title) || cited(String(f.name || '').replace(/\.(?:pdf|hwpx?)$/i, '')) : null);
export const sameCase = (a, b) => !!a && !!b && courtName(a.court) === courtName(b.court) && (!a.day || !b.day || a.day === b.day) && a.nos.some((n) => b.nos.includes(n));

/* ---------- its pages ---------- */
// a page's lines as they are set, each with the height it starts at
export function linesOf(page) {
  const out = [];
  let l = null;
  for (const it of page?.items || []) {
    l ||= { s: '', y: null }; l.s += it.s;
    if (it.s.trim()) l.y ??= it.y - it.h;
    if (it.eol) { out.push(l); l = null; }
  }
  return l ? [...out, l] : out;
}
// ('주　　문' → 주문)
export const label = (t) => (/\S\S/.test(t) ? t.replace(/\s+/g, ' ').trim() : squash(t).replace(/(?<=취지)및/, ' 및 '));
export const PART = /^(?:판시사항|(?:판결|결정)요지|참조(?:조문|판례)|전문|주문|이유|[가-힣]{0,6}취지(?:및[가-힣]{2,6}취지)?)$/;
// a judgment's 목차: its parts by the court's own words (주문, 이유, 반대의견 …) among the headings found by their looks (had).
// texts: its pages' words; pageAt(n): that page as it is set, for the very height a part starts at
export async function contentsOf(texts, had, pageAt) {
  const L = texts.flatMap((t, page) => String(t || '').split('\n').map((s, i, all) => ({ s, page, down: i / all.length }))), F = L.map((l) => squash(l.s)), bare = F.map((l) => l.replace(/[【】]/g, ''));
  const alone = bare.indexOf('주문'), from = alone < 0 ? bare.findIndex((l) => /^주문(?!과)/.test(l)) : alone;
  const parts = partHeads(L.map((l, i) => (PART.test(bare[i]) ? `【${bare[i]}】` : l.s)));
  const out = L.flatMap(({ page, down }, i) => {
    const title = i === from ? '주문' : PART.test(bare[i]) ? label(L[i].s.replace(/[【】]/g, '')) : i < from ? '' : parts[i]?.name || '';
    return !title || title === '전문' || had.some((h) => h.page === page && squash(h.title).slice(0, 12) === squash(title).slice(0, 12)) ? [] : [{ title, level: /^\d/.test(title) ? 2 : 1, page, down, starts: F[i].slice(0, 12) }];
  });
  for (const n of new Set(out.map((x) => x.page))) {
    const page = await pageAt(n), lines = linesOf(page).map((l) => ({ ...l, s: squash(l.s) }));
    let k = 0;
    for (const x of out.filter((o) => o.page === n)) {
      const i = lines.findIndex(({ s, y }, j) => j >= k && y != null && s.length > 1 && (s.startsWith(x.starts) || x.starts.startsWith(s)));
      x.y = i < 0 ? page.H * x.down : lines[i].y;
      if (i >= 0) k = i + 1;
    }
  }
  return [...had, ...out.map(({ title, level, page, y }) => ({ title, level, page, y }))].sort((a, b) => a.page - b.page || a.y - b.y);
}
