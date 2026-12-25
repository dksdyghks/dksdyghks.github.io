// the one floating button of a phone and a tablet (app-float.js), the outline it opens (app-outline.js), the way back from a
// jump (app-ui.js), a panel pulled down by its top, and the foot of the reader
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPart, loadShelf, fakeBox, readerWith } from './lib-module-harness.mjs';
const noop = () => {};
const classes = () => { const s = new Set(); return { add: (...c) => c.forEach((x) => s.add(x)), remove: (...c) => c.forEach((x) => s.delete(x)), contains: (c) => s.has(c), toggle(c, on = !s.has(c)) { if (on) s.add(c); else s.delete(c); return on; } }; };

// a list 800 high; its parts begin at the heights given
async function room(t, dir, { at = [], tall = 9000, coarse = true, narrow = true, calm = false, fixed = false, up = false, text, line } = {}) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const heard = {}, went = [], opened = [], cls = classes(), said = { textContent: '' };
  const button = { classList: cls, isConnected: true, firstChild: said, setAttribute(k, v) { this[k] = v; }, removeAttribute(k) { delete this[k]; }, addEventListener: (k, f) => { button.press = f; },
    set className(v) { v.split(' ').forEach((c) => cls.add(c)); } };
  const box = { scrollTop: 0, clientHeight: 800, scrollHeight: tall, getBoundingClientRect: () => ({ top: 0 }), addEventListener: (k, f) => { heard[k] = f; }, scrollTo: (o) => went.push(o) };
  const chosen = { isCollapsed: true };
  const list = at.map((y, i) => ({ name: '제' + (i + 1) + '장 이름', short: '제' + (i + 1) + '장', el: { isConnected: true, y, getClientRects: () => [1], getBoundingClientRect: () => ({ top: y - box.scrollTop }) } }));
  const m = await loadPart(new URL(dir, import.meta.url), ['app-float.js'], {
    document: { createElement: () => button, scrollingElement: null, addEventListener: (k, f) => { heard[k] = f; } }, addEventListener: noop, getSelection: () => chosen,
    MutationObserver: class { observe() {} disconnect() {} }, requestAnimationFrame: (f) => { f(); return 0; },
    matchMedia: (q) => ({ matches: /coarse/.test(q) ? coarse : /reduced-motion/.test(q) ? calm : narrow, addEventListener: noop }) });
  const fab = m.float({ append: noop }, box, { parts: () => list, open: (b, now) => opened.push(now?.name), fixed, line, up: () => up, text: () => (text ? { getBoundingClientRect: () => ({ bottom: text - box.scrollTop }) } : null) });
  t.mock.timers.tick(200);
  return { fab, list, went, opened, button, text: said, chosen, heard, on: () => cls.contains('on'), wait: (ms) => t.mock.timers.tick(ms), to(y) { box.scrollTop = y; heard.scroll(); } };
}

for (const dir of ['site/shelf/', '../1502/', '../0608/', '../0224/']) {
  test(dir + ' a long text without parts, where 맨 위로 is asked for: after two screens, and only to a hand going up; a list has none', async (t) => {
    const list = await room(t, dir); list.to(4000); list.to(3900); list.wait(500); assert.equal(list.on(), false);
    t.mock.timers.reset();
    const r = await room(t, dir, { up: true });
    r.to(1500); r.wait(500); assert.equal(r.on(), false);
    r.to(1700); assert.equal(r.on(), false);
    r.wait(500); assert.equal(r.on(), false);
    r.to(1650); assert.equal(r.on(), true); assert.equal(r.button['aria-label'], '맨 위로');
    r.to(1900); assert.equal(r.on(), false);
    r.to(1850); assert.equal(r.on(), true);
    r.button.press(); assert.deepEqual({ ...r.went[0] }, { top: 0, behavior: 'smooth' });
    r.to(0); assert.equal(r.on(), false);
  });
  test(dir + ' not on a PC, not over words being chosen, and no gliding where motion is not wanted', async (t) => {
    const at = [100, 2000, 4000], pc = await room(t, dir, { at, coarse: false }); pc.to(4000); pc.wait(500); assert.equal(pc.on(), false);
    t.mock.timers.reset();
    const r = await room(t, dir, { at, calm: true }); r.to(4000); r.wait(500); assert.equal(r.on(), true);
    r.chosen.isCollapsed = false; r.heard.selectionchange(); assert.equal(r.on(), false);
    r.chosen.isCollapsed = true; r.heard.selectionchange(); r.wait(500); assert.equal(r.on(), true);
    t.mock.timers.reset();
    const top = await room(t, dir, { up: true, calm: true }); top.to(4000); top.to(3900); top.button.press(); assert.equal(top.went[0].behavior, 'auto');
  });
  test(dir + ' a text of three parts: the part on the screen is the one named, and the one the outline is opened at', async (t) => {
    const r = await room(t, dir, { at: [100, 2000, 4000, 8700] });
    r.to(2500); r.wait(500);
    assert.deepEqual([r.on(), r.text.textContent, r.button['aria-label']], [true, '제2장', '목차 · 제2장 이름']);
    r.to(3700); r.to(3790); assert.equal(r.text.textContent, '제3장');
    r.button.press(); assert.deepEqual([r.opened, r.went], [['제3장 이름'], []]);
    // gone to the last part, too near the end to come up to the reading line: it is the present one until the page moves
    r.to(8200); r.fab.hold(r.list[3].el); assert.equal(r.text.textContent, '제4장');
    r.to(8190); assert.equal(r.text.textContent, '제3장');
  });
  test(dir + ' the line being read is where the screen says, and at the end of the text the button is away', async (t) => {
    const r = await room(t, dir, { at: [100, 2000, 4000], line: () => 100, text: 6000 });
    r.to(3850); r.wait(500); assert.deepEqual([r.on(), r.text.textContent], [true, '제2장']);
    r.to(3950); r.wait(500); assert.equal(r.text.textContent, '제3장');
    r.to(5300); r.wait(500); assert.equal(r.on(), false);
    r.to(5150); assert.equal(r.on(), true);
  });
  test(dir + ' two parts, or a wide screen: no outline', async (t) => {
    const two = await room(t, dir, { at: [100, 2000] }); two.to(4000); two.wait(500); assert.equal(two.button['aria-label'], '맨 위로');
    t.mock.timers.reset();
    const wide = await room(t, dir, { at: [100, 2000, 4000], narrow: false }); wide.to(4000); wide.wait(500); assert.equal(wide.button['aria-label'], '맨 위로');
  });
  test(dir + ' in the foot of a sheet it stands from the first line on, and stays while the text moves', async (t) => {
    const r = await room(t, dir, { at: [0, 2000, 4000], fixed: true });
    assert.deepEqual([r.on(), r.text.textContent], [true, '제1장']);
    r.to(2100); assert.deepEqual([r.on(), r.text.textContent], [true, '제2장']);
  });

  test(dir + ' in the reasons each heading and each opinion is a part; what stands above 주문, and a list within the reasons, is not', async () => {
    const { partHeads } = await import(new URL(dir + 'cases.js', import.meta.url));
    const parts = (...lines) => partHeads(lines).filter(Boolean).map((h) => [h.name, h.short]);
    // (a long reason may open with its own table of contents: its lines are not the parts)
    assert.deepEqual(partHeads(['1. 사건의 개요', '2. 판단', '3. 재판관 가나다의 반대의견', '1. 사건의 개요', '청구인은 가상의 처분을 다툰다.', '2. 판단', '이유 있다.', '3. 재판관 가나다의 반대의견', '나는 반대한다.']).flatMap((h, i) => (h ? [i] : [])), [3, 5, 7]);
    assert.deepEqual(parts('1. 홍길동', '2. 이몽룡', '주 문', '이 유', '1. 사건개요', '가. 청구인의 주장', '2. 심판대상', '1. 집회의 자유를 제한하는 경우에는 그러하지 아니하다.', '3. 판 단', '4. 재판관 홍길동, 재판관 이몽룡의 반대의견', '재판관 성춘향의 별개의견', '[별지] 관련조항', '1. 옥외집회', '2. 시위').map((p) => p[1]),
      ['사건개요', '심판대상', '판단', '반대의견', '별개의견', '별지']);
    // a court's headings, run on into the sentence that follows them in the record
    assert.deepEqual(parts('【주 문】', '【이 유】', '1. 상고이유에 대하여', '2. 결론', '3. 피고인 홍길동의 무죄판단 부분에 대한 대법관 이몽룡, 대법관 성춘향의 반대의견은 다음과 같다.', '4. 다수의견에 대한 대법관 변학도의 보충의견'),
      [['주문', '주문'], ['이유', '이유'], ['1. 상고이유에 대하여', '상고이유에 대하여'], ['2. 결론', '결론'], ['3. 피고인 홍길동의 무죄판단 부분에 대한 대법관 이몽룡, 대법관 성춘향의 반대의견', '반대의견'], ['4. 다수의견에 대한 대법관 변학도의 보충의견', '보충의견']]);
    // a number passed over is found, though its heading is of no usual kind
    assert.deepEqual(parts('주 문', '이 유', '1. 사건개요', '2. 심판대상', '3. 이 사건의 쟁점', '4. 판단').map((p) => p[0]), ['1. 사건개요', '2. 심판대상', '3. 이 사건의 쟁점', '4. 판단']);
  });
  test(dir + ' the outline: 맨 위로 first, the present part marked; a part in a closed fold is opened and gone to, the line being read kept', async () => {
    const { partHeads } = await import(new URL(dir + 'cases.js', import.meta.url));
    const box = { scrollTop: 50, getBoundingClientRect: () => ({ top: 0 }) }, fold = { open: false, fill: () => { filled++; } }; let filled = 0;
    const part = (cls, name, y, inFold) => ({ textContent: name, firstChild: { nodeType: 3, textContent: name }, parentElement: inFold ? fold : box, getClientRects: () => [1], querySelector: () => null,
      getBoundingClientRect: () => ({ top: y + (fold.open && y > 900 && !inFold ? 5000 : 0) - box.scrollTop }), closest: (q) => (inFold && (q === 'details' || !fold.open) ? fold : null), matches: (q) => q === '.' + cls });
    const els = [part('h', '주문', 10), part('h', '결정요지', 400), part('h', '이유 전문', 900), part('cs-para', '1. 사건개요', 950, true), part('cs-para', '재판관 홍길동의 반대의견', 4000, true), part('h', '참조조문', 1200)];
    box.querySelectorAll = (q) => (/h4/.test(q) ? els : /reason/.test(q) ? [fold] : []);
    let made, asked, answer; const jumps = [], held = [];
    const foot = { prepend: noop, append: noop, closest: () => null };
    const { floatOn } = await loadPart(new URL(dir, import.meta.url), ['app-outline.js'], { $: () => null, el: () => ({ setAttribute: noop, children: [{}, {}] }), document: { querySelectorAll: () => [] }, MutationObserver: class { observe() {} disconnect() {} }, cases: { partHeads }, getComputedStyle: () => ({ scrollMarginTop: '0px' }),
      float: (frame, b, o) => { made = o; return { button: { getBoundingClientRect: () => ({ top: 0 }) }, hold: (el) => held.push(el) }; },
      menu: async (r, items, now) => { asked = { items, now }; return answer; }, spotTo: (b, y) => jumps.push([b.scrollTop, y]), spotLeft: () => false });
    floatOn(foot, box, { kind: 'case', no: '2090헌바1' });
    assert.deepEqual(made.parts().map((p) => p.name), ['주문', '결정요지', '이유 전문', '참조조문'], 'a closed fold names nothing on the screen');
    box.scrollTop = 1100; answer = 4; await made.open(null, made.parts()[3]);
    assert.deepEqual([asked.items[0][1], asked.items.slice(2).map((i) => i[1]), asked.now, filled], ['맨 위로', ['주문', '결정요지', '이유 전문', '1. 사건개요', '재판관 홍길동의 반대의견', '참조조문'], 5, 1]);
    assert.deepEqual([fold.open, jumps, held], [true, [[6100, 4000 - 12]], [els[4]]]);
    answer = 'top'; await made.open(null, null); assert.deepEqual(jumps[1], [6100, 0]);
  });

  test(dir + ' the opinions of a court\'s judgment and of a 요지 are parts, each by whose it is; where the Court goes on after one, its point is a part again; the items of a statute are none', async () => {
    const { partHeads, unwrap } = await import(new URL(dir + 'cases.js', import.meta.url)), parts = (text) => partHeads(unwrap(text).split('\n')).filter(Boolean).map((h) => h.short), whole = (text) => partHeads(unwrap(text).split('\n')).filter(Boolean).map((h) => h.name);
    // (run together with its first words, in one line with another number, and said by a sentence alone)
    assert.deepEqual(parts('【이 유】\n1. 상고이유에 대하여\n이유 없다.\n2. 결론\n기각한다.\n3. 대법관 홍길동, 대법관 이몽룡의 반대의견\n다수의견에 찬성할 수 없다.\n4. 다수의견에 대한 대법관 성춘향의 보충의견'), ['이유', '상고이유에 대하여', '결론', '반대의견', '보충의견']);
    assert.deepEqual(parts('【이 유】\n1. 판단\n제3조는 다음과 같다.\n2. 다음 각 목의 자\n3. 그 밖의 자\n4. 결론\n5. 재판관 홍길동의 반대의견 및 합헌의견'), ['이유', '판단', '결론', '반대의견 및 합헌의견']);
    assert.deepEqual(whole('【이 유】\n1. 처분의 근거에 대하여\n이유 있다.\n2. 재량의 한계를 넘었다는 주장에 대하여  원심은 다음과 같이 판단하였다.\n3. 결론\n파기한다.\n4. 위 2.항의 판단에 관한 대법관 홍길동, 대법관 이몽룡의 별개의견  다수의견은 재량을 좁게 본다.'), ['이유', '1. 처분의 근거에 대하여', '2. 재량의 한계를 넘었다는 주장에 대하여', '3. 결론', '4. 위 2.항의 판단에 관한 대법관 홍길동, 대법관 이몽룡의 별개의견']);
    const digest = '[1] [다수의견] 처분은 위법하다.\n[대법관 홍길동의 반대의견] 처분은 적법하다.\n[2] [다수의견] 손해는 배상되어야 한다.\n[3] 이자는 판결이 선고된 날부터 붙는다.';
    assert.deepEqual(whole(digest), ['대법관 홍길동의 반대의견', '[2] 다수의견'], 'what follows the opinion is not left under its name');
    assert.deepEqual(parts('1. 처분은 재량을 벗어났다.\n2. 재판관 홍길동의 반대의견\n처분은 재량 안에 있다.\n3. 그러므로 처분을 취소하는 것이 옳다는 점은 달리 볼 수 없다.'), ['반대의견', '3. 그러므로 처분을 취소하는 것이 옳다는 점은 달리 볼 수 없다.']);
  });
  test(dir + ' a decision read as a page: its parts beside it, the one being read marked; 이전 · 다음, in one place, open the rows before and after it in the list, also past the last one shown', async () => {
    const did = [], watch = [], attrs = () => { const a = {}; return { a, setAttribute: (k, v) => { a[k] = v; }, removeAttribute: (k) => { delete a[k]; } }; };
    const el = (tag, cls, html = '') => ({ tag, cls, html, ...attrs(), offsetTop: 0, offsetHeight: 30, children: html.includes('<button') ? [{}, {}] : [], replaceChildren(...x) { this.children = x; x.forEach((b, i) => { b.offsetTop = i * 300; }); }, querySelector() { return this.children.find((b) => b.a['aria-current']); }, scrollTop: 0, clientHeight: 400 });
    const list = { querySelectorAll: () => rows, querySelector: () => rows.find((r) => r.matches('.more')) }, line = (no, cls) => ({ dataset: no ? { caseOpen: no } : {}, parentNode: list, matches: (q) => q === cls, closest: () => list, scrollIntoView: noop, focus: noop, click: () => did.push(no) }), rows = ['2091헌바1', '2090헌바1', '2089헌마1'].map((no) => line(no, '.lrow'));
    const fold = { setAttribute: (k) => { if (k === 'open') did.push('fold'); } }, part = (name, y) => ({ name, level: 0, el: { getBoundingClientRect: () => ({ top: y - box.scrollTop }), closest: () => (name === '참조조문' ? fold : null) } });
    const body = { before: (x) => { foot.nextElementSibling = body; order.push('before'); }, after: (x) => { foot.nextElementSibling = null; order.push('after'); } }, order = [], box = { scrollTop: 0, getBoundingClientRect: () => ({ top: 0 }), focus: () => did.push('text') };
    const parts = [part('주문', 100), part('결정요지', 900), part('참조조문', 5000)]; let idx, steps, made, page = true, reach = true;
    const foot = { isConnected: true, prepend: (...x) => { [steps, idx] = x; }, append: noop, closest: () => page };
    const open = async (no) => { const { floatOn } = await loadPart(new URL(dir, import.meta.url), ['app-outline.js'], { $: (q) => (q === '.cs-body' ? body : q === '.content' ? {} : null), el, esc: String, cases: {}, toast: (t) => did.push(t), closeSheet: () => did.push('closed'), document: { querySelectorAll: () => rows },
      MutationObserver: class { constructor(f) { watch.push(f); } observe() {} disconnect() {} }, moreOf: async (at) => { assert.equal(at, list); if (!reach) return false; rows.splice(rows.length - 1, 1, line('2088헌가1', '.lrow')); return true; },
      float: (f, b, o) => { made = o; return { hold: noop }; } }); floatOn(foot, box, { kind: 'case', no }); };
    await open('2090헌바1'); made.told(parts, parts[1]);
    assert.deepEqual([steps.cls, idx.a['aria-label'], idx.children.map((b) => [b.html, b.a['aria-current']]), steps.html.replace(/<[^>]+>/g, '|')], ['cs-steps', '목차', [['주문', undefined], ['결정요지', 'true'], ['참조조문', undefined]], '|‹ 이전||다음 ›|']);
    made.told(parts, parts[0]); assert.deepEqual(idx.children.map((b) => b.a['aria-current']), ['true', undefined, undefined]);
    idx.children[2].onclick(); assert.deepEqual([box.scrollTop, did], [4988, ['fold', 'text']], 'the keys move the text from here');
    // (beside the text the parts are come to before it by Tab; in a window they are its foot. Turned, the marked one is in sight again)
    made.told(parts, parts[2]); assert.equal(idx.scrollTop, 400); page = false; made.told(parts, parts[2]); idx.scrollTop = 0; page = true; made.told(parts, parts[2]); assert.deepEqual([order, idx.scrollTop], [['before', 'after', 'before'], 400]);
    assert.deepEqual(steps.children.map((b) => b.disabled), [false, false]); did.length = 0;
    const press = async (i) => { await steps.onclick({ target: steps.children[i] }); return did.splice(0); };
    assert.deepEqual([await press(1), await press(0)], [['closed', '2089헌마1'], ['closed', '2091헌바1']]);
    // (the last row shown: on over 더 보기, and where it was not reached it says so)
    await open('2089헌마1'); assert.deepEqual(steps.children.map((b) => b.disabled), [false, true]);
    rows.push(line('', '.more')); watch.at(-1)(); assert.equal(steps.children[1].disabled, false, 'the list has grown');
    reach = false; assert.deepEqual([await press(1), steps.children[1].disabled], [['불러오지 못했습니다'], false]);
    reach = true; assert.deepEqual(await press(1), ['closed', '2088헌가1']);
    page = false; rows.length = 0; await open('2090헌바1'); made.told(parts, parts[1]); assert.deepEqual(idx.children, [], 'a window has the one button for them');
  });
  test(dir + ' after a jump, back comes to the line left, and forward to the part again', async () => {
    const past = [{ nav: null, depth: 1, key: 'a' }]; let n = 0;
    const history = { get state() { return past[n]; }, pushState(s) { past.splice(++n, 9, s); }, replaceState(s) { past[n] = s; } };
    const box = { scrollTop: 700, isConnected: true };
    const ui = await loadPart(new URL(dir, import.meta.url), ['app-ui.js'], { S: { readerId: '', view: {} }, isSrc: () => false, history, shared: {}, $: () => null, location: { href: '/' }, crypto, VIEWS: [], I: {}, paintSteps: noop, stepOver: noop, onStep: noop }, { replace: { noteScroll: noop, closeMenus: noop } });
    past[0].nav = ui.navNow();
    ui.spotTo(box, 5200); assert.deepEqual([box.scrollTop, past.length, ui.spotLeft(box)], [5200, 2, true]);
    box.scrollTop = 5600; n--; ui.onPop({ state: past[n] }); assert.equal(box.scrollTop, 700);
    n++; ui.onPop({ state: past[n] }); assert.equal(box.scrollTop, 5600);
    ui.spotTo(box, 5600); assert.equal(past.length, 2, 'nowhere to go: no place taken');
  });
  test(dir + ' the way back in the head of a decision passes over the places gone to within it', async () => {
    const went = [], history = { go: (n) => went.push(n) }, S = { readerId: '' }; let closed = 0;
    const { chainBack } = await loadPart(new URL(dir, import.meta.url), ['app-bills.js'], { S, history }, { expose: ['chainBack'] });
    const back = chainBack(() => closed++);
    history.state = { sheet: 1, chain: 1, spots: 0 }; back();
    history.state = { sheet: 1, chain: 4, spots: 3 }; back();
    history.state = { sheet: 1, chain: 2, spots: 2 }; back();
    assert.deepEqual([went, closed], [[-1, -4], 1]);
  });
  test(dir + ' the panel of a phone stands on the foot of the reader, whose buttons stay in reach, and back closes it before the paper', async () => {
    const Reader = await readerWith(new URL(dir, import.meta.url), { matchMedia: () => ({ matches: true, addEventListener: noop }) });
    const cls = classes(), said = {}, rect = (o) => () => o; let free = 0, close;
    const pn = { style: {}, parentElement: { getBoundingClientRect: rect({ bottom: 874 }) } }, scrim = {}, foot = { getBoundingClientRect: rect({ top: 778 }), querySelector: () => ({ setAttribute: (k, v) => { said[k] = v; } }) };
    const r = Object.assign(Object.create(Reader.prototype), { root: { classList: cls }, o: { backCloses: (f) => { close = f; return () => free++; } }, setPanel(on) { cls.toggle('panel-open', on); this.scrimFit(); }, $: (q) => ({ '.rd-scrim': scrim, '.rd-panel': pn, '.rd-tools': foot }[q]) });
    r.setPanel(true); assert.deepEqual([scrim.hidden, pn.style.bottom, said['aria-expanded'], !!r.panelFree], [false, '104px', 'true', true]);
    close(); assert.deepEqual([scrim.hidden, pn.style.bottom, said['aria-expanded'], free], [true, '', 'false', 1]);
    cls.add('wide'); r.setPanel(true); assert.deepEqual([scrim.hidden, pn.style.bottom], [true, '']);
  });
  test(dir + ' a panel at the foot of a phone, pulled down by its top, closes; a short pull, a text read on and a pull lower down do not', async () => {
    const { pullDown } = await loadPart(new URL(dir, import.meta.url), ['app-ui.js'], { S: {}, shared: {}, getSelection: () => ({ isCollapsed: true }), VIEWS: [], I: {}, paintSteps: noop, stepOver: noop, onStep: noop });
    const heard = {}, m = { scrollTop: 0, style: {}, getBoundingClientRect: () => ({ top: 300 }), addEventListener: (k, f) => { heard[k] = f; } };
    let shut = 0; pullDown(m, () => shut++);
    const pull = (from, to, end = 'touchend') => { heard.touchstart({ touches: [{ clientY: from }] }); let kept = 0; heard.touchmove({ touches: [{ clientY: to }], preventDefault: () => kept++ }); heard[end]({ type: end }); return kept; };
    assert.deepEqual([pull(310, 340), shut, m.style.transform], [1, 0, '']);
    assert.deepEqual([pull(420, 700), shut], [0, 0]);
    m.scrollTop = 40; assert.deepEqual([pull(310, 700), shut], [0, 0]);
    m.scrollTop = 0; pull(310, 700, 'touchcancel'); assert.equal(shut, 0);
    pull(310, 420); assert.equal(shut, 1);
  });

  test(dir + ' the reader on a phone: 넘겨 보기 only where there are marks, their erasing in their list, no count of one paper', async () => {
    const Reader = await readerWith(new URL(dir, import.meta.url), { matchMedia: () => ({ matches: true, addEventListener: noop }) });
    const walk = {}, box = { classList: classes() }, erased = [];
    const r = Object.assign(Object.create(Reader.prototype), { cjBuild: noop, marksNow: [], listMarks() { return this.marksNow; }, erase: (w) => erased.push(w), root: { clientWidth: 402, classList: classes() }, o: { id: 'a', title: '글', onTabList: noop }, tabs: [{ id: 'a' }],
      $: (q) => (/data-walk/.test(q) ? walk : q === '.rd-title' ? box : null) });
    r.markCount(); assert.equal(walk.hidden, true);
    r.marksNow = [{ p: 0 }]; r.markCount(); assert.equal(walk.hidden, false);
    r.panelClick({ target: { closest: (q) => (q === '[data-er]' ? { dataset: { er: 'page' } } : null) } }); assert.deepEqual(erased, ['page']);
    r.renderTabs(); assert.equal(/button/.test(box.innerHTML), false);
    r.tabs = [{ id: 'a' }, { id: 'b' }]; r.renderTabs(); assert.ok(box.innerHTML.includes('열린 문서 2개'));
  });

  test(dir + " a paper's sheet on a phone: its original leads the foot, by a name that fits there, and its whole name is said", async () => {
    const at = new URL(dir, import.meta.url), papers = await import(new URL('papers.js', at)), naming = await import(new URL('naming.js', at));
    const none = () => '';
    for (const [name, said, coarse] of [['KCI 원문', 'KCI 원문', true], ['학회 홈페이지에서 PDF 보기', '원문 PDF', true], ['학회 홈페이지에서 원문 보기', '원문 보기', true], ['KCI 원문', undefined, false]]) {
      const { box, get } = fakeBox(), foot = [], from = { textContent: name, href: 'https://example.org/a', title: '', dataset: {}, classList: classes(), cloneNode() { return { ...this, setAttribute(k, v) { this[k] = v; } }; } };
      Object.assign(box, { isConnected: true }); get('.row-btns').prepend = (b) => foot.unshift(b);
      const { kciSheet } = await loadShelf(at, 'app-paper-sheet.js', { papers, naming, $: (q) => (/cs-get-at > .btn/.test(q) ? null : q === '.cs-open .btn.primary' ? from : get(q)), sheet: () => box, journalPage: none, favOf: none, favKey: none, favXn: () => ({}), favXk: none, kciJn: none, kciPub: none, kciHouse: none, fileKinds: none, kciIssue: none, kciWhen: none,
        matchMedia: () => ({ matches: coarse, addEventListener: noop }), S: { index: { files: [] } }, liveFiles: () => [], kci: { artiIdOf: none, oaiRecord: async () => null }, I: {}, pfind: { kciParse: () => ({ rows: [] }) }, api: { kciSearch: async () => ({}) }, copyText: noop, titleHtml: (x) => x, rid: () => 'r', uiGet: (k, d) => d, uiSet: noop, uiWhen: noop });
      kciSheet({ id: 'ART123456789', t: '가상의 글', ab: '초록' }); await new Promise((r) => setImmediate(r));
      assert.equal(foot[0]?.textContent, said);
      if (said) assert.deepEqual([foot.length, foot[0]['aria-label'], foot[0].href, from.classList.contains('in-foot')], [1, name, from.href, true]);
    }
  });
}
