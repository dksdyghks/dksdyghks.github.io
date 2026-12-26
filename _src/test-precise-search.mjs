import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import { loadPart, loadShelf } from './lib-module-harness.mjs';
import { journalPage } from './site/shelf/journal-pages.js';
import { device } from './lib-kciq.mjs';

for (const room of ['1502','0608','_src/site/shelf']) {
  const path=new URL('../'+room+'/kciq.js',import.meta.url);
  // (kciq.js as shipped; its store and the network are played)
  const p=await import(new URL('pfind.js',path));
  const {requests,env}=device();
  const {paperFilter,search,article}=await loadPart(new URL('./',path),'kciq.js',env);
  test(room+' precise phrase, field boundaries and negative terms',()=>{
    const f=paperFilter('“기본권 제한” -형법');
    assert.equal(f.remote,'기본권 제한');
    assert.equal(f.match({t:'기본권제한에 관한 연구'}),0);
    assert.equal(f.match({t:'기본권의 제한'}),-1);
    assert.equal(f.match({t:'기본권',journal:'제한'}),-1);
    assert.equal(f.match({t:'기본권 제한',ab:'형법'}),-1);
    assert.equal(f.match({t:'연구',ab:'기본권 제한'}),1);
    assert.equal(paperFilter('"public law"').match({t:'public lawmaking'}),-1);
    assert.equal(paperFilter('A-B case -사례를 중심으로-'),null);
    assert.equal(paperFilter('2024헌나8 탄핵').match({t:'2024헌나80 탄핵'}),-1);
    assert.equal(paperFilter('헌법 제37조 제2항 과잉금지').match({t:'헌법 제37조 제1항 과잉금지'}),-1);
  });
  test(room+' constraints survive journal filtering and repeated searches of recent public law papers',async()=>{
    const q='헌법 제37조 제2항 과잉금지';
    const r=await search(q,{facets:true,size:500});
    assert.ok(r.rows.some(x=>x.id==='ART003408839'));
    assert.equal(r.jFacet.reduce((a,[,n])=>a+n,0),r.total);
    const n=requests.length;
    assert.equal((await search(q,{journal:r.jFacet[0][0]})).total,r.jFacet[0][1]);
    assert.equal(requests.length,n);
    const included=await search('공직선거법 AND 선거운동',{size:500});
    assert.ok(included.rows.some(x=>x.id==='ART003344590'));
    const excluded=await search('"선거운동" -공직선거법',{size:500});
    const key=x=>x.id||x.t+'|'+x.y+'|'+x.journal;   // (a paper of KCI's yearly list has no id)
    assert.ok(!excluded.rows.some(x=>included.rows.some(y=>key(x)===key(y))));
  });
  test(room+' exact compact journal names include all issues without overriding publisher and year filters',async()=>{
    const {journals}=await search('',{size:0});
    for(const q of ['환경법과정책','입법과정책','항공우주정책법학회지','법학연구']) {
      const matching=journals.filter(([j])=>j.replace(/[\s·⋅ㆍ・]/gu,'')===q);
      assert.ok(matching.length,q);
      const {jFacet,total}=await search(q,{facets:true,size:0});
      assert.equal(jFacet.reduce((n,[,count])=>n+count,0),total);
      for (const j of matching) {
        const journal=journals.indexOf(j);
        assert.equal(new Map(jFacet).get(journal)||0,j[2],j[0]);
        const options={journal,y0:2026,y1:2026,size:300,sort:'new'};
        const ids=async query=>(await search(query,options)).rows.map(x=>[x.id,x.t,x.publisher,x.y]);
        assert.deepEqual(await ids(q),await ids(''));
      }
    }
    const j=journals.findIndex(([name])=>name==='환경법과 정책');
    assert.equal((await search('환경법과정책 AND 희귀조건없는낱말',{journal:j})).total,0);
    assert.equal((await search('환경법과정책',{journal:'환경법과 정책\u0001다른기관'})).total,0);
  });
  test(room+' unified feed does not widen constrained questions or reuse unrestricted answers',()=>{
    const f=p.feed('행정 -형법','ARTICLE');
    assert.notEqual(f,p.feed('행정 형법','ARTICLE'));
    assert.notEqual(p.feed('“행정 법학”','ARTICLE'),p.feed('행정 법학','ARTICLE'));
    const v=p.view(f,'rel','',[]);
    f.pool.add(p.partOf.idx({t:'행정질서',a:['김연구'],id:'ART001'}),1);
    f.pool.add(p.partOf.idx({t:'행정형법',a:['박연구'],id:'ART002'}),2);
    assert.deepEqual(f.pool.recs.map(x=>v.keep(x)),[true,false]);
    assert.equal(v.relax(),false);
    assert.equal(v.person(),'');
    const score=p.scorer('선거관리위원회의 독립성');
    assert.ok(score({t:'선거관리위원회의 독립성',y:'2010'})>score({t:'선거관리위원회의 독립성과 절차',y:'2026'}));
  });
  test(room+' a duplicated DOI cannot lend its full text to a different author',()=>{
    const pool=p.feed('동명이문헌','ARTICLE').pool;
    const row={t:'공법상 쟁점의 검토',doi:'10.1234/example'};
    for(const a of [['김가나','이나다'],['이나다','김가나'],['정연구']])
      pool.add(p.partOf.idx({...row,a}),1);
    assert.equal(pool.recs.length,2);
  });
  test(room+' a catalogue-combined coauthor line merges with the indexed authors',()=>{
    const title='선거범죄에 대한 특별 형사소송절차의 실효성 확보 방안';
    const idx=p.partOf.idx({id:'ART002668081',t:title,a:['최형보·강동욱'],journal:'비교법연구',
      publisher:'비교법문화연구소',y:'2020',v:'20',i:'3',fp:'1'});
    const nanet=p.partOf.nanet({title,authors:['최형보·강동욱'],journal:'비교법연구',
      publisher:'동국대학교 비교법문화연구원',year:'2020',kind:'ARTICLE'});
    const kci=p.partOf.kci({id:'ART002668081',t:title,a:['최형보·강동욱'],journal:'비교법연구',
      publisher:'동국대학교 비교법문화연구원',y:'2020',v:'20',i:'3',fp:'1'});
    for(const order of [[idx,nanet],[nanet,idx],[kci,nanet],[nanet,kci]]) {
      const pool=p.newPool();
      for(const row of order) pool.add(row,1);
      assert.equal(pool.recs.length,1);
      assert.equal(pool.recs[0].kci,'ART002668081');
      assert.deepEqual(pool.recs[0].a,['최형보','강동욱']);
    }
  });

  test(room+' one institute named with and without its law school is one publisher; two universities are two',()=>{
    const x={t:'가상의 광고 규제에 대한 비례심사',journal:'법학연구',a:['김연구'],y:'2025',v:'35',i:'2'};
    const count=(p1,p2)=>{const pool=p.newPool();pool.add(p.partOf.nanet({title:x.t,authors:x.a,journal:x.journal,publisher:p1,year:x.y,kind:'ARTICLE'}),1);
      pool.add(p.partOf.idx({...x,id:'ART800000001',publisher:p2}),1);return pool.recs.length;};
    for(const long of ['충남대학교 법학전문대학원 법학연구소','충남대학교 부설 법학연구소','충남대학교 법과대학 법학연구소']) assert.equal(count(long,'충남대학교 법학연구소'),1,long);
    assert.equal(count('전남대학교 법학전문대학원 법학연구소','충남대학교 법학연구소'),2);
  });
  test(room+' series numbers, abbreviated publishers, and different law institutes',()=>{
    const common={t:'헌법재판과 사법권에 관한 연구',journal:'법학연구',a:['김연구'],y:'2025'};
    const a={...common,publisher:'부산대학교 법학연구소',sere:'001866'};
    const b={...common,publisher:'인하대학교 법학연구소',sere:'SER000012159'};
    for (const order of [[a,b],[b,a]]) {
      const f=p.feed('동명대학'+order[0].sere,'ARTICLE');
      for (const x of order) f.pool.add(p.partOf.idx(x),1);
      const view=p.view(f,'rel','법학연구\u0001부산대학교 법학연구소',[]);
      assert.deepEqual(f.pool.recs.filter(x=>view.keep(x)).map(x=>x.sere),['001866']);
    }
    for (const order of [[a,{...common,id:'ART800000001',publisher:'법학연구소'}],[{...common,id:'ART800000001',publisher:'법학연구소'},a]]) {
      const pool=p.newPool();
      for (const x of order) pool.add(p.partOf.idx(x),1);
      assert.equal(pool.recs.length,1);
      assert.equal(pool.recs[0].publisher,a.publisher);
    }
    const pool=p.newPool();
    for (const n of [1,10]) pool.add(p.partOf.idx({...common,t:common.t+' - 판례 검토 제'+n}),1);
    assert.equal(pool.recs.length,2);
  });
  test(room+' election period does not become a person while the catalogue is busy',()=>{
    const v=p.view(p.feed('선거운동 기간','ARTICLE'),'rel','',[]);
    assert.equal(v.mayBeName(),false);
    v.relaxed=1;
    for(const s of v.srcs) {s.state=s.base==='idx'?'ok':'busy';s.total=0;s.more=s.base!=='idx';}
    v.f.pool.add({...p.partOf.idx({t:'선거운동 금지규정의 위헌성에 관한 검토',journal:'헌법학연구'}),relax:true},1);
    assert.equal(v.avail().length,1);
    assert.equal(v.lv(v.avail()[0]),1);
  });
  if(room==='1502')test('corrected yearly pages give one result per verified article and never merge a different page',()=>{
    // Exercise the annual importer even between scheduled index rebuilds.
    const cases=[
      ['ART002867943','2022','가로주택정비사업 시행절차의 문제점 및 개선방안 - 조합설립 인가를 중심으로 -','261','278'],
      ['ART003055488','2024','주취자 보호조치에 관한 법적 고찰과 정책적 제언','155','187'],
      ['ART003109025','2024','수도권 인구집중과 지방소멸에 대한 정책적 고찰','397','428'],
      ['ART002946073','2023','심리생리검사 결과의 증거능력에 관한 소고','147','170'],
    ];
    const rows=cases.map(([,year,title])=>{
      const hits=JSON.parse(readFileSync(new URL('../1502/kci/bulk/'+year+'.json',import.meta.url))).filter(x=>x.t===title);
      assert.equal(hits.length,1,title);
      return hits[0];
    });
    const fixed=JSON.parse(execFileSync('python3',['-I','-B','-c',
      'import json,sys; sys.path.insert(0,"."); import kci_index; print(json.dumps([kci_index.annual_record(x) for x in json.load(sys.stdin)]))'],
      {cwd:new URL('site/shelf/_tools/',import.meta.url),input:JSON.stringify(rows),encoding:'utf8'}));
    for(const [n,[id,,title,fp,lp]] of cases.entries()){
      const x=fixed[n], row={...x,journal:x.j,publisher:x.p};
      assert.deepEqual([x.fp,x.lp,x.a],[fp,lp,rows[n].a],title);
      const pool=p.newPool();
      pool.add(p.partOf.idx(row),0);
      pool.add(p.partOf.kci({...row,id,fp,lp}),1);
      assert.equal(pool.recs.length,1,title);
      assert.equal(pool.recs[0].kci,id);
      pool.add(p.partOf.idx({...row,fp:String(Number(fp)+1)}),2);
      assert.equal(pool.recs.length,2,title);
    }
  });
  if(room==='1502')test('the plastics paper has one current KCI ID and the verified coauthor after the issue import',async()=>{
    const journal='환경법과 정책', id='ART003183287';
    const [t,fp,lp]=JSON.parse(readFileSync(new URL('../1502/kci/contents.json',import.meta.url))).SER000001109.VOL000181368[id];
    const listed={id,t,fp,lp,j:journal,p:'비교법학연구소',v:'33',i:'1',y:'2025'};
    const old={...listed,id:'ART003182108',a:['최영진'],m:'02'};
    const fix=docs=>JSON.parse(execFileSync('python3',['-I','-B','-c',
      'import json,sys; sys.path.insert(0,"."); import kci_index; print(json.dumps(kci_index.reconcile_environmental_law(json.load(sys.stdin))))'],
      {cwd:new URL('site/shelf/_tools/',import.meta.url),input:JSON.stringify(docs),encoding:'utf8'}));
    assert.deepEqual(fix([old,listed]).map(x=>[x.id,x.a]),[[id,['최영진','이석원']]]);
    assert.equal(fix([old,{...listed,v:'32'}]).length,2);
    const {checkedPdf}=await loadShelf(new URL('./',path),['app-kci.js','app-paper-sheet.js']);
    assert.equal(checkedPdf(listed,{}),undefined);
    const hits=(await search('국제플라스틱협약',{size:500})).rows.filter(x=>x.t===t && x.journal===journal);
    assert.equal(hits.length,1);
    assert.equal(hits[0].id,id);
    assert.deepEqual(hits[0].a,['최영진','이석원']);
    assert.ok([undefined,id].includes((await article(old.id))?.id));   // (the kept record, once the index joins the two)
  });
  if(room==='1502')test('a corrected issue and shortened annual titles keep their numbered records',async()=>{
    const euro=await search('인공지능의 자동화된 의사결정에 대한 인간의 개입',{size:1000});
    const exact=euro.rows.filter(x=>x.t==='인공지능의 자동화된 의사결정에 대한 인간의 개입' &&
        x.journal==='유럽헌법연구' && x.y==='2026' && x.i==='50' && x.fp==='161');
    assert.deepEqual(exact.map(x=>[x.id,Number(x.m),x.lp]),[['ART003337578',4,'187']]);
    const annual=[
      ['ART002729282','법학논총','사실적시 명예훼손죄를 통한 명예보호의 문제점','221','260'],
      ['ART002725386','법학연구','법계 비교와 우리 법제 및 행정사례에 대한 구체적 검토','79','100'],
      ['ART002694559','공법학연구','헌법 안과 밖의 사회적 기본권, 그리고 사회국가원리','209','232'],
      ['ART002848214','법학연구','사법적 판단의 오류에 관한 고찰','65','86'],
      ['ART002805676','법학논총','校园贷法律风险防范教育探究','287','306'],
    ];
    const all=(await search('',{size:150000})).rows;
    for(const [id,j,t,fp,lp] of annual){
      const full=all.find(x=>x.id===id);
      if(!full)continue; // The hourly archive can still be on a pre-sweep release.
      assert.ok(full.t.startsWith(t),id);
      assert.equal(all.filter(x=>x.journal===j && x.y===full.y && x.v===full.v && x.i===full.i &&
        x.fp===fp && x.lp===lp && (x.t.startsWith(t)||x.t==='校？？法律？？防范？育探究')).length,1,id);
    }
  });
  if(room==='1502')test('law catalogue retains the title and keyword matches from the KCI export',async()=>{
    const {rows}=await search('중대범죄수사청',{size:2000});
    const ids=rows.map(r=>r.id).filter(Boolean);
    assert.equal(ids.length,new Set(ids).size);
    // Four matches already in the archive but outside the export's title/keyword hits.
    for(const id of ['ART003367448','ART003313629','ART003297771','ART002862103'])assert.ok(ids.includes(id),id);
    const required=[
      'ART002737812','ART002870847','ART002911822','ART003250151','ART003252666',
      'ART003266129','ART003289958','ART003296911','ART003304216','ART003304219',
      'ART003308233','ART003343037','ART003345498','ART003361383','ART003361485',
      'ART003362903','ART003389510','ART003393034','ART003395135','ART003401414',
      'ART003412499',
    ];
    for(const id of required)assert.ok(ids.includes(id),id);
  });
  if(room==='1502')test('all local matches retain identities except an exact numbered and yearly copy',async()=>{
    for(const q of '헌법재판 선거운동 정당해산 입법절차 관습헌법 공직선거법 선거관리위원회 선거범죄 당선무효 공무담임권 위헌법률심판 영장주의 위헌심사 헌법소원 기본권 행정조사 행정심판 적극행정 재량권 비례원칙 과잉금지 평등원칙 법률유보 군형법 우주법 법학연구 법학논총'.split(' ')){
      const {rows,total}=await search(q,{size:150000});
      assert.equal(rows.length,total,q);
      if(q==='법학연구'){
        // The numbered and yearly rows used to differ only in the author's spacing.
        // Check identity independently of the growing number of keyword matches.
        const copies=rows.filter(x=>x.journal===q && x.y==='2021' && x.v==='31' && x.i==='1' &&
          x.fp==='621' && x.lp==='666' && x.t.startsWith('실무적 시각에서 본 정관상 초다수결의제'));
        assert.deepEqual(copies.map(x=>[x.id,x.a[0].replace(/\s/g,'')]),[['ART002697662','최용']]);
      }
      const pool=p.newPool(), ids=new Set();
      let merged=0;
      for(const [i,x] of rows.entries()){
        const key=x.id||[x.t,x.journal,x.publisher,x.y,x.v,x.i,x.fp].join('|');
        assert.ok(!ids.has(key),q+' '+key);
        ids.add(key);
        const part=p.partOf.idx(x), before=pool.recs.filter(r=>r.t===part.t);
        if(!pool.add(part,i)) {
          merged++;
          const compact=s=>String(s||'').replace(/\s/g,'');
          const exact=before.filter(r=>!part.kci&&r.kci&&r.journal===part.journal&&r.y===part.y&&
            r.v===part.v&&r.i===part.i&&r.fp===part.fp&&r.lp===part.lp&&compact(r.a[0])===compact(part.a[0]));
          assert.equal(exact.length,1,q+' false merge '+JSON.stringify(x));
        }
      }
      assert.equal(pool.recs.length,rows.length-merged,q);
    }
  });
  if (room==='1502') test('Myongji verified editions resolve once with the printed citation and exact publisher PDF',async()=>{
    const {publisherRoute,kciCite,paperAccess}=await loadShelf(new URL('./',path),['app-kci.js','app-paper-sheet.js'],
      {journalPage,papers:await import(new URL('papers.js',path)),naming:await import(new URL('naming.js',path))},{expose:['kciCite']});
    const data=JSON.parse(readFileSync(new URL('../1502/kci/sources.json',import.meta.url)));
    const {rows}=await search('명지법학',{size:2000});
    // Printed editions checked against the publisher on 2026-12-21.
    const editions=[
      ["ART003303528", "4010071873009", "16596161", "2026", "24", "2", "1", "22", "김종구", "대마초 처벌의 위헌성에 관한 각국 헌법 판결과 시사점"],
      ["ART003303531", "4010071873016", "16596162", "2026", "24", "2", "23", "48", "이유경·강동욱", "국내 마약범죄 현황과 대응 방안에 관한 연구 - 해양 마약범죄를 중심으로 -"],
      ["ART003303533", "4010071873023", "16596163", "2026", "24", "2", "49", "72", "김혜미", "가정폭력처벌법상 의무체포제 도입 관련 문제점과 대안 모색 - 피해자 보호를 위한 형사정책의 타당성과 쟁점 분석 -"],
      ["ART003303535", "4010071873030", "16596164", "2026", "24", "2", "73", "106", "차성안", "독일 사회부조법상 개별성 원칙과 필요보장 원칙의 교착 - 한국의 공공부조법에 주는 시사점을 중심으로 -"],
      ["ART003303548", "4010071873047", "16596165", "2026", "24", "2", "107", "122", "髙良幸哉", "日本における生成AIと法についての現状 - 著作権法を中心に-"],
      ["ART003303549", "4010071873054", "16596166", "2026", "24", "2", "123", "136", "冨川雅満", "知的財産侵害に関する刑法的課題: 日本の裁判例に見る著作権法学と刑事法学との交錯"],
      ["ART003303550", "4010071873061", "16596167", "2026", "24", "2", "137", "158", "신상훈", "프롬프트에 의한 AI 발명의 명세서 기재에 관한 고찰"],
      ["ART003173741", "4010070433141", "16453554", "2025", "23", "2", "177", "194", "안란", "중국 회사법상 주주권 출자 하의 지배권 이전 규제에 대한 고찰"],
      ["ART003231744", "4010071476479", "16556860", "2025", "24", "1", "19", "37", "안요환", "위헌법률심판에서 재판의 전제성과 예외로서 심판의 필요성"],
      ["ART003107292", "4010069702531", "16380312", "2024", "23", "1", "1", "22", "이윤제", "법무부장관의 검찰총장에 대한 구체적 수사지휘권"],
      ["ART003107297", "4010069702555", "16380314", "2024", "23", "1", "49", "72", "박영규", "독일 영업비밀보호법의 주요 내용과 그 시사점"],
      ["ART003107299", "4010069702579", "16380316", "2024", "23", "1", "101", "122", "이정념", "스코틀랜드의 혐오범죄 규율을 위한 새로운 법적 근거"],
      ["ART003107300", "4010069702586", "16380317", "2024", "23", "1", "123", "142", "리우지아신·김희준", "중국 정부조달 중 행정적 독점에 관한 법적 검토"],
      ["ART003107301", "4010069702593", "16380318", "2024", "23", "1", "143", "160", "전한덕", "일본뇌염 진단과 상해사고 인정에 관한 연구 -금융분쟁조정결정(조정번호: 제2023-2호)을 중심으로-"],
      ["ART003107304", "4010069702614", "16380320", "2024", "23", "1", "187", "214", "신동현", "미성년 자녀의 불법행위와 비양육친의 감독의무"],
      ["ART003107306", "4010069702621", "16380321", "2024", "23", "1", "215", "238", "박보영", "적극행정 제도의 실효적 운용을 위한 연구 - 성실 의무와의 관계를 중심으로 -"],
      ["ART003107313", "4010069702676", "16380326", "2024", "23", "1", "321", "338", "방정미", "국가사이버안보 강화를 위한 사이버 취약점 규제 개선방안 –미국의 사이버 취약점 규제를 중심으로-"],
      ["ART003107315", "4010069702683", "16380327", "2024", "23", "1", "339", "364", "박진아", "국제보건규칙 개정의 내용과 함의"],
      ["ART002985613", "4010047562562", "14251297", "2023", "22", "1", "25", "43", "박호현·이동원", "개정(안)을 통한 국가수사본부의 합리적 역할방안 정립에 관한 논의"],
      ["ART002985615", "4010047562586", "14251299", "2023", "22", "1", "75", "92", "이윤용·신만중", "방위사업법에서의 부당이득금 환수제도 개선방안"],
      ["ART002985617", "4010047562607", "14251301", "2023", "22", "1", "117", "141", "신이철", "성폭력처벌법상 통신매체이용 음란죄의 성립요건"],
      ["ART002985618", "4010047562614", "14251302", "2023", "22", "1", "143", "170", "장혜명", "제주녹지국제병원 판결과 관련한 제반 쟁점에 관한 분석"],
      ["ART002929205", "4010037066461", "13201754", "2023", "21", "2", "1", "18", "박의근", "공유지분의 처분 및 공유물의 처분과 관련한 몇 가지 문제에 대한 소고"],
      ["ART002929206", "4010037066485", "13201756", "2023", "21", "2", "19", "34", "한창선·정연부", "中国冰雪资源开发与利用的法治保障研究"],
      ["ART002929207", "4010037066492", "13201757", "2023", "21", "2", "35", "60", "정민희", "사모펀드 사태에서 펀드 운용구조상 문제점 및 개선방안"],
      ["ART002929208", "4010037066513", "13201759", "2023", "21", "2", "61", "88", "김성은·최아름·백경희", "내시경 시술에 관한 판례의 분석과 법적 고찰"],
      ["ART002929212", "4010037066599", "13201767", "2023", "21", "2", "175", "202", "中村真利子", "ビデオリンク方式による遠隔地での証人尋問に関する検討"],
      ["ART002863203", "4010036718860", "13166021", "2022", "21", "1", "1", "19", "권오상", "손해배상제도의 목적과 손해의 개념에 관한 연구"],
      ["ART002863206", "4010036718877", "13166022", "2022", "21", "1", "21", "50", "홍명수", "플랫폼 시대에 언론산업의 변화와 경쟁법 적용을 통한 개선 가능성 검토"],
      ["ART002863212", "4010036718891", "13166024", "2022", "21", "1", "77", "100", "김봉연·이상민", "지방자치단체의 민간위탁과 관련된 몇 가지 실무상의 쟁점에 대한 법적 고찰"],
      ["ART002807862", "4010028733008", "10634801", "2022", "20", "2", "32", "59", "권현호", "디지털무역과 국제통상규범"],
      ["ART002808040", "4010028733015", "10634800", "2022", "20", "2", "60", "85", "이기한", "Challenges and Chance for the Korea's Future Climate Change Law for the Paris Agreement Global Governance."],
      ["ART002740555", "4010028435717", "10605322", "2021", "20", "1", "1", "26", "전한덕", "금융소비자보호법령의 주요 내용과 개선과제에 관한 연구"],
      ["ART002681971", "4010028351903", "10596971", "2021", "19", "2", "1", "20", "박호현", "영장제도를 통한 경찰과 검찰의 권한분배에 관한 논의"],
      ["ART002643682", "4010028351837", "10596968", "2020", "19", "1", "1", "22", "김선혜", "산업안전보건법의 실효성 확보를 위한 사업주 처벌 방안 연구"],
      ["ART002643896", "4010028351785", "10596965", "2020", "18", "2", "37", "54", "황현희", "좋은 규제의 판단기준에 관한 소고"],
      ["ART002644021", "4010028351754", "10596960", "2019", "18", "1", "1", "18", "문중원", "단체협약 위반행위의 처벌규정에 대한 고찰"],
      ["ART002644779", "4010028351671", "10596955", "2018", "17", "1", "45", "68", "강인원", "경영판단의 법칙의 우리 민형사법 내 수용여부에 대한 소고"],
      ["ART002644800", "4010028351664", "10596956", "2018", "17", "1", "69", "91", "김주영", "역대 독일헌법상 형사절차 관련 규정에 관한 관견(管見)"],
    ];
    const urls=new Set();
    for (const [id,code,num,y,v,i,fp,lp,author,title] of editions) {
      const hits=rows.filter(x=>x.id===id);
      assert.equal(hits.length,1,id);
      const raw=hits[0];
      assert.deepEqual([raw.journal,raw.y,raw.v,raw.i,raw.fp,raw.lp,raw.a.join('·'),raw.t],
        ['명지법학',y,v,i,fp,lp,author,title],id);
      const pool=p.newPool();
      pool.add(p.partOf.idx(raw),0);
      const item=pool.recs[0],route=publisherRoute(item,data);
      const url='https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode='+code+'&artlNum='+num+'&mmbrId=external&termlDvsnCode=P';
      assert.equal(route?.url,url,id);
      assert.equal(route.type,'pdf');
      assert.equal(paperAccess(item,data).target?.url,url);
      assert.equal(paperAccess({...item,open:true},data).target?.type,'kci');
      assert.notEqual(publisherRoute(item,{official:{}})?.type,'pdf');
      assert.equal(kciCite(raw),author+', "'+title+'", 『명지법학』 제'+v+'권 제'+i+'호, 명지대학교 법학연구소, '+y+', '+fp+'-'+lp+'면.',id);
      urls.add(route.url);
    }
    assert.equal(urls.size,39);
  });
  if (room==='1502')test('verified PDFs require the exact journal, full title, issue and article',async()=>{
    const {checkedPdf,checkedPapers,publisherRoute,paperAccess,kciCite}=await loadShelf(new URL('./',path),['app-kci.js','app-paper-sheet.js'],{journalPage,papers:await import(new URL('papers.js',path)),naming:await import(new URL('naming.js',path))},{expose:['checkedPapers','kciCite']});
    const dir=new URL('../1502/kci/',import.meta.url),read=k=>JSON.parse(readFileSync(new URL(k,dir)));
    const data=read('sources.json'), seen=new Set();
    // (KCI's word on its own copy may come any night, and decides nothing here)
    const unsaid=({open,...x})=>x, pubs=Object.keys(read('law/index.json').months).flatMap(m=>read('law/'+m+'.json')).map(unsaid), rowsOf=async(...q)=>(await search(...q)).rows.map(unsaid);
    for(const [id,ref] of Object.entries(checkedPapers)) {
      const a=pubs.find(x=>x.id===id);
      assert.ok(a,id);
      const url=checkedPdf(a,data)?.url;
      assert.ok(url,id);
      assert.ok(!seen.has(url));seen.add(url);
      assert.match(url,/^https:\/\/(?:[a-z-]+\.jams\.or\.kr|ils\.inha\.ac\.kr|lawschool\.jnu\.ac\.kr|scholar\.kyobobook\.co\.kr)\//);
      for(const mismatch of [{sere:'009999'},{p:'다른기관'},{j:'다른학술지'},{i:'999'},{v:'777'},{t:a.t+' 후속 연구'},{fp:'99999'}])
        assert.equal(checkedPdf({...a,...mismatch},data),undefined,id);
      // KCI's own original comes first, unless its page was seen to give only a preview: a stale open flag must not hide this file.
      assert.equal(checkedPdf({...a,open:true},data)?.url,data.kciPreview[id]?url:undefined,id);
      assert.equal(checkedPdf(a,{...data,kci:{[id]:'2099-01-01'}}),undefined);   // (a download seen after any preview)
      if(ref[9]) {
        assert.equal(checkedPdf({...a,a:['다른 저자']},data),undefined,id);
        assert.equal(checkedPdf({...a,lp:'0'},data),undefined,id);
      }
      if(ref[8]) {
        assert.equal(checkedPdf(a,{official:{[id]:['invalid']}}),undefined);
        if (data.official[id]) assert.equal(checkedPdf(a,{official:{}}),undefined);
      }
    }
    // Check the actual result object as well as the full monthly record.
    for(const [journal,host,vol,count] of [['세계헌법연구','kaiacl','32',12],['미국헌법연구','acla','37',10],['환경법과정책','cls','34',12]]) {
      const rows=await rowsOf(journal,{size:1000});
      const ids=Object.keys(checkedPapers).filter(id=>checkedPapers[id][1]===journal &&
        checkedPapers[id][4]==='2026' && checkedPapers[id][5]===vol && ['1','2'].includes(checkedPapers[id][6]));
      assert.equal(ids.length,count,journal);
      for(const id of ids) {
        const row=rows.find(x=>x.id===id);
        assert.ok(row,id);
        const pool=p.newPool();pool.add(p.partOf.idx(row),0);
        const result=pool.recs[0];
        const expected='https://'+host+'.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI'+id.slice(3);
        assert.equal(checkedPdf(result,data)?.url,expected,id);
        assert.equal(checkedPdf({...result,i:row.i==='1'?'2':'1'},data),undefined,id);
        assert.equal(checkedPdf({...result,t:row.t+' 정정'},data),undefined,id);
        assert.equal(checkedPdf(result,{kci:{[id]:'2026-12-20'}}),undefined,id);
      }
    }
    const social=await rowsOf('사회보장법연구',{size:500});
    for (const id of ['ART003290341','ART003290796','ART003290806','ART003290820']) {
      const row=social.find(x=>x.id===id);
      assert.ok(row,id);
      const pool=p.newPool();pool.add(p.partOf.idx(row),0);
      const result=pool.recs[0];
      assert.equal(checkedPdf(result,data)?.url,'https://sssl.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI'+id.slice(3),id);
      assert.equal(checkedPdf({...result,i:'1'},data),undefined,id);
    }
    assert.equal(checkedPapers.ART003290829,undefined);
    // Compare every issue in four complete publication years with the journal's own list of article IDs.
    const contents=read('contents.json'), years=read('issue-years.json');
    for(const [sid,year,total] of [['001436','2024',20],['001290','2024',27],['001309','2024',45],['001309','2025',43]]) {
      const ids=Object.entries(years[sid]).filter(([,row])=>row[0]===year).flatMap(([vol])=>Object.keys(contents[sid][vol]));
      assert.equal(ids.length,total);
      for(const id of ids) assert.equal(checkedPapers[id]?.[0],sid,id);
    }
    for(const [issue,total,linked] of [['1',16,4],['2',12,12],['3',10,10],['4',22,21]]) {
      const ids=Object.entries(years['001309']).filter(([,row])=>row[0]==='2022'&&row[2]===issue).flatMap(([vol])=>Object.keys(contents['001309'][vol]));
      assert.equal(ids.length,total,'헌법학연구 2022 제28권 제'+issue+'호 목차');
      assert.equal(ids.filter(id=>checkedPapers[id]).length,linked,'헌법학연구 2022 제28권 제'+issue+'호 연결');
      if(issue==='4') assert.deepEqual(ids.filter(id=>!checkedPapers[id]),['ART002924688']);
    }
    const world=await rowsOf('세계헌법연구',{size:1500});
    for (const id of ['ART003163743','ART003163747','ART003163749','ART003163750','ART003163753','ART003163757','ART003163760']) {
      const x=world.find(x=>x.id===id);
      assert.ok(x && data.kciPreview[id] && !data.kci[id]);
      assert.equal(checkedPdf(x,data)?.url,'https://kaiacl.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI'+id.slice(3));
      for (const diff of [{lp:'0'},{a:['다른 저자']},{v:'32'},{i:'2'}]) assert.equal(checkedPdf({...x,...diff},data),undefined);
    }
    for (const id of ['ART003360771']) {
      const source=pubs.find(x=>x.id===id);
      const result={...source,t:p.tidyTitle(source.t)};
      assert.notEqual(result.t,source.t);
      assert.ok(kciCite(result).includes('"'+source.t+'"'));
      assert.ok(kciCite({...result,i:'999'}).includes('"'+result.t+'"'));
    }
    // (서강법률논총: each paper its own file at the school's board, whatever its issue, or its own page at DBpia)
    const sogang=(await rowsOf('서강법률논총',{size:1000})).filter(x=>x.journal==='서강법률논총' && data.official[x.id]), sgLinks=new Set();
    for(const row of sogang) {
      const pool=p.newPool();pool.add(p.partOf.idx(row),0);
      const route=publisherRoute(pool.recs[0],data);
      assert.match(route.url,data.official[row.id][0]==='dbps' ? /^https:\/\/www\.dbpia\.co\.kr\/Society\/articleDetail\/NODE\d{8}\?pubId=10737&/
        : /^https:\/\/lawinst\.sogang\.ac\.kr\/bbs\/lawinst\/4177\/\d{5,7}\/download\.do$/);
      sgLinks.add(route.url);
    }
    assert.ok(sgLinks.size>150);assert.equal(sgLinks.size,sogang.length);
    const env2024=(await rowsOf('환경법과정책',{size:1000})).filter(row=>
      row.y==='2024' && row.journal==='환경법과 정책' && row.v==='32' && checkedPapers[row.id]);
    assert.deepEqual(['1','2','3'].map(no=>env2024.filter(row=>row.i===no).length),[5,7,4]);
    for(const row of env2024) {
      const pool=p.newPool();pool.add(p.partOf.idx(row),0);
      const result=pool.recs[0];
      assert.equal(checkedPdf(result,data)?.url,'https://cls.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI'+row.id.slice(3));
      assert.equal(checkedPdf({...result,y:'2025'},data),undefined);
    }
    for (const [year,vol,no,n] of [["2023", "29", "1", 12], ["2023", "29", "2", 14], ["2023", "29", "3", 14], ["2023", "29", "4", 13], ["2024", "30", "1", 10], ["2026", "32", "1", 16], ["2026", "32", "3", 18]]) {
      const ids=Object.keys(checkedPapers).filter(id=>{
        const ref=checkedPapers[id];
        return ref[0]==='001309' && ref[4]===year && ref[5]===vol && ref[6]===no;
      });
      assert.equal(ids.length,n);
      for (const id of ids) {
        const a=pubs.find(x=>x.id===id);
        assert.equal(checkedPdf(a,data)?.url,'https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI'+id.slice(3));
        assert.equal(checkedPdf({...a,y:'1999'},data),undefined);
        assert.equal(checkedPdf({...a,sere:'001290'},data),undefined);
      }
    }
    // 전남대학교 gives every paper of 인권법평론 as a file of its own; the one KCI has keeps KCI first.
    const fromIndex=(await rowsOf('인권법평론',{size:500})).filter(r=>r.journal==='인권법평론');
    assert.equal(fromIndex.length,94);
    for(const a of fromIndex) {
      const pool=p.newPool();pool.add(p.partOf.idx(a),0);
      const url=`https://lawschool.jnu.ac.kr/bbs/lawschool/1401/${data.official[a.id][1]}/download.do`;
      for(const x of [a,pool.recs[0]]) assert.deepEqual([publisherRoute(x,data).type,publisherRoute(x,data).url],['pdf',url]);
      assert.ok(!seen.has(url));seen.add(url);
      assert.equal(paperAccess({...a,open:true},data).target.type,'kci');
    }
    // The papers of 미디어와 인격권, AJPOR and 한국심리학회지:법 that have no KCI number are told by title, author and year: each its own file, as a
    // row of the results too, and still when KCI's own answer has given the row its number.
    const early=await import(new URL('early-papers.js',path));early.read(read('early.json'));
    const told=await loadShelf(new URL('./',path),['app-kci.js','app-paper-sheet.js'],{journalPage,early,papers:await import(new URL('papers.js',path)),naming:await import(new URL('naming.js',path))});
    for(const [journal,n,kind] of [['미디어와 인격권',58,/^https:\/\/www\.pac\.or\.kr\/_common\/new_download_file\.asp\?menu=magazine(?:_sub&sub_idx=\d{4}|&idx=1162&field=pdf_nm)$/],['The Asian Journal for Public Opinion Research',76,/^https:\/\/koreascience\.kr\/article\/JAKO20\d{13}\.pdf$/],['한국심리학회지:법',55,/^https:\/\/accesson\.kr\/kjfp\/assets\/pdf\/\d{5}\/journal-1[2-7]-[123]-\d{1,3}\.pdf$/]]) {
      const rows=(await rowsOf(journal,{size:500})).filter(r=>r.journal===journal);assert.equal(rows.length,n);
      for(const a of rows) {
        const pool=p.newPool();pool.add(p.partOf.idx(a),0);
        const {url}=told.publisherRoute(a,data);assert.match(url,kind);assert.ok(!seen.has(url),a.t);seen.add(url);
        assert.equal(told.publisherRoute(pool.recs[0],data)?.url,url,a.t);
        if(!a.id) assert.equal(told.publisherRoute({...pool.recs[0],kci:'ART999999999'},data)?.url,url);
      }
    }
    // 변호사 has only its yearly post to show, never the text: each paper leads to the post of its own volume, which the index has as an issue.
    const {societyButton}=await loadShelf(new URL('./',path),['app-kci.js','app-paper-sheet.js'],{journalPage,esc:s=>s,safeHref:s=>s,papers:await import(new URL('papers.js',path)),naming:await import(new URL('naming.js',path))},{expose:['societyButton']});
    const bar=(await rowsOf('변호사',{size:500})).filter(r=>r.journal==='변호사'), posts={2024:'31383',2025:'33192',2026:'35064'};
    assert.ok(bar.length>=22);
    for(const a of bar.filter(r=>r.y in posts)) {
      const pool=p.newPool();pool.add(p.partOf.idx(a),0);
      for(const x of [a,pool.recs[0]]) assert.ok(societyButton({word:'closed'},x).includes('nttId='+posts[a.y]+'&'),a.t);
      assert.notEqual(told.paperAccess(a,data).state,'file');
    }
    const gnu=(await rowsOf('인공지능기본법의 제정에 따른',{size:500})).find(r=>r.fp==='167');
    assert.ok(gnu);
    const pool=p.newPool();pool.add(p.partOf.idx(gnu),0);
    for(const x of [gnu,pool.recs[0]]){
      const url=checkedPdf(x,data)?.url;
      assert.match(url,/^https:\/\/www\.gnu\.ac\.kr\/common\/nttFileDownload\.do\?fileKey=84525f0dbe6d92300db101e59d7796b2$/);
      assert.equal(checkedPdf(x,{kci:{ART003203036:'2026-12-20'}}),undefined);
      for(const bad of [{publisher:'인하대학교 법학연구소'},{sere:'001866'},{sere:'001305'},{a:['다른저자']},{lp:207},{v:'32'},{i:3},{t:x.t+' 2'},{open:true},{kci:'ART000000001'}])
        assert.equal(checkedPdf({...x,...bad},data),undefined);
    }
    const replies=pubs.filter(x=>['ART003071201','ART003071202'].includes(x.id));
    assert.equal(replies.length,2);
    assert.notEqual(checkedPdf(replies[0],data).url,checkedPdf(replies[1],data).url);
    for (const [x,y] of [replies,replies.slice().reverse()]){
      assert.equal(checkedPdf({...x,a:y.a},data),undefined);
      assert.equal(checkedPdf({...x,fp:y.fp},data),undefined);
      assert.equal(publisherRoute({...x,a:y.a},data).type,'search');
    }
    const law=pubs.find(x=>x.id==='ART003071182');
    assert.equal(publisherRoute({...law,i:'99'},data).type,'search');
    assert.ok(seen.size>=167);
  });
}

for (const room of ['1502','0608','0224']) {
  test(room+' refreshes the visible shelf shortcut without a new search or a false title match',async()=>{
    const dir=new URL('../'+room+'/',import.meta.url);
    const papers=await import(new URL('papers.js',dir)), kci=await import(new URL('kci.js',dir));
    const x={kci:'ART003310162',t:'외교공관지역의 불가침성과 관할권 면제의 한계',a:['임석원']};
    let files=[],badge=null,shortcut=null,focus=false,changes=0;
    const cited={},put=[],title={querySelector:q=>q==='.pp-cited'?cited:null,insertBefore(e,next){badge=e;put.push(next===cited)}};
    const button={
      querySelector:s=>s==='b'?title:badge,focus(){focus=true},
      insertAdjacentHTML(pos,html){
        assert.equal(pos,'afterend'); changes++;
        const id=html.match(/data-open="([^"]+)"/)?.[1];
        shortcut={dataset:{open:id},contains:()=>!!id,remove(){shortcut=null}};
      }
    };
    const row={dataset:{row:'0'},querySelector:s=>s.startsWith('[data-open]')?null:s.includes('.pp-direct')?shortcut:button};
    const list={querySelectorAll:()=>[row]};
    const {syncPaperShelf}=await loadShelf(dir,['app-papers-find.js','app-paper-sheet.js'],{
      papers,kci,isDoc:()=>false,liveFiles:()=>files,stem:s=>s.replace(/\.pdf$/,''),hasAuthor:s=>s.includes('_'),
      document:{activeElement:null},el:(tag,cls,msg)=>({msg,remove(){badge=null}})
    },{expose:['syncPaperShelf'],replace:{paperShortcut:(_,f)=>f?'<button data-open="'+f.id+'"></button>':''}});
    const file={id:'one',name:'임석원_'+x.t+'.pdf',orig:''};
    const redraw=()=>syncPaperShelf(list,[x]);
    files=[{...file,orig:'KCI_FI003310115.pdf'}];redraw();assert.equal(changes,0);
    files=[file];redraw();redraw();
    assert.equal(changes,1);assert.deepEqual([badge.msg,put],['내 책장',[true]],'before how often it is cited, as when it is drawn');assert.equal(shortcut.dataset.open,'one');
    files=[file,{...file,id:'two'}];redraw();
    assert.equal(changes,2);assert.equal(badge,null);assert.equal(shortcut.dataset.open,undefined);
    assert.equal(focus,true);
  });
}
test('a year, a volume or an issue after a journal or a topic is held to the record; a pasted title is left alone',async()=>{
  const {recordScope,inScope,journalLike}=await import('./site/shelf/kciq.js');
  const pick=q=>{const s=recordScope(q);return s&&[s.q,s.year,s.vol,s.iss];};
  assert.deepEqual(pick('한양법학 2023'),['한양법학','2023','','']);
  assert.deepEqual(pick('「공법연구」 제51집 제3호'),['공법연구','','51','3']);
  assert.deepEqual(pick('공법연구 51집 3호, 2023'),['공법연구','2023','51','3']);
  assert.deepEqual(pick('사전투표 2023년'),['사전투표','2023','','']);
  for(const q of ['한양법학','2023','헌법 제37조 제2항','행정소송법 제12조 제1호','2024헌나8','비례원칙의 구조와 한계에 관한 비교법적 검토와 전망 2023'])assert.equal(recordScope(q),null,q);
  assert.ok(inScope({year:'2023'},{y:'2024',t:'2023년 헌법판례의 동향'}));
  assert.ok(!inScope({year:'2023'},{y:'2024',t:'헌법판례의 동향'}));
  assert.ok(!inScope({vol:'51',iss:'3'},{v:'51',i:'4'}));
  assert.ok(journalLike('헌법학연구')&&!journalLike('환경법과 정책')&&!journalLike('사전투표'));
});
