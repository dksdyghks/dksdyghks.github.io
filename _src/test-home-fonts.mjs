import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { brotliDecompressSync } from 'node:zlib';

// Every Korean letter the homepage shows is in its own font files (fonts/home): a word with a new letter would otherwise be
// drawn, without a sign, in whatever face the reader's device has
const root = new URL('../', import.meta.url), read = (p) => readFileSync(new URL(p, root));
function letters(b) {   // the characters a woff2 file holds (its cmap, format 4 or 12)
  const n = b.readUInt16BE(12); let p = 48, at = 0, cmap = null;
  const len = () => { let v = 0; for (;;) { const c = b[p++]; v = v * 128 + (c & 127); if (!(c & 128)) return v; } };
  for (let i = 0; i < n; i++) {
    const f = b[p++], tag = (f & 63) === 63 ? b.toString('latin1', p, (p += 4)) : f & 63, size = len(), moved = tag === 10 || tag === 11 || tag === 'glyf' || tag === 'loca' ? f >> 6 !== 3 : f >> 6 !== 0;
    const real = moved ? len() : size;
    if (tag === 0 || tag === 'cmap') cmap = [at, real];
    at += real;
  }
  const t = brotliDecompressSync(b.subarray(p, p + b.readUInt32BE(20))).subarray(cmap[0], cmap[0] + cmap[1]), out = new Set();
  for (let i = 0; i < t.readUInt16BE(2); i++) {
    const o = t.readUInt32BE(4 + i * 8 + 4), kind = t.readUInt16BE(o);
    if (kind === 12) for (let g = 0; g < t.readUInt32BE(o + 12); g++) for (let c = t.readUInt32BE(o + 16 + g * 12); c <= t.readUInt32BE(o + 20 + g * 12); c++) out.add(c);
    if (kind === 4) { const s = t.readUInt16BE(o + 6); for (let g = 0; g < s; g += 2) for (let c = t.readUInt16BE(o + 16 + s + g); c <= t.readUInt16BE(o + 14 + g) && c < 65535; c++) out.add(c); }
  }
  return out;
}
for (const page of ['index.html', 'ko/index.html']) test(page + ' every Korean letter is in the page\'s own fonts', () => {
  const html = read(page).toString(), have = new Set();
  const files = [...html.matchAll(/url\(\/(fonts\/home\/[^)]+-ko[^)]*\.woff2)\)/g)].map((m) => m[1]);
  assert.ok(files.length >= 3);
  for (const f of files) for (const c of letters(read(f))) have.add(c);
  assert.ok(have.has(0xac00 + 0) || have.size > 200);
  const text = html.slice(html.indexOf('<body')).replace(/<(script|style)\b[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ');
  assert.deepEqual([...new Set(text)].filter((c) => /[\u1100-\u11ff\u3130-\u318f\u4e00-\u9fff\uac00-\ud7a3]/.test(c) && !have.has(c.codePointAt(0))), []);
  assert.doesNotMatch(html, /fonts\/pretendard/);
});

for (const [file, own] of [['index.html', ''], ['own.css', '0123456789호 연구실 비운 새 만들기']]) test('lab/' + file + ' every letter set in the page\'s faces is in those that stand in it', () => {
  const html = read('lab/' + file).toString(), have = new Set();
  for (const [, f] of html.matchAll(/url\(data:font\/woff2;base64,([^)]+)\)/g)) for (const c of letters(Buffer.from(f, 'base64'))) have.add(c);
  const text = (own || html.slice(html.indexOf('<body'))).replace(/<script[\s\S]*?<\/script>|<[^>]+>|\s/g, '');
  assert.ok(text); assert.deepEqual([...new Set(text)].filter((c) => !have.has(c.codePointAt(0))), []);
});
