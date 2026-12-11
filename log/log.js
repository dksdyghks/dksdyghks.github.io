// 로그 (0128.kr/log/): anyone reads; the owner writes. 글쓰기, 수정 and 삭제 each ask the Log's own password, every time
// (12.11, the owner); the session it opens is kept only while this tab is open, and lapses on the server by itself. A post's date is the one the owner puts on it; no time
// is shown anywhere. Pictures are made smaller here before they go up.
const API = ((() => { try { return localStorage.getItem('shelf:api'); } catch (e) { return null; } })() ||
  (window.SHELF_CONFIG && window.SHELF_CONFIG.api) || 'https://bookshelf.yhahn0128.workers.dev').replace(/\/+$/, '') + '/api';
const app = document.getElementById('app');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const imgUrl = (key) => API + '/log/img/' + encodeURIComponent(key);
const ICON = {
  back: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  lock: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
  pen: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M14 6l4 4"/></svg>',
  x: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  undo: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>',
  bin: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M9.2 7.2l.9-3.6 4.6 1.1-.6 2.5"/><path d="M5.6 7.5l1.5 11.8q.2 1.2 1.4 1.2h7q1.2 0 1.4-1.2l1.5-11.8"/><path class="r" d="M4 7.5h16"/></svg>',
  gone: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3.5h8l4 4v13H6z"/><path d="M14 3.5v4h4"/><path d="M9.5 12.5l5 5M14.5 12.5l-5 5"/></svg>',
  chev: '<svg class="i chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>',
  photo: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M21 16l-5-5-8 8"/></svg>',
};

// ---------- the date: the owner's, as "2026. 5. 31." ----------
function showDate(d) { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || ''); return m ? `${+m[1]}. ${+m[2]}. ${+m[3]}.` : ''; }
function today() { const t = new Date(), z = (n) => String(n).padStart(2, '0'); return `${t.getFullYear()}-${z(t.getMonth() + 1)}-${z(t.getDate())}`; }

// ---------- the owner's key ----------
let token = null;
function loadToken() {
  try { localStorage.removeItem('log:token'); } catch (e) { /* (the key of before, kept for good: no longer) */ }
  try { token = sessionStorage.getItem('log:token'); } catch (e) { token = null; }
}
function setToken(t) { token = t; try { if (t) sessionStorage.setItem('log:token', t); else sessionStorage.removeItem('log:token'); } catch (e) { /* ignore */ } }
async function call(path, opt = {}) {
  const h = { ...(opt.headers || {}) };
  if (token) h.authorization = 'Bearer ' + token;
  let body = opt.body;
  if (body && !(body instanceof Blob) && typeof body !== 'string') { body = JSON.stringify(body); h['content-type'] = 'application/json'; }
  const r = await fetch(API + path, { method: opt.method || 'GET', headers: h, body, cache: 'no-store' });
  let data = null; try { data = await r.json(); } catch (e) { /* a picture, or nothing */ }
  if (!r.ok) throw Object.assign(new Error((data && data.error) || 'http ' + r.status), { status: r.status, data });
  return data;
}

// ---------- state ----------
let posts = [], owner = false, cat = '', loaded = false;
async function loadList(first) {
  // (the first time, the list the page asked for at once, where it was asked with the key this page now holds)
  const early = first && window.__LOG && window.__LOG.auth === !!token ? await window.__LOG.list : null;
  const d = early || await call('/log');
  if (!token && !d.owner) { try { localStorage.setItem('log:list', JSON.stringify(d.posts || [])); } catch (e) { /* ignore */ } }
  posts = d.posts || []; owner = !!d.owner; loaded = true;
  if (token && !owner) setToken(null);   // (a session lapsed or ended)
}

// ---------- the body: paragraphs, line breaks, links, pictures (a line "![설명](img:key)") ----------
function render(body) {
  const out = [];
  for (const block of String(body || '').split(/\n{2,}/)) {
    const lines = block.split('\n');
    let para = [];
    const flush = () => { if (para.length) out.push('<p>' + para.join('<br>') + '</p>'); para = []; };
    for (const line of lines) {
      const m = /^\s*!\[([^\]]*)\]\(img:([0-9a-f]{24}\.(?:jpg|webp|png|gif))\)\s*$/.exec(line);
      if (m) { flush(); out.push(`<figure><img src="${imgUrl(m[2])}" alt="${esc(m[1])}" loading="${out.length ? 'lazy' : 'eager'}" decoding="async">${m[1] ? `<figcaption>${esc(m[1])}</figcaption>` : ''}</figure>`); continue; }
      if (!line.trim()) continue;
      para.push(esc(line).replace(/\bhttps?:\/\/[^\s<]+[^\s<.,;:!?)\]'"]/g, (u) => `<a href="${u}" target="_blank" rel="noopener noreferrer nofollow">${u}</a>`));
    }
    flush();
  }
  return out.join('');
}
// a title breaks only between its phrases (after a comma or a dash); a one-word or short two-word tail ('끝', '첫째 날') stays with
// the phrase before it, so it is never left alone on the last line
function phrases(t) {
  const ps = String(t).split(/(?<=[,，—–])\s+/);
  while (ps.length > 1) { const z = ps[ps.length - 1]; const w = z.trim().split(/\s+/).length; if (w > 1 && (w > 2 || z.replace(/\s/g, '').length > 6)) break; ps.splice(-2, 2, ps[ps.length - 2] + ' ' + z); }
  return ps.length > 1 ? ps.map((x) => `<span class="ph">${esc(x)}</span>`).join(' ') : esc(t);
}
// the phrase breaks are kept only while every phrase fits on one line and they cost no extra line; otherwise the whole title
// is balanced as one ('flat'). Measured after layout, again when the width changes or the fonts arrive
function fitTitles(root) {
  (root || document).querySelectorAll('.ct, .a-title').forEach((el) => {
    const ph = el.querySelectorAll('.ph'); if (!ph.length) return;
    el.classList.remove('flat');
    const lh = parseFloat(getComputedStyle(el).lineHeight) || 30, h = el.getBoundingClientRect().height;
    const wraps = [...ph].some((x) => x.getBoundingClientRect().height > lh * 1.5);
    el.classList.add('flat');
    if (!wraps && h <= el.getBoundingClientRect().height + 1) el.classList.remove('flat');
  });
}
let fitW = innerWidth, fitT = 0;
addEventListener('resize', () => { if (innerWidth === fitW) return; fitW = innerWidth; cancelAnimationFrame(fitT); fitT = requestAnimationFrame(() => fitTitles(app)); });
if (document.fonts) document.fonts.ready.then(() => fitTitles(app));
// pictures come in softly; a standing one is shown 4:5 (the same left and right edges as the rest)
function fadeIn(root, sel) {
  root.querySelectorAll(sel).forEach((im) => {
    const on = () => { im.classList.add('on'); if (im.closest('.a-body figure') && im.naturalHeight > im.naturalWidth * 1.1) im.closest('figure').classList.add('tall'); };
    if (im.complete && im.naturalWidth) on(); else { im.addEventListener('load', on); im.addEventListener('error', () => im.classList.add('on')); }
  });
}
const firstImg = (body) => { const m = /!\[[^\]]*\]\(img:([0-9a-f]{24}\.(?:jpg|webp|png|gif))\)/.exec(body || ''); return m ? m[1] : ''; };

// ---------- pages ----------
const head = () => `<h1 class="mast" id="title">로그</h1>`;
// the bar: on the list, the way home and 글쓰기 (for everyone: the owner signs in with it, each time); on a post, the way back to the list, the post's title (once its own has gone up) and how far one has read
const bar = document.getElementById('bar'), home = document.getElementById('home');
function setBar(post) {
  bar.classList.toggle('post', !!post); bar.classList.remove('scrolled');
  home.href = post ? './' : '/ko/'; home.setAttribute('aria-label', post ? '로그 목록으로' : '안요환 홈으로');
  home.querySelector('span').textContent = post ? '로그' : '안요환';
  document.getElementById('bar-title').textContent = post ? post.title : '';
  onScroll();
}
function onScroll() {
  if (!bar.classList.contains('post')) return;
  const h = document.documentElement.scrollHeight - innerHeight, t = app.querySelector('.a-title');
  document.getElementById('bar-p').style.setProperty('--p', h > 0 ? Math.min(1, scrollY / h) : 0);
  bar.classList.toggle('scrolled', !!t && t.getBoundingClientRect().bottom < bar.offsetHeight);
}
addEventListener('scroll', onScroll, { passive: true });
document.getElementById('new').addEventListener('click', async () => { if (await askPass('글쓰기')) editor(null); });
home.addEventListener('click', (ev) => { if (!bar.classList.contains('post') || ev.metaKey || ev.ctrlKey || ev.shiftKey) return; ev.preventDefault(); back(); });
// moving about (12.11, the owner: coming back from a post was awkward): the list's place is kept with its entry in the
// history, so going back (the back link, the browser's, a swipe) returns to the same spot, the list not built in again
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
function go(url, replace) {
  if (!replace) history.replaceState({ ...(history.state || {}), y: window.scrollY }, '');
  history[replace ? 'replaceState' : 'pushState']({ log: 1, inner: !replace || !!(history.state && history.state.inner) }, '', url);
  route(); if (!replace) window.scrollTo(0, 0);
}
function params() { const q = new URLSearchParams(location.search); return { p: q.get('p') || '', c: q.get('c') || '' }; }

function listPage() {
  cat = params().c;
  const cats = [...new Set(posts.map((x) => x.cat).filter(Boolean))];
  if (cat && !cats.includes(cat)) cat = '';
  const shown = posts.filter((x) => !cat || x.cat === cat);
  document.title = '로그 · 안요환';
  setBar(null);
  const n = (c) => posts.filter((x) => !c || x.cat === c).length;
  app.innerHTML = `<div class="wrap">` + head() +
    (cats.length ? `<div class="tabs-bar"><div class="tabs" role="group" aria-label="카테고리">${['', ...cats].map((c) => `<button class="tab" type="button" data-c="${esc(c)}" aria-pressed="${c === cat}">${c ? esc(c) : '전체'}<span class="n">${n(c)}</span></button>`).join('')}</div></div>` : '') +
    (shown.length ? `<ol class="feed lead-feed">${card(shown[0], 0)}</ol>` +
      (shown.length > 1 ? `<div class="sec-h"><h2>지난 글</h2><span class="sec-n">${shown.length - 1}</span></div><ol class="feed rest">${shown.slice(1).map((x, i) => card(x, i + 1)).join('')}</ol>` : '')
      : `<p class="empty">${loaded ? '아직 글이 없어요.' : '불러오는 중…'}</p>`) +
    `<div class="tail"><button class="binlink" type="button" id="trash">${ICON.bin}휴지통</button></div></div>`;
  app.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => go(b.dataset.c ? '?c=' + encodeURIComponent(b.dataset.c) : location.pathname, true)));
  app.querySelectorAll('.card > a').forEach((a) => a.addEventListener('click', (ev) => { if (ev.metaKey || ev.ctrlKey || ev.shiftKey) return; ev.preventDefault(); go('?p=' + a.dataset.id); }));
  fitTitles(app); fadeIn(app, '.pic img');
  document.getElementById('trash').addEventListener('click', async () => { if (await askPass('휴지통')) trashSheet(); });
}
// a card: the newest first and bigger (its first words under it); the rest a picture and the title, or, with no picture,
// a grey tile with the category and date, the title and the first words
function card(x, i) {
  const meta = `<span class="meta">${x.cat ? `<span class="c">${esc(x.cat)}</span><span class="sep" aria-hidden="true"></span>` : ''}<span class="d">${showDate(x.date)}</span>${x.private ? `<span class="lk" title="비공개" aria-label="비공개">${ICON.lock}</span>` : ''}</span>`;
  const ex = x.excerpt ? `<span class="ex">${esc(x.excerpt)}</span>` : '';
  return `<li class="card${i === 0 ? ' lead' : ''}${x.cover ? '' : ' text'}" style="--i:${Math.min(i, 12)}"><a href="?p=${esc(x.id)}" data-id="${esc(x.id)}">` +
    (x.cover ? `<span class="pic"><img src="${imgUrl(x.cover)}" alt="" loading="${i < 4 ? 'eager' : 'lazy'}" decoding="async"></span>` : '') +
    `<span class="cap">${meta}<span class="ct">${phrases(x.title)}</span>${i === 0 || !x.cover ? ex : ''}</span></a></li>`;
}

async function postPage(id) {
  let post = seen.get(id);
  if (!post) { setBar({ title: '' }); app.innerHTML = `<article class="article"><p class="loading">불러오는 중…</p></article>`; }
  try { if (!post) { post = (await call('/log/p/' + encodeURIComponent(id))).post; seen.set(id, post); } }
  catch (e) { app.innerHTML = `<article class="article"><p class="empty">글을 찾을 수 없어요.</p><div class="owner-row"><a class="back2" href="./">${ICON.back}로그</a></div></article>`; wireBack(); return; }
  document.title = post.title + ' · 로그';
  setBar(post);
  app.innerHTML = `<article class="article">
    <header class="a-head">
      ${post.cat || post.private ? `<div class="a-meta">${post.cat ? `<span class="tag cat-t">${esc(post.cat)}</span>` : ''}${post.private ? `<span class="tag lock">${ICON.lock}비공개</span>` : ''}</div>` : ''}
      <h1 class="a-title">${phrases(post.title)}</h1>
      <div class="a-by"><b>안요환</b><span class="bar" aria-hidden="true"></span><span>${showDate(post.date)}</span></div>
    </header>
    <div class="a-body">${render(post.body)}</div>
    <div class="a-end" aria-hidden="true"><i></i><i></i><i></i></div>
    <div class="owner-row"><a class="back2" href="./">${ICON.back}로그</a>
      <span class="acts"><button class="btn" type="button" id="edit">${ICON.pen}수정</button><button class="btn danger" type="button" id="del">삭제</button></span></div>
  </article>`;
  fitTitles(app); wireBack(); fadeIn(app, '.a-body img'); onScroll();
  document.getElementById('edit').addEventListener('click', async () => { if (await askPass('수정')) editor(post); });
  document.getElementById('del').addEventListener('click', async () => {
    if (!(await askPass('삭제'))) return;
    const how = await askDelete(post);
    if (!how) return;
    try {
      await call('/log/p/' + post.id + (how === 'purge' ? '?purge=1' : ''), { method: 'DELETE' });
      posts = posts.filter((x) => x.id !== post.id); seen.delete(post.id);
      toast(how === 'purge' ? '영구 삭제했어요' : '휴지통에 넣었어요 · 3일 뒤 사라져요'); go('./', true);
    } catch (e) { fail(e); }
  });
  window.scrollTo(0, 0);
}
function back() { if (history.state && history.state.inner) history.back(); else go('./', true); }
function wireBack() { const b = app.querySelector('.back2'); if (b) b.addEventListener('click', (ev) => { if (ev.metaKey || ev.ctrlKey || ev.shiftKey) return; ev.preventDefault(); back(); }); }

let returning = false;
const seen = new Map();   // (posts read here, kept: going back and forth shows them at once)
async function route() {
  const back = returning; returning = false;
  const { p } = params();
  if (p) { await postPage(p); if (back) window.scrollTo(0, (history.state && history.state.y) || 0); return; }
  listPage();
  if (back) { app.classList.add('again'); window.scrollTo(0, (history.state && history.state.y) || 0); }
  else app.classList.remove('again');
}

// ---------- the owner's sheets ----------
function sheet(html, cls = '') {
  const scrim = document.createElement('div'); scrim.className = 'scrim';
  const sh = document.createElement('div'); sh.className = 'sheet ' + cls; sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-modal', 'true'); sh.innerHTML = html;
  document.body.append(scrim, sh);
  const prev = document.body.style.overflow; document.body.style.overflow = 'hidden';
  requestAnimationFrame(() => { scrim.classList.add('on'); sh.classList.add('on'); });
  const api = { el: sh, close: null, onclose: null };
  const close = () => { if (api.onclose) api.onclose(); scrim.classList.remove('on'); sh.classList.remove('on'); document.body.style.overflow = prev; setTimeout(() => { scrim.remove(); sh.remove(); }, 450); document.removeEventListener('keydown', key); };
  const key = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', key);
  scrim.addEventListener('click', () => sh.dataset.dirty ? null : close());
  api.close = close;
  return api;
}

// deleting (12.11, the owner): to the trash, kept three days, or gone for good, as the owner chooses
function askDelete(post) {
  return new Promise((resolve) => {
    let how = null;
    const s = sheet(`<div class="pick">${basket(0, true)}<h2>이 글을 어떻게 할까요?</h2><p class="pick-t">${esc(post.title)}</p>
      <button class="choice rec" type="button" data-how="trash"><span class="tile">${ICON.bin}</span><span class="txt"><b>휴지통에 넣기</b><span>3일 안에는 언제든 되살릴 수 있어요</span></span>${ICON.chev}</button>
      <button class="choice danger" type="button" data-how="purge"><span class="tile">${ICON.gone}</span><span class="txt"><b>영구 삭제</b><span>바로 지워져요. 되돌릴 수 없어요</span></span>${ICON.chev}</button>
      <button class="linkbtn keep" type="button" data-x>그대로 둘게요</button></div>`, 'bin');
    s.onclose = () => resolve(how);
    s.el.querySelector('[data-x]').addEventListener('click', () => s.close());
    s.el.querySelectorAll('[data-how]').forEach((b) => b.addEventListener('click', () => { how = b.dataset.how; s.close(); }));
  });
}

// the password, asked for each 글쓰기, 수정, 삭제 and the trash (12.11, the owner): each time a fresh session
function askPass(what) {
  return new Promise((resolve) => {
    const s = sheet(`<form class="pin" autocomplete="off"><h2>${esc(what)}</h2><p class="note">로그 비밀번호를 넣어 주세요</p>
      <input class="in" type="password" id="pw" autocomplete="current-password" maxlength="200" aria-label="비밀번호" required>
      <p class="err" id="perr" aria-live="assertive"></p>
      <div class="pin-btns"><button class="btn" type="button" data-x>닫기</button><button class="btn primary" type="submit">확인</button></div></form>`);
    const f = s.el.querySelector('form'), pw = s.el.querySelector('#pw'), perr = s.el.querySelector('#perr');
    let done = false;
    const end = (v) => { if (done) return; done = true; s.close(); resolve(v); };
    s.el.querySelector('[data-x]').addEventListener('click', () => end(false));
    s.onclose = () => { if (!done) { done = true; resolve(false); } };
    f.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const b = f.querySelector('[type=submit]'); b.disabled = true; perr.textContent = '';
      try {
        const d = await call('/log/session', { method: 'POST', body: { password: pw.value } });
        setToken(d.token); owner = true; end(true);
      } catch (e) {
        const d = e.data || {};
        pw.value = ''; pw.focus(); f.classList.remove('shake'); void f.offsetWidth; f.classList.add('shake');
        perr.textContent = e.status === 429 ? `잠시 잠겼어요${d.until ? ' (' + new Date(d.until).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' }) + '까지)' : ''}` :
          e.status === 401 ? `비밀번호가 달라요${d.left != null ? ' · ' + d.left + '번 남음' : ''}` : '확인하지 못했어요. 잠시 뒤 다시 해 주세요';
      }
      b.disabled = false;
    });
    setTimeout(() => pw.focus(), 300);
  });
}

// 휴지통: posts deleted in the last three days, each to bring back or to clear away now
// 휴지통 (12.11, the owner: "a little cute"): a small line-drawn basket that holds as many folded papers as there are posts
// in it (clean, with a twinkle, when empty); each post a card with how long it has left (a ring that empties, day by day)
function basket(n, drop) {
  const paper = (cls, rot, cx, cy, x, y) => `<g${cls ? ` class="${cls}"` : ''}><g transform="rotate(${rot} ${cx} ${cy})"><path class="paper" d="M${x} ${y}h16l6 6v24h-22z"/><path class="crease" d="M${x + 16} ${y}v6h6"/><path class="ln" d="M${x + 4} ${y + 12}h12M${x + 4} ${y + 17}h14M${x + 4} ${y + 22}h9"/></g></g>`;
  const star = (cls, x, y, r) => `<path class="spark ${cls}" d="M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z"/>`;
  return `<svg class="basket" data-n="${Math.min(n, 3)}" viewBox="0 0 104 86" aria-hidden="true">
    <ellipse class="floor" cx="52" cy="80" rx="30" ry="3"/>
    ${drop ? `<g class="drop">${paper('', -10, 52, 14, 41, 2)}</g>` : ''}
    ${paper('p1', -14, 41, 30, 30, 12)}${paper('p2', 11, 61, 26, 50, 8)}
    <g class="p3"><circle class="paper" cx="71" cy="27" r="8.5"/><path class="crease" d="M65.5 24.5l4 3.2 3-4.5M68 31.5l3.5-2 4.5 1.5"/></g>
    <path class="body" d="M24 34H80L73 75.5Q72.6 78 70.2 78H33.8Q31.4 78 31 75.5Z"/><path class="band" d="M26.2 45H77.8"/>
    <path class="slat" d="M38.5 49L40 73M52 49V73M65.5 49L64 73"/><path class="rim" d="M20 34H84"/>
    ${star('s1', 79, 14, 6)}${star('s2', 28, 22, 3.6)}</svg>`;
}
function leftPill(until) {
  const H = 3600e3, ms = Math.max(0, until - Date.now()), h = Math.ceil(ms / H), f = Math.max(0.06, Math.min(1, ms / (72 * H))).toFixed(3);
  const [cls, label] = h > 48 ? ['', 'D-2'] : h > 24 ? ['d1', 'D-1'] : ['d0', '오늘 사라져요'];
  return `<span class="dd ${cls}" title="${h > 24 ? Math.ceil(h / 24) + '일' : h + '시간'} 남음"><svg viewBox="0 0 14 14" aria-hidden="true"><circle class="tr" cx="7" cy="7" r="5"/><circle class="ar" cx="7" cy="7" r="5" style="--f:${f}"/></svg>${label}</span>`;
}
const goneOn = (t) => { const d = new Date(t), n = new Date(); return d.toDateString() === n.toDateString() ? '오늘 지웠어요' : `${d.getMonth() + 1}월 ${d.getDate()}일에 지웠어요`; };
async function trashSheet() {
  const s = sheet(`<span class="grab" aria-hidden="true"></span><div class="bin-hero"><button class="xbtn" type="button" data-x aria-label="닫기">${ICON.x}</button>
    <span class="bin-art">${basket(0)}</span><h2>휴지통</h2><div class="bin-say"><p>불러오는 중…</p></div></div><div class="bin-body"></div>`, 'bin');
  s.el.querySelector('[data-x]').addEventListener('click', () => s.close());
  const art = s.el.querySelector('.bin-art'), say = s.el.querySelector('.bin-say'), body = s.el.querySelector('.bin-body');
  let shown = -1;
  async function load() {
    let d; try { d = await call('/log/trash'); } catch (e) { say.innerHTML = '<p>불러오지 못했어요. 잠시 뒤 다시 열어 주세요.</p>'; return; }
    const list = d.posts.slice().sort((a, b) => a.until - b.until), n = list.length;
    if (n !== shown) { art.innerHTML = basket(n); if (shown >= 0) art.firstChild.classList.add('wob'); shown = n; }
    say.innerHTML = n ? `<p><b>${n}편</b>이 담겨 있어요.<br>3일이 지나면 조용히 비워져요.</p>` : '<p class="clean">깨끗하게 비어 있어요</p><p>지운 글은 3일 동안 여기서 기다려요.</p>';
    body.innerHTML = n ? `<ul class="bin-list">${list.map((x) => `<li class="bin-it" data-id="${x.id}"><div class="bin-top"><div class="bin-tt"><b>${esc(x.title)}</b><span>${goneOn(x.gone)}</span></div>${leftPill(x.until)}</div>
      <div class="bin-acts"><button class="btn quiet" type="button" data-d>영구 삭제</button><button class="btn soft" type="button" data-r>${ICON.undo}되살리기</button></div></li>`).join('')}</ul>` : '';
    body.querySelectorAll('.bin-it').forEach((li) => {
      const id = li.dataset.id, busy = (on) => li.querySelectorAll('button').forEach((b) => { b.disabled = on; });
      li.querySelector('[data-r]').addEventListener('click', async () => {
        busy(true);
        try { await call('/log/trash/' + id + '/restore', { method: 'POST' }); li.classList.add('up'); await loadList(); route(); toast('되살렸어요'); setTimeout(load, 380); }
        catch (e) { busy(false); fail(e); }
      });
      li.querySelector('[data-d]').addEventListener('click', async () => {
        if (!confirm('영구 삭제할까요? 되돌릴 수 없어요.')) return;
        busy(true);
        try { await call('/log/trash/' + id, { method: 'DELETE' }); li.classList.add('gone'); toast('영구 삭제했어요'); setTimeout(load, 380); }
        catch (e) { busy(false); fail(e); }
      });
    });
  }
  load();
}

// a picture made smaller here (the longer side 1800px), sent as WebP where the browser makes it, else JPEG; a GIF as it is
async function shrink(file) {
  if (file.type === 'image/gif') return file;
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => null);
  if (!bmp) return file;
  const k = Math.min(1, 1800 / Math.max(bmp.width, bmp.height)), w = Math.round(bmp.width * k), h = Math.round(bmp.height * k);
  const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(bmp, 0, 0, w, h); bmp.close && bmp.close();
  let b = await new Promise((r) => c.toBlob(r, 'image/webp', 0.84));
  if (!b || b.type !== 'image/webp') b = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.86));
  return b;
}

function editor(post) {
  const isNew = !post, cats = [...new Set(posts.map((x) => x.cat).filter(Boolean))];
  const s = sheet(`<div class="sh-head"><h2>${isNew ? '글쓰기' : '글 수정'}</h2><button class="btn" type="button" data-x>닫기</button></div>
    <div class="sh-body">
      <div class="row2"><label class="field"><span>날짜</span><input class="in" type="date" id="f-date" required value="${esc(post ? post.date : today())}"></label>
      <label class="field"><span>카테고리</span><input class="in" id="f-cat" list="f-cats" maxlength="30" placeholder="예: 일상" value="${esc(post ? post.cat : cat)}"><datalist id="f-cats">${cats.map((c) => `<option value="${esc(c)}">`).join('')}</datalist></label></div>
      <label class="field"><span>제목</span><input class="in big" id="f-title" maxlength="200" value="${esc(post ? post.title : '')}"></label>
      <div class="tools"><button class="btn" type="button" id="f-photo">${ICON.photo}사진 넣기</button><input type="file" id="f-file" accept="image/*" multiple hidden>
        <button class="btn" type="button" id="f-prev">미리보기</button><span class="note" id="f-note"></span></div>
      <div class="field"><span class="vh" id="f-body-l">본문</span><div class="in ed" id="f-body" contenteditable="true" role="textbox" aria-multiline="true" aria-labelledby="f-body-l" data-ph="쓰고 싶은 이야기를… 사진은 끌어다 놓거나 붙여 넣어도 돼요"></div></div>
      <div class="preview a-body" id="f-view" hidden></div>
    </div>
    <div class="sh-foot"><label class="switch"><input type="checkbox" id="f-priv" ${post && post.private ? 'checked' : ''}>비공개</label><span class="sp"></span>
      <span class="err" id="f-err"></span><button class="btn primary" type="button" id="f-save">${isNew ? '올리기' : '저장'}</button></div>`);
  const $ = (id) => s.el.querySelector('#' + id);
  const ed = $('f-body'), note = $('f-note'), view = $('f-view');
  const dirty = () => { s.el.dataset.dirty = '1'; };
  // the body as it is written: lines of words, and pictures shown as pictures (12.11, the owner: not their addresses); it is
  // kept as before, a line "![설명](img:key)" for each picture
  const fig = (key, cap) => {
    const f = document.createElement('figure'); f.className = 'ed-fig'; f.contentEditable = 'false'; if (key) f.dataset.key = key;
    f.innerHTML = `<img alt="" ${key ? `src="${imgUrl(key)}"` : ''}><input class="ed-cap" maxlength="200" placeholder="사진 설명 (선택)" aria-label="사진 설명"><button class="ed-x" type="button" aria-label="사진 빼기">×</button>`;
    f.querySelector('.ed-cap').value = cap || '';
    f.querySelector('.ed-cap').addEventListener('input', dirty);
    f.querySelector('.ed-x').addEventListener('click', () => { const n = f.nextSibling; f.remove(); dirty(); if (n && n.nodeType === 1 && !n.textContent && ed.lastChild !== n) n.remove(); });
    return f;
  };
  const line = (t) => { const d = document.createElement('div'); if (t) d.textContent = t; else d.append(document.createElement('br')); return d; };
  function fill(text) {
    ed.replaceChildren();
    String(text || '').split('\n').forEach((l) => {
      const m = /^\s*!\[([^\]]*)\]\(img:([0-9a-f]{24}\.(?:jpg|webp|png|gif))\)\s*$/.exec(l);
      ed.append(m ? fig(m[2], m[1]) : line(l));
    });
    if (!ed.lastChild || ed.lastChild.tagName === 'FIGURE') ed.append(line(''));
  }
  function text() {   // the body back as text
    const out = [];
    const walk = (n, acc) => {   // the text of a line, its <br>s as breaks
      if (n.nodeType === 3) return acc + n.data;
      if (n.tagName === 'BR') return acc + '\n';
      let t = acc; n.childNodes.forEach((c) => { t = walk(c, t); }); return t;
    };
    ed.childNodes.forEach((n) => {
      if (n.nodeType === 1 && n.tagName === 'FIGURE') { if (n.dataset.key) out.push(`![${n.querySelector('.ed-cap').value.replace(/[\[\]\n]/g, ' ').trim()}](img:${n.dataset.key})`); return; }
      const t = walk(n, '').replace(/\u00a0/g, ' ');
      out.push(t.endsWith('\n') ? t.slice(0, -1) : t);
    });
    return out.join('\n').replace(/\n{3,}/g, '\n\n').replace(/^\n+|\s+$/g, '');
  }
  fill(post ? post.body : '');
  const blockAt = (node) => { while (node && node.parentNode !== ed) node = node.parentNode; return node; };
  async function addPhotos(files, at) {
    files = files.filter((f) => /^image\//.test(f.type));
    if (!files.length) return;
    let after = at || (() => { const sel = getSelection(); return sel.rangeCount && ed.contains(sel.anchorNode) ? blockAt(sel.anchorNode) : ed.lastChild; })();
    for (let i = 0; i < files.length; i++) {
      note.textContent = `사진 올리는 중… ${i + 1}/${files.length}`;
      const f = fig('', ''); f.classList.add('up');
      f.querySelector('img').src = URL.createObjectURL(files[i]);
      if (after && after.parentNode === ed) after.after(f); else ed.append(f);
      if (!f.nextSibling || f.nextSibling.tagName === 'FIGURE') f.after(line(''));
      after = f; dirty();
      try {
        const blob = await shrink(files[i]);
        const d = await call('/log/img', { method: 'PUT', body: blob, headers: { 'content-type': blob.type || files[i].type } });
        f.dataset.key = d.key; f.classList.remove('up');
      } catch (e) { f.remove(); note.textContent = ''; return fail(e); }
    }
    note.textContent = '';
  }
  s.el.querySelectorAll('input').forEach((i) => i.addEventListener('input', dirty));
  ed.addEventListener('input', dirty);
  // (words pasted come in as plain words; pictures pasted or dropped go up and come in where they are put)
  ed.addEventListener('paste', (ev) => {
    const files = [...(ev.clipboardData ? ev.clipboardData.files : [])];
    ev.preventDefault();
    if (files.length) return addPhotos(files);
    const t = ev.clipboardData ? ev.clipboardData.getData('text/plain') : '';
    if (t) document.execCommand('insertText', false, t);
  });
  ed.addEventListener('dragover', (ev) => { if ([...ev.dataTransfer.types].includes('Files')) { ev.preventDefault(); ed.classList.add('drop'); } });
  ed.addEventListener('dragleave', () => ed.classList.remove('drop'));
  ed.addEventListener('drop', (ev) => {
    ed.classList.remove('drop');
    const files = [...ev.dataTransfer.files]; if (!files.length) return;
    ev.preventDefault();
    let at = null;
    const r = document.caretRangeFromPoint ? document.caretRangeFromPoint(ev.clientX, ev.clientY) : null;
    if (r && ed.contains(r.startContainer)) at = blockAt(r.startContainer);
    else for (const n of ed.children) if (n.getBoundingClientRect().top < ev.clientY) at = n;
    addPhotos(files, at);
  });
  const closeAsk = () => { if (!s.el.dataset.dirty || confirm('쓰던 내용을 버릴까요?')) s.close(); };
  s.el.querySelector('[data-x]').addEventListener('click', closeAsk);
  $('f-photo').addEventListener('click', () => $('f-file').click());
  $('f-file').addEventListener('change', async (ev) => { const files = [...ev.target.files]; ev.target.value = ''; addPhotos(files); });
  $('f-prev').addEventListener('click', () => {
    const on = view.hidden; view.hidden = !on; ed.parentElement.hidden = on; $('f-prev').textContent = on ? '쓰기' : '미리보기';
    if (on) view.innerHTML = render(text()) || '<p class="note">본문이 비어 있어요</p>';
  });
  $('f-save').addEventListener('click', async () => {
    const date = $('f-date').value, title = $('f-title').value.trim();
    if (!title) { $('f-err').textContent = '제목을 써 주세요'; return $('f-title').focus(); }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { $('f-err').textContent = '날짜를 골라 주세요'; return $('f-date').focus(); }
    const id = post ? post.id : Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('');
    if (ed.querySelector('.ed-fig.up')) { $('f-err').textContent = '사진이 다 올라간 뒤에 저장해 주세요'; return; }
    const bodyText = text();
    const data = { date, title, cat: $('f-cat').value.trim(), body: bodyText, private: $('f-priv').checked, cover: firstImg(bodyText) };
    $('f-save').disabled = true; $('f-err').textContent = '';
    try {
      await call('/log/p/' + id, { method: 'PUT', body: data });
      seen.delete(id);
      s.close(); await loadList(); toast(isNew ? '올렸어요' : '저장했어요'); go('?p=' + id, !isNew);
    } catch (e) { $('f-save').disabled = false; fail(e, $('f-err')); }
  });
  setTimeout(() => (isNew ? $('f-title') : ed).focus({ preventScroll: true }), 350);
}

async function fail(e, where) {
  const msg = e && e.status === 401 ? '비밀번호 시간이 지났어요. 다시 눌러 주세요' : e && e.status === 413 ? '사진이 너무 커요' : '저장하지 못했어요. 잠시 뒤 다시 해 주세요';
  if (where) where.textContent = msg; else toast(msg);
}
let tt = 0;
function toast(msg) {
  let t = document.querySelector('.toast'); if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.append(t); }
  t.textContent = msg; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 2200);
}

window.addEventListener('popstate', () => { returning = true; route(); });
(async () => {
  // (what was seen last time comes up at once, while the list is asked for again)
  try { const c = JSON.parse(localStorage.getItem('log:list') || 'null'); if (Array.isArray(c) && !params().p) { posts = c; loaded = true; route(); } } catch (e) { /* ignore */ }
  loadToken();
  try { await loadList(true); } catch (e) { loaded = true; app.innerHTML = '<div class="wrap">' + head() + '<p class="empty">로그를 불러오지 못했어요. 잠시 뒤 다시 와 주세요.</p></div>'; return; }
  route();
})();
