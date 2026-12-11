// 로그 (0128.kr/log/): anyone reads; the owner writes. 글쓰기, 수정 and 삭제 each ask the Log's own password, every time
// (12.11, the owner); the session it opens is kept only while this tab is open, and lapses on the server by itself. A post's date is the one the owner puts on it; no time
// is shown anywhere. Pictures are made smaller here before they go up.
const API = ((() => { try { return localStorage.getItem('shelf:api'); } catch (e) { return null; } })() ||
  (window.SHELF_CONFIG && window.SHELF_CONFIG.api) || 'https://bookshelf.yhahn0128.workers.dev').replace(/\/+$/, '') + '/api';
const app = document.getElementById('app');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const imgUrl = (key) => API + '/log/img/' + encodeURIComponent(key);
const ICON = {
  back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  lock: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
  pen: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M14 6l4 4"/></svg>',
  plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  photo: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M21 16l-5-5-8 8"/></svg>',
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
      if (m) { flush(); out.push(`<figure><img src="${imgUrl(m[2])}" alt="${esc(m[1])}" loading="lazy" decoding="async">${m[1] ? `<figcaption>${esc(m[1])}</figcaption>` : ''}</figure>`); continue; }
      if (!line.trim()) continue;
      para.push(esc(line).replace(/\bhttps?:\/\/[^\s<]+[^\s<.,;:!?)\]'"]/g, (u) => `<a href="${u}" target="_blank" rel="noopener noreferrer nofollow">${u}</a>`));
    }
    flush();
  }
  return out.join('');
}
const firstImg = (body) => { const m = /!\[[^\]]*\]\(img:([0-9a-f]{24}\.(?:jpg|webp|png|gif))\)/.exec(body || ''); return m ? m[1] : ''; };

// ---------- pages ----------
const head = () => `<div class="head"><p class="kicker">LOG</p><h1 class="title" id="title">로그</h1><span class="rule" aria-hidden="true"></span></div>`;
function go(url, replace) { history[replace ? 'replaceState' : 'pushState'](null, '', url); route(); }
function params() { const q = new URLSearchParams(location.search); return { p: q.get('p') || '', c: q.get('c') || '' }; }

function listPage() {
  cat = params().c;
  const cats = [...new Set(posts.map((x) => x.cat).filter(Boolean))];
  if (cat && !cats.includes(cat)) cat = '';
  const shown = posts.filter((x) => !cat || x.cat === cat);
  document.title = '로그 · 안요환';
  app.innerHTML = head() +
    (cats.length ? `<div class="cats" role="group" aria-label="카테고리">${['', ...cats].map((c) => `<button class="cat" type="button" data-c="${esc(c)}" aria-pressed="${c === cat}">${c ? esc(c) : '전체'}</button>`).join('')}</div>` : '') +
    (shown.length ? `<ol class="grid">${shown.map((x, i) => `
      <li class="card" style="--i:${Math.min(i, 12)}"><a href="?p=${x.id}" data-id="${x.id}">
        <span class="pic">${x.cover ? `<img src="${imgUrl(x.cover)}" alt="" loading="${i < 6 ? 'eager' : 'lazy'}" decoding="async">` : cover(x)}${x.private ? `<span class="lockmark" title="비공개">${ICON.lock}</span>` : ''}</span>
        <span class="cap"><span class="ct">${esc(x.title)}</span><span class="cd">${showDate(x.date)}${x.cat ? ` · ${esc(x.cat)}` : ''}</span></span>
      </a></li>`).join('')}</ol>`
      : `<p class="empty">${loaded ? '아직 글이 없어요.' : '불러오는 중…'}</p>`) +
    `<div class="tail"><button class="linkbtn" type="button" id="trash">휴지통</button>${owner ? '<button class="linkbtn" type="button" id="out">나가기</button>' : ''}</div>` +
    `<button class="btn primary fab" type="button" id="new">${ICON.pen}글쓰기</button>`;
  app.querySelectorAll('.cat').forEach((b) => b.addEventListener('click', () => go(b.dataset.c ? '?c=' + encodeURIComponent(b.dataset.c) : location.pathname, true)));
  app.querySelectorAll('.card > a').forEach((a) => a.addEventListener('click', (ev) => { if (ev.metaKey || ev.ctrlKey || ev.shiftKey) return; ev.preventDefault(); go('?p=' + a.dataset.id); }));
  app.querySelectorAll('.pic img').forEach((im) => { const on = () => im.classList.add('on'); if (im.complete) on(); else im.addEventListener('load', on); });
  document.getElementById('new').addEventListener('click', async () => { if (await askPass('글쓰기')) editor(null); });
  document.getElementById('trash').addEventListener('click', async () => { if (await askPass('휴지통')) trashSheet(); });
  const out = document.getElementById('out');
  if (out) out.addEventListener('click', async () => { try { await call('/log/session', { method: 'DELETE' }); } catch (e) { /* ignore */ } setToken(null); await loadList().catch(() => {}); route(); toast('나갔어요'); });
}

// a post with no picture gets a cover of its own: a winter night, its colours and stars drawn from the post (the same every
// time), a gold hairline, its title set in the serif
const SKIES = [['#0A1426', '#1B3460'], ['#0E1B2E', '#2E4A6B'], ['#101826', '#3A3557'], ['#0B1A1F', '#1F4A4E'], ['#14121F', '#4A3A5C'], ['#0D1622', '#3D5470']];
function seed(str) { let h = 2166136261; for (const ch of str) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); } return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; }; }
function cover(x) {
  const r = seed(x.id + x.title), sky = SKIES[Math.floor(r() * SKIES.length)];
  let stars = '';
  for (let i = 0; i < 38; i++) { const z = r(); stars += `<circle cx="${(r() * 100).toFixed(1)}" cy="${(r() * 96).toFixed(1)}" r="${(0.18 + z * z * 0.55).toFixed(2)}" opacity="${(0.35 + z * 0.6).toFixed(2)}"/>`; }
  const hill = 106 + r() * 5;
  return `<span class="ph" style="--a:${sky[0]};--b:${sky[1]}"><svg viewBox="0 0 100 150" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><g fill="#E9EFF8">${stars}</g>
    <path d="M0 ${hill + 14}C22 ${hill + 6} 40 ${hill + 4} 58 ${hill + 9}S88 ${hill + 16} 100 ${hill + 10}V150H0z" fill="#E9EFF6" opacity=".10"/><path d="M0 ${hill + 22}C30 ${hill + 14} 62 ${hill + 15} 100 ${hill + 20}V150H0z" fill="#E9EFF6" opacity=".16"/></svg>
    <span class="ph-t"><span class="ph-k">${esc(x.cat || 'LOG')}</span><span class="ph-h">${esc(x.title)}</span><span class="ph-line"></span><span class="ph-by">안요환</span></span></span>`;
}

async function postPage(id) {
  app.innerHTML = `<article class="article"><p class="loading">불러오는 중…</p></article>`;
  let post;
  try { post = (await call('/log/p/' + encodeURIComponent(id))).post; }
  catch (e) { app.innerHTML = `<article class="article"><a class="a-back" href="./">${ICON.back}로그</a><p class="empty">글을 찾을 수 없어요.</p></article>`; wireBack(); return; }
  document.title = post.title + ' · 로그';
  app.innerHTML = `<article class="article">
    <a class="a-back" href="./">${ICON.back}로그</a>
    <div class="a-meta"><span>${showDate(post.date)}</span>${post.cat ? `<span class="tag">${esc(post.cat)}</span>` : ''}${post.private ? `<span class="tag lock">${ICON.lock}비공개</span>` : ''}</div>
    <h1 class="a-title">${esc(post.title)}</h1><span class="a-rule" aria-hidden="true"></span>
    <div class="a-body">${render(post.body)}</div>
    <div class="owner-row"><button class="btn" type="button" id="edit">${ICON.pen}수정</button><button class="btn danger" type="button" id="del">삭제</button></div>
  </article>`;
  wireBack();
  document.getElementById('edit').addEventListener('click', async () => { if (await askPass('수정')) editor(post); });
  document.getElementById('del').addEventListener('click', async () => {
    if (!(await askPass('삭제'))) return;
    if (!confirm('이 글을 삭제할까요? 휴지통에 3일 동안 남아 있어요.')) return;
    try { await call('/log/p/' + post.id, { method: 'DELETE' }); posts = posts.filter((x) => x.id !== post.id); toast('삭제했어요 · 휴지통에 3일 보관'); go('./', true); }
    catch (e) { fail(e); }
  });
  window.scrollTo(0, 0);
}
function wireBack() { const b = app.querySelector('.a-back'); if (b) b.addEventListener('click', (ev) => { ev.preventDefault(); if (history.length > 1 && document.referrer.startsWith(location.origin)) history.back(); else go('./'); }); }

async function route() {
  const { p } = params();
  if (p) return postPage(p);
  listPage();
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
async function trashSheet() {
  const s = sheet(`<div class="sh-head"><h2>휴지통</h2><button class="btn" type="button" data-x>닫기</button></div><div class="sh-body"><p class="note">삭제한 글은 3일 동안 여기 남아 있다가 사라져요.</p><ul class="trash" id="tl"><li class="note">불러오는 중…</li></ul></div>`);
  s.el.querySelector('[data-x]').addEventListener('click', () => s.close());
  const ul = s.el.querySelector('#tl');
  const left = (until) => { const h = Math.max(0, Math.ceil((until - Date.now()) / 3600e3)); return h > 24 ? Math.ceil(h / 24) + '일 남음' : h + '시간 남음'; };
  async function load() {
    let d; try { d = await call('/log/trash'); } catch (e) { ul.innerHTML = '<li class="note">불러오지 못했어요</li>'; return; }
    ul.innerHTML = d.posts.length ? d.posts.map((x) => `<li><span class="tt"><b>${esc(x.title)}</b><span class="note">${showDate(x.date)} · ${left(x.until)}</span></span>
      <button class="btn" type="button" data-r="${x.id}">복원</button><button class="btn danger" type="button" data-d="${x.id}">영구 삭제</button></li>`).join('') : '<li class="note">비어 있어요</li>';
    ul.querySelectorAll('[data-r]').forEach((b) => b.addEventListener('click', async () => {
      try { await call('/log/trash/' + b.dataset.r + '/restore', { method: 'POST' }); await loadList(); route(); toast('복원했어요'); load(); } catch (e) { fail(e); }
    }));
    ul.querySelectorAll('[data-d]').forEach((b) => b.addEventListener('click', async () => {
      if (!confirm('영구 삭제할까요? 되돌릴 수 없어요.')) return;
      try { await call('/log/trash/' + b.dataset.d, { method: 'DELETE' }); toast('영구 삭제했어요'); load(); } catch (e) { fail(e); }
    }));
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
      <label class="field"><span class="vh">본문</span><textarea class="in" id="f-body" placeholder="쓰고 싶은 이야기를…">${esc(post ? post.body : '')}</textarea></label>
      <div class="preview a-body" id="f-view" hidden></div>
    </div>
    <div class="sh-foot"><label class="switch"><input type="checkbox" id="f-priv" ${post && post.private ? 'checked' : ''}>비공개</label><span class="sp"></span>
      <span class="err" id="f-err"></span><button class="btn primary" type="button" id="f-save">${isNew ? '올리기' : '저장'}</button></div>`);
  const $ = (id) => s.el.querySelector('#' + id);
  const body = $('f-body'), note = $('f-note'), view = $('f-view');
  const dirty = () => { s.el.dataset.dirty = '1'; };
  s.el.querySelectorAll('input, textarea').forEach((i) => i.addEventListener('input', dirty));
  const closeAsk = () => { if (!s.el.dataset.dirty || confirm('쓰던 내용을 버릴까요?')) s.close(); };
  s.el.querySelector('[data-x]').addEventListener('click', closeAsk);
  $('f-photo').addEventListener('click', () => $('f-file').click());
  $('f-file').addEventListener('change', async (ev) => {
    const files = [...ev.target.files]; ev.target.value = '';
    for (let i = 0; i < files.length; i++) {
      note.textContent = `사진 올리는 중… ${i + 1}/${files.length}`;
      try {
        const blob = await shrink(files[i]);
        const d = await call('/log/img', { method: 'PUT', body: blob, headers: { 'content-type': blob.type || files[i].type } });
        const at = body.selectionStart ?? body.value.length, before = body.value.slice(0, at), after = body.value.slice(at);
        const ins = (before && !before.endsWith('\n') ? '\n' : '') + `![](img:${d.key})\n`;
        body.value = before + ins + after; body.selectionStart = body.selectionEnd = at + ins.length; dirty();
      } catch (e) { note.textContent = ''; return fail(e); }
    }
    note.textContent = files.length ? '사진을 넣었어요. 설명은 ![여기](…)에 쓸 수 있어요' : '';
  });
  $('f-prev').addEventListener('click', () => {
    const on = view.hidden; view.hidden = !on; body.parentElement.hidden = on; $('f-prev').textContent = on ? '쓰기' : '미리보기';
    if (on) view.innerHTML = render(body.value) || '<p class="note">본문이 비어 있어요</p>';
  });
  $('f-save').addEventListener('click', async () => {
    const date = $('f-date').value, title = $('f-title').value.trim();
    if (!title) { $('f-err').textContent = '제목을 써 주세요'; return $('f-title').focus(); }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { $('f-err').textContent = '날짜를 골라 주세요'; return $('f-date').focus(); }
    const id = post ? post.id : Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('');
    const data = { date, title, cat: $('f-cat').value.trim(), body: body.value, private: $('f-priv').checked, cover: firstImg(body.value) };
    $('f-save').disabled = true; $('f-err').textContent = '';
    try {
      await call('/log/p/' + id, { method: 'PUT', body: data });
      s.close(); await loadList(); toast(isNew ? '올렸어요' : '저장했어요'); go('?p=' + id, !isNew);
    } catch (e) { $('f-save').disabled = false; fail(e, $('f-err')); }
  });
  setTimeout(() => (isNew ? $('f-title') : body).focus({ preventScroll: true }), 350);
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

window.addEventListener('popstate', route);
(async () => {
  // (what was seen last time comes up at once, while the list is asked for again)
  try { const c = JSON.parse(localStorage.getItem('log:list') || 'null'); if (Array.isArray(c) && !params().p) { posts = c; loaded = true; route(); } } catch (e) { /* ignore */ }
  loadToken();
  try { await loadList(true); } catch (e) { loaded = true; app.innerHTML = head() + '<p class="empty">로그를 불러오지 못했어요. 잠시 뒤 다시 와 주세요.</p>'; return; }
  route();
})();
