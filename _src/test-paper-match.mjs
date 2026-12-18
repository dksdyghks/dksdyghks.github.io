import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import { appText } from './lib-app-source.mjs';

for (const dir of ['site/shelf','../1502','../0608']) {
  const path=file=>new URL(dir+'/'+file,import.meta.url);
  const app=appText(path('app.js'));
  const part=(a,b)=>app.slice(app.indexOf(a),app.indexOf(b,app.indexOf(a)+1));
  const lines=app.split('\n'), line=prefix=>lines.find(x=>x.startsWith(prefix));
  const [papers,naming,kci]=await Promise.all(['papers','naming','kci'].map(name=>import(path(name+'.js'))));
  const common=[
    line('const unbidi ='), line('const hasAuthor ='), line('function stem('), line('const paperArt ='),
    part('function savedKciId(','function paperRow(')
  ];
  const render=Function('papers','naming','kci','liveFiles','p','S','esc',[
    ...common, part('function paperRow(','function paperSheet('),
    'const row=paperRow(p,shelfTitles());',
    part('shown = p;', '// (권 or 집').slice('shown = p;'.length),
    "return [row.includes('pp-mine'),mine?.id];"
  ].join('\n'));
  const title='토론문 『공정거래사건 집행 관련 쟁점과 개선방안』에 대하여';
  const file=(id,who)=>({id,name:(who?who+'_':'')+title+'.pdf'});
  const right=file('a','이상덕'),other=file('b','조순열');
  const check=(files,authors,id)=>{
    const p={id:'NANET1',kind:'ARTICLE',authors,title};
    assert.deepEqual(render(papers,naming,kci,()=>files,p,{},s=>s),[!!id,id]);
  };
  test(dir+' court and reader suggestions keep distinct papers with the same title separate',()=>{
    const find=Function('papers','naming','kci','liveFiles','r','current','ppHidden',[
      ...common,
      'const shelf=shelfTitles();',line('    const onShelf ='),
      part('function relatedPapers(','function relatedSheet('),
      'const view={keep:()=>true,lv:()=>0,cmp:()=>0};',
      'return [onShelf(r)?.id,relatedPapers([r],view,shelf,current).map(x=>x.mine?.id)];'
    ].join('\n'));
    const search=(files,current,kciId)=>find(papers,naming,kci,()=>files,{t:title,a:['이상덕'],kci:kciId},current,()=>false);
    assert.deepEqual(search([other],'b'),[undefined,[undefined]]);
    assert.deepEqual(search([right,other],'b'),[undefined,[undefined]]);
    assert.deepEqual(search([right],'a'),['a',[]]);
    assert.deepEqual(search([right],'other'),['a',['a']]);
    const tagged={...right,orig:'KCI_FI003071202.pdf'};
    assert.deepEqual(search([tagged,other],'b','ART003071202'),['a',['a']]);
    assert.deepEqual(search([tagged],'b','ART003071201'),[undefined,[undefined]]);
  });
  test(dir+' catalogue rows and sheets never link a namesake by another author or a duplicate',()=>{
    check([other],['이상덕']);
    check([right,other],['이상덕']);
    check([other,right],['이상덕']);
    check([right,other],[]);
  });
  test(dir+' unique catalogue matches allow coauthors and missing author metadata',()=>{
    check([right],['이상덕'],'a');
    check([right],['공동저자','이상덕'],'a');
    check([right],[],'a');
    check([file('plain','')],['이상덕'],'plain');
    check([],[]);
  });
}
