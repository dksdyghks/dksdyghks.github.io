// The app's own reader of PDFs in node (tests, the script for many files): what a browser has and node has not, pdf.js's worker in
// this same thread, and the room's vendor files read from the disk. → from(name): a module of the built room. No other address is asked
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOM = new URL('../1502/', import.meta.url);
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.DOMMatrix ??= class { constructor(m) { [this.a, this.b, this.c, this.d, this.e, this.f] = m || [1, 0, 0, 1, 0, 0]; } };
globalThis.Path2D ??= class {};
globalThis.ImageData ??= class {};
const net = globalThis.fetch;
globalThis.fetch = async (at, o) => {
  if (!String(at).startsWith('file:')) return net(at, o);
  const f = fileURLToPath(String(at));
  return fs.existsSync(f) ? new Response(fs.readFileSync(f)) : new Response('', { status: 404 });
};
globalThis.pdfjsWorker = await import(new URL('vendor/pdfjs-4.10.38/pdf.worker.min.js', ROOM));
export const from = (name) => import(new URL(name, ROOM));
