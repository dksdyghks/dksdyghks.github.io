// A judgment's own file in 책장 (judgment.js and the places that read it): known by its head in the forms courts and services print,
// named as a note cites it, its 목차 by the court's own words, copied without a page, and joined with 판례 both ways.
// (Courts, numbers, people and texts are invented.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPart, loadShelf } from './lib-module-harness.mjs';

const noop = () => {};
const COURT = ['서 울 행 정 법 원', '제 3 부', '판 결', '사 건 2031구합123 가상허가취소처분취소', '원 고 갑 주식회사', '피 고 가온시장', '변론종결 2032. 1. 9.', '판결선고 2032. 2. 6.', '주 문', '1. 이 사건 소를 각하한다.', '이 유', '1. 처분의 경위', '가상의 경위이다.', '2. 결 론', '그러므로 각하한다.'];
const CC = ['헌 법 재 판 소', '결 정', '사 건 2030헌바22 가상법 제3조 위헌소원', '2030헌바24(병합) 가상법 제3조 위헌소원', '청 구 인 1. 갑', '2. 을', '주 문', '가상법 제3조는 헌법에 위반되지 아니한다.', '이 유', '1. 사건개요'];
for (const dir of ['site/shelf', '../1502', '../0608']) {
  const at = new URL(dir + '/', import.meta.url), J = await import(new URL('judgment.js', at)), refs = await import(new URL('refs.js', at)), laws = await import(new URL('laws.js', at));
  const readerCite = () => import(new URL('reader.js', at)).then(() => import(new URL('reader-cite.js', at)));

  test(dir + ' a judgment is known by its head, and named as the app writes one', () => {
    const known = [
      [COURT, '서울행정법원 2032. 2. 6. 선고 2031구합123 판결', '가상허가취소처분취소'],
      [['가상허가취소처분취소', '[대법원 2031. 6. 26. 선고 2030두101 판결]', '【판시사항】', '[1] 가상의 쟁점'], '대법원 2031. 6. 26. 선고 2030두101 판결', '가상허가취소처분취소'],
      [['대법원 2031. 6. 26. 선고 2030다71881, 71898 판결', '[가상대금ㆍ가상손해배상][공2031하,1000]', '【판시사항】'], '대법원 2031. 6. 26. 선고 2030다71881, 71898 판결', '가상대금ㆍ가상손해배상'],
      [['헌법재판소 2032. 5. 27. 선고 2031헌마1234 결정', '[가상법 위헌확인]', '【판시사항】'], '헌재 2032. 5. 27. 2031헌마1234', '가상법 위헌확인'],
      [['헌 법 재 판 소', '결 정', '사 건', '2031헌마1234 아주 긴 이름의 가상법 제133조 제1항', '위헌확인', '청 구 인', '갑', '선 고 일 2032. 5. 27.', '주 문', '기각한다.'], '헌재 2032. 5. 27. 2031헌마1234', '아주 긴 이름의 가상법 제133조 제1항 위헌확인'],
      // (its day in a cell of its own, or beside 선고일시; a branch of the court; what the case is called over two lines, marks and all)
      [['서 울 고 등 법 원', '춘 천 재 판 부', '판 결', '사 건', '2031누101 가상처분취소', '원 고', '갑', '판 결 선 고', '2032. 6. 26.', '주 문'].join('\n').replace('원\n춘', '원 춘').split('\n'), '서울고등법원 춘천재판부 2032. 6. 26. 선고 2031누101 판결', '가상처분취소'],
      [['헌 법 재 판 소', '결 정', '사 건 2031헌나1 가상공무원(갑) 탄핵', '선 고 일 시 2032. 3. 10. 11:21', '주 문'], '헌재 2032. 3. 10. 2031헌나1', '가상공무원(갑) 탄핵'],
      [['가상처분취소[가상의 허가를 받은 자가 허가를 다시 구할 수 있는지가 문제', '된 사건]', '[대법원 2031. 6. 26. 선고 2030두101 판결]', '【판시사항】'], '대법원 2031. 6. 26. 선고 2030두101 판결', '가상처분취소[가상의 허가를 받은 자가 허가를 다시 구할 수 있는지가 문제된 사건]'.replace('문제된', '문제 된')],
      [['법원도서관', '대법원 2031. 6. 26. 선고 2030두101 판결', '[가상처분취소]〈가상 허가 사건〉[공2031하,1000]', '【판시사항】'].slice(1), '대법원 2031. 6. 26. 선고 2030두101 판결', '가상처분취소 〈가상 허가 사건〉'],
      [['가상처분취소', '[대법원 2031. 6. 26., 선고, 2030두101, 판결]', '【판시사항】'], '대법원 2031. 6. 26. 선고 2030두101 판결', '가상처분취소'],
      [['대법원 2031. 6. 26.자 2031재두101 결정', '【재심신청인】 갑', '【재심대상결정】 가상의 결정', '【주 문】'], '대법원 2031. 6. 26.자 2031재두101 결정', ''],
    ];
    for (const [lines, cite, name] of known) {
      const is = J.judgmentOf(lines); is.day = J.dayOf(is, lines);
      assert.deepEqual([J.citation(is), is.name], [cite, name]);
      assert.equal(refs.full(refs.parse(cite, '')), cite);   // (as 참고문헌 and a note write it)
      const back = J.caseOf({ name: '내가 붙인 이름.pdf', title: J.heading(is) });   // (its title kept with the file says all of it)
      assert.deepEqual([J.citation(back), back.name, back.nos], [cite, name, is.nos]);
    }
  });

  test(dir + ' 헌재\'s own print bears its day on the last page', () => {
    const is = J.judgmentOf(CC);
    assert.equal(is.day, '');
    is.day = J.dayOf(is, ['그러므로 주문과 같이 결정한다.', '2032. 5. 27.', '재판장 재판관 가나다', '재판관 라마바']);
    assert.deepEqual([J.citation(is), is.nos], ['헌재 2032. 5. 27. 2030헌바22등', ['2030헌바22', '2030헌바24']]);
  });

  test(dir + ' a note on a judgment, or a paper that opens with one, stays a paper', () => {
    for (const lines of [['대법원 2031. 6. 26. 선고 2030두101 판결', '김가온*', '【판시사항】'], ['헌재 2032. 5. 27. 2031헌마1234 결정에 대한 평석', '이나래', 'Ⅰ. 서론'], ['가상법학 제17권 제1호', '가상허가의 취소', '- 대법원 2031. 6. 26. 선고 2030두101 판결 -', '김가온'], ['가상허가의 취소', '국문초록', '대법원 2031. 6. 26. 선고 2030두101 판결은'], [],
      // (by a judge or a researcher, by two, in hanja; one whose own parts tell it)
      ['가상허가의 취소와 신뢰보호', '[대법원 2031. 6. 26. 선고 2030두101 판결]', '서울행정법원 판사 김가온', '【사실관계】'], ['헌재 2032. 5. 27. 2031헌마1234 결정', '김가온·이나래', '결정요지'], ['가상허가의 취소', '대법원 2031. 6. 26. 선고 2030두101 판결', '金 哲 洙', '판결요지'],
      ['대법원 2031. 6. 26. 선고 2030두101 판결', '- 가상허가의 취소 -', '판결요지'], ['대법원 2031. 6. 26. 선고 2030두101 판결', '【판시사항】', '[1] 가상의 쟁점', '【해 설】', '1. 사안의 개요']])
      assert.equal(J.judgmentOf(lines), null, lines[0]);
    for (const name of ['평석 대법원 2031. 6. 26. 선고 2030두101 판결.pdf', '김가온 대법원 2031. 6. 26. 선고 2030두101 판결.pdf', '김가온_대법원 2031. 6. 26. 선고 2030두101 판결 평석.pdf', '대법원 판결의 이해.pdf', '김가온_가상허가의 취소.pdf']) assert.equal(J.caseOf({ name }), null, name);
  });

  test(dir + ' a day it does not say is not guessed, and of many joined cases 등 is said once', () => {
    assert.equal(J.judgmentOf(['서울행정법원', '판 결', '사 건 2031구합123 가상처분취소', '원 고 갑', '변 론 종 결', '판 결 선 고', '2032. 1. 9.', '2032. 2. 6.', '주 문']).day, '');   // (which day is whose)
    const is = J.caseOf({ name: `대법원 2031. 6. 26. 선고 2030다${Array.from({ length: 14 }, (x, i) => 101 + i).join(', ')} 판결.pdf` }), kept = J.caseOf({ title: J.heading(is) });
    assert.deepEqual([J.citation(kept), J.heading(kept).match(/등/g).length], ['대법원 2031. 6. 26. 선고 2030다101, 102, 103 등 판결', 1]);
  });

  test(dir + ' the same judgment under two names is one; another court\'s of that number is not', () => {
    const f = (name) => J.caseOf({ name: name + '.pdf' }), one = f('대법원 2031. 6. 26. 선고 2030다71881, 71898 판결');
    assert.ok(J.sameCase(one, f('대법원 2031. 6. 26. 선고 2030다71898 판결')));
    assert.ok(!J.sameCase(f('서울행정법원 2032. 2. 6. 선고 2031구합123 판결'), f('대구지방법원 2032. 2. 6. 선고 2031구합123 판결')));
    assert.ok(!J.sameCase(one, null));
  });

  test(dir + ' 목차: 주문, 이유 and the opinions stand beside the numbered headings, each at its own height', async () => {
    const pages = [COURT, ['3. 대법관 가의 반대의견', '가상의 의견이다.']], set = (lines) => ({ H: 800, items: lines.map((s, i) => ({ s, x: 60, y: 60 + 30 * i, h: 12, eol: true })) });
    const had = [{ title: '1. 처분의 경위', level: 2, page: 0, y: 48 + 30 * 11 }];
    const all = await J.contentsOf(pages.map((l) => l.join('\n')), had, async (n) => set(pages[n]));
    assert.deepEqual(all.filter((x) => /^(?:주문|이유)$/.test(x.title)).map((x) => [x.title, x.page, x.y]), [['주문', 0, 48 + 30 * 8], ['이유', 0, 48 + 30 * 10]]);
    assert.equal(all.filter((x) => x.title === '1. 처분의 경위').length, 1);
    assert.deepEqual(await J.contentsOf(pages.map((l) => l.join('\n')), all, async (n) => set(pages[n])), all);   // (read twice, nothing twice)
  });

  test(dir + ' a passage of a judgment is copied with its citation and no page: its print has pages of its own only', async () => {
    const { ReaderCite } = await readerCite(), cite = '대법원 2031. 6. 26. 선고 2030두101 판결';
    const note = (c, printed) => ReaderCite.prototype.footnoteOf.call({ refs, o: { citeOf: () => c }, labelOff: () => 0 }, 0, 0, printed);
    assert.deepEqual([note(cite, 0), note(cite, 7), note('헌재 2032. 5. 27. 2031헌마1234', 0)], [cite + '.', cite + '.', '헌재 2032. 5. 27. 2031헌마1234.']);
    assert.equal(note('김가온, "가상허가의 취소", 가상법학 제17권 제1호, 한국가상법학회, 2031', 0), '');   // (a paper's: only by its printed page)
  });

  const files = [
    { id: 'j', name: '내가 붙인 이름.pdf', title: '대법원 2031. 6. 26. 선고 2030두101 판결 [가상허가취소처분취소]', nameLock: true, paperLock: true },
    { id: 'k', name: '서울행정법원 2032. 2. 6. 선고 2031구합123 판결.pdf' }, { id: 'p', name: '김가온_가상허가의 취소.pdf' }];
  const shelf = async (parts, env = {}, opts = {}) => loadShelf(at, ['app-paper-info.js', ...parts], { laws, S: { index: { files }, info: {}, prefs: {}, view: {} }, liveFiles: () => files, shelfFiles: () => files, fileById: (id) => files.find((f) => f.id === id), stem: (n) => n.replace(/\.pdf$/, ''), isDoc: () => false, needsOcr: () => false, ...env }, opts);

  test(dir + ' in the list: what the case is called, or its citation under a name of the owner\'s; for a citation, itself', async () => {
    const { paperLineText, citeOf, fileOfCase } = await shelf([]);
    assert.deepEqual(files.slice(0, 2).map((f) => paperLineText(f)), ['대법원 2031. 6. 26. 선고 2030두101 판결', '']);
    assert.equal(paperLineText({ ...files[0], name: '대법원 2031. 6. 26. 선고 2030두101 판결.pdf' }), '가상허가취소처분취소');
    assert.deepEqual(files.slice(0, 2).map((f) => citeOf(f)), ['대법원 2031. 6. 26. 선고 2030두101 판결', '서울행정법원 2032. 2. 6. 선고 2031구합123 판결']);
    const id = (q) => fileOfCase(q)?.id;
    assert.deepEqual([id({ no: '2030두101' }), id({ no: '2030두101', court: '대법원', date: '2031-06-26' }), id({ no: '2030두101', court: '대법원', date: '2031-06-27' })], ['j', 'j', undefined]);
    assert.deepEqual([id({ no: '2031구합123' }), id({ no: '2031구합123', court: '서울행정법원' }), id({ no: '2031구합123', court: '대구지방법원' })], [undefined, 'k', undefined]);   // (a lower court's number alone may be another's)
  });

  test(dir + ' under any name of the owner\'s it stays that judgment; named as somebody\'s paper, it is one', async () => {
    const f = { id: 'j', name: '대법원 2031. 6. 26. 선고 2030두101 판결.pdf', title: '대법원 2031. 6. 26. 선고 2030두101 판결 [가상허가취소처분취소]', nameLock: true, paperLock: true, text: 1 };
    const S = { index: { files: [f] }, info: {}, prefs: {} }, naming = await import(new URL('naming.js', at));
    let typed = '';
    const m = await loadPart(at, ['app-ui.js', 'app-paper-info.js'], { S, I: {}, naming, laws, unbidi: String, liveFiles: () => [f], fileById: () => f, promptBox: async () => typed, doOps: async ([o]) => { for (const [k, v] of Object.entries(o.set)) if (v === null) delete f[k]; else f[k] = v; } }, { swapDeclared: true });
    const named = async (t) => { typed = t; await m.renameFile('j'); return [f.name, m.citeOf(f), m.fileOfCase({ no: '2030두101' })?.id]; }, cite = '대법원 2031. 6. 26. 선고 2030두101 판결';
    for (const t of ['허가 취소 판결', '읽을 것_허가', cite + ' (읽음)', cite]) assert.deepEqual(await named(t), [t + '.pdf', cite, 'j']);
    assert.equal(m.paperLineText(f), '가상허가취소처분취소');   // (its case's name was never lost)
    await named('대법원 2032. 1. 2. 선고 2031두7 판결'); assert.equal(m.citeOf(f), '대법원 2032. 1. 2. 선고 2031두7 판결');
    await named('김가온_가상허가의 취소에 관한 평석'); assert.deepEqual([J.caseOf(f), f.paperLock], [null, true]);
  });

  test(dir + ' its menu leads to 판례, and speaks of no 학술지; a paper\'s is as it was', async () => {
    const seen = [], menu = [], marks = { get: async () => null };
    const m = await shelf(['app-list.js'], { store: marks, itemMenu: async (n, items) => { menu.push(items.map((x) => x[1]).filter((x) => typeof x === 'string')); return items.find((x) => x[0] === 'case')?.[0]; }, titleText: (f) => f.title || f.name, authorText: () => '', courtSheet: (ref) => seen.push(ref), citeReady: noop, isScan: () => false, wipFile: () => false }, { expose: ['fileMenu'] });
    await m.fileMenu('j'); await m.fileMenu('p');
    assert.ok(menu[0].includes('판례에서 보기') && menu[0].includes('인용 복사') && !menu[0].some((x) => /학술지/.test(x)));
    assert.ok(menu[1].includes('학술지 정보 고치기') && !menu[1].includes('판례에서 보기'));
    assert.equal(seen.length, 1); assert.match(seen[0], /2030두101/);
  });

  test(dir + ' where 판례 says which papers of the shelf cite a judgment, its own file is not one of them', async () => {
    const rows = [], place = () => ({ appendChild: noop, addEventListener: noop, dataset: {}, isConnected: true, classList: { add: noop, remove: noop, toggle: noop }, setAttribute: noop });
    const env = { pageHits: async (keys, live, got) => { got([{ f: files[0], snips: [] }, { f: files[2], snips: [] }], 3, 3); }, patchList: (n, list) => rows.push(list.map((r) => r.f.id)), el: place, $: place, setText: noop, slotState: noop, lazyThumbs: noop };
    const m = await shelf(['app-law-screens.js', 'app-bills.js'], env, { expose: ['mineSec', 'appendShelfCites'], replace: { slotState: noop } });
    const told = await m.mineSec(place(), ['2030두101'], '2030두101', () => true);
    m.appendShelfCites(place(), '2030두101', '내 책장에서 이 판결을 인용한 곳');
    assert.deepEqual([told.map((r) => r.f.id), rows], [['p'], [['p'], ['p']]]);
  });

  test(dir + ' the sheet of a judgment kept here says so first, opens it, and warns of no wrong number; one not kept, as it was', async () => {
    const opened = [], sheetOf = async (ref, { kind = 'cases', card = false, readerId = null, there = null } = {}) => {
      const body = { html: '', set innerHTML(v) { this.html = v; }, insertAdjacentHTML(where, v) { this.html = v + this.html; }, querySelectorAll: () => [] }, heard = [];
      const box = { isConnected: true, dataset: {}, classList: { add: noop }, addEventListener: (type, f) => heard.push(f), querySelectorAll: () => [], closest: () => null };
      const m = await loadPart(at, ['app-paper-info.js', 'app-bills.js'], { S: { index: { files }, view: { kind }, readerId }, lawView: () => kind === 'cases', liveFiles: () => files, esc: String, hereLine: (await loadPart(at, 'app-ui.js', { I: {} })).hereLine, I: {}, laws: { ...laws, courtCase: async (no) => there?.(no) || null }, precq: { nowOf: async () => '' }, caseCardFav: String, lawErr: (e) => { throw e; }, sheetRec: () => box, $: (q, n) => (q === '.cs-body' ? body : n === body ? null : { textContent: '' }), openFile: (id) => opened.push(id), leaveSheet: noop, linkByl: noop, ccnews: { known: () => null, find: async () => null }, setText: noop },
        { expose: ['courtSheet', 'courtCard', 'appendShelfCites'], replace: { appendShelfCites: noop, aboutSec: noop } });
      if (card) m.courtCard(body, { no: ref.split(' ').pop(), court: ref.includes(' ') ? ref.split(' ')[0] : '' }, () => true); else m.courtSheet(ref);
      await new Promise((r) => setTimeout(r, 20));
      return { html: body.html, press: () => heard.forEach((f) => f({ target: { closest: (q) => (q === '[data-open-file]' ? { dataset: { openFile: 'j' } } : null) } })) };
    };
    const kept = await sheetOf('대법원 2031-06-26 2030두101');
    assert.match(kept.html, /^<p class="pp-here">내 책장에 있습니다 <button[^>]* data-open-file="j"/);
    assert.match(kept.html, /법제처가 공개한 판결 가운데 이 사건이 없습니다\./); assert.doesNotMatch(kept.html, /원문에서 확인해 주세요/);
    kept.press(); assert.deepEqual(opened, ['j']);
    const says = async (how) => /내 책장에 있습니다/.test((await sheetOf('대법원 2031-06-26 2030두101', how)).html);   // (found in 책장's own search, or read just now: known to be there)
    assert.deepEqual([await says({ card: true }), await says({ card: true, kind: 'library' }), await says({ readerId: 'j' })], [true, false, false]);
    assert.match((await sheetOf('2031구합123', { card: true })).html, /내 책장에 있습니다 <button[^>]* data-open-file="k"/, 'a lower court\'s, asked for by its number alone');
    // (another court's of that number is public: that one is shown, and the way to the one kept here stands beside it)
    const pub = (court) => (no) => (no === '2031구합123' || no.startsWith(court) ? { no: '2031구합123', courtName: court, date: '2032. 2. 6.', summary: '가상의 판단' } : null), number = async (court) => (await sheetOf('2031구합123', { card: true, there: pub(court) })).html;
    const theirs = await number('부산지방법원'); assert.match(theirs, /data-court-open[\s\S]*같은 번호의 다른 판결 <button[^>]* data-cq="서울행정법원 2031구합123">서울행정법원</); assert.doesNotMatch(theirs, /내 책장에|이 사건이 없습니다/);
    const own = await number('서울행정법원'); assert.match(own, /내 책장에 있습니다[\s\S]*data-court-open/); assert.doesNotMatch(own, /다른 판결/);
    const other = await sheetOf('대법원 2031-06-26 2030두999');
    assert.doesNotMatch(other.html, /내 책장/); assert.match(other.html, /원문에서 확인해 주세요/);
    // (where a room keeps judgments' files: asked for only where none stands on the shelf)
    laws.takeOwn({ rows: async () => [], open: () => true });
    try { for (const [no, wants] of [['서울행정법원 2031구합123', false], ['대법원 2030두999', true]]) for (const card of [true, false]) assert.equal(/data-judg-in/.test((await sheetOf(no, { card })).html), wants, `${no} ${card}`); }
    finally { laws.takeOwn({ rows: async () => [], open: () => false }); }
  });

  test(dir + ' a judgment cited in a paper: its note does not doubt the number of one kept here, nor asks for its file', async () => {
    const { ReaderCite } = await readerCite(), body = {}, v = { kind: 'court', no: '대법원 2031. 6. 26. 선고 2030두101 판결' };
    const says = async (file) => { await ReaderCite.prototype.courtFill.call({ noteView: v, notePlace: noop, offerNear: noop, o: { courtCase: async () => null, onCaseFile: () => file } }, v, {}, body); return body.innerHTML; };
    laws.takeOwn({ rows: async () => [], open: () => true });
    const kept = await says(noop), none = await says(null); laws.takeOwn({ rows: async () => [], open: () => false });
    assert.match(kept, /법제처가 공개한 판결 가운데 이 사건이 없습니다\./); assert.doesNotMatch(kept, /data-judg-in/); assert.match(kept, /국가법령정보센터에서 검색/);
    assert.match(none, /원문에서 확인해 주세요/); assert.match(none, /data-judg-in>판결문 파일 넣기</);
  });

  test(dir + ' on a line that is cut short it begins with its number: a tab, the bar of a phone, 이어 읽기; a paper and a name of the owner\'s own as they are', async () => {
    const all = [{ id: 'c', name: '헌재 2099. 8. 23. 2098헌가27.pdf' }, ...files], read = {}, of = (n) => n.replace(/\.pdf$/, ''), title = '서울행정법원 2032. 2. 6. 선고 2031구합123 판결';
    const S = { index: { files: all }, tabs: all.map(({ id }) => ({ id })), state: { files: read }, cached: new Set() };
    const m = await shelf(['app-shelf.js'], { S, I: {}, esc: String, liveFiles: () => all, shelfFiles: () => all, fileById: (id) => all.find((f) => f.id === id), pageLabel: () => '3쪽', shownName: (f) => of(f.name).replace('_', ', '), titleText: (f) => of(f.name).split('_').at(-1) }, { expose: ['readingLine'] });
    assert.deepEqual(m.tabInfo().map((t) => t.title), ['2098헌가27 헌재 2099. 8. 23.', '내가 붙인 이름', '2031구합123 서울행정법원 2032. 2. 6.', '김가온, 가상허가의 취소']);
    const { Reader } = await import(new URL('reader.js', at)), box = { classList: { add: noop, remove: noop } };
    const bar = (width, tabs) => { Reader.prototype.renderTabs.call({ $: () => box, root: { clientWidth: width, classList: { contains: () => false } }, tabs, o: { id: 'k', title, onTabList: noop } }); return /<b>(.*?)<\/b>/.exec(box.innerHTML)[1]; }, short = '2031구합123 서울행정법원 2032. 2. 6.';
    assert.deepEqual([bar(384, m.tabInfo()), bar(384, m.tabInfo().slice(2, 3)), bar(1180, m.tabInfo().slice(2, 3)), bar(384, [])], [short, short, short, title]);
    const on = (id) => { for (const k in read) delete read[k]; read[id] = { page: 2, at: 1 }; return /<b>(.*?)<\/b>/.exec(m.readingLine())[1]; };
    assert.deepEqual(['c', 'j', 'k', 'p'].map(on), ['2098헌가27 헌재 2099. 8. 23.', '내가 붙인 이름', short, '가상허가의 취소']);
    S.lastPair = { a: { id: 'k' }, b: { id: 'p' } }; assert.match(m.readingLine(), /title="나란히: 2031구합123 서울행정법원 2032\. 2\. 6\. · 가상허가의 취소"/);
  });
}
