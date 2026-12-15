import {test} from 'node:test';
import assert from 'node:assert/strict';

for (const dir of ['site/shelf','../1502','../0608']) {
  const A=await import(new URL(dir+'/analyze.js',import.meta.url));
  const {Reader}=await import(new URL(dir+'/reader.js',import.meta.url));
  function run(lines,{ref='12)',y=705,folio=true,indent=0,repeat=false}={}) {
    const item=(s,x,y,h,w)=>({s,x,y,h,w,f:'Test'});
    const items=Array.from({length:14},(_,n)=>item('기본권의 보장과 행정입법',50,140+22*n,14,180));
    if(ref)items.push(item(ref,231,134,8,15));
    if(repeat)items.push(item(repeat===true ? ref : repeat,231,156,8,15));
    lines.forEach((s,i)=>items.push(item(s,50+(i?indent:0),y+15*i,10,160)));
    if(folio)items.push(item('— 108 —',240,775,10,50));
    const page={n:0,W:550,H:800,items},stats=A.docStats([page]);
    const rd=Object.assign(Object.create(Reader.prototype),{A,stats});
    const note=rd.localFoot({items:page},235,132,2);
    const search=A.pageText(page,stats);
    const parts=A.pageTextParts(page,stats).map(([k,a,b])=>items[k].s.slice(a,b)).join('');
    assert.equal(parts.replace(/\s/g,''),search.replace(/\s/g,''));
    assert.ok(!search.includes('108'));
    const notes=A.flow([page],stats).pages[0].blocks.filter(b=>b.t==='note').map(b=>b.no);
    return {text:note?.text,search,notes};
  }
  test(dir+' one low note stays tappable, searchable and in reading view',()=>{
    for(const folio of [true,false])for(const [ref,prefix] of [
      ['12)','12)'],['12','12.'],['12）','12）'],['12)','12 )'],
      ['12)','１２）'],['(12)','(12)'],['[12]','[12]']
    ]) {
      const {text,search,notes}=run([prefix+' 헌재 결정 참조.'],{ref,folio});
      assert.equal(text,'헌재 결정 참조.',prefix);
      assert.ok(search.includes(prefix+' 헌재 결정 참조.'));
      assert.deepEqual(notes,[12]);
    }
  });
  test(dir+' preserve the following note and only attach indented statutory citations',()=>{
    const both=run(['12) 대법원 판결.','13） 헌재 결정.']);
    assert.equal(both.text,'대법원 판결.');
    assert.deepEqual(both.notes,[12,13]);
    for(const ref of ['§ 1983','§§ 121, 123','¶ 13','¶¶ 7–9']){
      const z=run(['12) See',ref+' (2018).','See also Doe.'],{indent:16,y:600});
      assert.equal(z.text,'See '+ref+' (2018). See also Doe.');
      assert.deepEqual(z.notes,[12]);
    }
    for(const sym of ['* Corresponding author.','§ Dedicated to students.','¶ Editor.']){
      assert.equal(run(['12) See Doe.',sym],{indent:16}).text,'See Doe.');
    }
    assert.equal(run(['12) See Doe.','§ 2. Separate annotation.']).text,'See Doe.');
  });
  test(dir+' protect citation years and indented judgment paragraphs',()=>{
    for (const tail of ['(2023) 123 Law Review 101.','[2023] UKSC 1.']) {
      const z=run(['12) Smith,',tail,'13) Doe.'],{y:610});
      assert.equal(z.text,'Smith, '+tail);
      assert.deepEqual(z.notes,[12,13]);
    }
    for(const tail of ['[13] Judgment of the Court','(13) 판단의 이유']){
      const z=run(['12) 참조',tail],{indent:18,y:610});
      assert.equal(z.text,'참조 '+tail);
      assert.deepEqual(z.notes,[12]);
    }
    const separate=run(['12) 판결.','[13] 다른 판결.'],{indent:18,y:610,repeat:'13'});
    assert.deepEqual(separate.notes,[12,13]);
    assert.equal(separate.text,undefined);
    assert.equal(run(['[2023] UKSC 1.'],{ref:'[2023]'}).text,undefined);
  });
  test(dir+' do not turn folios, unrelated footers or duplicate numbers into links',()=>{
    for(const line of ['12','Page 12','12 Law Review 2025','13) 다른 결정.']){
      assert.equal(run([line]).text,undefined);
    }
    assert.equal(run(['12) 다른 결정.'],{ref:''}).text,undefined);
    assert.equal(run(['12) 다른 결정.'],{repeat:true}).text,undefined);
    for(const tail of ['12） 결정.','[12] 결정.','12. 결정.']){
      assert.equal(run(['12) 판결.',tail]).text,undefined);
    }
    assert.equal(run(['12) 판결.','13. 결정.']).text,undefined);
  });
}
