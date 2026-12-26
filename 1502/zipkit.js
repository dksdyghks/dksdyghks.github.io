// A ZIP written by hand, for 모두 내려받기 (bulksave.js) and for the .hwpx and .docx files, and the names a folder's papers take on a disk. No DOM: tested in node.
// Store only (a PDF hardly shrinks, and nothing is spent packing it): each file's bytes go in as they are, as Blob parts, never
// copied. Names in UTF-8 (flag bit 11) and again in the Info-ZIP Unicode Path field (0x7075), so Korean names come out right
// in Windows' and macOS' own unzip and in the older tools that read only the extra field. No ZIP64: a zip is kept under LIMIT
// (the caller makes several above it), which every unzip reads.
const enc = new TextEncoder();

const TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
// CRC-32 of bytes, going on from the CRC of the bytes before them (0 to start): crc32(b, crc32(a)) === crc32(a + b)
export function crc32(bytes, crc = 0) {
  let c = ~crc;
  for (let i = 0, n = bytes.length; i < n; i++) c = TABLE[(c ^ bytes[i]) & 255] ^ (c >>> 8);
  return ~c >>> 0;
}

export const LIMIT = 3.5 * 1024 ** 3;   // one zip at most (a 32-bit offset ends at 4 GB; the headers and a margin fit under it)
export const MAX_ENTRIES = 65000;       // (a 16-bit count)
// what one entry adds besides its bytes: both its headers, its name twice in each — to plan where a zip is split
export const overhead = (path) => { const n = enc.encode(path).length; return 30 + 46 + 2 * (n + 9 + n); };

// a ZIP's date and time (its own 2-second clock, local time, from 1980)
export function dosTime(ms) {
  const d = new Date(Number.isFinite(ms) && ms > 0 ? ms : Date.now());
  const y = Math.min(2107, d.getFullYear());
  if (y < 1980) return [0, (1 << 5) | 1];
  return [(d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), ((y - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()];
}
function unicodeExtra(name) {   // 0x7075: version 1, the CRC of the name field, the name in UTF-8
  const x = new Uint8Array(9 + name.length), v = new DataView(x.buffer);
  v.setUint16(0, 0x7075, true); v.setUint16(2, 5 + name.length, true); x[4] = 1; v.setUint32(5, crc32(name), true); x.set(name, 9);
  return x;
}

/* const z = new ZipWriter(); parts.push(z.head('폴더/이름.pdf', blob.size, crc, f.added), blob, …, z.end());
   new Blob(parts) is the zip. head() throws a RangeError when the entry would take the zip past what 32 bits hold. */
export class ZipWriter {
  constructor({asciiOnly=false}={}) { this.asciiOnly=asciiOnly; this.at = 0; this.dir = []; }
  get count() { return this.dir.length; }
  head(path, size, crc, when) {
    // HWPX identifies mimetype at a fixed byte offset. Its ASCII paths
    // require no Unicode path extension. Keep that extension for PDF bundles.
    if (this.asciiOnly && /[^\x20-\x7e]/.test(path)) throw new Error('zip_path');
    const name = enc.encode(path), extra = this.asciiOnly ? new Uint8Array(0) : unicodeExtra(name), [time, date] = dosTime(when);
    const len = 30 + name.length + extra.length;
    if (!(size >= 0) || this.at + len + size > 0xFFFFFFFE || this.dir.length >= 0xFFFF) throw new RangeError('zip_too_big');
    const h = new Uint8Array(len), v = new DataView(h.buffer);
    v.setUint32(0, 0x04034b50, true); v.setUint16(4, 20, true); v.setUint16(6, 0x0800, true); v.setUint16(8, 0, true);
    v.setUint16(10, time, true); v.setUint16(12, date, true); v.setUint32(14, crc >>> 0, true); v.setUint32(18, size, true); v.setUint32(22, size, true);
    v.setUint16(26, name.length, true); v.setUint16(28, extra.length, true);
    h.set(name, 30); h.set(extra, 30 + name.length);
    this.dir.push({ name, extra, time, date, crc: crc >>> 0, size, off: this.at });
    this.at += len + size;
    return h;
  }
  end() {   // the central directory and its end record
    const len = this.dir.reduce((s, e) => s + 46 + e.name.length + e.extra.length, 0);
    const out = new Uint8Array(len + 22), v = new DataView(out.buffer);
    let p = 0;
    for (const e of this.dir) {
      v.setUint32(p, 0x02014b50, true); v.setUint16(p + 4, 20, true); v.setUint16(p + 6, 20, true); v.setUint16(p + 8, 0x0800, true); v.setUint16(p + 10, 0, true);
      v.setUint16(p + 12, e.time, true); v.setUint16(p + 14, e.date, true); v.setUint32(p + 16, e.crc, true); v.setUint32(p + 20, e.size, true); v.setUint32(p + 24, e.size, true);
      v.setUint16(p + 28, e.name.length, true); v.setUint16(p + 30, e.extra.length, true);   // (comment, disk, attributes: 0)
      v.setUint32(p + 42, e.off, true);
      out.set(e.name, p + 46); out.set(e.extra, p + 46 + e.name.length);
      p += 46 + e.name.length + e.extra.length;
    }
    v.setUint32(p, 0x06054b50, true); v.setUint16(p + 8, this.dir.length, true); v.setUint16(p + 10, this.dir.length, true);
    v.setUint32(p + 12, len, true); v.setUint32(p + 16, this.at, true);
    return out;
  }
}
// a document's package from its parts ({ path: text }), one after another as they are given
export function pack(parts) {
  const z = new ZipWriter({ asciiOnly: true }), out = [];
  for (const [path, content] of Object.entries(parts)) { const b = enc.encode(content); out.push(z.head(path, b.length, crc32(b)), b); }
  return [...out, z.end()];
}

/* ---------- names on a disk ----------
   A paper's name on the shelf may hold what Windows or macOS will not take in a file's name (\ / : * ? " < > |), end in a dot
   or a space (Windows drops them, and then two names meet), be one of Windows' device names (CON, NUL, COM1 …), or be long:
   each part of a path is kept to about 150 bytes (Windows' whole path stops at 260 characters), its extension kept. */
const bytes = (s) => enc.encode(s).length;
const DEVICE = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;
export function safeName(s, max = 150) {
  let n = String(s ?? '').normalize('NFC')
    .replace(/[\u0000-\u001F\u007F‪-‮⁦-⁩]/g, '')   // (control and direction-turning characters: never in a name)
    .replace(/[\\/:*?"<>|]/g, '_').trim()
    .replace(/[. ]+$/, '_');
  if (!n || /^\.+$/.test(n)) n = '_';
  if (DEVICE.test(n)) n = '_' + n;
  if (bytes(n) <= max) return n;
  const m = /\.[A-Za-z0-9]{1,8}$/.exec(n), ext = m ? m[0] : '';
  const cps = [...n.slice(0, n.length - ext.length)];
  let keep = '', used = bytes(ext);
  for (const c of cps) { const b = bytes(c); if (used + b > max) break; keep += c; used += b; }
  return (keep.replace(/[. ]+$/, '') || '_') + ext;
}
// one name per folder (a paper's name is not unique on the shelf): the second '이름 (2).pdf', and so on. taken: the names used
// in that folder so far, as a disk compares them (case and Unicode form aside: Windows' and macOS' disks do)
export function unique(taken, name) {
  const key = (s) => s.normalize('NFC').toLowerCase();
  if (!taken.has(key(name))) { taken.add(key(name)); return name; }
  const m = /\.[A-Za-z0-9]{1,8}$/.exec(name), ext = m ? m[0] : '', st = name.slice(0, name.length - ext.length);
  for (let k = 2; ; k++) { const n = `${st} (${k})${ext}`; if (!taken.has(key(n))) { taken.add(key(n)); return n; } }
}
