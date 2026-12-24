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
    const notes=A.footnotes(page,stats).notes.map(n=>n.no);
    return {text:note?.text,search,notes};
  }
  test(dir+' one low note stays tappable and searchable',()=>{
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
  test(dir+' two columns stay two with the page number or the running head between them',()=>{
    const item=(s,x,y,h,w)=>({s,x,y,h,w,f:'Test'});
    const body=[];
    for(let i=0;i<26;i++)body.push(item('왼쪽 단의 본문 '+i+'번째 줄',56,90+16*i,9.5,222),item('오른쪽 단의 본문 '+i+'번째 줄',315,90+16*i,9.5,222));
    body.push(item('7)',250,342,5.7,8),item('8)',510,342,5.7,8),
      item('7) 왼쪽 각주의 출처.',56,700,7.6,200),item('8) 오른쪽 각주의 출처.',315,700,7.6,200));
    const stats=A.docStats([{n:0,W:595,H:842,items:body}]);
    for(const extra of [[],[item('233',291,796,8,13)],[item('- 233 -',282,790,9.5,30)],[item('공법연구 제52집',262,56,8.5,70)]]) {
      const page={n:0,W:595,H:842,items:[...body,...extra]};
      const text=A.pageText(page,stats);
      assert.match(text,/왼쪽 단의 본문 3번째 줄 왼쪽 단의 본문 4번째 줄/);
      assert.doesNotMatch(text,/233|공법연구/);
      assert.deepEqual(A.footnotes(page,stats).notes.map(n=>[n.no,n.text]),[[7,'왼쪽 각주의 출처.'],[8,'오른쪽 각주의 출처.']]);
    }
  });
  test(dir+' columns broken by a heading, a passage or notes across the page are read above it, then it, then below',()=>{
    const item=(s,x,y,h,w)=>({s,x,y,h,w,f:'Test'});
    const row=(i,y)=>[item('왼쪽 단의 본문 '+i+'번째 줄',56,y,9.5,222),item('오른쪽 단의 본문 '+i+'번째 줄',315,y,9.5,222)];
    const rows=(a,b,y)=>Array.from({length:b-a},(_,i)=>row(a+i,y+16*i)).flat();
    const plain={n:1,W:595,H:842,items:rows(0,36,90)}, stats=A.docStats([plain]);
    const across=(a,b,y)=>Array.from({length:b-a},(_,i)=>['전체 폭의','문단이','두 단을','가로지르는','글 '+(a+i)+'째 줄'].map((s,k)=>item(s,56+97*k,y+16*i,9.5,93))).flat();
    const read=items=>{const p={n:0,W:595,H:842,items},t=A.pageText(p,stats),sq=s=>s.replace(/\s/g,'');
      assert.equal(sq(A.pageTextParts(p,stats).map(([k,a,b])=>items[k].s.slice(a,b)).join('')),sq(t));assert.ok(A.twoColumns(p,stats));return t.replace(/\s+/g,' ');};
    const heading=read([...rows(0,15,90),item('Ⅱ. 규범통제의 한계',240,345,9.5,115),...rows(15,33,375)]);
    assert.match(heading,/왼쪽 단의 본문 14번째 줄 오른쪽 단의 본문 0번째 줄/);
    assert.match(heading,/오른쪽 단의 본문 14번째 줄 Ⅱ. 규범통제의 한계 왼쪽 단의 본문 15번째 줄 왼쪽/);
    const passage=read([...rows(0,14,90),...across(0,8,320),...rows(14,30,460)]);
    assert.match(passage,/오른쪽 단의 본문 13번째 줄 전체 폭의 문단이 두 단을 가로지르는 글 0째 줄 전체 폭의/);
    assert.match(passage,/글 7째 줄 왼쪽 단의 본문 14번째 줄 왼쪽/);
    // notes over the whole width, called from either column
    const page={n:0,W:595,H:842,items:[...rows(0,32,90),item('7)',250,150,5.7,8),item('8)',510,250,5.7,8),
      ...['7) 왼쪽 단에서 부른 각주의 출처가','두 단 아래 온 폭에 놓인다.'].map((s,i)=>item(s,56+240*i,700,7.6,232)),item('8) 오른쪽 단에서 부른 각주.',56,714,7.6,400)]};
    assert.match(A.pageText(page,stats),/\n\n7\) 왼쪽 단에서 부른 각주의 출처가 두 단 아래 온 폭에 놓인다\.\n8\) 오른쪽/);
    assert.deepEqual(A.footnotes(page,stats).refs.map(x=>x.no),[7,8]);
    // one column stays one: prose, and prose with a table of short cells
    assert.ok(!A.twoColumns({n:0,W:595,H:842,items:across(0,36,90)},stats));
    assert.ok(!A.twoColumns({n:0,W:595,H:842,items:[...across(0,22,90),...Array.from({length:12},(_,i)=>[item('20'+(10+i)+'년',56,450+16*i,9.5,60),item(i+'건',400,450+16*i,9.5,30)]).flat()]},stats));
  });
}
