import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

for (const dir of ['site/shelf','../1502','../0608']) {
  const path = new URL(dir+'/kciq.js',import.meta.url);
  const code = readFileSync(path,'utf8').replace(/^import .*$/gm,'').replace(/^export /gm,'')
    .replaceAll('import.meta.url',JSON.stringify(path.href));
  const meter = {count:0};
  const indexed = code.replace('function heldBy(buf, lists) {','function heldBy(buf, lists) { meter.count++;');
  const store = {get:async()=>null,put:async()=>{},keys:async()=>[]};
  const root = new URL('../1502/kciq/fast/',import.meta.url);
  const fetch = async u=>{
    const name=u.pathname.split('/').pop();
    assert.match(name,/^[a-z0-9]+\.json$/);
    return {ok:true,json:async()=>JSON.parse(readFileSync(new URL(name,root),'utf8'))};
  };
  const {search,doiInput,doiArticle,docketInput}=Function('store','navigator','fetch','meter',indexed+
    ';return {search,doiInput,doiArticle,docketInput}')(store,{onLine:true},fetch,meter);
  test(dir+' match a single pasted court reference with the same KCI papers as its docket',async()=>{
    for(const [plain,copy] of [['2024헌나8','헌재 2024헌나8 결정'],['2024헌나8','［１２］ 헌법재판소 ２０２４ 헌 나 ８ 결정 참조.'],['2025두32972','대법원 2025두32972 판결']]){
      const expected=await search(plain);
      assert.ok(expected.rows.length);
      assert.deepEqual(await search(copy),expected);
    }
    for(const q of ['2024헌나8 직업의 자유','2024헌나8, 2024헌나9','헌재 2025. 4. 4. 2024헌나8 결정','대법원 2024헌나8 판결','헌재 2025두32972 결정'])
      assert.equal(docketInput(q),'');
  });
  test(dir+' recover one printed journal DOI from a numbered or split note',async()=>{
    const doi='10.14443/kimlaw.2026.38.2.11';
    const wide=s=>s.replace(/[!-~]/g,c=>String.fromCharCode(c.charCodeAt(0)+0xfee0));
    for(const q of [wide('DOI: '+doi),'12) https://doi.org/'+doi+' 참조.', '[12] doi: '+doi,doi.replace('2026','\n2026'),doi.replace('/','/\n'),doi.replace('/','/\u200b'),doi.replace('38',' 38')]){
      assert.equal(doiInput(q),doi);
      assert.equal((await doiArticle(q))?.id,'ART003365996');
    }
    for(const q of [doi+'; https://doi.org/10.1234/b','10.1234/ '+doi,'10.1234/ Introduction','10.1234/A B','doi: '+doi+' '+doi])
      assert.equal(doiInput(q),'');
  });
  test(dir+' decode repeated search pieces once per query',async()=>{
    meter.count=0;
    const base=await search('헌법재판소');
    const work=meter.count;
    assert.ok(base.rows.length && work>0);
    meter.count=0;
    assert.deepEqual(await search('헌법재판소 '.repeat(30)),base);
    assert.equal(meter.count,work);
  });
}
