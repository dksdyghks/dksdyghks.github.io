// KCI (한국학술지인용색인, 한국연구재단): its list of journals (kci-journals.json), a paper's whole record by its OAI number
// (the paper sheet), and — through 공공데이터포털's KCI 논문정보 service (artiInfo) — the record of the paper a KCI download is:
// a file KCI hands out is named KCI_FI00xxxxxxx.pdf, and that number is the paper's (ART00xxxxxxx). Its record is one witness
// (kind 'kci') of the title, the journal and the authors the paper's first page gives (biblio.confirm), and against them when it
// is another paper's. It has no volume, issue or date: none is ever taken from it.
// (The journal volume-and-issue table, doiInfo/openApiD213List, is retired by the service: kci.fill and its table are gone.)
import * as api from './api.js';
import * as store from './store.js';
import { knownNames } from './cite.js';

const ARTI = 'B552540/KCIOpenApi/artiInfo/';
const DAY = 864e5;

// every KCI journal (kci-journals.json beside this file, made from the service's journal and publisher tables):
// [{ s: its id, k: its name, e: its English name, p: its publisher }]
let listP = null;
export function journals() {
  if (!listP) listP = fetch(new URL('./kci-journals.json', import.meta.url)).then(r => r.ok ? r.json() : null)
    .then(rows => {
      if (Array.isArray(rows) && rows.length) return rows;
      listP = null;
      return [];
    }).catch(() => { listP = null; return []; });
  return listP;
}
// their names, as a paper's first pages are read against them (cite.js: a journal KCI lists is told from other words), or
// null while the list cannot be had (offline: naming.js knows the commonest journals itself)
let namesP = null;
export function names() {
  if (!namesP) namesP = journals().then((l) => { if (!l.length) { namesP = null; return null; } return knownNames(l); });
  return namesP;
}
const key = (s) => String(s || '').normalize('NFKC').replace(/[\s·ㆍ・‧∙.,:;'"「」『』〈〉《》()[\]{}<>\-–—―~!?]/g, '').toLowerCase();
// the journal of this name (its society telling apart two of one name); none when it is not there or cannot be told apart
export async function journalOf(name, society, sere) {
  const k = key(name);
  if (k.length < 2) return null;
  let c = (await journals()).filter((j) => key(j.k) === k || (j.e && key(j.e) === k));
  if (sere) return c.find(j=>j.s===sere) || null;
  if (c.length === 1 && society && c[0].p && key(c[0].p)!==key(society)) return null;
  if (c.length > 1 && society) { const s = key(society); c = c.filter((j) => key(j.p) === s); }
  return c.length === 1 ? c[0] : null;
}

// a paper's whole record from KCI (by its OAI number o): the full abstract (Korean, then English), author affiliations, DOI.
// Kept on this device a month, so a paper opened again shows at once. (The paper sheet's; record below is the file's.)
const stripTags = (s) => String(s || '').replace(/<[^>]+>/g, ' ');
const oaiText = (xml, tag) => { const m = new RegExp('<' + tag + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + tag + '>').exec(xml || ''); return m ? unx(stripTags(m[1])) : ''; };
export async function oaiRecord(o) {
  if (!o) return null;
  return kept('kci-rec:' + o, 30 * DAY, async () => {
    let xml = '';
    try { xml = await api.kciOai({ verb: 'GetRecord', metadataPrefix: 'oai_kci', identifier: 'oai:kci.go.kr:ARTI/' + o }); } catch (e) { return null; }
    // A response for another OAI number cannot furnish this paper's DOI.
    const records = [...String(xml || '').matchAll(/<record\b[^>]*>([\s\S]*?)<\/record>/g)];
    if (records.length !== 1) return null;
    xml = records[0][1];
    if (oaiText(xml, 'identifier') !== 'oai:kci.go.kr:ARTI/' + o) return null;
    const id = /<articleInfo\b[^>]*\barticle-id=["'](ART\d{6,12})["']/.exec(xml)?.[1];
    const abs = [...xml.matchAll(/<abstract(?:\s+lang="(\w+)")?>([\s\S]*?)<\/abstract>/g)].map((m) => ({ lang: m[1] || 'original', t: unx(stripTags(m[2])) }));
    const ko = (abs.find((a) => a.lang === 'original') || abs[0] || {}).t || '';
    const en = (abs.find((a) => a.lang === 'english') || {}).t || '';
    const affs = [...xml.matchAll(/<affiliation>([\s\S]*?)<\/affiliation>/g)].map((m) => unx(stripTags(m[1]))).filter(Boolean);
    const doi = oaiText(xml, 'doi').replace(/^https?:\/\/(?:dx\.)?doi\.org\//, '');
    const cites = oaiText(xml, 'citation-count');
    return { id, ab: ko, abEn: en, open: oaiText(xml, 'orte-open-yn') === 'Y', affs: [...new Set(affs)], doi: /^10\./.test(doi) ? doi : '', cites: /^\d+$/.test(cites) ? Number(cites) : null };
  }, { keepNull: false });
}

const unx = (s) => String(s || '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const items = (xml, fields) => [...String(xml || '').matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => Object.fromEntries(fields.map((f) => [f, unx((new RegExp(`<${f}>([^<]*)</${f}>`).exec(m[1]) || [])[1])])));
// kept on this device for a while (a paper's record: a month); with keepNull false an answer of null (not reached) is not kept
async function kept(k, ttl, make, { keepNull = true } = {}) {
  const c = await store.get('kv', k).catch(() => null);
  if (c && c.v === 1 && (keepNull || c.d != null) && Date.now() - c.at < ttl) return c.d;
  const d = await make();
  if (d != null || keepNull) store.put('kv', k, { v: 1, at: Date.now(), d }).catch(() => {});
  return d;
}

// ---------- the record of a KCI download (KCI 논문정보 서비스, artiInfo) ----------
// (ops: openApiM310List — 논문 정보, by artiId: fast; openApiD311List — 논문저자, its authors' ids; openApiM330List — 저자 정보,
// by name. M310 by title, artiNm, does not answer in under a minute: never asked.)
async function arti(op, params) {
  const xml = await api.publicDataText(ARTI + op, { pageNo: '1', recordCnt: '10', ...params });
  if (!/<resultCode>\s*00\s*</.test(xml)) throw Object.assign(new Error('kci'), { code: 'unavailable' });
  return xml;
}
const countOf = (xml) => Number((/<totalCount>\s*(\d+)/.exec(xml) || [])[1] || 0);
// { a number KCI gave a paper it registered twice: the number the paper is kept under }, as the index has them (read at the start: favLoad)
export const twice = {};
// the paper's number from a KCI download's file name: KCI_FI002873432.pdf → ART002873432 (the only place it is to be had: the
// PDF's text does not print it), or ''
export const artiIdOf = (fileName) => { const m = /KCI_FI(\d{9})(?!\d)/i.exec(String(fileName || '')), id = m ? 'ART' + m[1] : ''; return twice[id] || id; };
// M310's and D311's answers → the record (pure; journals: kci-journals.json's list). The journal is the list's name of exactly
// this SERE_ID — KCI writes it now as SER000002074, now as 000938, and the list keeps each as KCI does (000938 and SER000000938
// are two different journals): no other form is tried, and a journal not in the list is left empty.
export function recordOf(m310, d311, list = []) {
  const x = items(m310, ['ARTI_ID', 'SERE_ID', 'ARTI_KOR_TITL', 'ARTI_FOLA_TITL', 'ARTI_ENG_TITL', 'FIRS_PG', 'FINI_PG', 'DOI'])[0];
  if (!x || !x.ARTI_ID || !x.ARTI_KOR_TITL) return null;
  const j = x.SERE_ID ? list.find((y) => y.s === x.SERE_ID) : null;
  const doi = x.DOI.replace(/^https?:\/\/(?:dx\.)?doi\.org\//, '');
  return { artiId: x.ARTI_ID, title: x.ARTI_KOR_TITL, titleEn: x.ARTI_ENG_TITL || x.ARTI_FOLA_TITL, journal: j ? j.k : '', sereId: x.SERE_ID,
    pages: [x.FIRS_PG, x.FINI_PG], doi: /^10\./.test(doi) ? doi : '', authorIds: [...new Set(items(d311, ['CRETID']).map((a) => a.CRETID).filter(Boolean))] };
}
// the record of the paper KCI numbers artiId (ART002873432): { artiId, title, titleEn, journal, sereId, pages: [first, last],
// doi, authorIds: [CRT…] }, or null — not a KCI number, no such paper, or KCI not reached (then asked again next time; a record
// is kept on this device a month)
export async function record(artiId) {
  if (!/^ART\d{9}$/.test(artiId || '')) return null;
  return kept('kci-arti:' + artiId, 30 * DAY, async () => {
    try {
      const [m310, d311] = await Promise.all([arti('openApiM310List', { artiId }), arti('openApiD311List', { artiId })]);
      const rec = recordOf(m310, d311, await journals());
      return rec?.artiId === artiId ? rec : null;
    } catch (e) { return null; }
  }, { keepNull: false });
}
// whether a name read on the page is one of the record's authors, from KCI's authors of that name (M330 pages: [{ id, nm }],
// total: how many KCI has): true when one of them is one of the record's ids, false when all of them were seen and none is,
// null (not known) when some were not seen
export function authorIn(name, authorIds, seen, total) {
  const n = String(name || '').replace(/\s+/g, ''), want = new Set(authorIds || []);
  if (!n || !want.size) return null;
  if (seen.some((a) => a.nm.replace(/\s+/g, '') === n && want.has(a.id))) return true;
  return seen.length >= total ? false : null;
}
// authorIs(name, authorIds): is the name read on the page (홍길동) one of the paper's KCI authors? true / false / null (not
// known: not a Korean name, no ids, KCI not reached, or more namesakes than are asked — 300). KCI's authors of a name are kept a month.
const AU_PAGE = 100, AU_PAGES = 3;
export async function authorIs(name, authorIds) {
  const n = String(name || '').replace(/\s+/g, '');
  if (!/^[가-힣]{2,5}$/.test(n) || !(authorIds || []).length) return null;
  const k = 'kci-au:' + n;
  const c = await store.get('kv', k).catch(() => null);
  let got = c && c.v === 1 && Date.now() - c.at < 30 * DAY ? c.d : { seen: [], total: Infinity, pages: 0 };
  let v = authorIn(n, authorIds, got.seen, got.total);
  try {
    while (v === null && got.pages < AU_PAGES) {
      const xml = await arti('openApiM330List', { certNm: n, pageNo: String(got.pages + 1), recordCnt: String(AU_PAGE) });
      const seen = items(xml, ['CRET_ID', 'CRET_KOR_NM']).map((a) => ({ id: a.CRET_ID, nm: a.CRET_KOR_NM })).filter((a) => a.id);
      got = { seen: [...got.seen, ...seen], total: countOf(xml), pages: got.pages + 1 };
      store.put('kv', k, { v: 1, at: Date.now(), d: got }).catch(() => {});
      v = authorIn(n, authorIds, got.seen, got.total);
      if (seen.length < AU_PAGE) break;
    }
  } catch (e) { return v; }
  return v;
}
