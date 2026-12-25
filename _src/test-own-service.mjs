// The owner's own judgment service ('judgments' in _src/rooms.json): a way to a judgment the app does not have, in the owner's rooms alone.
// Only 1502's files name it. Of any other room the server says so to a signed-in device (test-judg.mjs, test-lock-boot.mjs): no file or open answer tells whose it is.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { loadShelf } from './lib-module-harness.mjs';

const at = (p) => new URL(p, import.meta.url), read = (p) => readFileSync(at(p), 'utf8');
const OWNER = ['1502'], ROOMS = ['1502', '0608', '0224'], { rooms } = JSON.parse(read('./rooms.json'));
const own = rooms[0].judgments, NAMED = /엘박스|\blbox\b/;

test("only 1502's config.js has it, and no other page can be given it", () => {
  assert.deepEqual(rooms.filter((r) => r.judgments).map((r) => r.dir), OWNER);
  for (const r of rooms) assert.equal(NAMED.test(read(`../${r.dir}/config.js`)), OWNER.includes(r.dir), r.dir);
  const made = (entry) => execFileSync('python3', ['-B', '-c', 'import json, sys\nsys.path.insert(0, sys.argv[1])\nfrom make_rooms import room_config\nprint(room_config(json.loads(sys.argv[2])))', at('./site').pathname, JSON.stringify(entry)], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  for (const entry of [{ dir: '0608', room: '0608' }, { dir: 'r', any: true, room: '' }, { dir: 'search', room: '' }]) { assert.doesNotMatch(made(entry), NAMED); assert.throws(() => made({ ...entry, judgments: own }), entry.dir); }
});

test('no shared module, page or script names it, and the server to a signed-in device of the owner\'s alone (test-judg.mjs)', () => {
  const data = /^(?:kciq?|precq?|hjq|lawhist|vendor|fonts|img|node_modules|\.git)$/, found = [];
  const walk = (dir) => { for (const e of readdirSync(at(dir), { withFileTypes: true })) if (e.isDirectory()) { if (!data.test(e.name)) walk(`${dir}${e.name}/`); } else if (/\.(?:html|m?js|css|json|webmanifest)$/.test(e.name) && NAMED.test(read(dir + e.name))) found.push(dir + e.name); };
  for (const e of readdirSync(at('../'), { withFileTypes: true })) if (e.isDirectory() && !data.test(e.name) && e.name !== '_src') walk(`../${e.name}/`); else if (/\.html$/.test(e.name) && NAMED.test(read('../' + e.name))) found.push(e.name);
  walk('./site/');
  assert.deepEqual(found.sort(), [...OWNER.map((r) => `../${r}/config.js`), './site/shelf/config.js', './site/shelf-server/worker.js'].sort());
  if (existsSync(at('../search/index.html'))) assert.doesNotMatch(read('../search/index.html'), /"judgments"/);
});

for (const dir of ['./site/shelf', ...ROOMS.map((r) => '../' + r)]) {
  test(dir + ' a judgment the app does not have: straight to it where its court is known, else to the front page with the number copied', async () => {
    const laws = await import(`${dir}/laws.js`), { ReaderCite } = await import(`${dir}/reader.js`).then(() => import(`${dir}/reader-cite.js`));
    const { courtMissHtml, courtDayLine } = await loadShelf(at(dir), 'app-bills.js', { laws, esc: String, $: (q, box) => box[q], setText: (at, s) => { at.textContent = s; } }, { expose: ['courtMissHtml', 'courtDayLine'] });
    const links = (html) => [...html.matchAll(/<a [^>]*?href="([^"]*)" target="_blank" rel="([^"]*)"(?: data-copy-no="([^"]*)")?>([^<]*)</g)].map(([, href, rel, copy, text]) => ({ href: decodeURI(href), rel, copy, text }));
    const card = (ref) => links(courtMissHtml(ref, laws.courtQuery(ref)?.no || ref, '', ''));
    const note = async (no) => { const v = { no }, body = {}; await ReaderCite.prototype.courtFill.call({ noteView: v, notePlace() {}, offerNear() {}, o: { courtCase: async () => null } }, v, {}, body); return links(body.innerHTML); };
    try {
      delete globalThis.SHELF_CONFIG;
      assert.deepEqual([card('대법원 2010두99859').length, (await note('대법원 2010두99859')).length], [2, 1]);
      globalThis.SHELF_CONFIG = { judgments: own };
      const ways = card('서울고법 2008누91234'), [first] = ways;
      assert.equal(ways.length, 3); assert.deepEqual(first, { href: 'https://lbox.kr/case/서울고등법원/2008누91234', rel: 'noopener noreferrer', copy: undefined, text: '엘박스에서 보기' });
      const noted = await note('대법원 2010두99859'); assert.equal(noted.length, 2); assert.equal(noted[0].href, 'https://lbox.kr/case/대법원/2010두99859');
      // (its day beside it as a paper cites it; joined numbers: the first)
      for (const ref of ['서울행정법원 2009. 2. 5. 선고 2008구합99124 판결', '서울행정법원 2009-02-05 2008구합99124', '서울행정법원 2009년 2월 5일 선고 2008구합99124', '서울행정법원 2008구합99124, 99125', '서울행정법원 2008구합99124(병합)', '서울행정법원 2009. 11. 10 선고 2008구합99124', '서울행정법원 2009. 11. 10 자 2008구합99124']) assert.equal(card(ref)[0].href, 'https://lbox.kr/case/서울행정법원/2008구합99124', ref);
      for (const ref of ['2008누91234', '수원지법 성남지원 2008누91234', '원심인 고등법원 2008누91234', '해당 지방법원 2008누91234']) assert.deepEqual(card(ref)[0], { href: 'https://lbox.kr/', rel: 'noopener noreferrer', copy: '2008누91234', text: '엘박스에서 검색' }, ref);
      // (a number asked alone: straight to it once the shelf's papers name its court)
      const way = { dataset: { copyNo: '2008누91234' }, outerHTML: laws.ownWay('2008누91234') }, box = { '.cm-day': {}, '.lc-acts a': way }, cite = (a) => [{ snips: [{ a }] }];
      courtDayLine(box, '2008누91234', cite('이 사건의')); assert.equal(links(way.outerHTML)[0].href, 'https://lbox.kr/');
      courtDayLine(box, '2008누91234', cite('이에 대하여 서울고법 2009. 5. 7. 선고')); assert.equal(links(way.outerHTML)[0].href, 'https://lbox.kr/case/서울고등법원/2008누91234');
      for (const ref of ['2019헌바1', '헌재 2020. 1. 1. 2019헌바1', '']) assert.equal(laws.ownWay(ref), '', ref);
    } finally { delete globalThis.SHELF_CONFIG; }
  });
}
