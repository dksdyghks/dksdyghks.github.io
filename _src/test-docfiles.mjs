// 참고문헌 목록·원고 내보내기: the .docx and .hwpx files are valid ZIPs with the parts each format requires, every XML part
// well-formed, the text escaped, footnotes in the format's own way
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';

// a ZIP read back from its central directory (stored entries only: what zipkit writes), CRCs checked
function unzip(buf, crc32) {
  const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let e = buf.length - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  assert.ok(e >= 0, 'end record');
  const n = v.getUint16(e + 10, true), dirAt = v.getUint32(e + 16, true), files = [];
  let p = dirAt;
  for (let i = 0; i < n; i++) {
    assert.equal(v.getUint32(p, true), 0x02014b50);
    const method = v.getUint16(p + 10, true), crc = v.getUint32(p + 16, true), size = v.getUint32(p + 24, true), nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), off = v.getUint32(p + 42, true);
    const name = new TextDecoder().decode(buf.subarray(p + 46, p + 46 + nl));
    assert.equal(v.getUint32(off, true), 0x04034b50);
    const hl = 30 + v.getUint16(off + 26, true) + v.getUint16(off + 28, true), data = buf.subarray(off + hl, off + hl + size);
    assert.equal(method, 0, name + ' is stored');
    assert.equal(crc32(data), crc, name + ' crc');
    files.push({ name, off, data, text: new TextDecoder('utf-8', { fatal: true }).decode(data) });
    p += 46 + nl + xl;
  }
  return files;
}
// well-formed enough to open: tags balance, attributes quoted, no bare & or <, one root
function wellFormed(xml, name) {
  const s = xml.replace(/^\ufeff?<\?xml[^?]*\?>\s*/, '');
  const stack = []; let i = 0, roots = 0;
  while (i < s.length) {
    if (s[i] !== '<') { const j = s.indexOf('<', i) < 0 ? s.length : s.indexOf('<', i); const t = s.slice(i, j); assert.ok(!/&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/.test(t), name + ': bare & in ' + t.slice(0, 40)); assert.ok(stack.length || !t.trim(), name + ': text outside the root'); i = j; continue; }
    const j = s.indexOf('>', i); assert.ok(j > i, name + ': unclosed tag');
    const tag = s.slice(i + 1, j);
    if (tag[0] === '/') { assert.equal(stack.pop(), tag.slice(1).trim(), name + ': closing ' + tag); }
    else {
      const m = /^([A-Za-z_][\w:.-]*)((?:\s+[A-Za-z_][\w:.-]*\s*=\s*(?:"[^"<]*"|'[^'<]*'))*)\s*(\/?)$/.exec(tag);
      assert.ok(m, name + ': bad tag <' + tag.slice(0, 80) + '>');
      assert.ok(!/&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/.test(m[2]), name + ': bare & in an attribute');
      if (!stack.length) roots++;
      if (!m[3]) stack.push(m[1]);
    }
    i = j + 1;
  }
  assert.deepEqual(stack, [], name + ': unclosed elements');
  assert.equal(roots, 1, name + ': one root');
}
const lint = spawnSync('xmllint', ['--version']).status === 0;
function lintAll(files, label) {
  if (!lint) return;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'docfiles-'));
  try {
    files.filter((f) => /\.(xml|rels|hpf|rdf)$/.test(f.name)).forEach((f, i) => {
      const p = path.join(dir, i + '.xml'); fs.writeFileSync(p, f.data);
      const r = spawnSync('xmllint', ['--noout', p], { encoding: 'utf8' });
      assert.equal(r.status, 0, `${label} ${f.name}: ${r.stderr}`);
    });
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

const dirs = ['site/shelf', '../1502', '../0608'].filter((d) => fs.existsSync(new URL(d + '/docxkit.js', import.meta.url)));
for (const dir of dirs) {
  const M = await import(new URL(dir + '/docmodel.js', import.meta.url));
  const DX = await import(new URL(dir + '/docxkit.js', import.meta.url));
  const HX = await import(new URL(dir + '/hwpxkit.js', import.meta.url));
  const R = await import(new URL(dir + '/refs.js', import.meta.url));
  const { crc32 } = await import(new URL(dir + '/zipkit.js', import.meta.url));
  const nasty = 'A&B <tag> "q" \'s\' ]]> \u0001\u000b 한글 𠀀 \ud800';
  const recs = ['김서연·박민재, "허위사실공표죄에서 ‘사실’과 ‘의견’의 구별", 『헌법학연구』 제31권 제2호, 한국헌법학회, 2025, 133-160면.', '성낙인, 『헌법학』, 제24판, 법문사, 2024.', `John Doe, 『${'Law & <Order>'}』, Press, 1980.`].map((x) => R.parse(x));
  const list = M.listDoc('참고문헌', R.bibliography(recs));
  const text = M.textDoc(nasty, [{ kind: 'heading', parts: ['Ⅲ. 검토'] }, { kind: 'body', parts: ['보호법익은 선거의 공정.', { note: R.full(recs[0], { pin: '137' }) }, ' 다만 ' + nasty, { note: '위의 글, 140면. ' + nasty }] }, { kind: 'body', parts: [] }]);
  const bytes = (parts) => Buffer.concat(parts.map((p) => Buffer.from(p.buffer || p, p.byteOffset || 0, p.byteLength)));

  test(dir + ' the model numbers footnotes in reading order and drops what no file may hold', () => {
    assert.deepEqual(text.notes.map((n) => n.number), [1, 2]);
    assert.equal(text.paragraphs[2].runs.filter((r) => typeof r !== 'string').length, 2);
    assert.ok(!/[\u0001\u000b\ud800]/.test(JSON.stringify(text).replace(/\\u[0-9a-f]{4}/g, (m) => String.fromCharCode(parseInt(m.slice(2), 16)))) || !/\u0001|\u000b/.test(text.title));
    assert.ok(text.title.includes('𠀀'), 'a real surrogate pair is kept');
    assert.ok(!/\ud800(?![\udc00-\udfff])/.test(text.title), 'a lone surrogate is dropped');
    assert.match(M.plainText(text), /^A&B[\s\S]*\[1\] 다만 [\s\S]*\n\n각주\n\n\[1\] 김서연·박민재/);
    assert.throws(() => DX.docxParts({ paragraphs: [], notes: [] }), /내보낼 내용이 없습니다/);
    assert.throws(() => HX.hwpxParts({ paragraphs: [], notes: [] }), /내보낼 내용이 없습니다/);
  });
  test(dir + ' .docx: a valid package Word can open', () => {
    for (const [label, doc] of [['list', list], ['text', text]]) {
      const files = unzip(bytes(DX.docxBytes(doc)), crc32), names = files.map((f) => f.name);
      assert.equal(names[0], '[Content_Types].xml');
      for (const need of ['_rels/.rels', 'word/document.xml', 'word/styles.xml', 'word/settings.xml', 'word/_rels/document.xml.rels', 'docProps/core.xml']) assert.ok(names.includes(need), need);
      assert.equal(names.includes('word/footnotes.xml'), doc.notes.length > 0);
      for (const f of files) wellFormed(f.text, label + ' ' + f.name);
      lintAll(files, dir + ' docx ' + label);
      const ct = files[0].text, rels = files.find((f) => f.name === 'word/_rels/document.xml.rels').text;
      // every part is typed, every relationship's target exists
      for (const n of names.filter((x) => /^(?:word|docProps)\/[^_].*\.xml$/.test(x))) assert.ok(ct.includes(`PartName="/${n}"`), 'typed: ' + n);
      for (const m of rels.matchAll(/Target="([^"]+)"/g)) assert.ok(names.includes('word/' + m[1]), 'target: ' + m[1]);
      const body = files.find((f) => f.name === 'word/document.xml').text;
      assert.equal((body.match(/<w:p>/g) || []).length, doc.paragraphs.length);
      if (doc.notes.length) {
        const fn = files.find((f) => f.name === 'word/footnotes.xml').text;
        assert.deepEqual([...body.matchAll(/<w:footnoteReference w:id="(\d+)"\/>/g)].map((m) => m[1]), ['1', '2']);
        assert.deepEqual([...fn.matchAll(/<w:footnote (?:w:type="\w+" )?w:id="(-?\d+)"/g)].map((m) => m[1]), ['-1', '0', '1', '2']);
        assert.ok(fn.includes('A&amp;B &lt;tag&gt; &quot;q&quot;'));
        assert.ok(body.includes('A&amp;B &lt;tag&gt;'));
      } else assert.ok(body.includes('Law &amp; &lt;Order&gt;'));
    }
  });
  test(dir + ' .hwpx: mimetype first and stored, the OWPML parts, footnotes as note controls', () => {
    for (const [label, doc] of [['list', list], ['text', text]]) {
      const buf = bytes(HX.hwpxBytes(doc)), files = unzip(buf, crc32), names = files.map((f) => f.name);
      assert.equal(names[0], 'mimetype'); assert.equal(files[0].off, 0); assert.equal(files[0].text, 'application/hwp+zip');
      assert.equal(buf.subarray(30, 38).toString(), 'mimetype'); assert.equal(buf.subarray(38, 38 + 19).toString(), 'application/hwp+zip');   // (where readers look for it)
      for (const need of ['version.xml', 'settings.xml', 'META-INF/container.xml', 'META-INF/manifest.xml', 'Contents/content.hpf', 'Contents/header.xml', 'Contents/section0.xml', 'Preview/PrvText.txt']) assert.ok(names.includes(need), need);
      for (const f of files.filter((x) => /\.(xml|hpf|rdf)$/.test(x.name))) wellFormed(f.text, label + ' ' + f.name);
      lintAll(files, dir + ' hwpx ' + label);
      const sec = files.find((f) => f.name === 'Contents/section0.xml').text, head = files.find((f) => f.name === 'Contents/header.xml').text;
      assert.ok(!/@\w+@/.test(sec + head + files.find((f) => f.name === 'Contents/content.hpf').text), 'no placeholder is left');
      assert.equal((sec.match(/<hp:footNote /g) || []).length, doc.notes.length);
      // every paragraph, character and style id the section uses is defined in the header
      for (const [attr, tag] of [['paraPrIDRef', 'hh:paraPr'], ['charPrIDRef', 'hh:charPr'], ['styleIDRef', 'hh:style']])
        for (const m of sec.matchAll(new RegExp(attr + '="(\\d+)"', 'g'))) assert.ok(new RegExp(`<${tag} id="${m[1]}"`).test(head), `${tag} ${m[1]}`);
      const container = files.find((f) => f.name === 'META-INF/container.xml').text;
      for (const m of container.matchAll(/full-path="([^"]+)"/g)) assert.ok(names.includes(m[1]), 'rootfile: ' + m[1]);
      if (doc.notes.length) assert.ok(sec.includes('A&amp;B &lt;tag&gt;'));
    }
  });
  // the writer this app had before, which was used with 한글 itself: its output for one draft in each of its three 서식
  // (_src/fixtures/hwpx-known-good.json, made by running that code unchanged) — this writer must give the same package
  const KNOWN = JSON.parse(fs.readFileSync(new URL('fixtures/hwpx-known-good.json', import.meta.url), 'utf8'));
  const knownBlocks = KNOWN.draft.body.split('\n').map((line) => {
    const heading = /^##\s+/.test(line), v = heading ? line.replace(/^##\s+/, '') : line, parts = [];
    let at = 0;
    for (const m of v.matchAll(/〔주(\d+)〕/g)) { if (m.index > at) parts.push(v.slice(at, m.index)); parts.push({ note: KNOWN.draft.notes[m[1]] }); at = m.index + m[0].length; }
    if (at < v.length || !parts.length) parts.push(v.slice(at));
    return { kind: heading ? 'heading' : 'body', parts };
  });
  test(dir + ' .hwpx: part for part the package of the earlier writer used with 한글 (기본 원고 · 헌법논총 · 통일과 법률)', () => {
    assert.deepEqual(Object.keys(KNOWN.presets), Object.keys(M.PRESETS));
    for (const [name, known] of Object.entries(KNOWN.presets)) {
      const mine = HX.hwpxParts(M.textDoc(KNOWN.draft.title, knownBlocks, name));
      assert.deepEqual(Object.keys(mine), known.order, name + ': the same parts in the same order');
      // (two changes on purpose: header.xml opens with the same declaration as every other part and as 한글's own files,
      // <?xml … standalone="yes" ?>, where the earlier writer had <?xml version='1.0' encoding='utf-8'?> and a line break;
      // and a heading names the style 개요 1, which the header always held, in the shape it had — a shape without 한글's own numbers)
      const was = (part) => part === 'Contents/header.xml' ? known.parts[part].replace(`<?xml version='1.0' encoding='utf-8'?>\n`, '<?xml version="1.0" encoding="UTF-8" standalone="yes" ?>')
        : part === 'Contents/section0.xml' ? known.parts[part].replaceAll('paraPrIDRef="20" styleIDRef="0"', 'paraPrIDRef="20" styleIDRef="2"') : known.parts[part];
      assert.equal((mine['Contents/section0.xml'].match(/styleIDRef="2"/g) || []).length, knownBlocks.filter((b) => b.kind === 'heading').length);
      assert.match(mine['Contents/header.xml'], /<hh:style id="2" type="PARA" name="개요 1"/); assert.match(mine['Contents/header.xml'], /<hh:paraPr id="20" (?:(?!<\/hh:paraPr>).)*<hh:heading type="NONE"/s);
      for (const part of known.order) assert.equal(mine[part], was(part), `${name}: ${part} as before`);
      assert.ok(mine['Contents/header.xml'].startsWith('<?xml version="1.0" encoding="UTF-8" standalone="yes" ?><hh:head '));
      // and the same once zipped: the stored order is the order of the parts
      const files = unzip(bytes(HX.hwpxBytes(M.textDoc(KNOWN.draft.title, knownBlocks, name))), crc32);
      assert.deepEqual(files.map((f) => f.name), known.order);
    }
    assert.equal(M.styleOf().font, '함초롬바탕'); assert.equal(M.styleOf().body, 10); assert.equal(M.styleOf().note, 9); assert.equal(M.styleOf().leading, 160);
  });
  test(dir + ' .hwpx: version, manifest, container, header counts and every id the parts refer to', () => {
    for (const [label, doc] of [['list', list], ['text', text], ['known', M.textDoc(KNOWN.draft.title, knownBlocks)]]) {
      const files = unzip(bytes(HX.hwpxBytes(doc)), crc32), names = files.map((f) => f.name), get = (n) => files.find((f) => f.name === n).text;
      assert.equal(new Set(names).size, names.length, 'each part once');
      assert.ok(names.every((n) => /^[\x21-\x7e]+$/.test(n)), 'ASCII paths');
      assert.match(get('version.xml'), /<hv:HCFVersion xmlns:hv="http:\/\/www\.hancom\.co\.kr\/hwpml\/2011\/version" tagetApplication="WORDPROCESSOR" major="5" minor="1" micro="1" buildNumber="0" os="1" xmlVersion="1\.5"/);
      const hpf = get('Contents/content.hpf');
      const items = [...hpf.matchAll(/<opf:item id="([^"]+)" href="([^"]+)" media-type="application\/xml"\/>/g)].map((m) => [m[1], m[2]]);
      assert.deepEqual(items.map((x) => x[1]).sort(), ['Contents/header.xml', 'Contents/section0.xml', 'settings.xml']);
      for (const [, href] of items) assert.ok(names.includes(href), 'manifest item: ' + href);
      for (const n of names.filter((x) => /^Contents\/.*\.xml$/.test(x))) assert.ok(items.some((x) => x[1] === n), 'in the manifest: ' + n);
      const spine = [...hpf.matchAll(/<opf:itemref idref="([^"]+)"/g)].map((m) => m[1]);
      assert.deepEqual(spine, ['header', 'section0']); for (const id of spine) assert.ok(items.some((x) => x[0] === id), 'spine: ' + id);
      assert.ok(hpf.includes('<opf:title>' + M.escapeXml(doc.title) + '</opf:title>'));
      for (const m of get('META-INF/container.rdf').matchAll(/rdf:(?:resource|about)="(Contents\/[^"]+)"/g)) assert.ok(names.includes(m[1]), 'rdf: ' + m[1]);
      const head = get('Contents/header.xml'), sec = get('Contents/section0.xml');
      // each list says how many it holds, and holds that many, numbered from 0 (fontfaces: one per language, two faces each)
      for (const [list, item] of [['hh:fontfaces', 'hh:fontface'], ['hh:borderFills', 'hh:borderFill'], ['hh:charProperties', 'hh:charPr'], ['hh:tabProperties', 'hh:tabPr'], ['hh:numberings', 'hh:numbering'], ['hh:paraProperties', 'hh:paraPr'], ['hh:styles', 'hh:style']]) {
        const m = new RegExp(`<${list} itemCnt="(\\d+)">([\\s\\S]*?)</${list}>`).exec(head);
        assert.ok(m, list);
        const ids = [...m[2].matchAll(new RegExp(`<${item}[ >](?:[^>]*?\\bid="(\\d+)")?`, 'g'))].map((x) => x[1]);
        assert.equal(ids.length, Number(m[1]), `${label} ${list}: itemCnt`);
        if (!['hh:fontfaces', 'hh:borderFills', 'hh:numberings'].includes(list)) assert.deepEqual(ids.map(Number), ids.map((_, i) => i), `${list}: ids 0…n-1`);
      }
      for (const m of head.matchAll(/<hh:fontface lang="\w+" fontCnt="(\d+)">([\s\S]*?)<\/hh:fontface>/g)) assert.equal((m[2].match(/<hh:font /g) || []).length, Number(m[1]), 'fontCnt');
      assert.equal((head.match(new RegExp(`face="${M.STYLE.font}"`, 'g')) || []).length, 7, 'the body face in every language');
      // every reference inside the header resolves, and so does every one in the section
      for (const [attr, tag] of [['paraPrIDRef', 'hh:paraPr'], ['charPrIDRef', 'hh:charPr'], ['borderFillIDRef', 'hh:borderFill'], ['tabPrIDRef', 'hh:tabPr'], ['nextStyleIDRef', 'hh:style']])
        for (const m of (head + sec).matchAll(new RegExp(` ${attr}="(\\d+)"`, 'g'))) if (m[1] !== '4294967295') assert.ok(new RegExp(`<${tag} id="${m[1]}"`).test(head), `${label}: ${tag} ${m[1]}`);
      // paragraphs: unique ids; footnotes numbered 1…n in reading order, the number 한글 shows the same
      const pids = [...sec.matchAll(/<hp:p id="(\d+)"/g)].map((m) => m[1]);
      assert.equal(new Set(pids).size, pids.length, 'paragraph ids unique');
      assert.deepEqual([...sec.matchAll(/<hp:footNote number="(\d+)"/g)].map((m) => +m[1]), doc.notes.map((_, i) => i + 1));
      assert.deepEqual([...sec.matchAll(/<hp:autoNum num="(\d+)" numType="FOOTNOTE">/g)].map((m) => +m[1]), doc.notes.map((_, i) => i + 1));
      assert.equal((sec.match(/<hp:secPr /g) || []).length, 1, 'one section definition, in the first paragraph');
      assert.ok(get('Preview/PrvText.txt').includes('\r\n') || !get('Preview/PrvText.txt').includes('\n'), 'preview lines end in CRLF');
      // 참고문헌: its own hanging-indent paragraph shape, only when the document has a list
      const refs = doc.paragraphs.filter((p) => p.kind === 'ref').length;
      assert.equal(/<hh:paraPr id="22" /.test(head), refs > 0, label + ': shape 22 only with a list');
      assert.equal((sec.match(/paraPrIDRef="22"/g) || []).length, refs);
      if (refs) assert.match(head, /<hh:paraPr id="22" [\s\S]*?<hc:intent value="-2000" unit="HWPUNIT"\/><hc:left value="0" unit="HWPUNIT"\/>[\s\S]*?value="160" unit="HWPUNIT"/);
    }
  });
}
