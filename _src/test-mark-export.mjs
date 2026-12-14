import {test} from 'node:test';
import assert from 'node:assert/strict';

for (const room of ['1502','0608']) {
  const {buildAnnotatedPdf} = await import('../'+room+'/annot.js');
  const {PDFDocument, PDFName, PDFHexString, degrees} =
    await import('../'+room+'/vendor/pdf-lib-1.17.1/pdf-lib.esm.min.js');
  const name = k => PDFName.of(k);
  const mark = (p,id,text) => ({p,id,text,kind:'hl',color:'#FFE461',rects:[[.1,.2,.4,.05]]});
  async function original() {
    const doc = await PDFDocument.create();
    for (const angle of [0,90,180,270]) {
      const page = doc.addPage([420,630]);
      page.setCropBox(30,50,320,490);
      page.setRotation(degrees(angle));
    }
    const other = doc.context.obj({Type:'Annot',Subtype:'Text',Rect:[80,80,100,100],
      NM:PDFHexString.fromText('external:case'),Contents:PDFHexString.fromText('외부 주석')});
    doc.getPage(0).node.set(name('Annots'),doc.context.obj([doc.context.register(other)]));
    return buildAnnotatedPdf(await doc.save(),[0,1,2,3].map(p=>mark(p,'case'+p,'판례 '+p)));
  }
  async function read(bytes) {
    const doc = await PDFDocument.load(bytes);
    return doc.getPages().map(page => {
      const list = page.node.lookup(name('Annots'));
      return (list?.asArray() || []).map(ref => {
        const a = doc.context.lookup(ref);
        return {id:a.lookup(name('NM')).decodeText(), text:a.lookup(name('Contents')).decodeText(),
          corner:a.lookup(name('QuadPoints'))?.asArray().slice(0,2).map(v=>v.asNumber())};
      });
    });
  }
  test(room+' a newly marked copy retains embedded marks on cropped and rotated pages',async()=>{
    const first = await original(), before = await read(first);
    assert.deepEqual(before.map(list=>list.at(-1).corner),[[62,442],[94,99],[318,148],[286,491]]);
    const next = {...mark(1,'new','행정처분'),kind:'ul',rects:[[.1,.5,.4,.05]]};
    const second = await buildAnnotatedPdf(first,[next]);
    const after = await read(second);
    assert.equal(after[1].at(-1).text,'행정처분');
    assert.deepEqual(after.map(list=>list.filter(a=>a.id!=='seojae:new')),before);
  });
  test(room+' only a valid replacement on the same page supersedes a mark',async()=>{
    const first = await original();
    const update = mark(0,'case0','정정');
    const second = await buildAnnotatedPdf(first,[
      update,mark(1,'case2','다른 쪽'),{...mark(3,'case3','무효'),rects:[[.2,.2,0,.1]]}
    ]);
    const third = await buildAnnotatedPdf(second,[update]);
    for (const bytes of [second,third]) {
      assert.deepEqual((await read(bytes)).map(list=>list.map(a=>a.text).sort()),
        [['외부 주석','정정'],['다른 쪽','판례 1'],['판례 2'],['판례 3']]);
    }
  });
}
