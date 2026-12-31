// The night's batch on its way to main (kci-harvest/check-index.sh, publish-index.sh), over a small bare main: somebody else's push in
// the middle of it, and a part of it that does not stand the checks. main is never left half, or with what was not tried together.
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkout, day, env, gitIn } from './lib-night.mjs';

const PAPER = { 'kciq/index.json': '{"n":1001}', 'kciq/m.tsv': 'a new paper', 'kci/state.json': `{"through":"${day(1)}"}` }, JUDGMENT = { 'prec/2026.json': '{"2026다1":1}', 'precq/late.json': '{"docs":[],"n":1}' };
const ready = () => { const p = checkout(); p.tonight({ ...PAPER, ...JUDGMENT }, 'kci court'); const r = p.check(); assert.equal(r.status, 0, r.out); assert.match(r.output, /^kept=$/m); assert.equal(p.tried(), 1); return p; };

test('(a) a change to the homepage meanwhile: published on top of it, with no second trial', () => {
  const p = ready(); p.someone({ 'index.html': '<h1>new words</h1>' });
  const r = p.publish(); assert.equal(r.status, 0, r.out); assert.equal(p.tried(), 0);
  assert.deepEqual(p.titles(), ['매일 갱신 · KCI 논문, 판례', 'someone', 'first']); assert.match(p.main('index.html'), /new words/); assert.equal(p.main('1502/kciq/m.tsv'), 'a new paper');
  const night = JSON.parse(p.main('1502/night.json')); assert.deepEqual([night.kci, night.court.ran, night.hjq.ran], [{ ran: day(), to: day(1) }, day(), day(1)]);
  p.gone();
});
test('(b) a tool of the indexes changed meanwhile: tried again with it, then published; failing with it, main keeps what it has', () => {
  for (const [tool, status] of [['new', 0], ['strange', 1]]) {
    const p = ready(); p.someone({ '_src/site/shelf/_tools/tool.py': '# ' + tool });
    const r = p.publish(); assert.equal(Math.sign(r.status), status, r.out); assert.equal(p.tried(), 1);
    assert.equal(p.titles()[0], status ? 'someone' : '매일 갱신 · KCI 논문, 판례'); p.gone();
  }
});
test('(c) the same index file changed on both sides: not published, main as it was, no rebase left open', () => {
  const p = ready(); p.someone({ '1502/kciq/m.tsv': 'by hand' });
  const r = p.publish(); assert.notEqual(r.status, 0); assert.match(r.out, /main changed the same files/); assert.deepEqual(p.titles(), ['someone', 'first']); assert.equal(p.main('1502/kciq/m.tsv'), 'by hand');
  assert.doesNotMatch(p.git('status'), /rebase in progress/); p.gone();
});
test('main written anew meanwhile: the night goes on top of what it has become', () => {
  const p = ready(), theirs = gitIn(p.at('hubwork')); theirs('checkout', '-q', '--orphan', 'anew'); p.put('hubwork/index.html', 'cleaned'); theirs('add', '-A'); theirs('commit', '-q', '-m', 'anew'); theirs('push', '-q', '-f', 'origin', 'anew:main');
  const r = p.publish(); assert.equal(r.status, 0, r.out); assert.deepEqual(p.titles(), ['매일 갱신 · KCI 논문, 판례', 'anew']); assert.deepEqual([p.main('index.html'), p.main('1502/kciq/m.tsv')], ['cleaned', 'a new paper']); p.gone();
});
test('GitHub not answering for a moment: asked again a minute later; not at all: main as it was', () => {
  for (const [op, times, status] of [['fetch', 1, 0], ['push', 1, 0], ['fetch', 9, 1]]) {
    const p = ready(); p.put('bin/sleep', `#!/bin/sh\necho "$1" >>'${p.at('slept')}'\n`, 0o755); p.put('slept', ''); p.put('left', 'x'.repeat(times));
    p.put('bin/git', `#!/bin/bash\nif [[ $1 == ${op} && -s '${p.at('left')}' ]]; then truncate -s -1 '${p.at('left')}'; exit 128; fi\nPATH=\${PATH#*:} exec git "$@"\n`, 0o755);
    const r = p.publish(); assert.equal(Math.sign(r.status), status, r.out); assert.deepEqual(p.titles(), status ? ['first'] : ['매일 갱신 · KCI 논문, 판례', 'first']); if (op === 'fetch') assert.match(p.read('slept'), /^60$/m); p.gone();
  }
});
test('(d) main moves again right before the push: the second time it is there; moving every time, it gives up and forces nothing', () => {
  for (const [times, status] of [[1, 0], [9, 1]]) {
    const p = ready(), git = env.PATH.split(':').map((d) => d + '/git').find((f) => { try { return p.bash(['-c', '[[ -x $0 ]]', f]).status === 0; } catch { return false; } });
    // (a git that lets somebody in before its push, so many times)
    p.put('bin/git', `#!/bin/bash\nif [[ $1 == push && $(cat '${p.at('left')}') != 0 ]]; then n=$(( $(cat '${p.at('left')}') - 1 )); echo $n >'${p.at('left')}'; cd '${p.at('hubwork')}' && ${git} pull -q --rebase origin main && echo $n >index.html && ${git} -c user.name=t -c user.email=t@example.invalid commit -qam race && ${git} push -q origin main; cd - >/dev/null; fi\nexec ${git} "$@"\n`, 0o755);
    p.put('left', String(times));
    const r = p.publish(); assert.equal(Math.sign(r.status), status, r.out);
    assert.deepEqual(p.titles(), status ? ['race', 'race', 'race', 'first'] : ['매일 갱신 · KCI 논문, 판례', 'race', 'first']); assert.equal(p.tried(), 0); p.gone();
  }
});

// what is on main after a night of all sources with these files, what was put back, how many trials it took, and the colour of the run
const night = (files) => {
  const p = checkout(), all = { ...PAPER, ...JUDGMENT, 'lead/v.json': '{"of":1}', 'lawidx.json': '{"a":1,"b":2,"c":3}', ...files };
  p.tonight(all, 'kci court hjq lead law'); const c = p.check(), kept = /^kept=(.*)$/m.exec(c.output)?.[1], tried = p.tried();
  const r = c.status === 0 && p.publish({ CHECKED_TREE: /^tree=(.*)$/m.exec(c.output)[1] }), says = p.inRepo(['-c', 'python3 _src/kci-harvest/night.py report'], { KEPT: kept || '', PUBLISHED: r && r.status === 0 ? 'success' : 'skipped' });
  const up = Object.keys(all).filter((f) => p.main('1502/' + f) === all[f]), ran = JSON.parse(p.main('1502/night.json')); p.gone();
  return { kept, tried, up, says, out: c.out, red: says.status === 1, done: Object.keys(ran).filter((k) => ran[k].ran === day()) };
};
test('all well: everything goes up and the run is green', () => {
  const n = night({}); assert.deepEqual([n.kept, n.tried, n.red, n.up.length, n.done], ['', 1, false, 7, ['kci', 'court', 'hjq', 'lead', 'law']], n.out + n.says.out);
});
test('a paper that does not stand the checks, or papers fewer by two in a hundred: they and 추천 stay as they were, the rest goes up, and the run is red', () => {
  for (const bad of [{ 'kciq/m.tsv': 'a strange paper' }, { 'kciq/index.json': '{"n":980}' }]) {
    const n = night(bad); assert.deepEqual([n.kept, n.red, n.up, n.done], ['kci lead', true, ['prec/2026.json', 'precq/late.json', 'lawidx.json'], ['court', 'hjq', 'law']], n.out); assert.match(n.says.summary, /되돌렸습니다: KCI 논문, 추천/);
  }
  assert.equal(night({ 'kciq/index.json': '{"n":995}' }).kept, '');
});
test('a judgment that does not: the papers go up without it; both: the laws alone', () => {
  for (const bad of [{ 'prec/2026.json': '{"strange":1}' }, { 'precq/late.json': '{"docs":[]} ' }]) { const n = night(bad); assert.deepEqual([n.kept, n.red, n.up, n.done], ['court words hjq lead', true, ['kciq/index.json', 'kciq/m.tsv', 'kci/state.json', 'lawidx.json'], ['kci', 'law']], n.out); }
  const n = night({ 'prec/2026.json': '{"strange":1}', 'kciq/m.tsv': 'strange' }); assert.deepEqual([n.kept, n.red, n.up, n.done], ['kci court words hjq lead', true, ['lawidx.json'], ['law']], n.out);
});
test('what no part put back can help, a key, a file cut short: nothing goes up, and the run is red', () => {
  for (const [bad, tried] of [[{ 'lawidx.json': '{"strange":1}' }, 4], [{ 'kci/state.json': '{"x":"api_key: made-up"}' }, 0], [{ 'precq/late.json': '{"docs":[' }, 0]]) {
    const n = night(bad); assert.deepEqual([n.kept, n.tried, n.red, n.up, n.done], [undefined, tried, true, [], []], n.out); assert.doesNotMatch(n.out, /made-up/);
  }
});
test('a night that brought nothing new: only its own record, tried by nobody; and one nothing answered in: nothing at all', () => {
  const p = checkout(); p.tonight({}, 'court'); let c = p.check(); assert.equal(c.status, 0, c.out); assert.match(c.output, /^changed=false$/m); let r = p.publish(); assert.equal(r.status, 0, r.out);
  assert.deepEqual([p.tried(), p.titles()[0], JSON.parse(p.main('1502/night.json')).court.ran], [0, '매일 갱신', day()]); p.gone();
  const q = checkout(); q.check(); r = q.publish(); assert.equal(r.status, 0, r.out); assert.deepEqual(q.titles(), ['first']); q.gone();
});
