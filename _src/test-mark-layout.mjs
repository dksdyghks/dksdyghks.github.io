import {test} from 'node:test';
import assert from 'node:assert/strict';
for (const room of ['1502','0608']) {
  const {buildAnnotatedPdf} = await import('../'+room+'/annot.js');
  const {PDFDocument, PDFName, PDFHexString, degrees} =
    await import('../'+room+'/vendor/pdf-lib-1.17.1/pdf-lib.esm.min.js');
  const name = key => PDFName.of(key);
  const mark = (p,rects) => ({id:'n'+p,p,rects,kind:p%2?'ul':'hl',text:'판례 '+p,color:'#2F6FEB'});
  const entries = page => page.node.lookup(name('Annots')).asArray().map(ref => page.node.context.lookup(ref));

  test(room+' highlights respect the visible gap between columns after crop and rotation',async()=>{
    const doc = await PDFDocument.create(), marks=[];
    for(const rotation of [0,90,180,270]) {
      const page=doc.addPage([500,920]);
      page.setCropBox(25,30,400,800);
      page.setRotation(degrees(rotation));
      const [w,h] = rotation%180 ? [800,400] : [400,800];
      // A 4pt word gap joins, an 8pt gutter stays clear on a 12pt line.
      const rects=[[30,30,80,12],[114,30,80,12],[202,30,80,12]].map(([x,y,a,b])=>[x/w,y/h,a/w,b/h]);
      marks.push(mark(marks.length,rects));
    }
    const out = await PDFDocument.load(await buildAnnotatedPdf(await doc.save(),marks));
    const annots=out.getPages().map(p=>entries(p)[0]);
    assert.deepEqual(annots.map(a=>a.lookup(name('QuadPoints')).size()/8), [2,2,2,2]);
    const expected = [[55,800,219,800],[55,60,55,224],[395,60,231,60],[395,800,395,636]];
    annots.forEach((a,i)=>{
      assert.deepEqual(a.lookup(name('QuadPoints')).asArray().slice(0,4).map(v=>v.asNumber()),expected[i]);
      assert.deepEqual(a.lookup(name('C')).asArray().map(v=>v.asNumber()),[.184,.435,.922]);
      assert.equal(a.lookup(name('Subtype')),name(i%2?'Underline':'Highlight'));
    });
  });

  test(room+' adding a mark never changes another page sharing the annotation list',async()=>{
    const doc=await PDFDocument.create(), ctx=doc.context;
    const ext=ctx.register(ctx.obj({Type:'Annot',Subtype:'Text',Rect:[1,2,12,14],Contents:PDFHexString.fromText('참고')}));
    const list=ctx.register(ctx.obj([ext]));
    for(let i=0;i<3;i++) doc.addPage([400,700]).node.set(name('Annots'),list);
    const first=await buildAnnotatedPdf(await doc.save(),[0,2].map(i=>mark(i,[[.1,.1,.5,.02]])));
    const second=await buildAnnotatedPdf(first,[{...mark(0,[[.1,.2,.5,.02]]),text:'수정'}]);
    const out=await PDFDocument.load(second);
    assert.deepEqual(out.getPages().map(p=>entries(p).map(a=>a.lookup(name('Contents')).decodeText())),
      [['참고','수정'],['참고'],['참고','판례 2']]);
  });
}
