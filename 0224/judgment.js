// Whether a text is a court's judgment, and which one. In doubt it is none: a case note opens with the same citation
import { courtDate, courtFiledBy } from './laws.js';

export const squash = (t) => String(t || '').replace(/[\s\u200b]+/g, '');
const COURT = /^(?!헌법재판소)(?:제?\d*[가-힣]+ ?){0,3}[가-힣]*(?:법원|고법|지법|행법|가법|법회의)(?: ?\(?(?:[가-힣]+ ?){1,2}\)?)?$/;
export const isCourt = (t) => String(t || '').length < 41 && COURT.test(String(t || '').trim());
const CITED = /^\[?(.{3,40}?)\s*((?:19|20|42)\d{2}\s?\.\s?\d{1,2}\s?\.\s?\d{1,2})\s?\.?\s*(?:선고|자|고지)?\s*(\d.*?)\s*(전원합의체)?\s*(?:위헌(?:법률심판)?제청\s?)?(판\s?결|결\s?정|명\s?령)(?:\]|\s*\[(.+)\])?$/;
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
export const filedBy = (no, day) => courtFiledBy(no.slice(0, 4), day);
// a line that is one judgment's whole citation and nothing else, but for what the case is called
function cited(line) {
  const m = CITED.exec(String(line || '').trim()), day = m && isCourt(m[1]) && courtDate(m[2]), nos = day ? numbersOf(m[3]) : [];
  if (!nos.length || !filedBy(nos[0], day)) return null;
  return { court: m[1], day, no: nos[0], nos, kind: squash(m[5]), enbanc: !!m[4], name: m[6] || '' };
}
const OWN = /^【?(?:판시사항|판결요지|결정요지|참조조문|전문|주문|사건\d|(?:원고|피고|피고인|신청인|재항고인|상고인|항소인)(?![은는이가의도]))/;
const WRITER = /^[가-힣]{2,4}[*†‡\d)]*$|(?:교수|강사|연구관|연구원|박사|변호사)[*†‡)]*$|판례(?:연구|해설|회고)|^(?:목차|초록|국문초록|국문요약|주제어)/;
const NOTED = /평석|(?<!재심)대상(?:판결|결정)|법학전문대학원(?:교수|강사|부교수|조교수)|^\*.*(?:교수|강사|변호사|박사|판사|연구)/;
// a quick no, from the first page alone: a judgment opens with its court
export const opensWithCourt = (lines) => lines.slice(0, 12).some((l) => /^.{0,24}(?:법원|고법|지법|행법|가법|법회의)/.test(squash(l)));
// lines: a file's first ones → { court, day: '2031-06-25' or '' (not printed), no, nos: all joined in it, kind, enbanc, name } or null
export function judgmentOf(lines) {
  const L = lines.map((l) => String(l).trim()).filter(Boolean), all = L.map(squash), F = all.slice(0, 60);
  if (F.some((l) => NOTED.test(l))) return null;
  const s = all.findIndex((l) => /^【?사건】?(?:\d|$)/.test(l)), own = s < 0 ? { nos: [], name: '' } : caseLine(L[s].replace(/^【?사\s*건】?\s*/, '') || L[s + 1]);
  // the whole citation first, then the judgment's own parts, and nobody's name between
  const at = L.slice(0, 4).findIndex(cited);
  if (at >= 0) {
    const from = F.findIndex((l, i) => i > at && (OWN.test(l) || isCourt(l))), is = cited(L[at]), same = own.nos.includes(is.no);
    if (from < 0 || from - at > 5 || F.slice(0, from).some((l, i) => i !== at && WRITER.test(l))) return null;
    // ('[사건명][공2031하,1000]' below it; above it where the citation itself stands in brackets)
    const name = is.name || (/^\[(.+)\]$/.exec(L[at + 1]) || [])[1]?.split('][')[0] || (L[at][0] === '[' && L[at - 1]) || (same && own.name) || '';
    return { ...is, nos: [...new Set([...is.nos, ...(same ? own.nos : [])])], name: squash(name) === squash(own.name) ? own.name : name };   // (there with its spaces)
  }
  // as the court prints it: the court alone on a line, then 판결, then 사건 with its number, then 주문
  const c = F.slice(0, 4).findIndex(isCourt), k = F.slice(0, 8).findIndex((l) => /^(?:전원합의체)?(?:위헌(?:법률심판)?제청)?(?:판결|결정|명령)$/.test(l));
  if (c < 0 || k < c || s < k || s > 14 || !own.nos.length || !F.some((l) => /^【?주문】?/.test(l))) return null;
  const said = L.find((l, i) => /^【?(?:판결|결정)?선고일?】?\d/.test(F[i])), day = courtDate((/(?:19|20)\d{2}\s?\.\s?\d{1,2}\s?\.\s?\d{1,2}/.exec(said) || [''])[0]);
  return { court: F[c], day: filedBy(own.nos[0], day) ? day : '', no: own.nos[0], nos: own.nos, kind: F[k].slice(-2), enbanc: F.slice(c, k + 1).some((l) => /전원합의체/.test(l)), name: own.name };
}
