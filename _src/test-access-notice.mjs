// The owner's access notice stands under the sign-in and the lock, word for word; robots.txt refuses the
// collectors that gather for AI training and leaves every search engine and a person's own request alone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
const app = read('site/shelf/app.js');

test('the notice, as the owner wrote it, in the sign-in and in the lock', () => {
  assert.ok(app.includes('<b>접근 제한 안내</b><p>본 페이지는 접근권한을 부여받은 이용자에 한하여 이용할 수 있습니다. 정당한 접근권한 없이 또는 허용된 접근권한을 넘어 침입하는 경우 「정보통신망 이용촉진 및 정보보호 등에 관한 법률」 제48조 및 제71조 등 관계 법령에 따라 민·형사상 책임을 질 수 있습니다.</p>'));
  assert.equal(app.split('${GATE_LAW}').length - 1, 2);
});

test('robots.txt: training refused, search and the site map kept', () => {
  const groups = read('../robots.txt').replace(/^#.*\n/gm, '').trim().split(/\n\s*\n/);
  const agents = [...groups[0].matchAll(/^User-agent: (.+)$/gm)].map((m) => m[1]);
  assert.deepEqual(agents, ['GPTBot', 'ClaudeBot', 'Google-Extended', 'Applebot-Extended', 'meta-externalagent', 'Amazonbot', 'CCBot']);
  assert.match(groups[0], /^Disallow: \/$/m);
  assert.equal(groups[1], 'User-agent: *\nDisallow:');
  assert.equal(groups[2], 'Sitemap: https://0128.kr/sitemap.xml');
});
