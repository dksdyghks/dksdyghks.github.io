// Exercise the actual authoring/export modules in both rooms and in source.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

function unpack(blob,crc32) {
  const entries = new Map();
  let at = 0;
  while (blob.readUInt32LE(at) === 0x04034b50) {
    assert.equal(blob.readUInt16LE(at+8),0);
    const len = blob.readUInt32LE(at+18);
    const nameEnd = at+30+blob.readUInt16LE(at+26);
    const name = blob.toString('utf8',at+30,nameEnd);
    const start = nameEnd+blob.readUInt16LE(at+28);
    const bytes = blob.subarray(start,start+len);
    assert.equal(crc32(bytes) >>> 0,blob.readUInt32LE(at+14));
    assert.ok(!entries.has(name));
    entries.set(name,bytes.toString());
    at = start+len;
  }
  assert.equal(blob.readUInt32LE(at),0x02014b50);
  return entries;
}

for (const dir of ['site/shelf/','../1502/','../0608/']) {
  const file = name => new URL(dir+name,import.meta.url);
  const {compose,check,formatted,plain,formats,styleOf} = await import(file('manuscript-model.js'));
  const {hwpx} = await import(file('manuscript-hwpx.js'));
  const {crc32} = await import(file('zipkit.js'));
  const draft = {
    title:'본문 & 각주',body:'## 논점\n판결〔주2〕과 결정〔주1〕\n반복〔주2〕',
    notes:{1:'법원 <script>',2:'헌법재판소\n판례집'},style:formats.court
  };

  test(dir+' one reading order for preview, Log and clipboard',()=>{
    const doc = compose(draft);
    assert.equal(doc.issue,'');
    assert.deepEqual(doc.notes.map(n=>n.id),['2','1','2']);
    assert.match(plain(doc),/^본문 & 각주\n논점\n판결\[1\]과 결정\[2\]/);
    assert.ok(plain(doc,true).startsWith('## 논점'));
    assert.ok(plain(doc,true).includes('## 각주\n\n[1] 헌법재판소'));
    assert.equal((formatted(doc).match(/<sup>/g)||[]).length,3);
    assert.ok(formatted(doc).includes('법원 &lt;script&gt;'));
    assert.ok(!formatted(doc).includes('<script>'));
  });

  test(dir+' no silent deletion of disconnected, blank or unresolved notes',()=>{
    for (const body of ['','본문','〔주2〕','〔주1〕〔주2〕〔주3〕']) {
      const doc = compose({...draft,body});
      assert.throws(()=>check(doc));
      assert.throws(()=>hwpx(doc));
    }
    assert.throws(()=>check(compose({...draft,notes:{1:' ',2:'내용'}})));
    assert.equal(compose({...draft,body:'일반 원고 [1]',notes:{}}).notes.length,0);
  });

  test(dir+' custom styles constrain CSS and preserve Korean faces',()=>{
    const style = styleOf({...formats.unification,font:'바탕',body:10.5});
    assert.equal(style.font,'바탕');
    assert.equal(style.hanging,12);
    const rich = formatted(compose({...draft,style}));
    assert.ok(rich.includes('font-size:10.5pt'));
    assert.ok(rich.includes('font-size:9pt'));
    assert.ok(!formatted(compose({...draft,style:{font:'a";style="color:red'}})).includes('color:red'));
    assert.equal(styleOf({body:9999}).body,formats.basic.body);
  });

  test(dir+' HWPX has uncompressed first MIME part, styled runs and native footnotes',async()=>{
    const doc = compose(draft);
    const bytes = Buffer.from(await hwpx(doc).arrayBuffer());
    assert.ok(bytes.toString('utf8',38,57).startsWith('application/hwp+zip'));
    const files = unpack(bytes,crc32);
    assert.equal(files.get('mimetype'),'application/hwp+zip');
    const section = files.get('Contents/section0.xml');
    const header = files.get('Contents/header.xml');
    assert.ok(header.includes('face="신명조"'));
    assert.ok(header.includes('height="1100"') && header.includes('height="800"'));
    assert.ok(!header.match(/@\w+@/));
    assert.ok(section.includes('법원 &lt;script&gt;'));
    assert.ok(section.includes('헌법재판소<hp:lineBreak/>판례집'));
    assert.deepEqual([...section.matchAll(/<hp:footNote number="(\d+)"/g)].map(m=>m[1]),['1','2','3']);
    assert.equal((section.match(/numType="FOOTNOTE"/g)||[]).length,3);
    assert.equal((section.match(/〔주/g)||[]).length,0);
    assert.ok(files.get('Contents/content.hpf').includes('본문 &amp; 각주'));
    assert.ok(!files.get('Preview/PrvText.txt').includes('〔주'));
  });

  test(dir+' long Korean manuscripts retain the last note',()=>{
    const body = ('평등원칙에 관한 검토. '.repeat(20)+'〔주1〕\n').repeat(1000);
    const doc = compose({...draft,body,notes:{1:'판례집'}});
    assert.equal(doc.notes.length,1000);
    assert.ok(plain(doc).endsWith('[1000] 판례집'));
  });

  if (dir.startsWith('..')) test(dir+' offline imports match published contents',()=>{
    const html = readFileSync(file('index.html'),'utf8');
    const map = JSON.parse(html.match(/<script type="importmap">([^<]+)</)[1]).imports;
    const shared = html.match(/data-shared-v="([^"]+)"/)[1];
    for (const name of ['manuscript','manuscript-model','manuscript-hwpx','zipkit']) {
      const hash = createHash('sha256').update(readFileSync(file(name+'.js'))).digest('hex').slice(0,10);
      assert.equal(map['./'+name+'.js?v='+shared],'./'+name+'.js?v='+hash);
    }
  });
}
