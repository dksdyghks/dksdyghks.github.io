// The KCI index (kciq/, made by site/shelf/_tools/kci_index.py) as a device meets it: the network, the connection and the
// device's store are played, the files are the published ones (1502/kciq) or an index of a few rows made here.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import * as naming from './site/shelf/naming.js';
import * as terms from './site/shelf/terms.js';

export const published = (name) => readFileSync(new URL('../1502/kciq/' + name, import.meta.url));
const hash = (data) => createHash('sha256').update(data).digest('hex').slice(0, 10);
const varint = (n) => (n < 128 ? [n] : [(n & 127) | 128, ...varint(n >>> 7)]);

// rows (arrays of columns), newest first, as an index: name → its bytes. The first `base` are in f.bin and ids.bin, but in no
// shard (these are empty): what is asked by words must be in the rows after them.
export function indexOf(rows, { journals = [['학술지', '학회', rows.length]], block = 512, base = 0 } = {}) {
  const old = rows.slice(0, base), fields = Buffer.alloc(7 * base), ids = Buffer.alloc(4 * base);
  old.forEach((r, i) => { fields.writeUInt16LE(r[2], 7 * i); fields.writeUInt16LE(Math.floor(r[3] / 100) * 13 + r[3] % 100, 7 * i + 2); ids.writeUInt32LE(Number(r[0].slice(3)), 4 * i); });
  const files = { 'order.bin': Buffer.from([0, ...varint(rows.length)]), 'f.bin': fields, 'ids.bin': ids, 'refs.json': Buffer.from('{}') };
  for (let k = 0; k < 256; k++) files[`p/${k}.bin`] = Buffer.alloc(2);
  for (let b = 0; b * block < rows.length; b++) files[`m/${b}.tsv`] = Buffer.from(rows.slice(b * block, (b + 1) * block).map((r) => r.join('\t') + '\n').join(''));
  const manifest = { n: rows.length, slots: rows.length, base, shards: 256, block, journals, stop: [], checked: {}, files: Object.fromEntries(Object.entries(files).map(([name, data]) => [name, hash(data)])) };
  files['index.json'] = Buffer.from(JSON.stringify(manifest));
  return (name) => files[name];
}

// a device: its network ({ onLine, files }, both changeable; files(name) → bytes, undefined: 404, null: 503, or a promise of them), what it asked for, what it keeps, and `env` for loadPart
export function device(files = published) {
  const saved = new Map(), requests = [], network = { onLine: true, files };
  const store = { get: async (_, k) => structuredClone(saved.get(k)), put: async (_, k, v) => { saved.set(k, structuredClone(v)); }, del: async (_, k) => { saved.delete(k); }, keys: async () => [...saved.keys()] };
  const fetch = async (u) => {
    if (!network.onLine) throw Error('offline');
    const name = u.pathname.split('/kciq/')[1];
    requests.push(name);
    const data = await network.files(name);
    return { ok: !!data, status: data ? 200 : data === null ? 503 : 404, json: async () => JSON.parse(data), arrayBuffer: async () => new Uint8Array(data).buffer };
  };
  return { network, requests, saved, env: { store, fetch, navigator: network, naming, terms } };
}
