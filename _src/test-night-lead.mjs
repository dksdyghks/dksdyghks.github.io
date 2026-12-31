import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

// 추천 판례·법령's index (1502/lead) in the night's work: made after all it is made of, never in the way of the rest, and never
// half made (kci-harvest/lead-index.sh, check-index.sh and the workflows that run them; kci-back.yml: test-night-run.mjs).
const root = path.resolve(import.meta.dirname, '..'), text = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const steps = (yml) => yml.split(/^ {6}- (?=name:|uses:)/m).slice(1);

for (const f of ['shelf-indexes.yml']) test(`${f}: lead after the word index, before the check, and nothing waits on it`, () => {
  const yml = text('.github/workflows/' + f), all = steps(yml), at = (re) => all.findIndex((s) => re.test(s)), made = at(/lead-index\.sh/), lead = all[made];
  const order = [at(/kci_index\.py/), at(/setup-node/), made, at(/check-index\.sh/), at(/publish-index\.sh/)];
  assert.deepEqual([...order].sort((a, b) => a - b), order); assert.ok(order[0] >= 0);
  for (const s of all.filter((x) => /court-index|hj_fetch|law_index|prec_search/.test(x))) assert.ok(all.indexOf(s) < made);
  assert.match(lead, /^ +continue-on-error: true$/m); assert.match(lead, /^ +timeout-minutes: 10$/m); assert.doesNotMatch(lead, /^ +if:/m);
  assert.match(all[order[3]], /check-index\.sh(?: 1502\/\S+)* 1502\/lead$/m);
  // (no step is long enough to have the whole job stopped)
  const mins = [...yml.matchAll(/timeout-minutes: (\d+)/g)].map((m) => Number(m[1])); assert.ok(mins[0] >= mins.slice(1).reduce((a, b) => a + b) + 15, mins.join());
});
test('check-index.sh: blanks at the end of a line of lead are its own; an index of an earlier night is not tried on this one’s papers', () => {
  const s = text('_src/kci-harvest/check-index.sh');
  assert.match(s, /git diff --cached --check .*':!1502\/lead'/); assert.match(s, /git diff --cached --name-only "\$base" -- 1502\/lead\) \]\] \|\| export LEAD_KEPT=1/); assert.ok(s.indexOf('LEAD_KEPT') < s.indexOf('lead-index}.mjs'));
});

// lead-index.sh over a small repository of its own, its two programs played
// (a node that runs under node --test hands its own mark on, and a trial inside it would then be passed over)
const { NODE_TEST_CONTEXT: _mark, ...env } = process.env;
const night = (make, tried = '') => {
  const dir = fs.mkdtempSync(path.join(tmpdir(), 'lead-night-')), put = (f, s) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), s); };
  put('1502/lead/v.json', 'before'); put('1502/lead/w/0.tsv', 'before');
  put('_src/site/shelf/_tools/make-lead.mjs', `import fs from 'node:fs';\n${make}`); put('_src/test-lead-index.mjs', tried);
  const r = spawnSync('bash', [path.join(root, '_src/kci-harvest/lead-index.sh')], { cwd: dir, env, encoding: 'utf8' });
  const read = (d) => Object.fromEntries(fs.readdirSync(path.join(dir, d), { recursive: true }).filter((f) => /\./.test(f)).map((f) => [f, fs.readFileSync(path.join(dir, d, f), 'utf8')]));
  const got = { status: r.status, out: r.stdout, lead: read('1502/lead'), beside: fs.readdirSync(path.join(dir, '1502')) }; fs.rmSync(dir, { recursive: true }); return got;
};
const BEFORE = { 'v.json': 'before', 'w/0.tsv': 'before' }, NEW = "fs.rmSync('1502/lead', { recursive: true }); fs.mkdirSync('1502/lead'); fs.writeFileSync('1502/lead/v.json', 'new');";
test('lead-index.sh: a whole one that stands the trial takes the place of the one before', () => {
  const got = night(NEW); assert.equal(got.status, 0); assert.deepEqual(got.lead, { 'v.json': 'new' }); assert.deepEqual(got.beside, ['lead']);
});
test('lead-index.sh: one that breaks off, gives up or fails the trial leaves the one before as it was, and says so', () => {
  const half = "fs.rmSync('1502/lead/w', { recursive: true }); fs.mkdirSync('1502/lead.new'); fs.writeFileSync('1502/lead/v.json', 'half'); ";
  for (const [make, tried] of [[half + "throw new Error('off')"], ['process.exit(1)'], [half + "process.kill(process.pid, 'SIGKILL')"], [NEW, "throw new Error('no list')"]]) {
    const got = night(make, tried); assert.notEqual(got.status, 0, make); assert.deepEqual(got.lead, BEFORE); assert.deepEqual(got.beside, ['lead']); assert.match(got.out, /^::warning::/m);
  }
});
