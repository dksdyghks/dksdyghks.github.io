// Shared by the reader tests that evaluate the shipped Reader class outside a browser.
// The class reads module-level tuning constants (AHEAD_ALL, SNAP_W, …). Tests take their real values
// from the same file instead of repeating them, so a new constant cannot silently break a harness.
// `omit` names the constants a test supplies itself (as a Function parameter or its own declaration).
export function readerConstants(src, omit = []) {
  const head = src.slice(0, src.indexOf('export class Reader {'));
  const out = [];
  for (const m of head.matchAll(/^const ([A-Z][A-Z0-9_]*) = (-?[\d.]+(?:e\d+)?|'[^'\n]*');/gm)) {
    if (!omit.includes(m[1])) out.push(`const ${m[1]} = ${m[2]};`);
  }
  if (!out.length) throw new Error('reader.js: no module constants found before the Reader class');
  return out.join('\n') + '\n';
}
// The text of the Reader class, as shipped.
export function readerClass(src) {
  const i = src.indexOf('export class Reader {');
  if (i < 0) throw new Error('reader.js: Reader class not found');
  return src.slice(i + 7, src.indexOf('\n}', i) + 2);
}
