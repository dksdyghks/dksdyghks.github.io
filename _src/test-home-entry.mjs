import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
for(const file of ['index.html','ko/index.html','_src/site/doors.js']){
  const html=readFileSync(new URL('../'+file,import.meta.url),'utf8');
  const part=html.slice(html.indexOf('var DOORS = {')).split('})();')[0];
  function run(hash=''){
    const moves=[],marks=[],handlers={};
    const location={hostname:'0128.kr',pathname:'/',hash,search:'',assign:url=>moves.push(url)};
    const document={readyState:'complete',querySelectorAll:s=>[{
      addEventListener(type,fn){if(type==='click')handlers[s]=fn;},
      getBoundingClientRect(){return {left:0,width:210}}
    }]};
    const window={sessionStorage:{setItem:(k,v)=>marks.push([k,v])}};
    Function('location','window','document','history',part)(location,window,document,{replaceState(){}});
    return {moves,marks,handlers};
  }
  test(file+' delegates to each app without storing or granting an authenticated session',()=>{
    assert.doesNotMatch(html,/\bsalt\s*:|\bsha256hex\b|askPin\(|door:songgong|\b[0-9a-f]{64}\b/i);
    const {moves,marks,handlers}=run();
    const press=handlers['.profile-logo'];   // (the profile logo is the 송공 door since the flag left the header)
    assert.equal(typeof press,'function');
    press({});press({});assert.deepEqual(moves,[]);
    press({});assert.deepEqual(moves,['/psat/']);assert.deepEqual(marks,[]);
    const foot=handlers['.view .foot-art'];
    for(const clientX of [99,99,99,15,15,15])foot({clientX});
    assert.deepEqual(moves,['/psat/','/1502/','/log/']);
    assert.deepEqual(marks,[['log:tools','1']]);
    assert.deepEqual(run('#songgong').moves,['/psat/']);
    assert.deepEqual(run('#shelf').moves,['/1502/']);
    for(const key of ['#paper-near-space','#log','#constructor','#toString'])assert.deepEqual(run(key).moves,[]);
  });
}
