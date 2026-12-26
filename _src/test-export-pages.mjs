// Run the actual HTML download path with synthetic documents and no network or disk writes.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import { loadShelf } from './lib-module-harness.mjs';

// a device as its browser shows itself (gestures: Apple's own events; touch: the fingers it takes): what it shared, saved, said
function device(gestures, touch, why = '') {
  const d = { why, sent: [], saved: [], said: [] };
  d.env = { ...(gestures ? { GestureEvent: class {} } : {}), matchMedia: () => ({ matches: touch > 0 }), setTimeout: () => 0, hideToast() {}, closeSheet() {}, toast: (t, ms, act) => d.said.push([t, act]),
    navigator: { maxTouchPoints: touch, canShare: () => true, share: async (what) => { assert.deepEqual(Object.keys(what), ['files']); if (d.why) throw new DOMException('', d.why); d.sent.push(what.files[0]); } },
    URL: { createObjectURL: (file) => { d.file = file; return 'blob:x'; }, revokeObjectURL() {} }, el: () => ({ click() { assert.equal(this.download, d.file.name); d.saved.push(d.file); }, remove() {} }), document: { body: { appendChild() {} } } };
  return d;
}
const DOWNLOADS = [['a Galaxy', false, 5], ['Windows', false, 0], ['Windows with a touch screen', false, 10], ['a Mac', true, 0]], names = (l) => l.map((f) => f.name);
for (const dir of ['site/shelf', '../1502', '../0608']) {
  const at = new URL(dir, import.meta.url), load = (d, files, more = {}, o = {}) => loadShelf(at, ['app-share.js', 'app-settings.js', ...files], { ...d.env, ...more }, o);
  test(dir + ' a file is a download, said by the one who saves it; on an iPhone or iPad it goes to the share sheet, with one more tap where the first was spent', async () => {
    for (const [name, gestures, touch] of DOWNLOADS) { const d = device(gestures, touch), { saveFile } = await load(d, []); assert.equal(saveFile(new Blob(['가']), '가.hwpx'), true, name); assert.deepEqual([names(d.saved), d.sent], [['가.hwpx'], []], name); }
    const d = device(true, 5), { saveFile } = await load(d, []), blob = new Blob(['가'], { type: 'x/y' });
    assert.equal(saveFile(blob, '가.hwpx'), false); await new Promise(setImmediate); assert.deepEqual([names(d.sent), d.sent[0].type, d.saved, d.said], [['가.hwpx'], 'x/y', [], []]);
    d.why = 'AbortError'; saveFile(blob, '나.hwpx'); await new Promise(setImmediate); assert.deepEqual(d.said, [], 'shut: nothing');
    d.why = 'NotAllowedError'; saveFile(blob, '다.hwpx'); await new Promise(setImmediate); assert.deepEqual([d.said[0][0], d.said[0][1].label], ['파일이 준비됐습니다', '보내기']);
    d.why = ''; await d.said[0][1].fn(); assert.deepEqual(names(d.sent), ['가.hwpx', '다.hwpx']);
    d.env.navigator.canShare = () => false; assert.equal(saveFile(blob, '라.json'), true, 'not taken there: a download'); assert.deepEqual(names(d.saved), ['라.json']);
  });
  test(dir + ' 내려받기 of a paper: said once it is a download; on an iPhone or iPad its share sheet, and a spent tap asks for one more with the sheet still open', async () => {
    const press = async (d) => {
      const acts = {}, shut = [], { shareSheet } = await load(d, [], { getBytes: async () => new Blob(['%PDF']), loadMarks: async () => [], isDoc: () => false, stem: (n) => n.replace(/\.pdf$/, ''), shownName: (f) => f.name, esc: String, MI: {}, closeSheet: () => shut.push(1), sheet: () => ({ dataset: {}, querySelectorAll: () => [], querySelector: (q) => (q === '.sh-acts' ? acts : null) }) });
      await shareSheet({ id: 'a', name: '가.pdf' });
      await acts.onclick({ target: { closest: () => ({ dataset: { a: 'save' }, classList: { add() {}, remove() {} } }) } });
      return [names(d.sent), names(d.saved), d.said.map((x) => x[0]), shut.length];
    };
    for (const [name, gestures, touch] of DOWNLOADS) assert.deepEqual(await press(device(gestures, touch)), [[], ['가.pdf'], ['내려받았습니다'], 1], name);
    assert.deepEqual(await press(device(true, 5)), [['가.pdf'], [], [], 1]);
    assert.deepEqual(await press(device(true, 5, 'AbortError')), [[], [], [], 0]);
    assert.deepEqual(await press(device(true, 5, 'NotAllowedError')), [[], [], ['PDF가 준비됐습니다. 한 번 더 눌러 주세요'], 0]);
  });
  test(dir + ' 모든 표시를 파일로 받기: a download, said so; on an iPhone or iPad the share sheet, and nothing said', async () => {
    const run = async (d) => {
      const more = { S: { index: { files: [] }, state: { files: {} } }, APP_NAME: '연구실', esc: String, fetchAllMarks: async () => {}, allMarks: async () => new Map([['a', [{ p: 0, text: '문장', kind: 'hl', color: '#ffe600' }]]]), liveFiles: () => [{ id: 'a', name: '가', pages: 1 }], paperLine: () => '', shownName: (f) => f.name, store: { get: async () => null, entries: async () => [] } };
      const { exportAllMarks } = await load(d, ['app-marks.js'], more, { swapDeclared: true }); await exportAllMarks(); return [d.sent.length, d.saved.length, d.said.map((x) => x[0])];
    };
    assert.deepEqual(await run(device(false, 5)), [0, 1, ['모으는 중…', '내려받았습니다']]); assert.deepEqual(await run(device(true, 5)), [1, 0, ['모으는 중…']]);
  });
  test(dir + ' 모든 표시를 파일로 받기: marks that cannot be read are not said to be none, and are read again the next time', async () => {
    let read = async () => { throw new Error('unread'); }, came = false;
    const d = device(false, 5), more = { S: { index: { files: [] }, state: { files: {} } }, APP_NAME: '연구실', esc: String, fetchAllMarks: async () => came, liveFiles: () => [{ id: 'a', name: '가.pdf' }], isMark: () => true, readOrder: () => 0, printedOffsets: async () => new Map(), shownName: (f) => f.name, paperLine: () => '', store: { entries: () => read() } };
    const { exportAllMarks } = await load(d, ['app-marks.js'], more, { swapDeclared: true }), said = async () => { d.said.length = 0; await exportAllMarks(); return d.said.at(-1)[0]; };
    assert.equal(await said(), '표시를 읽지 못했습니다. 다시 해 주세요.');
    read = async () => [['a', { marks: [{ p: 0, text: '문장', kind: 'hl', color: '#ffe600' }] }]]; assert.equal(await said(), '내려받았습니다');
    read = async () => [];
    const none = await load(d, ['app-marks.js'], more, { swapDeclared: true }), then = async () => { d.said.length = 0; await none.exportAllMarks(); return d.said.at(-1)[0]; };
    assert.equal(await then(), '아직 표시가 없습니다');
    came = null; assert.equal(await then(), '표시를 읽지 못했습니다. 다시 해 주세요.', 'the server could not say either');
    came = false; d.env.navigator.onLine = false; assert.equal(await then(), '인터넷에 연결되면 할 수 있습니다', 'the other devices’ marks may be on the server');
  });
}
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
      },async entries(){return [...Object.entries(marks).map(([id,l])=>[id,{marks:[...l,{id:'gone',del:true,t:1}]}]),['bare',{marks:[{id:'gone',del:true,t:1}]}]];}},   // (deletions stay on the device)
      allMarks:async()=>new Map(Object.entries(marks)),paperLine:()=>'',stem:x=>x,shownName:f=>f.name,
      esc:x=>x.replaceAll('<','&lt;').replaceAll('>','&gt;'),saveFile(file){download=file;}};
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
