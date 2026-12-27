/* 행정규칙 and 자치법규 in full, in the app. 법제처's lists (moleg.js) give their names only; the texts themselves — every
   행정규칙 and 자치법규 in force, as 법제처 publishes them, updated daily — are kept in the open repositories admrule-kr and
   ordinance-kr (legalize-kr's sister mirrors; public works, 저작권법 제7조), one Markdown file a rule:
     admrule-kr:   <the bodies above the one that issued it>/<종류>/<이름>/본문.md   (대통령/중앙선거관리위원회/선거연수원/훈령/…)
     ordinance-kr: <광역>/<기초 | _본청 | _교육청>/<종류>/<이름>/본문.md          (경기도/수원시/조례/…)
   A name the same as another's under one body, or longer than the file system takes (180 bytes), has its 발령번호 (공포번호)
   or its own number after it: '<이름>_<번호>'. The list names the body (소관부처명) and the 지자체 (지자체기관명); the chain of
   bodies above it is rulesidx.json's (made each week from the mirror: shelf/_tools/rule_index.py). Each file is read and
   checked against the row asked (its 일련번호, else its ID) before it is shown: a file of another rule is never shown as this
   one. Only the rules in force are kept there: one no longer in force (연혁, 폐지) still opens at 국가법령정보센터. A text read
   is kept here three days and shown offline.
   법제처's interpretations (expc) are read the same way from interpretation-kr: kr/0000/<안건번호>.md has the text and no day,
   kr/<회신연도>/<안건번호>.md the day and no text; both the 법령해석례일련번호. */
import * as store from './store.js';
import { linkCases } from './cases.js';

const REPO = { admrul: 'https://raw.githubusercontent.com/legalize-kr/admrule-kr/main/', ordin: 'https://raw.githubusercontent.com/legalize-kr/ordinance-kr/main/', expc: 'https://raw.githubusercontent.com/wellsa-ai/interpretation-kr/main/kr/' };
export const MIRROR = { admrul: 'admrule-kr', ordin: 'ordinance-kr', expc: 'interpretation-kr' };
const KEEP = 3 * 864e5, MAXB = 180;
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fail = (code) => Object.assign(new Error(code), { code });

// a row that can be read here: one in force, with what finds and checks its file
export function readable(t, r) {
  if (t === 'expc') return !!r && /^\d\d-\d{4}$/.test(r.no || '') && !!r.seq;
  if (!r || !REPO[t] || !r.name || !(r.seq || r.id)) return false;
  return t === 'admrul' ? !!r.dept && !/연혁|폐지/.test(r.now || '') : !!r.org && !!r.kind && !r.past && !/폐지/.test(r.how || '');
}

/* ---------------- where its file is ---------------- */
let idxP = null;
function index() {
  if (!idxP) idxP = (async () => {
    try {
      const r = await fetch(new URL('../1502/rulesidx.json', import.meta.url), { cache: 'no-cache' });
      if (!r.ok) throw fail('unavailable');
      const d = await r.json();
      store.put('kv', 'rules:idx', { at: Date.now(), d }).catch(() => {});
      return d;
    } catch (e) {
      const kept = await store.get('kv', 'rules:idx').catch(() => null);
      if (kept && kept.d) return kept.d;
      idxP = null;
      throw e;
    }
  })();
  return idxP;
}
const u8 = (s) => new TextEncoder().encode(s).length;
// the name cut, by whole letters, so '<name>_<no>' is no longer than the mirror's 180 bytes (as its folders are cut)
// a folder's name, by the mirror's own rule (legalize-pipeline, safe_path_part): what a file system will not take
// becomes a space, runs of space close up, no trailing dot or space; a name past 180 bytes is cut and joined to its number
const BAD = /[\x00-\x1f\\/:"'<>|?*]/g, RESERVED = /^(CON|PRN|AUX|NUL|COM\d|LPT\d)$/;
const clip = (s, max) => { let out = '', n = 0; for (const ch of s) { const b = u8(ch); if (n + b > max) break; out += ch; n += b; } return out; };
const tidy = (s) => s.trimEnd().replace(/[ .]+$/, '');
function safe(name, tail = '') {
  let s = tidy(String(name || '').normalize('NFC').replace(BAD, ' ').trim().replace(/\s+/g, ' '));
  const suf = tail ? '_' + tail : '';
  if (suf && u8(s) > MAXB) { const c = tidy(clip(s, MAXB - u8(suf))); s = c ? c + suf : suf; }
  else s = tidy(clip(s, MAXB));
  if (!s) return '_';
  return RESERVED.test(s.split('.')[0].toUpperCase()) ? '_' + s : s;
}
const digits = (s) => (/^\d{1,20}$/.test(String(s || '').trim()) ? String(s).trim() : '');
// (a 발령번호 is not always a number: '2019-41')
const tag = (s) => (/^[0-9A-Za-z가-힣-]{1,30}$/.test(String(s || '').trim()) ? String(s).trim() : '');
// the folders a row's file may be in, likeliest first: its name (cut, past 180 bytes, and joined to `tail`),
// then — where two rules share a name — that name joined to each number the mirror tries in turn
function folders(name, tail, sufs) {
  const base = safe(name, tag(tail)), out = [base];
  for (const x of sufs) { const f = base + '_' + x; if (x && !out.includes(f)) out.push(f); }
  return out;
}
// 지자체기관명 → its folders: '경기도 수원시' → 경기도/수원시, '서울특별시' → 서울특별시/_본청, '서울특별시교육청' → 서울특별시/_교육청
function region(org, known) {
  const o = String(org || '').normalize('NFC').replace(/\s+/g, ' ').trim();
  if (!o) return null;
  if (/교육청$/.test(o) && !o.includes(' ')) { const top = o.replace(/교육청$/, ''); return known.includes(top) ? [top, '_교육청'] : null; }
  const [top, ...rest] = o.split(' ');
  if (!known.includes(top)) return null;
  return [top, rest.length ? rest.join(' ') : '_본청'];
}
async function paths(t, r) {
  if (t === 'expc') return [`0000/${r.no}.md`];
  const idx = await index();
  if (t === 'admrul') {
    const dept = String(r.dept || '').normalize('NFC').replace(/\s+/g, '');
    const chains = (idx.orgs && idx.orgs[dept]) || [dept + '/_본부'];
    const no = tag(r.no), seq = tag(r.seq);
    const fs = folders(r.name, seq, [no || seq, seq, no && seq && `${no}_${seq}`]);
    return chains.flatMap((c) => fs.map((f) => `${c}/${r.kind}/${f}/본문.md`));
  }
  const reg = region(r.org, idx.regions || []);
  if (!reg) return [];
  // (its 공포번호 as the folder writes it, five figures — '_03365' — or as the list gives it)
  const pno = digits(r.pno);
  const id = tag(r.id);
  return folders(r.name, id, [pno && pno.padStart(5, '0'), pno, id, pno && id && `${pno}_${id}`]).map((f) => `${reg[0]}/${reg[1]}/${r.kind}/${f}/본문.md`);
}
async function raw(t, path) {
  const res = await store.load(REPO[t] + path.split('/').map(encodeURIComponent).join('/'), { cache: 'no-cache' }).catch(() => null);
  if (res && res.status === 404) return null;
  if (res && res.ok) return res.text();
  throw fail(navigator.onLine ? 'unavailable' : 'offline');
}

/* ---------------- what the file says ---------------- */
// the YAML head: its plain fields, and its list of 첨부파일 (별표 · 서식, with their 원문 at 국가법령정보센터)
function front(md) {
  const m = /^---\n([\s\S]*?)\n---\n/.exec(md);
  const head = {}, att = [];
  if (!m) return { head, att, body: md };
  const val = (s) => { const v = String(s || '').trim(); return /^'.*'$/.test(v) ? v.slice(1, -1).replace(/''/g, "'") : /^".*"$/.test(v) ? v.slice(1, -1) : v; };
  let list = null, cur = null;
  for (const l of m[1].split('\n')) {
    const top = /^([^\s:#-][^:]*):\s*(.*)$/.exec(l);
    if (top) { list = top[1] === '첨부파일' ? att : null; cur = null; if (top[2].trim() && top[2].trim() !== '[]') head[top[1]] = val(top[2]); continue; }
    if (!list) continue;
    const f = /^\s*(-\s+)?([^:\s][^:]*):\s*(.*)$/.exec(l);
    if (!f) continue;
    if (f[1]) { cur = {}; list.push(cur); }
    if (cur) cur[f[2].trim()] = val(f[3]);
  }
  return { head, att, body: md.slice(m[0].length) };
}
const lawGo = (u) => { const s = String(u || '').trim().replace(/^http:\/\/www\.law\.go\.kr\//, 'https://www.law.go.kr/'); return /^https:\/\/www\.law\.go\.kr\/[^\s"<>]*$/.test(s) ? s : ''; };
function attachments(att) {
  return att.map((x) => {
    const n = Number(x['별표번호']) || 0, s = Number(x['별표가지번호']) || 0, title = String(x['제목'] || '').replace(/\s+/g, ' ').trim();
    const links = [lawGo(x['PDF링크']) && { kind: 'PDF', url: lawGo(x['PDF링크']) }, lawGo(x['파일링크']) && { kind: String(x['파일형식'] || 'HWP').toUpperCase(), url: lawGo(x['파일링크']) }].filter(Boolean);
    return { kind: x['별표구분'] || '별표', n, s, title, links };
  }).filter((x) => x.title && !/^삭제\b/.test(x.title) && x.links.length);
}
// a line of the text as it reads: **①** → ①, 1\. → 1., <1> → ①; and how deep it stands (항 0, 호 1, 목 2, its own 1) 3)
const CIRC = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳';
function line(l) {
  return l.replace(/^\s*(?:\*\*)?<([1-9]|1\d|20)>(?:\*\*)?\s*/, (m, n) => CIRC[Number(n) - 1] + ' ')
    .replace(/\*\*([①-⑳])\*\*\s*/g, '$1 ').replace(/\\([.\-*_#()[\]`>+!|])/g, '$1').replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/&nbsp;/g, ' ').replace(/[ \t ]+/g, ' ').trim();
}
function depth(s) {
  if (/^[①-⑳㉑-㉟]/.test(s)) return 0;
  if (/^\d{1,3}(?:의\d{1,2})?\.\s/.test(s)) return 1;
  if (/^[가-하](?:의\d{1,2})?\.\s/.test(s)) return 2;
  if (/^(?:\d{1,2}|[가-하])\)\s/.test(s)) return 3;
  return 0;
}
// the body as blocks: headings (장 · 절 …), articles (제N조(제목)), lines, tables, the 부칙 after them
const BIG = 400000;
function blocks(body) {
  const out = [];
  let code = false, by = false, titled = false, tbl = null, img = false;
  const text = body.length > BIG ? body.slice(0, body.lastIndexOf('\n', BIG)) : body;
  for (const raw of text.split('\n')) {
    const l = raw.replace(/\s+$/, '');
    if (/^\s*```/.test(l)) { code = !code; continue; }
    if (!code && /^\s*\|.*\|\s*$/.test(l)) {
      if (/^\s*\|[\s:|-]+\|\s*$/.test(l)) continue;   // (the rule under a table's head)
      const cells = l.trim().slice(1, -1).split('|').map((c) => line(c));
      if (!tbl) { tbl = { t: 'tb', rows: [], by }; out.push(tbl); }
      tbl.rows.push(cells);
      continue;
    }
    tbl = null;
    if (!code && /^\s*<\/?img\b[^>]*>\s*(?:<\/img>)?\s*$/i.test(l)) { if (!img && !/^\s*<\/img>/i.test(l)) out.push({ t: 'img', by }); img = true; continue; }
    if (!l.trim()) continue;
    img = false;
    if (!code && /^#\s/.test(l) && !titled) { titled = true; continue; }   // (the rule's own name, said above)
    if (!code && /^#{1,3}\s*부\s*칙/.test(l)) { by = true; out.push({ t: 'byh', s: line(l.replace(/^#+/, '')), by }); continue; }
    const a = !code && /^#{4,6}\s+(제\s*\d{1,4}\s*조(?:\s*의\s*\d{1,3})?)\s*(?:\((.*)\))?\s*$/.exec(l);
    if (a) { out.push({ t: 'art', s: a[1].replace(/\s+/g, ''), title: (a[2] || '').replace(/^\((.*)\)$/, '$1').trim(), by }); continue; }
    const h = !code && /^(#{1,6})\s+(.+)$/.exec(l);
    if (h) { out.push({ t: h[1].length <= 3 ? 'ch' : 'h', s: line(h[2]), by }); continue; }
    const s = line(l);
    if (s) out.push({ t: 'p', s, lv: code ? 0 : depth(s), by });
  }
  return { list: out, cut: text.length < body.length };
}
const day = (s) => { const m = /^(\d{4})-?(\d{2})-?(\d{2})$/.exec(String(s || '').trim()); return m && m[1] !== '9999' ? `${m[1]}. ${Number(m[2])}. ${Number(m[3])}.` : ''; };
function record(t, md, path) {
  const { head: h, att, body } = front(md);
  if (t === 'expc') return { v: 1, t, path, at: Date.now(), name: h['안건명'] || '', no: h['안건번호'] || '', asker: h['질의기관명'] || '', seq: h['법령해석례일련번호'] || '', byls: [], body: blocks(body) };
  const adm = t === 'admrul';
  return {
    v: 1, t, path, at: Date.now(),
    name: h[adm ? '행정규칙명' : '자치법규명'] || '', kind: h[adm ? '행정규칙종류' : '자치법규종류'] || '',
    by: adm ? h['소관부처명'] || '' : h['지자체기관명'] || '', dept: adm ? '' : h['담당부서'] || '',
    date: day(h[adm ? '발령일자' : '공포일자']), no: String(h[adm ? '발령번호' : '공포번호'] || '').replace(/^0+(?=\d)/, ''),
    eff: day(h['시행일자']), how: h['제개정구분'] || '', seq: h[adm ? '행정규칙일련번호' : '자치법규일련번호'] || '', id: h[adm ? '행정규칙ID' : '자치법규ID'] || '',
    page: lawGo(h['출처']), noText: h['본문출처'] === 'parsing-failed', byls: attachments(att), body: blocks(body),
  };
}
// the file is this row's: its 일련번호 (this very version), or its ID (the rule, in a version newer than the list's)
function same(t, r, rec) {
  if (t === 'expc') return rec.seq === r.seq && rec.no === r.no;
  if (r.seq && rec.seq === r.seq) return true;
  if (r.id && rec.id === r.id) return true;
  // (a row that gives no ID: the same 발령 (번호 and day) of the same name is the same version)
  return !r.id && !!r.no && rec.no === String(r.no).replace(/^0+(?=\d)/, '') && (!r.date || rec.date === r.date);
}

/* ---------------- one rule ----------------
   → its record ({ name, kind, by, date, no, eff, how, page, byls, body, … }), or null when the mirror has no file for it */
export async function open(t, r) {
  if (!readable(t, r)) return null;
  const key = `rule:${t}:${r.id || r.seq}`;
  const kept = await store.get('kv', key).catch(() => null);
  if (kept && kept.v === 1 && (Date.now() - kept.at < KEEP || !navigator.onLine)) return kept;
  if (!navigator.onLine) throw fail('offline');
  try {
    for (const p of await paths(t, r)) {
      const md = await raw(t, p);
      if (!md) continue;
      const rec = record(t, md, p);
      if (!same(t, r, rec)) continue;
      store.put('kv', key, rec).catch(() => {});
      return rec;
    }
    return null;
  } catch (e) {
    if (kept && kept.v === 1) return kept;
    throw e && e.code ? e : fail('unavailable');
  }
}

// the interpretation a paper names by its number, and its day where the paper prints one → its row, once its text is read;
// null when the mirror has none of that number and day
export async function interp({ no, date }) {
  const { head: h } = front(await raw('expc', `${date ? date.slice(0, 4) : '0000'}/${no}.md`) || '');
  if (h['안건번호'] !== no || (date && day(h['회신일자']) !== date)) return null;
  const r = { no, date, seq: h['법령해석례일련번호'], name: h['안건명'], asker: h['질의기관명'] };
  return await open('expc', r) ? r : null;
}

/* ---------------- as it is shown ---------------- */
const metaOf = (t, x) => (t === 'expc' ? [`안건번호 ${x.no}`, x.asker ? `질의 ${x.asker}` : '', x.date ? `${x.date} 회신` : ''] : [x.kind, x.by, x.date ? `${x.date} ${t === 'admrul' ? '발령' : '공포'}${x.no ? ` 제${x.no}호` : ''}` : '', x.eff && x.eff !== x.date ? `${x.eff} 시행` : '', x.how]).filter(Boolean);
// an amendment's note, "<개정 2010. 5. 26.>", reads as one piece: never "…같다.< | 개정 …>" (and a shade quieter than the text)
const notes = (h) => h.replace(/&lt;((?:전문|일부|타법|본조|제목)?(?:개정|신설|삭제|폐지|이동|종전)[^&<>]{0,40})&gt;/g, '<span class="rl-am">&lt;$1&gt;</span>');
function blocksHtml(list) {
  let html = '', open = false;
  for (const b of list) {
    if (b.t === 'art') { if (open) html += '</section>'; html += `<section class="rl-a"><h4>${esc(b.s)}${b.title ? `<span>(${esc(b.title)})</span>` : ''}</h4>`; open = true; continue; }
    if (b.t === 'ch' || b.t === 'h' || b.t === 'byh') { if (open) { html += '</section>'; open = false; } }
    if (b.t === 'ch') html += `<h3 class="rl-ch">${esc(b.s)}</h3>`;
    else if (b.t === 'h') html += `<h4 class="rl-h">${esc(b.s)}</h4>`;
    else if (b.t === 'byh') html += b.s && !/^부\s*칙$/.test(b.s) ? `<h4 class="rl-h">${esc(b.s)}</h4>` : '';
    else if (b.t === 'img') html += '<p class="rl-img">그림 · 원문에서 볼 수 있습니다</p>';
    else if (b.t === 'tb') html += `<div class="rl-tb"><table>${b.rows.map((r) => `<tr>${r.map((c) => `<td>${notes(linkCases(c))}</td>`).join('')}</tr>`).join('')}</table></div>`;
    else if (b.t === 'p') html += `<p class="rl-p${b.lv ? ' rl-l' + b.lv : ''}">${notes(linkCases(b.s))}</p>`;
  }
  return html + (open ? '</section>' : '');
}
export function view(rec) {
  const main = rec.body.list.filter((b) => !b.by), by = rec.body.list.filter((b) => b.by && b.t !== 'byh');
  const arts = main.filter((b) => b.t === 'art').length;
  const byls = rec.byls.length ? `<section class="cs-sec rl-att"><h4>별표 · 서식 ${rec.byls.length}</h4><ul>${rec.byls.map((x) => `<li><b>${esc(x.kind)}${x.n ? ` ${x.n}${x.s ? '의' + x.s : ''}` : ''}</b> <span>${esc(x.title)}</span>${x.links.map((l) => ` <a class="rl-fl" href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.kind)}</a>`).join('')}</li>`).join('')}</ul></section>` : '';
  return `<div class="cs-meta">${esc(metaOf(rec.t, rec).join(' · '))}${arts ? ` · ${arts}개 조` : ''}</div>`
    + (main.length ? `<div class="rl-body">${blocksHtml(main)}</div>` : `<p class="cs-wait">${rec.noText ? '이 규칙은 본문이 첨부파일로만 실려 있습니다. 아래 별표 · 서식이나 국가법령정보센터에서 볼 수 있습니다.' : '본문이 비어 있습니다.'}</p>`)
    + (rec.body.cut ? '<p class="cs-wait">긴 규칙이라 앞부분만 실었습니다. 나머지는 국가법령정보센터에서 볼 수 있습니다.</p>' : '')
    + byls
    + (by.length ? `<details class="cs-fold rl-by"><summary>부칙</summary><div class="rl-body">${blocksHtml(by)}</div></details>` : '')
    + `<p class="law-note faint rl-src">출처 ${MIRROR[rec.t]}(법제처 원문)</p>`;
}
// what the sheet says when the text cannot be had here
export function missHtml(t, r, e) {
  const why = e && e.code === 'offline' ? '인터넷에 연결되면 볼 수 있습니다' : e ? '지금은 본문을 불러오지 못했습니다' : `${t === 'expc' ? '' : '이 규칙의 현행 '}본문을 공개 저장소에서 찾지 못했습니다. 국가법령정보센터에서 볼 수 있습니다.`;
  return `<div class="cs-meta">${esc((t === 'expc' ? metaOf(t, r) : [r.kind, t === 'admrul' ? r.dept : r.org, r.date ? `${r.date} ${t === 'admrul' ? '발령' : '공포'}` : '']).filter(Boolean).join(' · '))}</div><p class="cs-wait">${why}</p>`;
}
// 법령해석례 the mirror has no file for: 국가법령정보 공동활용 lawService.do?target=expc (through our server, /api/law/item —
// the owner's OC key) gives 안건명 · 질의요지 · 회답 · 이유. d: that answer ({ ExpcService: {...} }) → a record for expcServiceView, or null
const drfText = (v) => String(v == null ? '' : v).replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/\r/g, '').trim();
const drfDay = (v) => { const m = /^(\d{4})[.\-]?(\d{2})[.\-]?(\d{2})$/.exec(String(v || '').trim()); return m ? `${m[1]}. ${Number(m[2])}. ${Number(m[3])}.` : ''; };
export function expcService(d, r) {
  const s = d && (d.ExpcService || d.expcService || d);
  if (!s || typeof s !== 'object' || Array.isArray(s)) return null;
  if (!drfText(s['질의요지']) && !drfText(s['회답']) && !drfText(s['이유'])) return null;
  return { ...r, name: String(s['안건명'] || r.name || ''), no: String(s['안건번호'] || r.no || ''), asker: String(s['질의기관명'] || r.asker || ''),
    date: drfDay(s['해석일자'] || s['회신일자']) || r.date || '', seq: String(s['법령해석례일련번호'] || r.seq || ''), drf: s };
}
export function expcServiceView(rec) {
  const s = rec.drf, part = (t, v) => { const x = drfText(v); if (!x) return '';
    const ps = x.split(/\n+/).map((l) => l.trim()).filter(Boolean).map((l) => `<p class="rl-p">${linkCases(esc(l))}</p>`).join('');
    return `<section class="cs-sec rl-dpart"><h4>${t}</h4><div class="rl-body">${ps}</div></section>`; };
  return `<div class="cs-meta">${esc(metaOf('expc', rec).join(' · '))}</div>`
    + part('질의요지', s['질의요지']) + part('회답', s['회답']) + part('이유', s['이유'])
    + `<p class="law-note faint rl-src">출처 국가법령정보 공동활용 (법제처)</p>`;
}
