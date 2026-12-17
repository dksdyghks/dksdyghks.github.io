// Load a shipped browser module in Node with its imports replaced by test doubles.
// The module's own code runs unchanged; only `import … from './x.js'` lines are rewritten to read from the given stubs.
import { readFileSync } from 'node:fs';
let seq = 0;
export async function loadModule(file, stubs = {}) {
  let src = readFileSync(file, 'utf8');
  const key = '__stubs' + (++seq);
  globalThis[key] = stubs;
  src = src.replace(/^import\s+(?:\*\s+as\s+(\w+)|\{([^}]+)\})\s+from\s+'\.\/([\w.-]+)\.js(?:\?v=\w+)?';?/gm, (all, star, names, mod) => {
    if (!(mod in stubs)) throw new Error(file + ': no test double for ./' + mod + '.js');
    return star ? `const ${star} = globalThis.${key}[${JSON.stringify(mod)}];`
      : `const {${names.replace(/\s+as\s+/g, ': ')}} = globalThis.${key}[${JSON.stringify(mod)}];`;
  });
  if (/^import\s/m.test(src)) throw new Error(file + ': an import this harness does not rewrite');
  return import('data:text/javascript;base64,' + Buffer.from(src + '\n//# ' + key).toString('base64'));
}
