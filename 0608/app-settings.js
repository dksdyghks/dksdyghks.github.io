// 책장 (app.js's part): 설정 — 점검 결과, 앱으로 설치, 기기, 오류 기록
import * as api from './api.js';
import * as store from './store.js';
import { shared, laws, pfind, $, esc, el, VERSION, ERR_MAX, errList, unreached, offline, S, APP_NAME, WRITE_ON, signOutHere, LOCK_OPTS, lockAfter, lockOffSheet, liveFiles } from './app.js';
import { uiGet, uiSet, MARKS, MARK_DEF, markName } from './app-prefs.js';
import { render, labnext } from './app-draw.js';
import { currentLawRows } from './app-law-screens.js';
import { copyText } from './app-tables.js';
import { exportAllMarks, importMarks } from './app-marks.js';
import { prefetch, keepMode } from './app-places.js';
import { toast, sheet, closeSheet, confirmBox, shareKeySheet, size, ago } from './app-ui.js';
/* ================= settings ================= */
/* ---------- 점검 결과: the server's daily check of the outside sources (/api/diag/last) ---------- */
// Each day the server (its hourly cron, and a check from Korea when a device there signs in) asks every outside source once;
// a source counts as working that day when any check found it working, and as failing when it did not work two days in a
// row. 설정 shows the last 14 days; a screen whose source failed two days in a row says so in one quiet line under its box.
const SRC_NAMES = { data: '헌재 판례정보', ccourt: '헌재 소식', acrc: '행정심판 재결례', law: '국가법령정보센터 직접 연결', moleg: '법제처 해석례·규칙',
  assembly: '국회 의안정보', nars: '국회입법조사처', kci: 'KCI 논문 수집', kcisearch: 'KCI 논문 검색 전용 API', nanet: '국회도서관', nl: '국립중앙도서관',
  scienceontoken: 'ScienceON 접속', scienceon: 'ScienceON', ...(WRITE_ON ? { anthropic: '다듬기 (Claude)' } : {}) };
const SCREEN_SRCS = { cases: ['data', 'ccourt', 'acrc', 'law', 'moleg'], law: ['law', 'moleg', 'assembly', 'nars'], papers: ['kci', 'kcisearch', 'nanet', 'scienceontoken', 'scienceon', 'nars'] };
const kstDay = (ms) => new Date(ms + 9 * 3600e3).toISOString().slice(0, 10);
const dayDot = (day, year) => { const [y, m, d] = day.split('-'); return `${year ? y + '. ' : ''}${+m}. ${+d}.`; };
const DIAG_FRESH = 3 * 3600e3;
let diagMem = null, diagAsk = null, diagMiss = 0;   // { got, d } (d: null when the server has no record yet); the last failed ask
async function diagLast(force) {
  if (!diagMem) { const k = await store.get('kv', 'diagLast').catch(() => null); if (k && k.got) diagMem = k; }
  if (!force && diagMem && Date.now() - diagMem.got < DIAG_FRESH) return diagMem.d;
  const fail = (code) => Object.assign(new Error(code), { code });
  if (!force && Date.now() - diagMiss < 10 * 60e3) { if (diagMem) return diagMem.d; throw fail('server'); }   // (asked again in a while)
  if (!api.base() || !api.hasToken()) throw fail('auth');
  if (navigator.onLine === false) throw fail('offline');
  diagAsk = diagAsk || (async () => {
    let r;
    try { r = await fetch(api.base() + '/api/diag/last', { headers: api.authHeader(), cache: 'no-store', ...(typeof AbortSignal.timeout === 'function' ? { signal: AbortSignal.timeout(20000) } : {}) }); } catch (e) { throw fail(navigator.onLine === false ? 'offline' : 'server'); }
    const d = await r.json().catch(() => null);
    if (r.status === 404) return null;   // (no check made yet)
    if (!r.ok || !d) throw fail((d && d.error) || 'http_' + r.status);
    // kept: what the screens need (the answers' own text is left on the server)
    return { at: d.at, from: d.from, country: d.country, days: Array.isArray(d.days) ? d.days : [], failing: Array.isArray(d.failing) ? d.failing : [], acrc: d.acrc || null };
  })().then((d) => { diagMem = { got: Date.now(), d }; store.put('kv', 'diagLast', diagMem).catch(() => {}); return d; }, (e) => { diagMiss = Date.now(); throw e; }).finally(() => { diagAsk = null; });
  return diagAsk;
}
// the sources of this screen that failed two days in a row (an old record — the last check more than a day ago — says nothing)
// a source the screen only falls back on (or adds to) is not news while the one it stands beside works: 국가법령정보센터's own
// service backs up 법제처's, KCI's search and ScienceON add to the KCI index and 국회도서관 (설정 '점검 결과' still lists them all)
const SRC_BESIDE = { law: 'moleg', kcisearch: 'kci', scienceontoken: 'nanet', scienceon: 'nanet' };
const downKeys = (d, screen) => (!d || !d.days || !d.days.length || !d.failing || !d.failing.length || d.days[d.days.length - 1].day < kstDay(Date.now() - 864e5)
  ? [] : (SCREEN_SRCS[screen] || []).filter((k) => d.failing.includes(k) && !(SRC_BESIDE[k] && !d.failing.includes(SRC_BESIDE[k]))));
function downFor(d, screen) { return [...new Set(downKeys(d, screen).map((k) => SRC_NAMES[k].replace(/ 접속$/, '')))]; }
// how many days in a row, to the last day checked, a source did not work (a day with no check ends the count)
function downRun(days, k) {
  let n = 0;
  for (let i = days.length - 1; i >= 0 && days[i].ok && days[i].ok[k] === false; i--) {
    if (i < days.length - 1 && Date.parse(days[i + 1].day) - Date.parse(days[i].day) !== 864e5) break;
    n++;
  }
  return n;
}
// the screen's note: '국회입법조사처에 이틀째 닿지 않습니다 …' (사흘째, 5일째; several sources down for different spans: 며칠째)
function downText(d, screen) {
  const names = downFor(d, screen); if (!names.length) return '';
  const runs = new Set(downKeys(d, screen).map((k) => downRun(d.days, k)));
  const n = runs.size === 1 ? [...runs][0] : 0;
  const span = n === 2 ? '이틀째' : n === 3 ? '사흘째' : n === 4 ? '나흘째' : n > 4 ? (n >= 14 ? `${n}일 넘게` : `${n}일째`) : '며칠째';
  return `${names.join(' · ')}에 ${span} 닿지 않습니다 · 그 결과는 빠질 수 있습니다`;
}
function downNote(cIn, screen) {
  const top = cIn.classList.contains('law-top') ? cIn : cIn.querySelector(':scope > .law-top:not(.is-stale)'); if (!top) return;
  const paint = (d) => {
    if (!top.isConnected) return;
    const t = downText(d, screen);
    let p = top.querySelector(':scope > .dn-note');
    if (!t) { if (p) p.remove(); return; }
    if (!p) { p = el('p', 'dn-note'); top.appendChild(p); }
    p.textContent = t;
  };
  if (diagMem) paint(diagMem.d);
  diagLast().then(paint, () => {});
}
const whyText = (w) => (w === 'KCI_KEY_SHARED' ? 'KCI 전용 인증키 필요' : /^HTTP_\d{3}$/.test(w) ? w.replace('_',' ') : !w ? '' : /^HTTP \d+$/.test(w) ? w : w === 'refused' ? '요청을 받지 않음' : /timeout|abort/i.test(w) ? '응답 없음' : '연결 안 됨');
function diagHtml(d, keptAt) {
  if (!d) return '<p class="kv-note">아직 점검한 기록이 없습니다 · 서버가 하루 한 번 점검합니다</p>';
  const now = Date.now(), cols = [];
  for (let i = 13; i >= 0; i--) cols.push(kstDay(now - i * 864e5));
  const byDay = new Map((d.days || []).map((x) => [x.day, x]));
  const seen = new Set();
  for (const x of d.days || []) for (const k of Object.keys(x.ok || {})) seen.add(k);
  const srcs = [...Object.keys(SRC_NAMES).filter((k) => seen.has(k)), ...[...seen].filter((k) => !SRC_NAMES[k] && (WRITE_ON || k !== 'anthropic')).sort()];
  const name = (k) => SRC_NAMES[k] || k;
  const t = new Date((d.at || 0) + 9 * 3600e3);
  const when = d.at ? `${t.getUTCMonth() + 1}. ${t.getUTCDate()}. ${String(t.getUTCHours()).padStart(2, '0')}:${String(t.getUTCMinutes()).padStart(2, '0')}` : '';
  const where = d.from === 'cron' ? '자동 점검' : d.country === 'KR' ? '한국에서' : '';
  const failing = d.failing || [];
  // (the record's last day before yesterday: the server has not checked since — what it found then is said as of then)
  const lastDay = (d.days || []).length ? d.days[d.days.length - 1].day : '', stale = lastDay && lastDay < kstDay(now - 864e5);
  // each source not working on the latest day it was checked: since when, and what it answered
  const now0 = [];
  for (const k of srcs) {
    const recs = (d.days || []).filter((x) => x.ok && k in x.ok);
    const last = recs[recs.length - 1];
    if (!last || last.ok[k] !== false) continue;
    let from = last.day;
    for (let i = recs.length - 2; i >= 0 && recs[i].ok[k] === false; i--) from = recs[i].day;
    now0.push(`<li><b>${esc(name(k))}</b> ${from === last.day ? dayDot(from) : `${dayDot(from)}부터`} 안 됨${last.why && last.why[k] ? ` · ${esc(whyText(last.why[k]))}` : ''}</li>`);
  }
  const cell = (day, k) => {
    const x = byDay.get(day), v = x && x.ok ? x.ok[k] : undefined;
    if (v === true) return `<td class="dg-ok" title="${dayDot(day)} 됨"><span class="vh">됨</span></td>`;
    if (v === false) return `<td class="dg-x" title="${dayDot(day)} 안 됨${x.why && x.why[k] ? ' · ' + esc(whyText(x.why[k])) : ''}"><span aria-hidden="true">✕</span><span class="vh">안 됨</span></td>`;
    return `<td class="dg-n" title="${dayDot(day)} ${x ? '점검하지 않음' : '점검 없음'}"><span class="vh">점검 없음</span></td>`;
  };
  const head = cols.map((day) => `<th scope="col" title="${dayDot(day, true)}"${day === cols[cols.length - 1] ? ' class="dg-today"' : ''}>${+day.slice(8)}</th>`).join('');
  const rows = srcs.map((k) => `<tr${failing.includes(k) ? ' class="dg-bad"' : ''}><th scope="row" title="${esc(name(k))}">${esc(name(k))}</th>${cols.map((day) => cell(day, k)).join('')}</tr>`).join('');
  const lastLine = `<p class="kv"><span>마지막 점검</span><b>${esc([when, where].filter(Boolean).join(' · ') || '—')}</b></p>`;
  if (!srcs.length) return lastLine + '<p class="kv-note">날짜별 점검 기록은 아직 없습니다 · 서버가 하루 한 번 점검합니다</p>';
  return lastLine
    + (failing.length ? `<p class="dg-sum dg-warn">${stale ? dayDot(lastDay) + ' 점검에서 ' : ''}이틀 연속 안 된 곳 · ${failing.map((k) => esc(name(k))).join(', ')}</p>` : '<p class="dg-sum">이틀 연속 안 된 곳은 없습니다</p>')
    + (stale ? `<p class="kv-note">${dayDot(lastDay)} 뒤로는 점검한 기록이 없습니다</p>` : '')
    + (now0.length ? `<ul class="dg-why">${now0.join('')}</ul>` : '')
    + (srcs.length ? `<div class="dg-wrap"><table class="dg-t"><caption class="vh">최근 14일 점검 결과</caption><thead><tr><th scope="col" class="dg-c0">${+cols[0].slice(5, 7) === +cols[13].slice(5, 7) ? +cols[0].slice(5, 7) : +cols[0].slice(5, 7) + '–' + +cols[13].slice(5, 7)}월</th>${head}</tr></thead><tbody>${rows}</tbody></table></div>
      <p class="dg-key" aria-hidden="true"><i class="dg-ok"></i>됨 <i class="dg-x">✕</i>안 됨 <i class="dg-n"></i>점검 없음</p>` : '')
    + (d.acrc && d.acrc.want ? `<p class="kv-note">행정심판 재결례 ${d.acrc.want}개월 가운데 ${Math.min(d.acrc.months || 0, d.acrc.want)}개월을 모았습니다</p>` : '')
    + (keptAt ? `<p class="kv-note">지금은 새 결과를 받지 못해 ${esc(keptAt)}에 받은 결과를 보여 드립니다</p>` : '');
}
async function checkResearchSource(kind, button, note) {
  button.disabled = true;
  const kci = kind === 'kci';
  note.textContent = kci ? '‘관습헌법’ 논문을 조회하고 있습니다. 최대 1분이 걸릴 수 있습니다.' : '‘공직선거법’을 조회하고 있습니다…';
  try {
    if (kci) {
      const xml = await api.kciSearch({ title: '관습헌법', page: '1', displayCount: '10' }, { mark: false });
      const r = pfind.kciParse(xml);
      if (!r.rows.some(x => x.id && x.t.includes('관습헌법'))) throw new Error('missing');
      const src = xml.includes('source="data.go.kr/B552540"') ? '공공데이터포털' : 'KCI 전용 API';
      note.textContent = src + ' · 총 ' + r.total + '건 중 ' + r.rows.length + '건 확인';
    } else {
      const d = await api.lawSearch({ target: 'law', query: '공직선거법', display: '20' });
      const found = currentLawRows(d).find(x => x.법령명한글 === '공직선거법');
      if (!found) throw new Error('missing');
      const a = document.createElement('a');
      a.href = laws.lawGoKr.law(found.법령명한글); a.target = '_blank'; a.rel = 'noopener noreferrer';
      a.textContent = '공직선거법 원문 열기';
      note.textContent = (d.source === 'data.go.kr/1170000' ? '공공데이터포털' : '국가법령정보센터 직접 연결') + ' · 법령 목록 확인 · ';
      note.append(a);
    }
  } catch (e) {
    note.textContent = e.code === 'offline' ? '인터넷 연결을 확인하세요.' : e.code === 'auth' ? '연구실에 다시 로그인하세요.' :
      kci ? 'KCI에서 제목 검색 결과를 받지 못했습니다. 잠시 후 다시 시도하세요.' : '공직선거법 목록을 확인하지 못했습니다.';
  } finally { button.disabled = false; }
}
async function checkScienceOn(button, note) {
  button.disabled = true;
  note.textContent = '‘헌법’으로 논문을 검색하고 있습니다…';
  try {
    const data = await api.scienceon('search', { q: '헌법', field: 'BI', page: '1', rows: '1' }, { check: true });
    note.textContent = (data.via === 'pc' ? '이 PC에서 검색 성공 · ' : '검색 성공 · ') + String(data.rows.find(r => r.Title).Title).slice(0, 90);
  } catch (e) {
    const code = e.srcCode;
    if (e.via === 'pc') {
      const stage = e.stage === 'token' ? '토큰 발급' : '논문 검색';
      note.textContent = '이 PC에서 ' + stage + ' 실패 (' + code + '). ' +
        (['RECONNECT','E4103','E4106'].includes(code) ? '확장 프로그램에서 연결 정보를 지운 뒤 다시 연결하세요.' : 'ScienceON 연결 설정을 확인하세요.');
      return;
    }
    const reason = {
      CONFIG: '서버에 저장된 인증 정보 형식을 확인하세요.',
      NETWORK: '서버에서 ScienceON에 연결하지 못했습니다.',
      FORMAT: 'ScienceON 응답을 읽지 못했습니다.',
      E4006: '인증 요청을 확인할 수 없습니다. 신청 정보와 허용 IP를 확인하세요.',
      E4103: '접속 토큰이 유효하지 않습니다.',
      E4104: 'API 이용 승인 상태를 확인하세요.',
      E4105: 'Client ID를 확인하세요.',
      E4106: '갱신 토큰이 유효하지 않습니다.',
      E4107: '신청한 MAC 주소를 확인하세요.',
      HTTP_429: '호출 한도에 도달했습니다. 잠시 후 다시 시도하세요.'
    }[code];
    if (code === 'HTTP_520') {
      note.textContent = '연구실 서버에서 ScienceON ' + (e.stage === 'search' ? '논문 검색' : '토큰 발급') + ' 실패 (HTTP 520). 등록한 PC의 크롬에서 ScienceON 연결을 켠 뒤 새로고침하세요.';
      return;
    }
    note.textContent = reason ? reason + ' (' + code + ')' :
      e.code === 'no_key' ? '서버에 ScienceON 인증 정보가 없습니다.' :
      e.code === 'no_sample' ? '응답은 받았지만 논문을 확인하지 못했습니다.' :
      e.code === 'scienceon_token' ? 'ScienceON 토큰을 받지 못했습니다.' :
      e.code === 'offline' ? '인터넷 연결을 확인하세요.' : 'ScienceON 검색에 실패했습니다. 잠시 후 다시 시도하세요.';
  } finally { button.disabled = false; }
}
async function diagSection(body) {
  try { const d = await diagLast(true); if (body.isConnected) body.innerHTML = diagHtml(d); }
  catch (e) {
    if (!body.isConnected) return;
    if (diagMem) { const t = new Date(diagMem.got + 9 * 3600e3); body.innerHTML = diagHtml(diagMem.d, `${t.getUTCMonth() + 1}. ${t.getUTCDate()}. ${String(t.getUTCHours()).padStart(2, '0')}:${String(t.getUTCMinutes()).padStart(2, '0')}`); return; }
    body.innerHTML = `<p class="kv-note">${e && e.code === 'offline' ? unreached('볼 수 있습니다', '열어 보세요') : e && e.code === 'server' ? '책장 서버에 닿지 않습니다 · 잠시 뒤 다시 열어 보세요' : '지금은 점검 결과를 불러오지 못했습니다'}</p>`;
  }
}

/* ---------- 앱으로 설치: where the browser offers it (Chrome, Edge, Android), its own install box; elsewhere (Safari on an
   iPad, iPhone or Mac, Firefox) the few taps that do it, for that very device ---------- */
let installEvt = null;
const isApp = () => { try { return matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: window-controls-overlay)').matches || navigator.standalone === true; } catch (e) { return false; } };
const INSTALL_ICO = '<svg viewBox="0 0 24 24"><rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M12 7.5v7M9 11.8l3 3 3-3M10.5 18.5h3"/></svg>';
const paintInstall = () => document.querySelectorAll('.install-btn').forEach((b) => { b.hidden = isApp(); });
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; paintInstall(); });
addEventListener('appinstalled', () => { installEvt = null; paintInstall(); if (document.querySelector('.app')) toast('설치했습니다 · 이제 홈 화면이나 앱 목록에서 여세요', 6000); });
async function installApp() {
  if (isApp()) { toast('이미 앱으로 열려 있습니다'); return; }
  if (installEvt) {
    const e = installEvt;
    try { await e.prompt(); const r = await e.userChoice; if (r && r.outcome === 'accepted') { installEvt = null; return; } } catch (err) { /* the box could not open: the steps below */ }
    if (!installEvt) return;
  }
  const ua = navigator.userAgent;
  const ios = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const pad = ios && !/iPhone|iPod/.test(ua);
  const android = /Android/.test(ua);
  const safari = /Safari/.test(ua) && !/Chrome|Chromium|CriOS|FxiOS|EdgiOS|Edg\/|OPR|SamsungBrowser/.test(ua);
  const firefox = /Firefox|FxiOS/.test(ua);
  const SHARE = '<svg class="inl" viewBox="0 0 24 24" aria-label="공유"><path d="M12 15V4M8 7.5L12 4l4 3.5"/><path d="M8 11H6.5A1.5 1.5 0 0 0 5 12.5v6A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5v-6a1.5 1.5 0 0 0-1.5-1.5H16"/></svg>';
  let steps;
  if (ios) steps = [`Safari에서 ${pad ? '주소창 오른쪽' : '아래쪽 주소창 옆'}의 <b>공유</b> ${SHARE} 버튼을 누릅니다. <small>(안 보이면 주소창의 <b>⋯</b>를 먼저 누릅니다)</small>`,
    '목록을 올려 <b>홈 화면에 추가</b>를 누릅니다.', '<b>웹 앱으로 열기</b>가 켜져 있는지 보고 <b>추가</b>를 누릅니다.', `홈 화면의 ${esc(APP_NAME)} 아이콘으로 엽니다. 처음 한 번 비밀번호를 넣습니다.`];
  else if (android) steps = ['오른쪽 위 <b>⋮</b> 메뉴를 누릅니다.', '<b>앱 설치</b> 또는 <b>홈 화면에 추가</b>를 누릅니다.', `홈 화면의 ${esc(APP_NAME)} 아이콘으로 엽니다.`];
  else if (safari) steps = ['위쪽 메뉴 막대의 <b>파일</b> 메뉴(또는 공유 버튼)에서 <b>Dock에 추가…</b>를 누릅니다.', '<b>추가</b>를 누르면 Dock과 응용 프로그램 폴더에 생깁니다.'];
  else if (firefox) steps = ['Firefox는 컴퓨터에서 앱 설치를 지원하지 않습니다.', '<b>Chrome</b>이나 <b>Edge</b>, Mac이라면 <b>Safari</b>로 이 주소를 열고 다시 <b>앱으로 설치</b>를 누르세요.'];
  else steps = ['주소창 오른쪽 끝의 <b>설치</b> 아이콘을 누릅니다. <small>(없으면 <b>⋮</b> 메뉴 → <b>전송, 저장, 공유</b> → <b>페이지를 앱으로 설치</b>)</small>', '<b>설치</b>를 누르면 바탕화면·작업 표시줄에서 앱처럼 열 수 있습니다.'];
  const box = sheet(`<h2>앱으로 설치</h2><p class="sheet-p">${ios ? (pad ? '아이패드' : '아이폰') : android ? '이 휴대폰' : '이 컴퓨터'}에 ${esc(APP_NAME)}를 앱처럼 둡니다. 따로 내려받는 파일은 없고, 새 버전은 저절로 들어옵니다.</p>
    <ol class="steps">${steps.map((t) => `<li>${t}</li>`).join('')}</ol>
    ${ios && !safari ? '<p class="sheet-p small">지금 브라우저에 <b>홈 화면에 추가</b>가 없으면 Safari로 이 주소를 열어 주세요.</p>' : ''}
    <div class="row-btns"><button class="btn ghost inst-copy">주소 복사</button><button class="btn primary inst-ok">확인</button></div>`);
  $('.inst-ok', box).onclick = () => closeSheet();
  $('.inst-copy', box).onclick = async () => { try { await navigator.clipboard.writeText(new URL('./', location.href).href); toast('주소를 복사했습니다'); } catch (e) { toast(new URL('./', location.href).href, 6000); } };
}

// 설정 › 오류 기록: the newest first; 복사 gives them all as plain text (to paste in a note or a message)
const errWhen = (t) => { const d = new Date(t + 9 * 3600e3); return `${d.getUTCFullYear()}. ${d.getUTCMonth() + 1}. ${d.getUTCDate()}. ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`; };
const errLine = (x) => [errWhen(x.t), x.k + (x.n > 1 ? ` ×${x.n}` : ''), x.at, x.v].filter(Boolean).join(' · ');
function errHtml() {
  const l = errList().reverse();
  if (!l.length) return '<p class="kv-note">최근 오류 없음</p>';
  return `<ol class="err-list">${l.map((x) => `<li><small>${esc(errLine(x))}</small><span>${esc(x.m)}</span></li>`).join('')}</ol><button class="btn ghost err-copy" type="button">복사</button>`;
}
const errText = () => errList().reverse().map((x) => errLine(x) + '\n' + x.m).join('\n\n');
async function settings() {
  const used = S.index.files.reduce((s, f) => s + (f.size || 0), 0);
  const local = await store.filesSize().catch(() => 0);
  const est = await store.estimate();
  const box = sheet(`<h2>설정</h2>
    <section><h3>저장 공간</h3><p class="kv"><span>책장 서버</span><b>${size(used)} / 9GB</b></p><p class="kv-note">무료 한도(10GB) 안에서만 쓰도록 9GB까지만 올립니다. 휴지통에 있는 것도 비우기 전까지는 자리를 차지합니다.</p><p class="kv"><span>이 기기에 받아 둔 파일</span><b>${size(local)}</b></p>
      ${est && est.quota ? `<p class="kv"><span>이 기기에서 쓸 수 있는 공간</span><b>약 ${size(est.quota)}</b></p>` : ''}
      <div class="keep" role="radiogroup" aria-label="이 기기에 받아 두기"><p class="keep-h">이 기기에 받아 두기 <small>인터넷 없이도 읽을 수 있습니다</small></p>
        ${[['all', '모든 논문'], ['recent', '최근 30일'], ['opened', '열어 본 것만']].map(([k, t]) => `<label class="opt"><input type="radio" name="keep" value="${k}" ${keepMode() === k ? 'checked' : ''}><span>${t}</span></label>`).join('')}
        <p class="keep-n">${S.cached.size} / ${liveFiles().length}편 받아 둠</p></div>
      <button class="btn ghost clear-local">이 기기에 받아 둔 파일 비우기</button></section>
    ${isApp() ? '' : `<section class="inst"><h3>앱으로 설치</h3><p class="sheet-p small">홈 화면(컴퓨터는 Dock·작업 표시줄)에 ${esc(APP_NAME)} 아이콘이 생기고, 주소창 없이 앱처럼 열립니다. 인터넷 없이도 받아 둔 논문을 읽을 수 있습니다.</p><button class="btn primary install-go">앱으로 설치</button></section>`}
    <section class="lk"><h3>비밀번호 잠금 <small>이 기기</small></h3><p class="sheet-p small">앱을 열 때, 그리고 다른 앱이나 화면에 갔다가 이만큼 지나 돌아올 때 비밀번호를 묻습니다.</p>
      <div class="keep" role="radiogroup" aria-label="돌아올 때 비밀번호 묻기">${LOCK_OPTS.map(([k, t]) => `<label class="opt"><input type="radio" name="lockafter" value="${k}" ${lockAfter() === k ? 'checked' : ''}><span>${k === '0' ? '바로 (다른 앱에 다녀올 때마다)' : k === 'off' ? '묻지 않음' : t + ' 넘게 떠나 있었을 때'}</span></label>`).join('')}</div></section>
    <section><h3>올리기</h3><label class="opt"><input type="checkbox" class="an" ${S.prefs.autoName === false ? '' : 'checked'}><span>이름을 ‘저자_제목’으로 정리 <small>(부제 생략, 확실할 때만)</small></span></label></section>
    <section class="mk-names"><h3>표지 이름 <small>모든 기기에서 같습니다</small></h3><p class="sheet-p small">논문 메뉴의 ★ △ ✕ 아래에 보이는 이름입니다. 책장에서 표지별로 걸러 볼 때도 씁니다.</p>
      ${MARKS.map(([g, glyph]) => `<label class="field mk-name"><span>${glyph}</span><input type="text" data-mk="${g}" value="${esc(markName(g))}" placeholder="${esc(MARK_DEF[g])}" maxlength="12" enterkeyhint="done"></label>`).join('')}</section>
    <section><h3>공유로 넣기 <small>아이패드·아이폰</small></h3><p class="sheet-p small">Safari나 파일 앱의 공유 버튼에서 바로 책장에 넣습니다. 키를 한 번 만들어 단축어에 넣어 두면 됩니다.</p><button class="btn share-key">공유 키 만들기</button></section>
    <section><h3>시작하기 <small>책장 첫 화면의 안내</small></h3><p class="sheet-p small">접어 둔 시작하기 목록을 책장 첫 화면에 다시 보입니다.</p><button class="btn ghost ln-start">시작하기 다시 보기</button></section><!-- LABNEXT-HOOK 6/7 -->
    <section><h3>백업</h3><p class="sheet-p small">표시와 폴더 정리는 날마다, 처음 바뀌기 전 상태가 서버에 60일 동안 남습니다. 표시를 잘못 지웠다면 그 논문의 ⋯ 메뉴에서 <b>예전 표시 되살리기</b>를 고르세요.</p><div class="bk-btns"><button class="btn export-marks">모든 표시를 파일로 받기</button><button class="btn ghost import-marks">백업 파일에서 되살리기</button></div><input type="file" class="import-in" accept=".html,.htm,text/html" hidden></section>
    <section class="dg"><h3>점검 결과 <small>바깥 자료에 닿는지 · 최근 14일</small></h3><div class="dg-body"><p class="kv-note">불러오는 중…</p></div><p class="kv-note">위 표는 연구실 서버의 직접 연결 기록입니다. 이 PC의 ScienceON 연결은 아래 버튼으로 별도 확인합니다. 아래에서 공공데이터포털을 포함한 실제 검색을 확인할 수 있습니다.</p><button class="btn ghost law-check" type="button">법령 목록 점검</button><p class="kv-note law-result" role="status"></p><button class="btn ghost kci-check" type="button">KCI 제목 검색 점검</button><p class="kv-note kci-result" role="status"></p><button class="btn ghost so-check" type="button">ScienceON 검색 점검</button><p class="kv-note so-result" role="status"></p></section>
    <section class="errs"><h3>오류 기록 <small>이 기기에만 · 최근 ${ERR_MAX}건</small></h3>${errHtml()}</section>
    <section><h3>로그인된 기기</h3><ul class="devs"><li class="none">불러오는 중…</li></ul></section>
    <section class="foot"><button class="btn danger ghost signout">이 기기에서 로그아웃</button><p class="ver">${esc(APP_NAME)} ${esc(VERSION)}</p></section>`);
  $('.share-key', box).onclick = () => shareKeySheet();
  $('.ln-start', box).onclick = () => { closeSheet(); shared.labStartOn = true; labnext('startAgain'); };   // LABNEXT-HOOK 7/7 (시작하기 다시 보기)
  $('.lk', box).onchange = (e) => {
    if (e.target.name !== 'lockafter') return;
    const v = e.target.value, was = lockAfter();
    const keep = () => { S.prefs.lockAfter = v; store.put('kv', 'prefs', S.prefs); };
    if (v === 'off' && was !== 'off') {
      const back = box.querySelector(`[name="lockafter"][value="${was}"]`); if (back) back.checked = true;
      lockOffSheet((ok) => { if (ok) { keep(); toast('이 기기에서 잠금을 껐습니다'); } });
      return;
    }
    keep();
    if (was === 'off') api.lockOn().catch(() => {});
  };
  const ig = $('.install-go', box); if (ig) ig.onclick = () => installApp();
  diagSection($('.dg-body', box));
  for (const kind of ['law','kci']) {
    const b = $('.' + kind + '-check', box);
    b.onclick = () => checkResearchSource(kind, b, $('.' + kind + '-result', box));
  }
  const checkSo = $('.so-check', box);
  checkSo.onclick = () => checkScienceOn(checkSo, $('.so-result', box));
  $('.export-marks', box).onclick = () => { closeSheet(); exportAllMarks(); };
  $('.import-marks', box).onclick = () => $('.import-in', box).click();
  $('.import-in', box).onchange = (e) => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) { closeSheet(); importMarks(f); } };
  $('.an', box).onchange = (e) => { S.prefs.autoName = e.target.checked; store.put('kv', 'prefs', S.prefs); };
  // (each name kept as it is typed, a moment after the last letter; an empty box goes back to the plain name)
  let mkT = 0;
  $('.mk-names', box).addEventListener('input', (e) => {
    if (!e.target.dataset.mk || e.isComposing) return;
    clearTimeout(mkT);
    mkT = setTimeout(() => {
      const v = {}; for (const i of box.querySelectorAll('[data-mk]')) { const t = i.value.trim(); if (t && t !== MARK_DEF[i.dataset.mk]) v[i.dataset.mk] = t.slice(0, 12); }
      if (JSON.stringify(v) !== JSON.stringify(uiGet('markNames', {}) || {})) uiSet('markNames', v);
    }, 500);
  });
  $('.mk-names', box).addEventListener('compositionend', (e) => { if (e.target.dataset.mk) e.target.dispatchEvent(new Event('input', { bubbles: true })); });
  $('.keep', box).onchange = (e) => { if (e.target.name !== 'keep') return; S.prefs.keep = e.target.value; store.put('kv', 'prefs', S.prefs); prefetch(); };
  $('.clear-local', box).onclick = async () => {
    if (!(await confirmBox('받아 둔 파일 비우기', '이 기기에 받아 둔 사본만 지웁니다. 책장 서버의 파일과 표시는 그대로입니다.', '비우기'))) return;
    await store.clear('files'); S.cached = new Set(); render(); closeSheet(); toast('비웠습니다');
  };
  const ec = $('.err-copy', box); if (ec) ec.onclick = () => copyText(errText());
  $('.signout', box).onclick = signOutHere;
  try {
    const devs = await api.devices();
    $('.devs', box).innerHTML = devs.map((d) => `<li><span><b>${esc(d.name)}</b>${d.current ? ' <em>이 기기</em>' : ''}<small>${d.kind === 'inbox' ? (d.seen ? '마지막으로 넣은 때 ' + ago(d.seen) : '아직 쓰지 않음') : '마지막 사용 ' + ago(d.seen)}</small></span>${d.current ? '' : `<button class="btn small ghost" data-drop="${d.id}">로그아웃시키기</button>`}</li>`).join('');
    $('.devs', box).onclick = async (e) => {
      const b = e.target.closest('[data-drop]'); if (!b) return;
      if (!(await confirmBox('기기 로그아웃', '그 기기는 다시 비밀번호를 넣어야 책장을 열 수 있습니다.', '로그아웃시키기', true))) return;
      try { await api.dropDevice(b.dataset.drop); }
      catch (e) { toast(offline(e) ? unreached('로그아웃시킬 수 있습니다') : '그 기기를 로그아웃시키지 못했습니다. 다시 해 주세요.', 4200); return; }
      b.closest('li').remove(); toast('로그아웃시켰습니다');
    };
  } catch (e) { $('.devs', box).innerHTML = `<li class="none">${offline(e) ? unreached('볼 수 있습니다', '열어 보세요') : '지금은 기기 목록을 불러오지 못했습니다'}</li>`; }
}

export { downNote, isApp, INSTALL_ICO, installApp, settings };
