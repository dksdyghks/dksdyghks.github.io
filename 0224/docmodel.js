// One document for every file the app writes out (참고문헌 목록, 내 원고): ordered paragraphs, their footnotes where they are
// cited, and the type they are set in. hwpxkit.js and docxkit.js write the same model, so the two files read the same.
// Pure and without DOM: tested in node.
/* 서식: the three presets the 한글 writer was used with before (기본 원고 · 헌법논총 · 통일과 법률), by the same names and numbers.
   기본 원고 is the default: 함초롬바탕, 본문 10pt, 각주 9pt, 줄간격 160%. */
export const PRESETS = {
  basic: { name: '기본 원고', font: '함초롬바탕', body: 10, note: 9, leading: 160, noteLeading: 130, indent: 10, hanging: 10, left: 0, rule: 0 },
  court: { name: '헌법논총', font: '신명조', body: 11, note: 8, leading: 200, noteLeading: 130, indent: 10, hanging: 10, left: 0, rule: 50 },
  unification: { name: '통일과 법률', font: '신명조', body: 11, note: 9, leading: 160, noteLeading: 160, indent: 2, hanging: 12, left: 3, rule: 0 },
};
export const STYLE = { ...PRESETS.basic, latin: 'Times New Roman' };
delete STYLE.name;
export const escapeXml = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export function styleOf(source = {}) {
  if (typeof source === 'string') source = PRESETS[source] || {};
  const s = { ...STYLE };
  for (const [k, lo, hi] of [['body', 7, 24], ['note', 6, 20], ['leading', 100, 300], ['noteLeading', 100, 300], ['indent', 0, 40]]) {
    const n = Number(source[k]);
    if (Number.isFinite(n) && n >= lo && n <= hi) s[k] = n;
  }
  // (the note line, and a note's hanging and left margins: only the values a preset has, as before)
  s.rule = source.rule === 50 ? 50 : 0; s.hanging = source.hanging === 12 ? 12 : 10; s.left = source.left === 3 ? 3 : 0;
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
/* 메모 as a text to write on from: groups = [{ name, items: [{ quote, words, note }] }], a blank line under the title and
   between two memos. The passage in quotation marks with its source as the footnote, then one's own words, each line a paragraph;
   without a passage the footnote stands after the words, and a source kept with neither is its own line */
export function memoDoc(title, groups, style = {}) {
  const blocks = [], gap = () => blocks.push({ parts: [] });
  const memo = ({ quote, words, note }) => {
    const lines = String(words || '').split(/\r\n?|\n/).filter((x) => x.trim()).map((x) => ({ parts: [x] }));
    if (quote) lines.unshift({ parts: ['“' + quote.replace(/\r\n?/g, '\n') + '”'] });
    if (!lines.length) return [{ parts: [note] }];
    if (note) lines[quote ? 0 : lines.length - 1].parts.push({ note });
    return lines;
  };
  for (const g of groups) {
    if (g.name) { gap(); blocks.push({ kind: 'heading', parts: [g.name] }); }
    g.items.forEach((x, i) => { if (i || !g.name) gap(); blocks.push(...memo(x)); });
  }
  return textDoc(title, blocks, style);
}
/* the text as plain lines, each paragraph one line, a note's place as [n] and the notes at the end: what 복사 puts on the
   clipboard for 한글, and the package's preview text (the same lines the earlier writer had) */
export function plainText(doc) {
  const lines = doc.paragraphs.map((p) => p.runs.map((r) => (typeof r === 'string' ? r : '[' + r.number + ']')).join(''));
  if (doc.notes.length) { lines.push('', '각주', ''); for (const n of doc.notes) lines.push('[' + n.number + '] ' + n.text, ''); }
  return lines.join('\n').trimEnd();
}
/* the same as HTML with its type set (font, size, line spacing, first-line indent): 한글 keeps it when it is pasted in */
export function formattedHtml(doc) {
  const css = (kind) => {
    const f = typography(kind, doc.style);
    return `font-family:'${doc.style.font}',serif;font-size:${f.size}pt;font-weight:${f.bold ? 700 : 400};line-height:${f.leading}%;text-indent:${f.indent}pt;text-align:${f.align};margin:0;`;
  };
  const text = (s) => escapeXml(s).replace(/\n/g, '<br>');
  const p = (kind, body) => '<p style="' + css(kind) + '">' + (body || '<br>') + '</p>';
  const parts = doc.paragraphs.map(({ kind, runs }) => p(kind, runs.map((r) => (typeof r === 'string' ? text(r) : '<sup>[' + r.number + ']</sup>')).join('')));
  if (doc.notes.length) {
    parts.push('<hr style="width:5cm;margin:16pt 0 6pt">');
    for (const n of doc.notes) parts.push(p('note', '[' + n.number + '] ' + text(n.text)));
  }
  return parts.join('');
}
