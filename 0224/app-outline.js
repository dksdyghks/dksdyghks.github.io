// 책장 (app.js's part): the floating button of the screens (app-float.js) and the outline it opens — a judgment's and a statute's parts
import { $, cases } from './app.js';
import { float } from './app-float.js';
import { menu, spotTo, spotLeft } from './app-ui.js';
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
const floatOn = (frame, box, fixed) => {
  const law = () => $('.law-whole', box);
  const fab = float(frame, box, { parts: () => partsOf(box), open: (b, now) => outline(box, fab, now), fixed, text: law,
    ...(fixed ? {} : { line: () => { const s = $('.lw-fold > summary', box); return (s ? below(s) : 0) + 24; } }) });
};
export { floatOn };
