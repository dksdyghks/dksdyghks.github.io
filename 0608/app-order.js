// 책장 (app.js's part): 순서 바꾸기 — the folders of one level put in the owner's order, dragged by the grip (a mouse takes the
// whole row), or a step at a time with the arrow keys, or 위로 and 아래로 in a screen reader; 이름순 gives the level back to the order of names
import { $, esc, folderById, folderOrder, childFolders } from './app.js';
import { sheet, closeSheet } from './app-ui.js';
import { folderIcon } from './app-folders.js';

const GRIP = '<svg viewBox="0 0 24 24"><path d="M5 8.5h14M5 12h14M5 15.5h14"/></svg>';
const EDGE = 44;   // this near the list's top or foot, a row being dragged scrolls it

// f: the folder whose menu it was → the level's ids in the order given ([]: by name again), or null: nothing changed
function orderSheet(f) {
  return new Promise((resolve) => {
    const parent = f.parent ?? null, up = parent && folderById(parent), was = childFolders(parent).map((d) => d.id);
    const row = (d) => `<li data-id="${d.id}"><i>${folderIcon(d, 1)}</i><span>${esc(d.name)}</span><button type="button" class="vh" tabindex="-1" data-by="-1" aria-label="${esc(d.name)} 위로"></button><button type="button" class="vh" tabindex="-1" data-by="1" aria-label="${esc(d.name)} 아래로"></button><button type="button" class="ord-g" aria-label="${esc(d.name)} 순서">${GRIP}</button></li>`;
    const box = sheet(`<h2>순서 바꾸기</h2>${up ? `<p class="sh-t">${esc(up.name)}</p>` : ''}<div class="sc"><ul class="ord sc-in">${childFolders(parent).map(row).join('')}</ul></div><p class="vh" role="status"></p><div class="row-btns"><button class="btn ghost" data-name>이름순</button><i class="sp"></i><button class="btn ghost cancel">취소</button><button class="btn primary ok">저장</button></div>`);
    box.classList.add('ord-sheet');
    const list = $('.ord', box), rows = () => [...list.children], ids = () => rows().map((li) => li.dataset.id), nameOf = (li) => $('span', li).textContent;
    let byName = false, drag = null, press = null;   // byName: 이름순 was pressed; press: the pointer held down (still so after Esc ended its drag)
    const ends = () => rows().forEach((li, i, all) => li.querySelectorAll('[data-by]').forEach((b) => b.setAttribute('aria-disabled', String(!all[i + +b.dataset.by]))));
    function put(li, to) {   // the row to the to-th place, said to a screen reader
      const all = rows().filter((x) => x !== li);
      list.insertBefore(li, all[to] || null); byName = false; ends();
      $('[role="status"]', box).textContent = `${nameOf(li)}, ${all.length + 1}개 중 ${to + 1}번째`;
    }
    function step(li, to) {
      if (to < 0 || to >= list.children.length) return;
      const at = document.activeElement; put(li, to); at.focus({ preventScroll: true });   // (a row moved in the page loses the focus)
      li.scrollIntoView({ block: 'nearest' });
    }
    const more = () => { const s = list.parentElement.classList; s.toggle('up', list.scrollTop > 2); s.toggle('dn', list.scrollTop + list.clientHeight < list.scrollHeight - 2); };   // (rows past the edge: it fades)
    list.addEventListener('scroll', () => { more(); if (drag) follow(); }, { passive: true });   // (the wheel turned in mid-drag: the row stays under the pointer)
    /* ----- the drag: the rows only look moved until it is let go (a row moved in the page would lose the pointer) ----- */
    list.addEventListener('pointerdown', (e) => {
      const li = e.target.closest('li');
      if (press !== null || !li || e.button || e.target.closest('[data-by]') || (e.pointerType !== 'mouse' && !e.target.closest('.ord-g'))) return;
      const all = rows(), from = all.indexOf(li);
      press = e.pointerId; drag = { li, all, from, to: from, y: e.clientY, y0: e.clientY + list.scrollTop, h: li.getBoundingClientRect().height };
      list.setPointerCapture(e.pointerId); list.classList.add('dragging'); li.classList.add('held');
      requestAnimationFrame(edge);
    });
    function follow() {
      const { li, all, from, h } = drag, dy = Math.max(-from * h, Math.min((all.length - 1 - from) * h, drag.y + list.scrollTop - drag.y0));
      drag.to = from + Math.round(dy / h);
      all.forEach((x, i) => { x.style.transform = x === li ? `translateY(${dy}px)` : i > from && i <= drag.to ? `translateY(${-h}px)` : i < from && i >= drag.to ? `translateY(${h}px)` : ''; });
    }
    function edge() {   // each frame while held: near an edge the list scrolls, faster the nearer
      if (!drag || !list.isConnected) return;
      const r = list.getBoundingClientRect(), v = drag.y < r.top + EDGE ? drag.y - r.top - EDGE : drag.y > r.bottom - EDGE ? drag.y - r.bottom + EDGE : 0;
      if (v) { list.scrollTop += Math.max(-14, Math.min(14, v / 4)); follow(); }
      requestAnimationFrame(edge);
    }
    list.addEventListener('pointermove', (e) => { if (drag && e.pointerId === press) { drag.y = e.clientY; follow(); } });
    function letGo(keep) {   // keep: the row stays where it was brought, or else it goes back
      const { li, all, from, to } = drag, y = li.getBoundingClientRect().top; drag = null;
      list.classList.remove('dragging'); li.classList.remove('held'); all.forEach((x) => { x.style.transform = ''; });
      if (keep && to !== from) put(li, to);
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) li.animate([{ transform: `translateY(${y - li.getBoundingClientRect().top}px)` }, { transform: 'none' }], { duration: 140, easing: 'ease-out' });
    }
    function drop(e) {
      if (e.pointerId !== press) return;
      press = null; if (drag) letGo(e.type === 'pointerup');
      // (let go outside the sheet, the press is not one on what is behind it, which would close it)
      const eat = (x) => x.stopPropagation(); addEventListener('click', eat, { capture: true, once: true }); setTimeout(() => removeEventListener('click', eat, true), 0);
    }
    list.addEventListener('pointerup', drop); list.addEventListener('pointercancel', drop);
    // Esc presses ✕ (app-ui.js): in mid-drag it ends the drag alone, and the moves made before stay
    $('.sheet-x', box).addEventListener('click', (e) => { if (drag) { e.stopPropagation(); letGo(false); } });
    list.addEventListener('contextmenu', (e) => e.preventDefault());   // (a finger resting on the grip)
    list.addEventListener('click', (e) => { const b = e.target.closest('[data-by]'), li = b && b.closest('li'); if (b) { b.focus({ preventScroll: true }); step(li, rows().indexOf(li) + +b.dataset.by); } });
    list.addEventListener('keydown', (e) => {
      const li = e.target.closest('li'), by = { ArrowUp: -1, ArrowDown: 1 }[e.key];
      if (!li || !by || drag) return;
      e.preventDefault(); step(li, rows().indexOf(li) + by);
    });
    $('[data-name]', box).onclick = () => {
      rows().sort((a, b) => nameOf(a).localeCompare(nameOf(b), 'ko')).forEach((li) => list.append(li));
      byName = true; ends(); list.scrollTop = 0; $('[role="status"]', box).textContent = '이름순';
    };
    // however it closes (✕, Esc, the back button, 취소), only 저장 answers with an order
    let out = null;
    box.closest('.sheet-wrap')._closed = () => resolve(out);
    $('.cancel', box).onclick = () => closeSheet();
    $('.ok', box).onclick = () => { const now = ids(); if (byName ? folderOrder(parent).length : now.join() !== was.join()) out = byName ? [] : now; closeSheet(); };
    const room = list.clientHeight;   // (more than fit: the last one seen is cut in half, so it is plain that there are more)
    if (list.scrollHeight > room + 4) list.style.setProperty('--rh', room / (Math.floor(room / 48 - .6) + .6) + 'px');
    ends(); more();
    const mine = rows().find((li) => li.dataset.id === f.id);
    if (mine) { mine.scrollIntoView({ block: 'nearest' }); $('.ord-g', mine).focus({ preventScroll: true }); }
  });
}

export { orderSheet };
