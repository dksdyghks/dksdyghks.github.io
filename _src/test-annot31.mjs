// Export a marked copy, reopen it, and attempt to replace its annotations.
// Check the real PDF objects, including rounded coordinates on a rotated crop.
import { test } from 'node:test';
import assert from 'node:assert/strict';

for (const room of ['1502','0608']) {
  const {buildAnnotatedPdf} = await import('../'+room+'/annot.js');
  const {PDFDocument,PDFName,degrees} = await import('../'+room+'/vendor/pdf-lib-1.17.1/pdf-lib.esm.min.js');
  const original = {id:'kept',p:0,kind:'hl',text:'기존 표시',rects:[[.3,.4,.3,.05]]};
  const entry = async bytes => {
    const doc=await PDFDocument.load(bytes);
    const a=doc.getPage(0).node.lookup(PDFName.of('Annots'));
    return a.asArray().map((_,i)=>{
      const mark=a.lookup(i);
      return [mark.lookup(PDFName.of('Contents')).decodeText(),
        mark.lookup(PDFName.of('QuadPoints')).asArray().map(v=>v.asNumber())];
    });
  };
  for (const rotation of [0,90,180,270]) test(room+' preserves saved ink when all replacement rectangles are invalid at '+rotation+' degrees', async()=>{
    const d=await PDFDocument.create();
    const page=d.addPage([500,760]);
    page.setCropBox(10,50,470,690);
    page.setRotation(degrees(rotation));
    const before=await buildAnnotatedPdf(await d.save(),[original]);
    const expected=await entry(before);
    for (const rects of [
      [[null,.2,.3,.05],[.2,' ',.3,.05],[false,.3,.3,.05],[[],.3,.3,.05]],
      [[.3,.4,1e-10,.03],[.3,.4,.02,1e-10],[1-1e-10,.3,.1,.02]]
    ]) {
      const out=await buildAnnotatedPdf(before,[{...original,text:'교체 실패',rects}]);
      assert.deepEqual(await entry(out),expected);
    }
    // Actual zero and legacy numeric strings are valid coordinates. An
    // invalid later sample must not erase a valid edit in the same batch.
    const edit={...original,text:'최종 표시',rects:[['0',0,'.1','.02']]};
    const out=await buildAnnotatedPdf(before,[edit,{...original,rects:[[null,.2,.1,.02]]}]);
    assert.deepEqual(await entry(out),await entry(await buildAnnotatedPdf(before,[edit])));
    assert.equal((await entry(out))[0][0],edit.text);
  });
}
