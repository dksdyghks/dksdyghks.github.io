// 책장 (app.js's part): the floating button of the screens (app-float.js) and the outline it opens — a judgment's and a statute's parts
import { $, el, esc, cases } from './app.js';
import { float } from './app-float.js';
import { menu, spotTo, spotLeft, closeSheet, toast } from './app-ui.js';
import { moreOf } from './app-law-screens.js';
const words = (el) => el.textContent.replace(/\s+/g, ' ').trim();
// the parts as the text itself marks them: a judgment's headings and folds, and in its reasons each heading (cases.partHeads);
// a statute's chapters, once one is open (all closed, the page is the outline). all: with those a closed fold hides
function partsOf(box, all) {
  const law = $('.law-whole', box);
  if (law && !$('.lw-fold[open]', law)) return [];
  const els = [...(law || box).querySelectorAll(law ? '.lw-fold > summary' : '.cs-body .cs-sec:not([hidden]) > h4, .cs-body .cs-fold > summary, .cs-body .cs-para')];
  const texts = new Map(), heads = new Map();   // (the 결정요지 and the reasons are numbered each on its own)
  for (const el of els) if (el.matches('.cs-para') && (all || !el.closest('details:not([open])'))) texts.set(el.parentElement, [...texts.get(el.parentElement) || [], el]);
  for (const ps of texts.values()) cases.partHeads(ps.map((el) => el.textContent)).forEach((h, i) => { if (h) heads.set(ps[i], h); });
  return els.flatMap((el) => {
    if (el.matches('.cs-para')) return heads.has(el) ? [{ el, ...heads.get(el), level: 1 }] : [];
    const b = el.querySelector('b') || el, name = words(b.firstChild?.nodeType === 3 ? b.firstChild : b);
    return [{ el, name, level: 0 }];
  });
}
async function outline(box, fab, now) {
  for (const d of box.querySelectorAll('.cs-fold[data-part="reason"]')) d.fill?.();   // (its opinions are known once it is filled)
  const list = partsOf(box, true), at = now ? list.findIndex((p) => p.el === now.el) : -1;
  const ask = menu(fab.button.getBoundingClientRect(), [['top', '맨 위로'], ...(spotLeft(box) ? [['back', '읽던 곳으로']] : []), ['-'], ...list.map((p, i) => [i, p.name, p.level ? 'mi-in' : ''])], at, null, 'outline');
  $('.menu.outline .mi-b.on')?.scrollIntoView({ block: 'center' });
  const k = await ask;
  if (k === 'top') spotTo(box, 0);
  else if (k === 'back') history.back();
  else if (k !== null) {
    const el = list[k].el, fold = el.closest('details');
    if (fold && !fold.open) {   // (opened above the line being read, it pushes that down: the way back is to the line. An iPhone does not keep it by itself)
      const was = now?.el.getBoundingClientRect().top;
      fold.open = true;
      if (now) box.scrollTop += now.el.getBoundingClientRect().top - was;
    }
    spotTo(box, box.scrollTop + el.getBoundingClientRect().top - box.getBoundingClientRect().top - (below(el) || 12));
    fab.hold(el);
  }
}
const below = (el) => parseFloat(getComputedStyle(el).scrollMarginTop) || 0;   // (what stands over the top of the screen: the search box)
/* A decision read in the list's place (.page): its parts stand beside the text, the one being read marked, and with them the
   one before it and the one after it in the list it was opened from (the last of the rows there: 더 보기 brings the next). */
function rowsBy({ kind, no }) {
  const key = { case: 'caseOpen', court: 'courtOpen' }[kind], one = key && [...document.querySelectorAll('.content .law-list .lrow')].find((r) => r.dataset[key] === no);
  const all = one ? [...one.closest('.law-list').querySelectorAll('[data-case-open], [data-court-open]')] : [], i = all.indexOf(one);
  return [all[i - 1], all[i + 1] || one?.closest('.law-list').querySelector(':scope > .more')];
}
function partsBeside(foot, box, rec, hold) {
  const idx = el('nav', 'cs-idx'), steps = el('div', 'cs-steps', '<button type="button">‹ 이전</button><button type="button">다음 ›</button>'), body = $('.cs-body', box);
  let shown = [], at = -1;
  idx.setAttribute('aria-label', '목차');
  foot.prepend(steps, idx);
  const ways = () => rowsBy(rec).forEach((r, i) => { steps.children[i].disabled = !r; });
  const list = new MutationObserver(() => { if (foot.isConnected) ways(); else list.disconnect(); });
  list.observe($('.content'), { childList: true, subtree: true });
  ways();
  steps.onclick = async (e) => {
    const i = [...steps.children].indexOf(e.target); let row = rowsBy(rec)[i]; if (!row) return;
    if (row.matches('.more')) {
      e.target.disabled = true;
      if (!await moreOf(row.parentNode)) { ways(); toast('불러오지 못했습니다'); return; }
      row = rowsBy(rec)[i]; if (!row?.matches('.lrow') || !foot.isConnected) return;
    }
    closeSheet(true);   // (the next one takes its place in the history; back at the list, the row last read has the focus)
    row.scrollIntoView({ block: 'nearest' }); row.focus({ preventScroll: true }); row.click();
  };
  return (list, now) => {
    const page = !!foot.closest('.page');
    // (beside the text the parts and tools are come to before it by Tab too; in a window they are its foot)
    if (page !== (foot.nextElementSibling === body)) { if (page) body.before(foot); else body.after(foot); at = -1; }
    if (!page) return;
    if (list.length !== shown.length || list.some((p, i) => p.el !== shown[i].el)) {
      at = -1;
      idx.replaceChildren(...list.map((p) => {
        const b = el('button', p.level ? 'in' : '', esc(p.name));
        b.type = 'button'; b.title = p.name;
        b.onclick = () => { p.el.closest('details')?.setAttribute('open', ''); box.focus({ preventScroll: true }); box.scrollTop += p.el.getBoundingClientRect().top - box.getBoundingClientRect().top - 12; hold(p.el); };   // (the keys move the text from there)
        return b;
      }));
    }
    shown = list;
    const i = list.indexOf(now); if (i === at) return;
    idx.querySelector('[aria-current]')?.removeAttribute('aria-current');
    const b = idx.children[at = i]; if (!b) return;
    b.setAttribute('aria-current', 'true');
    if (b.offsetTop < idx.scrollTop || b.offsetTop + b.offsetHeight > idx.scrollTop + idx.clientHeight) idx.scrollTop = b.offsetTop - idx.clientHeight / 2;
  };
}
// rec: the frame is a row of a sheet's own, which reads this (app-ui.js: sheetRec)
const floatOn = (frame, box, rec) => {
  const fab = float(frame, box, { parts: () => partsOf(box), open: (b, now) => outline(box, fab, now), fixed: !!rec, text: () => $('.law-whole', box),
    ...(rec ? { told: partsBeside(frame, box, rec, (x) => fab.hold(x)) } : { line: () => { const s = $('.lw-fold > summary', box); return (s ? below(s) : 0) + 24; } }) });
};
export { floatOn, partsOf };
