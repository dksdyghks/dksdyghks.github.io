// The faces offered in 고치기: how a 한글 file names each of them, and what it is drawn with here. 신명조, 중고딕 and the like are
// names of 한글's menu only. The file holds seven names, one for each script (한글, 영어, 한자, 일본어, 외국어, 기호, 사용자), some of
// them faces of 한글's own kind (HFT). The sets and the records are those of files 한글 itself wrote; a name not known here is an
// ordinary font, the same in all seven.
// set: the seven names (none: its own name in each); hwpx: written in .hwpx only, no .hwp of 한글's with it having been seen;
// install: 한글 does not bring it; used: the journals printed in it; by: what it is drawn with (STAND), w: how heavy, em: how wide its 한글 is
const SM = '한양신명조', JG = '한양중고딕', MJ = '명조';
export const FACES = [
  { name: '휴먼명조', group: '명조', set: ['휴먼명조', 'HCI Poppy', SM, SM, SM, SM, MJ], by: 'a', em: 1, used: '공법연구 · 헌법학연구' },
  { name: '신명조', group: '명조', set: [SM, SM, SM, SM, SM, SM, MJ], by: 'a', em: 1 },
  { name: '함초롬바탕', group: '명조', by: 'serif', em: 0.97 },
  { name: '바탕', group: '명조', by: 'a', em: 1 },
  { name: 'KoPub바탕체 Light', group: '명조', install: true, by: 'b', em: 0.936, used: '법제 · 법조' },
  { name: '중고딕', group: '고딕', set: [JG, JG, JG, JG, SM, JG, MJ], by: 'sans', w: 350, em: 1 },
  { name: '함초롬돋움', group: '고딕', by: 'sans', w: 380, em: 0.97 },
  { name: '맑은 고딕', group: '고딕', by: 'sans', w: 370, em: 1 },
  { name: 'KoPub돋움체 Light', group: '고딕', install: true, by: 'sans', w: 300, em: 0.872 },
  { name: '태명조', group: '제목', hwpx: true, set: ['신명 태명조', '신명 태명조', '신명 태명조', '신명 태명조', SM, '신명 견명조', MJ], by: 'serif', w: 600, em: 1 },
  { name: '견명조', group: '제목', hwpx: true, set: ['한양견명조', '한양견명조', SM, SM, SM, SM, MJ], by: 'serif', w: 600, em: 1 },
  { name: '견고딕', group: '제목', set: ['한양견고딕', '한양견고딕', JG, JG, SM, JG, MJ], by: 'sans', w: 700, em: 1 },
];
export const LATIN = ['Times New Roman'];   // (written for 영어 only: the 한글 beside it keeps its face)
// faces not offered that a document may hold, as far as their widths are known
const OTHERS = [[/^한컴바탕$|^바탕체$|^HY신명조$/, 'a', 400, 1], [/^나눔명조/, 'a', 400, 0.95], [/산돌명조|SM세명조/, 'a', 400, 0.9], [/윤명조|^KoPub(World)?바탕/, 'b', 400, 0.94], [/^(한컴)?돋움체?$|^굴림체?$|^HY중고딕$/, 'sans', 380, 1], [/^HY(태|견)고딕$/, 'sans', 700, 1], [/^나눔고딕/, 'sans', 400, 0.94], [/윤고딕|^KoPub(World)?돋움/, 'sans', 400, 0.94]];
// how wide 한글 and the blank are in what stands in for them, in em
export const STAND = { serif: [0.966, 0.256], sans: [0.864, 0.251], a: [0.95, 0.273], b: [0.936, 0.312] };
// what 한글 writes of a face: whether it is of its own kind, the ten bytes that describe it, its English name, the face it is given where it is missing
const own = (kind, en) => [true, kind + '0'.repeat(18), en], font = (ten, en, instead) => [false, ten, en, instead];
const RECORDS = {
  [SM]: own('01', 'HY Sinmyeongjo'), [JG]: own('02', 'HY Junggothic'), 한양견고딕: own('02', 'HY Gyeongothic'), 한양견명조: own('01'), [MJ]: own('01', 'Myeongjo'), 'HCI Poppy': own('01', 'HCI Poppy'), '신명 태명조': own('01'), '신명 견명조': own('01', 'Sinmyeong Gyeonmyeongjo'),
  휴먼명조: font('02010504000101010101', '휴먼명조'), 함초롬바탕: font('02030604000101010101', 'HCR Batang'), 함초롬돋움: font('020b0604000101010101', 'HCR Dotum'), 바탕: font('02030600000101010101', 'Batang'), '맑은 고딕': font('020b0503020000020004', 'Malgun Gothic'),
  'KoPub바탕체 Light': font('02020603020101020101', '', '한컴바탕'), 'KoPub돋움체 Light': font('02020603020101020101', '', '한컴바탕'), 'Times New Roman': font('02020603050405020304', 'Times New Roman'),
};
export const recordOf = ([name, hft]) => { const r = RECORDS[name]; return r && r[0] === hft ? { ten: r[1], en: r[2] || '', instead: r[3] || '' } : null; };
const rowOf = (name) => FACES.find((f) => f.name === name || (f.set && f.set[0] === name));
const known = (name) => rowOf(name) || rowOf(Object.keys(RECORDS).find((k) => RECORDS[k][2] === name));   // (or by its English name: HCR Batang)
export const shownFace = (name) => (known(name) || { name }).name;   // (한양신명조 is 신명조 to who writes)
// the seven faces of a name, each [name, whether it is of 한글's own kind]; null for a name not in the table
export const sevenOf = (name) => { const f = rowOf(name); return f ? (f.set || Array(7).fill(f.name)).map((n) => [n, !!RECORDS[n]?.[0]]) : null; };
// the face its 영어 has of its own, beside the one that comes with its 한글; '' for none
export const latinOf = (seven) => { const [[k], [e, hft]] = seven, t = sevenOf(k); return e === k || (t ? e === t[1][0] : hft) ? '' : e; };
// { by, w, em } a face is drawn with, on a device that has it not; em null: not known
export const drawnBy = (name) => { const f = known(name); if (f) return { by: f.by, w: f.w || 400, em: f.em }; const o = OTHERS.find(([re]) => re.test(name)); return o ? { by: o[1], w: o[2], em: o[3] } : null; };
// [letter-spacing, word-spacing] in em, for a line to hold as much as 한글's: wide: 장평 (1 is as it is), sp: 자간 (in em), has: how wide 한글 and
// the blank are in what it is drawn with. 한글's blank is half an em in any face
export const spacing = (em, [h, s], wide = 1, sp = 0) => { const k = wide * (1 + sp), l = em * k - h; return [l, 0.5 * k - s - l]; };
