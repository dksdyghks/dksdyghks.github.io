import { test } from 'node:test';
import assert from 'node:assert/strict';
for (const room of ['1502', '0608']) {
  const { picturePages, lib } = await import('../' + room + '/pdfkit.js');
  test(room + ' a mixed handout checks each successful sample once and preserves legible Japanese', async () => {
    const { OPS } = await lib();
    const kana = 'ここでは、いわゆるプライバシーの権利についてどのように考えればよいかを、判例をもとに検討する。'.repeat(5);
    const texts = Array.from({length: 10}, (_, i) => i % 2 ? 'Reference ' + i : '');
    texts.push(kana, 'カナダのプライバシーとデータ'.repeat(15), '\ufffd'.repeat(200));
    const examined = [], released = [];
    const doc = {
      numPages: texts.length,
      async getPage(n) {
        const i = n - 1;
        return {
          view: [0, 0, 100, 100],
          async getOperatorList() {
            examined.push(i);
            return i % 2 ? { fnArray: [], argsArray: [] } :
              { fnArray: [OPS.transform, OPS.paintImageXObject], argsArray: [[100,0,0,100,0,0], []] };
          },
          cleanup() { released.push(i); }
        };
      }
    };
    assert.deepEqual(await picturePages(doc, texts), [0, 2, 4, 6, 8, 12]);
    assert.equal(examined.length, 10);
    assert.deepEqual(released, examined);
  });
  test(room + ' a paper whose letters are drawn is a scan; a blank page, a map with its caption and a short table are not', async () => {
    const { OPS } = await lib(), many = [[1, 2, 3].flatMap(() => Array(1000).fill(14)), []];
    const paper = (texts, args) => ({ numPages: texts.length, getPage: async (n) => ({ view: [0, 0, 100, 100], getOperatorList: async () => ({ fnArray: args[n - 1].map(() => OPS.constructPath), argsArray: args[n - 1] }), cleanup() {} }) });
    const drawn = ['', '', ''], own = ['', '그림 1', '표 1', '본문'.repeat(200)];
    assert.deepEqual(await picturePages(paper(drawn, [[many], [many, many], [many]]), drawn), [0, 1, 2]);
    assert.deepEqual(await picturePages(paper(own, [[], [many], [[[13, 14], []]], []]), own), []);
  });
}
