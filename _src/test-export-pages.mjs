// Run the actual HTML download path with synthetic documents and no network or disk writes.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import { appText } from './lib-app-source.mjs';

for (const dir of ['site/shelf','../1502','../0608']) {
  const src=appText(new URL(dir+'/app.js',import.meta.url));
  const part=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)));
  const code=part('function pageLabel(', 'async function markHits(')
    +part('/* ---------- all marks in one file','/* ---------- 백업 파일');
  test(dir+' HTML export distinguishes PDF locations from inferred print numbers without changing backup data',async()=>{
    let download, reads=0;
    const cases=[
      ['cover',-2,-2,[0,1,2]], ['scan',null,null,[2,99]], ['article',100,100,[2]],
      ['conflict',50,90,[1]], ['noIndex',undefined,60,[3]], ['invalid',2,2,[-1,100,1.5,'3']],
      ['indexOnly',20,undefined,[5]], ['uncertain',44,undefined,[6]], ['stale',12,12,[7]], ['zero',0,0,[8]], ['clash',90,0,[9]]
    ];
    const files=cases.map(([id],i)=>({id,name:String(i).padStart(2,'0'),pages:100}));
    const S={index:{files},state:{files:Object.fromEntries(cases.map(([id,,o])=>[id,{o}]))}};
    const marks=Object.fromEntries(cases.map(([id,,,ps])=>[id,ps.map(p=>({p,text:'문장 <원문>',kind:'hl',color:'#ffe600'}))]));
    const before=JSON.stringify({S,marks});
    const env={S,APP_NAME:'연구실',toast(){},hideToast(){},fetchAllMarks:async()=>{},liveFiles:()=>files,
      store:{async get(_,id){
        reads++;
        const [,offset]=cases.find(c=>c[0]===id);
        if(offset===undefined) throw Error('offline');
        return {pages:Array(id==='stale'?99:100),labels:{offset,confident:id!=='uncertain'}};
      },async entries(){return Object.entries(marks).map(([id,marks])=>[id,{marks}]);}},
      allMarks:async()=>new Map(Object.entries(marks)),paperLine:()=>'',stem:x=>x,
      esc:x=>x.replaceAll('<','&lt;').replaceAll('>','&gt;'),matchMedia:()=>({matches:false}),
      URL:{createObjectURL(file){download=file;return 'blob:synthetic'}},el:()=>({click(){},remove(){}}),
      document:{body:{appendChild(){}}},setTimeout(){}};
    await Function(...Object.keys(env),code+';return exportAllMarks()')(...Object.values(env));
    const html=await download.text();
    assert.equal(reads,files.length);
    assert.equal(JSON.stringify({S,marks}),before);
    const backup=JSON.parse(html.match(/id="shelf-backup">([^<]+)</)[1]);
    assert.deepEqual(backup.marks,marks);
    assert.ok(html.includes('문장 &lt;원문&gt;'));
    const pages=[...html.matchAll(/<span class="pg">(.*?)<\/span>/g)].map(m=>m[1].replace(/<[^>]+>/g,' ').trim().replace(/\s+/g,' '));
    assert.deepEqual(pages,['PDF 1쪽','PDF 2쪽','PDF 3쪽 인쇄 추정 1쪽','PDF 3쪽','PDF 100쪽','PDF 3쪽 인쇄 추정 103쪽',
      'PDF 2쪽','PDF 4쪽',...Array(4).fill('쪽수 확인 필요'),'PDF 6쪽 인쇄 추정 26쪽','PDF 7쪽','PDF 8쪽','PDF 9쪽','PDF 10쪽']);
  });
}
