// The one floating button of a screen, on a phone and a tablet: in a text of three parts or more, the part being read, which opens
// the outline; where a screen asks for it (up), 맨 위로 in a long text without one. The Log uses it too, so it imports nothing.
// `frame` holds the button, never the scroller: an iPhone cuts off what floats out of a scroller.
const ico = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const UP = ico('M12 19V6M6.5 11.5L12 6l5.5 5.5'), MORE = ico('M7 14.5l5-5 5 5');
const touch = matchMedia('(pointer: coarse)'), narrow = matchMedia('(max-width: 999px)');
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const writing = () => !!document.activeElement?.matches?.('input, textarea');
const shown = (el) => el.getClientRects().length > 0;
// parts(): [{ el, name, short, level }] in the text's order; open(button, part): the outline; text(): the text they are parts of
// (once its end is on the screen the button is away: it covers no last line, and names nothing of what follows); fixed: it
// stands in a row of its own, with a mouse too; told(parts, part): said each time; line: how far down the screen the reading is (28 % when not said)
export function float(frame, scroller, { parts = () => [], open, text = () => null, up = () => false, fixed = false, line, told } = {}) {
  const page = scroller === document.scrollingElement, b = document.createElement('button');
  b.type = 'button'; b.className = 'fab' + (fixed ? ' in-row' : '');
  frame.append(b);
  let list = [], now = null, pin = null, pinned = 0, last = scroller.scrollTop, frameAt = 0, late = 0, still = 0, face = '';
  const high = () => (page ? innerHeight : scroller.clientHeight), top = () => (page ? 0 : scroller.getBoundingClientRect().top);
  const reading = () => {   // the last part begun above the reading line
    if (pin && pin.isConnected) return list.find((p) => p.el === pin) || null;
    const y = top() + (line ? line() : high() * .28);
    let lo = 0, hi = list.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (list[m].el.getBoundingClientRect().top <= y) lo = m + 1; else hi = m; }
    return list[lo - 1] || null;
  };
  const put = (key, html, name, words) => {
    if (face === key) return;
    face = key; b.innerHTML = html; if (words) b.firstChild.textContent = words; b.setAttribute('aria-label', name); b.title = name;
    b.classList.toggle('is-part', key !== 'up');
    if (key === 'up') b.removeAttribute('aria-haspopup'); else b.setAttribute('aria-haspopup', 'menu');
  };
  const look = () => {
    frameAt = 0;
    if (!b.isConnected) { off.abort(); seen.disconnect(); return; }
    const y = scroller.scrollTop, h = high(), d = y - last, hand = (fixed || (touch.matches && narrow.matches)) && scroller.scrollHeight > h * 2;
    last = y;
    if (Math.abs(y - pinned) > 1) pin = null;
    told?.(list, reading());
    const outline = hand && list.length > 2, whole = fixed ? null : text();
    now = outline ? reading() : null;
    if (outline) {
      const t = now ? now.short || now.name : '목차';
      put('p:' + t, `<span></span>${MORE}`, now ? '목차 · ' + now.name : t, t);
    } else put('up', UP, '맨 위로');
    const due = fixed ? outline : hand && (outline ? y > h * .3 : up() && y > h * 2) && getSelection().isCollapsed && !writing()
      && !(whole && whole.getBoundingClientRect().bottom < top() + h);
    if (!due) b.classList.remove('on');
    else if (fixed || d < -4) b.classList.add('on');
    else if (d > 4) b.classList.remove('on');
    // (standing still brings back a part's name; 맨 위로 comes only to a hand already going up)
    if (due && !fixed && outline) { clearTimeout(still); still = setTimeout(() => { if (scroller.scrollTop === last) b.classList.add('on'); else ask(); }, 420); }
  };
  const ask = () => { if (!frameAt) frameAt = requestAnimationFrame(look); };
  const read = () => { list = parts().filter((p) => shown(p.el)); look(); };
  const again = () => { clearTimeout(late); late = setTimeout(read, 160); };
  const off = new AbortController(), on = { passive: true, signal: off.signal };
  (page ? window : scroller).addEventListener('scroll', ask, on);
  for (const m of [touch, narrow]) m.addEventListener('change', again, on);
  addEventListener('resize', ask, on);
  for (const t of ['selectionchange', 'focusin', 'focusout']) document.addEventListener(t, ask, on);
  const seen = new MutationObserver(again);
  seen.observe(page ? document.body : scroller, { childList: true, subtree: true, attributes: true, attributeFilter: ['open', 'hidden'] });
  b.addEventListener('click', () => { if (b.classList.contains('is-part')) open(b, now); else toTop(scroller); });
  again();
  return { button: b, hold: (el) => { pin = el; pinned = scroller.scrollTop; read(); } };   // hold: the part gone to is the present one until the page moves, even too near the end to reach the reading line
}
export const toTop = (scroller) => scroller.scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' });
