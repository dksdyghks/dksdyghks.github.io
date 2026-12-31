// The night's work (.github/workflows/kci-back.yml and the shell it runs), tried in small repositories of its own: each source stands by
// itself, what is made weekly is made when its day has come, the run is red only for what somebody should look at, and the title of what
// is published names only what changed. (What goes up when a part is wrong, or somebody pushes meanwhile: test-night-publish.mjs)
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { root, text, env, day, place, gitIn, checkout } from './lib-night.mjs';

const yml = text('.github/workflows/kci-back.yml'), steps = yml.split(/^ {6}- (?=name:|uses:)/m).slice(1), here = '_src/kci-harvest/';
test('the workflow: every source by itself and in its time, nothing waits on it; the check is given all they write; time for them all', () => {
  const at = (re) => steps.findIndex((s) => re.test(s)), order = [/papers-index/, /court-index/, /weekly-index/, /hj_fetch/, /lead-index/, /check-index/, /publish-index/, /night\.py report/, /watch\.py/].map(at);
  assert.ok(order[0] > at(/setup-node/) && order.every((n, i) => !i || n > order[i - 1]), order.join());
  for (const s of steps.slice(order[0], order[5])) { assert.match(s, /^ +continue-on-error: true$/m); assert.match(s, /run: bash _src\/kci-harvest\/(?:source\.sh [a-z]+ \d+ |weekly-index\.sh$)/m); }
  // (a `timeout` within one of them would outlive the source's own, and write on after its data are put back: source.sh)
  assert.deepEqual(['papers', 'court', 'weekly', 'lead'].flatMap((n) => text(here + n + '-index.sh').split('\n')).filter((l) => /^[^#]*\btimeout /.test(l)).map((l) => /timeout (\S+ \S+ \S+)/.exec(l)[1]), ['45m python3 "$tools/kci_journals.py"']);
  assert.match(steps[order[7]], /if: always\(\)/); assert.match(yml, /needs: back\n +if: always\(\)/);
  assert.equal(/check-index\.sh (.*)/.exec(yml)[1], 'kci kciq prec precq lawidx.json rulesidx.json lawhist hjq lead'.split(' ').map((x) => '1502/' + x).join(' '));
  const sum = (s, re) => [...s.matchAll(re)].reduce((n, m) => n + Number(m[1]), 0), weekly = /for one in (.*);/.exec(text(here + 'weekly-index.sh'))[1];
  const whole = Number(/timeout-minutes: (\d+)/.exec(yml)[1]), parts = sum(yml, /source\.sh [a-z]+ (\d+)/g) + sum(weekly, /(\d+)/g) + sum(yml.slice(yml.indexOf('steps:'), yml.indexOf('  watch:')), /timeout-minutes: (\d+)/g);
  assert.ok(whole >= parts + 15 && whole <= 360, `${whole} ${parts}`);
  for (const [, f] of (yml + text(here + 'papers-index.sh') + text(here + 'weekly-index.sh')).matchAll(/(?:_src\/kci-harvest|\$here|\$tools)\/([\w-]+\.(?:sh|py))/g)) assert.ok([here, '_src/site/shelf/_tools/'].some((d) => fs.existsSync(path.join(root, d, f))), f);
});

test('source.sh: one that fails or outlasts its time leaves the data as the one before it left them, and its name is not written down', () => {
  const p = checkout(), source = (...a) => p.inRepo([here + 'source.sh', ...a]), data = () => p.git('status', '--porcelain', '-uall').split('\n').map((l) => l.trim());
  assert.equal(source('kci', '1', 'bash', '-c', 'echo tonight >1502/kciq/m.tsv; echo new >1502/kciq/n.tsv').status, 0);
  const after = data(), half = 'echo half >1502/kciq/m.tsv; rm 1502/kciq/n.tsv 1502/prec/2026.json; mkdir 1502/prec.new; echo x >1502/prec.new/y; ';
  for (const [minutes, how] of [['1', half + 'exit 3'], ['0.02', half + 'sleep 20']]) {
    const t = Date.now(), r = source('court', minutes, 'bash', '-c', how); assert.equal(r.status, 1); assert.match(r.out, /^::warning::court: /m); assert.ok(Date.now() - t < 9000);
    assert.deepEqual([data().map((l) => l.replace(/^A +|^M +/, '')), p.read('repo/1502/kciq/m.tsv'), p.read('repo/1502/prec/2026.json'), fs.existsSync(p.at('repo/1502/prec.new'))], [after.map((l) => l.replace(/^A +|^M +|^\?\? /, '')), 'tonight\n', '{}', false]);
  }
  assert.equal(p.read('done'), 'kci\n'); p.gone();
});

// the four made again whole, their programs played: law_index.py, rule_index.py and law_hist.py write what they are given here
const mirrors = (p) => { for (const name of ['legalize-kr', 'admrule-kr', 'ordinance-kr', 'precedent-kr']) { p.put(`mirrors/${name}/kr/a/법률.md`, 'x'); const git = gitIn(p.at('mirrors/' + name)); git('init', '-q'); git('add', '-A'); git('commit', '-q', '-m', 'x'); } return { MIRROR: 'file://' + p.at('mirrors') }; };
const write = (at) => `import json, sys\njson.dump(json.load(open('../give.json'))[sys.argv[0].split('/')[-1]], open(${at}, 'w'))\n`;
test('weekly-index.sh: only what is due; a mirror not there, or an index a tenth smaller, leaves the old one, keeps nothing else back, and is due again the next night', () => {
  const p = checkout(), at = mirrors(p), tools = 'repo/_src/site/shelf/_tools/', give = (o) => p.put('give.json', JSON.stringify({ 'law_index.py': { a: 1, b: 2, c: 3 }, 'rule_index.py': { adm: 99, ord: 99, orgs: {} }, 'law_hist.py': { laws: { a: ['f', 1, '', '2026-10-01', 3] } }, ...o }));
  p.put(tools + 'law_index.py', `assert open(__import__('sys').argv[1]).read() == 'a/법률.md\\n'\n` + write('sys.argv[2]')); p.put(tools + 'rule_index.py', write('sys.argv[3]')); p.put(tools + 'law_hist.py', write("sys.argv[3] + '/index.json'"));
  const ran = (o) => p.put('repo/1502/night.json', JSON.stringify(Object.fromEntries(Object.entries(o).map(([k, n]) => [k, { ran: day(n) }])))), law = () => p.read('repo/1502/lawidx.json');
  const week = (more = {}) => { fs.rmSync(p.at('done'), { force: true }); const r = p.inRepo([here + 'weekly-index.sh'], { ...at, ...more }); return [r.status, fs.existsSync(p.at('done')) ? p.read('done').trim().split('\n') : [], r.out]; };
  give({}); ran({ law: 6, rules: 6, lawhist: 6, words: 26 }); let [status, done, out] = week(); assert.deepEqual([status, done], [0, []], out);
  ran({ law: 7, rules: 6, lawhist: 9, words: 26 }); [status, done, out] = week(); assert.deepEqual([status, done], [0, ['law', 'lawhist']], out); assert.equal(law(), '{"a": 1, "b": 2, "c": 3}');
  give({ 'law_index.py': { a: 1 }, 'rule_index.py': { adm: 100, ord: 80, orgs: {} } }); ran({ law: 7, rules: 7, lawhist: 7, words: 26 }); [status, done, out] = week(); assert.deepEqual([status, done], [1, ['lawhist']], out);
  assert.match(out, /much smaller than before/); assert.equal(law(), '{"a": 1, "b": 2, "c": 3}'); assert.equal(p.read('repo/1502/rulesidx.json'), '{"adm":100,"ord":100,"orgs":{}}');
  [status, done, out] = week({ MIRROR: 'file://' + p.at('nowhere') }); assert.deepEqual([status, done], [1, []], out); assert.equal(law(), '{"a": 1, "b": 2, "c": 3}');
  p.put('give.json', '{}'); ran({ law: 7, rules: 1, lawhist: 1, words: 1 }); assert.equal(week()[0], 1); give({}); assert.deepEqual(week().slice(0, 2), [0, ['law']]);
  p.put('repo/1502/night.json', '{"law":'); assert.deepEqual(week()[1], ['law', 'rules', 'lawhist'], 'a record cut short: all are due');   // (the judgments' own tools are not here)
  p.gone();
});
test('weekly-index.sh words: the index of the judgments made anew stands by itself, with what the nightly part goes on from', () => {
  const p = place(), src = 'mirrors/precedent-kr/민사/', put = (level, court, d, no) => p.put(`${src}${level}/${court}_${d}_${no}.md`, `---\n사건명: 가상 사건\n사건번호: '${no}'\n---\n## 판시사항\n가상의 다툼\n\n## 참조조문\n가상법 제5조\n\n## 판례내용\n\n`);
  for (let i = 1; i <= 1000; i++) put(i % 2 ? '대법원' : '하급심', i % 2 ? '대법원' : '가상지방법원', `2025-0${1 + i % 9}-1${i % 9}`, `2025다${i}`);
  const git = gitIn(p.at('mirrors/precedent-kr')); git('init', '-q'); git('config', 'uploadpack.allowFilter', 'true'); git('add', '-A'); git('commit', '-q', '-m', 'x');
  fs.symlinkSync(path.join(root, '_src'), p.at('_src')); p.put('.gitignore', '_src\nmirrors\n');
  p.put('1502/precq/v.json', '{"v":"old","n":1001}'); p.put('1502/precq/late.json', '{"base":"old","src":"x","docs":[]}'); p.put('1502/precq/old.tsv', 'x'); p.put('1502/hjq/rows.tsv', '2025헌마1\t20250101');
  p.put('1502/kciq/index.json', '{"slots":1,"block":32}'); p.put('1502/kciq/m/0.tsv', [...Array(12).fill(''), '대법원 2025다1 판결의 뜻', ''].join('\t') + '\n'); fs.writeFileSync(p.at('1502/kciq/order.bin'), Buffer.from([0, 1]));
  const mine = gitIn(p.dir); mine('init', '-q'); mine('add', '-A'); const run = () => p.bash([here + 'weekly-index.sh', 'words'], { MIRROR: 'file://' + p.at('mirrors') });
  const r = run(); assert.equal(r.status, 0, r.out); const v = JSON.parse(p.read('1502/precq/v.json')), late = JSON.parse(p.read('1502/precq/late.json'));
  assert.deepEqual([v.n, late.base, late.src, late.docs, fs.existsSync(p.at('1502/precq/old.tsv'))], [1000, v.v, git('rev-parse', 'HEAD'), [], false]);
  assert.match(p.read('1502/precq/called.json'), /의 뜻/); assert.equal(JSON.parse(p.read('1502/precq/weight.json')).base, v.v); assert.ok(fs.existsSync(p.at('1502/precq/changed.json')));
  const next = p.bash([here + 'court-index.sh'], { PREC_MIRROR: 'file://' + p.at('mirrors/precedent-kr') }); assert.match(next.out, /nothing new/);
  p.gone();
});

test('night.py: a source that missed one night or two is a line, the third is red; so is what the checks put back and what did not go up', () => {
  const p = checkout(), ran = (o) => p.put('repo/1502/night.json', JSON.stringify(Object.fromEntries(['kci', 'court', 'hjq', 'lead', 'law', 'rules', 'lawhist', 'words'].map((k) => [k, { ran: day(o[k] ?? 0) }]))));
  const say = (o, more = {}) => { ran(o); const r = p.inRepo(['-c', `python3 ${here}night.py report`], { PUBLISHED: 'success', KEPT: '', ...more }); return [r.status, r.summary]; };
  let [red, said] = say({ law: 6, words: 26 }); assert.equal(red, 0); assert.doesNotMatch(said, /못/); assert.match(said, new RegExp(`- 법령: ${day(6)}`));
  [red, said] = say({ hjq: 2, law: 8 }); assert.equal(red, 0); assert.match(said, /헌재 결정: \S+, 오늘 못 함 \(2일째\)/); assert.match(said, /법령: \S+, 오늘 못 함 \(2일째\)/);
  for (const o of [{ hjq: 3 }, { law: 9 }, { words: 29 }]) { [red, said] = say(o); assert.equal(red, 1); assert.match(said, /\*\*.*부터 새로 만들지 못했습니다\*\*/); }
  [red, said] = say({}, { PUBLISHED: 'failure' }); assert.equal(red, 1); assert.match(said, /올리지 못했거나/); assert.equal(say({}, { PUBLISHED: '' })[0], 1);
  [red, said] = say({}, { KEPT: 'kci lead' }); assert.equal(red, 1); assert.match(said, /되돌렸습니다: KCI 논문, 추천 판례·법령/);
  // (a KCI that did not answer: the step ends well, the days stay unread)
  const wrote = (through) => { ran({ kci: 1 }); p.put('repo/1502/kci/state.json', JSON.stringify({ through })); p.put('done', 'kci\n'); const r = p.inRepo(['-c', `python3 ${here}night.py write`]); assert.equal(r.status, 0, r.out); return JSON.parse(p.read('repo/1502/night.json')).kci; };
  assert.deepEqual(wrote(day(1)), { ran: day(), to: day(1) }); for (const n of [2, 3]) assert.deepEqual(wrote(day(n)), { ran: day(1), to: day(n) });
  p.put('repo/1502/kci/state.json', '{}'); assert.deepEqual(JSON.parse((p.inRepo(['-c', `python3 ${here}night.py write`]), p.read('repo/1502/night.json'))).kci, { ran: day(1), to: day(3) }, 'data that do not say: the day known before');
  // (a record or data of another shape: due tonight, red until it is made, and whole again once it is)
  for (const odd of ['[]', 'null', '{"law":"x"}', '{"law":{"ran":7}}', '{"law":{"ran":"2026-13-45"}}', '{"law":{"ran":"2999-01-01"}}']) {
    p.put('repo/1502/night.json', odd); p.put('repo/1502/lawhist/index.json', '{"laws":[7]}'); p.put('done', 'law\n');
    const run = (what, more) => p.inRepo(['-c', `python3 ${here}night.py ${what}`], more), due = () => run('due law').status === 0;
    assert.equal(due(), true, odd); assert.equal(run('report', { PUBLISHED: 'success' }).status, 1); assert.equal(run('write').status, 0); assert.equal(due(), false, odd); assert.equal(JSON.parse(p.read('repo/1502/night.json')).law.ran, day());
  }
  p.gone();
});

test('publish-index.sh: the title names what the batch changed and nothing else', () => {
  const p = checkout(); let n = 1000;
  const publish = (files, ...args) => {
    p.tonight(Object.fromEntries(files.map((f) => [f, JSON.stringify({ n: ++n })]))); p.git('add', '-A');
    const r = p.inRepo([here + 'publish-index.sh', ...args], { CHECKED_TREE: p.git('write-tree') }); assert.equal(r.status, 0, r.out); return p.titles()[0];
  };
  assert.equal(publish(['kci/state.json'], '매일 갱신'), '매일 갱신 · KCI 수집 기록');
  assert.equal(publish(['kciq/index.json', 'kci/state.json', 'precq/late.json'], '매일 갱신'), '매일 갱신 · KCI 논문, 판례');
  assert.equal(publish(['hjq/late.json', 'lead/v.json'], '매일 갱신'), '매일 갱신 · 헌재 결정, 추천');
  assert.equal(publish(['lawidx.json', 'rulesidx.json', 'lawhist/index.json', 'prec/2026.json'], '매일 갱신'), '매일 갱신 · 판례, 법령, 행정규칙·자치법규, 조문 연혁');
  assert.equal(publish(['kci/journals.json'], 'KCI 학술지 목록 수동 복구', '--metadata-only'), 'KCI 학술지 목록 수동 복구');
  p.gone();
});
test('check-index.sh: the index is read whole and the tools are tried; what only the old app’s screens need is not asked', () => {
  const s = text(here + 'check-index.sh'), run = s.split('\n').filter((l) => !/^ *#/.test(l)).join('\n');
  assert.doesNotMatch(run, /predeploy|sync-research|room-drift|check-release|test-\*\.mjs/);
  assert.match(run, /^git diff --exit-code/m); assert.match(run, /^ *python3 -B _src\/check-public-coverage\.py/m);
  const [, py] = /for t in _src\/test-\{([^}]*)\}\.py/.exec(run), [, js] = /_src\/test-\{([^}]*)\}\.mjs/.exec(run);
  for (const n of js.split(',')) assert.ok(fs.existsSync(path.join(root, `_src/test-${n}.mjs`)), n);
  for (const n of py.split(',').filter((x) => !x.includes('*'))) assert.ok(fs.existsSync(path.join(root, `_src/test-${n}.py`)), n);
});
test('check-index.sh: a file of the batch that is no JSON stops the night, and is named', () => {
  const p = checkout();
  for (const f of ['precq/late.json', 'lawidx.json']) { p.git('restore', '--staged', '--worktree', '1502'); p.tonight({ [f]: '["가' }); const r = p.check(); assert.notEqual(r.status, 0); assert.ok(r.out.includes(`1502/${f}: `)); assert.equal(r.output, ''); assert.equal(p.tried(), 0); }
  p.gone();
});
