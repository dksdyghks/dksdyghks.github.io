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
// first.json: the newest decisions, written beside the index each night. When it does not come there is no such list
const decisions = fetch('/1502/hjq/first.json').then((r) => (r.ok ? r.json() : [])).catch(list);
const decision = ([no, day, res, name, nick, joined]) => `<div class="kci-item"><button type="button" class="lrow" data-case-open="${esc(no)}" data-cname="${esc(name)}" data-cdate="${esc(day)}" data-cnick="${esc(nick)}" data-cjoined="${!!joined}"><b>${esc(nick || name)}</b><span>${esc(no)} · ${esc(day)} · <em class="cn-res${cases.struck(res) ? ' cn-hot' : ''}">${esc(res)}</em></span></button></div>`;
async function decisionsInto(at, n) {
  const rows = (await decisions).slice(0, n);
  at.innerHTML = rows.length ? `<div class="hm-h"><h2 class="sec-h">헌법재판소</h2></div><div class="list law-list kci-list">${rows.map(decision).join('')}</div>` : '';
}
/* app-prefs.js */
export const UI = { v: {}, at: {}, q: {} }, uiLoad = later, uiGet = (k, d) => d, uiSet = no, uiWhen = no, uiMerge = no, uiPull = no, marksNamed = not, markName = none;
export const watchOf = () => null, watchCounts = later, watchToggle = no, watchSeen = no, watchBtn = (b) => b?.remove(), watchSoon = no, watchRowHtml = none, freshInto = async (at) => { decisionsInto(at, 5); };   // (nothing else waits for it)
/* the shelf, its files and its memos */
export const doOps = later, lazyThumbs = no, lastPointer = '', openFile = no, compareFile = no, stopOpening = no, closeReader = no, openFrom = no;
export const locked = not, infoOf = () => null, pubText = none, suggestLess = no, askedInfo = new Set(), fillPaperInfo = no, hasAuthor = not, notePaper = no, isOfCase = not, fileOfCase = no;
export const showEvidence = null, readMemos = later, renderMemoView = no, renderTabsBtn = no, renderTree = no, renderUsage = no, renderFolder = no, renderTrash = no, atticLoad = later, atticPaint = no, fileRow = none;
export const renderSearch = no, snipsHtml = none, pageHits = async (k, live, fn) => fn([], 0, 0), printedPage = none, upload = no, saveFile = no, fileKinds = none, pickPdf = no, seek = later;
export const fetchAllMarks = later, downNote = no;   // (what a room could not reach is not said here)
/* the frame: app-shell.js, app-shelf.js's head */
import { $, I, S, cases, esc, isSrc } from '/1502/app.js';
import { srcHead, stepsHtml, onStep } from '/1502/app-steps.js';
import { headOn } from '/1502/app-head.js';
import { namesOn } from '/1502/app-recent.js';
import { floatOn } from '/1502/app-outline.js';
import { answerClick } from '/1502/app-answer-clicks.js';
export const closeRail = no, renderHead = () => { if (isSrc(S.view.kind)) srcHead(); };
export function renderShell() {
  document.body.insertAdjacentHTML('afterbegin', `<div class="app"><i class="trash-btn" hidden></i><i class="views" hidden><i class="nv-c"></i></i><main class="main"><header class="bar"><div class="hd-steps">${stepsHtml()}</div><div class="hd-left"></div>
    <label class="find">${I.search}<input type="search" enterkeyhint="search" autocomplete="off" spellcheck="false"><button type="button" class="find-x" aria-label="지우기">${I.close}</button></label>
    <div class="hd-name"></div><div class="hd-acts"></div><div class="hd-kinds"></div><div class="hd-line"></div></header>
    <section class="content"></section><div class="names" hidden></div></main><div class="offline" hidden></div><div class="toast" hidden></div></div>`);
  headOn(); namesOn(); floatOn($('.app'), $('.content'));
  $('.hd-steps').onclick = onStep;
  $('.content').addEventListener('click', answerClick);
}
