// A shelf paper's name from its text alone, and its line from KCI's record of it (invented papers).
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {loadShelf} from './lib-module-harness.mjs';
import * as naming from './site/shelf/naming.js';
import * as biblio from './site/shelf/biblio.js';
import * as papers from './site/shelf/papers.js';
import * as kci from './site/shelf/kci.js';

test('a first page tells its title and authors by its text alone',()=>{
  const by=(...l)=>naming.bylineOfText(l.join('\n'));
  assert.deepEqual(by('가상형사법학회 가상소송 이론','제18권 제3호 (2026.9) 3∼28면.','Theories Vol. 18 No. 3 pp. 3~28.','10.12345/abcd.2026.1','가상제도개편과 수사에 대한 사법통제','-지휘권 폐지를','중심으로-','김 가 온*','목 차','Ⅰ. 들어가며'),
    {title:'가상제도개편과 수사에 대한 사법통제',authors:['김가온'],line:null});
  assert.deepEqual(by('한국가상학회보 제21권 2호 (2022): 69-90','가상청의 합리적 역할방안에 관한 논의','-법률(안)을 중심으로-','박 가 온','(가상대학교 조교수)','김 나 래','(가상대학교 강사)'),
    {title:'가상청의 합리적 역할방안에 관한 논의',authors:['박가온','김나래'],line:{journal:'한국가상학회보',society:'한국가상학회',issue:'제21권 제2호',date:'2022'}});
  assert.deepEqual(by('韓國硏究 - 第15卷 第2號 (2025)：297-316','가상청 안보수사에 관한 연구:','외국 모델을 중심으로','조 가 온').title,'가상청 안보수사에 관한 연구');
  assert.equal(by('가상청의 합리적 역할방안에 관한 논의','목 차','Ⅰ. 서 론'),null);     // no one named
  assert.equal(by('제21권 제2호','박 가 온'),null);                                   // no title
});
test('a record fills only what the line lacks, and only the same issue of the same journal',()=>{
  const row={journal:'형사법연구',publisher:'한국형사법학회',v:'32',i:'2',y:'2020',m:'06'}, iss='제32권 제2호';
  assert.deepEqual(biblio.recordLine({journal:'형사법연구',society:'',issue:iss,date:''},row,iss),{journal:'형사법연구',society:'한국형사법학회',issue:iss,date:'2020-06'});
  assert.equal(biblio.recordLine({journal:'형사법연구',society:'',issue:'제32권 제3호',date:''},row,iss),null);
  assert.equal(biblio.recordLine({journal:'가상법학',society:'',issue:'',date:''},row,iss),null);
  assert.equal(biblio.recordLine({journal:'형사법연구',society:'',issue:'',date:'2019'},row,iss),null);
  assert.equal(biblio.recordLine({journal:'형사법연구',society:'한국형사법학회',issue:iss,date:'2020-06'},row,iss),null);
  assert.equal(biblio.recordLine({journal:'형사법연구',society:'',issue:iss+' (통권 제83호)',date:'2020-06-30'},row,iss).issue,iss+' (통권 제83호)');
  // a publisher read into the journal's name goes; 법학연구소 alone names no one
  assert.deepEqual(biblio.recordLine({journal:'원광대학교 법학연구소 원광법학',society:'',issue:'제42권 제3호',date:'2026'},{journal:'원광법학',publisher:'법학연구소',v:'42',i:'3',y:'2026',m:''},'제42권 제3호',['Vol.42, No.3 : 27-48, September, 2026']),
    {journal:'원광법학',society:'원광대학교 법학연구소',issue:'제42권 제3호',date:'2026-09'});
  assert.equal(biblio.recordLine(null,{journal:'가상법학',publisher:'법학연구소',v:'1',i:'1',y:'2020',m:'1'},'제1권 제1호').society,'');
  assert.equal(biblio.issueMonth(['가상법학 제3권 제12호 (2025. 9)'],'2','2025'),'');
  assert.equal(biblio.issueMonth(['「가상법학」 제33권 제3호 DOI http://x.y/1 2025년 11월 30일'],'3','2025'),'11');
});
test('the shelf fills each settled paper once, and leaves the owner’s line',async()=>{
  const row={id:'ART000000001',t:'가상 수사구조의 합리적 개편방안에 관한 연구 - 비교법을 중심으로',a:['김가온','이나래','박다솜'],journal:'형사법연구',publisher:'한국형사법학회',v:'32',i:'2',y:'2020',m:''};
  const name='김가온 외_가상 수사구조의 합리적 개편방안에 관한 연구.pdf', kv={}, sent=[];
  const files=[{id:'a',name},{id:'b',name,paperLock:true},{id:'c',name:'발표문_가상 수사구조의 합리적 개편방안에 관한 연구.pdf'},{id:'d',name:'최마루_가상 수사구조의 합리적 개편방안에 관한 연구.pdf'}];
  const S={prefs:{},info:{},index:{files}};
  const kciq={ready:async()=>true,article:async()=>null,search:async(q,o={})=>({rows:o.journal?[row,{...row,t:'다른 글',m:'06'}]:[row],total:1})};
  const m=await loadShelf(new URL('./site/shelf/',import.meta.url),'app-paper-info.js',{naming,biblio,papers,S,LOCAL_KCI:true,kciq,kci:{...kci,journals:async()=>[]},research:{mine:async()=>null},
    isDoc:()=>false,liveFiles:()=>files,fileById:(id)=>files.find(f=>f.id===id),document:{hidden:false},navigator:{onLine:true},syncTags:{},citedY:{},fgWait:async()=>{},applyPending(){},renderBg(){},
    stem:(n)=>n.replace(/\.pdf$/,''),store:{get:async(s,k)=>s==='kv'?kv[k]:null,put:async(s,k,v)=>{kv[k]=v}},api:{ops:async(o)=>{sent.push(...o);return {index:S.index}}}});
  await m.recordLines(); await m.recordLines();
  assert.deepEqual(sent.map(o=>[o.id,o.set.paper]),[['a',{journal:'형사법연구',society:'한국형사법학회',issue:'제32권 제2호',date:'2020-06'}]]);
});
test('a hyphen within a word or a quotation does not end a title',()=>{
  const cut=biblio.kciCut;
  assert.equal(cut('형사체계 개편과 ‘수사-기소 분리’의 의미'),'');
  assert.equal(cut('수사-기소 분리 체제에서의 가상 대응 구조'),'');
  assert.equal(cut('‘수사-기소 분리’와 형사체계 개편 ― 가상 법안을 중심으로―'),'‘수사-기소 분리’와 형사체계 개편');
  assert.equal(cut('가상제도의 개선 방안- 판례를 중심으로'),'가상제도의 개선 방안');
  assert.equal(cut('가상제도의 개선 방안-판례를 중심으로-'),'가상제도의 개선 방안');
  assert.equal(cut('가상제도의 합리적 개선-제1부'),'가상제도의 합리적 개선');
  assert.equal(cut('가상권의 제한 - 비교'),'가상권의 제한');
  assert.equal(cut('가상처분의 심사 기준 (대상판결: 대법원 2017. 3. 15. 선고 2016두1 판결)'),'가상처분의 심사 기준');
  assert.equal(cut('가상제도의 합리적 개선: 비교'),'가상제도의 합리적 개선');
});
test('a database\'s word is never an author',()=>{
  for (const n of ['KCI_FI009999999.pdf','KCI_FI009999999 (1)','KBB_SCHOLAR_kyobo_99999999.pdf','KBB_SCHOLAR_가상 제도의 연구.pdf','KCI_가상 제도의 연구','KBB_가상 제도의 연구']) assert.equal(naming.filedBy(n)[0],'',n);
  assert.deepEqual(naming.filedBy('가나다·라마바_가상 제도의 연구.pdf'),['가나다·라마바','가상 제도의 연구']);
});
