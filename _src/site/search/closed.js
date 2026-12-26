// 0128.kr/search: what a room has and this page has not. The page's import map gives this one file for every part of a
// room, so the search's own modules are the rooms' very files. A row keeps its shape; a button that needs a shelf is not drawn.
// A name asked for and not here stops the page at once (the browser refuses to link it): never a list that is silently empty.
const no = () => {}, none = () => '', not = () => false, list = () => [], later = async () => null;
const row = (html) => html;
/* app-favs.js, app-law-favs.js, app-recs.js, app-seeds.js */
export const FV = { map: {}, q: {}, all: {}, open: {}, saving: new Map(), alias: new Map(), journalOf: () => null };
export const favKey = none, favOf = none, favBtn = none, favX = row, favXk = row, favXn = row, named = (t) => `aria-label="${t}"`;
export const favPress = no, favShow = no, favHomePaint = no, favMerge = no, favPush = no, favSec = (sec) => { sec._told?.(0); sec.hidden = true; };
export const PAPERS = { id: 'p', unit: '편', list, row: none }, CASES = { id: 'c', unit: '건', list, row: none }, ARTICLES = { id: 'l', unit: '개', list, row: none };
export const caseRowFav = row, artRowFav = row, caseCardFav = (card) => `<div class="fav-card">${card}</div>`, artCardFav = none, caseSheetFav = no;
export const dropRow = (el) => el.remove(), caseLine = none, artLine = none, nameOfArt = none, keyOf = none;
export const recRows = list, recNone = () => true, recCome = later, recOf = () => null, recMore = later, recEnd = () => true, recSaving = not, recHide = no, recFresh = later, recReady = later, recSkip = () => not, keepView = no;
export const anySeed = not, recordsReady = later;
import { kciNewSec, kciRow } from '/1502/app-kci.js';
export const recRow = (x, shelf, opts) => kciRow(x, shelf, { ...opts, fav: '' });
// (no names: 판례's first screen, which has the newest decisions where a room has the news)
export async function newestInto(own, live, names) {
  if (!names) { decisionsInto(own, 20); return; }
  const news = own.querySelector('.kci-new'); names('new'); own._pick = later;
  await kciNewSec(news, live).catch(no); news.hidden = false;
}
// first.json: the newest decisions, written beside the index each night. When it did not come it is asked for again with the next drawing
let came;
const decisions = () => (came ||= fetch('/1502/hjq/first.json').then((r) => (r.ok ? r.json() : Promise.reject(r.status))).catch(() => { came = null; return []; }));
decisions();
const decision = ([no, day, res, name, nick, joined]) => `<div class="kci-item fav-item"><button type="button" class="lrow pq-row" data-case-open="${esc(no)}" data-cname="${esc(name)}" data-cdate="${esc(day)}" data-cnick="${esc(nick)}" data-cjoined="${!!joined}"><b>${esc(nick || name)}</b><span class="lrow-end">${esc(no)} · ${esc(day)}\u00a0·\u00a0<em class="cn-res${cases.struck(res) ? ' cn-hot' : ''}">${esc(res)}</em></span></button></div>`;
// (its room is held in grey until it is there: what stands beside and under it does not move. all: the way to the rest of them)
async function decisionsInto(at, n, all = '') {
  at.innerHTML = `<div class="hm-h"><h2 class="sec-h">최신 결정 <span class="sec-n">헌법재판소</span></h2>${all}</div><div class="hm-rec"><div class="list law-list kci-list" aria-hidden="true">${'<div class="kci-item sk-pp"></div>'.repeat(n)}</div></div>`;
  const rows = (await decisions()).slice(0, n);
  at.lastElementChild.innerHTML = rows.length ? `<div class="list law-list kci-list">${rows.map(decision).join('')}</div>` : '<p class="hm-quiet">지금은 최신 결정을 불러오지 못했습니다</p>';
}
/* app-prefs.js */
export const UI = { v: {}, at: {}, q: {} }, uiLoad = later, uiGet = (k, d) => d, uiSet = no, uiWhen = no, uiMerge = no, uiPull = no, marksNamed = not, markName = none;
export const watchOf = () => null, watchCounts = later, watchToggle = no, watchSeen = no, watchBtn = (b) => b?.remove(), watchSoon = no, watchRowHtml = none, freshInto = async (at) => {
  at.onclick = (e) => { if (e.target.closest('.slot-more')) srcGo('cases', ''); };
  decisionsInto(at, 8, '<button type="button" class="slot-more" aria-label="최신 결정 모두 보기">모두 보기</button>');
  await Promise.race([at.offsetHeight && document.fonts.ready, new Promise((ok) => { setTimeout(ok, 250); })]);   // (the letters, where they are near: a line of laws set in others breaks elsewhere, and moves under a finger)
};
/* the shelf, its files and its memos */
export const doOps = later, lazyThumbs = no, lastPointer = '', openFile = no, compareFile = no, stopOpening = no, closeReader = no, openFrom = no;
export const locked = not, infoOf = () => null, pubText = none, suggestLess = no, askedInfo = new Set(), fillPaperInfo = no, hasAuthor = not, notePaper = no, isOfCase = not, fileOfCase = no, keptCase = (q) => q;
export const showEvidence = null, readMemos = later, renderMemoView = no, renderDocs = no, renderTabsBtn = no, renderTree = no, renderUsage = no, renderFolder = no, renderTrash = no, atticLoad = later, atticPaint = no, fileRow = none;
export const renderSearch = no, snipsHtml = none, pageHits = async (k, live, fn) => fn([], 0, 0), printedPage = none, upload = no, saveFile = no, fileKinds = none, pickPdf = no, seek = later, soughtAll = later, comingIn = no;
export const fetchAllMarks = later, downNote = no;   // (what a room could not reach is not said here)
/* the frame: app-shell.js, app-shelf.js's head */
import { $, S, cases, esc, isSrc } from '/1502/app.js';
import { srcHead, stepsHtml, onStep } from '/1502/app-steps.js';
import { headOn } from '/1502/app-head.js';
import { namesOn } from '/1502/app-recent.js';
import { floatOn } from '/1502/app-outline.js';
import { strut } from '/1502/app-draw.js';
import { answerClick } from '/1502/app-answer-clicks.js';
import { srcGo } from '/1502/app-bills.js';
export const closeRail = no, renderHead = () => { if (isSrc(S.view.kind)) srcHead(); };
export function renderShell() {   // (the frame stands in the page itself, index.html: the box is there before any module)
  $('.app').classList.remove('is-first');
  $('.hd-steps').innerHTML = stepsHtml();
  headOn(); namesOn(); floatOn($('.app'), $('.content')); strut($('.content'));
  $('.hd-steps').onclick = onStep;
  $('.content').addEventListener('click', answerClick);
}
