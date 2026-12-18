// app.js and its parts (app-*.js: the sections moved out of it, which loadRest takes in), read as the one text app.js was,
// for the tests that find the shipped code by its words. app: the app.js file (a file: URL or a path); its parts sit beside it.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export function appText(app) {
  const file = app instanceof URL || String(app).startsWith('file:') ? fileURLToPath(app) : String(app);
  const text = readFileSync(file, 'utf8');
  const parts = [...text.matchAll(/import\('\.\/(app-[\w-]+\.js)'\)/g)].map((m) => m[1]);
  if (!parts.length) throw new Error(file + ' takes in no parts');
  return [text, ...parts.map((p) => readFileSync(path.join(path.dirname(file), p), 'utf8'))].join('\n');
}
