// The night's work (.github/workflows/kci-back.yml and the shell it runs), tried in small repositories of its own: a source
// without its key is passed over and said so, one that fails makes the run red, the title of what is published names only what
// changed, and the old app's own tests hold no data back.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..'), text = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const { NODE_TEST_CONTEXT: _mark, DATA_GO_KR_KEY: _key, ...env } = process.env;
const steps = text('.github/workflows/kci-back.yml').split(/^ {6}- (?=name:|uses:)/m).slice(1);
const step = (re) => { const s = steps.find((x) => re.test(x)); return (/^ {8}run: \|\n((?: {10}.*\n|\n)+)/m.exec(s + '\n')?.[1] || '').replace(/^ {10}/gm, ''); };
// a folder of its own with these files; its bash, what it says and what it leaves for GitHub
const place = (files = {}) => {
  const dir = fs.mkdtempSync(path.join(tmpdir(), 'night-run-')), at = (f) => path.join(dir, f);
  const put = (f, s, mode) => { fs.mkdirSync(path.dirname(at(f)), { recursive: true }); fs.writeFileSync(at(f), s, { mode }); };
  for (const [f, s] of Object.entries(files)) put(f, s);
  const bash = (args, more = {}) => { for (const f of ['output', 'summary']) put(f, ''); const r = spawnSync('bash', args, { cwd: dir, encoding: 'utf8', env: { ...env, GITHUB_OUTPUT: at('output'), GITHUB_STEP_SUMMARY: at('summary'), ...more } });
    return { status: r.status, out: r.stdout + r.stderr, output: fs.readFileSync(at('output'), 'utf8'), summary: fs.readFileSync(at('summary'), 'utf8') }; };
  return { dir, at, put, bash, gone: () => fs.rmSync(dir, { recursive: true, force: true }) };
};

test('헌재: without the key nothing is asked and the step passes; with it the step is the tool’s own answer', () => {
  const p = place({ '_src/site/shelf/_tools/hj_fetch.py': "import os, sys\nprint('asked', sys.argv[1:])\nsys.exit(int(os.environ['ANSWER']))\n" }), run = step(/hj_fetch/);
  assert.ok(run);
  const none = p.bash(['-e', '-c', run], { DATA_GO_KR_KEY: '', ANSWER: '1' });
  assert.deepEqual([none.status, none.output, /asked/.test(none.out)], [0, 'skipped=true\n', false]); assert.match(none.out, /^::notice::/m);
  for (const ANSWER of ['0', '1']) { const r = p.bash(['-e', '-c', run], { DATA_GO_KR_KEY: 'k', ANSWER }); assert.deepEqual([r.status, r.output], [Number(ANSWER), '']); assert.match(r.out, /asked \['--late', '1502\/hjq'\]/); }
  p.gone();
});
test('the summary: skipped is written down and green, a failure is named and red', () => {
  const p = place(), run = step(/Report failed optional steps/), good = { COURT: 'success', HJQ: 'success', PREC_PAPERS: 'success', LEAD: 'success', HJQ_SKIPPED: '' };
  const say = (o) => { const r = p.bash(['-e', '-c', run], { ...good, ...o }); return [r.status, r.summary]; };
  let [rc, said] = say({}); assert.equal(rc, 0); assert.match(said, /모두 성공/); assert.doesNotMatch(said, /건너뜀/);
  [rc, said] = say({ HJQ_SKIPPED: 'true' }); assert.equal(rc, 0); assert.match(said, /헌재 새 결정은 건너뜀.*DATA_GO_KR_KEY/); assert.doesNotMatch(said, /모두 성공/);
  [rc, said] = say({ HJQ: 'failure' }); assert.equal(rc, 1); assert.match(said, /헌재 새 결정 수집/); assert.doesNotMatch(said, /건너뜀/);
  [rc, said] = say({ HJQ_SKIPPED: 'true', LEAD: 'failure' }); assert.equal(rc, 1); assert.match(said, /추천 판례·법령 색인/); assert.match(said, /헌재 새 결정은 건너뜀/);
  p.gone();
});
test('publish-index.sh: the title names what the batch changed and nothing else', () => {
  const p = place(), repo = p.at('repo'), git = (...a) => { const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', ...a], { cwd: repo, encoding: 'utf8', env }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
  p.put('repo/1502/kciq/index.json', '{"n":1000}'); for (const f of ['kci/state.json', 'prec/2026.json', 'precq/late.json', 'hjq/late.json', 'lead/v.json', 'lawidx.json', 'rulesidx.json']) p.put('repo/1502/' + f, '{}');
  p.put('bin/gh', '#!/bin/sh\necho built\n', 0o755);
  fs.mkdirSync(p.at('hub')); spawnSync('git', ['init', '-q', '--bare', '-b', 'main', p.at('hub')], { env }); git('init', '-q', '-b', 'main'); git('remote', 'add', 'origin', p.at('hub')); git('add', '-A'); git('commit', '-q', '-m', 'first'); git('push', '-q', 'origin', 'main');
  let n = 1000;
  const publish = (files, ...args) => {
    for (const f of files) p.put('repo/1502/' + f, JSON.stringify({ n: ++n })); git('add', '-A');
    const r = p.bash(['-c', 'cd repo && bash "$0" "$@"', path.join(root, '_src/kci-harvest/publish-index.sh'), ...args], { CHECKED_TREE: git('write-tree'), GITHUB_REPOSITORY: 'o/r', PATH: p.at('bin') + ':' + env.PATH });
    assert.equal(r.status, 0, r.out); assert.equal(git('rev-parse', 'HEAD'), git('ls-remote', 'origin', 'refs/heads/main').split('\t')[0]);
    return git('log', '-1', '--format=%s');
  };
  assert.equal(publish(['kci/state.json'], '매일 갱신'), '매일 갱신 · KCI 수집 기록');
  assert.equal(publish(['kciq/index.json', 'kci/state.json', 'precq/late.json'], '매일 갱신'), '매일 갱신 · KCI 논문, 판례');
  assert.equal(publish(['hjq/late.json', 'lead/v.json'], '매일 갱신'), '매일 갱신 · 헌재 결정, 추천');
  assert.equal(publish(['lawidx.json', 'rulesidx.json', 'prec/2026.json'], '연구실 주간 색인'), '연구실 주간 색인 · 판례, 법령, 행정규칙·자치법규');
  assert.equal(publish(['kci/journals.json'], 'KCI 학술지 목록 수동 복구', '--metadata-only'), 'KCI 학술지 목록 수동 복구');
  p.gone();
});
test('check-index.sh: the index is read whole and the tools are tried; what only the old app’s screens need is not asked', () => {
  const s = text('_src/kci-harvest/check-index.sh'), run = s.split('\n').filter((l) => !l.startsWith('#')).join('\n');
  assert.doesNotMatch(run, /predeploy|sync-research|room-drift|check-release|test-\*\.mjs/);
  assert.match(run, /^git diff --exit-code/m); assert.match(run, /^python3 -B _src\/check-public-coverage\.py/m);
  const [, py] = /for t in _src\/test-\{([^}]*)\}\.py/.exec(run), [, js] = /_src\/test-\{([^}]*)\}\.mjs/.exec(run);
  for (const n of js.split(',')) assert.ok(fs.existsSync(path.join(root, `_src/test-${n}.mjs`)), n);
  for (const n of py.split(',').filter((x) => !x.includes('*'))) assert.ok(fs.existsSync(path.join(root, `_src/test-${n}.py`)), n);
});
test('check-index.sh: a file of the batch that is no JSON stops the night, and is named', () => {
  const p = place(), sh = text('_src/kci-harvest/check-index.sh'), git = (...a) => { const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', ...a], { cwd: p.dir, encoding: 'utf8', env }); assert.equal(r.status, 0, r.stderr); };
  p.put('_src/kci-harvest/check-index.sh', sh); p.put('_src/check-public-coverage.py', '');
  for (const [, names, kind] of sh.matchAll(/_src\/test-\{([^}]*)\}\.(py|mjs)/g)) for (const n of names.split(',')) p.put(`_src/test-${n.replace('*', 'x')}.${kind}`, '');
  p.put('1502/lawidx.json', '{}'); p.put('1502/precq/late.json', '[]'); p.put('1502/precq/old.json', '[]'); p.put('.gitignore', 'output\nsummary\n');
  git('init', '-q'); git('add', '-A'); git('commit', '-q', '-m', 'first');
  const check = () => p.bash(['_src/kci-harvest/check-index.sh', '1502/precq', '1502/lawidx.json']);
  p.put('1502/precq/late.json', '["가"]'); fs.rmSync(p.at('1502/precq/old.json'));
  let r = check(); assert.equal(r.status, 0, r.out); assert.match(r.output, /^changed=true$/m);
  for (const f of ['1502/precq/late.json', '1502/lawidx.json']) {
    p.put(f, '["가'); r = check(); assert.notEqual(r.status, 0); assert.ok(r.out.includes(f + ': ')); assert.doesNotMatch(r.output, /changed=true/);
    p.put(f, '["나"]');
  }
  p.gone();
});
