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
}
