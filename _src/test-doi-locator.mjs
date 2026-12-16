import {test} from 'node:test';
import assert from 'node:assert/strict';
for(const dir of ['site/shelf','../1502','../0608']){
  const mod = name => import(new URL(dir+'/'+name+'.js',import.meta.url));
  const {printedCitation,doisIn}=await mod('cite');
  const {cleanCopy}=await mod('analyze');
  const header='행정법연구 제4권 제12호 (2026. 7.)';
  const doi='10.1234/m.2026.4.12.302';
  test(dir+' read the printed locator even if an article code looks like a nearby page',()=>{
    const text=header+'\nDOI: '+doi;
    assert.equal(printedCitation([text]).pages,null);
    assert.equal(printedCitation([text+'\n- 303 -']).pages.fp,'303');
    assert.equal(printedCitation([text,'304  행정법연구 제4권 제12호']).pages.fp,'303');
    assert.deepEqual(printedCitation([header+' pp. 303-324\n'+doi]).pages,{fp:'303',lp:'324'});
  });
  test(dir+' a mismatched DOI does not corroborate a conflicting publication date',()=>{
    for(const d of [doi.replace('2026','2019'),'10.1234/m.4.12.202608.11']){
      const c=printedCitation([header+'\nDOI: '+d]);
      assert.equal(c.doiAgrees,false);
      assert.equal(c.doiDate,undefined);
      assert.equal(c.date.y,'2026');
    }
    assert.equal(printedCitation([header+'\nDOI: 10.1234/m.4.12.202607.11']).doiAgrees,true);
  });
  test(dir+' do not fuse adjacent identifiers on consecutive PDF lines',()=>{
    const text='DOI: 10.1234/\n'+doi;
    assert.deepEqual(doisIn(text),[doi]);
    assert.equal(printedCitation([header+'\n'+text]).doi,doi);
    assert.ok(!cleanCopy(text).includes('10.1234/10.'));
  });
}
