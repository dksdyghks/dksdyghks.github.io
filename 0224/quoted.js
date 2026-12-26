// 책장 — a judgment or a decision opened from a paper stands at the words the paper took from it: runs of letters the two
// have in common, marked, and the best of them brought into view
// said: { text: the paper's page, at: where in it the number pressed stands }
import { stay } from './cases.js';

const LEAST = 24, GRAM = 12, NEAR = 600, ONE = 200;
// (what two texts share without one having taken it from the other: 제N조 제N항, '…에 관한 법률', a day and a case number, a court's stock ending)
const COMMON = /제\d+(?:조|항|호|목|점)(?:의\d+)?|[가-힣]{0,14}(?:에관한|을위한)(?:특별조치|특례|특별|처벌|기본)?법률?(?:시행령|시행규칙)?|(?:\d{5,8}(?:선고|자|고지)?)?\d{2,4}[가-힣]{1,3}\d+(?:전원합의체|전원재판부)?(?:판결|결정)?|인정하기에부족하고달리이를인정할증거가없|법리를오해[가-힣]{0,14}판결에영향을미친/g;
// a text's letters alone, each with where it stands (a note's number, '3)', is a mark too)
function letters(text) {
  const at = [];
  let s = '';
  for (const m of text.replace(/(?<!\d)\d{1,3}\)/g, (x) => ' '.repeat(x.length)).matchAll(/[\p{L}\p{N}]+/gu)) {
    s += m[0];
    for (let i = 0; i < m[0].length; i++) at.push(m.index + i);
  }
  return { s, at };
}
// count[i]: how many of the letters before i tell. far: how many signs from a passage to what is said of the judgment — the
// number pressed or, when that is in a note, the note and the place it hangs on
function paperSide({ text, at: pressed }) {
  const { s, at } = letters(text), common = new Uint8Array(s.length), count = [0], grams = new Map();
  for (const m of s.matchAll(COMMON)) common.fill(1, m.index, m.index + m[0].length);
  for (let i = 0; i < s.length; i++) {
    count.push(count[i] + 1 - common[i]);
    if (i + GRAM > s.length) continue;
    const g = s.slice(i, i + GRAM), l = grams.get(g);
    if (l) l.push(i); else grams.set(g, [i]);
  }
  const heads = [...text.matchAll(/^[ \t]*(\d{1,3})\)/gm)], k = heads.findLastIndex((m) => m.index <= pressed), note = heads[k];
  const hangs = note ? [...text.slice(0, note.index).matchAll(new RegExp(`(?<![\\d(])${note[1]}\\)`, 'g'))].map((m) => [m.index, m.index]) : [];
  const about = hangs.length ? [[note.index, heads[k + 1]?.index ?? text.length], ...hangs] : [[pressed, pressed]];
  return { s, at, count, grams, far: (a, b) => Math.min(...about.map(([from, to]) => Math.max(0, from - b, a - to))) };
}
// (from inside a word — '은' of 위법성은, where the paper writes 違法性: from the next one)
function wordFrom(text, k) { const rest = /(?<=[\p{L}\p{N}])[\p{L}\p{N}]{1,3}\s+/uy; rest.lastIndex = k; return rest.test(text) ? rest.lastIndex : k; }
// the places of `text` whose words the paper has: { n: letters that tell, parts: [[from, to], …] }. Those about the judgment
// alone, when there are any, the nearest first; else the longest first
export function placesOf(said, text) {
  const p = said.read ||= paperSide(said), t = letters(text), done = new Map(), runs = [];
  for (let j = 0; j + GRAM <= t.s.length; j += LEAST - GRAM + 1) {   // (a run that is long enough holds one of these pieces whole)
    for (const i of p.grams.get(t.s.slice(j, j + GRAM)) || []) {
      if (done.get(i - j) > j) continue;
      let a = 0, b = GRAM;
      while (a < i && a < j && p.s[i - a - 1] === t.s[j - a - 1]) a++;
      while (i + b < p.s.length && j + b < t.s.length && p.s[i + b] === t.s[j + b]) b++;
      done.set(i - j, j + b);
      const n = p.count[i + b] - p.count[i - a];
      if (n >= LEAST) runs.push({ i: i - a, j: j - a, len: a + b, n, far: p.far(p.at[i - a], p.at[i + b - 1]) });
    }
  }
  const over = (x, y, k) => Math.min(x[k] + x.len, y[k] + y.len) - Math.max(x[k], y[k]) > y.len / 2;
  const kept = [];
  for (const r of runs.sort((x, y) => y.n - x.n || x.far - y.far || x.j - y.j)) if (!kept.some((k) => over(k, r, 'j') || (k.n > r.n && over(k, r, 'i')))) kept.push(r);
  const out = [];
  for (const r of kept.sort((x, y) => x.j - y.j)) {
    const last = out.at(-1), part = [wordFrom(text, t.at[r.j]), t.at[r.j + r.len - 1] + 1];
    const on = (k) => r[k] >= last.end[k] && r[k] - last.end[k] < ONE;   // (one passage, with something left out)
    if (last && on('i') && on('j')) { last.parts.push(part); last.n += r.n; last.far = Math.min(last.far, r.far); } else out.push({ n: r.n, far: r.far, parts: [part] });
    out.at(-1).end = { i: r.i + r.len, j: r.j + r.len };
  }
  const near = out.filter((x) => x.far < NEAR), step = (x) => Math.floor(x.far / 50);
  return near.length ? near.sort((x, y) => step(x) - step(y) || y.n - x.n) : out.sort((x, y) => y.n - x.n);
}

// the same in what stands on the screen: each place as ranges (static ones: they keep their words when the box is put aside and
// brought back)
function placesIn(els, said) {
  const { text, range } = textOf(els);
  return placesOf(said, text).map((x) => ({ n: x.n, far: x.far, at: x.parts[0][0], ranges: x.parts.map(([a, b]) => range(a, b)) }));
}
function textOf(els) {
  const nodes = [], from = [];
  let text = '';
  for (const e of els) {
    const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) { const x = w.currentNode; if (!x.parentElement.closest('.case-tag')) { nodes.push(x); from.push(text.length); text += x.data; } }
  }
  const spot = (k) => { const i = from.findLastIndex((f) => f <= k); return [nodes[i], k - from[i]]; };
  return { text, range: (a, b) => {
    const [startContainer, startOffset] = spot(a), [endContainer, last] = spot(b - 1);
    return new StaticRange({ startContainer, startOffset, endContainer, endOffset: last + 1 });
  } };
}
const marked = [];   // (those of the last few opened: ‹ goes back to one)
function light(ranges) {
  marked.push(ranges);
  if (marked.length > 4) marked.shift();
  CSS.highlights.set('cs-said', new Highlight(...marked.flat()));
}
// body: what the view was drawn in (caseView, judgmentView, wired); d: what it was drawn from
export async function show(body, d, said) {
  if (!globalThis.CSS?.highlights) return;
  if (said.words) {   // (opened from an answer: the words asked, where they stand in what is open; it is read from its top)
    const { text, range } = textOf(body.querySelectorAll('.cs-sec > p'));
    light([...text.matchAll(said.words)].map((m) => range(m.index, m.index + m[0].length)));
    return;
  }
  const sc = body.closest('.sheet') || body;
  let own = false;
  for (const ev of ['wheel', 'touchstart', 'pointerdown', 'keydown']) sc.addEventListener(ev, () => { own = true; }, { once: true, capture: true, passive: true });
  await new Promise((ok) => requestAnimationFrame(() => setTimeout(ok)));   // (once it is painted)
  if (!body.isConnected) return;
  let places = placesIn(body.querySelectorAll('.cs-sec > p'), said);
  const all = body.querySelector('.cs-fold[data-part="reason"]');
  const [here] = places, [there] = all ? placesOf(said, d.reason) : [];
  // (the whole text, where it holds more of the words than the parts that stand open do, or the ones by the number pressed)
  if (there && (!here || there.n > 1.5 * here.n || (there.far < NEAR && here.far >= NEAR))) {
    all.fill(); all.open = true;
    places = placesIn(all.querySelectorAll('p'), said);
  }
  if (!places.length) return;
  light(places.flatMap((x) => x.ranges));
  const to = (x) => {
    const [r] = x.ranges, a = document.createRange(), fold = r.startContainer.parentElement.closest('details');
    if (fold) fold.open = true;
    a.setStart(r.startContainer, r.startOffset); a.setEnd(r.startContainer, r.startOffset + 1);
    sc.scrollTop += a.getBoundingClientRect().top - sc.getBoundingClientRect().top - sc.clientHeight / 4;
  };
  const [first] = places;
  if (places.length > 1) {
    const bar = document.createElement('div');
    places.sort((x, y) => x.at - y.at);   // (counted down the text)
    let at = places.indexOf(first);
    bar.className = 'cp-nav cs-said';
    bar.innerHTML = '<span role="status"></span><button type="button" aria-label="앞의 대목">‹</button><button type="button" aria-label="다음 대목">›</button>';
    const [count, back, next] = bar.children, tell = () => { count.textContent = `논문과 같은 대목 ${at + 1}/${places.length}`; };
    const go = (by) => { at = (at + by + places.length) % places.length; tell(); to(places[at]); };
    back.onclick = () => go(-1); next.onclick = () => go(1);
    tell(); stay(body, () => body.prepend(bar));
  }
  if (!own && sc.scrollTop < 1) to(first);
}
