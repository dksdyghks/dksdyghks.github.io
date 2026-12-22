// Every name one of the app's modules takes from another is one that other gives. A browser refuses the whole app over a single
// missing name, right after the PIN, and a test that loads a module by itself with stand-ins cannot see it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const names = (s) => s.split(',').map((x) => x.replace(/\/\*[\s\S]*?\*\//g, '').trim()).filter(Boolean);
for (const dir of ['site/shelf/', '../1502/', '../0608/', '../0224/']) test(dir + ' every imported name is exported', () => {
  const at = new URL(dir, import.meta.url), text = new Map(readdirSync(at).filter((f) => /\.m?js$/.test(f)).map((f) => [f, readFileSync(new URL(f, at), 'utf8')]));
  const gives = new Map(), missing = [];
  let taken = 0;
  for (const [f, s] of text) {
    const g = new Set([...s.matchAll(/^export\s+(?:async\s+)?(?:function\*?|class|const|let|var)\s+([\w$]+)/gm)].map((m) => m[1]));
    for (const m of s.matchAll(/^export\s+(?:const|let|var)\s+([^\n]*)/gm)) for (const n of m[1].matchAll(/(?:^|,)\s*([\w$]+)\s*=(?![=>])/g)) g.add(n[1]);
    for (const m of s.matchAll(/^export\s*\{([^}]*)\}/gm)) for (const n of names(m[1])) g.add(n.split(/\s+as\s+/).pop());
    if (/^export\s+default/m.test(s)) g.add('default');
    gives.set(f, { g, all: /^export\s*\*/m.test(s) });
  }
  for (const [f, s] of text) for (const m of s.matchAll(/^import\s*(?:[\w$]+\s*,\s*)?\{([^}]*)\}\s*from\s*'\.\/([\w.-]+)(?:\?[^']*)?'/gm)) {
    const from = gives.get(m[2]);
    if (!from) { missing.push(`${f}: no ${m[2]}`); continue; }
    for (const n of names(m[1])) { taken++; const name = n.split(/\s+as\s+/)[0]; if (!from.all && !from.g.has(name)) missing.push(`${f}: ${name} from ${m[2]}`); }
  }
  assert.deepEqual(missing, []);
  assert.ok(taken > 200, 'the imports were read');
});
