// 법령해석례 in the 법령 screen and its text from 국가법령정보 공동활용 (LAW_OC, /api/law/item) when the public mirror has none:
// the sections asked under a law, and reading the DRF answer (질의요지 · 회답 · 이유). Invented answers; nothing is asked outside.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadShelf, loadPart } from './lib-module-harness.mjs';

const dir = new URL('site/shelf/', import.meta.url);

const DRF = { ExpcService: {
  법령해석례일련번호: '334617', 안건명: '가상법 제5조의 해석', 안건번호: '24-0123', 해석일자: '20240502',
  해석기관명: '법제처', 질의기관명: '가상부', 질의요지: '가상법 제5조의 “중요한 사항”이 무엇인지',
  회답: '가상법 제5조의 “중요한 사항”은 예시된 것을 말합니다.', 이유: '첫째 문단입니다.<br/>둘째 문단입니다.\n셋째 문단입니다.',
} };

for (const d of ['site/shelf', '../1502', '../0608']) {
  const at = new URL(d + '/', new URL('./', import.meta.url));

  test(d + ' 법령해석례 본문: the DRF answer read as 질의요지 · 회답 · 이유, escaped, with the row’s 안건번호 and day kept', async () => {
    const rules = await loadPart(at, 'rules.js', { store: { get: async () => null, put: async () => {} }, linkCases: (x) => x, fetch: async () => { throw Error('no network'); }, navigator: { onLine: true } });
    const rec = rules.expcService(DRF, { name: '가상법 제5조의 해석', no: '24-0123', asker: '가상부', date: '2024. 5. 2.', seq: '334617' });
    assert.ok(rec, 'the answer is read as a record');
    const html = rules.expcServiceView(rec);
    assert.match(html, /<h4>질의요지<\/h4>/);
    assert.match(html, /<h4>회답<\/h4>/);
    assert.match(html, /<h4>이유<\/h4>/);
    assert.match(html, /첫째 문단입니다\.<\/p><p class="rl-p">둘째 문단입니다\.<\/p><p class="rl-p">셋째 문단입니다\.<\/p>/, 'br and newlines split paragraphs; no tag survives');
    assert.match(html, /안건번호 24-0123 · 질의 가상부 · 2024\. 5\. 2\. 회신/);
    assert.match(html, /출처 국가법령정보 공동활용/);
    assert.equal(rec.name, '가상법 제5조의 해석', 'the sheet’s title');
    // (an answer with none of the three parts — a refusal, a page of something else — is not taken)
    for (const bad of [{ result: '실패' }, {}, null, { ExpcService: { 안건명: '다른 것' } }]) assert.equal(rules.expcService(bad, {}), null);
    // (a tag in the text is escaped, never markup)
    const evil = rules.expcService({ ExpcService: { 질의요지: '본문 <img src=x onerror=1>', 회답: '', 이유: '' } }, { seq: '1' });
    assert.doesNotMatch(rules.expcServiceView(evil), /<img/);
  });

  test(d + ' under a law the 법령해석례 section stands first among 법제처’s lists (then 행정규칙, 자치법규), quiet until it has rows', async () => {
    const asked = [];
    const moleg = {
      interps: async (q, pg) => { asked.push(['expc', q, pg]); return { total: 1, got: 1, rows: [{ seq: '334617', title: '가상법 제5조의 해석', no: '24-0123', asker: '가상부', date: '2024. 5. 2.', d: '20240502', nos: ['24-0123'], seqs: ['334617'] }] }; },
      rules: async (q, pg) => { asked.push(['admrul', q, pg]); return { total: 0, rows: [] }; },
      ordins: async (q, pg) => { asked.push(['ordin', q, pg]); return { total: 0, rows: [] }; },
    };
    const env = { moleg, el: (t, c, html) => ({ tag: t, className: c, innerHTML: html, dataset: {}, hidden: false }), $: () => null };
    const { ruleSecs } = await loadShelf(at, ['app-law-screens.js'], env, { expose: ['ruleSecs'], replace: { fillSec: async (box, kind, ask) => { await ask(1); return kind === 'expc' ? 1 : 0; } } });
    const box = { children: [], appendChild(x) { this.children.push(x); } };
    ruleSecs(box, '가상법', () => true);
    await new Promise((r) => setTimeout(r, 10));
    assert.deepEqual(box.children.map((x) => x.dataset.sec), ['expc', 'admrul', 'ordin']);
    assert.match(box.children[0].innerHTML, /^<h2 class="sec-h">법령해석례 <small>법제처<\/small> /);
    assert.deepEqual(asked, [['expc', '가상법', 1], ['admrul', '가상법', 1], ['ordin', '가상법', 1]]);
  });
}
