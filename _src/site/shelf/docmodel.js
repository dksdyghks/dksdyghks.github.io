// One document for every file the app writes out (참고문헌 목록, 내 원고): ordered paragraphs, their footnotes where they are
// cited, and the type they are set in. hwpxkit.js and docxkit.js write the same model, so the two files read the same.
// Pure and without DOM: tested in node.
export const STYLE = { font: '함초롬바탕', latin: 'Times New Roman', body: 10, note: 9, leading: 160, noteLeading: 130, indent: 10, hanging: 10, left: 0, rule: 0 };
export const escapeXml = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export function styleOf(source = {}) {
  const s = { ...STYLE };
  for (const [k, lo, hi] of [['body', 7, 24], ['note', 6, 20], ['leading', 100, 300], ['noteLeading', 100, 300], ['indent', 0, 40]]) {
    const n = Number(source[k]);
    if (Number.isFinite(n) && n >= lo && n <= hi) s[k] = n;
  }
  const font = String(source.font || '').trim();
  if (/^[\p{L}\p{N} ._-]{1,48}$/u.test(font)) s.font = font;
  return s;
}
export function typography(kind, s) {
  if (kind === 'title') return { size: s.body + 5, leading: 160, indent: 0, align: 'center', bold: true };
  if (kind === 'heading') return { size: s.body + 2, leading: s.leading, indent: 0, align: 'left', bold: true };
  if (kind === 'note') return { size: s.note, leading: s.noteLeading, indent: 0, align: 'justify' };
  if (kind === 'ref') return { size: s.body, leading: s.leading, indent: 0, align: 'justify' };
  return { size: s.body, leading: s.leading, indent: s.indent, align: 'justify' };
}
// what a file's characters may be: XML 1.0 has no place for most control characters, and a lone surrogate breaks a file
export const safeText = (t) => String(t ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '');

// 참고문헌 목록: groups = [{ name, items: [{ text }] }] (refs.bibliography) → a document
export function listDoc(title, groups, style = {}) {
  const paragraphs = [];
  if (title) paragraphs.push({ kind: 'title', runs: [safeText(title)] });
  for (const g of groups) {
    if (!g.items.length) continue;
    paragraphs.push({ kind: 'heading', runs: [safeText(g.name)] });
    for (const it of g.items) paragraphs.push({ kind: 'ref', runs: [safeText(it.text)] });
  }
  return { title: safeText(title || ''), paragraphs, notes: [], style: styleOf(style) };
}
// a text with footnotes: blocks = [{ kind: 'heading' | 'body', parts: [string | { note: '각주 글' }] }] → a document whose
// footnotes are numbered in reading order
export function textDoc(title, blocks, style = {}) {
  const paragraphs = [], notes = [];
  if (title) paragraphs.push({ kind: 'title', runs: [safeText(title)] });
  for (const b of blocks) {
    const runs = [];
    for (const p of b.parts || []) {
      if (typeof p === 'string') { if (p) runs.push(safeText(p)); continue; }
      const entry = { number: notes.length + 1, text: safeText(p.note) };
      notes.push(entry); runs.push(entry);
    }
    if (!runs.length) runs.push('');
    paragraphs.push({ kind: b.kind === 'heading' || b.kind === 'ref' ? b.kind : 'body', runs });
  }
  return { title: safeText(title || ''), paragraphs, notes, style: styleOf(style) };
}
export function plainText(doc) {
  const lines = doc.paragraphs.map((p) => p.runs.map((r) => (typeof r === 'string' ? r : `${r.number})`)).join(''));
  if (doc.notes.length) { lines.push('', '각주', ''); for (const n of doc.notes) lines.push(`${n.number}) ${n.text}`); }
  return lines.join('\n').trimEnd();
}
