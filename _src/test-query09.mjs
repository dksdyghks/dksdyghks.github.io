import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

for (const room of ['1502','0608','_src/site/shelf']) {
  const path = new URL('../'+room+'/kciq.js',import.meta.url);
  const code = readFileSync(path,'utf8').replace(/^import .*$/gm,'').replace(/^export /gm,'')
    .replaceAll('import.meta.url',JSON.stringify(path.href));
  // The live catalogue rotates. Keep this test independent of its coverage.
  const title='감사원 내 기관의 권한과 의사결정절차', refs='정문식 공법연구';
  const papers=[
    ['ART003058831','2024',title],['B','2026',title],
    ['C','2025','법치국가원칙과 행정법의 발전 -법률유보와 의회유보'],
    ['D','2024','선거쟁송의 본질과 심사 기준 -대법원 판례의 검토 -']
  ];
  const fields=Buffer.alloc(7*papers.length);
  papers.forEach(([,y],i)=>fields.writeUInt16LE(Number(y)*13+2,i*7+2));
  const v='test';
  const files={
    'v.json':{v,n:papers.length,group:1,block:512,journals:[['공법연구','학회',papers.length]]},
    'm0.json':{v,data:papers.map(([id,y,t])=>[id,'',0,y+'02','','','','','','','','정문식',t,'2024'].join('\t')).join('\n')},
    'fields.json':{v,data:fields.toString('base64')}
  };
  let requests=0;
  const fetch=async u=>{
    const file=u.pathname.split('/').pop();
    assert.ok(files[file],file);
    requests++;
    return {ok:true,json:async()=>files[file]};
  };
  const store={get:async()=>null,keys:async()=>[],put:async()=>{}};
  const {paperFilter,search}=Function('store','fetch','navigator',code+';return {paperFilter,search}')(store,fetch,{onLine:true});
  const p=await import(new URL('pfind.js',path));
  test(room+' match publication dates on metadata and count the filtered set before paging',async()=>{
    for(const q of [refs+' 2024',refs+' (2024)',refs+' AND 2024년','"'+title+'" '+refs+' 2024',title+' '+refs+' 연도:2024']){
      const result=await search(q,{size:1,facets:true});
      assert.ok(result.rows.every(x=>x.y==='2024'));
      assert.equal(result.jFacet.reduce((n,x)=>n+x[1],0),result.total);
      assert.ok((await search(q,{size:500})).rows.some(x=>x.id==='ART003058831'));
    }
    const n=requests;
    assert.ok(!(await search('"'+title+'" '+refs+' 2025')).rows.some(x=>x.id==='ART003058831'));
    assert.equal(requests,n);
  });
  test(room+' the same year constraint applies to other catalogues and cannot consume a date inside a title or legal citation',()=>{
    const q='"'+title+'" '+refs+' 2024', f=p.feed(q,'ARTICLE'), v=p.view(f,'rel','',[]);
    for(const y of ['2024','2026','']) {
      const row={t:title,a:['정문식'],journal:'공법연구',y,ab:'2024'};
      assert.equal(v.keep(row),y==='2024');
    }
    assert.equal(v.relax(),false);
    assert.equal(paperFilter('헌법 2024'),null);
    assert.equal(paperFilter('2024헌나8'),null);
    assert.equal(paperFilter('"2024년 선거"').match({t:'2024년 선거',y:'2025'}),0);
    assert.equal(paperFilter('2024헌나8 탄핵').match({t:'탄핵 2024헌나8',y:'2025'}),0);
    assert.equal(paperFilter('공법연구 -형법 연도:2024').match({journal:'공법연구',t:'형법',y:'2024'}),-1);
    assert.equal(paperFilter('헌법 제37조 연도:2024').match({t:'헌법 제37조',y:'2024'}),0);
  });
  test(room+' a copied title with a dash touching the subtitle is not an exclusion',async()=>{
    for(const id of ['C','D']){
      const row=(await search('',{size:5000})).rows.find(x=>x.id===id);
      assert.ok((await search(row.t)).rows.some(x=>x.id===id));
      assert.ok(p.feed(row.t,'ARTICLE').accepts(p.partOf.idx(row)));
    }
    const filter=paperFilter('중대재해처벌법에 따른 형사책임 -아리셀');
    assert.equal(filter.match({t:'중대재해처벌법에 따른 형사책임과 아리셀'}),-1);
  });
  test(room+' adjacent dockets remain distinct with a topic, article and exclusions',()=>{
    const base='탄핵 헌법 제65조';
    for (const sep of [' ', '\n', ', ', '·']) {
      const row={t:'탄핵',ab:'헌법 제65조 제1항 2024 헌나 8'+sep+'2024헌나9'+sep+'2019다213344'};
      for(const no of ['2024헌나8','2024헌나9','2019다213344']) {
        assert.equal(paperFilter(base+' '+no+' -기각').match(row),1);
        assert.equal(paperFilter(base+' -'+no).match(row),-1);
      }
      assert.equal(paperFilter(base+' 2024헌나8 2024헌나9').match(row),1);
    }
    for(const ab of ['2024헌나80','12024헌나8','2024헌나8 0','2024헌나8 기각']){
      assert.equal(paperFilter(base+' 2024헌나8 -기각').match({t:base,ab}),-1);
    }
  });
}
