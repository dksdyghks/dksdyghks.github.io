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
