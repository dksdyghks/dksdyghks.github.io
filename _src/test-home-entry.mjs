import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
// the large mark at the foot, as the browser would measure it
const glyphs=[['log',0,50],['lab',50,140],['find',140,190],[null,190,204]].map(([name,left,right])=>({getAttribute:()=>name,getBoundingClientRect:()=>({left,right})}));
const scene={querySelector:()=>({children:glyphs,getBoundingClientRect:()=>({top:0,bottom:90})})};
for(const file of ['index.html','ko/index.html','_src/site/doors.js']){
  const html=readFileSync(new URL('../'+file,import.meta.url),'utf8');
  const part=html.slice(html.indexOf('var DOORS = {')).split('})();')[0];
  function run(hash=''){
    const moves=[],marks=[],handlers={};
    const location={hostname:'0128.kr',pathname:'/',hash,search:'',assign:url=>moves.push(url)};
    const document={readyState:'complete',querySelectorAll:s=>[{...scene,addEventListener(type,fn){if(type==='click')handlers[s]=fn;}}]};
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
    // The large mark at the foot is three doors, three presses on the same glyph each. A press beside them (its dot too) starts the count again.
    const at=(clientX,clientY=40)=>foot({clientX,clientY});
    at(20);at(20);at(20,200);at(20);at(20);at(60);assert.deepEqual(moves,['/psat/']);
    at(20);at(20);at(20);assert.deepEqual(moves,['/psat/','/log/']);
    for(const [x,path] of [[60,'/lab/'],[160,'/1502/#find']]){at(x);at(x);at(x);assert.equal(moves.at(-1),path);}
    for(const x of [195,195,195,260,260,260])at(x);assert.equal(moves.length,4);
    assert.deepEqual(marks,[['log:tools','1'],['lab:tools','1']]);   // (the two pages that open as the owner's)
    assert.deepEqual(run('#songgong').moves,['/psat/']);
    // An address opens none of the foot's doors.
    for(const key of ['#shelf','#paper-near-space','#log','#lab','#find','#ai','#constructor','#toString']){
      const r=run(key);assert.deepEqual(r.moves,[]);assert.deepEqual(r.marks,[]);
    }
  });
}
