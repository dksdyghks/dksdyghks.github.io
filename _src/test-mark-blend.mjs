import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
// A highlight is ink under the letters, not a coat over them. .pg-marks and .pg-hits have a z-index, so what is inside mixes
// only within them: the layers themselves have to be multiplied with the page, or black text under a mark turns brown.
test('the layers of marks and search hits are multiplied with the page', () => {
  const css = fs.readFileSync(new URL('./site/shelf/app.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  for (const layer of ['.pg-marks', '.pg-hits']) {
    const own = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, sel]) => sel.split(',').some((s) => s.trim() === layer)).map(([, , body]) => body).join(';');
    assert.match(own, /mix-blend-mode:\s*multiply/, layer);
    assert.doesNotMatch(own, /isolation:\s*isolate|mix-blend-mode:\s*normal/, layer);
  }
});
// Whatever changes on the page, the browser restyles every element a :has() rule may end in. One that ends in a bare span is
// every word of an open paper, some ten thousand: the pages stand still at each change. Such a state is said by a class.
test('no :has() rule ends in a bare span: a change beside an open paper leaves its words alone', () => {
  const css = fs.readFileSync(new URL('./site/shelf/app.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = [...css.matchAll(/([^{};]+)\{/g)].flatMap(([, sel]) => sel.split(/,(?![^(]*\))/)).filter((s) => /:has\(/.test(s) && !s.trim().startsWith('@'));
  assert.ok(rules.length > 20);
  assert.deepEqual(rules.filter((s) => /(?:^|[\s>+~])(?:span|br|\*)$/.test(s.trim())), []);
});
