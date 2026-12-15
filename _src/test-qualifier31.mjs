import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';

for (const room of ['1502','0608','_src/site/shelf']) {
  const file = new URL('../'+room+'/kciq.js',import.meta.url);
  const code = readFileSync(file,'utf8').replace(/^import .*$/gm,'').replace(/^export /gm,'')
    .replaceAll('import.meta.url',JSON.stringify(file.href));
  const fetch = async url=>{
    const name=url.pathname.split('/').pop();
    assert.match(name,/^[a-z0-9]+\.json$/);
    return {ok:true,json:async()=>JSON.parse(readFileSync(new URL('../1502/kciq/fast/'+name,import.meta.url)))};
  };
  const store={get:async()=>null,keys:async()=>[],put:async()=>{}};
  const {search,paperFilter}=Function('store','navigator','fetch',code+';return {search,paperFilter}')(store,{onLine:true},fetch);
  test(room+' changing keyword order must not lose the docket or article number',async()=>{
    const rows=async q=>(await search(q,{size:500,facets:true})).rows.map(x=>x.id);
    for(const [topic,key,id] of [['탄핵','2024헌나8','ART003402360'],['과잉금지','헌법 제37조 제2항','ART003408839'],['선거운동','공직선거법 제59조 제4호','ART003344590']]){
      const direct=await rows(key+' '+topic);
      assert.ok(direct.includes(id));
      assert.deepEqual(await rows(topic+' '+key),direct);
      assert.deepEqual(await rows(topic+' AND '+key),direct);
    }
    assert.ok(!(await rows('탄핵 2024헌나80')).includes('ART003402360'));
  });
  test(room+' no mixing numbers across statutes; respect quoted topics and exclusions',()=>{
    const a=paperFilter('과잉금지 헌법 제37조 제2항');
    assert.equal(a.match({t:'과잉금지와 헌법 제37조',ab:'민법 제37조 제2항'}),-1);
    assert.equal(a.match({t:'과잉금지',ab:'헌법 제37조 제2항'}),1);
    assert.equal(paperFilter('과잉금지 -헌법 제37조 제2항').match({t:'과잉금지',ab:'헌법 제37조 제1항'}),0);
    assert.equal(paperFilter('“선거 운동” 공직선거법 제59조 제4호').match({t:'선거운동',ab:'공직선거법 제59조 제4호'}),1);
    for (const q of ['미국의 헌법 제1조','일본국 헌법 제1조','영국의 헌법 제1조']) assert.equal(paperFilter(q),null);
    const country=paperFilter('미국 헌법 제1조 선거');
    assert.equal(country.match({t:'미국 선거법. 대한민국헌법 제1조'}),-1);
    assert.equal(country.match({t:'미국 헌법 제1조와 선거'}),0);
    assert.equal(paperFilter('선거 선거관리위원회법 제1조').match({t:'선거관리위원회법 제10조'}),-1);
    assert.equal(paperFilter('선거 2023수흐501').match({t:'선거 2023수흐5011'}),-1);
    for(const q of ['개인정보 보호법 제1조','헌재 2024헌나8 결정','군 형법 제1조','대한민국 헌법 제1조'])
      assert.equal(paperFilter(q),null,q);
  });
}
