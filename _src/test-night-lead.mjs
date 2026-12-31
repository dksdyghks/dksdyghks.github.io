import test from 'node:test';
import assert from 'node:assert/strict';
import { text, place, gitIn } from './lib-night.mjs';

// 추천 판례·법령's index (1502/lead) in the night's work: made after all it is made of, never in the way of the rest, and never
// half made (kci-harvest/lead-index.sh, check-index.sh and the workflows that run them; kci-back.yml: test-night-run.mjs).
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

// lead-index.sh as the night runs it (source.sh), over a small repository of its own, its three programs played
const lead = Number(/source\.sh lead (\d+) bash \S+lead-index\.sh/.exec(text('.github/workflows/kci-back.yml'))[1]);
const night = (make, tried = '', minutes = lead) => {
  const p = place({ '1502/lead/v.json': 'before', '1502/lead/w/0.tsv': 'before', '1502/precq/called.json': 'before', '.gitignore': 'output\nsummary\ndone\n',
    '_src/site/shelf/_tools/prec_papers.py': "open('1502/precq/called.json', 'w').write('new')\n", '_src/site/shelf/_tools/make-lead.mjs': `import fs from 'node:fs';\n${make}`, '_src/test-lead-index.mjs': tried,
    '_src/kci-harvest/lead-index.sh': text('_src/kci-harvest/lead-index.sh'), '_src/kci-harvest/source.sh': text('_src/kci-harvest/source.sh') }), git = gitIn(p.dir);
  git('init', '-q'); git('add', '-A'); git('commit', '-q', '-m', 'first');
  const r = p.bash(['_src/kci-harvest/source.sh', 'lead', String(minutes), 'bash', '_src/kci-harvest/lead-index.sh']);
  return { ...p, status: r.status, out: r.out, changed: git('status', '--porcelain', '-uall').split('\n').map((l) => l.trim()) };
};
const NEW = "fs.rmSync('1502/lead', { recursive: true }); fs.mkdirSync('1502/lead'); fs.writeFileSync('1502/lead/v.json', 'new');";
test('lead-index.sh: a whole one that stands the trial takes the place of the one before', () => {
  const p = night(NEW); assert.equal(p.status, 0, p.out); assert.deepEqual(p.changed, ['M 1502/lead/v.json', 'D 1502/lead/w/0.tsv', 'M 1502/precq/called.json']); assert.equal(p.read('1502/lead/v.json'), 'new'); p.gone();
});
test('lead-index.sh: one that breaks off, gives up, fails the trial or outlasts its time leaves the one before as it was, says so, and writes nothing afterwards', async () => {
  const half = "fs.rmSync('1502/lead/w', { recursive: true }); fs.mkdirSync('1502/lead.new'); fs.writeFileSync('1502/lead/v.json', 'half'); ", later = `${half}setTimeout(() => fs.writeFileSync('1502/lead/v.json', 'late'), 3000)`;
  for (const [make, tried, minutes] of [[half + "throw new Error('off')"], ['process.exit(1)'], [half + "process.kill(process.pid, 'SIGKILL')"], [NEW, "throw new Error('no list')"], [later, '', 0.02]]) {
    const t = Date.now(), p = night(make, tried, minutes); assert.equal(p.status, 1, make); assert.deepEqual(p.changed, ['']); assert.match(p.out, /^::warning::lead: /m);
    if (minutes) { await new Promise((r) => setTimeout(r, Math.max(0, 4500 - (Date.now() - t)))); assert.equal(p.read('1502/lead/v.json'), 'before'); } p.gone();
  }
});
