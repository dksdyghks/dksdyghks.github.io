// 로그 (0128.kr/log/): anyone reads; the owner writes. 글쓰기, 수정 and 삭제 each ask the Log's own password, every time
// (12.11, the owner); the session it opens is kept only while this tab is open, and lapses on the server by itself. A post's date is the one the owner puts on it; no time
// is shown anywhere. Pictures are made smaller here before they go up.
const API = ((() => { try { return localStorage.getItem('shelf:api'); } catch (e) { return null; } })() ||
  'https://bookshelf.yhahn0128.workers.dev').replace(/\/+$/, '') + '/api';
const app = document.getElementById('app');
// what a screen reader is told when the list changes under it (a category, a month, words found, 더 보기): only that, in a
// small live region of its own — the page itself is not live, so a new page is not read out whole (a post: its title is focused)
const sayEl = document.getElementById('say') || (() => { const p = document.createElement('p'); p.className = 'vh'; p.id = 'say'; p.setAttribute('role', 'status'); p.setAttribute('aria-live', 'polite'); p.setAttribute('aria-atomic', 'true'); document.body.append(p); return p; })();
let sayT = 0;
function say(msg) { clearTimeout(sayT); sayEl.textContent = ''; sayT = setTimeout(() => { sayEl.textContent = msg; }, 120); }
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const imgUrl = (key) => API + '/log/img/' + encodeURIComponent(key);
// 사진의 작은 판 (12.11, speed): a card asks for a picture's small one (1080px, made here when it went up; the server sends the
// whole picture where there is none); the browser takes the whole one where the card is shown larger than that (sizes)
const isGif = (key) => /\.gif$/.test(key);
const smallUrl = (key) => (isGif(key) ? imgUrl(key) : imgUrl(key) + '/t');
const SIZES = { lead: '(min-width: 700px) min(543px, calc(46vw - 28px)), calc(100vw - 48px)',
  rest: '(min-width: 700px) clamp(108px, 9.4vw, 144px), 72px' };
const cardImg = (key, kind, eager, high) => `<img src="${smallUrl(key)}"${isGif(key) ? '' : ` srcset="${smallUrl(key)} 1080w, ${imgUrl(key)} 1800w" sizes="${SIZES[kind]}"`} alt="" loading="${eager ? 'eager' : 'lazy'}"${high ? ' fetchpriority="high"' : ''} decoding="async">`;
// a post's own pictures (12.12, speed) the same way — but only where the small one's own width is known (from one this page
// has shown: a card's, 이어 읽기's, a post read before), so it is taken only where it is as sharp as the whole one would be
// (a standing picture's small one is narrower than 1080px), for the width the picture stands in (its size: 꽉 차게, 크게,
// 나란히 (counted as the whole column), 중간, 작게, as log.css lays them out). The whole one, as before, where that is not known
// or the browser has it already (a big card's, a post read before: never the two of one picture)
const COL = '(min-width: 700px) min(700px, calc(100vw - 64px)), calc(100vw - 48px)';
const BODY_SIZES = { '': '(min-width: 700px) min(700px, calc(100vw - 64px)), 100vw', large: COL, pair: COL,
  medium: '(min-width: 700px) max(280px, min(525px, calc(75vw - 48px))), max(min(280px, calc(100vw - 48px)), calc(75vw - 36px))',
  small: '(min-width: 700px) max(200px, min(350px, calc(50vw - 32px))), max(min(200px, calc(100vw - 48px)), calc(50vw - 24px))' };
const had = new Set(), dims = new Map();   // (the pictures this page has loaded; the small ones' own width and height)
document.addEventListener('load', (e) => {
  const t = e.target, u = t && t.tagName === 'IMG' ? t.currentSrc : ''; if (!u) return;
  had.add(u);
  const m = /\/log\/img\/([0-9a-f]{24}\.(?:jpg|webp|png))\/t$/.exec(u);
  if (m && !dims.has(m[1])) { const p = new Image(); p.src = u; if (p.complete && p.naturalWidth) dims.set(m[1], [p.naturalWidth, p.naturalHeight]); }
}, true);
const bodyImg = (key, sz) => {
  const d = dims.get(key), s = smallUrl(key);
  // (and only where it fills the screen one way at least, so that 사진 크게 보기 shows it, at once, exactly as large as the whole
  // one, until that is in: on a PC the whole one, as before)
  if (!d || isGif(key) || had.has(imgUrl(key)) || !(d[0] >= innerWidth || d[1] >= innerHeight)) return { src: imgUrl(key) };
  if (Math.max(d[0], d[1]) < 1080) return { src: s, whole: 1 };   // (a picture smaller than that: its small one is the very same file)
  // (a standing one is shown 4:5, filled: one a little less tall than that is drawn wider than it stands, and its small one is
  // counted only as wide as what it fills)
  const w = sz !== 'pair' && d[1] > d[0] * 1.1 ? Math.min(d[0], Math.floor(d[1] / 1.25)) : d[0];
  return { src: s, srcset: `${s} ${w}w, ${imgUrl(key)} ${Math.round(d[0] * 1800 / 1080)}w`, sizes: BODY_SIZES[sz] || COL };
};
const imgAttrs = (a) => `src="${a.src}"${a.srcset ? ` srcset="${a.srcset}" sizes="${a.sizes}"` : ''}${a.whole ? ' data-whole' : ''}`;
const wholeOf = (im) => (im.hasAttribute('data-whole') ? im.getAttribute('src') : (im.getAttribute('src') || '').replace(/\/t$/, ''));   // (the whole picture of one in a post)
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
  share: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5V15"/><path d="M8 7.5l4-4 4 4"/><path d="M8.5 10.5H7A1.5 1.5 0 0 0 5.5 12v7A1.5 1.5 0 0 0 7 20.5h10a1.5 1.5 0 0 0 1.5-1.5v-7A1.5 1.5 0 0 0 17 10.5h-1.5"/></svg>',
  grid: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6"/></svg>',
  rows: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6.5h11M9 12h11M9 17.5h11"/><path d="M4.5 6.5h.5M4.5 12h.5M4.5 17.5h.5"/></svg>',
  cal: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5.5" width="16" height="14.5" rx="2.5"/><path d="M4 10.5h16M8.5 3.5v4M15.5 3.5v4"/></svg>',
  down: '<svg class="i dn" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9.5l6 6 6-6"/></svg>',
  prev: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  next: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>',
  head: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 5v14M17.5 5v14M6.5 12h11"/></svg>',
  quote: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5.5v13"/><path d="M9.5 8h9.5M9.5 12h9.5M9.5 16h6"/></svg>',
  rule: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h3.5M10.25 12h3.5M16.5 12H20"/></svg>',
  bold: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M7.5 5h5.25a3.5 3.5 0 0 1 0 7H7.5zM7.5 12h6.25a3.5 3.5 0 0 1 0 7H7.5z" stroke-width="2.2"/></svg>',
  text: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 7h12M6 11.5h12M6 16h7"/></svg>',
  type: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 7.5V5.5h10v2M8.5 5.5V19"/><path d="M13.5 12.5v-1.5h7v1.5M17 11v8"/></svg>',
  size: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 9.5v-5h5M19.5 14.5v5h-5M4.5 4.5l5.5 5.5M19.5 19.5L14 14"/></svg>',
  erase: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 19.5h11"/><path d="M4.6 14.2l8.8-8.8a2 2 0 0 1 2.8 0l2.4 2.4a2 2 0 0 1 0 2.8l-7.5 7.5a2 2 0 0 1-1.4.6H9.2a2 2 0 0 1-1.4-.6l-3.2-3.2a.5.5 0 0 1 0-.7z"/><path d="M9.5 9.3l5.2 5.2"/></svg>',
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
function setToken(t) {
  if (t !== token) {
    // (the key it replaces is ended on the server too, not left valid for its three hours)
    try { if (token) fetch(API + '/log/session', { method: 'DELETE', headers: { authorization: 'Bearer ' + token }, keepalive: true }).catch(() => {}); } catch (e) { /* ignore */ }
    ++listSequence;
    inflight.clear();
    ownerExp = 0;
    if (window.__LOG) window.__LOG.post = null;
  }
  token = t; try { if (t) sessionStorage.setItem('log:token', t); else sessionStorage.removeItem('log:token'); } catch (e) { /* ignore */ }
  if (!t) { owner = false; posts = veil(posts); noteUnread = 0; try { sessionStorage.removeItem('log:list:o'); } catch (e) { /* ignore */ } for (const [k, v] of seen) if (v && v.private) dropPost(k); }   // (the owner's: gone with the session)
}
// 비공개 (12.22): a reader sees that a private post is there — its date, title and category — and not its words or pictures.
// The server sends no more than that; whatever this page still holds from the owner's session is brought down to the same
const today9 = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);   // (the day in Korea)
const veil = (list) => list.filter((p) => !(typeof p.date === 'string' && p.date > today9()))
  .map((p) => (p.private ? { id: p.id, date: p.date, title: p.title, cat: p.cat || '', cover: '', excerpt: '', private: true, locked: true } : p));
async function call(path, opt = {}) {
  const h = { ...(opt.headers || {}) };
  if (token) h.authorization = 'Bearer ' + token;
  let body = opt.body;
  if (body && !(body instanceof Blob) && typeof body !== 'string') { body = JSON.stringify(body); h['content-type'] = 'application/json'; }
  const limit = opt.timeout || (body instanceof Blob ? 90000 : 20000);
  const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = ctrl && setTimeout(() => ctrl.abort(),limit);
  let r, data = null;
  try {
    r = await fetch(API + path, { method: opt.method || 'GET', headers: h, body, cache: 'no-store', signal:ctrl?.signal });
    try { data = await r.json(); } catch (e) { if (ctrl) throw e; }
  } finally { if (timer) clearTimeout(timer); }
  if (!r.ok) throw Object.assign(new Error((data && data.error) || 'http ' + r.status), { status: r.status, data });
  return data;
}
// an owner's call (the trash, 삭제, 쪽지함) whose session lapsed meanwhile (401): the key let go, the password asked again (what:
// the sheet's heading), and the call made once more; closed instead, the 401 goes on to be said as before (B10, as the editor does)
async function ownCall(what, path, opt) {
  try { return await call(path, opt); } catch (e) {
    if (!(e && e.status === 401)) throw e;
    setToken(null);
    if (!(await askPass(what))) throw e;
    return call(path, opt);
  }
}

// ---------- state ----------
let posts = [], owner = false, cat = '', loaded = false;
// the list, kept to come up at once next time while it is asked for again: a reader's on this device (public posts only), the
// owner's (private ones too) only while this tab is open, like the session itself
// (the owner's only until the session's own end: a tab left open past it shows nothing private when it is opened again)
let ownerExp = 0;
function keptList() {
  try {
    if (token) { const o = JSON.parse(sessionStorage.getItem('log:list:o') || 'null'); if (!o || !Array.isArray(o.posts) || !(Date.now() < o.exp)) return null; ownerExp = o.exp; return o.posts.map(plainPost); }
    const c = JSON.parse(localStorage.getItem('log:list') || 'null'); return Array.isArray(c) ? veil(c).map(plainPost) : null;
  } catch (e) { return null; }
}
let listAt = 0, listSequence = 0, shareCards = false;
async function loadList(first) {   // → whether the list changed
  // (the first time, the list the page asked for at once, where it was asked with the key this page now holds)
  const seq = ++listSequence;
  const early = first && window.__LOG && window.__LOG.auth === !!token ? await window.__LOG.list : null;
  if (seq !== listSequence) return false;
  const d = early || await call('/log');
  if (seq !== listSequence || (d.owner && !token)) return false;
  if (!Array.isArray(d.posts) || d.posts.some(p=>!p || typeof p.id!=='string' || !p.id)) throw Error('invalid log list');
  // An interrupted update must not empty a working list. Keep what is the owner's alone
  // out of both public storage and the visitor's in-memory list.
  const next = d.owner ? d.posts : veil(d.posts);
  if (!d.owner) for (const p of next) if (p.locked) forget(p.id);   // (read here while it was public: let go)
  const prepared = next.map(plainPost);
  shareCards = d.shareCards === true && API === 'https://bookshelf.yhahn0128.workers.dev/api';
  const was = loaded ? JSON.stringify(posts) : '';
  if (!token && !d.owner) { try { localStorage.setItem('log:list', JSON.stringify(next)); } catch (e) { /* ignore */ } }
  else if (token && d.owner) { ownerExp = Number(d.exp) || 0; try { sessionStorage.setItem('log:list:o', JSON.stringify({ exp: ownerExp, posts: next })); } catch (e) { /* ignore */ } }
  posts = prepared; owner = !!d.owner; loaded = true; listAt = Date.now();
  const nu = owner && token ? Math.max(0, Number(d.notes) || 0) : 0;   // (쪽지함's count: the owner's only)
  if (nu !== noteUnread) { noteUnread = nu; syncNoteBadge(); }
  if (token && !owner) setToken(null);   // (a session lapsed or ended)
  if (!owner) relock();
  return JSON.stringify(posts) !== was;
}
// ---------- posts read here, kept: going back and forth, or opening one already looked at, shows it at once. In memory; a
// public one also for this tab (sessionStorage), never a private one. One asked for once at a time (a tap and the hover before
// it ask once); one opened from what was kept is asked for again behind it, at most once a minute, and shown again if changed
const seen = new Map(), seenAt = new Map(), inflight = new Map();
const PKEY = 'log:p:';
function keepPost(post) {
  if (!post || !post.id) return post;
  if (post.private && (!token || (ownerExp && Date.now() >= ownerExp))) throw Object.assign(Error('expired'), {status:404});
  inflight.delete(post.id);
  seen.set(post.id, post); seenAt.set(post.id, Date.now());
  if (!post.private) {
    const put = () => sessionStorage.setItem(PKEY + post.id, JSON.stringify(post));
    try { put(); } catch (e) { try { for (const k of Object.keys(sessionStorage)) if (k.startsWith(PKEY)) sessionStorage.removeItem(k); put(); } catch (e2) { /* ignore */ } }
  } else { try { sessionStorage.removeItem(PKEY + post.id); } catch (e) { /* ignore */ } }
  return post;
}
function keptPost(id) {
  if (seen.has(id)) {
    const item = seen.get(id);
    if (!item.private || (token && (!ownerExp || Date.now() < ownerExp))) return item;
    dropPost(id); return null;
  }
  try { const v = JSON.parse(sessionStorage.getItem(PKEY + id) || 'null'); if (v && v.id === id && !v.private) { seen.set(id, v); return v; } } catch (e) { /* ignore */ }
  return null;
}
function forget(id) { seen.delete(id); seenAt.delete(id); try { sessionStorage.removeItem(PKEY + id); } catch (e) { /* ignore */ } }
function dropPost(id) { inflight.delete(id); forget(id); }
function fetchPost(id) {
  if (!inflight.has(id)) {
    // A slow preload must not overwrite a newer PUT or resurrect a deleted post.
    const pr = call('/log/p/' + encodeURIComponent(id)).then(d => {
      if (inflight.get(id) === pr) return keepPost(d.post);
      const fresh = keptPost(id);
      if (fresh) return fresh;
      throw Object.assign(Error('superseded'), {obsolete:true});
    }, err => {
      if (inflight.get(id) !== pr) throw Object.assign(Error('superseded'), {obsolete:true});
      throw err;
    }).finally(() => { if (inflight.get(id) === pr) inflight.delete(id); });
    pr.catch(() => { /* (the one who waits for it hears) */ });
    inflight.set(id, pr);
  }
  return inflight.get(id);
}
// 미리 읽기: a post is asked for before it is opened — on a tap's first touch, a pointer resting on it, a focus, or (a few)
// once its card has stayed in view; for a tap or a pointer its first picture too. Never with the browser's data saver on
const saveData = () => !!(navigator.connection && (navigator.connection.saveData || /2g/.test(navigator.connection.effectiveType || '')));
const warmed = new Set();
function warm(id, pic) {
  if (saveData() || !/^[a-z0-9]{10}$/.test(id || '')) return;
  if (posts.some((x) => x.id === id && x.locked)) return;   // (nothing to read ahead)
  const k = keptPost(id), pr = k ? Promise.resolve(k) : fetchPost(id);
  if (pic && !warmed.has(id)) {
    warmed.add(id);
    // (the very one of the two the post will ask for: its first picture as the post draws it)
    pr.then((p) => {
      const m = /<(?:figure|div class="sl")[^>]*><img src="([^"]*)"(?: srcset="([^"]*)" sizes="([^"]*)")?/.exec(render((p && p.body) || '', true)); if (!m) return;
      const im = new Image(); im.decoding = 'async'; if (m[2]) { im.sizes = m[3]; im.srcset = m[2]; } im.src = m[1];
    }).catch(() => {});
  }
}
let warmQ = [], warmN = 0, warmBusy = false;
const viewWarm = 'IntersectionObserver' in window ? new IntersectionObserver((es) => {
  for (const e of es) {
    const a = e.target;
    clearTimeout(a._wt);
    if (e.isIntersecting && a.isConnected) a._wt = setTimeout(() => {
      viewWarm.unobserve(a);
      if (!a.isConnected || saveData() || warmN + warmQ.length >= 12) return;
      warmQ.push(a); pump();
    }, 350);
  }
}, { rootMargin: '0px 0px 120px 0px', threshold: 0.5 }) : null;
function pump() {   // (one at a time, a dozen a page at most)
  if (warmBusy || !warmQ.length || warmN >= 12) return;
  const link = warmQ.shift(), id = link.dataset.id;
  if (!link.isConnected || saveData() || keptPost(id) || inflight.has(id)) return pump();
  warmBusy = true; warmN++;
  fetchPost(id).catch(() => {}).finally(() => { warmBusy = false; pump(); });
}
function releaseCards() {
  viewWarm?.disconnect();
  warmQ.length = 0;
}
function watchCards(root) {
  watchLinks(root.querySelectorAll('a[data-id]'));
}
function watchLinks(links) {
  if (!viewWarm || saveData() || warmN >= 12) return;
  links.forEach((a) => { if (!keptPost(a.dataset.id) && !posts.some((x) => x.locked && x.id === a.dataset.id)) viewWarm.observe(a); });
}
{
  let hov = 0;
  const idOf = (e) => { const a = e.target.closest && e.target.closest('a[data-id]'); return a && app.contains(a) ? a.dataset.id : ''; };
  app.addEventListener('pointerdown', (e) => { const id = idOf(e); if (id) warm(id, true); }, { passive: true });
  app.addEventListener('mouseover', (e) => { clearTimeout(hov); const id = idOf(e); if (id && matchMedia('(hover: hover)').matches) hov = setTimeout(() => warm(id, !saveData()), 60); });
  app.addEventListener('mouseout', () => clearTimeout(hov));
  app.addEventListener('focusin', (e) => { const id = idOf(e); if (id && !saveData()) warm(id); });
}

const plainPost = (x) => (x && x.excerpt ? { ...x, excerpt: plainEx(x.excerpt) } : x);
// ---------- the body: paragraphs, line breaks, links, pictures (a line "![설명](img:key)") ----------
// 글 서식 (A10): a line "## 말" is a subheading, lines "> 말" a quote, a line "---" a divider, and **말** bold; plain lines
// as before (an old post reads as it did unless a line of it begins so)
// 사진 크기 (12.11, the owner): a line may end in "{small}", "{medium}", "{large}" or "{pair}" (나란히: two such lines one
// after the other stand side by side; one alone stands as 크게). With none, as every picture before: 꽉 차게 (edge to edge on
// a phone, wider than the words on a PC)
const IMG_LINE = /^\s*!\[([^\]]*)\]\(img:([0-9a-f]{24}\.(?:jpg|webp|png|gif))\)(?:\{(small|medium|large|pair)\})?\s*$/;
const BOLD = /\*\*(?=\S)([\s\S]*?\S)\*\*/g;
const isRule = (l) => l.trim() === '---';
const headOf = (l) => { const m = /^##[ \t]+(.*\S)\s*$/.exec(l); return m ? m[1] : null; };
const quoteOf = (l) => { const m = /^>(?: (.*))?$/.exec(l.replace(/\s+$/, '')); return m ? (m[1] || '') : null; };
// 글자 크기·색·형광펜 (12.11, the owner): words in a size, a colour and/or a highlight are written "{{lg red hl-yellow|말}}" —
// the marks (each at most once, in that order) from a fixed few, then "|", the words, "}}". Inside, a backslash and the two
// braces are written with a backslash before them; **bold** sits inside. Anything else that looks like it is plain words, as
// it always was; plain words that would read as such a run are written with their first brace as "{{plain|" backslash "{}}"
// (so nothing written by hand turns into colour). A line with none of these reads exactly as before
const T_SZ = ['sm', 'lg', 'xl'], T_C = ['red', 'orange', 'green', 'teal', 'purple', 'grey'], T_M = ['yellow', 'green', 'pink'];
const SPAN = /\{\{([a-z][a-z -]{0,30})\|((?:[^\\{}\n]|\\[\\{}])+)\}\}/g;
function spanStyle(tok, raw) {   // → the run's style ({} for the escape), or null: not a run
  if (tok === 'plain') return raw === '\\{' ? {} : null;
  const ts = tok.split(' '), st = {}; let i = 0;
  if (T_SZ.includes(ts[i])) st.sz = ts[i++];
  if (T_C.includes(ts[i])) st.c = ts[i++];
  if (/^hl-/.test(ts[i] || '') && T_M.includes(ts[i].slice(3))) st.m = ts[i++].slice(3);
  return i && i === ts.length ? st : null;
}
const unescSpan = (t) => t.replace(/\\([\\{}])/g, '$1');
// a line's words in pieces: [{t, st}] (st: the style, or null for plain words)
function chunks(t) {
  const out = [], re = new RegExp(SPAN.source, 'g'); let i = 0, m;
  while ((m = re.exec(t))) {
    const st = spanStyle(m[1], m[2]); if (!st) continue;
    if (m.index > i) out.push({ t: t.slice(i, m.index), st: null });
    out.push({ t: unescSpan(m[2]), st: Object.keys(st).length ? st : null });
    i = re.lastIndex;
  }
  if (i < t.length) out.push({ t: t.slice(i), st: null });
  return out;
}
const stClass = (st) => [st.sz && 't-' + st.sz, st.c && 'c-' + st.c, st.m && 'm-' + st.m].filter(Boolean).join(' ');
// a web address in the text: ASCII only, so a 조사 or a closing quote written straight after it stays a word, not part of
// the link; an escaped quote or bracket ends it, and a trailing stop, comma or unpaired ')' is the sentence's own
const URL_IN = /\bhttps?:\/\/[A-Za-z0-9\-._~:/?#[\]@!$&()*+,;=%]+/g;
function linkOut(u) {
  let tail = '';
  const q = u.search(/&(?:quot|#39|lt|gt);/);
  if (q >= 0) { tail = u.slice(q); u = u.slice(0, q); }
  for (;;) {
    const c = u.slice(-1), open = (u.match(/\(/g) || []).length, shut = (u.match(/\)/g) || []).length;
    if (!/[.,;:!?*\]]/.test(c) && !(c === ')' && shut > open)) break;
    tail = c + tail; u = u.slice(0, -1);
  }
  return /^https?:\/\/[^/?#&]/.test(u) ? `<a href="${u}" target="_blank" rel="noopener noreferrer nofollow">${u.replace(/[^/]\/(?=[^/])|(?=\?|&amp;)/g, '$&<wbr>')}</a>${tail}` : u + tail;
}
// never split over two lines: a date ("2024. 8. 29."), and a dash from the word before it (html: already escaped)
// (a found word marked inside the date too, where its mark opens and closes there)
const DAY = /(?:<mark>)?\b\d{4}(?:<\/mark>)?\. (?:<mark>)?\d{1,2}(?:<\/mark>)?\. (?:<mark>)?\d{1,2}(?:<\/mark>)?\./g;
const tie = (html) => html.replace(DAY, (d) => (d.split('<mark>').length === d.split('</mark>').length ? `<span class="nw">${d}</span>` : d)).replace(/(\S) (?=[—–](?: |$))/g, '$1\u00a0');
function inlinePlain(t) {
  return tie(esc(t).replace(BOLD, '<b>$1</b>').replace(URL_IN, linkOut));
}
function inline(t) {
  const cs = chunks(t);
  if (cs.length < 2 && !(cs[0] && cs[0].st)) return inlinePlain(t);   // (a line as before: as before)
  return cs.map((c) => (c.st ? `<span class="${stClass(c.st)}">${inlinePlain(c.t)}</span>` : inlinePlain(c.t))).join('');
}
// the pile's pictures: the small one of each where it is sharp enough for the size it stands in
const trayHtml = (ms, lazy) => `<div class="tray"><div class="tr-stage">${ms.map((m, n) => { const k = m[2], a = isGif(k) ? { src: imgUrl(k) } : { src: smallUrl(k), srcset: `${smallUrl(k)} 1080w, ${imgUrl(k)} 1800w`, sizes: '(min-width: 1024px) 700px, calc(100vw - 88px)' };
  return `<div class="sl"${m[1] ? ` data-c="${esc(m[1])}"` : ''} style="z-index:${ms.length - n}" aria-hidden="true"><img ${imgAttrs(a)} alt="${esc(m[1])}" loading="${lazy ? 'lazy' : 'eager'}"${!lazy && !n ? ' fetchpriority="high"' : ''} decoding="async" draggable="false"><span class="sh"></span></div>`; }).join('')}<button class="tr-hit" type="button"></button></div>
  <div class="tr-foot"><div class="tr-caps">${ms.map((m) => `<span>${esc(m[1])}</span>`).join('')}</div><p class="tr-n"></p><div class="tr-keys"><button type="button" aria-label="이전 사진">${ICON.prev}</button><button type="button" aria-label="다음 사진">${ICON.next}</button></div></div></div>`;
function render(body, post) {   // (post: as the post itself shows it — the preview asks for the whole pictures, as before)
  const out = [];
  let para = [], quote = null, pair = null, run = null;   // (pair: a 나란히 picture on the line just before, waiting for its other half)
  const figure = (m, sz, lazy) => `<figure${sz ? ` data-s="${sz}"` : ''}><img ${imgAttrs(post ? bodyImg(m[2], sz) : { src: imgUrl(m[2]) })} alt="${esc(m[1])}" loading="${lazy ? 'lazy' : 'eager'}"${post && !lazy ? ' fetchpriority="high"' : ''} decoding="async">${m[1] ? `<figcaption>${tie(esc(m[1]))}</figcaption>` : ''}</figure>`;
  const flushP = () => { if (para.length) out.push('<p>' + para.join('<br>') + '</p>'); para = []; };
  const flushQ = () => { if (quote) { const ps = quote.filter((x) => x.length); if (ps.length) out.push('<blockquote>' + ps.map((x) => '<p>' + x.join('<br>') + '</p>').join('') + '</blockquote>'); } quote = null; };
  for (const line of String(body || '').split('\n')) {
    const m = IMG_LINE.exec(line);
    if (m) {
      flushP(); flushQ(); const sz = m[3] || '', lazy = !!out.length;
      // (사진 묶음: pictures one right after another, at the full width or 크게, are one pile; 중간, 작게 and 나란히 stand as they were set)
      const full = !sz || sz === 'large';
      if (full && run && out.length === run.at + 1) { run.ms.push(m); out[run.at] = trayHtml(run.ms, run.lazy); continue; }
      run = full ? { at: out.length, ms: [m], lazy } : null;
      if (sz === 'pair' && pair) { out[pair.at] = `<div class="b-pair">${figure(pair.m, 'pair', pair.lazy)}${figure(m, 'pair', lazy)}</div>`; pair = null; continue; }
      out.push(figure(m, sz === 'pair' ? 'large' : sz, lazy)); pair = sz === 'pair' ? { at: out.length - 1, m, lazy } : null; continue;
    }
    pair = null;
    if (isRule(line)) { flushP(); flushQ(); out.push('<hr class="b-hr">'); continue; }
    const h = headOf(line);
    if (h != null) { flushP(); flushQ(); out.push(`<h2 class="b-h">${inline(h)}</h2>`); continue; }
    const q = quoteOf(line);
    if (q != null) { flushP(); if (!quote) quote = [[]]; if (q.trim()) quote[quote.length - 1].push(inline(q)); else if (quote[quote.length - 1].length) quote.push([]); continue; }
    if (!line) { flushP(); flushQ(); continue; }
    if (!line.trim()) continue;   // (a line of spaces only, as before: no break)
    flushQ(); para.push(inline(line));
  }
  flushP(); flushQ();
  return out.join('');
}
// the list's few words (the server's first 140 letters of the body) without the marks of 글 서식 (the server has already
// taken out those of 글자 크기·색: what is left is words, so it is not read for them again)
function plainEx(t) {
  return String(t || '').replace(BOLD, '$1').replace(/\*\*/g, '').replace(/(^|\s)(?:##|>)(?=\s|$)/g, '$1').replace(/(^|\s)---(?=\s|$)/g, '$1').replace(/\s+/g, ' ').trim();
}
// a body's first words, as the list shows them (the server's logWords): from its first sentence, without 소제목 and pictures
function firstWords(body) {
  let t = '';
  for (const line of String(body || '').split('\n')) {
    if (!line.trim() || IMG_LINE.test(line) || headOf(line)) continue;
    t = (t + ' ' + plainEx(chunks(line).map((c) => c.t).join(''))).trim();
    if (t.length >= 140) break;
  }
  return t.slice(0, 140).replace(/[\ud800-\udbff]$/, '');   // (no half of an emoji)
}
// a title breaks only between its phrases (after a comma or a dash); a one-word or short two-word tail ('끝', '첫째 날') stays with
// the phrase before it, so it is never left alone on the last line
function phrases(t, terms) {
  const ps = String(t).replace(/([,，—–])\s+/g, '$1\u0000').split('\u0000');
  while (ps.length > 1) { const z = ps[ps.length - 1]; const w = z.trim().split(/\s+/).length; if (w > 1 && (w > 2 || z.replace(/\s/g, '').length > 6)) break; ps.splice(-2, 2, ps[ps.length - 2] + ' ' + z); }
  return ps.length > 1 ? ps.map((x) => `<span class="ph">${foundText(x, terms)}</span>`).join(' ') : foundText(t, terms);
}
// the phrase breaks are kept only while every phrase fits on one line and they cost no extra line; otherwise the whole title
// is balanced as one ('flat'). Measured after layout, again when the width changes or the fonts arrive
function fitTitles(root) {
  fitTitleNodes((root || document).querySelectorAll('.ct, .lq, .a-title, .b-h, .log-toc a, .pre-jump, .ml-t, .pn-t'));
}
// a title never ends on a short word alone: its last two words are kept together (in every browser, whatever it balances)
function tieEnd(el) {
  const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let last = null;
  while (w.nextNode()) if (w.currentNode.data.trim()) last = w.currentNode;
  const m = last && /^([\s\S]*\S|) (\S{1,7})$/.exec(last.data.replace(/\s+$/, ''));
  if (m && el.textContent.trim().length - m[2].length > 6) last.data = m[1] + '\u00a0' + m[2];
}
function fitTitleNodes(nodes) {
  nodes.forEach(tieEnd);
  // (all the titles measured together: the page laid out twice in all, not twice for each title — the same result)
  const els = [...nodes].filter((el) => el.querySelector('.ph'));
  if (!els.length) return;
  els.forEach((el) => el.classList.remove('flat'));
  const m = els.map((el) => { const lh = parseFloat(getComputedStyle(el).lineHeight) || 30; return { h: el.getBoundingClientRect().height, wraps: [...el.querySelectorAll('.ph')].some((x) => x.getBoundingClientRect().height > lh * 1.5) }; });
  els.forEach((el) => el.classList.add('flat'));
  const flatH = els.map((el) => el.getBoundingClientRect().height);
  els.forEach((el, k) => { if (!m[k].wraps && m[k].h <= flatH[k] + 1) el.classList.remove('flat'); });
}
let fitW = 0, fitT = 0;   // (fitW: the width the titles were last measured at)
addEventListener('resize', () => { if (innerWidth === fitW) return; fitW = innerWidth; cancelAnimationFrame(fitT); fitT = requestAnimationFrame(() => fitTitles(app)); });
if (document.fonts) document.fonts.ready.then(() => { fitTitles(app); fitW = innerWidth; });
// 나란히: each of the two as wide as its own proportions ask, so the two stand equally tall
function pairAr(root) {
  root.querySelectorAll('.b-pair img').forEach((im) => {
    const set = () => { if (im.naturalWidth && im.naturalHeight) im.closest('figure').style.setProperty('--ar', (im.naturalWidth / im.naturalHeight).toFixed(4)); };
    if (im.complete && im.naturalWidth) set(); else im.addEventListener('load', set);
  });
}
// pictures come in softly — one the browser already has (coming back to the list, another view, a post read before) is
// simply there, at once; a standing one is shown 4:5 (the same left and right edges as the rest; not one of a pair)
function fadeIn(root, sel) {
  pairAr(root);
  root.querySelectorAll(sel).forEach((im) => {
    const on = () => { im.classList.add('on'); if (im.closest('.a-body figure') && !im.closest('.b-pair') && im.naturalHeight > im.naturalWidth * 1.1) im.closest('figure').classList.add('tall'); };
    if (im.complete && im.naturalWidth) { im.classList.add('here'); on(); } else { im.addEventListener('load', on); im.addEventListener('error', () => im.classList.add('on')); }
  });
}

// ---------- pages ----------
// the cat (cat-only line drawing: ink outline, white body, scarf): on the wordmark, on the 쪽지 tile, at the page's foot
const CAT = (cls) => `<svg class="pal ${cls}" viewBox="26 14 150 164" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path class="f" d="M92 176c-26 0-40-16-40-40 0-30 18-54 44-58L112 80c18 8 30 28 30 52 0 26-16 44-46 44z"/><path d="M52 176h92"/><path d="M138 164c26 6 40-10 30-30"/><path class="f" d="M66 58l-4-30 26 14M128 58l6-30-26 14"/><path class="f" d="M62 60c0-22 16-34 36-34s36 12 36 34-16 36-36 36-36-14-36-36z"/><path d="M84 58v6M112 58v6" stroke-width="4.5"/><path d="M94 70l4 4 4-4M98 74v5"/><path d="M40 62l18 4M40 76l18-3M156 62l-18 4M156 76l-18-3" stroke-width="2.2"/><path class="s" d="M68 92c20 10 40 10 60 0l3 12c-22 10-44 10-66 0z"/></svg>`;
const ARROW = '<svg class="i ar" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10h12M11 5l5 5-5 5"/></svg>';
// (12.19 night, the owner: "the Log's title: 안요환의 LOG") the name in small before the word, the cat on the word's O
const mast = () => `<div class="lockup"><h1 class="mast" id="title"><span class="mk">안요환의 </span>L<span class="mo">O${CAT('on-mark')}</span>G<span class="pt" aria-hidden="true"></span></h1></div>`;
// the bar: on the list, the way home and 글쓰기 (for everyone: the owner signs in with it, each time); on a post, the way back to the list, the post's title (once its own has gone up) and how far one has read
const bar = document.getElementById('bar'), home = document.getElementById('home');
function publishMeta(post) {
  const entry = post && !post.private ? post : null;
  const title = entry ? entry.title + ' · 안요환의 LOG' : '안요환의 LOG';
  const summary = entry ? (app.querySelector('.a-body p')?.textContent || entry.title).replace(/\s+/g,' ').trim().slice(0,140) : '안요환의 LOG';
  const link = 'https://0128.kr/log/' + (entry ? '?p=' + encodeURIComponent(entry.id) : '');
  document.querySelector('meta[name="description"]').content = summary;
  document.querySelector('link[rel="canonical"]').href = link;
  // A cover belongs only to its public article. Returning to the list, or opening
  // a private entry, must reset every field and never leave a previous cover behind.
  const cover = entry && /^[0-9a-f]{24}\.(jpg|webp|png|gif)$/.test(entry.cover || '') ? entry.cover : '';
  const image = cover ? imgUrl(cover) : 'https://0128.kr/img/share-card-ko.jpg';
  const shared = {title, description:summary, image, 'image:alt':cover ? entry.title : '안요환 법학박사 · yhahn0128@sogang.ac.kr · 0128.kr'};
  for (const [key, value] of Object.entries(shared)) document.querySelector('meta[name="twitter:' + key + '"]').content = value;
  for (const [key,value] of [['width','1200'],['height','630']]) {
    const meta = document.querySelector('meta[property="og:image:' + key + '"]');
    if (cover) meta.removeAttribute('content'); else meta.content = value;
  }
  for (const [key, value] of Object.entries({...shared, url:link, type:entry ? 'article' : 'website'})) {
    document.querySelector('meta[property="og:' + key + '"]').content = value;
  }
}
function setBar(post) {
  releaseCards();
  bar.classList.toggle('post', !!post); bar.classList.remove('scrolled');
  home.href = post ? './' : '/ko/'; home.setAttribute('aria-label', post ? '로그 목록으로' : '안요환 홈으로');
  home.querySelector('span').textContent = post ? 'LOG' : '안요환';
  document.getElementById('bar-title').textContent = post ? post.title : '';
  onScroll();
}
// Public articles only. Keep numeric positions within the tab, never the paragraph text.
function spotKey(block) {
  const text = (block.textContent || '').replace(/\u2060/g,'').trim().slice(0,96);   // (the joiners before footnote marks come after the first drawing)
  if (!text) return null;
  let code = 2166136261;
  for (let i=0;i<text.length;i++) code = Math.imul(code ^ text.charCodeAt(i),16777619);
  return code >>> 0;
}
function spotBlock(body, saved) {
  const blocks = body.children;
  if (!Number.isInteger(saved?.index)) return null;
  if (saved.anchor == null) return saved.count === blocks.length ? blocks[saved.index] : null;
  // Prefer the nearest matching paragraph if an edit inserted lines above.
  for (let delta=0;delta<blocks.length;delta++) {
    for (const n of [saved.index-delta,saved.index+delta]) {
      if (blocks[n] && spotKey(blocks[n]) === saved.anchor) return blocks[n];
    }
  }
  return null;
}
function spotAt(body, top) {
  const blocks = body.children;
  let lo = 0, hi = blocks.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (blocks[mid].getBoundingClientRect().top <= top) lo = mid + 1;
    else hi = mid;
  }
  if (!lo) return {};
  const block = blocks[lo - 1].getBoundingClientRect();
  return { index:lo - 1, count:blocks.length, anchor:spotKey(blocks[lo-1]), offset:(top - block.top) / Math.max(1, block.height) };
}
let reading = null, spotTimer = 0, scrollFrame = 0;
function stopReading() {
  clearTimeout(spotTimer);
  cancelAnimationFrame(scrollFrame);
  scrollFrame = 0;
  reading?.release?.();
  reading = null;
}
function setupReading(post) {
  stopReading();
  if (post.private) return;
  const key = 'log:spot:' + post.id;
  let saved = null;
  try { saved = JSON.parse(sessionStorage.getItem(key)); } catch (_) {}
  const fraction = typeof saved === 'number' ? saved : saved?.fraction;
  const body = app.querySelector('.a-body');
  reading = { key, id: post.id, body };
  if (!(fraction > 0 && fraction < 1)) return;
  const resume = document.createElement('button');
  resume.className = 'read-spot'; resume.type = 'button';
  resume.textContent = '이어서 읽기 · ' + Math.round(fraction * 100) + '%';
  resume.onclick = () => {
    resume.remove();
    const block = spotBlock(body,saved);
    const ratio = block && Number.isFinite(saved.offset) ? saved.offset : fraction;
    const current = reading, events = ['wheel','touchstart','pointerdown','keydown'];
    let frame = 0, timer, observer;
    const release = () => {
      clearTimeout(timer); cancelAnimationFrame(frame); observer?.disconnect();
      body.removeEventListener('load', queue, true);
      for (const k of events) removeEventListener(k, release, true);
      current.release = null;
    };
    const align = () => {
      frame = 0;
      if (reading !== current || !body.isConnected || shownId !== post.id) return release();
      const rect = (block || body).getBoundingClientRect();
      const dy = rect.top + ratio * rect.height - bar.offsetHeight - 12;
      if (Math.abs(dy)>1) window.scrollBy(0,dy);
    };
    const queue = () => { if (!frame) frame = requestAnimationFrame(align); };
    current.release = release;
    for (const k of events) addEventListener(k,release,{capture:true,passive:true});
    body.addEventListener('load',queue,true);
    if (typeof ResizeObserver !== 'undefined') { observer = new ResizeObserver(queue); observer.observe(body); }
    timer = setTimeout(release,6000);
    align();
  };
  app.querySelector('.a-head').appendChild(resume);
}
// Public articles only. Never persist text, or the identifier of a private link.
function readerPlace(link) {
  if (!reading || reading.id !== shownId || !reading.body.isConnected || vw || history.state?.viewer) return null;
  if (link?.matches?.('.readon a[data-go]') && innerHeight > 0) {
    const rect = link.getBoundingClientRect();
    const id = link.dataset.id;
    if (rect.top >= bar.offsetHeight && rect.top < innerHeight &&
        posts.some(p => p.id === id && !p.private)) {
      return {post:shownId, kind:link.classList.contains('pn-a') ? 'pn-a' : 'ml-a', id, ratio:rect.top / innerHeight};
    }
  }
  const body = reading.body, rect = body.getBoundingClientRect(), line = bar.offsetHeight + 12;
  if (rect.top > line || rect.bottom <= line) return null;
  const point = spotAt(body, line);
  if (point.anchor == null || point.offset < 0 || point.offset > 1) return null;
  const before = body.children[point.index - 1], after = body.children[point.index + 1];
  return {post:shownId, ...point, before:before && spotKey(before), after:after && spotKey(after)};
}
function readerParagraph(body, saved) {
  if (saved.anchor == null) return null;
  const blocks = body.children;
  let match = null, score = -1;
  for (let i=0; i<blocks.length; i++) {
    if (spotKey(blocks[i]) !== saved.anchor) continue;
    let rank = 0;
    if (saved.before != null && blocks[i-1] && spotKey(blocks[i-1]) === saved.before) rank++;
    if (saved.after != null && blocks[i+1] && spotKey(blocks[i+1]) === saved.after) rank++;
    if (rank > score) { match = blocks[i]; score = rank; }
    else if (rank === score) match = null;  // ambiguous, keep the original scroll position
  }
  return match;
}
function restoreReader(place, y) {
  if (place && place.post === shownId && reading && reading.id === shownId &&
      reading.body.isConnected && !vw && !history.state?.viewer) {
    if (place.kind && Number.isFinite(place.ratio)) {
      const link = [...app.querySelectorAll('.readon a[data-go]')].find(a =>
        a.dataset.id === place.id && a.classList.contains(place.kind));
      if (link) {
        const rect = link.getBoundingClientRect();
        const target = Math.max(bar.offsetHeight + 4, Math.min(innerHeight - rect.height - 4, place.ratio * innerHeight));
        window.scrollTo(0, window.scrollY + rect.top - target);
        link.focus({preventScroll:true});
        return;
      }
    } else if (Number.isFinite(place.offset)) {
      const block = readerParagraph(reading.body, place);
      if (block) {
        const rect = block.getBoundingClientRect();
        window.scrollTo(0, window.scrollY + rect.top + rect.height * place.offset - bar.offsetHeight - 12);
        return;
      }
    }
  }
  window.scrollTo(0, y);
}
function saveSpot() {
  clearTimeout(spotTimer);
  if (!reading || !reading.body.isConnected || shownId !== reading.id || document.querySelector('.sheet')) return;
  const rect = reading.body.getBoundingClientRect();
  if (!rect.height) return;
  const y = bar.offsetHeight + 12 - rect.top;
  try {
    if (rect.bottom <= innerHeight + 12) sessionStorage.removeItem(reading.key);
    else if (rect.height > 2 * innerHeight && y > 0.5 * innerHeight) sessionStorage.setItem(reading.key, JSON.stringify({
      fraction:y / rect.height, ...spotAt(reading.body, bar.offsetHeight + 12)
    }));
  } catch (_) {}
}
addEventListener('pagehide', saveSpot);
document.addEventListener('visibilitychange', () => { if (document.hidden) saveSpot(); });
const progressBar = document.getElementById('bar-p');
function onScroll() {
  if (!bar.classList.contains('post')) return;
  const body = app.querySelector('.a-body'), t = app.querySelector('.a-title');
  const rect = body && body.getBoundingClientRect(), top = bar.offsetHeight;
  const progress = !rect ? 0 : rect.bottom <= innerHeight ? 1 : Math.max(0, (top - rect.top) / Math.max(1, rect.height + top - innerHeight));
  const collapsed = !!t && t.getBoundingClientRect().bottom < top;
  const value = String(Math.min(1, progress));
  if (progressBar.style.getPropertyValue('--p') !== value) progressBar.style.setProperty('--p', value);
  bar.classList.toggle('scrolled', collapsed);
  markPart();
}
function scheduleProgress() {
  if (!bar.classList.contains('post') || scrollFrame) return;
  scrollFrame = requestAnimationFrame(() => {
    scrollFrame = 0; onScroll();
    if (reading) { clearTimeout(spotTimer); spotTimer = setTimeout(saveSpot, 250); }
  });
}
addEventListener('scroll', scheduleProgress, { passive: true });
addEventListener('scroll', () => bar.classList.toggle('moved', window.scrollY > 8), { passive: true });   // (the bar's hairline, once the page has moved under it)
addEventListener('resize', scheduleProgress);
document.getElementById('new').addEventListener('click', async () => { if (await askPass('글쓰기')) editor(null); });   // (a note brought from 연구실 waits there, among the drafts)
// two quick presses in one place are one press: what has come under the finger since the first does not take the second
let pressed = { t: -1e3 };
addEventListener('click', (e) => {
  if (!e.detail) return;   // (a key's, or the page's own)
  const was = pressed, on = e.target.closest('a, button, label, summary') || e.target;
  pressed = { t: e.timeStamp, x: e.clientX, y: e.clientY, on };
  if (e.timeStamp - was.t < 400 && Math.hypot(e.clientX - was.x, e.clientY - was.y) < 24 && on !== was.on) { pressed.on = was.on; e.preventDefault(); e.stopImmediatePropagation(); }
}, true);
home.addEventListener('click', (ev) => { if (!bar.classList.contains('post') || ev.metaKey || ev.ctrlKey || ev.shiftKey) return; ev.preventDefault(); back(); });
// moving about (12.11, the owner: coming back from a post was awkward): the list's place is kept with its entry in the
// history, so going back (the back link, the browser's, a swipe) returns to the same spot, the list not built in again
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
let hereAt = (history.state || {}).i || 0;
// (d: how many steps back the list is, so 로그 returns to it even after reading on from one post to the next; 0: not behind;
// i: how many steps in, which tells a step back from one forward)
function go(url, replace, cardLink) {
  saveSpot();
  const st = history.state || {}, d = replace ? (st.d || 0) : !params().p ? 1 : st.d ? st.d + 1 : 0;
  if (!replace) {
    const anchor = cardLink && !params().p ? { id: cardLink.dataset.id, ratio: cardLink.getBoundingClientRect().top / innerHeight } : null;
    history.replaceState({ ...st, y: window.scrollY, anchor, place: params().p ? readerPlace(cardLink) : null }, '');
  }
  hereAt = (st.i || 0) + (replace ? 0 : 1);
  history[replace ? 'replaceState' : 'pushState']({ log: 1, inner: !replace || !!st.inner, d, i: hereAt }, '', url);
  route(); if (!replace) window.scrollTo(0, 0);
}
function params() {
  const q = new URLSearchParams(location.search), m = q.get('m') || '';
  return { p: q.get('p') || '', c: q.get('c') || '', q: (q.get('q') || '').trim().slice(0, 80), m: /^\d{4}-(0[1-9]|1[0-2])$/.test(m) ? m : '' };
}
// the list's address: a category, a month and words to find, together
function listUrl(f) {
  const u = new URLSearchParams();
  if (f.c) u.set('c', f.c); if (f.m) u.set('m', f.m); if (f.q) u.set('q', f.q);
  const s = u.toString(); return s ? '?' + s : location.pathname;
}

// (a step back asked for: pressed again before it is taken, it would lead out of the Log)
let went = 0;
const going = () => Date.now() - went < 1000;
function goBack(n) { if (!going()) { went = Date.now(); history.go(-n); } }
// a part of the list (a category, a month, words found) is one step on from all of it, so that Back leads to all of it again;
// from one part to another that step is changed, and all of it asked for again is the step taken back (to: what has the
// focus then). Words deleted in order to type others are not yet the end of a search: the step stays
function narrow(g, to) {
  const st = history.state || {}, url = listUrl({ ...params(), ...g }), focus = () => { if (to) document.querySelector(to)?.focus({ preventScroll: true }); };
  if (going() || (!st.f && url === location.pathname + location.search)) return;
  sayList = 'f';
  if (st.f && url === location.pathname && !('q' in g && !findbox.hidden)) { addEventListener('popstate', focus, { once: true }); goBack(1); return; }
  if (st.f || location.search) history.replaceState({ ...st, n: 0 }, '', url);
  else {
    // (come back to, the find row is shut again: the place is where it was opened, which its own height may have moved)
    history.replaceState({ ...st, y: !findbox.hidden && Math.abs(window.scrollY - findY) < 99 ? findY : window.scrollY, anchor: null }, '');
    hereAt = (st.i || 0) + 1; history.pushState({ log: 1, inner: true, f: 1, i: hereAt }, '', url);
  }
  if ('q' in g) listPage(); else route();
  focus();
}

// 검색 (A5, step 1): the list as it comes holds each post's title, category and its first 140 letters (the server's excerpt),
// so those are searched at once, every word given, in any case; the rest of the words by the server (seek, below)
const norm = (t) => String(t || '').toLowerCase().normalize('NFC');
function searchWords(q) {
  return [...new Set(norm(q).split(/\s+/).filter(Boolean))].sort((a, b) => b.length - a.length);
}
// Allow Korean word boundaries in either spelling. Keep a source offset
// for each character so highlighting preserves the author's actual spaces.
function findable(text, offsets = false) {
  const lower = norm(text);
  const map = offsets ? [] : null;
  let value = '', last = 0;
  for (const m of lower.matchAll(/([가-힣])\s+(?=[가-힣])/g)) {
    value += lower.slice(last,m.index+1);
    if (map) for (let i=last; i<=m.index; i++) map.push(i);
    last = m.index + m[0].length;
  }
  if (map) for (let i=last; i<lower.length; i++) map.push(i);
  return {value:value+lower.slice(last), map};
}
// Keep only normalized list fields, for the lifetime of this post summary.
const searchText = new WeakMap();
function matches(x, terms) {
  let cached = searchText.get(x);
  if (!cached || cached.title !== x.title || cached.cat !== x.cat || cached.excerpt !== x.excerpt) {
    const {title,cat,excerpt} = x;
    cached = {title,cat,excerpt, value:[title,cat,excerpt].map(t=>findable(t).value).join(' ')};
    searchText.set(x,cached);
  }
  return terms.every(w=>cached.value.includes(w));
}
// Match literal terms on plain text only, before HTML escaping.
function foundText(value, terms) {
  if (!terms?.length) return tie(esc(value));
  const text = String(value).normalize('NFC');
  if (text.length !== norm(text).length) return tie(esc(text));
  const {value:hay,map} = findable(text,true);
  let at=0, from=0, html='';
  while (at < hay.length) {
    let start = hay.length, size = 0;
    for (const word of terms) {
      const pos = hay.indexOf(word, at);
      if (pos !== -1 && pos < start) { start = pos; size = word.length; }
    }
    if (!size) break;
    const end=map[start+size-1]+1;
    html += esc(text.slice(from,map[start])) + '<mark>' + esc(text.slice(map[start],end)) + '</mark>';
    at=start+size; from=end;
  }
  return tie(html + esc(text.slice(from)));
}
function excerptLine(x, terms, always) {
  if (!x.excerpt) return '';
  const text = String(x.excerpt).normalize('NFC');
  if (!terms?.length) return always ? '<span class="ex">' + tie(esc(text)) + '</span>' : '';
  const {value:hay,map} = findable(text,true);
  let hit = text.length;
  for (const word of terms) {
    const pos = hay.indexOf(word);
    if (pos !== -1) hit = Math.min(hit, map[pos]);
  }
  if (hit === text.length && !always) return '';
  // A match near the end of the excerpt would be clipped on a narrow phone.
  const start = hit < text.length && hit > 18 && text.length === norm(text).length ? hit - 9 : 0;
  const clipped = start ? '…' + text.slice(start).replace(/^[\uDC00-\uDFFF]/, '').trimStart() : text;
  return '<span class="ex">' + foundText(clipped, terms) + '</span>';
}
// (12.23) the words further on in each post: the server, asked once the typing stands still, tells which posts hold them and
// the line they stand in. What came is let go with the list it was asked for and with the key it was asked with
let deep = { q: '', at: new Map() }, deepT = 0;
function seek(q) {
  if (deep.q === q && deep.of === posts && deep.key === token) return;
  clearTimeout(deepT);
  const same = q === deep.q && token === deep.key;
  const d = deep = { q, of: posts, key: token, wait: !!q && (!same || deep.wait || !!deep.no), at: same ? deep.at : new Map() };
  if (q) deepT = setTimeout(async () => {
    try { d.at = new Map((await call('/log/search?q=' + encodeURIComponent(q), { timeout: 8000 })).hits.map((h) => [h.id, h.line])); } catch (e) { d.no = true; }
    d.wait = false; if (d === deep && !params().p) refreshVisibleList();
  }, 250);
}
const hits = (x, terms) => !terms.length || matches(x, terms) || (!x.locked && deep.at.has(x.id));
const ymLabel = (m) => `${+m.slice(0, 4)}년 ${+m.slice(5, 7)}월`;
let view = (() => { try { return localStorage.getItem('log:view') === 'list' ? 'list' : 'album'; } catch (e) { return 'album'; } })();
const STEP = { album: 12, list: 30 };

let sayList = '';   // Announce the result count after changing filters.
function listPage() {
  const f = params(); cat = f.c;
  const cats = [...new Set(posts.map((x) => x.cat).filter(Boolean))];
  if (cat && !cats.includes(cat)) cat = '';
  const terms = searchWords(f.q);
  seek(terms.length ? f.q : '');
  const byQM = posts.filter((x) => (!f.m || (x.date || '').startsWith(f.m)) && hits(x, terms));
  const shown = byQM.filter((x) => !cat || x.cat === cat);
  const filtered = !!(f.q || f.m);
  document.title = (f.q ? `‘${f.q}’ 검색 · ` : '') + '안요환의 LOG';
  publishMeta(null); reading = null; setBar(null); syncFind(f.q); shownId = '';
  const counts = new Map();
  for (const x of byQM) counts.set(x.cat, (counts.get(x.cat) || 0) + 1);
  const n = (c) => c ? counts.get(c) || 0 : byQM.length;
  // (표지 unfound: the big first card and then the grid, 12 at a time, so the 2 and 3 columns end full)
  const st = history.state || {}, step = STEP[view], lim = Math.max(step, +st.n || 0);
  const list = shown.slice(0, lim);
  // (a post's number is its place in the whole Log, the oldest 01: the same whatever is found or chosen)
  const numbers = new Map(posts.map((x, index) => [x, posts.length - index]));
  const dense = view === 'list';
  const renderItem = (x, i) => row(x, i, terms, numbers.get(x), dense);
  const none = loaded && !posts.length && !filtered;
  // the first row: the newest post large (not in 목록, nor while words are being found)
  const spread = !dense && !f.q && (shown.length > 0 || !loaded || none);
  // (the large first card is the newest one that can be read; a locked one keeps its place in the rows)
  const first = spread ? list.find((x) => !x.locked) || list[0] : null, rest = spread ? list.filter((x) => x !== first) : list;
  let feed = '';
  if (!loaded && !shown.length) feed = skList();
  else if (none) feed = `<div class="toprow"><div class="tile etile"><span class="e-n" aria-hidden="true">00</span><p class="empty">아직 글이 없어요.</p></div></div>`;
  else if (!shown.length && deep.wait) feed = SK + SKROWS;
  else if (!shown.length) feed = `<div class="tile etile wide"><p class="empty">${f.q ? '검색 결과가 없어요' : '이 달에는 글이 없어요'}</p></div>`;
  else feed = (spread ? `<div class="toprow"><ol class="feed lead-ol">${leadTile(first, terms, numbers.get(first))}</ol></div>` : '') +
    (rest.length ? `<ol class="feed idx tile${dense ? ' dense' : ''}${terms.length ? ' searching' : ''}"><li class="mark" aria-hidden="true"></li>${rest.map((x, i) => renderItem(x, spread ? i + 1 : i)).join('')}</ol>` : '');
  const head = filtered ? `<div class="rhead"><div class="rh-l"><h2 class="rh-t">${f.m ? `<span class="nw">${ymLabel(f.m)}${f.q ? '<span class="dot" aria-hidden="true">·</span>' : ''}</span> ` : ''}${f.q ? `<span class="rh-q">‘${esc(f.q)}’</span> ` : ''}<span class="rh-n">${deep.wait && !shown.length ? '' : shown.length + '편'}</span></h2>` +
    (deep.no ? '<p class="rh-note">본문은 검색하지 못했어요</p>' : '') + `</div>` +
    `<div class="rh-acts">${f.q ? `<button class="btn sm" type="button" data-clear="q">${f.m ? '검색 지우기' : '지우기'}</button>` : ''}${f.m ? `<button class="btn sm" type="button" data-clear="m">전체 기간</button>` : ''}</div></div>` : '';
  app.innerHTML = `<div class="wrap${f.q ? ' found' : ''}"><div class="mh">` + (f.q ? '' : mast()) +
    `<div class="mh-tools">` + (cats.length ? `<div class="tabs-sc"><div class="tabs" role="group" aria-label="카테고리">${['', ...cats].map((c) => `<button class="tab${c ? ' c-' + catKey(c) : ''}" type="button" data-c="${esc(c)}" aria-pressed="${c === cat}">${c ? '<i class="dot" aria-hidden="true"></i>' + esc(c) : '전체'}<span class="n">${n(c)}</span></button>`).join('')}</div></div>` : '') +
    (none ? '' : `<div class="ltools"><button class="chip${f.m ? ' on' : ''}" type="button" id="months" aria-haspopup="dialog">${ICON.cal}<span>${f.m ? ymLabel(f.m) : '월별'}</span>${ICON.down}</button>` +
    `<div class="seg" role="group" aria-label="보기 방식"><button type="button" data-v="album" aria-pressed="${view === 'album'}" aria-label="표지">${ICON.grid}<span>표지</span></button><button type="button" data-v="list" aria-pressed="${view === 'list'}" aria-label="목록">${ICON.rows}<span>목록</span></button></div></div>`) + `</div>` +
    '</div>' + head + feed +
    (shown.length > lim ? `<div class="more-wrap"><button class="btn more-btn" type="button" id="more">더 보기<span class="mn">${lim} / ${shown.length}</span></button></div>` : '') +
    `<div class="tail"><div class="tail-own">` +
    `<button class="binlink" type="button" id="trash">${ICON.bin}휴지통</button></div></div></div>`;
  const selected = app.querySelector('.tab[aria-pressed="true"]');
  if (selected) {
    const sc = selected.closest('.tabs-sc');
    const edge = sc.getBoundingClientRect(), tab = selected.getBoundingClientRect();
    if (tab.right > edge.right) sc.scrollLeft += tab.right - edge.right + 12;
  }
  app.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => {
    if (b !== selected) narrow({ c: b.dataset.c }, '.tab[aria-pressed="true"]');
  }));
  app.querySelectorAll('[data-clear]').forEach((b) => b.addEventListener('click', () => { if (b.dataset.clear === 'q') closeFind(); else narrow({ m: '' }, '#months'); }));
  app.querySelectorAll('.seg button').forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.v === view) return; view = b.dataset.v; try { localStorage.setItem('log:view', view); } catch (e) { /* ignore */ }
    history.replaceState({ ...(history.state || {}), n: 0 }, ''); listPage();
    const nb = app.querySelector(`.seg [data-v="${view}"]`); if (nb) nb.focus({ preventScroll: true });
  }));
  document.getElementById('months')?.addEventListener('click', monthSheet);
  const more = document.getElementById('more');
  if (more) {
    let count = list.length;
    const listToken = token;
    more.addEventListener('click', () => {
      if (listToken !== token) return listPage();
      let feed = app.querySelector('.feed.idx');
      if (count >= shown.length) return;
      if (!feed) { feed = document.createElement('ol'); feed.className = 'feed idx tile'; feed.innerHTML = '<li class="mark" aria-hidden="true"></li>'; more.closest('.more-wrap').before(feed); }
      // Keep the original cards, loaded covers and scroll anchor in place.
      const chunk = document.createElement('template');
      chunk.innerHTML = shown.slice(count,count+step).map((x,i)=>renderItem(x,count+i)).join('');
      const fragment = chunk.content, first = fragment.firstElementChild;
      const titles = fragment.querySelectorAll('.ct'), links = fragment.querySelectorAll('a[data-id]');
      wireCards(fragment);
      fadeIn(fragment, '.pic img, .stk img');
      count += fragment.childElementCount;
      history.replaceState({ ...(history.state || {}), n: count }, '');
      feed.append(fragment);
      fitTitleNodes(titles);
      watchLinks(links);
      if (count >= shown.length) more.closest('.more-wrap').remove();
      else more.querySelector('.mn').textContent = count + ' / ' + shown.length;
      const anchor = first.querySelector('a');
      anchor.focus({preventScroll:true});
      if (anchor.getBoundingClientRect().top >= innerHeight - 44) anchor.scrollIntoView({block:'start'});
      say(count + ' / ' + shown.length + '편');
    });
  }
  wireCards(app);
  fitTitles(app); fadeIn(app, '.pic img, .stk img'); watchCards(app);
  if (sayList && !deep.wait) {
    const what = [f.m ? ymLabel(f.m) : '', f.q ? `‘${f.q}’` : '', cat || (f.m || f.q ? '' : '전체')].filter(Boolean).join(' · ');
    say(`${what ? what + ' ' : ''}${shown.length}편`); sayList = '';
  }
  document.getElementById('trash').addEventListener('click', async () => { if (await askPass('휴지통')) trashSheet(); });
}
{
  const at = (t) => { const li = t && t.closest && t.closest('.idx > .card'); return li && app.contains(li) ? li : null; };
  const on = (li) => { const ix = li.parentNode; ix.style.setProperty('--mk', (li.offsetTop + li.offsetHeight / 2) + 'px'); ix.classList.add('hov'); };
  const off = (e) => { const li = at(e.target); if (li && !at(e.relatedTarget)) li.parentNode.classList.remove('hov'); };
  app.addEventListener('mouseover', (e) => { const li = at(e.target); if (li && matchMedia('(hover: hover)').matches) on(li); });
  app.addEventListener('mouseout', off);
  app.addEventListener('focusin', (e) => { const li = at(e.target); if (li && e.target.matches(':focus-visible')) on(li); });
  app.addEventListener('focusout', off);
}
function wireCards(root) {
  root.querySelectorAll('.card > a, a[data-go]').forEach((a) => a.addEventListener('click', (ev) => { if (ev.metaKey || ev.ctrlKey || ev.shiftKey) return; ev.preventDefault(); go('?p=' + a.dataset.id, false, a); }));
}
// the category's colour: the three the Log is written in, by their names; any other by its own letters (one name, one colour)
function catKey(c) {
  c = String(c || ''); if (!c) return 'none';
  if (/강의|수업|강좌/.test(c)) return 'lec'; if (/연구|논문|판례/.test(c)) return 'res'; if (/리뷰|서평|독서/.test(c)) return 'rev';
  let h = 0; for (const ch of c) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  return ['day', 'sea', 'plum'][h % 3];
}
const num = (n) => String(n || 0).padStart(2, '0');
// (12.18) 예약: a public post dated ahead is the owner's alone until its day (the server keeps it so); the owner sees it marked
const kstToday = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);   // (the day in Korea, as the server counts it)
const ahead = (x) => (owner || token) && !x.private && typeof x.date === 'string' && x.date > kstToday();
const lockMark = (x) => (x.locked ? `<span class="lk said">${ICON.lock}비공개</span>` : x.private ? `<span class="lk" title="비공개">${ICON.lock}<span class="vh">비공개</span></span>` : ahead(x) ? '<span class="ahd">예약</span>' : '');
// the index (표지 and 목록): a row for each post — its number, the category and date, the title (and, in 표지 or while
// finding, its first words), a small picture when it has one
function row(x, i, terms, no, dense) {
  const on = terms?.length && !matches(x, terms) && deep.at.get(x.id);   // (found further on: the line it stands in)
  const ex = dense && !terms?.length ? '' : excerptLine(on ? { excerpt: on } : x, terms, !dense);
  return `<li class="card r c-${catKey(x.cat)}${x.cover ? ' ph' : ''}${x.cover && x.pics ? ' multi' : ''}"><a href="?p=${esc(x.id)}" data-id="${esc(x.id)}"><span class="r-n${no > 99 ? ' n3' : ''}" aria-hidden="true">${num(no)}</span>` +
    `<span class="r-m">${x.cat ? `<span class="tg">${foundText(x.cat, terms)}</span>` : ''}<span class="dt">${showDate(x.date)}</span>${lockMark(x)}</span>` +
    `<span class="r-t"><span class="ct">${phrases(x.title, terms)}</span>${ex}</span>` +
    (x.cover ? `<span class="pic">${cardImg(x.cover, 'rest', i < 6, false)}</span>` : '') + `<span class="go" aria-hidden="true">${ARROW}</span></a></li>`;
}
// the post's own first sentence, where it is a short one that stands by itself (else nothing is quoted)
function leadQuote(ex) {
  const m = /^([^.!?…]{11,62}[가-힣a-z)’”][.!?…]["’”)]?)(?:\s|$)/i.exec(String(ex || '').normalize('NFC'));
  return m ? m[1] : '';
}
// the newest post, large: with its picture; with none, its first sentence set as a quotation, or only its number
// (one with a pile of pictures in it: the cover in front, the next two behind it, and how many there are)
const stack = (x) => (x.cover && x.pics ? `<span class="stk">${[x.cover, ...x.pics.filter((k) => k !== x.cover)].slice(0, 3).reverse().map((k) => cardImg(k, 'lead', true, k === x.cover)).join('')}</span>` : '');
function leadTile(x, terms, no) {
  const q = x.cover ? '' : leadQuote(x.excerpt), left = q ? String(x.excerpt).normalize('NFC').slice(q.length).trim() : x.excerpt;
  const side = x.locked ? `<span class="lz lkd" aria-hidden="true">${ICON.lock}</span>` : stack(x) || (x.cover ? `<span class="pic">${cardImg(x.cover, 'lead', true, true)}</span>` : q ? `<span class="lq">${tie(esc(q))}</span>` : `<span class="lz" aria-hidden="true">${num(no)}</span>`);
  return `<li class="card feat tile c-${catKey(x.cat)}${x.cover ? ' ph' : q ? ' qt' : ' bare'}"><a href="?p=${esc(x.id)}" data-id="${esc(x.id)}"><span class="la">${side}</span>` +
    `<span class="lt"><span class="lh"><span class="r-n${no > 99 ? ' n3' : ''}" aria-hidden="true">${num(no)}</span><span class="lm">${x.cat ? `<span class="tg">${foundText(x.cat, terms)}</span>` : ''}<span class="dt">${showDate(x.date)}${x.cover && x.pics ? `<span class="pn-c">사진 ${x.n}장</span>` : ''}${lockMark(x)}</span></span></span>` +
    `<span class="ct">${phrases(x.title, terms)}</span>${left ? excerptLine({ excerpt: left }, terms, true) : ''}<span class="go" aria-hidden="true">${ARROW}</span></span></a></li>`;
}

// 월별 (A7): the months that have posts (in the category chosen, among the words found), a year at a time
function monthSheet() {
  const f = params();
  const terms = searchWords(f.q);
  const pool = posts.filter((x) => (!f.c || x.cat === f.c) && hits(x, terms) && /^\d{4}-\d{2}/.test(x.date || ''));
  const years = new Map();
  for (const x of pool) { const y = x.date.slice(0, 4), m = x.date.slice(0, 7); if (!years.has(y)) years.set(y, new Map()); const ym = years.get(y); ym.set(m, (ym.get(m) || 0) + 1); }
  const ys = [...years.keys()].sort().reverse();
  const s = sheet(`<div class="mo"><div class="mo-head"><h2>월별 보기</h2><button class="xbtn" type="button" data-x aria-label="닫기">${ICON.x}</button></div>
    <div class="mo-body"><button class="mchip all" type="button" data-m="" aria-pressed="${!f.m}">전체 기간<span>${pool.length}</span></button>
    ${ys.map((y) => { const ms = years.get(y); const tot = [...ms.values()].reduce((a, b) => a + b, 0);
      return `<section class="mo-y"><h3>${+y}년<span> · ${tot}편</span></h3><div class="mo-grid">${[...ms.keys()].sort().reverse().map((m) => `<button class="mchip" type="button" data-m="${m}" aria-pressed="${m === f.m}">${+m.slice(5)}월<span>${ms.get(m)}</span></button>`).join('')}</div></section>`; }).join('')}
    ${ys.length ? '' : '<p class="note">글이 없어요</p>'}</div></div>`, 'months');
  s.el.setAttribute('aria-label', '월별 보기');
  s.el.querySelector('[data-x]').addEventListener('click', () => s.close());
  s.el.querySelectorAll('.mchip').forEach((b) => b.addEventListener('click', () => { s.close(); narrow({ m: b.dataset.m }, '#months'); window.scrollTo(0, 0); }));
  setTimeout(() => { const on = s.el.querySelector('.mchip[aria-pressed="true"]'); if (on) on.focus({ preventScroll: true }); }, 60);
}

// the find row under the bar: opened by the magnifier, closed by 닫기 or Esc (which also clears what was being found)
const findbox = document.getElementById('findbox'), qin = document.getElementById('q'), findBtn = document.getElementById('find');
function syncFind(q) {
  if (q && findbox.hidden) { findbox.hidden = false; findBtn.setAttribute('aria-expanded', 'true'); }
  if (document.activeElement !== qin && qin.value !== q) qin.value = q;
}
function openFind() { findY = window.scrollY; findbox.hidden = false; findBtn.setAttribute('aria-expanded', 'true'); qin.focus(); }
function shutFind() { findbox.hidden = true; findBtn.setAttribute('aria-expanded', 'false'); qin.value = ''; }
function closeFind() {
  clearTimeout(qT); shutFind();
  if (params().q || ((history.state || {}).f && !location.search)) narrow({ q: '' }, '#find'); else findBtn.focus({ preventScroll: true });
}
let qT = 0, findY = 0;
findBtn.addEventListener('click', () => (findbox.hidden ? openFind() : qin.value ? qin.focus() : closeFind()));
document.getElementById('find-x').addEventListener('click', closeFind);
function applyFind() {
  clearTimeout(qT);
  if (findbox.hidden || params().p) return;
  const q = qin.value.trim(); if (q === params().q) { if (deep.no) { deep.of = null; listPage(); } return; }   // (asked again, where it could not be)
  narrow({ q });
  if (window.scrollY > 0) window.scrollTo(0, 0);
}
function queueFind(e) {
  clearTimeout(qT);
  // (many keyboards leave the last syllable open till the next key: sought too, once the typing rests on a whole one)
  if (!e.isComposing || !/[ㄱ-ㅣ]$/.test(qin.value)) qT = setTimeout(applyFind, e.isComposing ? 500 : 80);
}
qin.addEventListener('compositionstart', () => clearTimeout(qT));
qin.addEventListener('compositionend', queueFind);
qin.addEventListener('input', queueFind);
qin.addEventListener('keydown', (e) => { if (!e.isComposing && e.key === 'Escape') { e.preventDefault(); closeFind(); } });
findbox.addEventListener('submit', (e) => { e.preventDefault(); applyFind(); qin.blur(); });

const SK = '<span class="vh">불러오는 중</span>';
const SKROWS = `<div class="tile idx sk sk-idx" aria-hidden="true">${'<div class="r"><i class="sk-l t w30"></i><i class="sk-l t w70"></i></div>'.repeat(3)}</div>`;
const skList = () => `<div class="toprow sk" aria-busy="true">${SK}<div class="tile feat"><span class="lt"><i class="sk-l w30"></i><i class="sk-l t w80"></i><i class="sk-l t w55"></i><i class="sk-l w70"></i></span></div></div>` + SKROWS;
function skPost(e) {
  return `<article class="article sk-a" aria-busy="true">${SK}<header class="a-head">` +
    (e ? `${e.cat || e.private ? `<div class="a-meta">${e.cat ? `<span class="tag cat-t">${esc(e.cat)}</span>` : ''}${e.private ? `<span class="tag lock">${ICON.lock}비공개</span>` : ''}</div>` : ''}<h1 class="a-title">${phrases(e.title)}</h1><div class="a-by"><b>안요환</b><span class="bar" aria-hidden="true"></span><span>${showDate(e.date)}</span></div>`
      : '<i class="sk-l h w70"></i><i class="sk-l h w45"></i><i class="sk-l w30 by"></i>') +
    `</header><div class="sk-body">${e && e.cover ? '<i class="sk-pic"></i>' : ''}<i class="sk-l"></i><i class="sk-l"></i><i class="sk-l w80"></i><i class="sk-l gap"></i><i class="sk-l"></i><i class="sk-l w60"></i></div></article>`;
}
// 비공개 글 (12.22): its heading, a lock where the words would be, and the way in for the owner
const isLocked = (e) => !!(e && e.status === 403 && e.data && e.data.error === 'locked' && e.data.post && e.data.post.id);
function lockHere(e) {
  const x = veil([plainPost(e.data.post)])[0]; if (!x) return notFound();
  dropPost(x.id); posts = posts.map((y) => (y.id === x.id ? x : y));
  drawLocked(x);
}
// (the post on the page has been made private meanwhile: its words go from the page too)
function relock() {
  const x = shownId && app.querySelector('.a-body') && !vw && !document.querySelector('.sheet') && posts.find((y) => y.locked && y.id === shownId);
  if (x) drawLocked(x);
}
function drawLocked(x) {
  stopSection?.(); stopReading();
  document.title = x.title + ' · 안요환의 LOG';
  setBar(x); shownId = x.id;
  const at = posts.findIndex((y) => y.id === x.id), no = at < 0 ? 0 : posts.length - at;
  app.innerHTML = `<article class="article c-${catKey(x.cat)}">
    <aside class="a-rail">${no ? `<span class="a-no${no > 99 ? ' n3' : ''}" aria-hidden="true">${num(no)}</span>` : ''}</aside>
    <header class="a-head">
      <div class="a-meta">${x.cat ? `<span class="tag cat-t">${esc(x.cat)}</span>` : ''}<span class="tag lock">${ICON.lock}비공개</span></div>
      <h1 class="a-title">${phrases(x.title)}</h1>
      <div class="a-by"><b>안요환</b><span class="bar" aria-hidden="true"></span><span>${showDate(x.date)}</span></div>
    </header>
    <div class="locked"><span class="lo" aria-hidden="true">${ICON.lock}</span><p>비공개 글이에요.</p><button class="btn" type="button" id="unlock">비밀번호 입력</button></div>
    ${readOn(x)}
    <div class="owner-row"><a class="back2" href="./">${ICON.back}LOG</a></div>
  </article>`;
  publishMeta(null); fitTitles(app); wireBack(); wireReadOn(app); onScroll();
  document.getElementById('unlock').addEventListener('click', async () => { if (await askPass('비공개 글', x.id) && params().p === x.id) route(); });
}
function notFound() {
  document.title = "안요환의 LOG"; publishMeta(null);
  shownId = ''; app.innerHTML = `<article class="article lone"><div class="tile etile state"><p class="empty">글을 찾을 수 없어요.</p><div class="state-row"><a class="back2" href="./">${ICON.back}LOG</a></div></div></article>`; wireBack();
}
// 불러오지 못했을 때 (12.13): the list or a post that did not come — the network, not a post that is gone (that alone is
// "찾을 수 없어요") — said so, with 다시 시도; tried again by itself when the device comes back online
let listErr = false;   // (the list never came: no list to show, and none kept)
function loadFail() {
  document.title = '안요환의 LOG'; publishMeta(null); shownId = '';
  const msg = (more) => `<div class="tile etile state"><p class="empty">불러오지 못했어요.</p><div class="state-row"><button class="btn" type="button" id="again"><span>다시 시도</span></button>${more}</div></div>`;
  app.innerHTML = params().p ? `<article class="article lone">${msg(`<a class="back2" href="./">${ICON.back}LOG</a>`)}</article>` : `<div class="wrap"><header class="mh">${mast()}</header>${msg('')}</div>`;
  wireBack(); document.getElementById('again').addEventListener('click', again);
}
async function again() {
  const b = document.getElementById('again'); if (!b || b.disabled) return;   // (gone on meanwhile, or trying already)
  b.disabled = true;
  if (listErr || !loaded) {
    try { await loadList(); listErr = false; }
    catch (e) { if (!params().p) { b.disabled = false; return; } }   // (on a post, the post is tried all the same)
  }
  if (b.isConnected) route();
}
window.addEventListener('online', again);
async function postPage(id, back) {   // (back: come back to it — its place is put back, not a #part's)
  const session = token;
  let post = keptPost(id);
  const kept = !!post;
  // (a link straight to a post: the post the page asked for at once, where it was asked with the key this page now holds)
  const early = window.__LOG && window.__LOG.post && window.__LOG.post.id === id && window.__LOG.post.auth === !!token ? window.__LOG.post.pr : null;
  if (early) window.__LOG.post = null;
  if (!post) {
    const e = posts.find((x) => x.id === id);
    // (a locked one is known from the list: shown so at once; asked for only where that list is not fresh)
    if (e && e.locked && !token) { drawLocked(e); window.scrollTo(0, 0); focusTitle(); if (Date.now() - listAt < 60e3) return; }
    else { shownId = ''; setBar(e ? { title: e.title } : { title: '' }); app.innerHTML = skPost(e); if (e) fitTitles(app); window.scrollTo(0, 0); }
    try {
      const ready = early && await early;
      if (params().p !== id) return;
      post = keptPost(id) || (ready && token === session && keepPost(ready)) || await fetchPost(id);
    }
    catch (e2) { if (params().p === id) { if (isLocked(e2)) { lockHere(e2); if (!(e && e.locked)) focusTitle(); } else if (e2 && e2.status === 404) notFound(); else loadFail(); } return; }
    if (params().p !== id) return;   // (gone on meanwhile)
  }
  drawPost(post);
  window.scrollTo(0, 0);
  if ((back && Number.isFinite(history.state?.y)) || !toSection()) focusTitle();
  // (shown from what was kept: asked for again behind it, at most once a minute; shown again only if it changed)
  if (kept && (early || !(Date.now() - (seenAt.get(id) || 0) < 60e3))) {
    const had = JSON.stringify(post);
    (early ? early.then(p => {
      if (token !== session || keptPost(id) !== post) return null;
      return p ? keepPost(p) : fetchPost(id);
    }) : fetchPost(id)).then((p) => {
      if (!p || token !== session || keptPost(id) !== p) return;
      if (shownId !== id || vw || document.querySelector('.sheet') || JSON.stringify(p) === had) return;
      const y = window.scrollY, place = readerPlace(document.activeElement), f = app.contains(document.activeElement), align = !!stopSection || (!y && !back);
      drawPost(p);
      if (align && toSection()) return;
      if (f) focusTitle(); restoreReader(place, y);
    }, (e) => {
      if (isLocked(e)) { if (shownId === id && !vw && !document.querySelector('.sheet')) lockHere(e); else { dropPost(id); posts = veil(posts.map((x) => (x.id === id ? { ...x, private: true } : x))); } return; }
      if (!e || e.status !== 404) return;
      dropPost(id); posts = posts.filter((x) => x.id !== id);
      if (shownId === id && !vw && !document.querySelector('.sheet')) notFound();
    });
  }
}
// Editorial treatment follows the existing category. Titles and body text never
// choose a format or get rewritten. Use the same rules in the local preview.
function postStyle(cat) {
  const key = String(cat || '').normalize('NFC').replace(/\s+/g,'').toLowerCase();
  if (/^(?:(?:.+법)?강의(?:자료|노트|록)?|lectures?|lecturenotes)$/.test(key)) return 'lecture';
  if (/^(?:서평|책리뷰|독후감|독서노트|bookreviews?)$/.test(key)) return 'review';
  if (/^(?:에세이|수필|산문|essays?)$/.test(key)) return 'essay';
  return 'standard';
}
function contentsLayout(style,count) {
  const lecture = style === 'lecture';
  return { show:count >= (lecture ? 2 : 3), open:lecture && count <= 6, label:'목차 · ' + count };
}
// Headings the author numbered ('1.', '1.2', '(1)', 'Ⅱ.', '제1장', '가.', '①'): when most are, the contents add no number.
const OWN_NO = /^(?:제\s*\d+\s*[장절편부강관조항]|第\s*[\d一二三四五六七八九十]+\s*[章節編部講]|[(\[]?(?:\d{1,2}(?:[.-]\d{1,2})*|[가나다라마바사아자차카타파하]|[IVX]{1,5}|[A-Za-z]|[一二三四五六七八九十]{1,3})[.)\]](?!\d)|\d{1,2}(?:\.\d{1,2})+\s|[Ⅰ-ⅿ]+[.)\s]|[①-⑳])/;
function ownNumbers(titles) {
  return titles.filter(t => OWN_NO.test(t.normalize('NFC').trim())).length * 2 > titles.length;
}
// An additional chapter above an existing one should not change its link.
// Identical headings receive an occurrence suffix. Old #s1 links still work.
function sectionIds(headings) {
  const counts = new Map();
  return headings.map(h => {
    const text = h.textContent.normalize('NFC').replace(/\s+/g, ' ').trim();
    let hash = 2166136261;
    for (let i=0; i<text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i),16777619);
    const key = 'part-' + (hash >>> 0).toString(36), n = (counts.get(key) || 0) + 1;
    counts.set(key,n);
    return n === 1 ? key : key + '-' + n;
  });
}
function sectionTarget(hash) {
  const old = /^#s([1-9]\d{0,4})$/.exec(hash);
  if (old) return app.querySelectorAll('.a-body h2.b-h')[Number(old[1])-1];
  if (!/^#part-[a-z0-9]{1,7}(?:-\d+)?$/.test(hash)) return null;
  const h = document.getElementById(hash.slice(1));
  return h && h.matches('.a-body h2.b-h') ? h : null;
}
let stopSection = null;
// a part gone to from the contents: a place of its own, so that back comes to the line left (popstate)
function partGo(hash) {
  const st = history.state || {};
  history.replaceState({ ...st, y: window.scrollY }, '');
  hereAt = (st.i || 0) + 1;
  history.pushState({ log: 1, inner: true, d: st.d ? st.d + 1 : 0, i: hereAt }, '', location.pathname + location.search + hash);
  toSection();
}
function drawPost(post) {
  stopSection?.();
  document.title = post.title + ' · 안요환의 LOG';
  setBar(post); shownId = post.id;
  const at = posts.findIndex((x) => x.id === post.id), no = at < 0 ? 0 : posts.length - at;
  app.innerHTML = `<article class="article c-${catKey(post.cat)}">
    <aside class="a-rail">${no ? `<span class="a-no${no > 99 ? ' n3' : ''}" aria-hidden="true">${num(no)}</span>` : ''}</aside>
    <header class="a-head">
      ${post.cat || post.private ? `<div class="a-meta">${post.cat ? `<span class="tag cat-t">${esc(post.cat)}</span>` : ''}${post.private ? `<span class="tag lock">${ICON.lock}비공개</span>` : ''}</div>` : ''}
      <h1 class="a-title">${phrases(post.title)}</h1>
      <div class="a-by"><b>안요환</b><span class="bar" aria-hidden="true"></span><span>${showDate(post.date)}</span>${ahead(post) ? '<span class="ahd">예약</span>' : post.private ? '' : `<button class="share" type="button" id="share">${ICON.share}<span>공유</span></button>`}</div>
    </header>
    <div class="a-body" data-format="${postStyle(post.cat)}">${render(post.body, true)}</div>
    <div class="a-end" aria-hidden="true"><i></i><i></i><i></i></div>
    ${readOn(post)}
    <div class="owner-row"><a class="back2" href="./">${ICON.back}LOG</a>
      <span class="acts"><button class="btn" type="button" id="edit">${ICON.pen}수정</button><button class="btn danger" type="button" id="del">삭제</button></span></div>
  </article>`;
  const headings = [...app.querySelectorAll('.a-body h2.b-h')];
  const ids = sectionIds(headings);
  headings.forEach((h, i) => { h.id = ids[i]; h.tabIndex = -1; });
  const layout = contentsLayout(postStyle(post.cat), headings.length);
  if (layout.show) {
    const toc = document.createElement('details'); toc.className = 'log-toc';
    toc.open = layout.open;
    toc.classList.toggle('own-no', ownNumbers(headings.map(h => h.textContent)));
    toc.innerHTML = '<summary>' + layout.label + '</summary>';
    for (const h of headings) {
      const a = document.createElement('a'); a.href = '#' + h.id; a.innerHTML = `<span>${tie(esc(h.textContent))}</span>`;   // (one box beside its number: the link is a flex row)
      a.addEventListener('click', (ev) => {
        if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return; ev.preventDefault();
        partGo('#' + h.id);
      });
      if (post.private) { toc.append(a); continue; }
      const row = document.createElement('div'), copy = document.createElement('button');
      row.className = 'toc-row'; copy.type = 'button'; copy.className = 'toc-copy';
      copy.title = '이 부분 링크 복사';
      copy.setAttribute('aria-label', h.textContent + ' 부분 링크 복사');
      copy.innerHTML = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.8 1.8M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.8-1.8"/></svg>';
      copy.onclick = () => copySection(post,h.id);
      row.append(a); if (!ahead(post)) row.append(copy); toc.append(row);
    }
    app.querySelector('.a-body').before(toc); placeToc();
  }
  publishMeta(post); setupReading(post);
  app.querySelector('.a-body').addEventListener('load', scheduleProgress, true);
  fitTitles(app); wireBack(); fadeIn(app, '.a-body img'); onScroll(); wireViewer(post); wireReadOn(app);
  const sh = document.getElementById('share'); if (sh) sh.addEventListener('click', () => share(post));
  document.getElementById('edit').addEventListener('click', async () => {
    if (!await askPass('수정', post.id)) return;
    const p = keptPost(post.id) || post;   // (as it stands now, come with the key: this page may have been open since before another device changed it)
    if (p.rev !== post.rev) { drawPost(p); document.getElementById('edit').focus({ preventScroll: true }); }
    editor(p);
  });
  document.getElementById('del').addEventListener('click', async () => {
    if (!(await askPass('삭제'))) return;
    const how = await askDelete(post);
    if (!how || (how === 'purge' && !await askGone(post))) return;
    try {
      await ownCall('삭제', '/log/p/' + post.id + (how === 'purge' ? '?purge=1' : ''), { method: 'DELETE' });
      posts = posts.filter((x) => x.id !== post.id); dropPost(post.id); if (how === 'purge') draftSlots(post.id).forEach(draftDrop); keepListO();   // (in the trash: its drafts wait with it)
      toast(how === 'purge' ? '영구 삭제했어요' : '휴지통에 넣었어요'); go('./', true);
    } catch (e) { fail(e, null, '지우지'); }
  });
}
// a post opened: its title focused (a screen reader starts there, not at the top of the page again); not where a sheet or
// the viewer is open over it. No ring is drawn for it (log.css)
function focusTitle() {
  const t = app.querySelector('.article .a-title'); if (!t || vw || document.querySelector('.sheet')) return;
  t.tabIndex = -1; t.focus({ preventScroll: true });
}
// a link to a part of a post (#s2): that heading, at the top, focused — and kept there while the pictures above it come in
// and push it down, until the reader moves the page themselves → whether there was one to go to
function toSection() {
  stopSection?.();
  const h = sectionTarget(location.hash);
  if (!h) return false;
  reading?.release?.();
  h.focus({ preventScroll: true }); h.scrollIntoView({ block: 'start' });
  // (a scroll that is not this one's own, nor the page settling as a picture comes in, is the reader's: then it lets go)
  const body = app.querySelector('.a-body'), id = shownId, t0 = Date.now(), K = ['wheel', 'touchstart', 'keydown', 'pointerdown'];
  let own = performance.now();
  const stop = () => {
    clearTimeout(timer);
    body.removeEventListener('load', hold, true); removeEventListener('scroll', moved);
    K.forEach((k) => removeEventListener(k, stop, true));
    if (stopSection === stop) stopSection = null;
  };
  const moved = () => { if (performance.now() - own > 150) stop(); };
  const hold = () => { if (shownId !== id || !h.isConnected || Date.now() - t0 > 8000) return stop(); own = performance.now(); h.scrollIntoView({ block: 'start' }); };
  const timer = setTimeout(stop,8000);
  stopSection = stop;
  body.addEventListener('load', hold, true); addEventListener('scroll', moved, { passive: true }); K.forEach((k) => addEventListener(k, stop, { capture: true, passive: true }));
  return true;
}
// 이어 읽기's links: opened in the page; the posts before and after asked for when they come near
function wireReadOn(root) {
  const sec = root.matches && root.matches('.readon') ? root : root.querySelector('.readon');
  if (!sec) return;
  // (a picture the post above shows too — the one being read's own, or another's that is one of its pictures — is not asked
  // for again in its small size: it takes the very one the post has, once that is in (B16))
  // (decided as it comes near: the post's one if that is in, or coming in, or near enough to come in; else — one far above,
  // never come in, as when the page was jumped to its end — the small one, as before)
  const near = [...sec.querySelectorAll('.ml-pic img[data-k]')];
  const pick = (im) => {
    const k = im.dataset.k, b = [...app.querySelectorAll('.a-body img')].find((x) => wholeOf(x) === imgUrl(k));
    const set = (u) => { if (!im.getAttribute('src')) im.src = u; };
    if (b && b.complete && b.currentSrc) set(b.currentSrc);
    else if (b && !b.complete && (b.loading !== 'lazy' || b.getBoundingClientRect().bottom > -innerHeight)) { b.addEventListener('load', () => set(b.currentSrc || smallUrl(k)), { once: true }); b.addEventListener('error', () => set(smallUrl(k)), { once: true }); }
    else set(smallUrl(k));
  };
  if (near.length && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { io.unobserve(e.target); pick(e.target); } }), { rootMargin: '800px 0px' });
    near.forEach((im) => io.observe(im));
  } else near.forEach(pick);
  wireCards(sec); fadeIn(sec, '.ml-pic img'); watchCards(sec);
  sec.querySelectorAll('[data-allc]').forEach((a) => a.addEventListener('click', (ev) => { if (ev.metaKey || ev.ctrlKey || ev.shiftKey) return; ev.preventDefault(); go(listUrl({ c: a.dataset.allc })); }));
}
// (the list came after the post: 이어 읽기 put in, or put right, where it stands)
// on a wide screen the contents stand beside the words, in the rail under the post's number, open, and stay in view while
// the post is read (the part being read marked: onScroll); on a narrow one they stay above the words, as before
const railMq = matchMedia('(min-width: 1000px)');
function placeToc() {
  const toc = app.querySelector('.log-toc'), rail = app.querySelector('.a-rail'), body = app.querySelector('.a-body');
  if (!toc || !rail || !body) return;
  if (railMq.matches) { if (toc.parentNode !== rail) { toc.dataset.was = toc.open ? '1' : ''; rail.append(toc); } toc.open = true; }
  else if (toc.parentNode === rail) { body.before(toc); toc.open = toc.dataset.was === '1'; }
}
if (railMq.addEventListener) railMq.addEventListener('change', placeToc);
function markPart() {
  const toc = app.querySelector('.a-rail > .log-toc'); if (!toc) return;
  let k = -1; app.querySelectorAll('.a-body h2.b-h').forEach((h, i) => { if (h.getBoundingClientRect().top < innerHeight * 0.34) k = i; });
  if (toc._k === k) return; toc._k = k;
  let y = 0;
  toc.querySelectorAll('a').forEach((a, i) => { if (i === k) { a.setAttribute('aria-current', 'true'); y = (a.closest('.toc-row') || a).offsetTop; toc.style.setProperty('--tk', y + 'px'); } else a.removeAttribute('aria-current'); });
  toc.parentNode.scrollTop = y && toc.offsetTop + y - toc.parentNode.clientHeight / 2;   // (contents longer than the screen go along)
  toc.classList.toggle('at', k >= 0);
}
// on a phone and a tablet, the one floating button (1502/app-float.js): the part being read, which opens the contents — or 맨 위로
addEventListener('load', async () => {
  if (!matchMedia('(pointer: coarse)').matches) return;
  const m = await import('/1502/app-float.js').catch(() => null); if (!m) return;
  const fab = m.float(document.body, document.scrollingElement, {
    up: () => !!shownId, text: () => app.querySelector('.a-body'),
    parts: () => (app.querySelector('.log-toc') ? [...app.querySelectorAll('.a-body h2.b-h')].map((el) => ({ el, name: el.textContent.trim() })) : []),
    open: (b, now) => {
      const s = sheet(`<div class="mo-body parts"><button type="button">맨 위로</button>${[...app.querySelectorAll('.log-toc a')].map((a) => `<button type="button" data-to="${a.hash}"${now && a.hash === '#' + now.el.id ? ' aria-current="true"' : ''}>${a.innerHTML}</button>`).join('')}</div>`, 'months');
      s.el.setAttribute('aria-label', '목차');
      s.el.querySelector('[aria-current]')?.scrollIntoView({ block: 'center' });
      s.el.addEventListener('click', (e) => {
        const x = e.target.closest('button'); if (!x) return;
        s.close();
        if (!x.dataset.to) { m.toTop(document.scrollingElement); return; }
        partGo(x.dataset.to);
        fab.hold(sectionTarget(x.dataset.to));
      });
    },
  });
}, { once: true });
function refreshReadOn() {
  const post = shownId && seen.get(shownId); if (!post) return;
  const html = readOn(post).trim(), old = app.querySelector('.readon');
  if (old && old.outerHTML.replace(/\s+/g, '') === html.replace(/\s+/g, '')) return;
  const t = document.createElement('div'); t.innerHTML = html; const sec = t.firstElementChild;
  releaseCards();
  if (old) { if (sec) old.replaceWith(sec); else old.remove(); } else if (sec) { const row = app.querySelector('.owner-row'); if (!row) return; row.before(sec); }
  if (sec) { fitTitles(sec); wireReadOn(sec); }
}
// a post's entry put where the server's list has it: newest date first, and among one day's the newest made first (an edit
// that keeps its date keeps its place); the list asked for again afterwards puts right anything else
function placeEntry(e) {
  const at = posts.findIndex((x) => x.id === e.id), old = at >= 0 ? posts[at] : null, rest = posts.filter((x) => x.id !== e.id);
  let k = old && old.date === e.date ? at : rest.findIndex((x) => (x.date || '') <= (e.date || ''));
  if (k < 0) k = rest.length;
  rest.splice(k, 0, e); posts = rest;
}
// (the owner's list kept for this tab, after a change made here)
function keepListO() {
  ++listSequence;
  // A previous public list can contain a now-private or removed excerpt.
  try { localStorage.removeItem('log:list'); } catch (_) {}
  if (token && owner && ownerExp) { try { sessionStorage.setItem('log:list:o', JSON.stringify({ exp: ownerExp, posts })); } catch (e) { /* ignore */ } } }
function back() { const st = history.state || {}; if (st.inner && st.d !== 0) goBack(st.d || 1); else go('./', true); }

// 글 끝 이어 읽기 (A2, A3): the post's category, five of its posts around this one (this one marked), the way to all of them,
// and the posts before and after it in the whole Log. Private posts are in the list only for the owner, as everywhere
function readOn(post) {
  const i = posts.findIndex((x) => x.id === post.id);
  if (i < 0) return '';
  const inCat = post.cat ? posts.filter((x) => x.cat === post.cat) : [];
  const pool = inCat.length > 1 ? inCat : posts, k = pool.findIndex((x) => x.id === post.id);
  // (in a category, the five around this one; with none, the newest five: 최근 글)
  const from = pool === inCat ? Math.max(0, Math.min(k - 2, pool.length - 5)) : 0, five = pool.slice(from, from + 5);
  const item = (x) => {
    const me = x.id === post.id;
    const k = x.cover, mine = k && (had.has(imgUrl(k)) ? 'had' : String(post.body || '').includes('img:' + k) ? 'body' : '');
    const inner = `<span class="ml-pic${k ? '' : ' none'}">${k ? `<img ${mine === 'had' ? `src="${imgUrl(k)}"` : mine ? `data-k="${esc(k)}"` : `src="${smallUrl(k)}"`} alt="" loading="lazy" decoding="async">` : x.locked ? ICON.lock : ICON.text}</span>` +
      `<span class="ml-tx"><span class="ml-t">${phrases(x.title)}</span><span class="ml-m">${me ? '<span class="now">지금 읽는 글</span>' : ''}<span>${showDate(x.date)}</span>${x.private ? `<span class="lk">${ICON.lock}<span class="vh">비공개</span></span>` : ''}</span></span>`;
    return `<li>${me ? `<span class="ml-a me" aria-current="page">${inner}</span>` : `<a class="ml-a" href="?p=${esc(x.id)}" data-go data-id="${esc(x.id)}">${inner}</a>`}</li>`;
  };
  const older = posts[i + 1], newer = posts[i - 1];
  const pn = (x, cls, label) => x ? `<a class="pn-a ${cls}" href="?p=${esc(x.id)}" data-go data-id="${esc(x.id)}"><span class="pn-l">${cls === 'prev' ? ICON.prev : ''}${label}${cls === 'next' ? ICON.next : ''}</span><span class="pn-t">${phrases(x.title)}</span></a>` : '';
  return `<section class="readon" aria-labelledby="ro-h">
    ${pool.length > 1 ? `<h2 class="ro-h" id="ro-h">${pool === inCat ? `‘${esc(post.cat)}’의 다른 글` : '최근 글'}</h2><ol class="mlist">${five.map(item).join('')}</ol>` : '<h2 class="vh" id="ro-h">이어 읽기</h2>'}
    ${pool === inCat ? `<a class="ro-all" href="${esc(listUrl({ c: post.cat }))}" data-allc="${esc(post.cat)}">‘${esc(post.cat)}’ 전체 보기<span class="ro-n">${inCat.length}</span>${ICON.chev}</a>` : ''}
    ${older || newer ? `<nav class="pn" aria-label="이전 글과 다음 글">${pn(older, 'prev', '이전 글')}${pn(newer, 'next', '다음 글')}</nav>` : ''}
  </section>`;
}

// 공유 (A4): the phone's own sharing where there is one, else the post's address copied. Never on a private post
async function share(post) {
  if (post.private || !/^[a-z0-9]{10}$/.test(post.id)) return;
  const url = shareCards ? API + '/log/share/' + post.id : 'https://0128.kr/log/?p=' + encodeURIComponent(post.id);
  // (Windows Chrome has navigator.share too, but there the link is copied: A4)
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ title: post.title, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
  }
  return copyAddress(url);
}
function copySection(post,id) {
  if (post.private || post.id !== shownId || !sectionTarget('#'+id)) return;
  return copyAddress('https://0128.kr/log/?p=' + encodeURIComponent(post.id) + '#' + id);
}
async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const field = document.createElement('textarea');
    field.value = text;
    field.readOnly = true;
    field.style.cssText = 'position:fixed;top:0;opacity:0';
    document.body.append(field);
    field.select();
    try { return document.execCommand('copy'); }
    catch { return false; }
    finally { field.remove(); }
  }
}
async function copyAddress(url) {
  toast(await copyText(url) ? '링크를 복사했어요' : '링크를 복사하지 못했어요');
}

let vw = null;
function wireViewer(post) {
  trays(app, (imgs, i) => openViewer(imgs, i));
  const imgs = [...app.querySelectorAll('.a-body figure img')];
  imgs.forEach((im, i) => {
    im.tabIndex = 0; im.setAttribute('role', 'button'); im.setAttribute('aria-label', (im.alt ? im.alt + ' · ' : '') + '사진 크게 보기');
    im.addEventListener('click', () => openViewer(imgs, i));
    // (a mouse pressed on one shown small: its whole picture asked for now, to be there as the viewer opens. Never on a touch,
    // which may be the start of a scroll)
    im.addEventListener('pointerdown', (e) => { const w = wholeOf(im); if (e.pointerType === 'mouse' && !e.button && w !== im.currentSrc && !had.has(w) && !im._w) { im._w = new Image(); im._w.src = w; } });
    im.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openViewer(imgs, i); } });
  });
}
function openViewer(imgs, start, again) {
  if (vw) return;
  // (the whole picture, whichever of the two the post shows)
  // (a pile is seen by itself, as it is counted there; which one, kept with the browser's entry: vg)
  const pile = imgs[start].closest('.tray'), vg = pile ? [...app.querySelectorAll('.tray')].indexOf(pile) : -1;
  const N = imgs.length, items = imgs.map((im) => ({ src: wholeOf(im) || im.currentSrc || im.src, cap: im.alt || '' }));
  const el = document.createElement('div'); el.className = 'viewer'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', '사진 크게 보기');
  el.innerHTML = `<div class="vw-top"><span class="vw-n" aria-live="polite"></span><button class="vw-x" type="button" aria-label="닫기">${ICON.x}</button></div>
    <div class="vw-stage"><div class="vw-track">${items.map((x) => `<div class="vw-slide"><img class="vw-img" alt="${esc(x.cap)}" decoding="async" draggable="false"></div>`).join('')}</div>
    ${N > 1 ? `<button class="vw-nav vw-prev" type="button" aria-label="이전 사진">${ICON.prev}</button><button class="vw-nav vw-next" type="button" aria-label="다음 사진">${ICON.next}</button>` : ''}</div>
    <p class="vw-cap"></p>`;
  document.body.append(el);
  const track = el.querySelector('.vw-track'), nEl = el.querySelector('.vw-n'), cap = el.querySelector('.vw-cap'), slides = [...el.querySelectorAll('.vw-slide')], stage = el.querySelector('.vw-stage');
  const prevOverflow = document.body.style.overflow; document.body.style.overflow = 'hidden';
  let i = start;
  // 확대 (A1: two fingers, or two taps; on a PC a double click, or Ctrl and the wheel): while large, a drag moves the picture
  // within its edges; another picture, or two taps again, brings it back to fit
  let z = { s: 1, x: 0, y: 0 };
  const zImg = () => slides[i].querySelector('img');
  const zMid = () => { const r = stage.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  const zClamp = () => {
    const im = zImg(), mx = Math.max(0, (im.offsetWidth * z.s - stage.clientWidth) / 2), my = Math.max(0, (im.offsetHeight * z.s - stage.clientHeight) / 2);
    z.x = Math.max(-mx, Math.min(mx, z.x)); z.y = Math.max(-my, Math.min(my, z.y));
  };
  const zSet = (anim) => { const im = zImg(); im.style.transition = anim ? 'transform .3s var(--ease)' : 'none'; im.style.transform = z.s > 1.001 ? `translate3d(${z.x}px, ${z.y}px, 0) scale(${z.s})` : ''; el.classList.toggle('zoomed', z.s > 1.001); };
  const zTo = (s2, px, py, anim) => {   // (the point under (px, py) stays under it)
    const [cx, cy] = zMid(), qx = (px - cx - z.x) / z.s, qy = (py - cy - z.y) / z.s;
    z.s = Math.max(1, Math.min(5, s2)); z.x = px - cx - z.s * qx; z.y = py - cy - z.s * qy;
    if (z.s <= 1.001) z = { s: 1, x: 0, y: 0 };
    zClamp(); zSet(anim);
  };
  const zReset = (anim) => { if (z.s === 1 && !z.x && !z.y) return; z = { s: 1, x: 0, y: 0 }; zSet(anim); };
  // (two taps: large enough that the picture fills the screen the other way, at least twice)
  const zToggle = (px, py) => { if (z.s > 1.001) { z = { s: 1, x: 0, y: 0 }; zSet(true); return; } const im = zImg(); zTo(Math.min(4, Math.max(2, stage.clientWidth / im.offsetWidth, stage.clientHeight / im.offsetHeight)), px, py, true); };
  // (the small one the post shows stands in, where the browser has it and it stands exactly as large as the whole one will —
  // fitted into the screen, both of them; the whole one put in once it is ready)
  const load = (k) => {
    const im = slides[k] && slides[k].querySelector('img'); if (!im || im.dataset.k) return;
    im.dataset.k = '1'; const it = items[k], lo = imgs[k] && imgs[k].complete ? imgs[k].currentSrc : '';
    if (lo && lo !== it.src && !had.has(it.src)) {
      const sm = new Image(); sm.src = lo;
      const cs = getComputedStyle(slides[k]), bw = slides[k].clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), bh = slides[k].clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
      if (sm.complete && sm.naturalWidth && (sm.naturalWidth >= bw || sm.naturalHeight >= bh)) {
        im.src = lo; const big = new Image(); big.src = it.src;
        const swap = () => { if (im.isConnected) im.src = it.src; };
        (big.decode ? big.decode() : Promise.reject()).then(swap, swap); return;
      }
    }
    im.src = it.src;
  };
  const show = (k, anim = true) => {
    k = Math.max(0, Math.min(N - 1, k)); if (k !== i) zReset(false);
    i = k; [i - 1, i, i + 1].forEach(load);
    track.style.transition = anim ? '' : 'none'; track.style.transform = `translate3d(${-i * 100}%, 0, 0)`;
    nEl.textContent = N > 1 ? `${i + 1} / ${N}` : ''; cap.textContent = items[i].cap; cap.classList.toggle('none', !items[i].cap);
    const p = el.querySelector('.vw-prev'), n = el.querySelector('.vw-next'); if (p) { p.disabled = i === 0; n.disabled = i === N - 1; }
    if (history.state && history.state.viewer && history.state.vi !== i) history.replaceState({ ...history.state, vi: i }, '');
  };
  // (opened again by the browser's forward, the entry is already there)
  if (!again) history.pushState({ ...(history.state || {}), y: window.scrollY, viewer: 1, vi: start, vg, i: ++hereAt }, '');
  show(start, false);
  requestAnimationFrame(() => el.classList.add('on'));
  const was = imgs[start];
  const key = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); show(i - 1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); show(i + 1); }
    else if (e.key === 'Tab') { const f = [...el.querySelectorAll('button:not([disabled])')]; const a = f.indexOf(document.activeElement); if (e.shiftKey ? a <= 0 : a === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); } }
  };
  document.addEventListener('keydown', key);
  let closing = false;   // (a second close in the same moment would go back a second time, off the post)
  const close = () => { if (closing) return; closing = true; if (history.state && history.state.viewer) history.back(); else finish(); };   // (back closes it: popstate calls finish)
  const finish = () => {
    if (!vw) return; vw = null; closing = true;
    document.removeEventListener('keydown', key); document.body.style.overflow = prevOverflow;
    el.classList.remove('on'); el.classList.add('off'); setTimeout(() => el.remove(), 320);
    // (the post under it follows to the picture last seen)
    if (pile) { pile._go(i); return; }
    const at = imgs[i]; if (at && i !== start) at.scrollIntoView({ block: 'center' });
    (at || was).focus({ preventScroll: true });
  };
  vw = { finish };
  el.querySelector('.vw-x').addEventListener('click', close);
  if (N > 1) { el.querySelector('.vw-prev').addEventListener('click', () => show(i - 1)); el.querySelector('.vw-next').addEventListener('click', () => show(i + 1)); }
  // a tap on the white around the picture closes, as on a phone's photos; a drag moves it; two fingers make it larger
  const pts = new Map();
  let d = null, pinch = null, tap = null;
  const two = () => { const [a, b] = [...pts.values()]; return { dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }; };
  const unDrag = () => { if (!d) return; if (d.axis === 'x') show(i); if (d.axis === 'y') { slides[i].style.transition = ''; slides[i].style.transform = ''; el.style.removeProperty('--fade'); } d = null; };
  stage.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.target.closest('button')) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2) { unDrag(); tap = null; const t = two(); pinch = { d0: t.dist, s0: z.s, mx: t.mx, my: t.my }; return; }
    if (pts.size > 2) return;
    d = { x: e.clientX, y: e.clientY, dx: 0, dy: 0, axis: '', id: e.pointerId, t: Date.now(), pan: z.s > 1.001, x0: z.x, y0: z.y };
  });
  stage.addEventListener('pointermove', (e) => {
    if (pts.has(e.pointerId)) pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch) {
      if (pts.size < 2) return;
      const t = two(), [cx, cy] = zMid(), qx = (pinch.mx - cx - z.x) / z.s, qy = (pinch.my - cy - z.y) / z.s;
      z.s = Math.max(1, Math.min(5, pinch.s0 * t.dist / pinch.d0)); z.x = t.mx - cx - z.s * qx; z.y = t.my - cy - z.s * qy; pinch.mx = t.mx; pinch.my = t.my;
      zClamp(); zSet(false); return;
    }
    if (!d || e.pointerId !== d.id) return;
    d.dx = e.clientX - d.x; d.dy = e.clientY - d.y;
    if (!d.axis && Math.hypot(d.dx, d.dy) > 8) { d.axis = d.pan ? 'pan' : Math.abs(d.dx) > Math.abs(d.dy) ? 'x' : 'y'; try { stage.setPointerCapture(d.id); } catch (er) { /* ignore */ } }
    if (d.axis === 'pan') { z.x = d.x0 + d.dx; z.y = d.y0 + d.dy; zClamp(); zSet(false); }
    else if (d.axis === 'x') { const edge = (i === 0 && d.dx > 0) || (i === N - 1 && d.dx < 0) ? 0.3 : 1; track.style.transition = 'none'; track.style.transform = `translate3d(calc(${-i * 100}% + ${d.dx * edge}px), 0, 0)`; }
    else if (d.axis === 'y' && d.dy > 0) { const k = Math.min(1, d.dy / 400); slides[i].style.transition = 'none'; slides[i].style.transform = `translate3d(0, ${d.dy}px, 0) scale(${1 - k * 0.2})`; el.style.setProperty('--fade', 1 - k * 0.8); }
  });
  const up = (e) => {
    const had = pts.delete(e.pointerId);
    if (pinch) { if (pts.size < 2) { pinch = null; if (z.s < 1.05) zReset(true); } return; }   // (the finger left after two lifts with nothing more)
    if (!had || !d || e.pointerId !== d.id) return;
    const { dx, dy, axis, t } = d; d = null; const fast = Date.now() - t < 280;
    if (axis === 'pan' || axis === 'none') return;
    if (axis === 'x') { const w = stage.clientWidth; show(dx < -(fast ? 30 : w * 0.18) ? i + 1 : dx > (fast ? 30 : w * 0.18) ? i - 1 : i); return; }
    slides[i].style.transition = '';
    if (axis === 'y') { if (dy > (fast ? 60 : 120)) { el.classList.add('drop'); close(); return; } slides[i].style.transform = ''; el.style.removeProperty('--fade'); return; }
    // a tap: two on the picture make it larger (or fit again); one on the white around it closes
    const now = Date.now(), onImg = !!e.target.closest('.vw-img');
    if (onImg && tap && now - tap.t < 320 && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 32) { tap = null; zToggle(e.clientX, e.clientY); return; }
    tap = { t: now, x: e.clientX, y: e.clientY };
    if (!onImg && z.s <= 1.001) close();
  };
  stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', (e) => { if (d && e.pointerId === d.id) d.axis = d.axis || 'none'; up(e); });
  stage.addEventListener('wheel', (e) => { if (!e.ctrlKey) return; e.preventDefault(); zTo(z.s * Math.exp(-e.deltaY / 200), e.clientX, e.clientY, false); }, { passive: false });
  setTimeout(() => el.querySelector('.vw-x').focus({ preventScroll: true }), 30);
}
// (the browser's forward onto a picture's entry, or a reload there: the picture opens again)
function viewerAgain() {
  const st = history.state || {};
  if (!vw && st.viewer && params().p && params().p === shownId) {
    const pile = st.vg >= 0 ? app.querySelectorAll('.tray')[st.vg] : null;
    const imgs = [...(pile || app).querySelectorAll(pile ? '.sl img' : '.a-body figure img')];
    if (imgs.length) { openViewer(imgs, Math.max(0, Math.min(imgs.length - 1, st.vi || 0)), true); return true; }
  }
  return false;
}
// ---------- 사진 묶음: photographs of one height, each in its own shape, the next ones showing past the right edge of the one in
// front. One number, pos, says how they all stand (2 = the third in front, 2.4 = on the way to the fourth): the finger moves it, a
// spring takes it from wherever the finger left it, so nothing ever jumps ----------
const still = matchMedia('(prefers-reduced-motion: reduce)');
function trays(root, open) { root.querySelectorAll('.tray').forEach((el) => { if (!el._go) tray(el, open); }); }   // (open: what a tap on the one in front does; without it, the next)
function tray(el, open) {
  const all = (s) => [...el.querySelectorAll(s)], stage = el.querySelector('.tr-stage'), hit = el.querySelector('.tr-hit'), num = el.querySelector('.tr-n'), caps = all('.tr-caps span'), [kp, kn] = all('.tr-keys button');
  const sl = all('.sl').map((e) => ({ e, im: e.querySelector('img'), sh: e.querySelector('.sh'), vis: true })), N = sl.length, off = new AbortController(), on = { signal: off.signal };
  let i = 0, pos = 0, v = 0, raf = 0, to = 0, last = 0, W = 0, H = 0, d = null, eat = false, lay = [];
  const ar = sl.map(() => 1.5), SC = [1, .9, .81, .74], FOG = [0, .2, .42, .62];   // (3:2 until a picture's own shape is known)
  const name = (n) => sl[n].im.alt || '사진';
  el.setAttribute('role', 'group'); el.setAttribute('aria-roledescription', '사진 묶음'); el.setAttribute('aria-label', `사진 ${N}장`);
  // where everyone stands with photograph f in front: [x, scale, veil, opacity] for each; the whole group is centred
  function stand(f) {
    const pk = W < 560 ? 22 : 44, out = []; let right = ar[f] * H;
    for (let n = 0; n < N; n++) {
      const q = n - f, w = ar[n] * H;
      if (q < 0) { out.push([-w * .42, 1, 0, 0]); continue; }
      if (q > 3) { out.push([right - w * SC[3], SC[3], .8, 0]); continue; }
      const sw = w * SC[q]; let x = 0;
      if (q) { x = Math.max(right + pk * (1 - (q - 1) * .22) - sw, q * pk * .8); if (x + sw > W) x = W - sw; right = Math.max(right, x + sw); }
      out.push([x, SC[q], FOG[q], 1]);
    }
    const off = Math.max(0, (W - right) / 2); out.forEach((o, n) => { if (n >= f) o[0] += off; });
    return out;
  }
  function paint() {
    if (!lay.length) return;
    const p = Math.max(0, Math.min(N - 1, pos)), a = Math.floor(p), t = p - a, A = lay[a], B = lay[Math.min(N - 1, a + 1)], give = (p - pos) * W * .5;
    for (let n = 0; n < N; n++) {
      const s = sl[n], m = (k) => A[n][k] + (B[n][k] - A[n][k]) * t, gone = n === a ? t : 0, o = n < a ? 0 : gone ? Math.max(0, Math.min(1, (.86 - gone) * 1.7)) : m(3), vis = o > .004;
      if (vis !== s.vis) { s.vis = vis; s.e.hidden = !vis; }
      if (!vis) continue;
      s.e.style.transform = `translate3d(${(m(0) + give).toFixed(2)}px,0,0) scale(${m(1).toFixed(5)})`; s.e.style.opacity = o.toFixed(3); s.sh.style.opacity = m(2).toFixed(3);
    }
  }
  function size() {
    const w = stage.clientWidth; if (!w) return; W = w;
    const room = W - (N > 1 ? (W < 560 ? 40 : 78) : 0), widest = Math.max(...ar);
    H = Math.round(Math.min(room / Math.max(widest, 1), Math.max(240, innerHeight * .62), 520));
    stage.style.height = H + 'px'; sl.forEach((s, n) => { s.e.style.width = (ar[n] * H).toFixed(2) + 'px'; }); lay = sl.map((_, f) => stand(f)); aim(); paint();
  }
  const aim = () => { if (lay[i]) { hit.style.left = lay[i][i][0] + 'px'; hit.style.width = ar[i] * H + 'px'; } };
  function mark(speak) {   // (the count, the caption and the keys follow the slide it is going to)
    num.innerHTML = `<b>${i + 1}</b> / ${N}`; caps.forEach((c, n) => { c.classList.toggle('on', n === i); c.setAttribute('aria-hidden', n !== i); }); aim();
    kp.setAttribute('aria-disabled', i === 0); kn.setAttribute('aria-disabled', i === N - 1);
    hit.setAttribute('aria-label', `${name(i)}, ${N}장 중 ${i + 1}번째${open ? ' · 사진 크게 보기' : ''}`);
    if (speak) say(`${i + 1} / ${N}, ${name(i)}`);
  }
  function tick(t) {
    const h = Math.min(.034, (t - last) / 1000 || .016); last = t;
    // (a critically damped spring: quick, and never past the slide it goes to)
    const w = 15.5, x = pos - to, e = Math.exp(-w * h), c = v + w * x; pos = to + (x + c * h) * e; v = (v - w * c * h) * e;
    if (Math.abs(pos - to) < .0015 && Math.abs(v) < .02) { pos = to; v = 0; raf = 0; paint(); return; }
    paint(); raf = requestAnimationFrame(tick);
  }
  const stop = () => { if (raf) cancelAnimationFrame(raf); raf = 0; };
  function go(k, speak) {
    k = Math.max(0, Math.min(N - 1, k)); const was = i; i = to = k; if (k !== was) mark(speak);
    if (still.matches) { stop(); pos = to; v = 0; paint(); return; }
    // (from far off, only the last two are seen to turn)
    if (Math.abs(pos - to) > 2) pos = to + Math.sign(pos - to) * 2;
    if (!raf && pos !== to) { last = performance.now(); raf = requestAnimationFrame(tick); }
  }
  // (gone from the page: its ears on the window go with it)
  const here = () => { if (el.isConnected) return true; off.abort(); ro.disconnect(); stop(); return false; };
  const ro = new ResizeObserver(() => { if (here()) size(); }); ro.observe(stage);
  addEventListener('resize', () => { if (here()) size(); }, on);
  sl.forEach((s, n) => { const set = () => { const a = s.im.naturalWidth / s.im.naturalHeight; if (a && Math.abs(a - ar[n]) > .002) { ar[n] = Math.max(.4, Math.min(3, a)); size(); } }; if (s.im.complete && s.im.naturalWidth) set(); else s.im.addEventListener('load', set); });

  // the finger, the mouse, the pen: a sideways move is ours, an upright one stays the page's
  stage.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    if (d) { if (e.pointerId !== d.id) { const o = d; d = null; el.classList.remove('drag'); eat = true; if (o.on) go(o.from, false); else go(i, false); } return; }   // (a second finger: the page is being made larger)
    eat = false; const moving = !!raf; stop(); v = 0;
    d = { id: e.pointerId, x: e.clientX, y: e.clientY, on: false, from: i, p0: pos, caught: moving && Math.abs(pos - to) > .02, h: [[e.timeStamp, e.clientX]] };
  });
  addEventListener('pointermove', (e) => {
    if (!d || e.pointerId !== d.id || !here()) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.on) { if (Math.hypot(dx, dy) < 6) return; if (Math.abs(dy) > Math.abs(dx)) { if (e.pointerType === 'mouse') { d.id = -1; eat = true; } return; }
      d.on = true; eat = true; d.x = e.clientX; el.classList.add('drag'); try { stage.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ } return; }
    d.h.push([e.timeStamp, e.clientX]); if (d.h.length > 12) d.h.shift();
    if (still.matches) return;
    let p = d.p0 - (e.clientX - d.x) / (W * .72);
    if (p < 0) p = -(1 - 1 / (1 - p * 1.6)) * .16; if (p > N - 1) p = N - 1 + (1 - 1 / (1 + (p - N + 1) * 1.6)) * .3;   // (at either end it gives a little, and no more)
    pos = Math.max(d.from - 1, Math.min(d.from + 1, p)); if (!raf) raf = requestAnimationFrame(() => { raf = 0; paint(); });
  }, on);
  const up = (e, off) => {
    if (!d || (e.pointerId !== d.id && d.id !== -1)) return; const o = d; d = null; el.classList.remove('drag');
    if (raf) { stop(); paint(); }
    if (!o.on) { if (o.caught) { eat = true; } go(i, false); return; }
    const h = o.h.filter((x) => e.timeStamp - x[0] < 90), a = h[0], b = h[h.length - 1], sp = h.length > 1 && b[0] > a[0] ? (b[1] - a[1]) / (b[0] - a[0]) * 1000 : 0;   // (px a second)
    const dx = e.clientX - o.x;
    if (still.matches) { if (!off && Math.abs(dx) > 36) go(o.from - Math.sign(dx), true); return; }
    v = Math.max(-9, Math.min(9, -sp / (W * .72)));
    const lead = pos + v * .16 - o.from; go(off ? Math.round(pos) : o.from + (lead > .32 ? 1 : lead < -.32 ? -1 : 0), true);
  };
  addEventListener('pointerup', (e) => { if (here()) up(e); }, on); addEventListener('pointercancel', (e) => { if (here()) up(e, true); }, on);
  el.addEventListener('dragstart', (e) => e.preventDefault());
  // (사진 크게 보기 left at another of them: that one in front, at once)
  el._go = (j) => { stop(); if (j !== i) { i = to = j; mark(false); } pos = to; v = 0; paint(); hit.focus({ preventScroll: true }); };
  stage.addEventListener('click', (e) => { if (eat && e.detail) { eat = false; return; } if (e.target === hit && open) open(sl.map((s) => s.im), i); else if (i < N - 1) go(i + 1, true); });   // (a tap on the ones behind brings the next)
  kp.addEventListener('click', () => go(i - 1, true)); kn.addEventListener('click', () => go(i + 1, true));
  el.addEventListener('keydown', (e) => { if (e.altKey || e.ctrlKey || e.metaKey) return; const k = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: N - 1 }[e.key]; if (k == null) return; e.preventDefault(); go(k, true); });
  // a trackpad's sideways push: one slide a push
  let wx = 0, wt = 0, wl = false; stage.addEventListener('wheel', (e) => { if (e.ctrlKey || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return; e.preventDefault(); clearTimeout(wt); wt = setTimeout(() => { wx = 0; wl = false; }, 130); if (wl) return; wx += e.deltaX; if (Math.abs(wx) > 34) { wl = true; go(i + Math.sign(wx), true); } }, { passive: false });
  mark(false); size();
}

function wireBack() { const b = app.querySelector('.back2'); if (b) b.addEventListener('click', (ev) => { if (ev.metaKey || ev.ctrlKey || ev.shiftKey) return; ev.preventDefault(); back(); }); }

let returning = false, shownId = '';   // (the post now on the page, if one is)
// Keep a visible card anchored when the public list refreshes in the background.
// Sample the visible card when the refreshed list arrives, never when a
// request goes out. Preserve any newer scroll, and never grab keyboard focus.
function refreshVisibleList() {
  const y = window.scrollY, active = document.activeElement;
  const links = [...app.querySelectorAll('.card > a')];
  const focused = links.includes(active) ? active.dataset.id : null;
  const start = Math.min(innerHeight / 3, Math.max(0, bar.getBoundingClientRect().bottom));
  const visible = link => {
    const r = link.getBoundingClientRect();
    return r.bottom > start && r.top < innerHeight;
  };
  const first = y > 0 && (focused && visible(active) ? active : links.find(visible));
  const pin = first && { id: first.dataset.id, top: first.getBoundingClientRect().top };
  listPage();
  const next = [...app.querySelectorAll('.card > a')];
  const restored = pin && next.find(link=>link.dataset.id===pin.id);
  window.scrollTo(0,restored ? window.scrollY + restored.getBoundingClientRect().top - pin.top : y);
  if (focused && (document.activeElement===document.body || !document.activeElement)) {
    next.find(link=>link.dataset.id===focused)?.focus({preventScroll:true});
  }
}

async function route() {
  stopSection?.();
  stopReading();
  clearTimeout(qT);
  const back = returning; returning = false;
  const { p } = params();
  if (p) {
    publishMeta(null); await postPage(p, back);
    if (back && shownId === p && params().p === p && !vw && Number.isFinite(history.state?.y)) restoreReader(history.state.place, history.state.y);
    return;
  }
  if (listErr && !loaded) return loadFail();
  listPage();
  if (back) {
    const { anchor, y } = history.state || {};
    const link = anchor && [...app.querySelectorAll('.card > a')].find((a) => a.dataset.id === anchor.id);
    if (link) {
      const top = link.getBoundingClientRect().top + window.scrollY;
      window.scrollTo(0, top - anchor.ratio * innerHeight);
      link.focus({ preventScroll: true });
    } else window.scrollTo(0, y || 0);
  }
  // (a list shown from memory more than a minute after it was asked for: asked again behind it, drawn again only if changed)
  if (listAt && Date.now() - listAt > 60e3) {
    listAt = Date.now();
    loadList().then((ch) => { if (ch && !params().p && !document.querySelector('.sheet')) refreshVisibleList(); }).catch(() => {});
  }
}

// ---------- the owner's sheets ----------
// Back closes the one on top as its 닫기 does (the editor asks first). On Android the browser hands Back over (CloseWatcher)
// and the history is not touched; elsewhere the step back within the Log is taken back again (popstate, below)
const topSheet = () => [...document.querySelectorAll('.sheet:not([data-shut])')].pop();
function closeTop() { const t = topSheet(); if (t) t.back(); return !!t; }
let watcher = null;
function watchBack() {
  if (!topSheet()) { if (watcher) watcher.destroy(); watcher = null; return; }
  if (watcher || !window.CloseWatcher) return;
  try { watcher = new CloseWatcher(); } catch (e) { return; }
  watcher.onclose = () => { watcher = null; closeTop(); watchBack(); };
}
function sheet(html, cls = '') {
  const scrim = document.createElement('div'); scrim.className = 'scrim';
  const sh = document.createElement('div'); sh.className = 'sheet ' + cls; sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-modal', 'true'); sh.innerHTML = html;
  document.body.append(scrim, sh);
  const prev = document.body.style.overflow; document.body.style.overflow = 'hidden';
  requestAnimationFrame(() => { scrim.classList.add('on'); sh.classList.add('on'); });
  const api = { el: sh, close: null, onclose: null, onesc: null };
  // (the focus goes back to what opened it, or to what has taken its place, by its id, when the page under was built again)
  const from = document.activeElement && document.activeElement !== document.body ? document.activeElement : null, fromId = from && from.id;
  let shut = false;
  const close = () => {
    if (shut) return; shut = true; sh.dataset.shut = '1'; watchBack();
    if (api.onclose) api.onclose(); scrim.classList.remove('on'); sh.classList.remove('on'); document.body.style.overflow = prev; setTimeout(() => { scrim.remove(); sh.remove(); }, 450); document.removeEventListener('keydown', key);
    const back = from && from.isConnected ? from : fromId ? document.getElementById(fromId) : null;
    if (back && sh.contains(document.activeElement || null) || back && (document.activeElement === document.body || !document.activeElement)) back.focus({ preventScroll: true });
  };
  // (Esc does what the sheet's own 닫기 does: the editor asks first, as its 닫기 does)
  // (Tab goes round the sheet's own controls, never out to the page under it; only the sheet on top does so)
  const key = (e) => {
    if (shut) return;
    if (e.key === 'Tab') {
      if ([...document.querySelectorAll('.sheet.on')].pop() !== sh) return;
      const all = [...sh.querySelectorAll('a[href], button, input, select, textarea, [contenteditable="true"], [tabindex]')]
        .filter((x) => !x.disabled && x.tabIndex >= 0 && !x.closest('[hidden], [inert]') && x.getClientRects().length && getComputedStyle(x).visibility !== 'hidden');
      if (!all.length) { e.preventDefault(); return; }
      const a = all[0], z = all[all.length - 1], at = document.activeElement, i = all.indexOf(at);
      if (e.shiftKey ? (at === a || i < 0) : (at === z || i < 0)) { e.preventDefault(); (e.shiftKey ? z : a).focus(); }
      return;
    }
    if (e.key !== 'Escape') return;
    if (topSheet() !== sh) return;   // (a sheet over this one — the password asked again while writing (12.13) — Esc is that one's)
    e.preventDefault(); sh.back();
  };
  sh.back = () => (api.onesc ? api.onesc() : close());
  document.addEventListener('keydown', key);
  scrim.addEventListener('click', () => sh.dataset.dirty ? null : close());
  api.close = close; watchBack();
  return api;
}

// The one question before something is lost: 취소 first, and closed in any way but its own button the answer is no; a second one
// is never put over it. (calm: nothing is lost by it)
let asking = false;
function ask(title, text, yes, calm) {
  if (asking) return Promise.resolve(false);
  asking = true;
  return new Promise((resolve) => {
    let ok = false;
    const s = sheet(`<div class="pin"><h2 id="ask-h">${esc(title)}</h2><p id="ask-p">${esc(text)}</p><div class="pin-btns"><button class="btn" type="button" data-x>취소</button><button class="btn ${calm ? 'primary' : 'danger'}" type="button" data-y>${esc(yes)}</button></div></div>`, 'ask');
    for (const [k, v] of [['role', 'alertdialog'], ['aria-labelledby', 'ask-h'], ['aria-describedby', 'ask-p']]) s.el.setAttribute(k, v);
    s.onclose = () => { asking = false; resolve(ok); };
    const [x, y] = s.el.querySelectorAll('button'), at = Date.now();
    x.addEventListener('click', () => s.close());
    y.addEventListener('click', () => { if (Date.now() - at < 600) return; ok = true; s.close(); });   // (the second tap of the double tap that opened it)
    s.el.addEventListener('keydown', (e) => { if (e.repeat) e.preventDefault(); });   // (a key still held from before answers nothing)
    x.focus({ preventScroll: true });
  });
}
const askGone = (post) => ask('영구 삭제', `${named(post.title)}글을 영구 삭제해요. 되돌릴 수 없어요.`, '영구 삭제');
const named = (title) => { const t = String(title || '').trim(); return t ? `‘${t.length > 40 ? t.slice(0, 40).trim() + '…' : t}’ ` : ''; };

// deleting (12.11, the owner): to the trash, kept three days, or gone for good, as the owner chooses
function askDelete(post) {
  return new Promise((resolve) => {
    let how = null;
    const s = sheet(`<div class="pick">${basket(0, true)}<h2>이 글을 어떻게 할까요?</h2><p class="pick-t">${tie(esc(post.title))}</p>
      <button class="choice rec" type="button" data-how="trash"><span class="tile">${ICON.bin}</span><span class="txt"><b>휴지통에 넣기</b><span>3일 안에 되살릴 수 있어요</span></span>${ICON.chev}</button>
      <button class="choice danger" type="button" data-how="purge"><span class="tile">${ICON.gone}</span><span class="txt"><b>영구 삭제</b><span>되돌릴 수 없어요</span></span>${ICON.chev}</button>
      <button class="linkbtn keep" type="button" data-x>그대로 둘게요</button></div>`, 'bin');
    s.onclose = () => resolve(how);
    s.el.querySelector('[data-x]').addEventListener('click', () => s.close());
    s.el.querySelectorAll('[data-how]').forEach((b) => b.addEventListener('click', () => { how = b.dataset.how; s.close(); }));
  });
}

// the password, asked for each 글쓰기, 수정, 삭제 and the trash (12.11, the owner): each time a fresh session
// (p: the post it is asked for — it comes back with the key, and is there when the sheet closes)
function askPass(what, p) {
  return new Promise((resolve) => {
    const s = sheet(`<form class="pin" autocomplete="off"><h2>${esc(what)}</h2>
      <input class="in" type="password" id="pw" autocomplete="current-password" maxlength="200" placeholder="비밀번호" aria-label="비밀번호" required>
      <p class="err" id="perr" aria-live="assertive"></p>
      <div class="pin-btns"><button class="btn" type="button" data-x>닫기</button><button class="btn primary" type="submit">확인</button></div></form>`, 'ask');
    const f = s.el.querySelector('form'), pw = s.el.querySelector('#pw'), perr = s.el.querySelector('#perr');
    let done = false;
    const end = (v) => { if (done) return; done = true; s.close(); resolve(v); };
    s.el.querySelector('[data-x]').addEventListener('click', () => end(false));
    s.onclose = () => { if (!done) { done = true; resolve(false); } };
    f.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const b = f.querySelector('[type=submit]'); b.disabled = true; b.setAttribute('aria-busy', 'true'); perr.textContent = '';
      try {
        const d = await call('/log/session', { method: 'POST', body: { password: pw.value, ...(p ? { p } : {}) } });
        setToken(d.token); ownerExp = Number(d.ttl) > 0 ? Date.now() + Number(d.ttl) : 0; owner = true;
        if (p && d.post && d.post.id === p) { try { keepPost(d.post); } catch (e) { /* (asked for then, as before) */ } }
        end(true);
        // (the private posts this key now shows, at once rather than at the next minute's refresh)
        setTimeout(() => loadList().then((ch) => { if (ch && !params().p && !document.querySelector('.sheet')) refreshVisibleList(); }).catch(() => {}), 450);
      } catch (e) {
        const d = e.data || {};
        pw.value = ''; pw.focus(); f.classList.remove('shake'); void f.offsetWidth; f.classList.add('shake');
        perr.textContent = e.status === 429 ? '잠시 잠겼어요. 잠시 뒤 다시 시도해 주세요' :   // (no clock time: none is shown anywhere)
          e.status === 401 ? `비밀번호가 달라요${d.left != null ? ' · ' + d.left + '번 남음' : ''}` : '확인하지 못했어요. 잠시 뒤 다시 해 주세요';
      }
      b.disabled = false; b.removeAttribute('aria-busy');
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
  return `<span class="dd ${cls}" title="${h > 24 ? Math.ceil(h / 24) + '일 뒤 지워져요' : '곧 지워져요'}"><svg viewBox="0 0 14 14" aria-hidden="true"><circle class="tr" cx="7" cy="7" r="5"/><circle class="ar" cx="7" cy="7" r="5" style="--f:${f}"/></svg>${label}</span>`;
}
const goneOn = (t) => { const d = new Date(t), n = new Date(); return d.toDateString() === n.toDateString() ? '오늘 지웠어요' : `${d.getMonth() + 1}월 ${d.getDate()}일에 지웠어요`; };
// a box that did not open (휴지통, 쪽지함): said so, with 다시 시도 in the sheet itself
function sayAgain(say, load) {
  say.innerHTML = '<p>불러오지 못했어요.</p><p class="say-again"><button class="btn" type="button">다시 시도</button></p>';
  say.querySelector('button').addEventListener('click', function () { if (this.disabled) return; this.disabled = true; load(); });
}
async function trashSheet() {
  const s = sheet(`<span class="grab" aria-hidden="true"></span><div class="bin-hero"><button class="xbtn" type="button" data-x aria-label="닫기">${ICON.x}</button>
    <span class="bin-art">${basket(0)}</span><h2>휴지통</h2><div class="bin-say"><p>불러오는 중…</p></div></div><div class="bin-body"></div>`, 'bin');
  s.el.querySelector('[data-x]').addEventListener('click', () => s.close());
  const art = s.el.querySelector('.bin-art'), say = s.el.querySelector('.bin-say'), body = s.el.querySelector('.bin-body');
  let shown = -1;
  async function load() {
    let d; try { d = await ownCall('휴지통', '/log/trash'); } catch (e) { sayAgain(say, load); return; }
    const list = d.posts.slice().sort((a, b) => a.until - b.until), n = list.length;
    if (n !== shown) { art.innerHTML = basket(n); if (shown >= 0) art.firstChild.classList.add('wob'); shown = n; }
    say.innerHTML = n ? '<p>3일이 지나면 비워져요.</p>' : '<p class="clean">비어 있어요</p>';
    body.innerHTML = n ? `<ul class="bin-list">${list.map((x) => `<li class="bin-it" data-id="${esc(x.id)}"><div class="bin-top"><div class="bin-tt"><b>${tie(esc(x.title))}</b><span>${goneOn(x.gone)}</span></div>${leftPill(x.until)}</div>
      <div class="bin-acts"><button class="btn quiet" type="button" data-d>영구 삭제</button><button class="btn soft" type="button" data-r>${ICON.undo}되살리기</button></div></li>`).join('')}</ul>` : '';
    body.querySelectorAll('.bin-it').forEach((li) => {
      const id = li.dataset.id, busy = (on) => li.querySelectorAll('button').forEach((b) => { b.disabled = on; });
      li.querySelector('[data-r]').addEventListener('click', async () => {
        busy(true);
        try {
          const d = await ownCall('휴지통', '/log/trash/' + id + '/restore', { method: 'POST' }); li.classList.add('up');
          if (d && d.entry) { placeEntry(plainPost(d.entry)); keepListO(); loadList().catch(() => {}); } else await loadList();
          if (!params().p) listPage(); toast('되살렸어요'); setTimeout(load, 380);
        }
        catch (e) { busy(false); if (e && e.status === 409) toast('같은 글이 이미 목록에 있어요'); else fail(e, null, '되살리지'); }
      });
      li.querySelector('[data-d]').addEventListener('click', async () => {
        if (!await askGone(list.find((x) => x.id === id))) return;
        busy(true);
        try { await ownCall('휴지통', '/log/trash/' + id, { method: 'DELETE' }); li.classList.add('gone'); toast('영구 삭제했어요'); setTimeout(load, 380); }
        catch (e) {
          busy(false); if (!(e && e.status === 409)) { fail(e, null, '지우지'); return; }
          toast('같은 글이 이미 목록에 있어요'); load(); loadList().then((changed) => { if (changed && !params().p) refreshVisibleList(); }).catch(() => {});   // (put back on another device)
        }
      });
    });
  }
  load();
}

// ---------- 쪽지 (12.11, the owner: "쪽지 보내는 것은 아무나 가능. 보는건 나만 가능") ----------
// anyone leaves the owner a note (from the list's foot, or from the end of a post: then the post goes with it, a public one
// only); the owner reads them in 쪽지함, behind the Log's password each time. A note's words, name and way to answer are the
// sender's own: they are only ever put on the page as text (textContent), never as HTML
let noteUnread = 0;   // (the owner's unread notes, as the list said; 0 for a reader)
const NOTE_MAX = 1000, NOTE_KEY = 'log:note:draft';
const cps = (s) => [...String(s || '')].length;   // (letters as the server counts them: an emoji is one)
// a small line-drawn envelope, open, holding as many letters as there are notes (clean, with a twinkle, when empty): the
// trash's basket's sibling, drawn with its lines and colours
function envelope(n, cls = '') {
  const letter = (c, rot, x, y) => `<g class="${c}"><g transform="rotate(${rot} ${x + 12} ${y + 30})"><path class="paper" d="M${x} ${y}h24v34h-24z"/><path class="ln" d="M${x + 5} ${y + 8}h14M${x + 5} ${y + 13}h14M${x + 5} ${y + 18}h9"/></g></g>`;
  const star = (c, x, y, r) => `<path class="spark ${c}" d="M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z"/>`;
  return `<svg class="basket envl${cls ? ' ' + cls : ''}" data-n="${Math.min(n, 3)}" viewBox="0 0 104 86" aria-hidden="true">
    <ellipse class="floor" cx="52" cy="80" rx="32" ry="3"/>
    <path class="body" d="M22 40H82V73.5Q82 77 78.5 77H25.5Q22 77 22 73.5Z"/><path class="flap" d="M22 40L52 17L82 40"/>
    ${letter('p1', -9, 30, 18)}${letter('p2', 8, 50, 14)}${letter('p3', 1, 40, 10)}
    ${cls === 'send' ? `<g class="drop">${letter('', -4, 40, 4)}</g>` : ''}
    <path class="front" d="M22 42L52 61L82 42V73.5Q82 77 78.5 77H25.5Q22 77 22 73.5Z"/><path class="fold" d="M23.5 75.5L45 57.5M80.5 75.5L59 57.5"/>
    <circle class="seal" cx="52" cy="61" r="3.6"/>${star('s1', 84, 18, 6)}${star('s2', 22, 24, 3.6)}</svg>`;
}
const ICON_MAIL = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5.5" width="17" height="13" rx="2.5"/><path d="M4.5 7.5l7.5 5.5 7.5-5.5"/></svg>';
const ICON_INBOX = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 13.5l2.1-6.6A2.2 2.2 0 0 1 8.2 5.3h7.6a2.2 2.2 0 0 1 2.1 1.6l2.1 6.6V18a1.7 1.7 0 0 1-1.7 1.7H5.7A1.7 1.7 0 0 1 4 18z"/><path d="M4 13.5h4.6l1.1 2.2h4.6l1.1-2.2H20"/></svg>';
const ICON_PLANE = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 3.5L3.6 10.4l6.5 2.9 2.9 6.6z"/><path d="M20.5 3.5L10.1 13.3"/></svg>';
const ICON_COPY = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><rect x="8.5" y="8.5" width="11" height="11" rx="2.2"/><path d="M15.5 8.5V6.2a1.7 1.7 0 0 0-1.7-1.7H6.2a1.7 1.7 0 0 0-1.7 1.7v7.6a1.7 1.7 0 0 0 1.7 1.7h2.3"/></svg>';
// the way in: a card with the envelope, where a reader sees it (the list's foot, a post's end)
const footEl = document.getElementById('foot');
function footCat() { if (footEl) footEl.classList.remove('has-note'); }   // (12.18: 쪽지 is gone, and the second cat with it)
// 쪽지 보내기 in the bar: wherever the page has no way in of its own (a post, a post not found, what did not come); never
// beside the list's tile or its card at the foot, so a screen always has exactly one. (On a link straight to a post the page
// shows it from its first moment: index.html sets 'nbar' before any of this runs.)
const noteBar = document.getElementById('note-bar');
if (noteBar) {
  const sync = () => document.documentElement.classList.toggle('nbar', !app.querySelector('#note-send'));
  if (typeof MutationObserver === 'function') new MutationObserver(sync).observe(app, { childList: true });
  noteBar.addEventListener('click', () => noteSheet(shownId ? keptPost(shownId) : null));
}
function askUnread() { /* (12.18: 쪽지 is gone: nothing to ask) */ }
const noteCta = (id) => `<button class="ncta" type="button" id="${id}" aria-haspopup="dialog"><span class="ncta-ic">${ICON_MAIL}</span><span class="ncta-t"><b>쪽지 보내기</b><span>안요환에게만 보여요</span></span>${ICON.chev}</button>`;
// (no number of notes is ever shown, the owner's own door to 쪽지함 included: that one waits shows only as the second cat)
function syncNoteBadge() { footCat(noteUnread > 0); }
function noteDraft() { try { const d = JSON.parse(sessionStorage.getItem(NOTE_KEY) || 'null'); return d && typeof d === 'object' ? d : {}; } catch (e) { return {}; } }
function noteDraftKeep(d) { try { if (d.body || d.name || d.reply) sessionStorage.setItem(NOTE_KEY, JSON.stringify(d)); else sessionStorage.removeItem(NOTE_KEY); } catch (e) { /* ignore */ } }
function noteErr(e) {
  const d = (e && e.data) || {};
  if (!e || !e.status) return '보내지 못했어요. 연결을 확인하고 다시 보내 주세요';
  if (e.status === 429) return '잠시 뒤에 다시 보내 주세요';
  if (e.status === 413) return '내용이 너무 길어요';
  if (e.status === 400 && d.error === 'too_long') return d.field === 'name' ? '이름이 너무 길어요' : d.field === 'reply' ? '답장 받을 곳이 너무 길어요' : '내용이 너무 길어요';
  if (e.status === 400 && d.error === 'no_body') return '내용을 적어 주세요';
  if (e.status === 400 && d.error === 'bad_text') return '보낼 수 없는 글자가 들어 있어요';
  if (e.status === 409) return '잠시 뒤에 다시 보내 주세요';
  return '보내지 못했어요. 잠시 뒤 다시 보내 주세요';
}
// 쪽지 보내기: the words (needed), a name and a way to answer (both may be left empty); kept for this tab until sent
function noteSheet(post) {
  const p = post && !post.private ? post : null, dr = noteDraft();
  const s = sheet(`<span class="grab" aria-hidden="true"></span><form class="nsend" novalidate>
    <div class="ns-scroll"><div class="ns-hero"><button class="xbtn" type="button" data-x aria-label="닫기">${ICON.x}</button>
      <span class="ns-art">${CAT('ns-cat')}</span><span class="ns-tt"><h2 id="ns-h">쪽지 보내기</h2><p class="ns-sub">안요환에게만 보여요</p></span></div>
    <div class="ns-fields">${p ? `<p class="ns-from"><span class="ns-from-l">보내는 글</span><span class="ns-from-t"></span></p>` : ''}
      <label class="field ns-f"><span class="ns-lab">내용<i class="ns-cnt" id="ns-cnt" aria-hidden="true">0 / ${NOTE_MAX}</i></span>
        <textarea class="in ns-body" id="ns-body" rows="5" required aria-describedby="ns-cnt-sr ns-err" placeholder="하고 싶은 말을 적어 주세요"></textarea><span class="vh" id="ns-cnt-sr" aria-live="polite"></span></label>
      <div class="row2 ns-row"><label class="field"><span>이름 <em>(선택)</em></span><input class="in" id="ns-name" maxlength="40" autocomplete="name" enterkeyhint="next"></label>
        <label class="field"><span>답장 받을 곳 <em>(선택)</em></span><input class="in" id="ns-reply" maxlength="120" autocomplete="off" placeholder="이메일이나 연락처" enterkeyhint="done"></label></div>
      <div class="hp" aria-hidden="true"><label>website<input type="text" name="website" id="ns-web" tabindex="-1" autocomplete="off"></label></div>
      <p class="ns-ip"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg><span>보낸 곳(IP)은 3일 동안만 보관돼요</span></p>
    </div></div>
    <div class="ns-foot"><p class="err ns-err" id="ns-err" aria-live="assertive"></p><button class="btn primary ns-go" type="submit" id="ns-go" disabled>${ICON_PLANE}<span class="ns-go-t">보내기</span></button></div></form>`, 'bin note-s');
  s.el.setAttribute('aria-labelledby', 'ns-h');
  const $ = (id) => s.el.querySelector('#' + id), body = $('ns-body'), name = $('ns-name'), reply = $('ns-reply'), go = $('ns-go'), cnt = $('ns-cnt'), cntSr = $('ns-cnt-sr'), errEl = $('ns-err'), goT = go.querySelector('.ns-go-t');
  if (p) s.el.querySelector('.ns-from-t').textContent = `‘${p.title}’`;
  body.value = dr.body || ''; name.value = dr.name || ''; reply.value = dr.reply || '';
  let sending = false, srT = 0;
  const sync = () => {
    const len = cps(body.value), over = len > NOTE_MAX, k = errEl.dataset.k;
    cnt.textContent = `${len.toLocaleString('ko-KR')} / ${NOTE_MAX.toLocaleString('ko-KR')}`;
    cnt.classList.toggle('near', !over && len > NOTE_MAX - 100); cnt.classList.toggle('over', over);
    clearTimeout(srT); srT = setTimeout(() => { cntSr.textContent = over ? `${len - NOTE_MAX}자 넘었어요` : len > NOTE_MAX - 100 ? `${NOTE_MAX - len}자 남았어요` : ''; }, 600);
    go.disabled = sending || !body.value.trim() || over;
    if (over) { errEl.textContent = `${NOTE_MAX.toLocaleString('ko-KR')}자까지 보낼 수 있어요`; errEl.dataset.k = 'len'; }
    else if (k === 'len') { errEl.textContent = ''; errEl.dataset.k = ''; }
  };
  const keep = () => noteDraftKeep({ body: body.value, name: name.value, reply: reply.value });
  for (const f of [body, name, reply]) f.addEventListener('input', () => { if (errEl.dataset.k === 'send') { errEl.textContent = ''; errEl.dataset.k = ''; } sync(); keep(); });
  name.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); reply.focus(); } });
  reply.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); reply.blur(); } });
  sync();
  s.el.querySelector('[data-x]').addEventListener('click', () => s.close());
  s.el.querySelector('form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (go.disabled || sending) return;
    if (cps(name.value.trim()) > 40) { errEl.dataset.k = 'send'; errEl.textContent = '이름은 40자까지 적을 수 있어요'; name.focus(); return; }
    if (cps(reply.value.trim()) > 120) { errEl.dataset.k = 'send'; errEl.textContent = '답장 받을 곳은 120자까지 적을 수 있어요'; reply.focus(); return; }
    sending = true; sync(); go.classList.add('busy'); goT.textContent = '보내는 중'; errEl.textContent = ''; errEl.dataset.k = ''; s.el.dataset.dirty = '1';
    try {
      await call('/log/note', { method: 'POST', body: { body: body.value, name: name.value, reply: reply.value, website: $('ns-web').value, ...(p ? { p: p.id } : {}) } });
      noteDraftKeep({});
      go.classList.remove('busy'); go.classList.add('sent'); goT.textContent = '보냈어요'; footCat(true);
      setTimeout(done, 520);
    } catch (e) {
      sending = false; go.classList.remove('busy'); goT.textContent = '보내기'; delete s.el.dataset.dirty; errEl.dataset.k = 'send'; errEl.textContent = noteErr(e); sync();
      if (e && e.status === 400 && e.data && e.data.field === 'name') name.focus(); else if (e && e.status === 400 && e.data && e.data.field === 'reply') reply.focus();
    }
  });
  // sent: the envelope's letter flies off as a paper plane, a word of thanks, and the sheet goes by itself
  function done() {
    if (s.el.dataset.shut) return;
    delete s.el.dataset.dirty;
    const f = s.el.querySelector('form'); f.classList.add('sent');
    const ok = document.createElement('div'); ok.className = 'ns-done'; ok.setAttribute('role', 'status');
    ok.innerHTML = `<span class="ns-plane">${ICON_PLANE}</span><h2>쪽지를 보냈어요</h2><p>안요환만 읽을 수 있어요</p>`;
    s.el.querySelector('.ns-scroll').replaceChildren(ok); s.el.querySelector('.ns-foot').remove();
    ok.tabIndex = -1; ok.focus({ preventScroll: true });
    const t = setTimeout(() => s.close(), 1900);
    s.onclose = () => clearTimeout(t);
    ok.addEventListener('click', () => s.close());
  }
  setTimeout(() => { if (matchMedia('(pointer: fine)').matches || body.value) body.focus({ preventScroll: true }); }, 320);
}

// 쪽지함 (the owner's): newest first; a note opened is read; each deleted for good, or all the read ones at once
const noteDay = (d) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || ''); if (!m) return ''; return (+m[1] !== new Date().getFullYear() ? `${+m[1]}년 ` : '') + `${+m[2]}월 ${+m[3]}일`; };
function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
function replyNode(v) {
  const wrap = el('div', 'nt-rp'); wrap.append(el('span', 'nt-k', '답장 받을 곳'));
  const val = el('span', 'nt-v');
  if (/^[^\s@<>()"',;:]+@[^\s@<>()"',;:]+\.[^\s@<>()"',;:.]{2,}$/.test(v)) { const a = el('a', 'nt-a', v); a.href = 'mailto:' + v; val.append(a); }
  else {
    let u = null; try { u = /^https?:\/\//i.test(v) ? new URL(v) : null; } catch (e) { u = null; }
    if (u && (u.protocol === 'http:' || u.protocol === 'https:')) { const a = el('a', 'nt-a', v); a.href = u.href; a.target = '_blank'; a.rel = 'noopener noreferrer nofollow'; val.append(a); }
    else {
      val.append(el('span', 'nt-txt', v));
      const b = el('button', 'nt-copy'); b.type = 'button'; b.innerHTML = ICON_COPY; b.append(el('span', null, '복사')); b.setAttribute('aria-label', '답장 받을 곳 복사');
      b.addEventListener('click', async () => { const ok = await copyText(v); b.lastChild.textContent = ok ? '복사했어요' : '복사 못 했어요'; b.classList.toggle('ok', ok); setTimeout(() => { b.lastChild.textContent = '복사'; b.classList.remove('ok'); }, 1600); });
      val.append(b);
    }
  }
  wrap.append(val); return wrap;
}
// a light "are you sure", in place of the button: the button's row turns into 지우기 and 취소
function confirmIn(btn, q, yes, run) {
  const row = btn.parentElement, keep = [...row.childNodes];
  const box = el('div', 'nt-ask'); box.append(el('span', 'nt-q', q));
  const no = el('button', 'btn quiet', '취소'), ok = el('button', 'btn soft dangerous', yes); no.type = ok.type = 'button';
  box.append(no, ok); row.replaceChildren(box); ok.focus({ preventScroll: true });
  const back = () => { row.replaceChildren(...keep); btn.focus({ preventScroll: true }); };
  no.addEventListener('click', back);
  ok.addEventListener('click', async () => { no.disabled = ok.disabled = true; if (!(await run())) back(); });
}
async function inboxSheet() {
  const s = sheet(`<span class="grab" aria-hidden="true"></span><div class="bin-hero"><button class="xbtn" type="button" data-x aria-label="닫기">${ICON.x}</button>
    <span class="bin-art">${envelope(0)}</span><h2 id="nb-h">쪽지함</h2><div class="bin-say"><p>불러오는 중…</p></div></div><div class="bin-body nbox"></div>`, 'bin inbox');
  s.el.setAttribute('aria-labelledby', 'nb-h');
  s.el.querySelector('[data-x]').addEventListener('click', () => s.close());
  s.onclose = () => syncNoteBadge();
  const art = s.el.querySelector('.bin-art'), say = s.el.querySelector('.bin-say'), body = s.el.querySelector('.bin-body');
  let notes = [], shown = -1;
  const lost = (e) => { toast(e && e.status === 401 ? '비밀번호 시간이 지났어요. 다시 열어 주세요' : '하지 못했어요. 잠시 뒤 다시 해 주세요'); };
  function head() {
    const n = notes.length, un = notes.filter((x) => !x.read).length;
    // (no number: the envelope holds letters or none; the words say only who may read them)
    if (!!n !== shown) { art.innerHTML = envelope(n ? 3 : 0); if (shown !== -1) art.firstChild.classList.add('wob'); shown = !!n; }
    noteUnread = un; if (!un) footCat(false);
    say.innerHTML = n ? `<p class="nb-own">${ICON.lock}안요환만 볼 수 있어요</p>` : '<p class="clean">아직 받은 쪽지가 없어요</p><p>누군가 쪽지를 보내면 여기에 모여요.</p>';
  }
  function item(x) {
    const li = el('li', 'nt' + (x.read ? '' : ' unread')); li.dataset.id = x.id;
    const hd = el('button', 'nt-hd'); hd.type = 'button'; hd.setAttribute('aria-expanded', 'false'); hd.setAttribute('aria-controls', 'nt-x-' + x.id);
    const top = el('span', 'nt-top');
    const dot = el('span', 'nt-dot'); dot.setAttribute('aria-hidden', 'true');
    const who = el('b', 'nt-n' + (x.name ? '' : ' none'), x.name || '이름 없음');
    top.append(dot, who, el('span', 'nt-d', noteDay(x.date)));
    if (!x.read) { const sr = el('span', 'vh nt-sr', ', 안 읽음'); top.append(sr); }
    hd.append(top, el('span', 'nt-pv', x.body));
    const ch = document.createElement('span'); ch.className = 'nt-ch'; ch.innerHTML = ICON.down; hd.append(ch);
    const ex = el('div', 'nt-x'); ex.id = 'nt-x-' + x.id; ex.hidden = true;
    ex.append(el('p', 'nt-b', x.body));
    const meta = el('div', 'nt-meta');
    if (x.reply) meta.append(replyNode(x.reply));
    if (x.p && x.ptitle) {
      const from = el('div', 'nt-from'), a = el('a', 'nt-pl'); a.href = '?p=' + encodeURIComponent(x.p);
      a.append(el('span', 'nt-pt', `‘${x.ptitle}’`), el('span', 'nt-pe', '에서\u00a0보냄'));
      a.addEventListener('click', (ev) => { if (ev.metaKey || ev.ctrlKey || ev.shiftKey) return; ev.preventDefault(); s.close(); go('?p=' + x.p); });
      from.append(a); meta.append(from);
    }
    if (x.ip) { const d = Number(x.ipdays) || 0; meta.append(el('p', 'nt-ip', `IP ${x.ip} · ${d > 1 ? d + '일 뒤' : '하루 안에'} 지워져요`)); }
    if (meta.childNodes.length) ex.append(meta);
    const acts = el('div', 'nt-acts'), del = el('button', 'btn quiet', '삭제'); del.type = 'button'; acts.append(del); ex.append(acts);
    li.append(hd, ex);
    hd.addEventListener('click', () => {
      const open = hd.getAttribute('aria-expanded') !== 'true';
      hd.setAttribute('aria-expanded', String(open)); ex.hidden = !open; li.classList.toggle('open', open);
      if (open && !x.read) {
        x.read = true; li.classList.remove('unread'); li.querySelector('.nt-sr')?.remove(); head(); clearBtn();
        ownCall('쪽지함', '/log/notes/' + x.id + '/read', { method: 'POST' }).then((d) => { if (d && typeof d.unread === 'number') { noteUnread = d.unread; } })
          .catch((e) => { if (e && e.status === 404) return; x.read = false; li.classList.add('unread'); head(); clearBtn(); if (e && e.status === 401) lost(e); });
      }
    });
    del.addEventListener('click', () => confirmIn(del, '이 쪽지를 지울까요? 되돌릴 수 없어요', '지우기', async () => {
      try { await ownCall('쪽지함', '/log/notes/' + x.id, { method: 'DELETE' }); }
      catch (e) { if (!(e && e.status === 404)) { lost(e); return false; } }
      li.classList.add('gone'); notes = notes.filter((y) => y.id !== x.id);
      setTimeout(() => { li.remove(); head(); clearBtn(); if (!notes.length) body.replaceChildren(); }, 360);
      toast('쪽지를 지웠어요'); return true;
    }));
    return li;
  }
  let foot = null;
  function clearBtn() {
    const rd = notes.filter((x) => x.read).length;
    if (!rd) { if (foot) { foot.remove(); foot = null; } return; }
    if (foot && foot.querySelector('.nt-ask')) return;
    if (!foot) { foot = el('div', 'nt-clear'); body.append(foot); }
    const b = el('button', 'linkbtn', '읽은 쪽지 모두 지우기'); b.type = 'button'; foot.replaceChildren(b);
    b.addEventListener('click', () => confirmIn(b, '읽은 쪽지를 모두 지울까요?', '모두 지우기', async () => {
      try { await ownCall('쪽지함', '/log/notes?read=1', { method: 'DELETE' }); } catch (e) { lost(e); return false; }
      const gone = new Set(notes.filter((x) => x.read).map((x) => x.id));
      body.querySelectorAll('.nt').forEach((li) => { if (gone.has(li.dataset.id)) li.classList.add('gone'); });
      notes = notes.filter((x) => !gone.has(x.id)); toast('읽은 쪽지를 지웠어요');
      setTimeout(() => { body.querySelectorAll('.nt.gone').forEach((li) => li.remove()); foot && foot.remove(); foot = null; head(); if (!notes.length) body.replaceChildren(); }, 360);
      return true;
    }));
  }
  async function load() {
    let d; try { d = await ownCall('쪽지함', '/log/notes'); } catch (e) { sayAgain(say, load); return; }
    notes = Array.isArray(d.notes) ? d.notes : []; head();
    if (notes.length) { const ul = el('ul', 'nt-list'); ul.append(...notes.map(item)); body.replaceChildren(ul); clearBtn(); }
  }
  await load();
}

// a picture made smaller here (the longer side 1800px), sent as WebP where the browser makes it, else JPEG; a GIF as it is.
// Beside it (speed, 12.11) its small one for the list's cards (the longer side 1080px), drawn from the 1800px one — small():
// a promise, made only when asked for, once the big one is on its way
const toBlob = (c, q) => new Promise((r) => c.toBlob(r, 'image/webp', q)).then((b) => (b && b.type === 'image/webp' ? b : new Promise((r) => c.toBlob(r, 'image/jpeg', q + 0.02))));
// (a picture always goes up drawn afresh, so what the camera wrote in the file — where it was taken, the device — never goes
// with it (B13): where the browser cannot open it one way (createImageBitmap), the other (<img>); where neither, it is not
// sent at all — never the file as it came. A GIF alone goes as it is (it moves; GIFs carry no place))
async function decoded(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => null);
  if (bmp && bmp.width && bmp.height) return { src: bmp, w: bmp.width, h: bmp.height, done: () => bmp.close && bmp.close() };
  const u = URL.createObjectURL(file), im = new Image();
  try { im.src = u; await im.decode(); } catch (e) { URL.revokeObjectURL(u); return null; }
  if (!im.naturalWidth || !im.naturalHeight) { URL.revokeObjectURL(u); return null; }
  return { src: im, w: im.naturalWidth, h: im.naturalHeight, done: () => URL.revokeObjectURL(u) };
}
async function shrink(file) {
  if (file.type === 'image/gif') return { blob: file, small: null };
  const d = await decoded(file);
  if (!d) throw Object.assign(new Error('cannot open'), { unreadable: true });
  const k = Math.min(1, 1800 / Math.max(d.w, d.h)), w = Math.round(d.w * k), h = Math.round(d.h * k);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(d.src, 0, 0, w, h); d.done();
  const blob = await toBlob(c, 0.84);
  if (!blob) throw Object.assign(new Error('cannot draw'), { unreadable: true });
  const small = () => {
    const k2 = Math.min(1, 1080 / Math.max(w, h));
    if (k2 === 1) return Promise.resolve(blob);   // (small already: the same one)
    const t = document.createElement('canvas'); t.width = Math.round(w * k2); t.height = Math.round(h * k2);
    const tg = t.getContext('2d'); tg.imageSmoothingQuality = 'high'; tg.drawImage(c, 0, 0, t.width, t.height);
    return toBlob(t, 0.8);
  };
  return { blob, small };
}

// 임시저장 (A9, this device only): what is being written is kept here two seconds after each change, under log:draft:<id>
// (log:draft:new for a new post), with the pictures already gone up; a private one only while this tab is open (another's PC
// keeps nothing of it). Cleared when the post is saved, and after three days
// (each writing window has a slot of its own, log:draft:<id>~<its letters>: two tabs never write over each other's words. It
// holds a lock of that name while it is open, so that another knows what is being written there)
const DRAFT_TTL = 3 * 864e5;
const draftKey = (id) => 'log:draft:' + (id || 'new');
const draftSlot = (id) => (id || 'new') + '~' + Math.random().toString(36).slice(2, 10);
const stor = (w) => { try { return w === 's' ? window.sessionStorage : window.localStorage; } catch (e) { return null; } };
function draftRead(id) {
  let best = null;
  for (const w of ['s', 'l']) {
    const st = stor(w); if (!st) continue;
    try { const v = JSON.parse(st.getItem(draftKey(id)) || 'null'); if (v && v.saved > 0 && Date.now() - v.saved < DRAFT_TTL) { if (!best || v.saved > best.saved) best = v; } else if (v) st.removeItem(draftKey(id)); } catch (e) { /* ignore */ }
  }
  return best;
}
function draftChanged(sent, live) {
  return sent.title !== live.title.trim() || sent.date !== live.date || sent.cat !== live.cat.trim() ||
    sent.body !== live.body || sent.private !== live.private || sent.cover !== coverOf(live.body, live.cover);
}
function draftWrite(id, d) {
  const off = stor(d.private ? 'l' : 's'), on = stor(d.private ? 's' : 'l');
  // Keep the last recoverable copy if migration between stores fails.
  try { on.setItem(draftKey(id), JSON.stringify(d)); } catch (e) { return false; }
  try { if (off) off.removeItem(draftKey(id)); } catch (e) { /* ignore */ }
  return true;
}
function draftDrop(id) { for (const w of ['s', 'l']) { const st = stor(w); try { if (st) st.removeItem(draftKey(id)); } catch (e) { /* ignore */ } } }
// (every slot with words waiting for a post, the newest first; for a new one the notes brought from 1502 too)
function draftSlots(id) {
  const key = draftKey(id), at = new Map();
  for (const w of ['s', 'l']) {
    const st = stor(w); if (!st) continue;
    try { Array.from({ length: st.length }, (_, i) => st.key(i)).forEach((k) => { const d = (k === key || k.startsWith(key + '~') || (!id && k.startsWith('log:draft:research-'))) && draftRead(k.slice(10)); if (d) at.set(k.slice(10), d.saved); }); } catch (e) { /* ignore */ }
  }
  return [...at.keys()].sort((a, b) => at.get(b) - at.get(a));
}
function draftHold(slot) {
  let free; const open = new Promise((r) => { free = r; });
  try { navigator.locks.request(draftKey(slot), () => open).catch(() => {}); } catch (e) { /* (no locks here) */ }
  return free;
}
async function draftsHeld() {   // (no answer in time: the window opens all the same)
  try { return new Set((await Promise.race([navigator.locks.query(), new Promise((r) => setTimeout(r, 600))])).held.map((l) => l.name)); } catch (e) { return new Set(); }
}
function draftSweep() {
  for (const w of ['s', 'l']) {
    const st = stor(w); if (!st) continue;
    try { for (let i = st.length - 1; i >= 0; i--) { const k = st.key(i); if (!k || !k.startsWith('log:draft:')) continue; let v = null; try { v = JSON.parse(st.getItem(k)); } catch (e) { /* ignore */ } if (!v || !(v.saved > 0) || Date.now() - v.saved >= DRAFT_TTL) st.removeItem(k); } } catch (e) { /* ignore */ }
  }
}
const mdLabel = (t) => { const d = new Date(t); return `${d.getMonth() + 1}월 ${d.getDate()}일`; };
const isUp = (d) => !!(d && d.id) && posts.some((x) => x.id === d.id);
const draftName = (d) => (d.title || '').trim() || firstWords(d.body) || '제목 미정';
const keysIn = (body) => [...String(body || '').matchAll(/!\[[^\]]*\]\(img:([0-9a-f]{24}\.(?:jpg|webp|png|gif))\)/g)].map((m) => m[1]);
const coverOf = (body, want) => { const k = keysIn(body); return k.includes(want) ? want : k[0] || ''; };

// the editor's choices for words (글자) and pictures (사진 크기): the names the owner sees, the marks the body keeps
const TP_SZ = [['sm', '작게'], ['', '보통'], ['lg', '크게'], ['xl', '아주 크게']];
const TP_C = [['', '기본 색'], ['red', '빨강'], ['orange', '주황'], ['green', '초록'], ['teal', '청록'], ['purple', '보라'], ['grey', '회색']];
const TP_M = [['', '형광펜 없음'], ['yellow', '노랑 형광펜'], ['green', '연두 형광펜'], ['pink', '분홍 형광펜']];
const PIC_SZ = [['small', '작게'], ['medium', '중간'], ['large', '크게'], ['', '꽉 차게'], ['pair', '나란히']];
const picLabel = (v) => (PIC_SZ.find((x) => x[0] === (v || '')) || PIC_SZ[3])[1];
const INVIS = '\u2063';   // (holds the place of words yet to be typed in a size or colour chosen with nothing selected; never kept)
// words brought in from elsewhere, pasted or dropped (12.11): read from their HTML in a document never shown (so nothing in it
// loads or runs), and kept only as what this editor makes — lines, 소제목 (a heading), 인용 (a quote), 구분선 (a rule), bold,
// and the editor's own sizes, colours and highlights (words copied from a post here). Other colours, sizes and fonts, links
// and pictures are left behind, their words kept: [{k: '' | 'h' | 'q' | 'hr', rs: [{t, b, sz, c, m}]}]
const CLIP_BLOCK = /^(P|DIV|LI|DT|DD|TR|H[1-6]|BLOCKQUOTE|PRE|SECTION|ARTICLE|HEADER|FOOTER|ASIDE|NAV|MAIN|UL|OL|DL|TABLE|TBODY|THEAD|TFOOT|CAPTION|FIGURE|FIGCAPTION|ADDRESS|CENTER|DETAILS|SUMMARY|FORM|FIELDSET)$/;
const CLIP_SKIP = /^(SCRIPT|STYLE|TEMPLATE|NOSCRIPT|IFRAME|FRAME|OBJECT|EMBED|SVG|MATH|IMG|PICTURE|VIDEO|AUDIO|CANVAS|HEAD|TITLE|META|LINK|BUTTON|SELECT|INPUT|TEXTAREA|OPTION|DATALIST)$/;
function clipLines(html) {
  let doc; try { doc = new DOMParser().parseFromString(String(html), 'text/html'); } catch (e) { return null; }
  const out = []; let cur = null;
  const open = (k) => { cur = { k, rs: [] }; out.push(cur); };
  const walk = (x, st, k, pre) => {
    if (x.nodeType === 3) {
      if (!pre && !cur && /^[\t\n\r\f ]*$/.test(x.data)) return;   // (the room between blocks is no line; a no-break space is)
      let t = x.data.replace(/\u2060/g, '').replace(/\u00a0/g, ' ').replace(/\r\n?/g, '\n');
      if (!pre) t = t.replace(/[\t\n\f ]+/g, ' ');
      t.split('\n').forEach((w, i) => { if (i) cur = null; if (!cur) open(k); if (w) cur.rs.push({ ...st, t: w }); });
      return;
    }
    if (x.nodeType !== 1) return;
    const tag = x.tagName.toUpperCase();
    if (CLIP_SKIP.test(tag)) return;
    if (tag === 'BR') { if (!cur) open(k); cur = null; return; }
    if (tag === 'HR') { cur = null; out.push({ k: 'hr', rs: [] }); return; }
    const s2 = { ...st };
    if (tag === 'B' || tag === 'STRONG') s2.b = true;
    const fw = x.style && x.style.fontWeight;   // (Google Docs wraps all it copies in a <b> made not bold)
    if (fw) s2.b = /^(bold|bolder|[6-9]00)$/.test(fw);
    if (tag === 'SPAN') x.classList.forEach((c) => {
      let m;
      if ((m = /^t-(sm|lg|xl)$/.exec(c))) s2.sz = m[1];
      else if ((m = /^c-([a-z]+)$/.exec(c)) && T_C.includes(m[1])) s2.c = m[1];
      else if ((m = /^m-([a-z]+)$/.exec(c)) && T_M.includes(m[1])) s2.m = m[1];
    });
    if ((tag === 'TD' || tag === 'TH') && cur && cur.rs.length) cur.rs.push({ ...st, t: ' ' });
    if (!CLIP_BLOCK.test(tag)) { x.childNodes.forEach((c) => walk(c, s2, k, pre)); return; }
    const k2 = /^H[1-6]$/.test(tag) ? 'h' : tag === 'BLOCKQUOTE' ? 'q' : k;
    cur = null; x.childNodes.forEach((c) => walk(c, s2, k2, pre || tag === 'PRE')); cur = null;
  };
  walk(doc.body || doc.documentElement, {}, '', false);
  // each line's words without the room at its ends; a heading without bold (as 소제목 makes it); no blank line at either end
  // and never two in a row
  const ls = [];
  for (const l of out) {
    if (l.k !== 'hr') {
      let rs = l.rs.filter((x) => x.t);
      while (rs.length && !rs[0].t.trimStart()) rs.shift();
      while (rs.length && !rs[rs.length - 1].t.trimEnd()) rs.pop();
      if (rs.length) { rs[0] = { ...rs[0], t: rs[0].t.trimStart() }; rs[rs.length - 1] = { ...rs[rs.length - 1], t: rs[rs.length - 1].t.trimEnd() }; }
      if (l.k === 'h') rs = rs.map(({ b, ...y }) => y);
      l.rs = rs; if (!rs.length && l.k === 'h') l.k = '';
    }
    const blank = (y) => y && y.k !== 'hr' && !y.rs.length;
    if (blank(l) && (!ls.length || blank(ls[ls.length - 1]))) continue;
    ls.push(l);
  }
  while (ls.length && ls[ls.length - 1].k !== 'hr' && !ls[ls.length - 1].rs.length) ls.pop();
  return ls;
}
const clipRich = (ls) => !!ls && ls.some((l) => l.k || l.rs.some((x) => x.b || x.sz || x.c || x.m));

// The fragment carries only a single-use random channel name, never the passage.
async function researchImport() {
  const match = /^#(research-[a-f0-9]{32})$/.exec(location.hash);
  if (!match || !window.BroadcastChannel) return;
  history.replaceState(history.state, '', location.pathname + location.search);
  const channel = new BroadcastChannel(match[1]);
  try {
    if (!await askPass('1502호 · 비공개 연구노트')) { channel.postMessage('cancel'); return; }
    const passage = await new Promise((resolve) => {
      const t = setTimeout(() => resolve(null), 4500);
      channel.onmessage = ({data}) => {
        if (typeof data?.text !== 'string' || data.type != null || typeof data.source !== 'string') return;
        clearTimeout(t); resolve(data);
      };
      channel.postMessage('ready');
    });
    if (!passage) return toast('연결이 만료됐어요. 1502호에서 다시 열어 주세요.');
    const body = [passage.text.trim(), '— ' + passage.source].join('\n').split(/\r?\n/).map(x => '> ' + x).join('\n') + '\n\n';
    const key = match[1];
    document.documentElement.classList.add('own');
    sessionStorage.setItem('log:tools','1');
    const data = {cat:'연구노트', date:today(), private:true, body, title:'', saved:Date.now()};
    await editor(null, key, data);
    channel.postMessage('received');
  } catch { toast('초안을 열지 못했어요. 연구실에서 다시 시도해 주세요.'); }
  finally { channel.close(); }
}

// where each run of words stands, known by its first letters; and how far the first in sight has moved, the like ones told by their order
function wordsAt(box) {
  const w = document.createTreeWalker(box, NodeFilter.SHOW_TEXT), r = document.createRange(), out = [];
  while (w.nextNode()) { const k = w.currentNode.data.replace(/[\s\u2060]/g, '').slice(0, 16); if (k) { r.selectNodeContents(w.currentNode); out.push([k, r.getBoundingClientRect().top]); } }
  return out;
}
function moved(was, now, edge) {
  for (let i = was.findIndex((x) => x[1] > edge); i >= 0 && i < was.length; i++) {
    const like = (x) => x[0] === was[i][0], to = now.filter(like)[was.slice(0, i).filter(like).length];
    if (to) return to[1] - was[i][1];
  }
  return 0;
}

async function editor(post, researchKey = '', incoming = null) {
  const held = await draftsHeld(), isNew = !post, cats = [...new Set([...posts.map((x) => x.cat).filter(Boolean), '강의', '서평', '에세이', '연구노트', '일상'])];
  let did = researchKey || draftSlot(post && post.id), free = draftHold(did);
  // (12.18) which save of the post this editor opened (the server's rev): sent back with 저장, so a change made on another
  // device meanwhile is told before it is written over; force: the owner said to write over it; lost: what a save sent that
  // failed or had no answer — it may be up all the same
  let rev = (post && post.rev) || '', force = false, lost = null;
  const base = { date: post ? post.date : today(), title: post ? post.title : '', cat: post ? post.cat || '' : cat, body: post ? post.body || '' : '', private: !!(post && post.private) };
  base.cover = coverOf(base.body, post ? post.cover : '');
  const same = (d) => ['date', 'title', 'cat', 'body'].every((k) => (d[k] || '') === (base[k] || '')) && !!d.private === base.private && (d.cover || '') === base.cover;
  const worth = (d) => !!d && !same(d) && !!((d.title || '').trim() || (d.body || '').trim());
  // (what waits from another time, the newest first; taken up, it moves into this window's slot. One that another tab has open
  // is offered as well, that tab may be long forgotten, but its slot is left alone)
  const waits = [];
  if (!incoming) for (const x of draftSlots(post && post.id)) {
    const d = draftRead(x), live = held.has(draftKey(x));
    // (its post is up after all, the answer to it lost: it waits at that post's 수정, and is asked about before it goes over it)
    if (isNew && !live && isUp(d)) { if (draftWrite(draftSlot(d.id), { ...d, rev: '-' })) draftDrop(x); continue; }
    if (worth(d)) waits.push([x, d, live]); else if (!live) draftDrop(x);
  }
  // (a new post's id, made once as the editor opens: 올리기 pressed again after an answer that never came puts the same post
  // again, PUT being the same each time, instead of a second copy of it) (12.13)
  let sent = false, id = post ? post.id : Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('');
  // (12.19, the owner: the writing window felt cramped) 집필 모드: the whole screen; one thin bar at the top (닫기 · what is
  // kept · 비공개 · 올리기), the date and the category on one line, the title and the words in the post's own type
  const s = sheet(`<div class="sh-head wr-top"><button class="btn wr-x" type="button" data-x>닫기</button><h2>${researchKey ? '1502호 · 연구노트' : isNew ? '글쓰기' : '글 수정'}</h2><span class="sp"></span>
      <span role="status" id="f-status"></span><span class="err" id="f-err"></span><label class="switch"><input type="checkbox" id="f-priv" ${base.private ? 'checked' : ''}>비공개</label><button class="btn primary" type="button" id="f-save">${isNew ? '올리기' : '저장'}</button></div>
    <div class="sh-body">
      <div class="drafts">${waits.map(([, d, live]) => `<div class="draft${waits[1] ? ' dr-m' : ''}" role="group" aria-label="임시저장"><p class="dr-t">${waits[1] ? `<span class="dr-n">${esc(draftName(d))}</span>` : '쓰던 글이 있어요'}<span class="dr-d"><span aria-hidden="true"> · </span>${mdLabel(d.saved)}${live ? ' · 다른 탭' : ''}</span></p>
        <div class="dr-acts"><button class="btn sm${waits[1] ? '' : ' primary'}" type="button">이어 쓰기</button>${live ? '' : '<button class="btn sm dr-off" type="button">버리기</button>'}</div></div>`).join('')}${waits[2] ? `<button class="btn sm dr-more" type="button">초안 ${waits.length - 2}개 더 보기</button>` : ''}</div>
      <div class="row2 wr-meta"><label class="wm-date"><span class="vh">날짜</span><input class="in" type="date" id="f-date" required value="${esc(base.date)}"></label>
        <div class="wm-cats" role="group" aria-label="카테고리">${cats.map((c) => `<button type="button" class="wm-chip" data-cat="${esc(c)}" aria-pressed="false">${esc(c)}</button>`).join('')}<input class="in wm-cat" id="f-cat" list="f-cats" maxlength="30" placeholder="직접 입력" aria-label="카테고리 직접 입력" value="${esc(base.cat)}"><datalist id="f-cats">${cats.map((c) => `<option value="${esc(c)}">`).join('')}</datalist></div></div>
      <label class="vh" for="f-title">제목</label><textarea class="wr-title" id="f-title" rows="1" maxlength="200" placeholder="제목" enterkeyhint="next">${esc(base.title)}</textarea>
      <div class="fbar" id="f-bar"><div class="tools" role="group" aria-label="글 도구"><button class="btn" type="button" id="f-photo">${ICON.photo}<span>사진 넣기</span></button><input type="file" id="f-file" accept="image/*" multiple hidden>
        <span class="tsep" aria-hidden="true"></span>
        <button class="btn fmt" type="button" data-f="h" aria-pressed="false">${ICON.head}<span>소제목</span></button>
        <button class="btn fmt" type="button" data-f="q" aria-pressed="false">${ICON.quote}<span>인용</span></button>
        <button class="btn fmt" type="button" data-f="hr">${ICON.rule}<span>구분선</span></button>
        <button class="btn fmt" type="button" data-f="b" aria-pressed="false">${ICON.bold}<span>굵게</span></button>
        <button class="btn fmt" type="button" data-f="t" aria-expanded="false" aria-controls="f-tpop">${ICON.type}글자</button>
        <span class="tsep" aria-hidden="true"></span>
        <button class="btn" type="button" id="f-prev">미리보기</button></div>
      <div class="tpop" id="f-tpop" role="group" aria-label="글자 크기와 색" hidden>
        <div class="tp-row"><span class="tp-l" id="tp-sz">크기</span><div class="tp-seg" role="group" aria-labelledby="tp-sz">${TP_SZ.map(([v, l]) => `<button type="button" class="tp-z${v ? ' z-' + v : ''}" data-g="sz" data-v="${v}" aria-pressed="false">${l}</button>`).join('')}</div></div>
        <div class="tp-row"><span class="tp-l" id="tp-c">색</span><div class="tp-sw" role="group" aria-labelledby="tp-c">${TP_C.map(([v, l]) => `<button type="button" class="sw${v ? ' c-' + v : ' c-0'}" data-g="c" data-v="${v}" aria-pressed="false" aria-label="${l}" title="${l}"><i></i></button>`).join('')}</div></div>
        <div class="tp-row"><span class="tp-l" id="tp-m">형광펜</span><div class="tp-sw" role="group" aria-labelledby="tp-m">${TP_M.map(([v, l]) => `<button type="button" class="sw hl${v ? ' m-' + v : ' m-0'}" data-g="m" data-v="${v}" aria-pressed="false" aria-label="${l}" title="${l}"><i>${v ? '가' : ''}</i></button>`).join('')}</div>
          <button type="button" class="tp-x" data-g="x">${ICON.erase}지우기</button></div>
      </div></div>
      <p class="note f-note" id="f-note" aria-live="polite"></p>
      <div class="field"><span class="vh" id="f-body-l">본문</span><div class="in ed" id="f-body" contenteditable="true" role="textbox" aria-multiline="true" aria-labelledby="f-body-l"></div></div>
      <details class="draft-card" id="f-card" hidden><summary>최신 글로 보일 때</summary>
        <ol class="feed lead-ol"></ol></details>
      <div class="preview a-body" id="f-view" hidden></div>
    </div>
  `, 'write');
  const $ = (id) => s.el.querySelector('#' + id);
  const ed = $('f-body'), note = $('f-note'), view = $('f-view');
  let done = false, saveT = 0, saving = false;
  const snap = () => ({ ...(sent && { id }), ...(researchKey && { note: researchKey }), date: $('f-date').value, title: $('f-title').value, cat: $('f-cat').value, body: text(), private: $('f-priv').checked, cover: curCover(), rev, saved: Date.now() });
  const status = $('f-status');
  const keep = () => {
    clearTimeout(saveT); if (done) return false;
    const d = snap();
    if (!worth(d)) { draftDrop(did); status.textContent = ''; return false; }
    const ok = draftWrite(did, d);
    status.classList.toggle('failed', !ok);
    status.textContent = ok ? (d.private ? '이 탭에 임시저장됨' : '이 기기에 임시저장됨') : '임시저장 실패';
    return ok;
  };
  const dirty = () => {
    if (!s.el.dataset.dirty) { s.el.dataset.dirty = '1'; window.addEventListener('beforeunload', leave); }
    if (done) return; clearTimeout(saveT); if (status.textContent !== '작성 중') status.textContent = '작성 중'; status.classList.remove('failed'); saveT = setTimeout(keep, 950);
  };
  // (leaving the Log altogether with words not saved — Back on a PC, the tab closed — is asked about first, the words kept)
  const leave = (e) => { if (done || (!worth(snap()) && !notUp())) return; keep(); e.preventDefault(); e.returnValue = ''; };

  // 대표사진 (A8): one of the pictures is the post's face in the list; the first, unless another is chosen
  let coverKey = base.cover;
  const keys = () => [...ed.querySelectorAll('.ed-fig[data-key]')].map((f) => f.dataset.key);
  const curCover = () => { const k = keys(); return k.includes(coverKey) ? coverKey : k[0] || ''; };
  const syncCovers = () => {
    const c = curCover();
    ed.querySelectorAll('.ed-fig').forEach((f) => {
      const b = f.querySelector('.ed-cov'), on = !!f.dataset.key && f.dataset.key === c;
      b.hidden = !f.dataset.key; b.setAttribute('aria-pressed', String(on)); b.firstChild.textContent = on ? '대표사진' : '대표로'; f.classList.toggle('cover', on);
    });
    // 나란히: two such pictures one right after the other side by side, their widths in the pictures' own proportions (so
    // the two stand as tall as each other); one alone as 크게, as the post shows it
    let half = null;
    const ar = (f) => { const im = f.querySelector('img'); return im.naturalWidth && im.naturalHeight ? im.naturalWidth / im.naturalHeight : 1; };
    ed.childNodes.forEach((n) => {
      const isPair = n.nodeType === 1 && n.tagName === 'FIGURE' && n.dataset.s === 'pair';
      if (n.nodeType === 1 && n.tagName === 'FIGURE') { n.classList.remove('pl', 'pr'); n.style.removeProperty('--fw'); }
      if (!isPair) { half = null; return; }
      if (!half) { half = n; return; }
      const a = ar(half), b = ar(n);
      half.classList.add('pl'); n.classList.add('pr');
      half.style.setProperty('--fw', `calc((100% - 10px) * ${(a / (a + b)).toFixed(4)})`); n.style.setProperty('--fw', `calc((100% - 10px) * ${(b / (a + b)).toFixed(4)})`);
      half = null;
    });
    ed.querySelectorAll('.ed-fig').forEach((f) => { const l = f.querySelector('.ed-sz i'); if (l) l.textContent = picLabel(f.dataset.s); });
  };
  // the body as it is written: lines of words, and pictures shown as pictures (12.11, the owner: not their addresses); it is
  // kept as before, a line "![설명](img:key)" for each picture; subheadings, quotes, dividers and bold shown as they will read
  const fig = (key, cap, sz) => {
    const f = document.createElement('figure'); f.className = 'ed-fig'; f.contentEditable = 'false'; if (key) f.dataset.key = key; if (sz) f.dataset.s = sz;
    f.innerHTML = `<div class="ed-pic"><img alt="" ${key ? `src="${imgUrl(key)}"` : ''}><button class="ed-sz" type="button" aria-haspopup="true" aria-expanded="false" aria-label="사진 크기"><span>${ICON.size}<i>${picLabel(sz)}</i></span></button></div><button class="ed-cov" type="button" aria-pressed="false" hidden><span>대표로</span></button><input class="ed-cap" maxlength="200" placeholder="사진 설명" aria-label="사진 설명"><button class="ed-x" type="button" aria-label="사진 빼기">×</button>`;
    const im = f.querySelector('img'), tall = () => f.classList.toggle('tall', im.naturalHeight > im.naturalWidth * 1.1);
    im.addEventListener('load', () => { tall(); if (f.dataset.s === 'pair') syncCovers(); }); if (im.complete && im.naturalWidth) tall();
    f.querySelector('.ed-sz').addEventListener('click', (e) => { e.stopPropagation(); sizeRow(f); });
    f.querySelector('.ed-cap').value = cap || '';
    f.querySelector('.ed-cap').addEventListener('input', dirty);
    f.querySelector('.ed-cov').addEventListener('click', () => { if (!f.dataset.key || f.dataset.key === curCover()) return; mark(); coverKey = f.dataset.key; syncCovers(); dirty(); });
    f.querySelector('.ed-x').addEventListener('click', async () => {
      if (!await ask('사진 빼기', `${named(f.querySelector('.ed-cap').value)}사진을 글에서 빼요. 뺀 직후에는 되돌릴 수 있어요.`, '빼기') || done || !f.isConnected) return;
      mark(); const n = f.nextSibling, at = [...ed.childNodes].indexOf(f), cut = n && n.nodeType === 1 && !n.textContent && ed.lastChild !== n;
      f.remove(); if (cut) n.remove(); dirty();
      toast('사진을 뺐어요', '되돌리기', () => {   // (the very same one, its words and its way up with it)
        if (done || f.isConnected) return;
        if (!view.hidden) $('f-prev').click();
        mark(); ed.insertBefore(f, n && n.parentNode === ed ? n : ed.childNodes[at] || null); if (cut || !f.nextSibling) f.after(cut ? n : line('')); dirty();
      });
    });
    return f;
  };
  const rule = () => {
    const d = document.createElement('div'); d.className = 'ed-hr'; d.contentEditable = 'false'; d.dataset.k = 'hr';
    d.innerHTML = `<span class="ed-hr-m" aria-hidden="true"></span><span class="vh">구분선</span><button class="ed-x" type="button" aria-label="구분선 빼기">×</button>`;
    d.querySelector('.ed-x').addEventListener('click', () => { mark(); d.remove(); dirty(); });
    return d;
  };
  const putBold = (el, t) => {
    let i = 0;
    t.replace(BOLD, (m, x, at) => { if (at > i) el.append(t.slice(i, at)); const b = document.createElement('b'); b.textContent = x; el.append(b); i = at + m.length; return m; });
    if (i < t.length) el.append(t.slice(i));
  };
  const spanEl = (st) => { const sp = document.createElement('span'); sp.className = stClass(st); return sp; };
  const putInline = (el, t) => {
    for (const c of chunks(t)) { if (c.st) { const sp = spanEl(c.st); el.append(sp); putBold(sp, c.t); } else putBold(el, c.t); }
    el.normalize();
    if (!el.firstChild) el.append(document.createElement('br'));
  };
  const line = (t, k) => { const d = document.createElement('div'); if (k) d.dataset.k = k; putInline(d, t || ''); return d; };
  const kind = (n) => (!n || n.nodeType !== 1 ? '' : n.tagName === 'FIGURE' ? 'img' : n.dataset.k || '');
  function fill(body) {
    ed.replaceChildren();
    String(body || '').split('\n').forEach((l) => {
      const m = IMG_LINE.exec(l); if (m) return ed.append(fig(m[2], m[1], m[3] || ''));
      if (isRule(l)) return ed.append(rule());
      const h = headOf(l); if (h != null) return ed.append(line(h, 'h'));
      const q = quoteOf(l); if (q != null) return ed.append(line(q, 'q'));
      ed.append(line(l));
    });
    if (!ed.lastChild || kind(ed.lastChild) === 'img' || kind(ed.lastChild) === 'hr') ed.append(line(''));
    syncCovers();
  }
  // a line's words as runs, each with its style: [{t, b, sz, c, m}] ({t: '\n', br} for a <br>); with a range, each run also
  // says whether it lies in it (a text cut where the range begins and ends)
  function runsOf(n, r) {
    const out = [];
    const walk = (x, st) => {
      if (x.nodeType === 3) {
        const t = x.data; if (!t) return;
        if (r && r.intersectsNode(x)) {
          const a = x === r.startContainer ? r.startOffset : 0, z = x === r.endContainer ? r.endOffset : t.length;
          if (a > 0) out.push({ ...st, t: t.slice(0, a) });
          if (z > a) out.push({ ...st, t: t.slice(a, z), sel: true });
          if (z < t.length) out.push({ ...st, t: t.slice(z) });
        } else out.push({ ...st, t });
        return;
      }
      if (x.nodeType !== 1) return;
      if (x.tagName === 'BR') { out.push({ t: '\n', br: true }); return; }
      const s2 = { ...st };
      if (x.tagName === 'B' || x.tagName === 'STRONG') s2.b = true;
      else if (x.style && x.style.fontWeight) s2.b = /^(bold|bolder|[6-9]00)$/.test(x.style.fontWeight);
      if (x.tagName === 'SPAN') x.classList.forEach((k) => {
        let m;
        if ((m = /^t-(sm|lg|xl)$/.exec(k))) s2.sz = m[1];
        else if ((m = /^c-([a-z]+)$/.exec(k)) && T_C.includes(m[1])) s2.c = m[1];
        else if ((m = /^m-([a-z]+)$/.exec(k)) && T_M.includes(m[1])) s2.m = m[1];
      });
      x.childNodes.forEach((c) => walk(c, s2));
    };
    walk(n, {});
    return out;
  }
  const stKey = (x) => [x.sz || '', x.c || '', x.m || ''].join('|');
  // a line's words back as text: its <br>s as breaks, bold as **…** (the spaces at a bold run's ends kept outside the marks),
  // a size, colour or highlight as {{…|…}} (bold inside it)
  const boldOut = (rs) => {
    let out = '';
    for (let i = 0; i < rs.length;) {
      let j = i, t = ''; while (j < rs.length && !!rs[j].b === !!rs[i].b) t += rs[j++].t;
      out += !rs[i].b ? t : (() => { const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(t); return m[2] ? m[1] + '**' + m[2] + '**' + m[3] : t; })();
      i = j;
    }
    return out;
  };
  // (plain words that would read as a run: their first brace written as the escape, so they stay words)
  const escOut = (p) => {
    const re = new RegExp(SPAN.source, 'g'); let out = '', i = 0, m;
    while ((m = re.exec(p))) { if (!spanStyle(m[1], m[2])) continue; out += p.slice(i, m.index) + '{{plain|\\{}}'; i = m.index + 1; re.lastIndex = i; }
    return out + p.slice(i);
  };
  const lineOut = (rs) => {
    let out = '';
    for (let i = 0; i < rs.length;) {
      const k = stKey(rs[i]); let j = i; while (j < rs.length && stKey(rs[j]) === k) j++;
      const g = rs.slice(i, j), x = rs[i];
      out += k === '||' ? escOut(boldOut(g)) : '{{' + [x.sz, x.c, x.m && 'hl-' + x.m].filter(Boolean).join(' ') + '|' + boldOut(g).replace(/[\\{}]/g, '\\$&') + '}}';
      i = j;
    }
    return out;
  };
  function lineText(n) {
    const parts = [[]];
    for (const x of runsOf(n)) {
      if (x.br) { parts.push([]); continue; }
      const t = x.t.split(INVIS).join('').replace(/\u00a0/g, ' '); if (t) parts[parts.length - 1].push({ ...x, t });
    }
    return parts.map(lineOut).join('\n');
  }
  function text() {   // the body back as text
    const out = [];
    ed.childNodes.forEach((n) => {
      const k = kind(n);
      if (k === 'img') { if (n.dataset.key) out.push(`![${n.querySelector('.ed-cap').value.replace(/[\[\]\n]/g, ' ').trim()}](img:${n.dataset.key})${n.dataset.s ? `{${n.dataset.s}}` : ''}`); return; }
      if (k === 'hr') { out.push('---'); return; }
      let t = lineText(n); if (t.endsWith('\n')) t = t.slice(0, -1);
      if (k === 'h') { const [a, ...r] = t.split('\n'); out.push(a.trim() ? '## ' + a.trim() : '', ...r); }
      else if (k === 'q') out.push(...t.split('\n').map((x) => (x.trim() ? '> ' + x : '>')));
      else out.push(t);
    });
    return out.join('\n').replace(/\n{3,}/g, '\n\n').replace(/^\n+|\s+$/g, '');
  }
  fill(base.body);
  const blockAt = (node) => { while (node && node.parentNode !== ed) node = node.parentNode; return node; };
  const topAt = (node, off) => (node === ed ? ed.childNodes[Math.min(off, ed.childNodes.length - 1)] || null : blockAt(node));
  // the place written at, kept while a button of the tools is pressed (on a phone the field can lose it)
  let lastR = null;
  const curBlock = () => (lastR && ed.contains(lastR.startContainer) ? topAt(lastR.startContainer, lastR.startOffset) : null);
  const fb = {}; s.el.querySelectorAll('.fmt').forEach((b) => { fb[b.dataset.f] = b; });
  const syncFmt = () => {
    const k = kind(curBlock()); let bold = false;
    try { bold = document.queryCommandState('bold'); } catch (e) { /* ignore */ }
    fb.h.setAttribute('aria-pressed', String(k === 'h')); fb.q.setAttribute('aria-pressed', String(k === 'q'));
    fb.b.disabled = k === 'h' || !view.hidden; fb.b.setAttribute('aria-pressed', String(k !== 'h' && bold));
    syncTp();
  };
  const onSel = () => { const sl = getSelection(); if (sl.rangeCount && ed.contains(sl.anchorNode)) { lastR = sl.getRangeAt(0).cloneRange(); syncFmt(); } };
  document.addEventListener('selectionchange', onSel);
  const restore = () => {
    if (document.activeElement !== ed) ed.focus({ preventScroll: true });
    if (lastR && ed.contains(lastR.startContainer)) { const sl = getSelection(); sl.removeAllRanges(); sl.addRange(lastR); }
  };
  const caretIn = (n, end) => { const r = document.createRange(); r.selectNodeContents(n); r.collapse(!end); const sl = getSelection(); sl.removeAllRanges(); sl.addRange(r); lastR = r.cloneRange(); };
  const asLine = (n) => { if (n.nodeName === 'BR') { const d = line(''); n.replaceWith(d); return d; } if (n.nodeType !== 3) return n; const d = document.createElement('div'); n.before(d); d.append(n); return d; };
  // 실행 취소, the editor's own. The browser's knows only the letters typed: after a heading, a colour, words pasted or a
  // picture taken out it took back other words, the title's too. How the body stood is kept before each act, and once
  // before a stretch of typing: its lines copied, its pictures and rules the very ones, so a picture comes back whole
  const undos = [], redos = [];
  let stretch = '', since = 0, until = 0, left = '', swap = 0;
  const fixed = (n) => n.nodeType === 1 && (kind(n) === 'img' || kind(n) === 'hr');
  const spot = (node, off) => {   // (a place in the words: its line, and how many letters into it, a <br> as one)
    const n = topAt(node, off), i = n ? [...ed.childNodes].indexOf(n) : -1;
    if (node === ed) return [i, off > i ? Infinity : 0];
    if (i < 0 || fixed(n)) return [i, 0];
    const r = document.createRange(); r.selectNodeContents(n); r.setEnd(node, off);
    const d = r.cloneContents(); return [i, d.textContent.length + d.querySelectorAll('br').length];
  };
  const spots = () => {
    const sl = getSelection(), r = sl.rangeCount && ed.contains(sl.getRangeAt(0).commonAncestorContainer) ? sl.getRangeAt(0) : lastR;
    return r && ed.contains(r.commonAncestorContainer) ? [spot(r.startContainer, r.startOffset), spot(r.endContainer, r.endOffset)] : null;
  };
  const shot = () => {
    const top = undos[undos.length - 1], N = ed.childNodes.length;   // (a line unchanged since the last one kept is shared with it)
    const copy = (n, i) => (top && [top.ls[i], top.ls[top.ls.length - N + i]].find((x) => x && x.nodeType && x.isEqualNode(n))) || n.cloneNode(true);
    return { at: spots(), cover: coverKey, ls: [...ed.childNodes].map((n, i) => (fixed(n) ? { n, s: n.dataset.s } : copy(n, i))) };
  };
  const alike = (a, b) => a.cover === b.cover && a.ls.length === b.ls.length && a.ls.every((x, i) => { const y = b.ls[i]; return x === y || (x.nodeType ? !!y.nodeType && x.isEqualNode(y) : x.n === y.n && x.s === y.s); });
  function mark(k = '') {   // (k: letters going in, t, or out, d — one step while they go on in one place; without it an act)
    const t = Date.now(), on = k && t - until < 1000 && t - since < 8000 && left === JSON.stringify(spots()), was = t - until < 100 && swap;
    until = t; swap = 0;
    if (on && k === stretch) return;
    // (the iPad's Hangul comes without composition, a letter taken out and its next form put in: no deletion, the typing goes on)
    if (on && k === 't' && was) { stretch = k; if (was > 0) { undos.pop(); since = was; } return; }
    undos.push(shot()); if (undos.length > 300) undos.shift();
    if (k === 'd') swap = on && stretch === 't' ? since : -1;
    stretch = k; since = t; redos.length = 0;
  }
  function step(from, to) {
    const now = shot(); let st;
    while ((st = from.pop()) && alike(st, now));   // (one that changed nothing is passed over)
    stretch = ''; if (!st) return;
    to.push(now); sizeClose();
    ed.replaceChildren(...st.ls.map((x) => { if (x.nodeType) return x.cloneNode(true); if (x.s) x.n.dataset.s = x.s; else delete x.n.dataset.s; return x.n; }));
    coverKey = st.cover; syncCovers();
    const p = st.at && st.at.map(([i, o]) => { let n = ed.childNodes[i]; if (n && fixed(n)) { while (n && fixed(n)) n = n.nextSibling; o = 0; } return n && posAt(n, o); });
    if (p && p[0] && p[1]) { ed.focus({ preventScroll: true }); const r = document.createRange(), sl = getSelection(); r.setStart(...p[0]); r.setEnd(...p[1]); sl.removeAllRanges(); sl.addRange(r); lastR = r.cloneRange(); }
    dirty(); syncFmt(); inSight();
  }
  const inField = () => { const a = document.activeElement; return a && a.matches('input, textarea') ? a : null; };   // (the title, a caption: they keep the browser's own)
  const undoKey = (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || e.isComposing || topSheet() !== s.el || inField()) return;
    const k = /^[a-z]$/i.test(e.key) ? e.key.toLowerCase() : String(e.code).slice(3).toLowerCase();   // (Hangul on the keys)
    if (k !== 'z' && k !== 'y') return;
    e.preventDefault(); if (!view.hidden) return;
    if (k === 'z' && !e.shiftKey) step(undos, redos); else step(redos, undos);
  };
  document.addEventListener('keydown', undoKey);
  // (asked for another way, from a menu: the browser's own would go wherever the last letters went — let through only where
  // they are in the field one is in)
  s.el.addEventListener('beforeinput', (e) => {
    if (!/^history/.test(e.inputType) || (inField() && inField() === e.target)) return;
    e.preventDefault(); if (inField() || !view.hidden) return;
    if (e.inputType === 'historyUndo') step(undos, redos); else step(redos, undos);
  });
  ed.addEventListener('compositionstart', (e) => { if (e.target === ed) mark('t'); });
  const selLines = () => {
    if (!lastR || !ed.contains(lastR.startContainer)) return [];
    const a = topAt(lastR.startContainer, lastR.startOffset), z = topAt(lastR.endContainer, lastR.endOffset), out = [];
    for (let n = a; n; n = n.nextSibling) { out.push(n); if (n === z) break; }
    return out.filter((n) => n.nodeType === 3 || (n.nodeType === 1 && n.tagName === 'DIV' && kind(n) !== 'hr')).map(asLine);
  };
  function fmtBlock(k) {
    restore();
    const ls = selLines(); if (!ls.length) return;
    mark(); const off = ls.every((n) => kind(n) === k);
    ls.forEach((n) => { if (off) delete n.dataset.k; else { n.dataset.k = k; if (k === 'h') n.querySelectorAll('b, strong').forEach((b) => b.replaceWith(...b.childNodes)); } });
    dirty(); syncFmt();
  }
  function addRule() {
    restore(); mark();
    const b = curBlock(), hr = rule();
    if (b && kind(b) === '' && b.nodeType === 1 && !b.textContent.trim() && !b.querySelector('img')) { b.before(hr); caretIn(b); }
    else {
      const at = b || ed.lastChild; if (at) at.after(hr); else ed.append(hr);
      let n = hr.nextSibling;
      if (!n || n.nodeType !== 1 || n.tagName !== 'DIV' || kind(n)) { n = line(''); hr.after(n); }
      caretIn(n);
    }
    dirty(); syncFmt();
  }
  function bold() {
    restore(); if (kind(curBlock()) === 'h') return;
    mark(); try { document.execCommand('styleWithCSS', false, false); } catch (e) { /* ignore */ }
    document.execCommand('bold'); onSel();
  }
  Object.values(fb).forEach((b) => {
    b.addEventListener('mousedown', (e) => e.preventDefault());   // (the place written at stays)
    b.addEventListener('click', () => { const f = b.dataset.f; if (f === 'h' || f === 'q') fmtBlock(f); else if (f === 'hr') addRule(); else if (f === 't') tpToggle(); else bold(); });
  });
  // 글자 (12.11, the owner): the size, the colour and a highlight for the words chosen — or, with none chosen, for what is
  // typed next. A small panel under the tools; it stays open while one works, and 글자 again (or Esc) puts it away
  const tp = $('f-tpop');
  // the tools (and 글자, open) stay at the top of the editor while a long post is scrolled (12.11): a line under them once they
  // stand over the words, and the words chosen or typed kept clear of them
  const shb = s.el.querySelector('.sh-body'), bar = $('f-bar');
  const stuck = () => { bar.classList.toggle('stuck', shb.scrollTop > 0 && bar.getBoundingClientRect().top - shb.getBoundingClientRect().top < 1); shb.style.scrollPaddingTop = bar.offsetHeight + 8 + 'px'; };
  shb.addEventListener('scroll', stuck, { passive: true });
  if (window.ResizeObserver) new ResizeObserver(stuck).observe(bar);
  const selBox = () => {
    if (ed.parentElement.hidden) return null;
    const sl = getSelection(), r = sl.rangeCount && ed.contains(sl.getRangeAt(0).startContainer) ? sl.getRangeAt(0) : lastR;
    if (!r || !ed.contains(r.startContainer)) return null;
    let b = r.getBoundingClientRect();
    if (!b.height) { const n = r.startContainer.nodeType === 1 ? r.startContainer.childNodes[r.startOffset] || r.startContainer : r.startContainer.parentElement; if (n && n.nodeType === 1) b = n.getBoundingClientRect(); }
    return b.height ? b : null;
  };
  function inSight() {
    const b = selBox(); if (!b) return;
    const top = bar.getBoundingClientRect().bottom + 8, vv = window.visualViewport;
    let bot = shb.getBoundingClientRect().bottom - 8; if (vv) bot = Math.min(bot, vv.offsetTop + vv.height - 8);
    if (b.top < top) shb.scrollTop -= top - b.top;
    else if (b.bottom > bot) shb.scrollTop += Math.max(0, Math.min(b.bottom - bot, b.top - top));
  }
  function tpToggle(on = tp.hidden) {
    const y = selBox();
    tp.hidden = !on; fb.t.setAttribute('aria-expanded', String(on)); fb.t.classList.toggle('on', on);
    if (on) syncTp();
    // (the words chosen stay where they were on screen, and in sight under the tools: the panel never covers them)
    if (y) { const y2 = selBox(); if (y2) shb.scrollTop += y2.top - y.top; }
    stuck(); inSight();
  }
  // (what the panel shows chosen: the style where the words chosen begin)
  function syncTp() {
    if (tp.hidden) return;
    let st = {};
    if (lastR && ed.contains(lastR.startContainer)) {
      for (let x = lastR.startContainer; x && x !== ed; x = x.parentNode) {
        if (x.nodeType === 1 && x.tagName === 'SPAN') x.classList.forEach((k) => { let m; if ((m = /^t-(sm|lg|xl)$/.exec(k)) && !('sz' in st)) st.sz = m[1]; else if ((m = /^c-(\w+)$/.exec(k)) && !('c' in st)) st.c = m[1]; else if ((m = /^m-(\w+)$/.exec(k)) && !('m' in st)) st.m = m[1]; });
      }
    }
    tp.querySelectorAll('[data-g]').forEach((b) => { if (b.dataset.g !== 'x') b.setAttribute('aria-pressed', String((st[b.dataset.g] || '') === b.dataset.v)); });
  }
  // the words chosen given the style: each line they touch built again from its runs (so the marks stay simple: one span per
  // run of the same style, bold inside), and the same words chosen again after
  function build(n, rs) {
    n.replaceChildren();
    let box = null, bk = null;
    for (const x of rs) {
      if (x.br) { n.append(document.createElement('br')); box = null; bk = null; continue; }
      if (!x.t) continue;
      const k = stKey(x);
      if (k === '||') { box = n; bk = k; } else if (bk !== k || box === n || !box) { box = spanEl(x); n.append(box); bk = k; }
      const last = box.lastChild;
      if (x.b) { if (last && last.nodeType === 1 && last.tagName === 'B') last.append(x.t); else { const b = document.createElement('b'); b.textContent = x.t; box.append(b); } }
      else box.append(x.t);
    }
    n.normalize();
    if (!n.firstChild) n.append(document.createElement('br'));
  }
  function posAt(n, off, start) {   // (start: where two runs meet, the place at the head of the later one)
    let left = off, found = null;
    const walk = (x) => {
      if (found) return;
      if (x.nodeType === 3) { if (start ? left < x.length : left <= x.length) found = [x, left]; else left -= x.length; return; }
      if (x.nodeType !== 1) return;
      if (x.tagName === 'BR') { if (left === 0) found = [x.parentNode, [...x.parentNode.childNodes].indexOf(x)]; else left -= 1; return; }
      x.childNodes.forEach(walk);
    };
    walk(n);
    return found || [n, n.childNodes.length];
  }
  function styleSel(g, v) {
    restore();
    const sl = getSelection(); if (!sl.rangeCount) return;
    let r = sl.getRangeAt(0); if (!ed.contains(r.startContainer) || !ed.contains(r.endContainer)) return;
    let held = null;
    if (r.collapsed) {
      const b = topAt(r.startContainer, r.startOffset); if (!b || fixed(b)) return;
      if (g === 'x') return;
      mark(); held = document.createTextNode(INVIS); r.insertNode(held); r = document.createRange(); r.selectNode(held);
    } else mark();
    lastR = r; const ls = selLines();
    let first = -1, last = -1, a = 0, z = 0;
    const todo = ls.map((n, i) => {   // (every line read before any is built again: the range stays as it was while read)
      const rs = runsOf(n, r); let off = 0, any = false;
      for (const x of rs) {
        if (x.sel) {
          if (first < 0) { first = i; a = off; }
          last = i; z = off + x.t.length; any = true;
          if (g === 'x') { delete x.sz; delete x.c; delete x.m; delete x.b; } else if (v) x[g] = v; else delete x[g];
        }
        off += x.t.length;
      }
      return any ? [n, rs] : null;
    });
    todo.forEach((x) => x && build(x[0], x[1]));
    if (first < 0) return;
    const nr = document.createRange(), [sn, so] = held ? posAt(ls[last], z) : posAt(ls[first], a, true), [en, eo] = posAt(ls[last], z);
    nr.setStart(sn, so); nr.setEnd(en, eo);
    sl.removeAllRanges(); sl.addRange(nr); lastR = nr.cloneRange();
    dirty(); syncFmt();
  }
  // words brought in with their forms (clipLines): put at the place written at, the line there cut around them — the words
  // before it joined by the first line brought, the words after it by the last
  const hasWords = (rs) => rs.some((x) => !x.br && x.t.split(INVIS).join('').trim());
  function putLines(ls) {
    const sl = getSelection(); if (!sl.rangeCount) return;
    if (!sl.isCollapsed) document.execCommand('delete');
    const r = sl.getRangeAt(0); if (r.startContainer !== ed && !ed.contains(r.startContainer)) return;
    let cn = r.startContainer, co = r.startOffset, b;
    if (cn === ed) {   // (between lines: at the head of the next words, or on a new line before a picture or a rule)
      b = ed.childNodes[co] || null;
      if (!b) { b = ed.lastChild; if (!b || (b.nodeType === 1 && kind(b) && kind(b) !== 'h' && kind(b) !== 'q')) { b = line(''); ed.append(b); } b = asLine(b); cn = b; co = b.childNodes.length; }
      else if (b.nodeType === 1 && (kind(b) === 'img' || kind(b) === 'hr')) { const n = line(''); b.before(n); b = n; cn = b; co = 0; }
      else { b = asLine(b); cn = b; co = 0; }
    } else {
      b = blockAt(cn); if (!b) return;
      if (b.nodeType === 1 && (kind(b) === 'img' || kind(b) === 'hr')) return;
      b = asLine(b);
    }
    const part = (start) => { const g = document.createRange(); g.selectNodeContents(b); if (start) g.setEnd(cn, co); else g.setStart(cn, co); const d = document.createElement('div'); d.append(g.cloneContents()); return runsOf(d); };
    const A = part(true), Z = part(false), k0 = kind(b);
    let cur = { k: k0, rs: A, fresh: true };
    const blocks = [cur];
    ls.forEach((l) => {
      if (l.k === 'hr') { blocks.push({ hr: true }); cur = { k: '', rs: [], fresh: true }; blocks.push(cur); return; }
      if (!cur.fresh) { cur = { k: l.k, rs: [] }; blocks.push(cur); }
      else if (!hasWords(cur.rs)) cur.k = l.k || (cur === blocks[0] ? k0 : '');
      cur.fresh = false; cur.rs = cur.rs.concat(l.rs);
    });
    const caret = cur.rs.reduce((n, x) => n + (x.br ? 1 : x.t.length), 0);
    if (hasWords(Z) && cur !== blocks[0] && !cur.k && !cur.rs.length) cur.k = k0;
    cur.rs = cur.rs.concat(Z);
    let prev = null, last = null;
    blocks.forEach((x) => {
      const n = x.hr ? rule() : prev ? line('') : b;
      if (prev) prev.after(n);
      prev = n;
      if (x.hr) return;
      if (x.k) n.dataset.k = x.k; else delete n.dataset.k;
      const rs = (x.k === 'h' ? x.rs.map(({ b: _, ...y }) => y) : x.rs).filter((y) => y.br || y.t);
      while (rs.length && rs[rs.length - 1].br) rs.pop();
      build(n, rs);
      if (x === cur) last = n;
    });
    const [pn, po] = posAt(last, caret), nr = document.createRange(); nr.setStart(pn, po); nr.collapse(true);
    sl.removeAllRanges(); sl.addRange(nr); lastR = nr.cloneRange();
    dirty(); syncFmt(); inSight();
  }
  // (with no form worth keeping the words go in as plain words, as the browser types them, so 실행 취소 still takes them back)
  function putClip(dt) {
    const html = dt.getData('text/html'), plain = dt.getData('text/plain').replace(/\u2060/g, '');   // (the joiners of a post copied from here)
    const ls = html ? clipLines(html) : null;
    if (clipRich(ls)) return putLines(ls);
    const t = plain || (ls ? ls.map((l) => (l.k === 'hr' ? '' : l.rs.map((x) => x.t).join(''))).join('\n') : '');
    if (t) document.execCommand('insertText', false, t);
  }
  tp.querySelectorAll('button').forEach((b) => {
    b.addEventListener('mousedown', (e) => e.preventDefault());
    b.addEventListener('click', () => { styleSel(b.dataset.g, b.dataset.v || ''); });
  });
  // 사진 크기 (12.11, the owner): the size under each picture, chosen from a row on it
  let szOpen = null;
  function sizeClose() { if (!szOpen) return false; const [f, row] = szOpen; row.remove(); f.querySelector('.ed-sz').setAttribute('aria-expanded', 'false'); f.classList.remove('sz-on'); szOpen = null; return true; }
  function sizeRow(f) {
    const was = szOpen && szOpen[0] === f; sizeClose(); if (was) return;
    const row = document.createElement('div'); row.className = 'ed-szs'; row.setAttribute('role', 'group'); row.setAttribute('aria-label', '사진 크기');
    row.innerHTML = `<span>${PIC_SZ.map(([v, l]) => `<button type="button" data-v="${v}" aria-pressed="${(f.dataset.s || '') === v}">${l}</button>`).join('')}</span>` +
      `<span class="ed-mv"><button type="button" data-to="previousSibling">${ICON.prev}앞으로</button><button type="button" data-to="nextSibling">${ICON.next}뒤로</button></span>`;
    f.querySelector('.ed-pic').append(row); f.querySelector('.ed-sz').setAttribute('aria-expanded', 'true'); f.classList.add('sz-on'); szOpen = [f, row];
    row.querySelectorAll('[data-v]').forEach((b) => b.addEventListener('click', (e) => {
      e.stopPropagation(); const v = b.dataset.v;
      if ((f.dataset.s || '') !== v) { mark(); if (v) f.dataset.s = v; else delete f.dataset.s; syncCovers(); dirty(); }
      sizeClose(); f.querySelector('.ed-sz').focus({ preventScroll: true });
    }));
    // (its place: past the picture or the words before it, or after it, the lines left empty between not counted; the row
    // stays open and the picture where it is on the screen, to be moved on)
    const mv = [...row.querySelectorAll('[data-to]')], beside = (to) => { let n = f[to]; while (n && !fixed(n) && !n.textContent.trim()) n = n[to]; return n; };
    const ends = () => mv.forEach((b) => { b.disabled = !beside(b.dataset.to); });
    mv.forEach((b) => b.addEventListener('click', (e) => {
      e.stopPropagation(); const y = f.getBoundingClientRect().top, up = b.dataset.to === 'previousSibling';
      mark(); beside(b.dataset.to)[up ? 'before' : 'after'](f); if (!f.nextSibling) f.after(line(''));
      syncCovers(); dirty(); ends(); shb.scrollTop += f.getBoundingClientRect().top - y;
      (b.disabled ? mv.find((x) => !x.disabled) || b : b).focus({ preventScroll: true });
    }));
    ends();
    row.querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
  }
  const outside = (e) => { if (szOpen && !szOpen[1].contains(e.target) && !e.target.closest('.ed-sz')) sizeClose(); };
  s.el.addEventListener('pointerdown', outside);
  // Enter: a subheading is one line (the next is words again); Enter on an empty quote line leaves the quote
  ed.addEventListener('input', (e) => {
    if (e.target === ed) requestAnimationFrame(inSight);   // (not for a caption: its picture may stand taller than the room)
    if (e.inputType === 'insertParagraph') {
      const sl = getSelection(), cur = sl.rangeCount ? topAt(sl.anchorNode, sl.anchorOffset) : null, prev = cur && cur.previousSibling;
      const empty = (n) => n && n.nodeType === 1 && !n.textContent.trim();
      if (kind(cur) === 'q' && kind(prev) === 'q' && empty(cur) && empty(prev)) { delete prev.dataset.k; cur.remove(); caretIn(prev); }
      else {
        [prev, cur].forEach((n) => { if (kind(n) === 'h' && empty(n)) delete n.dataset.k; });
        if (kind(cur) === 'h' && kind(prev) === 'h') delete cur.dataset.k;
      }
    }
    dirty(); onSel(); left = JSON.stringify(spots());
  });
  // (only bold is kept: Ctrl+B is the tools' 굵게; italic, underline and the rest are not made, as they would not be saved)
  ed.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === 'b') { e.preventDefault(); bold(); dirty(); }
    else if (k === 'i' || k === 'u') e.preventDefault();
  });
  ed.addEventListener('beforeinput', (e) => {
    if (/^format/.test(e.inputType) && e.inputType !== 'formatBold') e.preventDefault();
    // (a drop the browser would put in itself, HTML and all, never goes in: the drop above puts in its words)
    else if ((e.inputType === 'insertFromDrop' || e.inputType === 'deleteByDrag') && !(elOf(e.target) || ed).closest('.ed-cap')) e.preventDefault();
    else if (e.target === ed && !e.isComposing && !/^(history|insertComposition)/.test(e.inputType)) mark(!getSelection().isCollapsed ? '' : e.inputType === 'insertText' ? 't' : /^delete/.test(e.inputType) ? 'd' : '');
  });
  const mo = new MutationObserver(syncCovers); mo.observe(ed, { childList: true });
  // (the photos going up now: 저장 pressed meanwhile waits for them; a small one goes up behind, unwaited, as before)
  const ups = new Set();
  const relogin = async () => { setToken(null); $('f-save').disabled = true; const ok = await askPass(isNew ? '글쓰기' : '글 수정'); $('f-save').disabled = false; return ok && !done; };
  const upTrack = (p) => { ups.add(p); const end = () => ups.delete(p); p.then(end, end); return p; };
  function addPhotos(files, at) { return upTrack(putPhotos(files, at)); }
  async function putPhotos(files, at) {
    // (by its name too: Windows gives a phone's HEIC no type)
    const all = files.length; files = files.filter((f) => /^image\//.test(f.type) || /\.(jpe?g|png|gif|webp|avif|heic|heif|bmp)$/i.test(f.name));
    if (files.length < all) toast('열 수 없는 파일이 있어요');
    if (!files.length) return;
    let after = at || (() => { const sel = getSelection(); return sel.rangeCount && ed.contains(sel.anchorNode) ? blockAt(sel.anchorNode) : ed.lastChild; })();
    // (the next picture made smaller while this one goes up)
    let next = shrink(files[0]), bad = 0; next.catch(() => {});
    for (let i = 0; i < files.length; i++) {
      note.textContent = `사진 올리는 중… ${i + 1}/${files.length}`;
      const f = fig('', '', 'large'); f.classList.add('up');
      f.querySelector('img').src = URL.createObjectURL(files[i]);
      mark(); if (after && after.parentNode === ed) after.after(f); else ed.append(f);
      if (!f.nextSibling || f.nextSibling.nodeType !== 1 || f.nextSibling.tagName === 'FIGURE' || kind(f.nextSibling) === 'hr') f.after(line(''));
      after = f; dirty();
      if (!i) { ed.focus({ preventScroll: true }); caretIn(asLine(f.nextSibling), false); onSel(); }   // (the next words go under them)
      const made = next;
      if (i + 1 < files.length) { next = made.then(() => {}, () => {}).then(() => shrink(files[i + 1])); next.catch(() => {}); }
      try { await upOne(f, files[i], made); } catch (e) { if (f.isConnected) bad++; upFailed(f, files[i], e); }   // (and on to the next)
    }
    note.textContent = '';
    if (bad) toast(`사진 ${bad}장을 올리지 못했어요`);
  }
  // one picture up, into its place (made: the picture made smaller, or nothing, to make it again)
  async function upOne(f, file, made) {
    const { blob, small } = await (made || shrink(file));
    const smallP = small ? small() : null; if (smallP) smallP.catch(() => {});   // (drawn while the big one goes up)
    const d = await call('/log/img', { method: 'PUT', body: blob, headers: { 'content-type': blob.type || file.type } });
    f.dataset.key = d.key; f.classList.remove('up', 'failed'); if (f.isConnected) { syncCovers(); dirty(); }   // (one taken out meanwhile may be brought back)
    // the small one goes up behind, saved or not (one not up yet, or that fails, leaves the card the whole picture)
    if (smallP) smallP.then((sb) => sb && call('/log/img/' + d.key + '/t', { method: 'PUT', body: sb, headers: { 'content-type': sb.type } })).catch(() => {});
  }
  // a picture that did not go up stays where it was put, marked, with 다시 올리기 (and its ×); the rest still go up, and
  // 저장 waits until none is left so (12.13: one failing took it out and dropped those after it, unsaid)
  function upFailed(f, file, e) {
    f.classList.remove('up'); f.classList.add('failed');
    let m = f.querySelector('.ed-fail');
    if (!m) {
      m = document.createElement('div'); m.className = 'ed-fail';
      m.innerHTML = '<span class="ed-fail-t"></span><button class="btn sm ed-re" type="button">다시 올리기</button>';
      f.querySelector('.ed-pic').append(m);
      m.querySelector('.ed-re').addEventListener('click', () => {
        f.classList.remove('failed'); f.classList.add('up'); $('f-err').textContent = '';
        upTrack(upOne(f, file, null).catch(async (e2) => {
          // (the session lapsed meanwhile: the password asked again, and the picture sent again)
          if (e2 && e2.status === 401 && await relogin()) return upOne(f, file, null);
          throw e2;
        }).catch((e2) => { if (f.isConnected) { upFailed(f, file, e2); toast('사진 1장을 올리지 못했어요'); } }));
      });
    }
    m.querySelector('.ed-re').hidden = !!(e && e.unreadable);   // (one that cannot be opened: no use trying again; its × takes it out)
    m.querySelector('.ed-fail-t').textContent = e && e.unreadable ? '이 사진은 열 수 없어요' : e && e.status === 413 ? '사진이 너무 커요' : e && e.status === 401 ? '비밀번호 시간이 지났어요' : '올리지 못했어요';
  }
  s.el.querySelectorAll('.sh-body > .row2 input, #f-title, #f-priv').forEach((i) => { i.addEventListener('input', dirty); i.addEventListener('change', dirty); });
  // (words pasted come in as plain words; pictures pasted or dropped go up and come in where they are put)
  const elOf = (n) => (n && n.nodeType !== 1 ? n.parentElement : n);
  ed.addEventListener('paste', (ev) => {
    const cd = ev.clipboardData, files = [...(cd ? cd.files : [])];
    ev.preventDefault();
    if (files.length) return addPhotos(files);
    if (!cd) return;
    const tg = elOf(ev.target);
    if (tg && tg.closest('.ed-cap')) { const t = cd.getData('text/plain'); if (t) document.execCommand('insertText', false, t); return; }
    mark(); putClip(cd);
  });
  // words dragged in (from another page, a document, or from this one to another place in it) come in as pasted words do;
  // a picture here is moved with its own tools, never dragged as a picture's address
  let dragFrom = null;
  ed.addEventListener('dragstart', (ev) => {
    const tg = elOf(ev.target);
    if (tg && tg.closest('.ed-fig, .ed-hr') && !tg.closest('.ed-cap')) { ev.preventDefault(); dragFrom = null; return; }
    const sl = getSelection(); dragFrom = sl.rangeCount && !sl.isCollapsed && ed.contains(sl.anchorNode) && !(tg && tg.closest('.ed-cap')) ? sl.getRangeAt(0).cloneRange() : null;
  });
  ed.addEventListener('dragend', () => { dragFrom = null; });
  const caretAt = (x, y) => {
    if (document.caretRangeFromPoint) return document.caretRangeFromPoint(x, y);
    const c = document.caretPositionFromPoint ? document.caretPositionFromPoint(x, y) : null;
    if (!c) return null; const r = document.createRange(); r.setStart(c.offsetNode, c.offset); r.collapse(true); return r;
  };
  ed.addEventListener('dragover', (ev) => { if ([...ev.dataTransfer.types].includes('Files')) { ev.preventDefault(); ed.classList.add('drop'); } });
  ed.addEventListener('dragleave', () => ed.classList.remove('drop'));
  ed.addEventListener('drop', (ev) => {
    ed.classList.remove('drop');
    const dt = ev.dataTransfer, files = [...dt.files], from = dragFrom; dragFrom = null;
    const tg = elOf(ev.target);
    if (!files.length && tg && tg.closest('.ed-cap')) return;   // (into a caption: plain words, as a field takes them)
    ev.preventDefault();
    const r = caretAt(ev.clientX, ev.clientY);
    if (files.length) {
      let at = null;
      if (r && ed.contains(r.startContainer)) at = blockAt(r.startContainer);
      else for (const n of ed.children) if (n.getBoundingClientRect().top < ev.clientY) at = n;
      return addPhotos(files, at);
    }
    if (!r || !ed.contains(r.startContainer)) return;
    const blk = blockAt(r.startContainer);
    if (blk && blk.nodeType === 1 && (kind(blk) === 'img' || kind(blk) === 'hr')) return;
    ed.focus({ preventScroll: true }); mark();
    const sl = getSelection();
    if (from) {   // (moved within the post: taken from where it was, then put where it is dropped)
      if (from.isPointInRange(r.startContainer, r.startOffset)) return;
      const mark = document.createTextNode(INVIS); r.insertNode(mark);
      sl.removeAllRanges(); sl.addRange(from); document.execCommand('delete');
      if (!mark.isConnected) return;
      r.setStartBefore(mark); r.collapse(true); mark.remove();
    }
    sl.removeAllRanges(); sl.addRange(r); lastR = r.cloneRange();
    putClip(dt);
  });
  // the drafts waiting: one taken up, or thrown away (once a post has gone out the window is that post's: they wait for the next)
  const cards = [...s.el.querySelectorAll('.draft')], more = s.el.querySelector('.dr-more'), uncard = () => { cards.forEach((c) => c.remove()); more?.remove(); };
  if (more) more.addEventListener('click', () => { more.parentNode.classList.add('all'); more.remove(); cards.filter((c) => c.isConnected)[2]?.querySelector('button').focus({ preventScroll: true }); });
  const notUp = () => ed.querySelectorAll('.ed-fig:not([data-key])').length;   // (a photo not up yet is in no draft: said before it is let go)
  const take = async ([from, d, live]) => {
    if ($('f-save').disabled) return toast('저장 중입니다. 잠시만 기다려 주세요.');
    if (notUp() && (!await ask('이어 쓰기', `아직 올라가지 않은 사진 ${notUp()}장이 사라져요. 되돌릴 수 없어요.`, '이어 쓰기') || done)) return;
    if (s.el.dataset.dirty && worth(snap())) {   // (what was typed before waits in its own slot)
      if (!keep()) return;
      free(); did = draftSlot(post && post.id); free = draftHold(did);
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(d.date || '')) $('f-date').value = d.date;
    $('f-title').value = d.title || ''; $('f-cat').value = d.cat || ''; $('f-priv').checked = !!d.private; syncChips(); growT();
    // (the draft goes back with the save it was written over: if another device saved since, 저장 is told, not silent)
    if (post && typeof d.rev === 'string') rev = d.rev;
    if (isNew && d.id && (!from || (!live && draftRead(from)))) { id = d.id; sent = true; lost = d; }   // (sent once, and perhaps up: the same post, unless another window goes on with it)
    researchKey = d.note || (from.startsWith('research-') ? from : researchKey);   // (asked about before it is made public, as ever)
    coverKey = d.cover || ''; fill(d.body || ''); uncard(); dirty();
    undos.length = redos.length = 0; stretch = '';   // (실행 취소 begins here: it never takes the draft itself away)
    if (keep() && from && !live) draftDrop(from);
    ed.focus({ preventScroll: true }); caretIn(ed.lastChild, true); toast('쓰던 글을 불러왔어요');
  };
  cards.forEach((c, i) => {
    const [on, off] = c.querySelectorAll('button');
    on.addEventListener('click', () => take(waits[i]));
    if (off) off.addEventListener('click', async () => { if (!await ask('초안 버리기', `${named(draftName(waits[i][1]))}초안을 버려요. 되돌릴 수 없어요.`, '버리기') || !c.isConnected) return; draftDrop(waits[i][0]); c.remove(); const n = cards.filter((x) => x.isConnected).length - 2; if (more) { if (n > 0) more.textContent = `초안 ${n}개 더 보기`; else more.remove(); } (s.el.querySelector('.draft button') || (isNew ? $('f-title') : ed)).focus({ preventScroll: true }); });
  });
  // closing: what is written stays on this device (and is said to), unless nothing was changed
  const closeAsk = async () => {
    if (saving) return toast('저장 중입니다. 잠시만 기다려 주세요.');
    if (done || !s.el.dataset.dirty) return s.close();
    const d = snap(), words = worth(d), kept = keep(), up = !notUp();
    if (!words && up) return s.close();
    if (await (words && !kept ? ask('글쓰기 닫기', '임시저장에 실패했어요. 닫으면 쓰던 내용이 사라지고, 되돌릴 수 없어요.', '버리고 닫기')
      : !up ? ask('글쓰기 닫기', `아직 올라가지 않은 사진 ${notUp()}장이 사라져요. 되돌릴 수 없어요.`, '버리고 닫기')
        : ask('글쓰기 닫기', d.private ? '쓰던 내용은 초안으로 남아요. 비공개 초안은 이 탭을 닫으면 사라져요.' : '쓰던 내용은 이 기기에 초안으로 남아요.', '닫기', true)) && !done) s.close();
  };
  const vis = () => { if (document.visibilityState === 'hidden' && s.el.dataset.dirty) keep(); };
  const checkpoint = () => { if (!done && s.el.dataset.dirty) keep(); };
  window.addEventListener('pagehide', checkpoint);
  $('f-priv').addEventListener('change', checkpoint);
  document.addEventListener('visibilitychange', vis);
  s.onclose = () => {
    if (s.el.dataset.dirty) keep(); else clearTimeout(saveT);
    done = true; free();   // (a field's change, as it goes, keeps nothing more)
    document.querySelector('.toast button')?.parentNode.classList.remove('on');   // (되돌리기 goes with the window)
    window.removeEventListener('pagehide', checkpoint); window.removeEventListener('beforeunload', leave); document.removeEventListener('keydown', undoKey);
    document.removeEventListener('visibilitychange', vis); document.removeEventListener('selectionchange', onSel); mo.disconnect();
  };
  s.el.querySelector('[data-x]').addEventListener('click', closeAsk);
  s.onesc = () => { if (sizeClose()) return; if (!tp.hidden) { tpToggle(false); fb.t.focus({ preventScroll: true }); return; } if (!view.hidden) return $('f-prev').click(); closeAsk(); };
  $('f-photo').addEventListener('click', () => $('f-file').click());
  $('f-file').addEventListener('change', async (ev) => { const files = [...ev.target.files]; ev.target.value = ''; addPhotos(files); });
  // The sample stays inside the editor. No links, list mutations, network requests or saved preview data.
  const sample = $('f-card'), sampleBox = sample.querySelector('.lead-ol');
  let sampleText = '';
  const previewHead = document.createElement('header');
  previewHead.hidden = true;
  previewHead.className = 'log-pre-head';
  const previewToc = el('details','log-toc log-pre-toc');
  previewToc.hidden = true;
  view.before(previewHead,previewToc);
  function previewFormat() {
    previewToc.hidden = true;
    if (view.hidden) return;
    view.dataset.format = postStyle($('f-cat').value);
    window.dispatchEvent(new CustomEvent('log-preview',{detail:view}));
    const headings = [...view.querySelectorAll('h2.b-h')];
    const layout = contentsLayout(view.dataset.format,headings.length);
    if (!layout.show) return;
    previewToc.hidden = false;
    previewToc.open = layout.open;
    previewToc.classList.toggle('own-no', ownNumbers(headings.map(h => h.textContent)));
    previewToc.replaceChildren(el('summary','',layout.label));
    for (const h of headings) {
      const jump = el('button','pre-jump');
      jump.type = 'button'; jump.innerHTML = `<span>${tie(esc(h.textContent))}</span>`;
      jump.onclick = () => h.scrollIntoView({block:'start'});
      previewToc.append(jump);
    }
    fitTitles(previewToc);
  }
  $('f-cat').addEventListener('input', previewFormat);
  function showSample() {
    previewHead.hidden = view.hidden;
    if (!view.hidden) {
      previewHead.innerHTML = '<div class="a-meta"></div><h2 class="a-title"></h2><p class="a-by"></p>';
      previewHead.querySelector('.a-meta').textContent = [$('f-priv').checked ? '비공개' : '', $('f-cat').value.trim()].filter(Boolean).join(' · ');
      previewHead.querySelector('.a-title').innerHTML = phrases($('f-title').value.trim() || '제목 미정');
      fitTitles(previewHead);
      previewHead.querySelector('.a-by').textContent = ['안요환', showDate($('f-date').value)].filter(Boolean).join(' · ');
    }
    if (sample.hidden || !sample.open) return;
    const at = post ? posts.findIndex((x) => x.id === post.id) : -1;
    sampleBox.innerHTML = leadTile({ id: '', title: $('f-title').value.trim() || '제목 미정', date: $('f-date').value,
      cat: $('f-cat').value.trim(), private: $('f-priv').checked, excerpt: sampleText, cover: '' }, null, at < 0 ? posts.length + 1 : posts.length - at);
    const link = sampleBox.querySelector('a'); link.removeAttribute('href'); link.removeAttribute('data-id');   // (a picture of the card, not a way to it)
    fitTitles(sampleBox);
  }
  sample.addEventListener('toggle', showSample);
  for (const field of ['f-title', 'f-date', 'f-cat', 'f-priv']) $(field).addEventListener('input', showSample);
  let wroteAt = 0;
  $('f-prev').addEventListener('click', () => {
    if (view.hidden && ups.size) { toast('사진을 올린 뒤 미리보기를 열어 주세요'); return; }
    const on = view.hidden, edge = bar.getBoundingClientRect().bottom, was = on && bar.classList.contains('stuck') ? wordsAt(ed) : [];
    if (on) wroteAt = shb.scrollTop;
    view.hidden = !on; ed.parentElement.hidden = on; $('f-prev').textContent = on ? '쓰기' : '미리보기';
    Object.values(fb).forEach((b) => { b.disabled = on; }); if (on) { tpToggle(false); sizeClose(); }
    $('f-photo').disabled = on;
    sample.hidden = !on || !!curCover(); showSample();
    if (on) {
      const body = text();
      if (!sample.hidden) { sampleText = firstWords(body); showSample(); }
      // (the pictures from where the editor has them: there at once, at their height, not asked for again)
      view.innerHTML = [...ed.querySelectorAll('.ed-fig[data-key]')].reduce((t, f) => t.replaceAll(smallUrl(f.dataset.key), f.querySelector('img').src).replaceAll(imgUrl(f.dataset.key), f.querySelector('img').src), render(body)) || '<p class="note">본문이 비어 있어요</p>';
      fitTitles(view); fadeIn(view, '.sl img'); trays(view);
    } else { sampleBox.replaceChildren(); sampleText = ''; syncFmt(); }
    previewFormat();
    // (the words in sight stay there; back at the writing, it is as it was left)
    if (on) shb.scrollTop += moved(was, wordsAt(view), edge); else { shb.scrollTop = wroteAt; if (matchMedia('(pointer: fine)').matches) restore(); }
  });
  // ── 집필 모드 (12.19) ──
  // the title: one line of words that grows as it wraps; Enter goes on to the words (a title has no second paragraph)
  const tEl = $('f-title'), catIn = $('f-cat');
  const growT = () => { tEl.style.height = 'auto'; tEl.style.height = tEl.scrollHeight + 'px'; };
  tEl.addEventListener('input', () => {
    if (/[\r\n]/.test(tEl.value)) { const at = tEl.selectionStart; tEl.value = tEl.value.replace(/[\r\n]+/g, ' '); tEl.setSelectionRange(at, at); }
    growT();
  });
  tEl.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing || e.metaKey || e.ctrlKey) return;
    e.preventDefault(); ed.focus({ preventScroll: true }); caretIn(ed.firstChild || ed, false); onSel(); inSight();
  });
  requestAnimationFrame(growT); if (document.fonts) document.fonts.ready.then(growT);
  if (window.ResizeObserver) { let w0 = 0; new ResizeObserver(([en]) => { const w = Math.round(en.contentRect.width); if (w !== w0) { w0 = w; growT(); } }).observe(shb); }
  // the category: the ones used before as chips, one chosen at a time (the same pressed again lets it go); another typed in
  const chips = [...s.el.querySelectorAll('.wm-chip')];
  const syncChips = () => { const v = catIn.value.trim(); chips.forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.cat === v))); };
  chips.forEach((c) => c.addEventListener('click', () => { catIn.value = catIn.value.trim() === c.dataset.cat ? '' : c.dataset.cat; catIn.dispatchEvent(new Event('input', { bubbles: true })); }));
  catIn.addEventListener('input', syncChips); syncChips();
  // keys: Ctrl/⌘+Enter 올리기 (저장); Ctrl/⌘+S keeps what is written on this device now (never the browser's own 저장)
  s.el.addEventListener('keydown', (e) => {
    if (!(e.metaKey || e.ctrlKey) || e.altKey || e.isComposing) return;
    if (e.key === 'Enter') { e.preventDefault(); if (!$('f-save').disabled) $('f-save').click(); }
    else if (e.key.toLowerCase() === 's') { e.preventDefault(); keep(); }
  });
  // as one writes: "## " (or "# ") at a line's head makes it a subheading, "> " a quote; "---" and Enter a divider
  const plainLine = (n) => { while (n && n.parentNode !== ed) n = n.parentNode; return n && n.nodeType === 1 && n.tagName === 'DIV' && !n.dataset.k ? n : null; };
  ed.addEventListener('input', (e) => {
    if (e.inputType !== 'insertText' || !/^[ \u00a0]$/.test(e.data || '') || e.isComposing) return;
    const sl = getSelection(); if (!sl.rangeCount || !sl.isCollapsed) return;
    const ln = plainLine(sl.anchorNode); if (!ln) return;
    const r = document.createRange(); r.setStart(ln, 0); r.setEnd(sl.anchorNode, sl.anchorOffset);
    const m = /^(#{1,3}|>)[ \u00a0]$/.exec(r.toString()); if (!m) return;
    mark(); const rest = ln.textContent.slice(m[0].length);
    ln.replaceChildren(); putInline(ln, rest); ln.dataset.k = m[1] === '>' ? 'q' : 'h';
    caretIn(ln, false); dirty(); onSel();
  });
  ed.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.shiftKey || e.isComposing || e.metaKey || e.ctrlKey) return;
    const sl = getSelection(); if (!sl.rangeCount || !sl.isCollapsed) return;
    let ln = sl.anchorNode; while (ln && ln.parentNode !== ed) ln = ln.parentNode;   // (a divider also ends a quote)
    if (!ln || ln.nodeType !== 1 || ln.tagName !== 'DIV' || ln.dataset.k === 'h' || ln.dataset.k === 'hr' || !/^(-{3,}|\*{3,}|—-*|_{3,})$/.test(ln.textContent.trim())) return;
    e.preventDefault(); mark();
    const d = rule(); ln.replaceWith(d);
    let nx = d.nextSibling; if (!nx || kind(nx)) { nx = line(''); d.after(nx); }
    caretIn(nx, false); dirty(); onSel(); inSight();
  });
  // (on a phone the screen is the part the keyboard leaves: the bar and the tools stay in sight over it)
  const vv = window.visualViewport;
  if (vv && matchMedia('(pointer: coarse)').matches) {
    const fit = () => { if (!s.el.isConnected) { vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit); return; } s.el.style.height = vv.height + 'px'; s.el.style.top = vv.offsetTop + 'px'; };
    vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); fit();
  }
  $('f-save').addEventListener('click', async function save() {
    if (saving || done) return;
    const date = $('f-date').value, title = $('f-title').value.trim();
    if (!title) { $('f-err').textContent = '제목을 써 주세요'; $('f-title').addEventListener('input', () => { $('f-err').textContent = ''; }, { once: true }); return $('f-title').focus(); }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { $('f-err').textContent = '날짜를 골라 주세요'; $('f-date').addEventListener('input', () => { $('f-err').textContent = ''; }, { once: true }); return $('f-date').focus(); }
    // (a photo still going up: waited for, then saved as it then stands; one that fails stays marked, and nothing is saved)
    if (ups.size || ed.querySelector('.ed-fig.up')) {
      $('f-save').disabled = true; $('f-err').textContent = '';
      while (ups.size) await Promise.allSettled([...ups]);
      if (done) return;
      $('f-save').disabled = false;
      if (ed.querySelector('.ed-fig.up')) { $('f-err').textContent = '사진이 다 올라간 뒤에 저장해 주세요'; return; }
      return save();
    }
    const bad = ed.querySelector('.ed-fig.failed');
    if (bad) { $('f-err').textContent = '올라가지 않은 사진이 있어요'; bad.scrollIntoView({ block: 'center' }); return (bad.querySelector('.ed-re:not([hidden])') || bad.querySelector('.ed-x')).focus({ preventScroll: true }); }
    const bodyText = text();
    if (researchKey && !$('f-priv').checked && (!await ask('연구노트 공개', '인용 문장과 출처가 들어 있는 글을 누구나 볼 수 있게 돼요.', '공개하기', true) || saving || done)) return;
    const data = { date, title, cat: $('f-cat').value.trim(), body: bodyText, private: $('f-priv').checked, cover: coverOf(bodyText, curCover()) };
    saving = true; sent = isNew; $('f-save').disabled = true; $('f-err').textContent = '';
    keep(); status.classList.remove('failed'); status.textContent = isNew && !rev ? '올리는 중' : '저장 중';
    try {
      // (a new post sent before, its answer lost: it may stand there, and have been written on elsewhere since; '-' is asked about)
      if (isNew && lost && !rev) { const up = await call('/log/p/' + id).then((r) => r.post, (e) => { if (!e.status) throw e; }); if (up) rev = draftChanged(up, lost) ? '-' : up.rev; }
      const d = await call('/log/p/' + id, { method: 'PUT', body: { ...data, ...(rev ? { base: rev } : {}), ...(force ? { force: true } : {}) }, timeout:25000 });
      saving = force = false; lost = null;
      if (d?.post?.rev) rev = d.post.rev;
      if (done) return;
      const changed = draftChanged(data,snap()) || ups.size || ed.querySelector('.ed-fig.up, .ed-fig.failed');
      if (changed) {
        // This response covers only what was actually sent. Keep typing in
        // this sheet, attached to the very same post on all subsequent saves.
        // (the page under this window shows it too, should the window be closed without another 저장)
        if (d?.post && d?.entry) { keepPost(d.post); placeEntry(plainPost(d.entry)); keepListO(); if (shownId === id) drawPost(d.post); else if (!params().p) refreshVisibleList(); }
        else dropPost(id);
        Object.assign(base,data);
        if (did.startsWith(id + '~')) keep();
        else { const was = did; did = draftSlot(id); free(); free = draftHold(did); if (keep()) draftDrop(was); }
        uncard(); $('f-save').textContent = '저장';
        $('f-save').disabled = false;
        $('f-err').textContent = '저장한 뒤에 변경된 내용이 있어요. 한 번 더 저장해 주세요.';
        return;
      }
      done = true; clearTimeout(saveT); draftDrop(did);
      // (the post and its place in the list as the server keeps them: shown at once, without asking again; the list behind it)
      if (d && d.post && d.entry) { keepPost(d.post); placeEntry(plainPost(d.entry)); keepListO(); loadList().then((ch) => { if (ch && shownId === id) refreshReadOn(); }).catch(() => {}); }
      else { dropPost(id); await loadList(); }
      s.close(); toast(!data.private && data.date > kstToday() ? '예약했어요' : data.private && !(post && post.private) ? (isNew ? '올렸어요' : '저장했어요') + ' · 제목만 공개돼요' : isNew ? '올렸어요' : '저장했어요'); go('?p=' + id, !isNew);
    } catch (e) {
      // (what stands there now is that very save, not another device's: this one goes on from it, nothing asked)
      const up = lost && e.status === 409 && await call('/log/p/' + id).then((r) => r.post, () => null);
      saving = false; if (up && !done && !draftChanged(lost, up)) { rev = up.rev; lost = null; return save(); }
      uncard(); $('f-save').disabled = false; if (!done) keep(); fail(e, $('f-err'));
      lost = data; if (!e.status) $('f-err').textContent = '답이 없어요. 다시 눌러 주세요';   // (pressed again, it is the same post)
      // (the session lapsed: its key let go — kept, every 저장 after failed the same — the password asked again over what is
      // written, and the same post sent again) (12.13)
      if (e && e.status === 401 && !done && await relogin()) { $('f-err').textContent = ''; return save(); }
      if (e && e.status === 409 && e.data && e.data.error === 'conflict' && !done) {
        const yes = await (e.data.gone ? ask('다시 저장', '다른 기기에서 지운 글이에요. 지금 쓴 내용으로 다시 올려요.', '다시 저장', true)
          : ask('덮어쓰기', '다른 기기에서 이 글을 먼저 고쳤어요. 거기서 고친 내용이 사라지고, 되돌릴 수 없어요.', '덮어쓰기'));
        if (done) return;
        if (yes) { force = true; $('f-err').textContent = ''; return save(); }
        $('f-err').textContent = '저장하지 않았어요. 쓴 내용은 초안으로 남아 있어요.';
      }
    }
  });
  if (incoming) take(['', incoming]);
  setTimeout(() => { if (incoming || !s.el.contains(document.activeElement)) (cards[0]?.querySelector('button') || (isNew ? $('f-title') : ed)).focus({ preventScroll: true }); }, 350);
}

async function fail(e, where, what) {   // what: the act that failed, 저장하지 unless told
  const msg = e && e.status === 401 ? '비밀번호 시간이 지났어요. 다시 눌러 주세요' : e && e.status === 413 ? '글이 너무 길어요' : e && e.data && e.data.error === 'bad_date' ? '날짜를 골라 주세요' : (what || '저장하지') + ' 못했어요. 잠시 뒤 다시 해 주세요';
  if (where) where.textContent = msg; else toast(msg);
}
let tt = 0;
function toast(msg, label, act) {   // (act: what its one button does)
  let t = document.querySelector('.toast'); if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.append(t); }
  t.textContent = msg;
  if (act) { const b = el('button', '', label); b.type = 'button'; b.onclick = () => { t.classList.remove('on'); act(); }; t.append(b); }
  t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), act ? 6000 : 2200);
}

let stayAt = -1, tries = 0;   // (a step being taken back again: the place it goes to)
window.addEventListener('popstate', () => {
  went = 0;
  const was = hereAt, at = hereAt = (history.state || {}).i || 0;
  if (stayAt < 0 && topSheet()) { stayAt = was; tries = 3; history.go(was - at || 1); return; }
  if (stayAt >= 0) { if (at !== stayAt && tries--) { history.go(stayAt - at); return; } stayAt = -1; if (closeTop()) return; }
  if (vw) { vw.finish(); if (params().p === shownId) return; }
  else if (viewerAgain()) return;
  if (shownId && params().p === shownId && app.querySelector('.a-body')) { if (Number.isFinite(history.state?.y)) window.scrollTo(0, history.state.y); else toSection(); return; }   // (a part of the post shown)
  saveSpot(); if (!params().q) shutFind();
  returning = true; route();
});
(async () => {
  loadToken(); draftSweep(); askUnread();
  researchImport();
  // what was seen last time comes up at once (and a post linked to straight away, as soon as it comes, the list not waited
  // for), while the list is asked for again; then only what changed is drawn again, where it stands
  const c = keptList();
  if (c) { posts = c; loaded = true; }
  const first = params().p, drawn = !!(c || first);
  const shown = drawn ? route().then(() => viewerAgain()) : null;
  let changed = false;
  // (a server that hangs: 다시 시도 is offered from here on, and the list still drawn if it comes)
  const slow = drawn ? 0 : setTimeout(loadFail, 8500);
  try { changed = await loadList(true); clearTimeout(slow); }
  catch (e) {
    clearTimeout(slow);
    if (!c) listErr = true;
    if (shown) { await shown; if (!params().p && !c) loadFail(); return; }   // (kept or linked: what is on the page stays)
    loadFail(); return;
  }
  if (!shown) { await route(); viewerAgain(); return; }
  await shown;
  if (params().p) { if (shownId === params().p) refreshReadOn(); return; }
  if (changed && !document.querySelector('.sheet')) refreshVisibleList();
})();

// the page and its files kept on this device (sw.js), once this visit has what it needs: the next one opens from there
if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {}));
