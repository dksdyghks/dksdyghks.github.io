// Run the actual HTML download path with synthetic documents and no network or disk writes.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import { loadShelf } from './lib-module-harness.mjs';

test('marks that took longer to gather than a tap lasts are sent with one more tap; the share screen closed says nothing', async () => {
  const said = [], sent = []; let why = 'NotAllowedError';
  const env = { S: { index: { files: [] }, state: { files: {} } }, APP_NAME: '연구실', toast: (t, ms, act) => said.push([t, act]), hideToast() {}, esc: String, fetchAllMarks: async () => {}, allMarks: async () => new Map([['a', [{ p: 0, text: '문장', kind: 'hl', color: '#ffe600' }]]]), liveFiles: () => [{ id: 'a', name: '가', pages: 1 }],
    paperLine: () => '', shownName: (f) => f.name, store: { get: async () => null, entries: async () => [] }, matchMedia: () => ({ matches: true }), navigator: { canShare: () => true, share: async (d) => { if (why) throw new DOMException('', why); sent.push(d.files[0].name); } } };
  const { exportAllMarks } = await loadShelf(new URL('site/shelf', import.meta.url), 'app-marks.js', env, { swapDeclared: true });
  await exportAllMarks(); assert.deepEqual([said.at(-1)[0], said.at(-1)[1].label, sent.length], ['표시 파일이 준비됐습니다', '보내기', 0]);
  why = ''; await said.at(-1)[1].fn(); assert.equal(sent.length, 1);
  const n = said.length; why = 'AbortError'; await exportAllMarks(); assert.deepEqual(said.slice(n).map((x) => x[0]), ['모으는 중…']);
});
// exportAllMarks as shipped (app-marks.js); the marks it gathers (fetchAllMarks, allMarks) and the file it hands over are played here
for (const dir of ['site/shelf','../1502','../0608']) {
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
    const env={S,APP_NAME:'연구실',toast(){},hideToast(){},fetchAllMarks:async()=>{},liveFiles:()=>files,
      store:{async get(_,id){
        reads++;
        const [,offset]=cases.find(c=>c[0]===id);
        if(offset===undefined) throw Error('offline');
        return {pages:Array(id==='stale'?99:100),labels:{offset,confident:id!=='uncertain'}};
      },async entries(){return Object.entries(marks).map(([id,marks])=>[id,{marks}]);}},
      allMarks:async()=>new Map(Object.entries(marks)),paperLine:()=>'',stem:x=>x,shownName:f=>f.name,
      esc:x=>x.replaceAll('<','&lt;').replaceAll('>','&gt;'),matchMedia:()=>({matches:false}),
      URL:{createObjectURL(file){download=file;return 'blob:synthetic'}},el:()=>({click(){},remove(){}}),
      document:{body:{appendChild(){}}},setTimeout(){}};
    const {exportAllMarks}=await loadShelf(new URL(dir,import.meta.url),'app-marks.js',env,{swapDeclared:true});
    const before=JSON.stringify({S,marks});
    await exportAllMarks();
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
