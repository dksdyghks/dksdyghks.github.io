// 책장 (app.js's part): KCI law papers — the index, the new papers, the papers set aside
import * as api from './api.js';
import * as store from './store.js';
import { papers, kciq, pfind, $, esc, I, LOCAL_KCI } from './app.js';
import { uiMerge } from './app-prefs.js';
import { FV, favMerge, favPush } from './app-favs.js';
import { paperShortcut, matchingFile, shelfTitles } from './app-paper-sheet.js';
import { toast } from './app-ui.js';
/* KCI law papers. Month files are partial and dated by publication. */
const kciUrl = (path) => new URL('./kci/' + path, location.href);
let kciIdxP = null, kciNewP = null, kciIdxAt = 0;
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
const kciNew = () => (kciNewP ||= fetch(kciUrl('new.json'), { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : [])).then((d) => (Array.isArray(d) ? d : [])).catch(() => { kciNewP = null; return []; }));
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
    kciMonthP.set(rev,task.catch(()=>{kciMonthP.delete(rev);return [];}));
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
      KH.map = (await store.get('kv', 'kciHidden').catch(() => null)) || {};
      KH.q = (await store.get('kv', 'kciHiddenQ').catch(() => null)) || {};
      for (const [k, v] of Object.entries(KH.q)) if (!KH.map[k] || v.at >= KH.map[k].at) KH.map[k] = v;   // (a word not sent yet)
    })());
    if (navigator.onLine) {
      try { const r = await Promise.race([api.getPrefs(), new Promise((_, no) => setTimeout(() => no(new Error('slow')), 2500))]); kciMerge(r && r.hidden); if (r && r.ui) uiMerge(r.ui); if (r && r.fav) favMerge(r.fav); } catch (e) { /* this device's word stands until the server answers */ }
    }
    if (Object.keys(KH.q).length) kciPush();
    if (Object.keys(FV.q).length) favPush();
  })());
}
function kciMerge(h) {
  if (!h || typeof h !== 'object') return;
  for (const [k, v] of Object.entries(h)) if (v && Number.isFinite(v.at) && (!KH.map[k] || v.at > KH.map[k].at)) KH.map[k] = { at: v.at, on: !!v.on };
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
async function kciPush() {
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
const kciIssue = (x) => (typeof papers.issueText === 'function' ? papers.issueText({ journal: x.journal || x.j || '', v: x.v, i: x.i }) : x.v && x.i ? `제${x.v}권 제${x.i}호` : x.i ? `제${x.i}호` : x.v ? `제${x.v}권` : '');
const kciWho = (x) => ((x.a || []).length > 3 ? x.a.slice(0, 3).join('·') + ' 외' : (x.a || []).join('·'));
const kciWhen = (x) => (x.y ? `${x.y}.${x.m ? ` ${Number(x.m)}.` : ''}` : '');
const kciJn = (x) => x.journal || x.j || '';
const kciPub = (x) => x.publisher || x.p || '';
function kciRow(x, shelf, opts = {}) {
  // Annual records need distinct buttons even when the article ID is absent.
  const rowKey=x.id || JSON.stringify([kciJn(x),kciPub(x),x.y,x.v,x.i,x.fp,x.t,x.a]);
  kciRows.set(rowKey,x);
  const mine = opts.exactId ? shelf.articles?.get(x.id) : matchingFile(shelf,x);
  const j = kciJn(x), iss = kciIssue(x), when = kciWhen(x), who = kciWho(x), cites = x.c || 0;
  const jn = opts.jtap && j ? `<i class="pp-jn" role="link" tabindex="0" data-jn="${esc(j)}" data-jp="${esc(kciPub(x))}">${esc(j)}</i>` : esc(j);
  const meta = [who ? esc(who) : '', j ? `${jn}${iss ? ' ' + esc(iss) : ''}` : esc(iss), when ? esc(when) : ''].filter(Boolean).join(' · ');
  const badges = `${mine ? ' <em class="pp-mine">내 책장</em>' : ''}${cites ? ` <em class="pp-cited">피인용 ${cites}</em>` : ''}`;
  const ab = opts.snip && x.ab ? `<span class="pp-ab">${esc(x.ab.length > 118 ? x.ab.slice(0, 117) + '…' : x.ab)}</span>` : '';
  // (관심 없음: an eye shut — set aside, not deleted; ✕ means 닫기 everywhere else)
  const xBtn = opts.x ? `<button type="button" class="kci-x" data-kci-x="${esc(x.id)}" aria-label="관심 없음 · 숨기기" title="관심 없음 · 숨기기">${I.eyeOff}</button>` : '';
  return `<div class="kci-item${opts.x ? '' : ' no-x'}"><button type="button" class="lrow pp-row" data-kci="${esc(rowKey)}"><b>${esc(x.t)}${badges}</b><span>${meta}</span>${ab}</button>${paperShortcut(x,mine)}${xBtn}</div>`;
}
// OAI is a change feed, not an issue catalogue. Keep archive coverage separate
// from searches of article titles by publication month.
const kciMonthKey = x => x.y + '-' + String(+x.m || 0).padStart(2, '0');
const kciFields = ['헌법', '행정', '형사', '법', '판결', '선거', '권리', '처분', '수사', '규제', '책임', '재판'];
// Identical journal preferences for the archive and the KCI API.
const kciPreferred = journal => {
  const j = String(journal||'').replace(/\s+/g,'');
  return /헌법|행정|공법|입법|국가법|지방자치|자치|인권|통일|북한|사회보장|사회법|환경법|환경과|토지공법|토지법|경제규제|규제와|법제|법과정책|법정책|선거|정치|의정|민주|법철학|법사학|법과\s*사회|법이론|형사|형법|교정|矯正|범죄|피해자|소년|보호관찰|노동|항공우주|부동산법학|법학연구|법학논|법학일반|기타법학|비교법연구|비교공법|외법논집|저스티스|법조|국제법학회|법학교육|기초법/.test(j) || !/조세|세무|지방세논|관세|민사|재산법|가족법|친족|상속|부동산경영|부동산연구|감정평가|상사|상법|기업법|경영법|회사|금융법|증권|보험법|회생|도산|경쟁법|법경제|선진상사|지식재산|산업재산|저작권|특허|지적재산|엔터테인먼트|스포츠|문화미디어|정보법|콘텐츠|과학기술|의생명|의료|보건|약사|소비자|동물법|건설법무|건설법|해사|선박|국제거래|국제사법|국제경제|통상법|비교사법/.test(j);
};
function kciLawRow(x, key) {
  if (!/^ART\d{6,12}$/.test(x.id) || !x.t || kciMonthKey(x) !== key) return null;
  const cat = String(x.cat || '').replace(/\s/g,''), j = x.journal || '';
  if (!/(법학|헌법|형법|형사법|공법|민법|사법학|행정법|소송법|상법|국제법|법이론|법철학|노동법)/.test(cat) &&
      !/(법학|헌법|형법|법연구|형사|공법|행정법|판례|저스티스|^법조$|법제|사법연구|^사법$)/.test(j)) return null;
  const { raw, ...row } = x;
  return { ...row, j, p:x.publisher || '', pub:kciPreferred(j) ? 1 : 0 };
}
function kciMergeMonth(local, extra, preferred, hidden, match) {
  const unique = new Map();
  for (const x of [...local, ...extra]) {
    if (!x?.id || hidden(x.id)) continue;
    const old = unique.get(x.id);
    if (!old) unique.set(x.id, x);
    else if (x.ab?.length > (old.ab?.length || 0)) unique.set(x.id, {...old, ab:x.ab});
  }
  const groups = new Map();
  // A matching title can be published outside the usual journals.
  const ordered = [...unique.values()].filter(x=>!preferred || (match ? match(x) : x.pub!==0)).sort(kciOrder);
  // Interleave journals within a month so one long issue cannot hide all
  // other publications. Preserve the page order of each individual issue.
  const rank = new Map();
  for (const x of ordered) {
    const k = JSON.stringify([x.j||x.journal,x.p||x.publisher]);
    const n = groups.get(k) || 0; groups.set(k,n+1); rank.set(x.id,n);
  }
  return ordered.sort((a,b)=>rank.get(a.id)-rank.get(b.id));
}
// A partial, repeated or off-month page must not advance the cursor.
// Valid rows from it remain visible while the page is retried.
function kciPageComplete(r, at, st) {
  const expected = Math.min(100,Math.max(0,r.total-(st.page-1)*100));
  const ids = r.rows.map(x=>x.id);
  return (expected>0 || (!r.total && st.page===1)) && ids.length===expected &&
    new Set(ids).size===expected && r.rows.every(x=>/^ART\d{6,12}$/.test(x.id) && kciMonthKey(x)===at && !st.seen?.has(x.id));
}
const kciExtras = {extra:new Map(),state:new Map(),view:{preferred:true,filter:'',want:20}};
let kciReadyP;
function kciExtraReady() {
  return kciReadyP ||= store.get('kv','kci:extra:1').then(entries=>{
    for (const [key,rows] of Array.isArray(entries) ? entries : []) {
      if (!/^\d{4}-\d\d$/.test(key) || !Array.isArray(rows)) continue;
      kciExtras.extra.set(key,rows.map(x=>kciLawRow(x,key)).filter(Boolean));
    }
  }).catch(()=>{});
}
function kciAddSaved(f,q) {
  if (f.kind && f.kind!=='ARTICLE') return;
  const words=kciq.words(q).map(kciq.bare).map(papers.norm).filter(Boolean);
  if (!words.length) return;
  for (const rows of kciExtras.extra.values()) for (const x of rows) {
    if (f.pool.byId.has('k:'+x.id)) continue;
    const text=papers.norm([x.t,x.j,x.p,...(x.a || []),...(x.kw||[]),x.ab].join(' '));
    if (words.every(w=>text.includes(w))) f.pool.add(pfind.partOf.idx(x),f.seq++);
  }
}
async function kciNewSec(sec, live) {
  if (!sec) return;
  const synced=kciHiddenReady().catch(()=>{});
  let topics = null;
  // LOCAL-KCI-BEGIN
  topics = LOCAL_KCI ? import('./kci-view.js').then(m=>m.topicSettings()).catch(()=>null) : null;
  // LOCAL-KCI-END
  const [idx, focus] = await Promise.all([kciIndex(), topics, KH.local, kciExtraReady()]);
  const alive = () => live() && sec.isConnected;
  if (!alive()) return;
  const today = new Date(Date.now() + 9 * 3600000);
  const recent = Array.from({length: 24}, (_,i) => new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth()-i, 1)).toISOString().slice(0,7));
  const months = Object.keys(idx?.months || {}).filter(k => /^\d{4}-\d\d$/.test(k) && idx.months[k] > 0).sort().reverse();
  const choices = [...new Set([...recent, ...months])].sort().reverse();
  const fallback = months.length || !navigator.onLine ? [] : await kciNew();
  if (!alive()) return;
  let {preferred,filter,want,span=1} = kciExtras.view;
  const noTopics = LOCAL_KCI && !focus;
  if (noTopics) preferred = false;
  if (!choices.includes(filter)) filter = '';
  let generation = 0, waiting = false;
  const {extra,state} = kciExtras, loaded = new Map();
  const listOf = () => filter ? [filter] : [...new Set([...months,...[...extra.keys()].filter(k=>extra.get(k)?.length),...fallback.map(kciMonthKey)])].sort().reverse();
  const rows = key => kciMergeMonth(loaded.get(key)||[], extra.get(key)||[],preferred,kciHidden,focus?.match);
  const current = () => filter || recent[0];
  const expanded = key => state.get(key) || {term:0, page:1, msg:''};
  async function draw() {
    if (!alive()) return;
    if (!noTopics) kciExtras.view={preferred,filter,want,span};
    const gen = ++generation, keys = listOf(), visible = [], seen = new Set(), byMonth = new Map();
    const focused = preferred && focus;
    let more = false, failed = false, older = '';
    for (const key of keys) {
      // A rare term must never cause a silent scan of the entire archive.
      if (focused && byMonth.size >= span) { older = key; more = true; break; }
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
    // Finishing a background lookup must not discard a topic edit or analysis.
    const dialog = sec.querySelector('dialog[open]');
    if (dialog) {
      dialog.addEventListener('close', () => { if (gen === generation) draw(); }, {once:true});
      return;
    }
    const shelf = shelfTitles(), at = current(), st = expanded(at);
    const options = choices.map(k => '<option value="'+k+'"'+(k===filter?' selected':'')+'>'+monthName(k)+'</option>').join('');
    const options2 = (noTopics?'':'<option value="fav">관심 분야</option>')+'<option value="all"'+(preferred?'':' selected')+'>법학 전 분야</option>';
    let html = '', last = '';
    for (const {key,x} of visible) {
      if (key !== last) {
        const a = byMonth.get(key);
        const full=preferred && !focused ? kciMergeMonth(loaded.get(key)||[],extra.get(key)||[],false,kciHidden) : a;
        const count=focused ? '관심 주제 '+a.length+'편' : a.length<full.length ? '관심 '+a.length+'편 / 수집 '+full.length+'편' : a.length+'편';
        html += '<div class="kci-month">'+monthName(key)+' · '+new Set(a.map(x=>[kciJn(x),kciPub(x)].join('|'))).size+'종 · '+count+'</div>'; last = key;
      }
      html += kciRow(x, shelf, {x:true,jtap:true});
    }
    const through = /^\d{4}-\d\d-\d\d$/.test(idx?.through) ? ' · '+idx.through+' 수집 기준' : '';
    const status = waiting ? 'KCI 제목 조회 중…' : failed ? (navigator.onLine?'발행월 목록을 불러오지 못했습니다.':'이 기기에 저장되지 않은 발행월입니다. 연결 후 다시 열어 주세요.') :
      noTopics ? '주제 설정을 불러오지 못해 법학 전 분야를 표시합니다.' :
      idx?.cached ? '기기에 저장된 수집분'+through : st.msg || (extra.get(at)?.length ? '수집분과 이 기기에서 추가 조회한 논문 · 발행량 일부' : '');
    const act = !navigator.onLine || st.term >= kciFields.length ? '' : '<button type="button" class="law-eg kci-live"'+(waiting?' disabled':'')+'>'+(!filter?Number(at.slice(5))+'월 ':'')+(st.term||st.page>1?'KCI 더 찾기':'KCI 추가 조회')+'</button>';
    const lastKey = [...byMonth.keys()].at(-1);
    const noMatch = focused && lastKey && !byMonth.get(lastKey).length &&
      (loaded.get(lastKey)?.length || extra.get(lastKey)?.length);
    const note = noMatch && html && !failed ? ' · '+monthName(lastKey)+'에 표시할 관심 논문이 없습니다' : '';
    const empty = failed ? '목록을 불러오지 못했습니다' : noMatch ?
      monthName(lastKey)+(byMonth.size>1?'까지':'에')+' 표시할 관심 논문이 없습니다' :
      '이 기간에 표시할 수집 논문이 없습니다';
    const moreLabel = failed || (!idx && !more) ? '목록 다시 불러오기' : older ? monthName(older)+' 더 보기' : '더 보기';
    sec.hidden = false;
    sec.innerHTML = '<div class="list-h"><h2 class="sec-h">KCI 법학 논문</h2></div>'+
      '<div class="kci-filter"><select aria-label="발행월"><option value="">최근 발행순</option>'+options+'</select><select aria-label="학술지 범위">'+options2+'</select>'+act+'</div>'+
      '<p class="kci-foot" role="status">'+esc((status || (idx?'수집된 논문만 표시'+through:'수집 목록 연결 제한 · 월별 추가 조회 가능'))+note)+'</p>'+
      '<div class="list law-list kci-list">'+(html || '<p class="none">'+esc(empty)+'</p>')+
      (more||failed||!idx?'<button type="button" class="more kci-more">'+esc(moreLabel)+'</button>':'')+'</div>';
    const [month,field] = sec.querySelectorAll('select');
    const restart = () => { want = 20; span = 1; return draw(); };
    month.onchange = () => { filter = month.value; return restart(); };
    field.onchange = () => { preferred = field.value === 'fav'; return restart(); };
    focus?.attach(sec, () => { preferred = true; return restart(); });
    const mb = $('.kci-more',sec);
    if (mb) mb.onclick = () => {
      if (mb.disabled || gen !== generation || !alive()) return;
      mb.disabled = true;
      if (!idx && !more) { generation++; kciIdxP = null; kciNewP = null; return kciNewSec(sec,live); }
      if (!failed) { want = visible.length + 20; if (older) span++; }
      return draw();
    };
    const lookup = $('.kci-live',sec);
    if (lookup) lookup.onclick = async () => {
      if (waiting || !alive()) return;
      filter = at; waiting = true; want = Math.max(want,20); draw();
      const saved = new Map((extra.get(at)||[]).map(x=>[x.id,x]));
      const query = at.replace('-','');
      let problem = '';
      try {
        // Bound each tap, retain the cursor for a long result, and never
        // infer the field from a match on the single character 법.
        for (let n=0; n<3 && st.term<kciFields.length && alive() && current()===at; n++) {
          const params = {title:kciFields[st.term], dateFrom:query,dateTo:query,displayCount:'100',page:String(st.page),sortNm:'pubiYr',sortDir:'desc'};
          const r = pfind.kciParse(await api.kciSearch(params,{mark:false}));
          if (!alive()) return;
          if (r.total && (!r.rows.length || r.rows.every(x=>!x.id || !x.y || !x.m))) throw new Error('incomplete');
          for (const row of r.rows) {
            const x = kciLawRow(row,at);
            if (x && !saved.has(x.id)) { saved.set(x.id,x); }
          }
          if (!kciPageComplete(r,at,st)) throw Object.assign(Error('partial'),{code:'partial'});
          if (st.page * 100 >= r.total || st.page >= 1000) { st.term++; st.page=1; st.seen=null; }
          else {
            st.seen ||= new Set();
            for (const row of r.rows) st.seen.add(row.id);
            st.page++;
          }
        }
      } catch(e) { problem = e.code==='partial'?'일부 응답 누락 · 같은 페이지 다시 조회 가능':e.code==='busy'?'KCI 이용 한도 도달':e.code==='no_key'?'KCI 연결 설정 확인 필요':e.code==='kci_refused'?'KCI 요청 거절':'KCI 연결 또는 응답 오류'; }
      finally {
        waiting = false;
        extra.set(at,[...saved.values()]);
        if (saved.size) {
          const entries = [...extra].filter(([,list])=>list.length).slice(-12).map(([k,list])=>[k,list.slice(0,600).map(x=>({...x,ab:(x.ab||'').slice(0,320)}))]);
          store.put('kv','kci:extra:1',entries).catch(()=>{});
        }
        const ids = new Set((loaded.get(at)||[]).map(x=>x.id));
        const added = [...saved.keys()].filter(id=>!ids.has(id)).length;
        st.msg = [problem, !problem||added?'제목 검색으로 '+added+'편 추가':'', '일부 수집분'].filter(Boolean).join(' · ');
        state.set(at,st);
        if (alive()) draw();
      }
    };
  }
  // If another device just hid a paper, update this list after sync.
  const snapshot=JSON.stringify(KH.map);
  synced.then(()=>{ if (alive() && JSON.stringify(KH.map)!==snapshot) draw(); });
  let batch = [], batchTill = 0;
  sec.onclick = e => {
    const b = e.target.closest('[data-kci-x]');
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

export { KH, kciHiddenReady, kciMerge, kciHidden, kciSetHidden, kciRows, kciIssue, kciWho, kciWhen, kciJn, kciPub, kciRow, kciExtras, kciExtraReady, kciAddSaved, kciNewSec };
