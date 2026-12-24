// 내 원고 (draftmodel.js): links keep their place while the text is edited, footnotes are numbered through the text with
// the app's own citation forms, a kept or imported draft of another shape is refused, and the exported files hold the notes.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const dirs = ['site/shelf', '../1502', '../0608'].map((d) => path.join(here, d)).filter((d) => fs.existsSync(path.join(d, 'draftmodel.js')));
const A = '김서연, "허위사실공표죄의 구성요건", 『형사법연구』 제37권 제2호, 한국형사법학회, 2025, 45-78면.';
const B = '대법원 2021. 2. 25. 선고 2020도12927 판결';
const LEGAL_PAPERS = [A,
  '안요환, "선거관리위원회의 독립성과 정치적 중립성", 『공법연구』 제54집 제1호, 한국공법학회, 2025, 1-35면.',
  '임지봉, "헌법재판과 민주주의", 『헌법학연구』 제31권 제1호, 한국헌법학회, 2025, 41-72면.',
  '김철수, "행정입법의 통제", 『행정법연구』 제75호, 행정법이론실무학회, 2024, 101-134면.',
  '박영도, "입법절차의 헌법적 한계", 『입법학연구』 제21집 제2호, 한국입법학회, 2024, 55-88면.'];

for (const dir of dirs) {
  const name = path.relative(here, dir);
  const load = (f) => import(pathToFileURL(path.join(dir, f)).href);

  test(`${name}: a memo contributes its printed range and source, never its text or a stale page`, async () => {
    const {memoCitations} = await load('sidedraft.js'), m = await load('draftmodel.js');
    const memo = {body:'개인 메모', quote:'선택한 문장', p:3, end:5, y:.3};
    const rd = {N:9, memoReady:true, memos:[memo, {...memo,p:-1}, {...memo,end:9}, {...memo,end:2}],
      citationPage:(start,end)=>({where:(start+100)+'–'+(end+100)+'쪽',printed:true})};
    const found=memoCitations(rd,'paper',A);
    assert.equal(found.length,1);
    assert.equal(found[0].label,memo.body);
    const body=m.addLink(m.block('body','논점'),found[0].source,2);
    assert.equal(body.links[0].pin,'103–105쪽');
    assert.equal(body.links[0].from.page,3);
    assert.equal(body.links[0].from.file,'paper');
    assert.doesNotMatch(JSON.stringify(body),/개인 메모|선택한 문장/);
    // (no printed page known: the picker names the PDF's, the footnote is left without one)
    const [pdf]=memoCitations({...rd,citationPage:()=>({where:'PDF 4–6쪽',printed:false})},'paper',A);
    assert.equal(pdf.where,'PDF 4–6쪽');assert.equal(pdf.source.pin,'');
    assert.equal(memoCitations({...rd,memos:[{...memo,body:''}]},'paper',A)[0].label,memo.quote);   // (a passage alone)
    assert.deepEqual(memoCitations({...rd,memoReady:false},'paper',A),[]);
    assert.deepEqual(memoCitations(rd,'',A),[]);
  });

  test(`${name}: a link keeps its place when the text before, after or around it changes`, async () => {
    const m = await load('draftmodel.js');
    const links = [{ id: 'a', at: 5 }, { id: 'b', at: 10 }];
    assert.deepEqual(m.shiftLinks(links, '0123456789', 'xx0123456789').map((l) => l.at), [7, 12]);       // typed before both
    assert.deepEqual(m.shiftLinks(links, '0123456789', '0123456789 뒤').map((l) => l.at), [5, 10]);       // typed after both
    assert.deepEqual(m.shiftLinks(links, '0123456789', '01234가나다56789').map((l) => l.at), [5, 13]);    // typed at the first one: it stays before
    assert.deepEqual(m.shiftLinks(links, '0123456789', '0189').map((l) => l.at), [2, 4]);                 // the words around the first were cut
    assert.deepEqual(m.shiftLinks(links, '0123456789', '').map((l) => l.at), [0, 0]);
    assert.equal(m.shiftLinks(links, 'same', 'same'), links);
    // like letters: only the caret tells the new one (헌법 put before 헌법[1]; the last of two full stops deleted before a mark)
    const at = (from, to, caret, ...was) => m.setText({ ...m.block('body', from), links: was.map((x) => ({ id: String(x), at: x })) }, to, caret).links.map((l) => l.at);
    assert.deepEqual(at('헌법 제1조', '헌법헌법 제1조', 2, 2, 6), [4, 8]);
    assert.deepEqual(at('헌법 제1조', '헌법헌법 제1조', 4, 2, 6), [2, 8]);
    assert.deepEqual(at('같다.. 다르다', '같다. 다르다', 2, 3, 4), [2, 3]);
    assert.deepEqual(at('가나다', '가라나다', 0, 1, 3), [1, 4], 'a caret that does not fit the change is not used');
    assert.equal(m.oneLine('한 줄\r\n\u0001\n둘째\u0002\t셋째\u2028'), '한 줄 둘째\t셋째 ');
    let b = m.block('body', '선거의 공정은 헌법적 가치이다. 다음 문장.');
    b = m.addLink(b, { cite: A, kind: '논문' }, 16);
    assert.equal(b.links[0].at, 17, 'the mark stands after the full stop');
    b = m.setText(b, '무릇 ' + b.text);
    assert.equal(b.text.slice(0, b.links[0].at), '무릇 선거의 공정은 헌법적 가치이다.');
    assert.equal(m.settle('헌법적 가치이다', 1), 3, 'never inside a word');
    assert.equal(m.addLink(m.block('heading', '제목'), { cite: A }).links.length, 0, 'a heading holds no footnote');
    assert.equal(m.addLink(b, { cite: '  ' }).links.length, 1, 'an empty citation is not a link');
  });

  test(`${name}: the way back is a word, a stretch deleted, a paste or a change of the paragraphs at a time, and forward again`, async () => {
    const m = await load('draftmodel.js'), way = m.steps();
    let d = m.create('가'), t = 0;
    const p = d.blocks[1].id, text = () => d.blocks.find((b) => b.id === p).text;
    const type = (next, at = next.length, kind = 'insertText', mid = false, ms = 200) => { way.typed(d, { id: p, at }, text(), next, kind, mid, t += ms); d = { ...d, blocks: d.blocks.map((b) => (b.id === p ? m.setText(b, next, at) : b)) }; };
    const keys = (s) => { for (const c of s) type(text() + c); };
    const go = (again) => { const s = way.step(d, again); if (s) d = { ...d, title: s.title, blocks: s.blocks }; return s && [text(), s.place.at]; };
    keys('선거의 자유와 ');
    way.mark(d, { id: p, at: 8 }); d = { ...d, blocks: [...d.blocks, m.block('body', '둘째')] };
    keys('평등'); type('선거의 자유와 평', 9, 'deleteContentBackward'); type('선거의 자유와 ', 8, 'deleteContentBackward');
    type('선거의 자유와 붙인 말', 12, 'insertFromPaste');
    assert.deepEqual([go(), go(), go()], [['선거의 자유와 ', 8], ['선거의 자유와 평등', 10], ['선거의 자유와 ', 8]], 'the paste, the stretch deleted, the word');
    assert.equal(d.blocks.length, 3);
    assert.deepEqual(go(), ['선거의 자유와 ', 8]); assert.equal(d.blocks.length, 2, 'the paragraph put in');
    assert.deepEqual([go(), go(), go()], [['선거의 ', 4], ['', 0], null]);
    assert.deepEqual([go(1), go(1), go(1), go(1), go(1), go(1), go(1)], [['선거의 ', 4], ['선거의 자유와 ', 8], ['선거의 자유와 ', 8], ['선거의 자유와 평등', 10], ['선거의 자유와 ', 8], ['선거의 자유와 붙인 말', 12], null]);
    go(); keys('새'); assert.equal(go(1), null, 'typed on: nothing lies ahead any more');
    // the caret put elsewhere, a stretch typed over, another field: each a step of its own
    type('', 0, 'deleteByCut'); keys('가 나다'); type('라가 나다', 1); type('마', 1);
    assert.deepEqual([go(), go(), go()], [['라가 나다', 0], ['가 나다', 0], ['가 ', 2]]);
    way.typed(d, { id: '', at: 2 }, '가', '가라', 'insertText', false, t); d = { ...d, title: '가라' };
    assert.deepEqual(go(), ['가 ', 1]); assert.equal(d.title, '가');
  });

  test(`${name}: a syllable is never cut in two on the way back, put together by a keyboard or taken back and written anew by an iPad's`, async () => {
    const m = await load('draftmodel.js');
    for (const pad of [false, true]) {
      const way = m.steps();
      let d = m.create(''), t = 0;
      const p = d.blocks[1].id, text = () => d.blocks[1].text;
      const type = (next, kind, mid, ms) => { way.typed(d, { id: p, at: next.length }, text(), next, kind, mid, t += ms); d = { ...d, blocks: [d.blocks[0], m.setText(d.blocks[1], next, next.length)] }; };
      const syllable = (...forms) => { const before = text(); forms.forEach((x, i) => {
        if (pad) { if (i) type(before, 'deleteContentBackward', false, 150); type(before + x, 'insertText', false, 2); }
        else type(before + x, 'insertCompositionText', i > 0, 150); }); };
      const back = () => { const s = way.step(d); if (s) d = { ...d, blocks: s.blocks }; return s && text(); };
      syllable('ㅅ', '서', '선'); syllable('ㄱ', '거'); type('선거 ', 'insertText', false, 150); syllable('ㅈ', '제'); syllable('ㄷ', '도');
      assert.equal(text(), '선거 제도');
      assert.deepEqual([back(), back(), back()], ['선거 ', '', null], pad ? 'iPad' : 'composed');
      syllable('ㅈ', '제'); syllable('ㄷ', '도'); type('제', 'deleteContentBackward', false, 400); type('', 'deleteContentBackward', false, 100);
      assert.deepEqual([back(), back()], ['제도', ''], 'letters deleted by the writer come back');
    }
  });

  test(`${name}: two paragraphs made one keep their footnotes at their words, a blank between them; a heading joins only an empty one`, async () => {
    const m = await load('draftmodel.js');
    const a = m.addLink(m.block('body', '기본권이다.'), { cite: A }), b = m.addLink(m.addLink(m.block('body', '그 한계는 법률로 정한다.'), { cite: B }, 5), { cite: A });
    const one = m.joined(a, b);
    assert.deepEqual([one.id, one.text, one.links.map((l) => one.text.slice(0, l.at))], [a.id, '기본권이다. 그 한계는 법률로 정한다.', ['기본권이다.', '기본권이다. 그 한계는', '기본권이다. 그 한계는 법률로 정한다.']]);
    assert.equal(m.joined(m.block('body', '앞 '), m.block('body', '뒤')).text, '앞 뒤');
    assert.equal(m.joined(m.block('body', '앞'), m.block('body')).text, '앞');
    assert.equal(m.joined(m.block('body'), m.block('body', '뒤')).text, '뒤');
    assert.equal(m.joined(m.block('heading', '앞'), m.block('body', '뒤')), null);
    assert.equal(m.joined(m.block('body', '앞'), m.block('heading', '뒤')), null);
    const head = m.block('heading', '머리'), none = m.block('body');
    assert.equal(m.joined(head, none), head, 'an empty paragraph goes (Enter after a subheading taken back)');
    assert.deepEqual(m.joined(none, head), { ...head, id: none.id });
    assert.equal(m.joined(head, m.addLink(none, { cite: A })), null, 'a footnote alone is not nothing');
    assert.equal(m.joined(m.block('body', '가'.repeat(m.LIMITS.text)), m.block('body', '뒤')), null, 'no longer than a paragraph may be');
  });

  test(`${name}: footnotes are numbered in reading order: full first, then 위의 글 and 앞의 글(주 N)`, async () => {
    const m = await load('draftmodel.js');
    const d = m.create('공직선거법 제250조 연구');
    d.blocks[0] = m.setText(d.blocks[0], 'Ⅰ. 서론');
    let p1 = m.setText(d.blocks[1], '첫 문장이다. 둘째 문장이다.');
    p1 = m.addLink(p1, { cite: A, kind: '논문', pin: '52면' }, 7);
    p1 = m.addLink(p1, { cite: A, kind: '논문', pin: '60면' }, p1.text.length);
    let p2 = m.setText(m.block('body'), '판례도 같다. 학설은 나뉜다. 메모.');
    p2 = m.addLink(p2, { cite: B, kind: '판결' }, 7);
    p2 = m.addLink(p2, { cite: A, kind: '논문', pin: '70면' }, 16);
    p2 = m.addLink(p2, { cite: '연구 노트 3쪽', kind: '' }, p2.text.length);
    d.blocks = [d.blocks[0], p1, p2];
    const n = m.notes(d);
    assert.deepEqual(n.map((x) => x.n), [1, 2, 3, 4, 5]);
    assert.match(n[0].text, /^김서연, "허위사실공표죄의 구성요건", 『형사법연구』 제37권 제2호, 한국형사법학회, 2025, 52면\.$/);
    assert.equal(n[1].text, '위의 글, 60면.');
    assert.match(n[2].text, /^대법원 2021\. 2\. 25\. 선고 2020도12927 판결\.?$/);
    assert.equal(n[3].text, '김서연, 앞의 글(주 1), 70면.');
    assert.equal(n[4].text, '연구 노트 3쪽.', 'a line that is no record is kept as written');
    assert.equal(m.works(d).length, 3, 'each work once');
    assert.deepEqual(m.count(d), { chars: 'Ⅰ.서론첫문장이다.둘째문장이다.판례도같다.학설은나뉜다.메모.'.length, notes: 5 });
    const parts = m.pieces(p2, n);
    assert.deepEqual(parts.map((x) => (typeof x === 'string' ? x : x.n)), ['판례도 같다.', 3, ' 학설은 나뉜다.', 4, ' 메모.', 5]);
    const text = m.toText(d);
    assert.match(text, /첫 문장이다\.\[1\] 둘째 문장이다\.\[2\]/);
    assert.match(text, /\n\n각주\n\n\[1\] 김서연, "허위사실공표죄의 구성요건"/, '복사: the notes numbered at the end');
    assert.match(text, /\n\[4\] 김서연, 앞의 글\(주 1\), 70면\./);
    assert.ok(!/참고문헌/.test(text), '복사 is the text and its notes, without the list');
    const html = m.toHtml(d);
    assert.match(html, /<p style="font-family:'함초롬바탕',serif;font-size:10pt;font-weight:400;line-height:160%;text-indent:10pt;/, '기본 원고: 함초롬바탕 10pt, 160%');
    assert.match(html, /<p style="font-family:'함초롬바탕',serif;font-size:9pt;font-weight:400;line-height:130%;[^"]*">\[1\] /, '각주 9pt');
    assert.match(html, /<sup>\[1\]<\/sup>/);
    assert.match(m.toHtml(d, { type: 'court' }), /font-family:'신명조',serif;font-size:11pt/, '헌법논총: 신명조 11pt');
  });

  test(`${name}: the Word and 한글 files of a draft carry its footnotes and the list of references`, async () => {
    const m = await load('draftmodel.js');
    const { docxParts } = await load('docxkit.js');
    const { hwpxParts } = await load('hwpxkit.js');
    const d = m.create('제목 <A&B>');
    d.blocks[1] = m.addLink(m.setText(d.blocks[1], '본문 한 줄.'), { cite: A, kind: '논문', pin: '52면' });
    d.blocks.push(m.addLink(m.setText(m.block('body'), '둘째 줄.'), { cite: B, kind: '판결' }));
    const doc = m.toDoc(d);
    const word = docxParts(doc);
    assert.ok(word['word/footnotes.xml'].includes('허위사실공표죄의 구성요건'));
    assert.equal((word['word/document.xml'].match(/<w:footnoteReference /g) || []).length, 2);
    assert.ok(word['word/document.xml'].includes('참고문헌'));
    assert.ok(word['word/document.xml'].includes('제목 &lt;A&amp;B&gt;'));
    assert.ok(!word['word/document.xml'].includes('\n\n본문'));
    const han = Object.values(hwpxParts(doc)).join('\n');
    assert.equal((han.match(/<hp:footNote /g) || []).length, 2);
    assert.ok(han.includes('2020도12927'));
    assert.equal(doc.paragraphs.filter((p) => p.kind === 'ref').length, 2);
    assert.equal(m.toDoc(d, { list: false }).paragraphs.some((p) => p.kind === 'ref'), false);
  });

  test(`${name}: five legal papers keep native page-bottom footnotes, pinpoints and repeated citations in 한글`, async () => {
    const m = await load('draftmodel.js'), { hwpxParts } = await load('hwpxkit.js');
    const d = m.create('법학 원고 각주 점검');
    d.blocks = LEGAL_PAPERS.map((cite, i) => m.addLink(m.block('body', `논증 ${i + 1}.`), { cite, kind: '논문', pin: `${51 + i * 3}면` }));
    d.blocks.push(m.addLink(m.block('body', '첫 논문을 다시 인용한다.'), { cite: LEGAL_PAPERS[0], kind: '논문', pin: '77면' }));
    const doc = m.toDoc(d), parts = hwpxParts(doc), sec = parts['Contents/section0.xml'];
    assert.equal(doc.notes.length, 6);
    assert.deepEqual(doc.notes.map((n) => n.number), [1, 2, 3, 4, 5, 6]);
    assert.match(doc.notes[5].text, /^김서연, 앞의 글\(주 1\), 77면\.$/);
    assert.equal((sec.match(/<hp:footNote number="\d+"/g) || []).length, 6);
    assert.deepEqual([...sec.matchAll(/<hp:autoNum num="(\d+)" numType="FOOTNOTE">/g)].map((x) => Number(x[1])), [1, 2, 3, 4, 5, 6]);
    assert.match(sec, /<hp:placement place="EACH_COLUMN" beneathText="0"\/>/);
    for (const pin of ['51면', '54면', '57면', '60면', '63면', '77면']) assert.ok(sec.includes(pin), pin);
    assert.equal(doc.paragraphs.filter((p) => p.kind === 'ref').length, 5, '참고문헌은 같은 논문을 한 번만 싣는다');
  });

  test(`${name}: a page typed into a citation, an edition and a law's 호 reach the first footnote and the later ones`, async () => {
    const m = await load('draftmodel.js'), typed = (...cites) => {
      const d = m.create('가');
      d.blocks = cites.map(([cite, pin = '']) => m.addLink(m.block('body', '글.'), { cite, pin, kind: '' }));
      return { notes: m.notes(d).map((n) => n.text), refs: m.toDoc(d).paragraphs.filter((p) => p.kind === 'ref').map((p) => p.runs[0]) };
    };
    const book = '성낙인, 『헌법학』, 제24판, 법문사, 2024';
    const b = typed([book.replace('』,', '』') + ', 107면.'], [book + '.', '108'], [A], [book.replace(', 제24판', '(제24판)') + ', 45, 47면.']);
    assert.deepEqual(b.notes, [book + ', 107면.', '위의 책, 108면.', A, '성낙인, 앞의 책(주 1), 45, 47면.']);
    assert.deepEqual(b.refs, [book + '.', A]);
    assert.deepEqual(typed([A.replace('45-78', '52')], [B], [A.replace('45-78', '60')]).notes, [A.replace('45-78', '52'), B + '.', '김서연, 앞의 글(주 1), 60면.']);
    assert.deepEqual(typed([A], [A]).notes, [A, '위의 글.'], "the paper's own span is no page meant");
    assert.deepEqual(typed(['공직선거법 제250조 제1항', '제2호'], ['연구 노트', '12'], ['연구 노트', '13']).notes, ['공직선거법 제250조 제1항 제2호.', '연구 노트, 12면.', '연구 노트, 13면.']);
    // (every note is closed with one period, whatever it cites; a law's name typed in 「 」 keeps them — the list writes it as before)
    const each = typed(['「행정소송법」 제27조'], ['헌재 2015. 12. 23. 2013헌바68'], [B + '.'], [book + ', 107면'], ['연구 노트.'], ['정말 그런가?'], ['그는 “아니다.”'], ['민법 제750조']);
    assert.deepEqual(each.notes, ['「행정소송법」 제27조.', '헌재 2015. 12. 23. 2013헌바68.', B + '.', book + ', 107면.', '연구 노트.', '정말 그런가?', '그는 “아니다.”', '민법 제750조.']);
    assert.ok(['행정소송법 제27조', '민법 제750조', '헌재 2015. 12. 23. 2013헌바68', B].every((x) => !each.refs.includes(x + '.')), 'the list has no period after a judgment or a law');
  });

  test(`${name}: the open paper's line is a citation the formatter reads, also while its issue is not known`, async () => {
    const { fileCite } = await load('naming.js'), R = await load('refs.js');
    assert.equal(fileCite('김서연_제목', '헌법학연구 제31권 제2호 · 한국헌법학회 · 2025. 6.'), '김서연, "제목", 『헌법학연구』 제31권 제2호, 한국헌법학회, 2025. 6.');
    assert.equal(fileCite('김서연_제목', '저스티스 통권 제150호 · 한국법학원 · 2015. 10.'), '김서연, "제목", 『저스티스』 통권 제150호, 한국법학원, 2015. 10.');
    const open = fileCite('김서연_제목', '헌법학연구 · 한국헌법학회 · 2025. 6. (권호 확인 필요)');
    assert.equal(open, '김서연, "제목", 『헌법학연구』 (권호 확인 필요), 한국헌법학회, 2025. 6.');
    assert.equal(R.full(R.parse(open, 'PDF'), { pin: '12' }), '김서연, "제목", 『헌법학연구』 (권호 확인 필요), 한국헌법학회, 2025, 12면.');
    assert.equal(fileCite('제목만', ''), '제목만');
  });

  test(`${name}: a footnote mark stands after the closing quotation mark, never on the opening one`, async () => {
    const { settle } = await load('draftmodel.js');
    assert.equal(settle('그는 “자유다.” 라고 썼다.', 8), 9);
    assert.equal(settle('〈표 1〉과 같다', 4), 5);
    assert.equal(settle('그는 "자유"를', 3), 3);
  });

  test(`${name}: sixty footnotes come back from both files at their places, with their numbers and words`, async () => {
    const m = await load('draftmodel.js'), { hwpxParts } = await load('hwpxkit.js'), { docxParts } = await load('docxkit.js');
    const src = [...LEGAL_PAPERS, B, '성낙인, 『헌법학』, 제24판, 법문사, 2024.', '배상오·김태환, "自由民主體制의 安全保障에 관한 再省察", 『법학연구』 제5권 제1호, 법학연구소, 1994, 65-101면.'];
    const d = m.create('표현의 자유와 憲法 & <한계>');
    d.blocks = Array.from({ length: 20 }, (_, i) => {
      let b = m.block('body', `憲法 제${i + 1}조의 「공직선거법」. 〈표 ${i + 1}〉은 『헌법학』의 “통설”이다.\t탭 뒤 a < b & c.`);
      for (const [j, at] of [18, b.text.indexOf('\t'), b.text.length].entries()) b = m.addLink(b, { cite: src[(i + j * (i % 3)) % src.length], pin: j ? String(100 + i) : '' }, at);
      return b;
    });
    const notes = m.notes(d), doc = m.toDoc(d);
    assert.equal(notes.length, 60);
    for (const form of [/^위의 글, 1\d\d면\.$/, /^위의 책/, /^배상오·김태환, 앞의 글\(주 \d+\), 1\d\d면\.$/]) assert.ok(notes.some((n) => form.test(n.text)), String(form));
    const plain = (x) => x.replace(/<(?:hp|w):tab[ /][^>]*>/g, '\t').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
    const want = d.blocks.map((b) => m.pieces(b, notes).map((p) => (typeof p === 'string' ? p : `[${p.n}|${p.text}]`)).join(''));
    const sec = hwpxParts(doc)['Contents/section0.xml'];
    assert.doesNotMatch(sec, /\t/, 'a tab is written as the element 한글 reads');
    const han = sec.replace(/<hp:footNote number="(\d+)"[^]*?<\/hp:footNote>/g, (x, n) => `[${n}|${plain(x).trim()}]`).split('</hp:p>').map(plain);
    const word = docxParts(doc), ids = {};
    assert.doesNotMatch(word['word/document.xml'], /\t/);
    for (const x of word['word/footnotes.xml'].matchAll(/<w:footnote (?:[^>]* )?w:id="(\d+)"[^>]*>([^]*?)<\/w:footnote>/g)) ids[x[1]] = plain(x[2]).trim();
    const doc1 = word['word/document.xml'].replace(/<w:footnoteReference [^>]*w:id="(\d+)"[^>]*>/g, (x, n) => `[${n}|${ids[n]}]`).split('</w:p>').map(plain);
    for (const got of [han, doc1]) {
      assert.deepEqual(got.slice(1, 21), want);
      assert.deepEqual(got.slice(21, 22 + src.length), ['참고문헌', ...doc.paragraphs.filter((p) => p.kind === 'ref').map((p) => p.runs[0])]);
    }
  });

  test(`${name}: broken characters, emoji, a paragraph of notes only and an empty one leave whole files with the same words`, async () => {
    const m = await load('draftmodel.js'), { hwpxParts } = await load('hwpxkit.js'), { docxParts } = await load('docxkit.js');
    const d = m.create('@title@ $& <&>\ud83d');
    d.blocks = [m.addLink(m.block('body', '😀 ]]> &amp; \udc00끝\ufffe\u0003'), { cite: '메모 <b>\u0001 😀\ud83d' }), { ...m.block('body'), links: [m.link({ cite: B })] }, m.block('body', ' \t ')];
    const doc = m.toDoc(d), text = (x) => x.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
    assert.deepEqual(doc.paragraphs.slice(0, 3).map((p) => p.runs.map((r) => r.text ?? r)), [['@title@ $& <&>'], ['😀 ]]> &amp; 끝', '메모 <b> 😀.'], [B + '.']]);
    const h = hwpxParts(doc), w = docxParts(doc);
    for (const x of [...Object.values(h), ...Object.values(w)]) assert.ok(x.isWellFormed() && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/.test(x));
    assert.ok(text(h['Contents/content.hpf']).includes('@title@ $& <&>'));
    for (const x of [text(h['Contents/section0.xml']), text(w['word/document.xml']) + text(w['word/footnotes.xml'])]) for (const s of ['😀 ]]> &amp; 끝', ' 메모 <b> 😀.', ' ' + B + '.']) assert.ok(x.includes(s), s);
  });

  test(`${name}: a backup comes back whole, never overwrites, and a file of another shape is refused`, async () => {
    const m = await load('draftmodel.js');
    const d = m.create('가');
    d.blocks[1] = m.addLink(m.setText(d.blocks[1], '본문.'), { cite: A, kind: '논문', from: { type: 'mark', file: 'f1', page: 3, ref: 'm9' } });
    const file = m.exportFile([{ ...d, rev: 'r1', at: 5 }], '1502', 1);
    const back = m.parseFile(file, '1502');
    assert.equal(back.length, 1);
    assert.deepEqual(back[0].blocks, d.blocks);
    assert.equal(back[0].rev, '', 'a revision token belongs to the device that wrote it');
    assert.deepEqual(back[0].blocks[1].links[0].from, { type: 'mark', file: 'f1', page: 3, ref: 'm9' });
    assert.throws(() => m.parseFile(file, '0608'), /다른 연구실/);
    assert.throws(() => m.parseFile('{"format":"0128-reading-memos","version":1}', '1502'), /원고 백업 파일이 아닙니다/);
    assert.throws(() => m.parseFile('not json', '1502'), /원고 백업 파일이 아닙니다/);
    const bad = JSON.parse(file); bad.drafts[0].blocks[0].kind = 'script';
    assert.throws(() => m.parseFile(JSON.stringify(bad), '1502'), /읽을 수 없는/);
    const long = JSON.parse(file); long.drafts[0].blocks[1].text = 'x'.repeat(m.LIMITS.text + 1);
    assert.throws(() => m.parseFile(JSON.stringify(long), '1502'), /읽을 수 없는/);
    assert.equal(m.check({ ...d, v: 2 }), null);
    assert.equal(m.check(null), null);
    const far = m.check({ ...d, blocks: [{ id: 'x', kind: 'body', text: '짧다', links: [{ cite: A, at: 99 }] }] });
    assert.equal(far.blocks[0].links[0].at, 2, 'a mark past the end is brought to the end');
    assert.equal(m.check({ ...d, blocks: [{ id: 'x', kind: 'body', text: '줄\n바꿈', links: [] }] }).blocks[0].text, '줄 바꿈');

    assert.deepEqual(m.merge([d], back), [], 'the same draft is not added twice');
    const other = { ...back[0], blocks: [m.setText(back[0].blocks[0], '다른 말'), back[0].blocks[1]] };
    const add = m.merge([d], [other], () => 'new-id');
    assert.equal(add.length, 1);
    assert.equal(add[0].id, 'new-id');
    assert.match(add[0].title, /\(가져옴\)$/);
    assert.deepEqual(m.merge([d, add[0]], [other], () => 'again'), [], 'and not a second copy of the copy');
    assert.equal(m.merge([], back).length, 1);
    assert.notEqual(m.keyOf('1502', 'a'), m.keyOf('0608', 'a'));
    assert.ok(m.keyOf('1502', 'a').startsWith(m.prefix('1502')));
    assert.ok(!m.keyOf('15021', 'a').startsWith(m.prefix('1502')));
  });

  test(`${name}: a draft is kept per room, and a record another tab changed is not overwritten`, async () => {
    const m = await load('draftmodel.js'), sd = await load('drafts.js');
    const kv = new Map();
    const store = { get: async (s, k) => kv.get(k), put: async (s, k, v) => { kv.set(k, structuredClone(v)); }, swap: async (s, k, rev, v, more = []) => { if ((kv.get(k)?.rev || '') !== rev) return false; for (const [a, b] of [[k, v], ...more]) b ? kv.set(a, structuredClone(b)) : kv.delete(a); return true; }, entries: async (s, p) => [...kv.entries()].filter(([k]) => k.startsWith(p)) };
    kv.set('evidence:v1:["1502","x"]', { cite: 'other' });
    kv.set(m.keyOf('1502', 'broken'), { v: 1, id: 'broken', blocks: 'no' });
    const d = m.create('가');
    const first = await sd.write(store, '1502', d, 10);
    assert.ok(first.rev && first.at === 10);
    await assert.rejects(sd.write(store, '1502', { ...d, title: '옛 창' }, 11), (e) => e.conflict === true && /다른 곳/.test(e.message));
    const second = await sd.write(store, '1502', { ...first, title: '나' }, 12);
    assert.notEqual(second.rev, first.rev);
    await sd.write(store, '0608', m.create('다른 방'), 13);
    const all = await sd.readAll(store, '1502');
    assert.deepEqual(all.map((x) => x.title), ['나'], 'only this room, and only records of the right shape');
    assert.ok(kv.has(m.keyOf('1502', 'broken')), 'a damaged record is left as it is');
    assert.equal(await sd.remove(store, '1502', first), false, 'nor is one changed meanwhile deleted');
    await sd.remove(store, '1502', second);
    await assert.rejects(sd.write(store, '1502', second), (e) => e.conflict === true, 'nor a deleted one written back');
    assert.equal((await sd.readAll(store, '1502')).length, 0);
    assert.equal((await load('naming.js')).fileCite('김서연_허위사실공표죄의 구성요건', '형사법연구 37(2) · 한국형사법학회 · 2025'), '김서연, "허위사실공표죄의 구성요건", 형사법연구 37(2), 한국형사법학회, 2025');
    assert.equal((await load('naming.js')).fileCite('제목만', ''), '제목만');
    const c = sd.copyOf({ ...second, title: '가'.repeat(120) });
    assert.ok(c.title.endsWith(' (충돌 사본)') && c.title.length === 120 && c.id !== second.id && !c.rev);
    assert.equal(sd.copyOf(c).title, c.title);
    for (const f of ['draftmodel.js', 'drafts.js', 'sidedraft.js']) assert.ok(!/manuscript/i.test(fs.readFileSync(path.join(dir, f), 'utf8')), f + ' must pass the sync guard');
  });
}
