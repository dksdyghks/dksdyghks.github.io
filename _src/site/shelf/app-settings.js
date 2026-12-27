// 책장 (app.js's part): 설정 — 점검 결과, 앱으로 설치, 기기, 오류 기록
import * as api from './api.js';
import * as store from './store.js';
import { $, esc, el, VERSION, ERR_MAX, errList, clearErrs, unreached, offline, S, APP_NAME, homeUrl, signOutHere, LOCK_OPTS, lockAfter, SIZE_OPTS, textSize, sizeText, lockOffSheet, liveFiles } from './app.js';
import { uiGet, uiSet, MARKS, ownName } from './app-prefs.js';
import { render } from './app-draw.js';
import { copyText } from './app-tables.js';
import { CAP } from './app-shelf.js';
import { exportAllMarks, importMarks } from './app-marks.js';
import { prefetch, keepMode } from './app-places.js';
import { resetSection } from './app-reset.js';
import { toast, sheet, closeSheet, confirmBox, shareKeySheet, size, ago } from './app-ui.js';
/* ================= settings ================= */
/* ---------- 점검 결과: the server's daily check of the outside sources (/api/diag/last) ---------- */
// Each day the server (its hourly cron, and a check from Korea when a device there signs in) asks every outside source once;
// a source counts as working that day when any check found it working, and as failing when it did not work two days in a
// row. 설정 keeps the last 14 days in a fold; a screen whose source failed two days in a row says so in one quiet line under its box.
const SRC_NAMES = { data: '헌재 판례정보', ccourt: '헌법재판소 소식', court: '대법원 판례속보', acrc: '행정심판 재결례', law: '국가법령정보센터 직접 연결', moleg: '법제처 해석례·규칙',
  assembly: '국회 의안정보', nars: '국회입법조사처', kci: 'KCI 논문 수집', kciinfo: 'KCI 논문 정보', nanet: '국회도서관', nl: '국립중앙도서관' };
const SCREEN_SRCS = { cases: ['data', 'ccourt', 'court', 'acrc', 'law', 'moleg'], law: ['law', 'moleg', 'assembly', 'nars'], papers: ['kci', 'kciinfo', 'nanet', 'nars'] };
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
    try { r = await api.ask('/diag/last', 20000); } catch (e) { throw fail(navigator.onLine === false ? 'offline' : 'server'); }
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
// service backs up 법제처's, KCI's record of one paper adds to the KCI index (설정 '점검 결과' still lists them all)
const SRC_BESIDE = { law: 'moleg', kciinfo: 'kci' };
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
// 설정's quiet dot: an outside source that failed two days running (a fresh record only), or an error this device wrote down
const anyDown = (d) => !!(d && d.days && d.days.length && d.failing && d.failing.length && d.days[d.days.length - 1].day >= kstDay(Date.now() - 864e5)
  && d.failing.some((k) => SRC_NAMES[k] && downRun(d.days, k) >= 2));
async function paintSettingsDot() {
  let d = diagMem ? diagMem.d : null;
  try { d = await diagLast(); } catch (e) { /* what was kept, if anything */ }
  const b = $('.settings-btn'), dot = b && $('.set-dot', b); if (!dot) return;
  const on = anyDown(d) || errList().length > 0;
  dot.hidden = !on;
  if (on) { b.setAttribute('aria-label', '설정 — 확인할 항목 있음'); b.title = '설정 — 확인할 항목 있음'; }
  else { b.removeAttribute('aria-label'); b.title = '설정'; }
}
addEventListener('error', () => paintSettingsDot());
addEventListener('unhandledrejection', () => paintSettingsDot());
// the screen's note: '국회입법조사처에 이틀째 닿지 않습니다 …' (사흘째, 5일째; several sources down for different spans: 며칠째)
function downText(d, screen) {
  const names = downFor(d, screen); if (!names.length) return '';
  const runs = new Set(downKeys(d, screen).map((k) => downRun(d.days, k)));
  const n = runs.size === 1 ? [...runs][0] : 0;
  const span = n === 2 ? '이틀째' : n === 3 ? '사흘째' : n === 4 ? '나흘째' : n > 4 ? (n >= 14 ? `${n}일 넘게` : `${n}일째`) : '며칠째';
  return `${names.join(' · ')}에 ${span} 닿지 않습니다 · 그 결과는 빠질 수 있습니다`;
}
function downNote(cIn, screen) {
  const side = cIn.querySelector(':scope > .law-side') || cIn.querySelector(':scope > .law-cols:not(.is-stale) > .law-side'); if (!side) return;
  const paint = (d) => {
    if (!side.isConnected) return;
    const t = downText(d, screen);
    let p = side.querySelector(':scope > .dn-note');
    if (!t) { if (p) p.remove(); return; }
    if (!p) { p = el('p', 'dn-note'); side.appendChild(p); }
    p.textContent = t;
  };
  if (diagMem) paint(diagMem.d);
  diagLast().then(paint, () => {});
}
const whyText = (w) => (!w ? '' : /^HTTP[_ ]\d+$/.test(w) ? '서버 오류' : w === 'refused' ? '요청을 받지 않음' : /timeout|abort/i.test(w) ? '응답 없음' : '연결 안 됨');
function diagHtml(d, keptAt) {
  if (!d) return '<p class="kv-note">점검 기록 없음</p>';
  const now = Date.now(), cols = [];
  for (let i = 13; i >= 0; i--) cols.push(kstDay(now - i * 864e5));
  const byDay = new Map((d.days || []).map((x) => [x.day, x]));
  const seen = new Set();
  for (const x of d.days || []) for (const k of Object.keys(x.ok || {})) seen.add(k);
  const srcs = Object.keys(SRC_NAMES).filter((k) => seen.has(k));   // (a source no longer checked is not listed for its old days)
  const name = (k) => SRC_NAMES[k];
  const t = new Date((d.at || 0) + 9 * 3600e3);
  const when = d.at ? `${t.getUTCMonth() + 1}. ${t.getUTCDate()}. ${String(t.getUTCHours()).padStart(2, '0')}:${String(t.getUTCMinutes()).padStart(2, '0')}` : '';
  const where = d.from === 'cron' ? '자동 점검' : d.country === 'KR' ? '한국에서' : '';
  const failing = (d.failing || []).filter((k) => SRC_NAMES[k]);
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
    now0.push(`<li${failing.includes(k) ? ' class="dg-bad"' : ''}><b>${esc(name(k))}</b> ${from === last.day ? dayDot(from) : `${dayDot(from)}부터`} 안 됨${last.why && last.why[k] ? ` · ${esc(whyText(last.why[k]))}` : ''}</li>`);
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
  if (!srcs.length) return lastLine + '<p class="kv-note">날짜별 점검 기록 없음</p>';
  return lastLine
    + (now0.length || stale ? '' : '<p class="dg-sum">모두 정상입니다</p>')
    + (stale ? `<p class="kv-note">${dayDot(lastDay)} 뒤로는 점검한 기록이 없습니다</p>` : '')
    + (now0.length ? `<ul class="dg-why">${now0.join('')}</ul>` : '')
    + (keptAt ? `<p class="kv-note">지금은 새 결과를 받지 못해 ${esc(keptAt)}에 받은 결과를 보여 드립니다</p>` : '')
    + `<details class="set-fold"><summary>최근 14일</summary><div class="dg-wrap"><div class="dg-sc"><table class="dg-t"><caption class="vh">최근 14일 점검 결과</caption><thead><tr><th scope="col" class="dg-c0">${+cols[0].slice(5, 7) === +cols[13].slice(5, 7) ? +cols[0].slice(5, 7) : +cols[0].slice(5, 7) + '–' + +cols[13].slice(5, 7)}월</th>${head}</tr></thead><tbody>${rows}</tbody></table></div></div>
      <p class="dg-key" aria-hidden="true"><i class="dg-ok"></i>됨 <i class="dg-x">✕</i>안 됨 <i class="dg-n"></i>점검 없음</p>`
    + (d.acrc && d.acrc.want ? `<p class="kv-note">행정심판 재결례 ${d.acrc.want}개월 가운데 ${Math.min(d.acrc.months || 0, d.acrc.want)}개월을 모았습니다</p>` : '')
    + '</details>';
}
// (the 14 days scroll sideways on a phone: the fade at its right edge goes once the last day is in view)
function dgFade(body) {
  const wrap = $('.dg-wrap', body), sc = $('.dg-sc', body); if (!sc) return;
  const paint = () => wrap.classList.toggle('at-end', sc.scrollLeft + sc.clientWidth >= sc.scrollWidth - 2);
  sc.addEventListener('scroll', paint, { passive: true });
  const d = wrap.closest('details'); if (d) d.addEventListener('toggle', paint);
  paint();
}
async function diagSection(body) {
  try { const d = await diagLast(true); if (body.isConnected) { body.innerHTML = diagHtml(d); dgFade(body); } }
  catch (e) {
    if (!body.isConnected) return;
    if (diagMem) { const t = new Date(diagMem.got + 9 * 3600e3); body.innerHTML = diagHtml(diagMem.d, `${t.getUTCMonth() + 1}. ${t.getUTCDate()}. ${String(t.getUTCHours()).padStart(2, '0')}:${String(t.getUTCMinutes()).padStart(2, '0')}`); dgFade(body); }
    else body.innerHTML = `<p class="kv-note">${e && e.code === 'offline' ? unreached('볼 수 있습니다', '열어 보세요') : e && e.code === 'server' ? '서버에 닿지 않습니다 · 잠시 뒤 다시 열어 보세요' : '지금은 점검 결과를 불러오지 못했습니다'}</p>`;
  }
  paintSettingsDot();   // (the rail's dot follows what was just read)
}

/* ---------- 앱으로 설치: where the browser offers it (Chrome, Edge, Android), its own install box; elsewhere (Safari on an
   iPad, iPhone or Mac, Firefox) the few taps that do it, for that very device ---------- */
let installEvt = null;
const isApp = () => { try { return matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: window-controls-overlay)').matches || navigator.standalone === true; } catch (e) { return false; } };
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; });
addEventListener('appinstalled', () => { installEvt = null; if (document.querySelector('.app')) toast('설치했습니다'); });
// an iPad or iPhone, by what its browser has (an iPad calls itself a Macintosh): Apple's own gesture events, and touch, which a Mac has not
const isIOS = () => typeof GestureEvent === 'function' && navigator.maxTouchPoints > 1;
async function installApp() {
  if (isApp()) { toast('이미 앱으로 열려 있습니다'); return; }
  if (installEvt) {
    const e = installEvt;
    try { await e.prompt(); const r = await e.userChoice; if (r && r.outcome === 'accepted') { installEvt = null; return; } } catch (err) { /* the box could not open: the steps below */ }
    if (!installEvt) return;
  }
  const ua = navigator.userAgent;
  const ios = isIOS();
  const pad = ios && !/iPhone|iPod/.test(ua);
  const android = /Android/.test(ua);
  const safari = /Safari/.test(ua) && !/Chrome|Chromium|CriOS|FxiOS|EdgiOS|Edg\/|OPR|SamsungBrowser/.test(ua);
  const firefox = /Firefox|FxiOS/.test(ua);
  const SHARE = '<svg class="inl" viewBox="0 0 24 24" aria-label="공유"><path d="M12 15V4M8 7.5L12 4l4 3.5"/><path d="M8 11H6.5A1.5 1.5 0 0 0 5 12.5v6A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5v-6a1.5 1.5 0 0 0-1.5-1.5H16"/></svg>';
  let steps;
  if (ios) steps = [`Safari에서 ${pad ? '주소창 오른쪽' : '아래쪽 주소창 옆'}의 <b>공유</b> ${SHARE} 버튼을 누릅니다. <small>(안 보이면 주소창의 <b>⋯</b>를 먼저 누릅니다)</small>`,
    '목록을 올려 <b>홈 화면에 추가</b>를 누릅니다.', '<b>웹 앱으로 열기</b>가 켜져 있는지 보고 <b>추가</b>를 누릅니다.', `홈 화면의 ${esc(APP_NAME)} 아이콘으로 엽니다.`];
  else if (android) steps = ['오른쪽 위 <b>⋮</b> 메뉴를 누릅니다.', '<b>앱 설치</b> 또는 <b>홈 화면에 추가</b>를 누릅니다.', `홈 화면의 ${esc(APP_NAME)} 아이콘으로 엽니다.`];
  else if (safari) steps = ['위쪽 메뉴 막대의 <b>파일</b> 메뉴(또는 공유 버튼)에서 <b>Dock에 추가…</b>를 누릅니다.', '<b>추가</b>를 누릅니다.'];
  else if (firefox) steps = ['Firefox는 컴퓨터에서 앱 설치를 지원하지 않습니다.', '<b>Chrome</b>이나 <b>Edge</b>, Mac이라면 <b>Safari</b>로 이 주소를 열고 다시 <b>앱으로 설치</b>를 누르세요.'];
  else steps = ['주소창 오른쪽 끝의 <b>설치</b> 아이콘을 누릅니다. <small>(없으면 <b>⋮</b> 메뉴 → <b>전송, 저장, 공유</b> → <b>페이지를 앱으로 설치</b>)</small>', '<b>설치</b>를 누릅니다.'];
  const box = sheet(`<h2>앱으로 설치</h2>
    <ol class="steps">${steps.map((t) => `<li>${t}</li>`).join('')}</ol>
    ${ios && !safari ? '<p class="sheet-p small">지금 브라우저에 <b>홈 화면에 추가</b>가 없으면 Safari로 이 주소를 열어 주세요.</p>' : ''}
    <div class="row-btns"><button class="btn ghost inst-copy">주소 복사</button><button class="btn primary inst-ok">확인</button></div>`);
  $('.inst-ok', box).onclick = () => closeSheet();
  $('.inst-copy', box).onclick = async () => { try { await navigator.clipboard.writeText(homeUrl()); toast('주소를 복사했습니다'); } catch (e) { toast(homeUrl(), 6000); } };
}

// 기기 추가 링크: signs one more device in past the limit that strangers' wrong PINs may have used up; the PIN is asked all the same
async function linkSheet(why = '') {
  let d;
  try { d = await api.newLink(); } catch (e) { toast(offline(e) ? unreached('만들 수 있습니다') : '만들지 못했습니다'); return; }
  const box = sheet(`<h2>기기 추가 링크</h2>${why && `<p class="sheet-p">${why}</p>`}<div class="key-row"><code>${esc(d.link)}</code></div>
    <p class="sheet-p small">24시간 안에 한&nbsp;번만 쓸 수 있습니다. 비밀번호는 그대로&nbsp;묻습니다.</p><div class="row-btns"><button class="btn primary copy-link">링크 복사</button></div>`);
  $('.copy-link', box).onclick = () => copyText(d.link);
}

// 설정 › 오류 기록 (only when there is one): the newest first; 복사 gives them all as plain text (to paste in a note or a message)
const errWhen = (t) => { const d = new Date(t + 9 * 3600e3); return `${d.getUTCFullYear()}. ${d.getUTCMonth() + 1}. ${d.getUTCDate()}. ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`; };
const errLine = (x) => [errWhen(x.t), x.k + (x.n > 1 ? ` ×${x.n}` : ''), x.at, x.v].filter(Boolean).join(' · ');
function errHtml() {
  const l = errList().reverse();
  if (!l.length) return '';
  return `<section class="errs"><h3>오류 기록 <small>최근 ${ERR_MAX}건</small></h3><ol class="err-list">${l.map((x) => `<li><small>${esc(errLine(x))}</small><span>${esc(x.m)}</span></li>`).join('')}</ol><button class="btn ghost err-copy" type="button">복사</button><button class="btn ghost err-clear" type="button">비우기</button></section>`;
}
const errText = () => errList().reverse().map((x) => errLine(x) + '\n' + x.m).join('\n\n');
// 백업: when all marks were last saved to a file, kept on this device only
const BK_AT = 'shelf.backupAt';
const bkLine = () => {
  let t = 0; try { t = Number(localStorage.getItem(BK_AT)) || 0; } catch (e) { /* blocked storage */ }
  if (!t) return '아직 백업 기록 없음';
  const d = new Date(t + 9 * 3600e3);
  return `마지막 백업: ${d.getUTCFullYear()}. ${d.getUTCMonth() + 1}. ${d.getUTCDate()}.${Date.now() - t > 30 * 864e5 ? ' · 한 달 넘게 지났습니다' : ''}`;
};
// 화면 모드: this device's own, put on by index.html
const MODES = [['', '기기 설정대로'], ['light', '밝게'], ['dark', '어둡게']];
async function settings() {
  const used = S.index.files.reduce((s, f) => s + (f.size || 0), 0), pct = Math.min(100, Math.round(used / CAP * 100));
  const local = await store.filesSize().catch(() => 0);
  const box = sheet(`<h2>설정</h2><div class="set-cols"><div class="set-col">
    <section><h3>저장 공간</h3><p class="kv"><span>올린 파일</span><b>${size(used)} / ${size(CAP)}</b></p><div class="cap-bar${pct >= 80 ? ' warn' : ''}" role="progressbar" aria-label="저장 공간" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><i style="width:${pct}%"></i></div><p class="kv-note">휴지통 포함</p></section>
    <section><h3>이 기기에 받아 두기</h3>
      <div class="opts keep" role="radiogroup" aria-label="이 기기에 받아 두기">${[['all', '모든 논문'], ['recent', '최근 30일'], ['opened', '열어 본 것만']].map(([k, t]) => `<label><input type="radio" name="keep" value="${k}" ${keepMode() === k ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div>
      <p class="kv kept"><span>받아 둔 파일</span><b>${liveFiles().filter((f) => S.cached.has(f.id)).length} / ${liveFiles().length}개${local ? ' · ' + size(local) : ''}</b>${S.cached.size ? '<button class="btn small ghost clear-local">비우기</button>' : ''}</p></section>
    <section class="tz"><h3>글 크기 <small>이 기기</small></h3>
      <div class="opts" role="radiogroup" aria-label="글 크기">${SIZE_OPTS.map(([k, t]) => `<label class="tz-${k}"><input type="radio" name="textsize" value="${k}" ${textSize() === k ? 'checked' : ''}><span aria-hidden="true">가</span><b>${t}</b></label>`).join('')}</div></section>
    <section class="tz md"><h3>화면 모드 <small>이 기기</small></h3>
      <div class="opts" role="radiogroup" aria-label="화면 모드">${MODES.map(([k, t]) => `<label class="md-${k || 'auto'}"><input type="radio" name="mode" value="${k}" ${(window.__shelfMode?.on || '') === k ? 'checked' : ''}><span aria-hidden="true">${k ? '가' : ''}</span><b>${t}</b></label>`).join('')}</div></section>
    <section class="lk"><h3>비밀번호 잠금 <small>이 기기</small></h3>
      <div class="opts" role="radiogroup" aria-label="돌아올 때 비밀번호 묻기">${LOCK_OPTS.map(([k, t]) => `<label><input type="radio" name="lockafter" value="${k}" ${lockAfter() === k ? 'checked' : ''}><span>${k === '0' || k === 'off' ? t : t + ' 뒤'}</span></label>`).join('')}</div></section>
    <section><h3>올리기</h3><label class="opt"><input type="checkbox" class="an" ${S.prefs.autoName === false ? '' : 'checked'}><span>이름을 ‘저자_제목’으로 정리</span></label></section>
    <section class="mk-names"><details class="set-fold"><summary><h3>표지 이름</h3><span class="mk-saved" role="status"></span></summary>
      ${MARKS.map(([g, glyph]) => `<label class="field mk-name"><span>${glyph}</span><input type="text" data-mk="${g}" value="${esc(ownName(g))}" placeholder="${glyph}" maxlength="12" enterkeyhint="done"></label>`).join('')}</details></section>
    ${isApp() ? '' : '<section><h3>앱 <small>이 기기</small></h3><button class="btn ghost install-go">앱으로 설치</button></section>'}
    </div><div class="set-col">${isIOS() ? '<section><h3>공유로 넣기 <small>아이패드·아이폰</small></h3><button class="btn share-key">공유 키 만들기</button></section>' : ''}
    <section><h3>백업</h3><div class="bk-btns"><button class="btn export-marks">모든 표시를 파일로 받기</button><button class="btn ghost import-marks">백업 파일에서 되살리기</button></div><input type="file" class="import-in" accept=".html,.htm,text/html" hidden><p class="kv-note bk-when">${bkLine()}</p></section>
    <section class="dg"><h3>점검 결과</h3><div class="dg-body"><p class="kv-note">불러오는 중…</p></div></section>
    ${errHtml()}
    <section><h3>로그인된 기기</h3><ul class="devs"><li class="none">불러오는 중…</li></ul><button class="btn ghost add-dev">기기 추가 링크</button></section>
    </div></div><section class="foot"><button class="btn danger ghost signout">이 기기에서 로그아웃</button><p class="ver">${esc(APP_NAME)} ${esc(VERSION)}</p></section>`);
  box.classList.add('set-sheet');
  const sk = $('.share-key', box); if (sk) sk.onclick = () => shareKeySheet();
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
    if (was === 'off') api.lockOn().then(
      () => { if (lockAfter() === v) toast('이 기기에서 잠금을 켰습니다'); },
      (e2) => {   // (the server did not take it: this device must not stay locked as it says)
        if (lockAfter() !== v) return;
        S.prefs.lockAfter = was; store.put('kv', 'prefs', S.prefs);
        const back = box.querySelector(`[name="lockafter"][value="${was}"]`); if (back) back.checked = true;
        toast(offline(e2) ? unreached('잠금을 켤 수 있습니다') : '잠금 설정을 서버에 저장하지 못했습니다 · 다시 해 주세요', 4200);
      },
    );
  };
  $('.tz', box).onchange = (e) => { if (e.target.name !== 'textsize') return; S.prefs.textSize = e.target.value; store.put('kv', 'prefs', S.prefs); sizeText(); };
  $('.md', box).onchange = (e) => {
    const k = e.target.value;
    try { if (k) localStorage.setItem('shelf.mode', k); else localStorage.removeItem('shelf.mode'); } catch (err) { /* this time only */ }
    window.__shelfMode(k);
  };
  const ig = $('.install-go', box); if (ig) ig.onclick = () => installApp();
  diagSection($('.dg-body', box));
  $('.export-marks', box).onclick = () => { try { localStorage.setItem(BK_AT, String(Date.now())); } catch (e) { /* this time only */ } closeSheet(); exportAllMarks(); };
  $('.import-marks', box).onclick = () => $('.import-in', box).click();
  $('.import-in', box).onchange = (e) => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) { closeSheet(); importMarks(f); } };
  $('.an', box).onchange = (e) => { S.prefs.autoName = e.target.checked; store.put('kv', 'prefs', S.prefs); };
  // (each name kept as it is typed, a moment after the last letter; an empty box: the mark's own sign)
  let mkT = 0, mkOff = 0, mkClr = 0;
  const mkSaved = $('.mk-saved', box);
  const saySaved = () => {
    if (!mkSaved) return;
    mkSaved.textContent = '저장됨'; mkSaved.classList.add('on');
    clearTimeout(mkOff); clearTimeout(mkClr);
    mkOff = setTimeout(() => mkSaved.classList.remove('on'), 1500);
    mkClr = setTimeout(() => { mkSaved.textContent = ''; }, 1900);
  };
  $('.mk-names', box).addEventListener('input', (e) => {
    if (!e.target.dataset.mk || e.isComposing) return;
    clearTimeout(mkT);
    mkT = setTimeout(() => {
      const v = {}; for (const i of box.querySelectorAll('[data-mk]')) { const t = i.value.trim(); if (t && t !== i.placeholder) v[i.dataset.mk] = t.slice(0, 12); }
      if (JSON.stringify(v) !== JSON.stringify(uiGet('markNames', {}) || {})) { uiSet('markNames', v); saySaved(); }
    }, 500);
  });
  $('.mk-names', box).addEventListener('compositionend', (e) => { if (e.target.dataset.mk) e.target.dispatchEvent(new Event('input', { bubbles: true })); });
  $('.keep', box).onchange = (e) => { if (e.target.name !== 'keep') return; S.prefs.keep = e.target.value; store.put('kv', 'prefs', S.prefs); prefetch(); };
  const cl = $('.clear-local', box); if (cl) cl.onclick = async () => {
    if (!(await confirmBox('받아 둔 파일 비우기', '이 기기의 사본만 지웁니다. 올린 파일과 표시는 그대로입니다.', '비우기', true))) return;
    await store.clear('files'); S.cached = new Set(); render(); closeSheet(); toast('비웠습니다');
  };
  const ec = $('.err-copy', box); if (ec) ec.onclick = () => copyText(errText());
  const elc = $('.err-clear', box); if (elc) elc.onclick = async () => {
    if (!(await confirmBox('오류 기록 비우기', '이 기기에 남은 오류 기록을 지웁니다. 올린 파일과 표시는 그대로입니다.', '비우기', true))) return;
    clearErrs(); const sec = elc.closest('.errs'); if (sec) sec.remove(); paintSettingsDot(); toast('오류 기록을 비웠습니다');
  };
  resetSection(box);
  $('.add-dev', box).onclick = () => linkSheet();
  $('.signout', box).onclick = signOutHere;
  try {
    const devs = await api.devices();
    $('.devs', box).innerHTML = devs.map((d) => `<li><span><b>${esc(d.name)}${d.current ? ' <em>이 기기</em>' : ''}</b><small>${d.kind === 'inbox' ? (d.seen ? '마지막으로 넣은 때 ' + ago(d.seen) : '아직 쓰지 않음') : '마지막 사용 ' + ago(d.seen)}</small></span>${d.current ? '' : `<button class="btn small ghost" data-drop="${d.id}">${d.kind === 'inbox' ? '끊기' : '로그아웃시키기'}</button>`}</li>`).join('');
    $('.devs', box).onclick = async (e) => {
      const b = e.target.closest('[data-drop]'); if (!b) return;
      const d = devs.find((x) => String(x.id) === b.dataset.drop), key = d.kind === 'inbox';
      if (!(await (key ? confirmBox('공유 키 끊기', `‘${d.name}’ 키로는 더 이상 책장에 넣을 수 없습니다. 다시 쓰려면 새 키를 만들어야 합니다.`, '끊기', true)
        : confirmBox('기기 로그아웃', `‘${d.name}’ 기기는 다시 비밀번호를 넣어야 책장을 열 수 있습니다.`, '로그아웃시키기', true)))) return;
      try { await api.dropDevice(b.dataset.drop); }
      catch (e) { toast(offline(e) ? unreached('로그아웃시킬 수 있습니다') : key ? '공유 키를 끊지 못했습니다. 다시 해 주세요.' : '그 기기를 로그아웃시키지 못했습니다. 다시 해 주세요.', 4200); return; }
      b.closest('li').remove(); toast(key ? '공유 키를 끊었습니다' : '로그아웃시켰습니다');
    };
  } catch (e) { $('.devs', box).innerHTML = `<li class="none">${offline(e) ? unreached('볼 수 있습니다', '열어 보세요') : '지금은 기기 목록을 불러오지 못했습니다'}</li>`; }
}

export { downNote, isIOS, linkSheet, settings, paintSettingsDot };
