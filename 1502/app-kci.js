// 책장 (app.js's part): KCI law papers — the index, the new papers, the papers set aside
import * as api from './api.js';
import { OPEN } from './research.js';
import * as store from './store.js';
import { papers, naming, kci, kciq, $, unbroken, esc, I, LOCAL_KCI } from './app.js';
import { uiMerge } from './app-prefs.js';
import { FV, favMerge, favPush, favPress, favXk, named } from './app-favs.js';
import { kciPg, paperShortcut, matchingFile, shelfTitles } from './app-paper-sheet.js';
import { recRow } from './app-recs.js';
import { toast } from './app-ui.js';
/* KCI law papers. Month files are partial and dated by publication. */
const kciUrl = (path) => new URL('./kci/' + path, OPEN ? import.meta.url : location.href);
let kciIdxP = null, kciNewP = null, kciIdxAt = 0;
const kciAnew = () => { kciIdxP = kciNewP = null; };   // (새로고침)
async function kciJson(path, check='') {
  const ctl=new AbortController(), timer=setTimeout(()=>ctl.abort(),6500);
  try {
    const url=kciUrl(path);
    if (check) url.searchParams.set('rev',check);
    const r=await fetch(url,{cache:'no-cache',signal:ctl.signal});
    if (!r.ok) throw Error('missing archive');
    if (!check) return await r.json();
    const buf=await r.arrayBuffer();
    const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',buf));
    const signature=Array.from(hash.subarray(0,10),b=>b.toString(16).padStart(2,'0')).join('');
    if (signature!==check) throw Error('archive changed');
    return JSON.parse(new TextDecoder().decode(buf));
  } finally { clearTimeout(timer); }
}
function kciIndex() {
  if (kciIdxP && Date.now()-kciIdxAt < 300000) return kciIdxP;
  kciIdxAt=Date.now();
  const valid=d=>d?.months && Object.keys(d.months).length &&
    Object.entries(d.months).every(([k,n])=>/^\d{4}-\d\d$/.test(k) && Number.isInteger(n) && n>=0);
  const request=(async()=>{
    const key='kci:months:2';
    const previous=store.get('kv',key).catch(()=>null);
    if (navigator.onLine!==false) {
      try {
        const d=await kciJson('law/index.json');
        if (valid(d)) { store.put('kv',key,d).catch(()=>{}); return d; }
      } catch {}
    }
    const old=await previous;
    return valid(old)?{...old,cached:true}:null;
  })();
  kciIdxP=request;
  request.then(d=>{ if ((!d || d.cached) && kciIdxP===request) kciIdxP=null; });
  return request;
}
// a row of the monthly files as every screen shows it: its title, its authors and its publisher put right
const kciTidy = (rows) => rows.map((x) => ({ ...naming.housed(x), t: naming.plainTitle(x.t), a: (x.a || []).map(naming.closeName) }));
const kciNew = () => (kciNewP ||= fetch(kciUrl('new.json'), { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : [])).then((d) => kciTidy(Array.isArray(d) ? d : [])).catch(() => { kciNewP = null; return []; }));
const kciMonthP = new Map();
// a month's papers, a journal's together (its newest issue first, each issue in page order)
const kciOrder = (a, b) => (a.j || '').localeCompare(b.j || '', 'ko') || (Number(b.v) || 0) - (Number(a.v) || 0) || (Number(b.i) || 0) - (Number(a.i) || 0) || (Number(a.fp) || 0) - (Number(b.fp) || 0);
const kciMonth = (key,idx) => {
  const check=idx?.checks?.[key] || '', expected=idx?.months?.[key];
  if (!/^\d{4}-\d\d$/.test(key) || (check && !/^[a-f0-9]{20}$/.test(check))) return Promise.resolve([]);
  const rev=key+':'+check;
  const valid=rows=>Array.isArray(rows) && rows.length===expected && new Set(rows.map(x=>x?.id)).size===rows.length &&
    rows.every(x=>x?.t && /^ART\d{6,12}$/.test(x.id) && kciMonthKey(x)===key);
  if (!kciMonthP.has(rev)) {
    const task=(async()=>{
      const id='kci:month:2:'+key;
      const prior=check && await store.get('kv',id).catch(()=>null);
      if (prior && prior.check===check && valid(prior.rows)) return prior.rows;
      if (navigator.onLine===false) throw Error('month not yet read');
      const rows=await kciJson('law/'+key+'.json',check);
      if (!valid(rows)) throw Error('incomplete archive');
      if (check) store.put('kv',id,{check,rows}).catch(()=>{});
      return rows;
    })();
    kciMonthP.set(rev,task.then(kciTidy).catch(()=>{kciMonthP.delete(rev);return [];}));
    while (kciMonthP.size>12) kciMonthP.delete(kciMonthP.keys().next().value);
  }
  return kciMonthP.get(rev);
};
const monthName = (key) => (key.endsWith('-00') ? `${key.slice(0, 4)}년` : `${key.slice(0, 4)}년 ${Number(key.slice(5))}월`);

/* the KCI papers set aside (관심 없음): kept on this device at once and with the server, so every device leaves them out —
   { ART…: { at, on } }, set aside or brought back, the newest word wins */
const KH = { map: {}, q: {}, t: 0, ready: null, local: null, at: 0 };
function kciHiddenReady() {   // (asked of the server again when the list is drawn ten minutes or more after the last time)
  if (KH.ready && Date.now() - KH.at < 10 * 60e3) return KH.ready;
  KH.at = Date.now();
  return (KH.ready = (async () => {
    await (KH.local ||= (async()=>{
      kciTake(await store.get('kv', 'kciHidden').catch(() => null));
      KH.q = (await store.get('kv', 'kciHiddenQ').catch(() => null)) || {};
      kciTake(KH.q);   // (a word not sent yet)
    })());
    if (navigator.onLine) {
      try { const r = await Promise.race([api.getPrefs(), new Promise((_, no) => setTimeout(() => no(new Error('slow')), 2500))]); kciMerge(r && r.hidden); if (r && r.ui) uiMerge(r.ui); if (r && r.fav) favMerge(r.fav); } catch (e) { /* this device's word stands until the server answers */ }
    }
    if (Object.keys(KH.q).length) kciPush();
    if (Object.keys(FV.q).length) favPush();
  })());
}
function kciTake(h) {   // (each under the number its paper is kept by)
  for (const [id, v] of Object.entries(h || {})) { const k = kci.twice[id] || id; if (v && Number.isFinite(v.at) && (!KH.map[k] || v.at > KH.map[k].at)) KH.map[k] = { at: v.at, on: !!v.on }; }
}
function kciMerge(h) {
  if (!h || typeof h !== 'object') return;
  kciTake(h);
  store.put('kv', 'kciHidden', KH.map).catch(() => {});
}
const kciHidden = (id) => !!(KH.map[id] && KH.map[id].on);
function kciSetHidden(ids, on) {
  const at = Date.now();
  for (const id of ids) { KH.map[id] = { at, on }; KH.q[id] = { at, on }; }
  store.put('kv', 'kciHidden', KH.map).catch(() => {});
  store.put('kv', 'kciHiddenQ', KH.q).catch(() => {});
  clearTimeout(KH.t); KH.t = setTimeout(kciPush, 800);
}
export async function kciPush() {
  const q = { ...KH.q };
  if (!Object.keys(q).length || !navigator.onLine) return;
  try {
    const r = await api.putPrefs(q);
    for (const k of Object.keys(q)) if (KH.q[k] && KH.q[k].at === q[k].at) delete KH.q[k];
    store.put('kv', 'kciHiddenQ', KH.q).catch(() => {});
    kciMerge(r && r.hidden);
  } catch (e) { /* kept: sent with the next change, or the next time the list is drawn */ }
}
window.addEventListener('online', () => { if (Object.keys(KH.q).length) kciPush(); });
const kciRows = new Map();
// (권, 집 or 호 as the journal numbers itself — 『공법연구』 제50집 제3호: papers.issueText — the same on the row, the sheet and the copy)
const kciIssue = (x) => (typeof papers.issueText === 'function' ? papers.issueText({ journal: x.journal || x.j || '', v: x.v, i: x.i, y: x.y }) : x.v && x.i ? `제${x.v}권 제${x.i}호` : x.i ? `제${x.i}호` : x.v ? `제${x.v}권` : '');
const kciWho = (x) => ((x.a || []).length > 3 ? x.a.slice(0, 3).join('·') + ' 외' : (x.a || []).join('·'));
const kciWhen = (x) => (x.y ? unbroken(`${x.y}.${x.m ? ` ${Number(x.m)}.` : ''}`) : '');
const kciJn = (x) => x.journal || x.j || '';
const kciPub = (x) => x.publisher || x.p || '';
// (whose 법학연구 or 법학논총 it is, after its name: ' · 전남대학교 법학연구소')
const kciHouse = (x) => { const h = naming.houseOf(kciJn(x), kciPub(x)); return h && ' · ' + h; };
// a title, its own subtitle after it in a lighter hand, and what is marked on it (html); say: how a part of it is written (a
// sheet's, where it can be selected and kept in a memo, without the marks of unbroken)
function titleHtml(t, marks = '', say = (s) => esc(unbroken(s))) {
  const { main, sub, sign } = papers.titleParts(t);
  return say(main) + (sub ? `<i class="pp-sub">\u00a0${sign} ${say(sub)}</i>` : '') + marks;
}
// who wrote it, then where and when (html); no line begins or ends with a dot
const byLine = (who, rest) => { const r = rest.filter(Boolean).join('\u00a0·\u00a0'); return `${who ? `<em class="pp-by">${esc(who)}</em>` : ''}${who && r ? '<i class="pp-cut"></i>' : ''}${r}`; };
function kciRow(x, shelf, opts = {}) {
  // Annual records need distinct buttons even when the article ID is absent.
  const rowKey=x.id || JSON.stringify([kciJn(x),kciPub(x),x.y,x.v,x.i,x.fp,x.t,x.a]);
  kciRows.set(rowKey,x);
  const mine = opts.exactId ? shelf.articles?.get(x.id) : matchingFile(shelf,x);
  const j = kciJn(x), iss = kciIssue(x), when = kciWhen(x), who = kciWho(x), cites = x.c || 0;
  const jn = opts.jtap && j ? `<i class="pp-jn" role="link" tabindex="0" data-jn="${esc(j)}" data-jp="${esc(kciPub(x))}">${esc(j)}</i>` : esc(j);
  const meta = byLine(who, opts.issue ? [unbroken(kciPg(x))] : [j ? `${jn}${esc(kciHouse(x))}${iss ? ' ' + esc(unbroken(iss)) : ''}` : esc(iss), esc(when)]);
  const badges = `${mine ? ' <em class="pp-mine">내 책장</em>' : ''}${cites ? ` <em class="pp-cited">피인용 ${cites}</em>` : ''}`;
  const ab = opts.snip && /\p{L}/u.test(x.ab || '') ? `<span class="pp-ab lrow-end">${esc(x.ab.length > 118 ? x.ab.slice(0, 117) + '…' : x.ab)}</span>` : '';
  // (관심 없음: an eye shut — set aside, not deleted; ✕ means 닫기 everywhere else)
  const xBtn = opts.x ? `<button type="button" class="kci-x" data-kci-x="${esc(x.id)}" ${named('관심 없음 · 숨기기', x.t)} title="관심 없음 · 숨기기">${I.eyeOff}</button>` : '';
  return `<div class="kci-item${opts.x ? '' : ' no-x'}"><button type="button" class="lrow pp-row" data-kci="${esc(rowKey)}"><b>${titleHtml(x.t, badges)}</b><span${ab ? '' : ' class="lrow-end"'}>${meta}</span>${ab}</button>${paperShortcut(x,mine)}${opts.fav || ''}${xBtn}</div>`;
}
// (a row's bookmark pressed)
const kciFav = (e) => { const b = e.target.closest('[data-fav]'); if (b) favPress(b, favXk(kciRows.get(b.closest('.kci-item').querySelector('[data-kci]').dataset.kci))); };
// the chosen fields (kci-view.js); null: a room without them, or not reached
async function kciTopics() {
  // LOCAL-KCI-BEGIN
  if (LOCAL_KCI) return import('./kci-view.js').then(m=>m.topicSettings()).catch(()=>null);
  // LOCAL-KCI-END
  return null;
}
// OAI is a change feed, not an issue catalogue: a month here is what has been gathered of it.
const kciMonthKey = x => x.y + '-' + String(+x.m || 0).padStart(2, '0');
function kciMonthRows(list, preferred, hidden, match) {
  const unique = new Map(list.filter(x=>x?.id && !hidden(x.id)).map(x=>[x.id,x])), groups = new Map();
  // A matching title can be published outside the usual journals.
  const ordered = [...unique.values()].filter(x=>!preferred || (match ? match(x) : x.pub!==0)).sort(kciOrder);
  // Interleave journals within a month so one long issue cannot hide all
  // other publications, the one KCI took in last first (its numbers rise with
  // the day). Preserve the page order of each individual issue.
  const rank = new Map();
  for (const x of ordered) {
    const k = JSON.stringify([x.j||x.journal,x.p||x.publisher]), g = groups.get(k) || {n:0,last:0};
    rank.set(x.id,{n:g.n++,g}); g.last = Math.max(g.last,Number(x.id.slice(3))); groups.set(k,g);
  }
  return ordered.sort((a,b)=>rank.get(a.id).n-rank.get(b.id).n || rank.get(b.id).g.last-rank.get(a.id).g.last);
}
const kciMonths = idx => Object.keys(idx?.months || {}).filter(k => /^\d{4}-\d\d$/.test(k) && idx.months[k] > 0).sort().reverse();
// 전체's first screen: the newest of the chosen fields without those skip() knows, n or a little more, from the last three months; null: not reached
async function kciFew(n, skip) {
  kciHiddenReady().catch(()=>{});
  const [idx, focus, twice] = await Promise.all([kciIndex(), kciTopics(), kciq.dropped(), KH.local]), out = [];
  if (!idx) return null;
  for (const key of kciMonths(idx).slice(0,3)) {
    const all = await kciMonth(key,idx);
    if (!all.length) return out.length ? out : null;
    out.push(...kciMonthRows(all, !OPEN && (!LOCAL_KCI || !!focus), id=>kciHidden(id) || !!twice[id], focus?.match).filter(x=>!skip(x)).slice(0,n));
    if (out.length >= n) break;
  }
  return out;
}
const KCI_FIRST = 10;
let kciSeen;   // (how the list was left)
const kciTop = () => { kciSeen = {preferred:!OPEN,filter:'',want:KCI_FIRST}; };   // the newest of the chosen fields again
kciTop();
async function kciNewSec(sec, live) {
  if (!sec) return;
  const synced=kciHiddenReady().catch(()=>{});
  const [idx, focus, twice] = await Promise.all([kciIndex(), kciTopics(), kciq.dropped(), KH.local]);
  const out = (id) => kciHidden(id) || !!twice[id];
  const alive = () => live() && sec.isConnected;
  if (!alive()) return;
  const today = new Date(Date.now() + 9 * 3600000);
  const recent = Array.from({length: 24}, (_,i) => new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth()-i, 1)).toISOString().slice(0,7));
  const months = kciMonths(idx);
  const choices = [...new Set([...recent, ...months])].sort().reverse();
  const fallback = months.length || !navigator.onLine ? [] : await kciNew();
  if (!alive()) return;
  let {preferred,filter,want,span=1} = kciSeen;
  const noTopics = LOCAL_KCI && !focus;
  if (noTopics) preferred = false;
  if (!choices.includes(filter)) filter = '';
  let generation = 0;
  const loaded = new Map();
  const listOf = () => filter ? [filter] : [...new Set([...months,...fallback.map(kciMonthKey)])].sort().reverse();
  const rows = key => kciMonthRows(loaded.get(key)||[],preferred,out,focus?.match);
  async function draw(had = -1) {   // (had: how many stood there when 더 보기 was pressed; a few months with none are passed by)
    if (!alive()) return;
    const gen = ++generation, keys = listOf(), visible = [], seen = new Set(), byMonth = new Map();
    const focused = preferred && focus;
    let more = false, failed = false, older = '';
    for (const key of keys) {
      // A rare term must never cause a silent scan of the entire archive.
      if (focused && byMonth.size >= span && (visible.length > had || byMonth.size >= span + 5)) { older = key; more = true; break; }
      if (visible.length >= want) { more = true; break; }
      if (!loaded.has(key)) {
        const local = !months.length ? fallback.filter(x=>kciMonthKey(x)===key) : months.includes(key) ? await kciMonth(key,idx) : [];
        if (gen !== generation || !alive()) return;
        if (!local.length && idx?.months?.[key]) { failed = true; break; }
        loaded.set(key,local);
      }
      const candidates = rows(key);
      byMonth.set(key,candidates);
      for (const x of candidates) {
        if (seen.has(x.id)) continue;
        if (visible.length >= want) { more = true; break; }
        seen.add(x.id); visible.push({key,x});
      }
      if (more) break;
    }
    if (!alive() || gen !== generation) return;
    span = Math.max(span,byMonth.size);
    if (!noTopics) kciSeen={preferred,filter,want,span};
    // Finishing a background lookup must not discard a topic edit or analysis.
    const dialog = sec.querySelector('dialog[open]');
    if (dialog) {
      dialog.addEventListener('close', () => { if (gen === generation) draw(); }, {once:true});
      return;
    }
    const shelf = shelfTitles();
    const options = choices.map(k => '<option value="'+k+'"'+(k===filter?' selected':'')+'>'+monthName(k)+'</option>').join('');
    const options2 = (noTopics?'':'<option value="fav">관심 분야</option>')+'<option value="all"'+(preferred?'':' selected')+'>법학 전 분야</option>';
    let html = '', last = '';
    for (const {key,x} of visible) {
      if (key !== last) {
        const a = byMonth.get(key);
        const full=preferred && !focused ? kciMonthRows(loaded.get(key)||[],false,out) : a;
        const count=!focused && a.length<full.length ? '관심 '+a.length+'편 / 수집 '+full.length+'편' : a.length+'편';
        html += '<div class="kci-month">'+monthName(key)+' · '+count+'</div>'; last = key;
      }
      html += recRow(x, shelf, {x:!OPEN,jtap:true});
    }
    const through = /^\d{4}-\d\d-\d\d$/.test(idx?.through) ? unbroken(idx.through.split('-').map(Number).join('. ')+'.')+'까지 모은 논문' : '지금까지 모은 논문';
    const status = failed ? (navigator.onLine?'발행월 목록을 불러오지 못했습니다.':'이 기기에 저장되지 않은 발행월입니다. 연결 후 다시 열어 주세요.') :
      noTopics ? '관심 분야를 불러오지 못해 법학 전 분야를 표시합니다' : '';
    const lastKey = [...byMonth.keys()].at(-1);
    const noMatch = focused && lastKey && !byMonth.get(lastKey).length && loaded.get(lastKey)?.length;
    const note = noMatch && html && !failed ? ' · '+monthName(lastKey)+'에 표시할 관심 논문이 없습니다' : '';
    const empty = failed ? '목록을 불러오지 못했습니다' : noMatch ?
      monthName(lastKey)+(byMonth.size>1?'까지':'에')+' 표시할 관심 논문이 없습니다' :
      '이 기간에 표시할 수집 논문이 없습니다';
    const moreLabel = failed || (!idx && !more) ? '목록 다시 불러오기' : older ? monthName(older)+' 더 보기' : '더 보기';
    sec.hidden = false;
    sec.innerHTML = '<div class="kci-filter"><select aria-label="발행월"><option value="">최근 발행순</option>'+options+'</select>'+(OPEN?'':'<select aria-label="학술지 범위">'+options2+'</select>')+'</div>'+
      '<p class="kci-foot" role="status">'+esc((status || (idx?through:'KCI 논문 목록에 닿지 않습니다'))+note)+'</p>'+
      '<div class="list law-list kci-list">'+(html || '<p class="none">'+esc(empty)+'</p>')+
      (more||failed||!idx?'<button type="button" class="more kci-more">'+esc(moreLabel)+'</button>':'')+'</div>';
    const [month,field] = sec.querySelectorAll('select');
    const restart = () => { want = KCI_FIRST; span = 1; return draw(); };
    month.onchange = () => { filter = month.value; return restart(); };
    if (field) field.onchange = () => { preferred = field.value === 'fav'; return restart(); };
    focus?.attach(sec, () => { preferred = true; return restart(); });
    const mb = $('.kci-more',sec);
    if (mb) mb.onclick = () => {
      if (mb.disabled || gen !== generation || !alive()) return;
      mb.disabled = true;
      if (!idx && !more) { generation++; kciIdxP = null; kciNewP = null; return kciNewSec(sec,live); }
      if (!failed) { want = visible.length + 20; if (older) span++; }
      return draw(visible.length);
    };
  }
  // If another device just hid a paper, update this list after sync.
  const snapshot=JSON.stringify(KH.map);
  synced.then(()=>{ if (alive() && JSON.stringify(KH.map)!==snapshot) draw(); });
  let batch = [], batchTill = 0;
  sec.onclick = e => {
    const b = e.target.closest('[data-kci-x]'); kciFav(e);
    if (!b || !sec.contains(b)) return;
    const id = b.dataset.kciX;
    if (kciHidden(id)) return;
    kciSetHidden([id], true);
    if (Date.now() > batchTill) batch = [];
    batch.push(id); const ids = batch.slice(); batchTill = Date.now() + 5000;
    toast(ids.length > 1 ? ids.length+'편을 숨겼습니다' : '숨겼습니다',5000,{label:'되돌리기',fn:()=>{kciSetHidden(ids,false);batch=[];batchTill=0;if(alive())draw();}});
    draw();
  };
  await draw();
}

export { KH, kciAnew, kciHiddenReady, kciMerge, kciHidden, kciSetHidden, kciRows, kciIssue, kciWho, kciWhen, kciJn, kciPub, kciHouse, titleHtml, byLine, kciRow, kciFav, kciNew, kciFew, kciTop, kciTopics, kciNewSec };
