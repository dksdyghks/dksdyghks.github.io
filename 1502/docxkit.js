// DOCX (Word): a ZIP of WordprocessingML parts, written here with no library — the parts Word, 한글, LibreOffice and Pages
// need to open it and no more: [Content_Types].xml, _rels/.rels, word/document.xml, word/styles.xml, word/settings.xml and,
// when the text has footnotes, word/footnotes.xml with its relationship. Footnotes are Word's own (numbered and placed by the
// program that opens the file), text is always escaped, nothing is compressed (zipkit.js stores).
// doc: docmodel.js's { title, paragraphs, notes, style }.
import { ZipWriter, crc32 } from './zipkit.js';
import { escapeXml, safeText, typography } from './docmodel.js';

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const half = (pt) => Math.round(pt * 2);          // w:sz is in half-points
const twip = (pt) => Math.round(pt * 20);         // w:ind is in twentieths of a point
const t = (s) => `<w:t xml:space="preserve">${escapeXml(safeText(s)).replace(/\t/g, '</w:t><w:tab/><w:t xml:space="preserve">')}</w:t>`;
const run = (s, props = '') => String(s).split(/\r?\n/).map((line, i) => `<w:r>${props ? `<w:rPr>${props}</w:rPr>` : ''}${i ? '<w:br/>' : ''}${t(line)}</w:r>`).join('');
const fonts = (st) => `<w:rFonts w:ascii="${escapeXml(st.latin)}" w:hAnsi="${escapeXml(st.latin)}" w:eastAsia="${escapeXml(st.font)}" w:cs="${escapeXml(st.latin)}"/>`;

function pPr(kind, st) {
  const f = typography(kind, st);
  const line = Math.round(f.leading * 2.4);   // (w:line in 240ths of a line when lineRule is auto)
  const ind = kind === 'ref' ? `<w:ind w:left="${twip(st.hanging * 2)}" w:hanging="${twip(st.hanging * 2)}"/>` : f.indent ? `<w:ind w:firstLine="${twip(f.indent)}"/>` : '';
  return `<w:pPr><w:pStyle w:val="${{ title: 'Title', heading: 'Heading1', note: 'FootnoteText', ref: 'Bibliography' }[kind] || 'Normal'}"/>${kind === 'heading' ? '<w:keepNext/>' : ''}<w:spacing w:line="${line}" w:lineRule="auto"/>${ind}<w:jc w:val="${f.align === 'justify' ? 'both' : f.align}"/></w:pPr>`;
}
const rPr = (kind, st) => { const f = typography(kind, st); return `${fonts(st)}${f.bold ? '<w:b/>' : ''}<w:sz w:val="${half(f.size)}"/><w:szCs w:val="${half(f.size)}"/>`; };

function documentXml(doc) {
  const st = doc.style;
  const body = doc.paragraphs.map(({ kind, runs }) => `<w:p>${pPr(kind, st)}${runs.map((r) => (typeof r === 'string' ? run(r, rPr(kind, st))
    : `<w:r><w:rPr><w:rStyle w:val="FootnoteReference"/></w:rPr><w:footnoteReference w:id="${r.number}"/></w:r>`)).join('')}</w:p>`).join('');
  // A4, 30 mm side margins
  return `${HEAD}<w:document ${W}><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1701" w:right="1701" w:bottom="1701" w:left="1701" w:header="851" w:footer="851" w:gutter="0"/></w:sectPr></w:body></w:document>`;
}
function footnotesXml(doc) {
  const st = doc.style;
  const sep = (id, type, mark) => `<w:footnote w:type="${type}" w:id="${id}"><w:p><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:r><${mark}/></w:r></w:p></w:footnote>`;
  const notes = doc.notes.map((n) => `<w:footnote w:id="${n.number}"><w:p>${pPr('note', st)}<w:r><w:rPr><w:rStyle w:val="FootnoteReference"/></w:rPr><w:footnoteRef/></w:r>${run(' ' + n.text, rPr('note', st))}</w:p></w:footnote>`).join('');
  return `${HEAD}<w:footnotes ${W}>${sep(-1, 'separator', 'w:separator')}${sep(0, 'continuationSeparator', 'w:continuationSeparator')}${notes}</w:footnotes>`;
}
function stylesXml(st) {
  const style = (id, name, kind, extra = '') => `<w:style w:type="paragraph" w:styleId="${id}"${id === 'Normal' ? ' w:default="1"' : ''}><w:name w:val="${name}"/>${id === 'Normal' ? '' : '<w:basedOn w:val="Normal"/>'}${extra}<w:rPr>${rPr(kind, st)}</w:rPr></w:style>`;
  return `${HEAD}<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr>${fonts(st)}<w:sz w:val="${half(st.body)}"/><w:szCs w:val="${half(st.body)}"/><w:lang w:val="en-US" w:eastAsia="ko-KR"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="0"/></w:pPr></w:pPrDefault></w:docDefaults>`
    + style('Normal', 'Normal', 'body') + style('Title', 'Title', 'title') + style('Heading1', 'heading 1', 'heading', '<w:pPr><w:outlineLvl w:val="0"/></w:pPr>')
    + style('FootnoteText', 'footnote text', 'note') + style('Bibliography', 'Bibliography', 'ref')
    + '<w:style w:type="character" w:styleId="FootnoteReference"><w:name w:val="footnote reference"/><w:rPr><w:vertAlign w:val="superscript"/></w:rPr></w:style></w:styles>';
}
export function docxParts(doc) {
  if (!doc || !doc.paragraphs || !doc.paragraphs.length) throw new Error('내보낼 내용이 없습니다.');
  const notes = doc.notes.length > 0;
  const parts = {
    '[Content_Types].xml': `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/>${notes ? '<Override PartName="/word/footnotes.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footnotes+xml"/>' : ''}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`,
    '_rels/.rels': `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`,
    'word/document.xml': documentXml(doc),
    'word/_rels/document.xml.rels': `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/>${notes ? '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footnotes" Target="footnotes.xml"/>' : ''}</Relationships>`,
    'word/styles.xml': stylesXml(doc.style),
    'word/settings.xml': `${HEAD}<w:settings ${W}><w:defaultTabStop w:val="800"/>${notes ? '<w:footnotePr><w:footnote w:id="-1"/><w:footnote w:id="0"/></w:footnotePr>' : ''}<w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`,
    'docProps/core.xml': `${HEAD}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${escapeXml(safeText(doc.title || ''))}</dc:title></cp:coreProperties>`,
  };
  if (notes) parts['word/footnotes.xml'] = footnotesXml(doc);
  return parts;
}
export function docxBytes(doc) {
  const z = new ZipWriter({ asciiOnly: true }), out = [], enc = new TextEncoder();
  for (const [path, content] of Object.entries(docxParts(doc))) { const b = enc.encode(content); out.push(z.head(path, b.length, crc32(b)), b); }
  out.push(z.end());
  return out;
}
export const docx = (doc) => new Blob(docxBytes(doc), { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
