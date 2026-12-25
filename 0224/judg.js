// A judgment's file (PDF, 한글) as the judgment laws.courtCase gives: 판시사항, 요지, 참조조문, 참조판례 and the whole text, with
// the row it is listed by
import { courtDate } from './laws.js';
import { judgmentOf, opensWithCourt, isCourt, filedBy, squash } from './judgment.js';
import { readPdf, readHwp } from './judg-read.js';

const NOTES = { 판시사항: 'points', 판결요지: 'summary', 결정요지: 'summary', 참조조문: 'laws', 참조판례: 'cites' };
const HEADS = /^(?:판시사항|(?:판결|결정)요지|참조(?:조문|판례)|전문|주문|이유|[가-힣]{0,6}취지(?:및[가-힣]{2,6}취지)?)$/;
const OPENS = /^(?:판결|결정|명령|전원합의체|제\d+[가-힣]*부|전문|주문|이유)$/;   // (with the court's name: where the judgment itself begins)
// ('주　　문' → 주문)
const label = (t) => (/\S\S/.test(t) ? t.replace(/\s+/g, ' ').trim() : squash(t).replace(/(?<=취지)및/, ' 및 '));
// a heading: written in 【 】, set larger, or one of the courts' own words alone on its line. → { name, says: the same with its spaces, rest: what follows on the line }
function headOf(b, early) {
  const m = /^\s*【([^【】\n]{1,30})】\s*/.exec(b.text), name = squash(m ? m[1] : b.text);
  return m || b.big || HEADS.test(name) || (early && (OPENS.test(name) || isCourt(name))) ? { name, says: label(m ? m[1] : b.text), rest: m ? b.text.slice(m[0].length) : '' } : null;
}
const span = (pages) => `${pages[0]}${pages.at(-1) > pages[0] ? '~' + pages.at(-1) : ''}쪽`;

function partsOf({ blocks }) {
  const parts = { points: [], summary: [], laws: [], cites: [], reason: [] };
  let to = null, order = false, bench = [], noted = 0;
  const add = (t) => { if (to && t) to.push(t); };
  blocks.forEach((b, i) => {
    const h = b.text ? headOf(b, !order) : null, first = to !== parts.reason;
    if (first && h && NOTES[h.name]) { to = parts[NOTES[h.name]]; add(h.rest); }
    else if (first && (h ? isCourt(h.name) || OPENS.test(h.name) || b.text.startsWith('【') : b.rows || (!to && /^사\s*건\s/.test(b.text)))) to = parts.reason;
    else if (first && h) to = null;   // (what a service adds of its own)
    if (to !== parts.reason) { if (!h) add(b.text); return; }
    if (h?.name === '전문') return;
    if (h && !order && !/^(?:주문|이유)/.test(h.name) && !b.text.startsWith('【')) bench.push(h.says);
    else {
      if (bench.length) { add(bench.join(' ')); bench = []; }
      if (h) add(`【${h.says}】${h.rest && ' ' + h.rest}`);
      else if (b.rows && !order) b.rows.forEach((r) => add(`【${r[0].replace(/\s*\n\s*/g, ' ')}】 ${r.slice(1).join(' ').replace(/\s*\n\s*/g, ' ')}`));
      else if (b.rows) b.rows.forEach((r) => { const c = r.map((x) => x.replace(/\n/g, '').trim()); if (c.some(Boolean)) add(c.length > 1 ? '· ' + c.join(' | ').replace(/[\s|〃]+$/, '') : c[0]); });
      else if (b.note === noted + 1 && blocks.slice(i).every((x, k) => x.note === b.note + k)) { if (!noted++) add('【각주】'); add(b.text.replace(/^[\d⁰¹²³⁴-⁹]+\s*/, `${b.note}) `)); }
      else add(b.text);
    }
    if (h?.name.startsWith('주문')) order = true;
    if (b.pics) add(`[그림: 원본 PDF ${span(b.pics)}]`);   // (pressed, its pages are shown: app-judg.js)
  });
  return Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, v.join('\n')]));
}
const dotted = (day) => day.split('-').map(Number).join('. ') + '.';
// the day over the judges' names, where a 결정 bears it (a day in what is annexed is not the judgment's)
const DAY = /^(?:19|20)\d{2}\. ?\d{1,2}\. ?\d{1,2}\.?$/, JUDGE = /^(?!.*의견)(?:재판장|판사|대법관|대법원(?:장|판사))\s[^\n.]{2,200}$/m;
const dayAtEnd = (lines) => courtDate(lines.findLast((l, i) => DAY.test(l) && lines.slice(i + 1, i + 5).some((x) => JUDGE.test(x))));
// whether the reasons come to their end: the judges' names stand there, or the words a judgment ends with; of a file whose pages
// are all there (whole) it is enough that its last line is no half of a sentence. (One printed anew from the first pages only counts
// as whole itself)
const ENDS = /주문과\s?같이\s?(?:판결|결정|명령|선고|심판)한다/, CLOSED = /[.)\]”"’」』]$/;
const ended = (reason, whole) => whole !== false && (JUDGE.test(reason) || ENDS.test(reason) || (whole && CLOSED.test(reason)));

// bytes, name (of the file: only whether it is a 한글 one) → { row, d } or { why }: why it is not taken, in the words shown.
// row: { court, day, no, nos, name, kind, enbanc }; d: a judgment as laws.courtCase gives it. Throws only where the reader of PDFs
// itself could not be fetched ({ code: 'offline' })
export async function judgmentFile(bytes, name = '') {
  let file;
  try { file = await (/\.hwpx?$/i.test(name) ? readHwp(bytes) : readPdf(bytes, opensWithCourt)); }
  catch (e) { if (e?.code === 'offline') throw e; return { why: e?.name === 'PasswordException' ? '암호가 걸린 파일입니다' : '열 수 없는 파일입니다' }; }
  const is = judgmentOf(file.lines);
  if (!is) return { why: file.chars < 60 * Math.max(1, file.pages) ? '글자가 없는 파일입니다' : /^헌(?:법재판소|재)/.test(squash(file.lines[0])) ? '헌법재판소 결정은 넣지 않습니다' : '판결문이 아닙니다' };
  is.day ||= dayAtEnd(file.lines);
  if (!is.day || !filedBy(is.no, is.day)) return { why: '선고일을 읽지 못했습니다' };
  const parts = partsOf(file), from = parts.reason.search(/^【이유/m);
  if (from < 0 || !/^【주문/m.test(parts.reason) || !ended(parts.reason.slice(from), file.whole)) return { why: '끝까지 담기지 않은 판결문입니다' };
  return { row: is, d: { no: is.no, court: true, name: is.name, date: dotted(is.day), courtName: is.court, kind: (is.enbanc ? '전원합의체 ' : '') + is.kind, ...parts, url: '', src: 'own' } };
}
