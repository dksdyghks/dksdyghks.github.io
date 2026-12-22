import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
for(const file of ['index.html','ko/index.html','_src/site/doors.js']){
  const html=readFileSync(new URL('../'+file,import.meta.url),'utf8');
  const part=html.slice(html.indexOf('var DOORS = {')).split('})();')[0];
  function run(hash=''){
    const moves=[],marks=[],handlers={};
    const location={hostname:'0128.kr',pathname:'/',hash,search:'',assign:url=>moves.push(url)};
    const document={readyState:'complete',querySelectorAll:s=>[{addEventListener(type,fn){if(type==='click')handlers[s]=fn;}}]};
    const window={sessionStorage:{setItem:(k,v)=>marks.push([k,v])}};
    Function('location','window','document','history',part)(location,window,document,{replaceState(){}});
    return {moves,marks,handlers};
  }
  test(file+' delegates to each app without storing or granting an authenticated session',()=>{
    assert.doesNotMatch(html,/\bsalt\s*:|\bsha256hex\b|askPin\(|door:songgong|\b[0-9a-f]{64}\b/i);
    const {moves,marks,handlers}=run();
    const press=handlers['.profile-logo'],foot=handlers['.view .scene'];
    press({});press({});assert.deepEqual(moves,[]);
    press({});assert.deepEqual(moves,['/psat/']);assert.deepEqual(marks,[]);
    // Only the large mark at the foot is the Log's door. A press beside it starts the count again.
    const on={target:{closest:s=>s==='.ft-wm'?{}:null}},off={target:{closest:()=>null}};
    foot(on);foot(on);foot(off);foot(on);foot(on);assert.deepEqual(moves,['/psat/']);
    foot(on);assert.deepEqual(moves,['/psat/','/log/']);
    assert.deepEqual(marks,[['log:tools','1']]);
    assert.deepEqual(run('#songgong').moves,['/psat/']);
    // The bookshelf has no door here, and an address never opens the Log's own tools.
    for(const key of ['#shelf','#paper-near-space','#log','#constructor','#toString']){
      const r=run(key);assert.deepEqual(r.moves,[]);assert.deepEqual(r.marks,[]);
    }
  });
}
