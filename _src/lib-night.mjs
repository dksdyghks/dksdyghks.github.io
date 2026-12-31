// Small repositories to try the night's work in (test-night-*.mjs): a folder of its own with these files, its bash, what that says and
// what it leaves for GitHub; and beside it a main to publish to.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

export const root = path.resolve(import.meta.dirname, '..'), text = (f) => fs.readFileSync(path.join(root, f), 'utf8');
// (a node that runs under node --test hands its own mark on, and a trial inside it would then be passed over)
const { NODE_TEST_CONTEXT: _mark, DATA_GO_KR_KEY: _key, PUBLISHED: _p, KEPT: _k, ...rest } = process.env;
export const env = { ...rest, PYTHONDONTWRITEBYTECODE: '1' };
export const day = (back = 0) => new Date(Date.now() + 9 * 3600e3 - back * 86400e3).toISOString().slice(0, 10);   // (in Korea)

export const place = (files = {}) => {
  const dir = fs.mkdtempSync(path.join(tmpdir(), 'night-run-')), at = (f) => path.join(dir, f), read = (f) => fs.readFileSync(at(f), 'utf8');
  const put = (f, s, mode) => { fs.mkdirSync(path.dirname(at(f)), { recursive: true }); fs.writeFileSync(at(f), s, { mode }); };
  for (const [f, s] of Object.entries(files)) put(f, s);
  const bash = (args, more = {}, cwd = dir) => { for (const f of ['output', 'summary']) put(f, ''); const r = spawnSync('bash', args, { cwd, encoding: 'utf8', env: { ...env, GITHUB_OUTPUT: at('output'), GITHUB_STEP_SUMMARY: at('summary'), RUNNER_TEMP: dir, ...more } });
    return { status: r.status, out: r.stdout + r.stderr, output: read('output'), summary: read('summary') }; };
  return { dir, at, put, read, bash, gone: () => fs.rmSync(dir, { recursive: true, force: true }) };
};
export const gitIn = (cwd) => (...a) => { const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'core.quotePath=false', ...a], { cwd, encoding: 'utf8', env }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };

// The night's checkout (repo/) of a main (hub/) with a little of everything. The trial is played: one word in the data, or in a tool,
// makes it fail, and each run of it is written down.
export const checkout = () => {
  const p = place(), sh = '_src/kci-harvest/';
  for (const f of ['check-index.sh', 'publish-index.sh', 'source.sh', 'weekly-index.sh', 'night.py']) p.put('hubwork/' + sh + f, text(sh + f));
  for (const [, names, kind] of text(sh + 'check-index.sh').matchAll(/_src\/test-\{([^}]*)\}\.(py|mjs)/g)) for (const n of names.split(',')) p.put(`hubwork/_src/test-${n.replace('*', 'x')}.${kind}`, '');
  p.put('hubwork/_src/check-public-coverage.py', `import os, sys\nfrom pathlib import Path\nopen(os.environ['RUNNER_TEMP'] + '/tried', 'a').write('.')\nsys.exit(any('strange' in f.read_text() for d in ('1502', '_src/site/shelf') for f in Path(d).rglob('*') if f.is_file()))\n`);
  p.put('hubwork/_src/site/shelf/_tools/tool.py', ''); p.put('hubwork/index.html', '<h1>home</h1>'); p.put('hubwork/.gitignore', '__pycache__/\n');
  const data = { 'kciq/index.json': '{"n":1000}', 'kciq/m.tsv': 'a', 'kci/state.json': `{"through":"${day(2)}"}`, 'prec/2026.json': '{}', 'precq/late.json': '{"docs":[]}', 'precq/v.json': '{"n":100}', 'hjq/v.json': '{"upto":"20261126"}', 'hjq/late.json': '{"rows":[]}',
    'lead/v.json': '{}', 'lawidx.json': '{"a":1,"b":2}', 'rulesidx.json': '{"adm":100,"ord":100,"orgs":{}}', 'lawhist/index.json': '{"laws":{}}',
    'night.json': JSON.stringify(Object.fromEntries(['kci', 'court', 'hjq', 'lead', 'law', 'rules', 'lawhist', 'words'].map((k) => [k, { ran: day(1) }]))) };
  for (const [f, s] of Object.entries(data)) p.put('hubwork/1502/' + f, s);
  p.put('bin/gh', '#!/bin/sh\necho built\n', 0o755);
  const theirs = gitIn(p.at('hubwork')), run = (...a) => assert.equal(spawnSync('git', a, { cwd: p.dir, env }).status, 0, a.join(' '));
  run('init', '-q', '--bare', '-b', 'main', 'hub'); theirs('init', '-q', '-b', 'main'); theirs('remote', 'add', 'origin', p.at('hub')); theirs('add', '-A'); theirs('commit', '-q', '-m', 'first'); theirs('push', '-q', 'origin', 'main');
  run('clone', '-q', '--depth', '1', 'file://' + p.at('hub'), 'repo');
  const git = gitIn(p.at('repo')), inRepo = (args, more = {}) => p.bash(args, { PATH: p.at('bin') + ':' + env.PATH, GITHUB_REPOSITORY: 'o/r', ...more }, p.at('repo'));
  return { ...p, git, inRepo,
    // what somebody else brings to main meanwhile
    someone: (files, m = 'someone') => { theirs('pull', '-q', '--rebase', 'origin', 'main'); for (const [f, s] of Object.entries(files)) p.put('hubwork/' + f, s); theirs('add', '-A'); theirs('commit', '-q', '-m', m); theirs('push', '-q', 'origin', 'main'); },
    main: (f) => gitIn(p.at('hub'))('show', 'main:' + f), titles: () => gitIn(p.at('hub'))('log', '--format=%s', 'main').split('\n'),
    tonight: (files, done = '') => { for (const [f, s] of Object.entries(files)) p.put('repo/1502/' + f, s); if (done) p.put('done', done.split(' ').join('\n') + '\n'); },
    check: () => inRepo([sh + 'check-index.sh', .../check-index\.sh (.*)/.exec(text('.github/workflows/kci-back.yml'))[1].split(' ')]),
    publish: (more = {}) => inRepo([sh + 'publish-index.sh', '매일 갱신'], { CHECKED_TREE: git('write-tree'), ...more }),
    tried: () => { const f = p.at('tried'), n = fs.existsSync(f) ? p.read('tried').length : 0; fs.rmSync(f, { force: true }); return n; } };
};
