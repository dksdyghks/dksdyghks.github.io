// 판결문 of our own by hand (app-judg.js and the places that lead to it): what is said of files put in, twice there or refused, when
// it stops, what is asked before one is deleted, where a file let go is taken for a judgment, and that no other room sees any of it.
// Courts, numbers and texts are invented; nothing is asked of any server.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPart } from './lib-module-harness.mjs';

const wait = (ms = 5) => new Promise((r) => setTimeout(r, ms));
for (const dir of ['site/shelf', '../1502', '../0608']) {
  const at = new URL(dir, import.meta.url), own = await import(new URL(at.href + '/laws.js'));
  const pdf = (name) => Object.assign(new Blob(['%PDF-']), { name }), rowOf = (no) => ({ court: '대법원', day: '2031-06-25', no, nos: [no], name: '가상처분취소', kind: '판결' });
  // (a file's name says what is in it: a number, or the reason it is none)
  async function world({ had = () => null, put = async () => {}, sure = true, d = {}, more = {} } = {}) {
    const w = { said: [], put: [], shelved: null, opened: [], ears: [], gone: [], sheets: [], S: {}, on: {}, drawn: [], line: true };
    const button = {}, page = { all: {}, addEventListener: (type, f) => w.ears.push(f), querySelectorAll: (s) => page.all[s] || [] };
    w.page = page;
    Object.assign(w, await loadPart(at, 'app-judg.js', {
      judg: { start() {}, put: async (x) => { await put(x); w.put.push(x.row.no); }, rowOf: async (id) => (id === 'x1' ? { id, court: '대법원', day: '20310625', no: '2030두101' } : undefined), remove: async (id) => { if (!w.line) throw { code: 'offline' }; w.gone.push(id); }, pdf: async () => { if (!w.line) throw { code: 'offline' }; return Object.assign(new Blob(['%PDF-']), { name: '대법원 2030두101.pdf' }); } },
      laws: { ...own, courtCase: async (ref) => had(own.courtQuery(ref).no) }, naming: { brief: (s) => s }, esc: (s) => s, noNet: () => !w.line, offline: (e) => e?.code === 'offline', S: w.S, $: (s) => (s === '.to-shelf' ? button : w.on[s]),
      courtSheet: (ref) => w.opened.push(ref), dropRow: (n) => w.gone.push(n), saveFile: (f, name = f.name) => w.said.push('saved ' + name), closeSheet: () => w.said.push('closed'), hideToast() {},
      confirmBox: async (...q) => { w.said.push(q.join(' / ')); return sure; }, sheet: (html) => { w.sheets.push(html); return {}; }, toast: (s, ms, act) => { w.said.push(act ? `${s} [${act.label}]` : s); w.act = act?.fn; },
      el: () => ({ shown: [], append(x) { this.shown.push(x.alt); } }), Image: class {}, openBytes: async () => ({ destroy() { w.said.push('let go'); } }), thumbnail: async (doc, wide, i) => { w.drawn.push(i); return new Blob(['x']); }, URL: { createObjectURL: () => 'blob:' },
      pickPdf: async () => [pdf('2030두101.pdf')], upload: (fs) => { w.shelved = fs.map((f) => f.name); }, document: page,
      './judg.js': { judgmentFile: async (bytes, name) => (/^\d/.test(name) ? { row: rowOf(name.replace(/\.\w+$/, '')), d: { reason: '이유', ...d } } : { why: name.replace(/\.\w+$/, '') }) },
      ...more,
    }));
    w.shelve = () => button.onclick();
    w.press = async (data) => { const b = { dataset: data, textContent: data.judgPages ? '[그림: 원본 PDF 3~5쪽]' : 'PDF 내려받기', after(x) { b.nextElementSibling = x; } }; w.ears.forEach((f) => f({ target: { closest: () => b } })); await wait(); return b; };
    return w;
  }

  test(dir + ' one file: put in, and its judgment opened from what is said; refused, to the shelf instead', async () => {
    const w = await world();
    await w.putIn([pdf('2030두101.pdf')]);
    assert.deepEqual([w.put, w.said], [['2030두101'], ['판결문 넣는 중', '대법원 2030두101 판결을 넣었습니다 [보기]']]);
    w.act(); assert.deepEqual(w.opened, [own.courtRef({ court: '대법원', date: '2031-06-25', no: '2030두101' })]);
    await w.putIn([pdf('판결문이 아닙니다.pdf')]);
    assert.equal(w.said.at(-1), '판결문이 아닙니다.pdf · 판결문이 아닙니다 [책장에 올리기]');
    w.act(); assert.deepEqual([w.shelved, w.put.length], [['판결문이 아닙니다.pdf'], 1]);
  });

  test(dir + ' one of ours is put on the shelf as a file is, and opened from there when pressed again; without a line nothing goes in', async () => {
    const shelf = [], opened = [], w = await world({ more: { fileOfCase: (q) => shelf.find((f) => f.no === q.no && q.court === '대법원' && q.date === '2031-06-25'), openFile: (id) => opened.push(id), leaveSheet() {}, upload: ([file], kci, known, { done }) => { shelf.push({ id: 'f' + shelf.length, no: '2030두101', name: file.name }); done(true); } } });
    w.start(); w.line = false; await w.press({ judgShelf: 'x1' }); assert.deepEqual([shelf.length, w.said], [0, ['인터넷에 연결되면 받을 수 있습니다']]);
    w.line = true; const b = await w.press({ judgShelf: 'x1' });
    assert.deepEqual([shelf.map((f) => f.name), b.textContent, b.disabled, opened], [['대법원 2030두101.pdf'], '책장에서 열기', false, []]);
    await w.press({ judgShelf: 'x1' }); assert.deepEqual([shelf.length, opened], [1, ['f0']]);
  });

  test(dir + ' many: one line while they go in, at the end one sentence, and by name only those refused', async () => {
    const w = await world({ had: (no) => (no === '2030두2' ? { reason: '이유' } : null) });
    await w.putIn(['2030두1.pdf', '2030두2.pdf', '글자가 없는 파일입니다.pdf', '2030두3.pdf'].map(pdf));
    assert.deepEqual([w.put, w.said], [['2030두1', '2030두3'], [1, 2, 3, 4].map((n) => `판결문 넣는 중 · ${n} / 4`)]);
    assert.match(w.sheets[0], /판결 2건을 넣었습니다 · 이미 있음 1건 · 넣지 못함 1건/);
    assert.ok(w.sheets[0].includes('글자가 없는 파일입니다.pdf') && !w.sheets[0].includes('2030두'));
    w.shelve(); assert.deepEqual(w.shelved, ['글자가 없는 파일입니다.pdf']);
    w.S.readerId = 'p';   // (over a paper being read no sheet is laid)
    await w.putIn(['2030두4.pdf', '글자가 없는 파일입니다.pdf'].map(pdf));
    assert.deepEqual([w.said.at(-1), w.sheets.length], ['판결 1건을 넣었습니다 · 넣지 못함 1건 [보기]', 1]);
    await w.putIn(['2030두5.pdf', '2030두6.pdf'].map(pdf));
    assert.equal(w.said.at(-1), '판결 2건을 넣었습니다');
  });

  test(dir + ' one that can be read here already is not put in again, and is named; a file whose PDF is not here yet is, and one with more of the text', async () => {
    const all = { '2030두1': { reason: '이유' }, '2030두2': { reason: '' }, '2030두3': { own: 'a', pdf: 9, reason: '이유' }, '2030두4': { own: 'b', pdf: 0, reason: '이유' } }, w = await world({ had: (no) => all[no] });
    await w.putIn(Object.keys(all).map((no) => pdf(no + '.pdf')));
    assert.deepEqual([w.put, w.said.at(-1)], [['2030두2', '2030두4'], '판결 2건을 넣었습니다 · 이미 있음 2건']);
    await w.putIn([pdf('2030두4.hwpx')]);
    assert.equal(w.said.at(-1), '대법원 2030두4 판결은 이미 있습니다 [보기]');
    const long = await world({ had: (no) => all[no], d: { reason: '이유와 그 뒤의 글' } });
    await long.putIn(Object.keys(all).map((no) => pdf(no + '.pdf')));
    assert.deepEqual(long.put, ['2030두2', '2030두3', '2030두4']);   // (what the 법제처 has is never put in)
  });

  test(dir + ' the line gone or the room full: it stops there and says how many are left; one file at fault stops nothing', async () => {
    const four = ['2030두1.pdf', '2030두2.pdf', '2030두3.pdf', '2030두4.pdf'].map(pdf), stop = (e, line = true) => ({ put: async (x) => { if (x.row.no === '2030두2') { w.line = line; throw e; } } });
    let w = await world(stop({ code: 'offline' }, false)); await w.putIn(four);
    assert.deepEqual([w.put, w.said.at(-1)], [['2030두1'], '판결 1건을 넣었습니다 · 인터넷이 끊겨 3건은 넣지 못했습니다']);
    w = await world(stop({ code: 'offline' })); await w.putIn([four[1]]);
    assert.equal(w.said.at(-1), '서버에 닿지 않아 넣지 못했습니다');
    w = await world(stop({ code: 'full' })); await w.putIn(four);
    assert.equal(w.said.at(-1), '판결 1건을 넣었습니다 · 자리가 없어 3건은 넣지 못했습니다');
    w = await world(stop({ code: 'too_large' })); await w.putIn(four);
    assert.deepEqual(w.put, ['2030두1', '2030두3', '2030두4']); assert.match(w.sheets[0], /2030두2\.pdf.*파일이 너무 큽니다/);
  });

  test(dir + ' let go while others go in: they wait their turn, and all are told of together', async () => {
    let w; w = await world({ put: async (x) => { if (x.row.no === '2030두1') w.putIn([pdf('2030두3.pdf')]); } });
    await w.putIn(['2030두1.pdf', '2030두2.pdf'].map(pdf));
    assert.deepEqual([w.put, w.said.at(-1)], [['2030두1', '2030두2', '2030두3'], '판결 3건을 넣었습니다']);
  });

  test(dir + ' the button where a judgment was not found: its file put in, that place looks again', async () => {
    const w = await world(), looked = []; w.start(); w.start();
    const card = { _again: () => looked.push('card') };
    w.page.all['[data-judg-in]'] = [{ parentElement: { parentElement: card } }, { parentElement: card }];
    await w.press({ judgIn: '' });
    assert.deepEqual([w.put, looked], [['2030두101'], ['card']]);
  });

  test(dir + ' 삭제 asks first and says what goes; then the judgment is gone from the server and its row from the screen', async () => {
    const row = { dataset: { courtOpen: own.courtRef({ court: '대법원', date: '2031-06-25', no: '2030두101' }) } }, other = { dataset: { courtOpen: '대법원 2030두102' } };
    let w = await world({ sure: false }); w.start(); await w.press({ judgDel: 'x1' });
    assert.deepEqual([w.gone, w.said], [[], ['판결문 삭제 / ‘대법원 2030두101’ 판결문을 삭제합니다. 내 연구실 모두에서 없어지고 되돌릴 수 없습니다. / 삭제 / true']]);
    w = await world(); w.start(); w.page.all['[data-court-open]'] = [row, other]; await w.press({ judgDel: 'x1' });
    assert.deepEqual([w.gone, w.said.slice(1)], [['x1', row], ['closed', '삭제했습니다']]);
    w = await world(); w.line = false; w.start(); await w.press({ judgDel: 'x1' });
    assert.deepEqual([w.gone, w.said.at(-1)], [[], '인터넷에 연결되면 삭제할 수 있습니다']);
  });

  test(dir + ' PDF 내려받기: the file under the judgment\'s own name; without a line it says so', async () => {
    const w = await world(); w.start();
    const b = await w.press({ judgPdf: 'x1' });
    assert.deepEqual([w.said, b.textContent, b.disabled], [['saved 대법원 2030두101.pdf'], 'PDF 내려받기', false]);
    w.line = false; await w.press({ judgPdf: 'x1' });
    assert.equal(w.said.at(-1), '인터넷에 연결되면 받을 수 있습니다');
  });

  test(dir + ' pages that are pictures alone: pressed, they stand under the line that names them; pressed again, away', async () => {
    const w = await world(); w.start();
    const b = await w.press({ judgPages: 'x1' }); await wait();
    assert.deepEqual([w.drawn, b.nextElementSibling.shown, b.textContent, w.said], [[2, 3, 4], ['3쪽', '4쪽', '5쪽'], '[그림: 원본 PDF 3~5쪽]', ['let go']]);
    w.ears.forEach((f) => f({ target: { closest: () => b } })); await wait();
    assert.deepEqual([b.nextElementSibling.hidden, w.drawn.length], [true, 3]);
    w.line = false; await w.press({ judgPages: 'x1' });
    assert.equal(w.said.at(-1), '인터넷에 연결되면 받을 수 있습니다');
  });

  test(dir + ' a file let go is a judgment on 검색 › 판례 and where one was not found, a paper everywhere else', async () => {
    async function let_go({ keeps = true, kind = 'home', reading = '', shown = [] }) {
      const ears = {}, did = [], words = [], node = { append() {}, appendChild() {}, remove() {}, classList: { add() {}, remove() {}, toggle() {} } };
      const { takeDrops } = await loadPart(at, 'app-upload.js', { window: { addEventListener: (type, f) => (ears[type] ||= []).push(f), removeEventListener() {} }, document: { body: node, querySelector: () => null, addEventListener() {} }, $: (s) => (s === '.app' || shown.includes(s) ? node : null), esc: (s) => s,
        el: (tag, cls, html) => { words.push(/<b>(.*?)<\/b>/.exec(html)?.[1]); return { ...node }; }, I: {}, INTO: '', shelfBare: () => kind === 'home', lockShown: false, folderById: () => null, laws: { keepsOwn: () => keeps }, closeSheet() {}, S: { view: { kind }, readerId: reading, uploads: [] }, './app-judg.js': { putIn: () => did.push('judg') } },
      { expose: ['takeDrops'], replace: { upload: () => did.push('shelf'), filesFromDrop: async () => [pdf('가.pdf')] } });
      takeDrops();
      const e = { dataTransfer: { types: ['Files'] }, target: null, preventDefault() {} };
      ears.dragenter.forEach((f) => f(e)); ears.drop.forEach((f) => f(e)); await wait();
      return [did[0], words[0]];
    }
    const JUDG = ['judg', '놓으면 판결문으로 넣습니다'], SHELF = ['shelf', '놓으면 책장에 올립니다'], HERE = ['shelf', '여기에 놓으면 올립니다'];
    assert.deepEqual(await let_go({ kind: 'cases' }), JUDG);
    assert.deepEqual(await let_go({}), SHELF);
    assert.deepEqual(await let_go({ kind: 'search' }), HERE);
    assert.deepEqual(await let_go({ kind: 'cases', keeps: false }), HERE);   // (somebody else's room)
    assert.deepEqual(await let_go({ kind: 'search', shown: ['[data-judg-in]'] }), JUDG);
    assert.deepEqual(await let_go({ kind: 'cases', reading: 'p', shown: ['[data-judg-in]'] }), HERE);   // (what a paper lies over does not count)
    assert.deepEqual(await let_go({ kind: 'cases', reading: 'p', shown: [':is(.reader-host, .sheet-wrap) [data-judg-in]'] }), JUDG);
    assert.deepEqual(await let_go({ kind: 'cases', shown: ['.sheet-wrap .drop-zone'] }), HERE);
  });

  test(dir + ' no button in a room without such a store, one in the owner\'s', async () => {
    const { fileWay, keepsOwn, takeOwn } = await loadPart(at, 'laws.js', {});
    assert.deepEqual([fileWay(), keepsOwn()], ['', false]);
    let tag = false; takeOwn({ rows: async () => [], text: async () => null, open: () => tag });
    assert.equal(fileWay(), ''); tag = true;
    assert.match(fileWay(), /data-judg-in>판결문 파일 넣기</);
  });

  test(dir + ' a row of ours shows the place of its text where the words stand together, not its parties', async () => {
    const IntersectionObserver = class { constructor(f) { this.f = f; } observe(target) { this.f([{ isIntersecting: true, target }]); } unobserve() {} };
    const reason = `【원 고】 별빛 주식회사\n【피 고】 관측소장\n【주 문】 상고를 기각한다.\n【이 유】 ${'가상의 사정을 본다. '.repeat(30)}별빛은 달랐다. ${'다른 사정을 본다. '.repeat(30)}별빛 관측소의 소음이 기준을 넘었다.`, said = { text: { own: 'a', reason, points: '별빛 허가', summary: '' }, name: { own: 'a', reason, points: '', summary: '' }, theirs: { reason, points: '별빛 허가', summary: '' } };
    const { courtSnips } = await loadPart(at, 'app-law-screens.js', { laws: { courtCase: async (r) => said[r], lawOf: async () => null }, precq: { words: (q) => q.split(' ') }, esc: (s) => s, IntersectionObserver, S: { view: {} } }, { expose: ['courtSnips'], replace: { articleAsk: () => null } });
    const row = (snip, where) => ({ dataset: { snip, at: where }, isConnected: true, classList: { add() {} }, parentNode: { querySelector: () => null } }), rows = [row('text', 'text'), row('text', 'points'), row('theirs', 'text')];
    await courtSnips({ closest: () => null, querySelectorAll: () => rows }, '별빛 관측소', () => true); await wait(20);
    assert.match(rows[0].innerHTML, /^<em class="pq-at">본문<\/em> … .*<mark>별빛<\/mark> <mark>관측소<\/mark>의 소음이 기준을 넘었다\.$/);
    for (const r of rows.slice(1)) assert.equal(r.innerHTML, '<mark>별빛</mark> 허가');
  });
}
