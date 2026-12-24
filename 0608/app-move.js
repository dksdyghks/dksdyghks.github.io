// 책장 (app.js's part): the menu of a paper or a folder, with the folders to move it to opening beside it (a mouse, the
// keyboard) or on the next page of the same sheet (a finger); and the move itself, undone from the toast
import { shared, $, esc, el, S, I, fileById, folderById, childFolders } from './app.js';
import { render } from './app-draw.js';
import { doOps } from './app-list.js';
import { MI, marksRow, closeMenus, onMenuPop, noteScroll, toast, hideToast, promptBox, rid } from './app-ui.js';

const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const CHEV = '<svg viewBox="0 0 24 24"><path d="M9.5 5.5l6.5 6.5-6.5 6.5"/></svg>';
const HERE = '<span class="here-tag">지금 여기</span>';
const okKids = (id, o) => childFolders(id).filter((f) => !o.banned.has(f.id));
// what was used last, a finger or a mouse: an iPad has both
let lastPointer = '';
addEventListener('pointerdown', (e) => { lastPointer = e.pointerType; }, { capture: true, passive: true });
addEventListener('keydown', () => { lastPointer = 'key'; }, { capture: true, passive: true });

/* what is asked: {items, head, from: the folder it is in, banned: folders it cannot go to, only: straight to the folders}
   what is answered: null · {k} a row of the menu · {to} a folder (null: the top) · {fresh} a new folder first */
const ask = (rect, o) => (lastPointer === 'touch' || lastPointer === 'pen' || innerWidth < 600 ? askSheet(o) : askSide(rect, o));
const rowHtml = (k, t, c, more, on) => `<button type="button" role="menuitem" tabindex="-1" class="mi-b ${c || ''}" data-k="${k}"${more ? ' data-sub="folders" aria-haspopup="menu" aria-expanded="false"' : ''}>${MI[k] ? `<i class="mi">${MI[k]}</i>` : ''}<span>${esc(t)}</span>${more ? `<i class="mi-go">${CHEV}</i>` : on ? `<i class="mi-on" role="img" aria-label="켜짐">${I.check}</i>` : ''}</button>`;
const itemsHtml = (items) => items.map(([k, t, c, on]) => (k === '-' ? '<hr>' : k === 'marks' ? marksRow(t) : rowHtml(k, t, c, k === 'move', on))).join('');
const headHtml = (h) => (h ? `<div class="menu-h"><b>${esc(h.title)}</b>${h.sub ? `<span>${esc(h.sub)}</span>` : ''}</div>` : '');
function place(m, rect) {
  const W = innerWidth, H = innerHeight, mw = m.offsetWidth, mh = m.offsetHeight, left = Math.max(8, Math.min(W - mw - 8, rect.right - mw)), below = rect.bottom + mh + 8 < H;
  m.style.left = left + 'px'; m.style.top = (below ? rect.bottom + 6 : Math.max(8, rect.top - mh - 6)) + 'px';
  m.style.transformOrigin = `${Math.round(Math.min(mw, Math.max(0, rect.right - left)))}px ${below ? 0 : mh}px`;
}

/* ---------- beside the menu (a mouse, the keyboard) ---------- */
const AIM = { open: 70, pause: 130, step: 3, far: 10, back: 420, steep: 4.6, pad: 10, doubt: 90 };
function askSide(rect, o) {
  return new Promise((res) => {
    closeMenus();
    const from = document.activeElement, w = el('div', 'menu-wrap', ''), P = [];   // P: the panels, the first menu then each one beside it
    let act = [], trail = [], openT = 0, hold = null, over = false, missT = 0;
    document.body.append(w);
    const foldersHtml = (id) => {
      const row = (f) => { const more = okKids(f.id, o).length > 0, here = f.id === o.from; return `<button type="button" role="menuitem" tabindex="-1" class="mi-b" data-to="${f.id}"${here ? ' aria-disabled="true"' : ''}${more ? ` data-sub="${f.id}" aria-haspopup="menu" aria-expanded="false"` : ''}><i class="mi">${I.folder}</i><span>${esc(f.name)}</span>${here ? HERE : ''}${more ? `<i class="mi-go">${CHEV}</i>` : ''}</button>`; };
      const top = id === null;
      return `${top ? `<button type="button" role="menuitem" tabindex="-1" class="mi-b" data-to=""${o.from === null ? ' aria-disabled="true"' : ''}><i class="mi">${I.home}</i><span>책장 (맨 위)</span>${o.from === null ? HERE : ''}</button><hr>` : ''}<div class="sc" role="none"><div class="sc-in" role="none">${okKids(id, o).map(row).join('')}</div></div>${top ? `<hr><button type="button" role="menuitem" tabindex="-1" class="mi-b" data-fresh><i class="mi">${MI.newfolder}</i><span>새 폴더</span></button>` : ''}`;
    };
    const shade = (m) => { const s = $('.sc', m), i = s && $('.sc-in', s); if (!i) return; const f = () => { s.classList.toggle('up', i.scrollTop > 2); s.classList.toggle('dn', i.scrollTop + i.clientHeight < i.scrollHeight - 2); }; f(); return f; };
    const rows = (d) => $$('.mi-b', P[d].m);
    const mark = (d, b) => { if (act[d] === b) return; if (act[d]) act[d].classList.remove('act'); act[d] = b; if (b) b.classList.add('act'); };
    const topOf = (b, m) => { let y = m.offsetTop, n = b; while (n && n !== m) { y += n.offsetTop - (n.offsetParent && n.offsetParent !== m ? n.offsetParent.scrollTop : 0); n = n.offsetParent; } const s = b.closest('.sc-in'); return y - (s && s !== b.offsetParent ? s.scrollTop : 0); };
    function closeFrom(d) { missT = 0;   // the panels from the d-th on
      clearTimeout(openT); drop();
      while (P.length > d) { const p = P.pop(), i = P.length; act.length = Math.min(act.length, i); if (p.by) { p.by.classList.remove('open'); p.by.setAttribute('aria-expanded', 'false'); } p.m.classList.remove('in'); p.m.inert = true; setTimeout(() => p.m.remove(), 130); }
    }
    function openSub(d, b) {   // the panel beside row b of the d-th
      if (P[d + 1] && P[d + 1].by === b) return P[d + 1];
      closeFrom(d + 1);
      const up = P[d].m, m = el('div', 'menu n sub', foldersHtml(b.dataset.sub === 'folders' ? null : b.dataset.sub));
      m.setAttribute('role', 'menu'); m.setAttribute('aria-label', b.dataset.sub === 'folders' ? '옮길 곳' : $('span', b).textContent); m.id = 'side' + (d + 1);
      w.append(m);
      const W = innerWidth, H = innerHeight, sc = $('.sc-in', m), mw = m.offsetWidth, GAP = 5;
      if (sc) sc.style.maxHeight = Math.max(100, Math.min(8.74 * 40, H - 16 - (m.offsetHeight - sc.offsetHeight))) + 'px';
      const R = up.offsetLeft + up.offsetWidth + GAP, L = up.offsetLeft - GAP - mw, was = P[d].side || 1;
      const fitR = R + mw + 8 <= W, fitL = L >= 8, side = was > 0 ? (fitR || !fitL ? 1 : -1) : (fitL || !fitR ? -1 : 1);
      const x = Math.max(8, Math.min(W - mw - 8, side > 0 ? R : L)), y = Math.max(8, Math.min(H - m.offsetHeight - 8, topOf(b, up) - 5));
      m.style.cssText += `;left:${x}px;top:${y}px;--fx:${side > 0 ? -6 : 6}px`;
      const f = shade(m); if (sc) sc.addEventListener('scroll', () => { f(); const n = P.findIndex((p) => p.m === m); if (n > 0 && P[n + 1]) closeFrom(n + 1); }, { passive: true });
      void m.offsetWidth; m.classList.add('in');
      b.classList.add('open'); b.setAttribute('aria-expanded', 'true'); b.setAttribute('aria-controls', m.id); mark(d, b);
      return (P[d + 1] = { m, by: b, side, box: { l: x, r: x + mw, t: y, b: y + m.offsetHeight } });
    }
    /* ----- the pointer on its way to the side menu: other rows it crosses stay quiet ----- */
    function toward(box, side) {
      const p = trail[trail.length - 1]; let q = null;
      for (let i = trail.length - 2; i >= 0; i--) { const t = trail[i]; if (p.t - t.t > AIM.back) break; q = t; if (Math.hypot(p.x - t.x, p.y - t.y) >= AIM.far) break; }
      if (!q || Math.hypot(p.x - q.x, p.y - q.y) < 2) return true;   // too small a movement to say: the pause decides
      const dx = (p.x - q.x) * side, dy = p.y - q.y, edge = side > 0 ? box.l : box.r;
      if (dx <= 0) return false;
      if (Math.abs(dy) > AIM.steep * dx) return doubt(p.t);
      const y = q.y + dy * ((edge - q.x) * side) / dx;             // where this line meets the side menu's near edge
      if (y < box.t - AIM.pad || y > box.b + AIM.pad) return doubt(p.t);
      missT = 0; return true;
    }
    // a shaky or curved start: still nearing the side menu but aimed past it, let through for a moment
    function doubt(t) { if (!missT) missT = t; return t - missT < AIM.doubt; }
    function drop() { if (hold) { clearInterval(hold.id); hold = null; } }
    function take(d, b) { closeFrom(d + 1); mark(d, b); if (b && b.dataset.sub) openT = setTimeout(() => { if (act[d] === b && P[d]) openSub(d, b); }, AIM.open); }
    function wait(d, b) {
      if (hold && hold.d === d) { hold.b = b; return; }
      drop();
      hold = { d, b, x: trail[trail.length - 1].x };
      hold.id = setInterval(() => { const p = trail[trail.length - 1], side = P[d + 1] ? P[d + 1].side : 1, gone = (p.x - hold.x) * side; hold.x = p.x; if (gone < AIM.step) { const h = hold; drop(); take(h.d, h.b); } }, AIM.pause);
    }
    function move(e) {
      if (over || e.pointerType === 'touch') return;
      trail.push({ x: e.clientX, y: e.clientY, t: e.timeStamp }); if (trail.length > 60) trail.shift();
      if (document.activeElement && document.activeElement.matches('.menu-wrap .mi-b')) P[0].m.focus({ preventScroll: true });
      const m = e.target.closest && e.target.closest('.menu'), d = P.findIndex((p) => p.m === m);
      if (d < 0) { drop(); if (!P[P.length - 1].by || P.length === 1) mark(P.length - 1, null); return; }
      const b = e.target.closest('.mi-b') || (e.target.closest('.menu-marks') ? null : undefined);
      if (b === undefined) { drop(); return; }                       // a heading, a rule, the edge: nothing changes
      const child = P[d + 1];
      if (hold && hold.d < d) drop();
      if (!child) { if (act[d] !== b) take(d, b); return; }
      if (b === child.by) { drop(); missT = 0; mark(d, b); if (act[d + 1] && !P[d + 2]) mark(d + 1, null); return; }
      if (toward(child.box, child.side)) wait(d, b); else take(d, b);
    }
    /* ----- the keys ----- */
    const focusAt = (d, b) => { if (!b) return; if (P[d + 1] && P[d + 1].by !== b) closeFrom(d + 1); mark(d, b); b.focus({ preventScroll: true }); b.scrollIntoView({ block: 'nearest' }); };
    const into = (d, b) => { openSub(d, b); const r = rows(d + 1); focusAt(d + 1, r.find((x) => !x.hasAttribute('aria-disabled')) || r[0]); };
    function key(e) {
      if ($('.sheet-wrap')) return;
      const d = P.length - 1, a = document.activeElement, D = Math.max(0, P.findIndex((p) => p.m.contains(a) && a !== p.m)), at = a && a.matches('.mi-b') ? a : act[d] || null, dd = a && a.matches('.mi-b') ? D : d;
      const r = rows(dd), i = r.indexOf(at);
      if (['Escape', 'ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowLeft', 'Home', 'End', 'Tab'].includes(e.key)) { e.preventDefault(); e.stopPropagation(); }
      clearTimeout(openT); drop();
      if (e.key === 'Escape' || e.key === 'ArrowLeft') { if (P.length > 1 && (dd > 0 || e.key === 'Escape')) { const by = P[Math.max(1, dd)].by, n = Math.max(1, dd); closeFrom(n); focusAt(n - 1, by); } else if (e.key === 'Escape') done(null); }
      else if (e.key === 'ArrowDown') focusAt(dd, r[(i + 1) % r.length]);
      else if (e.key === 'ArrowUp') focusAt(dd, r[i <= 0 ? r.length - 1 : i - 1]);
      else if (e.key === 'Home') focusAt(dd, r[0]);
      else if (e.key === 'End') focusAt(dd, r[r.length - 1]);
      else if (e.key === 'ArrowRight') { if (at && at.dataset.sub) into(dd, at); }
      else if (e.key === 'Tab') { const all = $$('button', P[dd].m), j = all.indexOf(a); const n = all[(j + (e.shiftKey ? -1 : 1) + all.length) % all.length]; if (n.matches('.mi-b')) focusAt(dd, n); else n.focus(); }
      else if ((e.key === 'Enter' || e.key === ' ') && at && a === P[0].m) { e.preventDefault(); at.dataset.sub === 'folders' ? into(dd, at) : choose(at); }
      else if ((e.key === 'Enter' || e.key === ' ') && at && at.dataset.sub === 'folders') { e.preventDefault(); into(dd, at); }
    }
    function choose(b) {
      if (b.hasAttribute('aria-disabled')) return;
      if (b.dataset.sub === 'folders') { const d = P.findIndex((p) => p.m.contains(b)); openSub(d, b); return; }
      if ('fresh' in b.dataset) done({ fresh: 1 }); else if (b.dataset.to !== undefined) done({ to: b.dataset.to || null }); else if (b.dataset.k) done({ k: b.dataset.k });
    }
    const gone = () => done(null);
    w._close = gone;
    function done(v) {
      if (over) return; over = true; clearTimeout(openT); drop();
      document.removeEventListener('keydown', key, true); document.removeEventListener('pointermove', move, true); removeEventListener('resize', gone);
      w.classList.remove('in'); w.classList.add('out'); w.style.pointerEvents = 'none'; setTimeout(() => w.remove(), 140);
      if (from && from.isConnected) from.focus({ preventScroll: true });
      res(v);
    }
    const m0 = el('div', 'menu n' + (o.only ? ' sub in' : ''), o.only ? foldersHtml(null) : headHtml(o.head) + itemsHtml(o.items));
    m0.setAttribute('role', 'menu'); m0.tabIndex = -1; m0.setAttribute('aria-label', o.only ? '옮길 곳' : o.head.title);
    w.append(m0); P[0] = { m: m0, side: 1 };
    if (o.only) { const sc = $('.sc-in', m0); sc.style.maxHeight = Math.max(100, Math.min(8.74 * 40, innerHeight - rect.bottom - 24 - (m0.offsetHeight - sc.offsetHeight))) + 'px'; m0.style.setProperty('--fx', '0px'); const f = shade(m0); sc.addEventListener('scroll', () => { f(); if (P[1]) closeFrom(1); }, { passive: true }); }
    place(m0, rect); requestAnimationFrame(() => w.classList.add('in'));
    m0.focus({ preventScroll: true });
    document.addEventListener('keydown', key, true); document.addEventListener('pointermove', move, true); addEventListener('resize', gone);
    w.addEventListener('click', (e) => { const b = e.target.closest('.mi-b, .menu-marks button'); if (b) choose(b); else if (!e.target.closest('.menu')) done(null); });
    w.addEventListener('contextmenu', (e) => { e.preventDefault(); if (!e.target.closest('.menu')) done(null); });
  });
}

/* ---------- a finger: one sheet, its pages side by side ---------- */
function askSheet(o) {
  return new Promise((res) => {
    closeMenus();
    const from = document.activeElement, w = el('div', 'menu-wrap as-sheet', `<div class="menu n pgs${o.only ? ' solo' : ''}" role="dialog" aria-modal="true" aria-label="${o.only ? '옮길 곳' : '파일 메뉴'}" tabindex="-1"><div class="pgs-in"></div></div>`), box = $('.pgs-in', w), pages = [];
    let over = false, depth = 0, quiet = performance.now() + 280;   // a second tap in a hurry must not choose what has just slid under the finger
    document.body.append(w);
    const folders = (id) => {
      const row = (f) => { const more = okKids(f.id, o).length > 0, here = f.id === o.from; return `<div class="fd"><button type="button" class="mi-b" data-to="${f.id}"${here ? ' aria-disabled="true"' : ''}><i class="mi">${I.folder}</i><span>${esc(f.name)}</span>${here ? HERE : ''}</button>${more ? `<button type="button" class="ib fd-in" data-in="${f.id}" aria-label="${esc(f.name)} 안의 폴더">${CHEV}</button>` : ''}</div>`; };
      const first = o.only && id === null;
      return `<div class="lp-h${first ? ' first' : ''}">${first ? '' : `<button type="button" class="ib lp-back" aria-label="뒤로">${I.back}</button>`}<div class="tt" tabindex="-1"><b>${id === null ? '옮길 곳' : esc(folderById(id).name)}</b><span>${esc(o.head.title)}</span></div></div><div class="sc"><div class="sc-in">${id === null ? `<div class="fd"><button type="button" class="mi-b" data-to=""${o.from === null ? ' aria-disabled="true"' : ''}><i class="mi">${I.home}</i><span>책장 (맨 위)</span>${o.from === null ? HERE : ''}</button></div><hr>` : ''}${okKids(id, o).map(row).join('')}</div></div>${id === null ? `<hr><button type="button" class="mi-b" data-fresh><i class="mi">${MI.newfolder}</i><span>새 폴더</span></button>` : ''}`;
    };
    function add(html, by) {
      const n = pages.length, g = el('div', 'lp' + (n ? ' next is-right' : ' p0'), html); g.by = by || null; box.append(g); pages.push(g);
      if (!n && o.only) g.classList.replace('p0', 'solo0'), g.style.height = '100%';
      const s = $('.sc', g), i = s && $('.sc-in', s); if (i) { const f = () => { s.classList.toggle('up', i.scrollTop > 2); s.classList.toggle('dn', i.scrollTop + i.clientHeight < i.scrollHeight - 2); }; i.addEventListener('scroll', f, { passive: true });
        const r = $$('.fd', i), room = i.clientHeight - (r[0] ? r[0].offsetTop - i.offsetTop : 0), extra = $('hr', i) ? $('hr', i).offsetHeight + 10 : 0;   // (more folders than fit: the last one seen is cut in half, so it is plain that there are more)
        if (i.scrollHeight > i.clientHeight + 4) { const k = Math.floor((room - extra) / 48 - .76); i.style.setProperty('--rh', Math.min(54, (room - extra) / (k + .76)).toFixed(1) + 'px'); }
        f(); }
      return g;
    }
    // (each page has a place in the history as a sheet has, so a phone's back button goes back one page, then closes the menu)
    const step = () => {
      const st = history.state; if (S.readerId || !st || !st.nav) return;
      if (!st.sheet) noteScroll();
      history.pushState({ ...history.state, sheet: true, rec: null, typed: false, depth: (st.depth || 0) + 1, key: Math.random().toString(36).slice(2) }, '', location.href);
      shared.lastDepth = history.state.depth; depth++;
    };
    function fwd(html, by) { quiet = performance.now() + 320; const p = pages[pages.length - 1], g = add(html, by); void g.offsetWidth; g.classList.remove('is-right'); p.classList.add('is-left'); p.inert = true; step(); ($('.lp-back', g) || g).focus({ preventScroll: true }); }
    function pageBack() {   // one page back; false when this is the first
      if (pages.length < 2) return false;
      quiet = performance.now() + 320;
      const g = pages.pop(), p = pages[pages.length - 1]; g.inert = true; g.classList.add('is-right'); p.inert = false; p.classList.remove('is-left'); setTimeout(() => g.remove(), 320);
      if (g.by) g.by.focus({ preventScroll: true });
      return true;
    }
    const userBack = () => { if (depth) history.back(); else pageBack(); };
    function done(v) {
      if (over) return; over = true; document.removeEventListener('keydown', key, true);
      w.classList.remove('in'); w.classList.add('out'); w.style.pointerEvents = 'none'; setTimeout(() => w.remove(), 180);
      if (from && from.isConnected) from.focus({ preventScroll: true });
      // (answered once the history is back at the screen itself: what comes next, a name to type or a sheet, takes a place of its own)
      let told = false; const tell = () => { if (told) return; told = true; onMenuPop(null); res(v); };
      if (depth) { onMenuPop(tell); history.go(-depth); setTimeout(tell, 600); } else tell();
    }
    onMenuPop(() => { depth--; if (!pageBack()) done(null); });
    w._close = () => done(null);
    function key(e) {
      const g = pages[pages.length - 1], b = $$('button', g).filter((x) => !x.hasAttribute('aria-disabled')), i = b.indexOf(document.activeElement), n = b.length;
      if (e.key === 'Escape') { e.preventDefault(); if (pages.length > 1) userBack(); else done(null); }
      else if (e.key === 'ArrowDown' || (e.key === 'Tab' && !e.shiftKey)) { e.preventDefault(); b[(i + 1) % n].focus(); }
      else if (e.key === 'ArrowUp' || e.key === 'Tab') { e.preventDefault(); b[i <= 0 ? n - 1 : i - 1].focus(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); if (pages.length > 1) userBack(); }
      else if (e.key === 'ArrowRight' && document.activeElement) { const x = document.activeElement.dataset.sub ? document.activeElement : $('.fd-in', document.activeElement.closest('.fd') || document.createElement('i')); if (x) { e.preventDefault(); x.click(); } }
    }
    add(o.only ? folders(null) : headHtml(o.head) + itemsHtml(o.items).replaceAll(' role="menuitem" tabindex="-1"', '').replace('aria-haspopup="menu" aria-expanded="false"', ''));
    step(); requestAnimationFrame(() => w.classList.add('in')); $('.menu', w).focus({ preventScroll: true });
    document.addEventListener('keydown', key, true);
    w.addEventListener('click', (e) => {
      if (over) return;
      if (!e.target.closest('.menu')) { if (!e.detail || performance.now() > quiet) done(null); return; }
      if (e.target.closest('.lp-back')) { userBack(); return; }
      if (e.detail && performance.now() < quiet) return;
      const b = e.target.closest('.mi-b, .fd-in, .menu-marks button'); if (!b || b.hasAttribute('aria-disabled')) return;
      if (b.dataset.sub === 'folders') fwd(folders(null), b); else if (b.dataset.in) fwd(folders(b.dataset.in), b);
      else if ('fresh' in b.dataset) done({ fresh: 1 }); else if (b.dataset.to !== undefined) done({ to: b.dataset.to || null }); else done({ k: b.dataset.k });
    });
  });
}

/* ---------- the menu of one paper or folder, and of the ones picked ---------- */
const below = (ids) => { const out = new Set(), add = (id) => { if (out.has(id)) return; out.add(id); S.index.folders.forEach((f) => { if (f.parent === id) add(f.id); }); }; ids.forEach(add); return out; };
// → the row chosen (to do), or null when nothing was, or when it was a folder to move to (done here)
async function itemMenu(rect, items, head, it) {
  if (matchMedia('(pointer: coarse)').matches) hideToast();   // (a note of a moment ago would lie over the sheet's rows)
  const x = it.file ? fileById(it.file) : folderById(it.folder);
  const a = await ask(rect, { items, head, from: (it.file ? x.folder : x.parent) ?? null, banned: below(it.folder ? [it.folder] : []) });
  if (!a) return null;
  if (a.k) return a.k;
  await answer(a, it.file ? [it.file] : [], it.folder ? [it.folder] : []);
  return null;
}
async function moveMany(b, files, folders) {
  const r = b.getBoundingClientRect();
  const a = await ask({ left: r.left, right: Math.max(r.right, r.left + 244), top: r.top, bottom: r.bottom }, { only: true, head: { title: `${files.length + folders.length}개 선택` }, from: S.q ? undefined : S.view.folder ?? null, banned: below(folders) });
  if (a) await answer(a, files, folders);
}
async function answer(a, files, folders) {
  let to = a.to;
  if (a.fresh) {
    const name = await promptBox('새 폴더', '폴더 이름', '', '만들기'); if (!name) return;
    to = 'f_' + rid(10);
    const r = await doOps([{ op: 'addFolder', folder: { id: to, name, parent: null } }]);
    if (!r || (r.results || []).some((x) => !x.ok)) return;
  }
  await moveTo(files, folders, to);
}
const opsTo = (list) => list.map(([kind, id, to]) => (kind === 'f' ? { op: 'updateFile', id, set: { folder: to } } : { op: 'moveFolder', id, parent: to }));
async function moveTo(files, folders, to) {
  const was = [...folders.filter((id) => id !== to && folderById(id)).map((id) => ['d', id, folderById(id).parent ?? null]), ...files.filter(fileById).map((id) => ['f', id, fileById(id).folder ?? null])].filter((x) => x[2] !== to);
  if (!was.length) { S.select = null; render(); return; }
  const r = await doOps(opsTo(was.map(([k, id]) => [k, id, to])), '', (draw) => { S.select = null; slide(draw); });
  if (!r || (r.results || []).some((x) => !x.ok)) return;   // (doOps said what went wrong)
  const f = to && folderById(to), say = f ? `‘${f.name}’ 폴더로 옮겼습니다` : '책장 맨 위로 옮겼습니다';
  if (to) { lit($(`.tree [data-folder="${to}"]`)); lit($(`.content .row[data-fid="${to}"]`)); }
  toast(was.length > 1 ? `${was.length}개를 ${say}` : say, 8000, { label: '되돌리기', fn: async () => { if (await doOps(opsTo(was), '되돌렸습니다', slide)) for (const [k, id] of was) lit($(`.content .row[data-${k === 'f' ? 'file' : 'fid'}="${id}"]`)); } });
}
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const lit = (n) => { if (n && !calm()) { n.classList.add('lit'); setTimeout(() => n.classList.remove('lit'), 1500); } };
// the rows slide to their new places, and the one that left fades out where it stood
function slide(draw) {
  const box = $('.content');
  if (calm() || !box) { draw(); return; }
  const rows = () => new Map($$('.row[data-file], .row[data-fid]', box).map((r) => [r.dataset.file ? 'f' + r.dataset.file : 'd' + r.dataset.fid, r]));
  const seen = box.getBoundingClientRect(), was = new Map();
  for (const [k, r] of rows()) { const b = r.getBoundingClientRect(); if (b.bottom > seen.top && b.top < seen.bottom) was.set(k, { b, copy: r, list: r.parentElement }); }
  for (const { copy } of was.values()) copy.getAnimations().forEach((a) => a.cancel());   // (one still on its way goes on from where it is seen)
  draw();
  const now = rows();
  for (const [k, r] of now) {
    const b = r.getBoundingClientRect(), o = was.get(k); if (!o && (b.top > seen.bottom || b.bottom < seen.top)) continue;   // (one that leaves the view is seen to leave)
    const dx = o ? o.b.left - b.left : 0, dy = o ? o.b.top - b.top : 0;
    if (!o) r.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240, easing: 'ease-out' });
    else if (Math.hypot(dx, dy) > .5) r.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.3,.78,.2,1)' });
  }
  for (const [k, o] of was) if (!now.has(k) && o.list.isConnected && !o.list.hidden) {
    const { list } = o, base = list.getBoundingClientRect();
    const g = o.copy.cloneNode(true); g.className += ' ghost'; g.inert = true; g.setAttribute('aria-hidden', 'true');
    for (const a of ['file', 'fid']) delete g.dataset[a];
    g.style.cssText = `top:${o.b.top - base.top}px;left:${o.b.left - base.left}px;width:${o.b.width}px;height:${o.b.height}px`;
    list.append(g);
    const end = () => g.remove();
    g.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(18px)' }], { duration: 190, easing: 'ease-out', fill: 'forwards' }).finished.then(end, end);
  }
}

export { lastPointer, itemMenu, moveMany, moveTo, slide };
