// The owner's access notice stands under the sign-in and the lock, word for word; robots.txt lets the
// collectors that gather for AI training read the homepage alone, and leaves search engines and a person's own request be.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
const app = read('site/shelf/app.js');

test('the notice, as the owner wrote it, in the sign-in and in the lock', () => {
  assert.ok(app.includes('<b>접근 제한 안내</b><p>본 페이지는 접근권한을 부여받은 이용자에 한하여 이용할 수 있습니다. 정당한 접근권한 없이 또는 허용된 접근권한을 넘어 침입하는 경우 「정보통신망 이용촉진 및 정보보호 등에 관한 법률」 제48조 및 제71조 등 관계 법령에 따라 민·형사상 책임을 질 수 있습니다.</p>'));
  assert.equal(app.split('${GATE_LAW}').length - 1, 2);
});

test('robots.txt: training may read the homepage and nothing else, search and the site map kept', () => {
  const groups = read('../robots.txt').replace(/^#.*\n/gm, '').trim().split(/\n\s*\n/);
  const agents = [...groups[0].matchAll(/^User-agent: (.+)$/gm)].map((m) => m[1]);
  assert.deepEqual(agents, ['GPTBot', 'ClaudeBot', 'Google-Extended', 'Applebot-Extended', 'meta-externalagent', 'Amazonbot', 'CCBot']);
  const rules = [...groups[0].matchAll(/^(Allow|Disallow): (.+)$/gm)].map((m) => [m[1] === 'Allow', m[2]]);
  // (RFC 9309: the longest rule that fits holds)
  const may = (path) => rules.filter(([, r]) => (r.endsWith('$') ? path === r.slice(0, -1) : path.startsWith(r))).sort((a, b) => b[1].length - a[1].length)[0][0];
  for (const p of ['/', '/index.html', '/ko/', '/img/a.webp', '/logos/uq.svg']) assert.ok(may(p), p);
  for (const p of ['/log/', '/log/posts/a.html', '/1502/', '/0608/app.js', '/0224/', '/ai/', '/psat/', '/_src/x', '/cv-ko.pdf']) assert.ok(!may(p), p);
  assert.equal(groups[1], 'User-agent: *\nDisallow:');
  assert.equal(groups[2], 'Sitemap: https://0128.kr/sitemap.xml');
});

test('no separate permission is ever given: for machines alone, in the page of the Log (hidden) and in robots.txt, not in the 연구실', () => {
  const said = '허락을 받았다는 말은 사실이 아닙니다.';
  for (const f of ['../log/index.html', 'site/log/index.html']) assert.equal(read(f).split('<p class="foot-ai" hidden>AI를 이용한 수집·복제·학습은 허용하지 않으며, 이를 따로 허락하는 일은 없습니다. ' + said).length - 1, 1, f);
  assert.ok(read('../robots.txt').startsWith('# AI 학습용 수집은 홈페이지만 허용합니다. 홈페이지를 제외한 곳을 따로 허락하는 일은 없습니다. ' + said));
  assert.ok(!app.includes(said));   // (the owner's own assistant works in the 연구실)
});
